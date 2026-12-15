import { describe, expect, it } from "vite-plus/test";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { resetDesignDefaults, STUDENT_RESUME_ACCENT } from "./design-defaults";

describe("student resume design defaults", () => {
	it("restores the student accent while preserving document-level settings", () => {
		const data = structuredClone(defaultResumeData);
		data.metadata.design.colors.primary = "rgba(0, 0, 0, 1)";
		data.metadata.page.format = "a4";
		data.metadata.page.locale = "zh-CN";
		data.metadata.layout.pages = [{ fullWidth: true, main: ["experience"], sidebar: [] }];

		resetDesignDefaults(data, true);

		expect(data.metadata.design.colors.primary).toBe(STUDENT_RESUME_ACCENT);
		expect(data.metadata.page.format).toBe("a4");
		expect(data.metadata.page.locale).toBe("zh-CN");
		expect(data.metadata.layout.pages).toEqual([{ fullWidth: true, main: ["experience"], sidebar: [] }]);
	});

	it("keeps the global accent for ordinary resumes", () => {
		const data = structuredClone(defaultResumeData);
		data.metadata.design.colors.primary = STUDENT_RESUME_ACCENT;

		resetDesignDefaults(data, false);

		expect(data.metadata.design.colors.primary).toBe(defaultResumeData.metadata.design.colors.primary);
	});
});
