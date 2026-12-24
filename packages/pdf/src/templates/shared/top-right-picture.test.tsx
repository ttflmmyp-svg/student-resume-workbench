import type { Template } from "@reactive-resume/schema/templates";
import { describe, expect, it } from "vite-plus/test";
import { createCanvas } from "@napi-rs/canvas";
import { act, createElement } from "react";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { templateSchema } from "@reactive-resume/schema/templates";
import { ResumeDocument } from "../../document";
import { type RenderedNode, pdf, renderToBuffer } from "../../forme/testing";
import { rasterizePdf } from "../../semantic/test/rasterize-pdf";

const PAGE_SCALE = 1.5;
const PAGE_MARGIN = 30;
const PHOTO_COLOR = [255, 0, 255] as const;
const FULL_BLEED_HEADER_TEMPLATES = new Set<Template>(["ditto", "leafish"]);

function photoDataUri() {
	const canvas = createCanvas(20, 28);
	const context = canvas.getContext("2d");
	context.fillStyle = "#ff00ff";
	context.fillRect(0, 0, canvas.width, canvas.height);
	return canvas.toDataURL("image/png");
}

function fixture(template: Template, hidden: boolean) {
	const data = structuredClone(defaultResumeData);
	data.basics.name = "Photo layout";
	data.basics.headline = "Research assistant";
	data.basics.email = "student@example.com";
	data.picture.url = photoDataUri();
	data.picture.hidden = hidden;
	data.picture.aspectRatio = 1;
	data.picture.borderWidth = 0;
	data.picture.shadowWidth = 0;
	data.picture.rotation = 0;
	data.metadata.template = template;
	data.metadata.page.marginX = PAGE_MARGIN;
	data.metadata.page.marginY = PAGE_MARGIN;
	data.metadata.typography.body.fontFamily = "Helvetica";
	data.metadata.typography.heading.fontFamily = "Helvetica";
	data.metadata.layout.pages = [{ fullWidth: true, main: [], sidebar: [] }];
	data.metadata.stylesheet = { mode: "semantic", source: { languageVersion: 1, text: "@version 1;" } };
	return data;
}

function countImages(node: RenderedNode | null): number {
	if (!node || "value" in node) return 0;
	return (node.type === "IMAGE" ? 1 : 0) + node.children.reduce((sum, child) => sum + countImages(child), 0);
}

function colorBounds(page: Awaited<ReturnType<typeof rasterizePdf>>[number]) {
	const points: { x: number; y: number }[] = [];
	for (let index = 0; index < page.data.length; index += 4) {
		if (PHOTO_COLOR.every((channel, offset) => Math.abs((page.data[index + offset] ?? -255) - channel) <= 2)) {
			points.push({ x: (index / 4) % page.width, y: Math.floor(index / 4 / page.width) });
		}
	}
	if (points.length === 0) return undefined;
	return {
		left: Math.min(...points.map(({ x }) => x)),
		right: Math.max(...points.map(({ x }) => x)),
		top: Math.min(...points.map(({ y }) => y)),
		bottom: Math.max(...points.map(({ y }) => y)),
	};
}

async function rasterTemplate(template: Template, data = fixture(template, false)) {
	const element = createElement(ResumeDocument, { data, template }) as unknown as Parameters<typeof renderToBuffer>[0];
	let bytes: Uint8Array = new Uint8Array();
	await act(async () => {
		bytes = new Uint8Array(await renderToBuffer(element));
	});
	const [page] = await rasterizePdf(bytes);
	if (!page) throw new Error(`Missing rendered page for ${template}`);
	return page;
}

describe("top-right resume photo", () => {
	it.each(templateSchema.options)("renders one photo in %s and none when hidden", (template) => {
		const visible = pdf(createElement(ResumeDocument, { data: fixture(template, false), template })).container.document;
		const hidden = pdf(createElement(ResumeDocument, { data: fixture(template, true), template })).container.document;
		expect(countImages(visible)).toBe(1);
		expect(countImages(hidden)).toBe(0);
	});

	it.each(templateSchema.options)(
		"renders a portrait placeholder in %s without an uploaded photo",
		async (template) => {
			const data = fixture(template, false);
			data.picture.url = "";
			data.picture.borderColor = "rgba(255, 0, 255, 1)";
			data.picture.borderWidth = 2;
			const page = await rasterTemplate(template, data);
			const bounds = colorBounds(page);
			expect(bounds).toBeDefined();
			if (!bounds) return;
			expect(Math.abs(bounds.right - (page.width - PAGE_MARGIN * PAGE_SCALE))).toBeLessThanOrEqual(3);
			expect(Math.abs(bounds.bottom - bounds.top + 1 - (71 / (5 / 7)) * PAGE_SCALE)).toBeLessThanOrEqual(3);
		},
	);

	it.each(templateSchema.options)("places the photo inside the top-right page margin in %s", async (template) => {
		const page = await rasterTemplate(template);
		const bounds = colorBounds(page);
		expect(bounds, `${template} photo pixels`).toBeDefined();
		if (!bounds) return;
		expect(Math.abs(bounds.right - (page.width - PAGE_MARGIN * PAGE_SCALE))).toBeLessThanOrEqual(3);
		const expectedTop = FULL_BLEED_HEADER_TEMPLATES.has(template) ? 0 : PAGE_MARGIN * PAGE_SCALE;
		expect(Math.abs(bounds.top - expectedTop)).toBeLessThanOrEqual(3);
		expect(Math.abs(bounds.right - bounds.left + 1 - 71 * PAGE_SCALE)).toBeLessThanOrEqual(3);
		expect(Math.abs(bounds.bottom - bounds.top + 1 - (71 / (5 / 7)) * PAGE_SCALE)).toBeLessThanOrEqual(3);
	});

	describe.each(["left", "right"] as const)("with a %s sidebar", (sidebarSide) => {
		it.each(templateSchema.options)("renders the portrait at the top right in %s", async (template) => {
			const data = fixture(template, false);
			data.metadata.layout.sidebarSide = sidebarSide;
			data.metadata.layout.pages = [{ fullWidth: false, main: ["experience"], sidebar: ["skills"] }];
			data.sections.experience.items.push({
				id: "experience",
				hidden: false,
				company: "Sample company",
				position: "Research assistant",
				location: "",
				period: "",
				website: { url: "", label: "", inlineLink: false },
				roles: [],
				description: "",
			});
			data.sections.skills.items.push({
				id: "skill",
				hidden: false,
				name: "Research",
				icon: "",
				iconColor: "",
				proficiency: "Advanced",
				level: 4,
				keywords: ["Interviews"],
			});
			const page = await rasterTemplate(template, data);
			const bounds = colorBounds(page);
			expect(bounds).toBeDefined();
			if (!bounds) return;
			expect(Math.abs(bounds.right - (page.width - PAGE_MARGIN * PAGE_SCALE))).toBeLessThanOrEqual(3);
			const expectedTop = FULL_BLEED_HEADER_TEMPLATES.has(template) ? 0 : PAGE_MARGIN * PAGE_SCALE;
			expect(Math.abs(bounds.top - expectedTop)).toBeLessThanOrEqual(3);
			expect(Math.abs(bounds.bottom - bounds.top + 1 - (71 / (5 / 7)) * PAGE_SCALE)).toBeLessThanOrEqual(3);
		});
	});
});
