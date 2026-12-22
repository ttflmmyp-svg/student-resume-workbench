import { describe, expect, it } from "vite-plus/test";
import { alternateResumeLocale } from "./language-copy";

describe("resume Chinese/English language shortcut", () => {
	it("switches Chinese resumes to English", () => {
		expect(alternateResumeLocale("zh-CN")).toBe("en-US");
		expect(alternateResumeLocale("zh-TW")).toBe("en-US");
	});

	it("switches every other language to Simplified Chinese", () => {
		expect(alternateResumeLocale("en-US")).toBe("zh-CN");
		expect(alternateResumeLocale("de-DE")).toBe("zh-CN");
	});
});
