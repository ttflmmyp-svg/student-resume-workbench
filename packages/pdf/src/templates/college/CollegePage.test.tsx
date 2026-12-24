import type { TextItem } from "pdfjs-dist/types/src/display/api";
import { describe, expect, it, vi } from "vite-plus/test";
import * as forme from "@formepdf/core";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { act, createElement } from "react";
import { sampleResumeData } from "@reactive-resume/schema/resume/sample";
import { ResumeDocument } from "../../document";
import { renderResume } from "../../forme/render";
import { type RenderedNode, pdf } from "../../forme/testing";

vi.mock("../../forme/fonts", () => ({ loadFonts: async () => ({ fonts: [], warnings: [], missing: [] }) }));

function fixture() {
	const data = structuredClone(sampleResumeData);
	data.metadata.template = "college";
	data.metadata.typography.body.fontFamily = "Times-Roman";
	data.metadata.typography.heading.fontFamily = "Times-Roman";
	data.metadata.typography.body.fontWeights = ["400", "700"];
	data.metadata.typography.heading.fontWeights = ["700"];
	data.metadata.page.marginX = 24;
	data.metadata.page.marginY = 18;
	data.metadata.page.hideIcons = true;
	data.metadata.design.entry = { layout: "inline", lead: "organization", accent: "none" };
	data.metadata.layout.pages = [{ fullWidth: false, main: ["education", "experience"], sidebar: ["skills", "awards"] }];
	data.picture.hidden = true;
	for (const section of ["education", "experience", "skills", "awards"] as const) {
		data.sections[section].items.splice(1);
	}
	return data;
}

async function render(data = fixture()) {
	const result = await act(() => renderResume(forme, { data, template: "college" }));
	const loading = getDocument({
		data: result.pdf.slice(),
		standardFontDataUrl: new URL("standard_fonts/", import.meta.resolve("pdfjs-dist/package.json")).href,
	});
	try {
		const document = await loading.promise;
		return await Promise.all(
			Array.from({ length: document.numPages }, async (_, index) => {
				const page = await document.getPage(index + 1);
				const content = await page.getTextContent();
				return {
					items: content.items.filter((item): item is TextItem => "str" in item && Boolean(item.str.trim())),
					width: page.getViewport({ scale: 1 }).width,
				};
			}),
		);
	} finally {
		await loading.destroy();
	}
}

describe("College recommended template", () => {
	it("renders other information as a peer heading without a skills section", async () => {
		const data = fixture();
		data.metadata.layout.pages = [{ fullWidth: true, main: ["education", "experience"], sidebar: [] }];
		data.metadata.stylesheet = { mode: "semantic", source: { languageVersion: 1, text: "@version 1;" } };
		data.collegeInformation = [{ id: "role", label: "学生职务", content: "社团干事" }];
		const { document } = (await act(() => pdf(createElement(ResumeDocument, { data, template: "college" })))).container;
		const titles = new Set(["教育背景", "实践经历", "其他信息"]);
		const headings: { title: string; style: unknown }[] = [];
		function collectHeadings(node: RenderedNode | null) {
			if (!node || "value" in node) return;
			const child = node.children[0];
			if (node.type === "TEXT" && child && "value" in child && titles.has(child.value)) {
				headings.push({ title: child.value, style: node.style });
			}
			node.children.forEach(collectHeadings);
		}
		collectHeadings(document);
		expect(headings.map(({ title }) => title)).toEqual([...titles]);
		expect(headings[2]?.style).toEqual(headings[0]?.style);
	});

	it("centers the identity and keeps entry titles, roles and dates on one line", async () => {
		const data = fixture();
		const pages = await render(data);
		expect(pages).toHaveLength(1);
		const page = pages[0];
		if (!page) throw new Error("Missing first page");
		const find = (value: string) => {
			const item = page.items.find((candidate) => candidate.str.includes(value));
			if (!item) throw new Error(`Missing PDF text: ${value}`);
			return item;
		};
		const experience = data.sections.experience.items[0];
		if (!experience) throw new Error("Missing experience fixture");

		const name = find(data.basics.name);
		expect(name.transform[4] + name.width / 2).toBeCloseTo(page.width / 2, 0);
		expect(page.items.filter((item) => ["Summary", "Education", "Experience", "Skills"].includes(item.str))).toEqual(
			[],
		);
		expect(find(experience.company).transform[5]).toBeCloseTo(find(experience.position).transform[5], 1);
		expect(find(experience.company).transform[5]).toBeCloseTo(find(experience.period).transform[5], 1);
		expect(find(experience.period).transform[4] + find(experience.period).width).toBeCloseTo(page.width - 24, 0);
		for (const item of page.items) {
			expect(item.transform[4]).toBeGreaterThanOrEqual(23.9);
			expect(item.transform[4] + item.width).toBeLessThanOrEqual(page.width - 23.9);
		}
	});

	it("keeps the identity horizontally centered and moves it down when the picture is shown", async () => {
		const hiddenPages = await render();
		const hiddenPage = hiddenPages[0];
		if (!hiddenPage) throw new Error("Missing hidden-picture page");
		const data = fixture();
		data.picture.hidden = false;
		data.picture.url = "";
		const pages = await render(data);
		const page = pages[0];
		if (!page) throw new Error("Missing first page");
		const find = (targetPage: (typeof pages)[number], value: string) => {
			const item = targetPage.items.find((candidate) => candidate.str.includes(value));
			if (!item) throw new Error(`Missing PDF text: ${value}`);
			return item;
		};

		const name = find(page, data.basics.name);
		const hiddenName = find(hiddenPage, data.basics.name);
		expect(name.transform[4] + name.width / 2).toBeCloseTo(page.width / 2, 0);
		expect(name.transform[5]).toBeLessThan(hiddenName.transform[5] - 10);
	});

	it("paginates long experience lists without dropping the final entry", async () => {
		const data = fixture();
		const source = data.sections.experience.items[0];
		if (!source) throw new Error("Missing experience fixture");
		data.sections.experience.items = Array.from({ length: 30 }, (_, index) => ({
			...structuredClone(source),
			id: `experience-${index}`,
			company: `Research project ${index}`,
			description: "<ul><li>Reviewed public reports and prepared a concise comparison for the team.</li></ul>",
		}));
		const pages = await render(data);
		expect(pages.length).toBeGreaterThan(1);
		const text = pages.flatMap((page) => page.items.map((item) => item.str)).join(" ");
		expect(text).toContain("Research project 0");
		expect(text).toContain("Research project 29");
	});
});
