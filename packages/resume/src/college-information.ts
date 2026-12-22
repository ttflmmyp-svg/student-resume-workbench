import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { stripHtml } from "@reactive-resume/utils/string";

export type CollegeInformationItem = { id: string; label: string; content: string };

export type CollegeEducationDescription = {
	coreCourses: string[];
	honors: string[];
	positions: string[];
	remaining: string[];
};

const clean = (value: string) => value.replace(/^[：:，,、\s]+|[：:，,、\s]+$/g, "").trim();
const withoutPrefix = (value: string, pattern: RegExp) => clean(value.replace(pattern, ""));
const unique = (values: string[]) => [...new Set(values.map((value) => value.trim()).filter(Boolean))];

export function parseCollegeEducationDescription(description: string): CollegeEducationDescription {
	const result: CollegeEducationDescription = { coreCourses: [], honors: [], positions: [], remaining: [] };
	const text = stripHtml(description)
		.replace(/\u00a0/g, " ")
		.replace(/\s+/g, " ")
		.replace(/，(?=(?:担任|任职|获(?:得)?|荣获))/g, "；")
		.trim();
	if (!text) return result;

	for (const clause of text
		.split(/[；;。\n]+/)
		.map(clean)
		.filter(Boolean)) {
		if (/^(?:核心课程|主修课程|主要课程)\s*[：:]/.test(clause)) {
			result.coreCourses.push(withoutPrefix(clause, /^(?:核心课程|主修课程|主要课程)\s*[：:]/));
		} else if (clause.startsWith("主修")) {
			result.coreCourses.push(withoutPrefix(clause, /^主修/));
		} else if (/^荣誉奖项\s*[：:]/.test(clause)) {
			result.honors.push(withoutPrefix(clause, /^荣誉奖项\s*[：:]/));
		} else if (/^(?:获(?:得)?|荣获)/.test(clause)) {
			result.honors.push(withoutPrefix(clause, /^(?:获(?:得)?|荣获)/));
		} else if (/^学生职务\s*[：:]/.test(clause)) {
			result.positions.push(withoutPrefix(clause, /^学生职务\s*[：:]/));
		} else if (/^(?:担任|任职)/.test(clause)) {
			result.positions.push(withoutPrefix(clause, /^(?:担任|任职)/));
		} else {
			result.remaining.push(clause);
		}
	}

	return result;
}

export function deriveCollegeInformation(data: ResumeData): CollegeInformationItem[] {
	if (data.collegeInformation !== undefined) return data.collegeInformation;

	const education = data.sections.education.items
		.filter((item) => !item.hidden)
		.map((item) => parseCollegeEducationDescription(item.description));
	const positions = unique(education.flatMap((item) => item.positions));
	const honors = unique([
		...education.flatMap((item) => item.honors),
		...data.sections.awards.items
			.filter((item) => !item.hidden)
			.map((item) => [item.title, item.date ? `（${item.date}）` : ""].join("")),
	]);
	const skills = unique(
		data.sections.skills.items
			.filter((item) => !item.hidden)
			.flatMap((item) => (item.keywords.length > 0 ? item.keywords : [item.name])),
	);

	return [
		{ id: "college-position", label: "学生职务", content: positions.join("；") },
		{ id: "college-honors", label: "荣誉奖项", content: honors.join("；") },
		{ id: "college-skills", label: "工作技能", content: skills.join("；") },
	].filter((item) => item.content.length > 0);
}

export function collegeInformationSourceText(data: ResumeData): string {
	return [
		...data.sections.education.items.filter((item) => !item.hidden).map((item) => stripHtml(item.description)),
		...data.sections.awards.items.filter((item) => !item.hidden).map((item) => `${item.title} ${item.date}`),
		...data.sections.skills.items
			.filter((item) => !item.hidden)
			.map((item) => [item.name, ...item.keywords].filter(Boolean).join("；")),
	]
		.map((line) => line.trim())
		.filter(Boolean)
		.join("\n");
}
