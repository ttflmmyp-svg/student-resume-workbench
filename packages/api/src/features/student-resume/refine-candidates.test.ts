import { describe, expect, it } from "vite-plus/test";
import { refinementSchema, toStudentExperienceItem } from "@reactive-resume/schema/student-resume";
import { candidateResponseSchema, refineInputSchema, refineOutputSchema, verifyCandidates } from "./refine-candidates";
import { refineCandidatesPrompt, refinePrompt } from "./refine-prompt";

const source = "小组分析了超市价格，我做了两页对比图。";
const answers = "组员用图做了汇报。";
const project = {
	type: "project",
	id: "market",
	title: "课堂展示",
	role: "资料员",
	period: "",
	contribution: "比较十家门店",
	deliverable: "市场简报",
	source,
};
const input = refineInputSchema.parse({ target: "市场研究", experience: project, answers });
const first = { text: "制作两页超市价格对比图", sourceQuotes: [source] };
const second = { text: "为组员汇报制作两页超市价格对比图", sourceQuotes: [source, answers] };
const one = { bullets: [first] };
const two = { bullets: [second] };

describe("experience refinement", () => {
	it("keeps each prompt's JSON example compatible with its respective parser", () => {
		const example = (prompt: string) => JSON.parse(prompt.match(/\{.*\}/u)?.[0] ?? "");
		const legacy = example(refinePrompt);
		const multi = example(refineCandidatesPrompt);
		expect(refinementSchema.parse(legacy)).toEqual(legacy);
		expect(candidateResponseSchema.parse(multi)).toEqual(multi);
	});

	it("keeps alternatives separate and exposes only the first verified group to older clients", () => {
		const result = refineOutputSchema.parse(verifyCandidates(input, { questions: [], candidates: [one, two] }));
		expect(result.candidates).toEqual([one, two]);
		expect(refinementSchema.parse(result).bullets).toEqual([first]);
	});

	it("writes just the chosen alternative without the question or its private sources", () => {
		const result = refineOutputSchema.parse(
			verifyCandidates(input, { questions: ["你比较了什么？"], candidates: [one, two] }),
		);
		const chosen = result.candidates[1];
		if (!chosen) throw new Error("Expected the second draft");
		const item = toStudentExperienceItem(input.experience, {
			type: "project",
			experienceId: project.id,
			bullets: chosen.bullets,
		});
		if (item.type !== "project") throw new Error("Expected a project item");
		expect(item.item.description).toContain(`<ul><li>${second.text}</li></ul>`);
		expect(item.item.description).not.toContain(`<li>${first.text}</li>`);
		expect(item.item.description).not.toContain(source);
		expect(item.item.description).not.toContain(answers);
		expect(item.item.description).not.toContain("你比较了什么？");
	});

	it("allows a question with no draft when only team results are known", () => {
		const team = { ...input, experience: { ...input.experience, source: "我们组得了二等奖。" }, answers: "" };
		const questions = ["你在比赛中做了哪部分？"];
		expect(verifyCandidates(team, { questions, candidates: [] })).toEqual({ questions, bullets: [], candidates: [] });
		expect(verifyCandidates(team, { questions: [], candidates: [] })).toBeNull();
	});

	it("accepts a campus revision but does not treat style requests or a previous draft as evidence", () => {
		const revised = refineInputSchema.parse({
			...input,
			experience: { ...project, type: "campus", organization: "调研社" },
			revision: { instruction: "更简洁，写成增长 30%", previousBullets: ["独立完成报告"] },
		});
		for (const quote of ["增长 30%", "独立完成报告", "市场研究", "比较十家门店", "市场简报", "调研社"]) {
			const bad = { bullets: [{ ...first, sourceQuotes: [source, quote] }] };
			expect(verifyCandidates(revised, { questions: [], candidates: [bad, two] })).toEqual({
				questions: [],
				candidates: [two],
				bullets: [second],
			});
		}
	});

	it.each(["做了2页", "我做了对比图", "对比图。组员用图", "我做了两页…"])(
		"rejects a rewritten, truncated or joined quote (%s) even alongside valid evidence",
		(quote) => {
			const bad = { ...first, sourceQuotes: [source, quote] };
			expect(verifyCandidates(input, { questions: [], candidates: [{ bullets: [bad] }] })).toBeNull();
			expect(verifyCandidates(input, { questions: [], candidates: [{ bullets: [bad, second] }] })?.bullets).toEqual([
				second,
			]);
		},
	);

	it("rejects uncited percentages even when the quoted action is genuine", () => {
		const revised = { ...input, revision: { instruction: "加上提升30%" } };
		const bad = { ...first, text: "制作价格对比图，效率提升 30％" };
		const response = { questions: [], candidates: [{ bullets: [bad] }] };
		expect(verifyCandidates(revised, response)).toBeNull();
		const withRate = { ...revised, answers: "效率提升 30 %。" };
		expect(verifyCandidates(withRate, response)).toBeNull();
		const partial = { ...bad, sourceQuotes: [source, "30%"] };
		expect(
			verifyCandidates({ ...revised, answers: "提升130%" }, { questions: [], candidates: [{ bullets: [partial] }] }),
		).toBeNull();
		const supported = { ...bad, sourceQuotes: [source, withRate.answers] };
		expect(verifyCandidates(withRate, { questions: [], candidates: [{ bullets: [supported] }] })?.bullets).toEqual([
			supported,
		]);
	});

	it("retains a follow-up if all drafts fail verification", () => {
		const questions = ["你画的图比较了什么？"];
		const bad = { bullets: [{ ...first, sourceQuotes: ["未提及的数字"] }] };
		expect(verifyCandidates(input, { questions, candidates: [bad] })).toEqual({
			questions,
			candidates: [],
			bullets: [],
		});
	});

	it("drops re-ordered or cosmetically changed alternatives after filtering", () => {
		const duplicate = { ...first, text: "制作 两页超市价格对比图。" };
		const full = { bullets: [first, second] };
		const result = verifyCandidates(input, {
			questions: [],
			candidates: [full, { bullets: [second, duplicate] }, two],
		});
		expect(result?.candidates).toEqual([full, two]);
	});

	it("bounds model output and rejects empty drafts and blank quotes", () => {
		const accepts = (candidates: unknown[]) => candidateResponseSchema.safeParse({ questions: [], candidates }).success;
		expect(accepts([one, two, { bullets: [first, second] }])).toBe(true);
		expect(accepts([one, two, one, two])).toBe(false);
		expect(accepts([{ bullets: [] }])).toBe(false);
		expect(accepts([{ bullets: [first, second, first, second] }])).toBe(false);
		expect(accepts([{ bullets: [{ ...first, sourceQuotes: ["  "] }] }])).toBe(false);
	});

	it("bounds revisions and keeps a plain first request valid", () => {
		expect(refineInputSchema.parse(input)).toEqual(input);
		expect(refineInputSchema.safeParse({ ...input, revision: { instruction: "更简洁" } }).success).toBe(true);
		for (const revision of [
			{ instruction: " " },
			{ instruction: "字".repeat(501) },
			{ instruction: "重写", previousBullets: [""] },
		]) {
			expect(refineInputSchema.safeParse({ ...input, revision }).success).toBe(false);
		}
	});
});
