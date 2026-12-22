import { describe, expect, it } from "vite-plus/test";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { templates } from "./data";

describe("resume template recommendations", () => {
	it("makes the college template the only recommended default", () => {
		expect(defaultResumeData.metadata.template).toBe("college");
		expect(
			Object.entries(templates)
				.filter(([, template]) => "recommended" in template && template.recommended)
				.map(([id]) => id),
		).toEqual(["college"]);
	});
});
