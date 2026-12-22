import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";

export const STUDENT_RESUME_ACCENT = "rgba(32, 67, 52, 1)";

export function resetDesignDefaults(draft: ResumeData, studentLayout: boolean) {
	const defaults = defaultResumeData.metadata;
	draft.metadata.typography = structuredClone(defaults.typography);
	draft.metadata.design = structuredClone(defaults.design);
	if (studentLayout) draft.metadata.design.colors.primary = STUDENT_RESUME_ACCENT;
	draft.metadata.layout.sidebarWidth = defaults.layout.sidebarWidth;
	const { gapX, gapY, marginX, marginY, hideIcons, hideLinkUnderline, hideSectionIcons } = defaults.page;
	Object.assign(draft.metadata.page, {
		gapX,
		gapY,
		marginX,
		marginY,
		hideIcons,
		hideLinkUnderline,
		hideSectionIcons,
	});
}
