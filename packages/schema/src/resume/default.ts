import type { ResumeData } from "./data";
import { RESUME_ID_PHOTO_ASPECT_RATIO, RESUME_ID_PHOTO_WIDTH_PT } from "./data";

/** The shared fields every section starts with, minus its items or content. */
export const sectionDefaults = (icon: string) => ({
	title: "",
	icon,
	columns: 1,
	hidden: false,
	showHeading: true,
	keepTogether: false,
	startOnNewPage: false,
});

const section = (icon: string) => ({ ...sectionDefaults(icon), items: [] as never[] });

export const defaultResumeData: ResumeData = {
	picture: {
		hidden: false,
		fit: "cover",
		url: "",
		size: RESUME_ID_PHOTO_WIDTH_PT,
		rotation: 0,
		aspectRatio: RESUME_ID_PHOTO_ASPECT_RATIO,
		borderRadius: 0,
		borderColor: "rgba(0, 0, 0, 0.5)",
		borderWidth: 0,
		shadowColor: "rgba(0, 0, 0, 0.5)",
		shadowWidth: 0,
	},
	basics: {
		name: "",
		headline: "",
		email: "",
		phone: "",
		location: "",
		website: { url: "", label: "" },
		customFields: [],
	},
	summary: { ...sectionDefaults("article"), content: "" },
	sections: {
		profiles: section("messenger-logo"),
		experience: section("briefcase"),
		education: section("graduation-cap"),
		projects: section("code-simple"),
		skills: { ...section("compass-tool"), layout: "default", keywordLayout: "inline" },
		languages: section("translate"),
		interests: section("football"),
		awards: section("trophy"),
		certifications: section("certificate"),
		publications: section("books"),
		volunteer: section("hand-heart"),
		references: section("phone"),
	},
	customSections: [],
	metadata: {
		template: "college",
		layout: {
			sidebarWidth: 35,
			pages: [
				{
					fullWidth: false,
					// Career narrative leads; Profiles stays in main so one-column imports retain it.
					main: ["summary", "experience", "education", "projects", "volunteer", "references", "profiles"],
					sidebar: ["skills", "certifications", "awards", "languages", "interests", "publications"],
				},
			],
		},
		page: {
			gapX: 4,
			gapY: 4,
			marginX: 24,
			marginY: 18,
			format: "a4",
			locale: "zh-CN",
			dateFormat: "short",
			hideLinkUnderline: false,
			hideIcons: true,
			hideSectionIcons: true,
		},
		design: {
			colors: {
				primary: "rgba(0, 0, 0, 1)",
				text: "rgba(0, 0, 0, 1)",
				background: "rgba(255, 255, 255, 1)",
			},
			level: {
				icon: "star",
				type: "circle",
			},
			entry: { layout: "inline", lead: "organization", accent: "none" },
		},
		typography: {
			body: {
				fontFamily: "Noto Serif SC",
				fontWeights: ["400", "700"],
				fontSize: 10.5,
				lineHeight: 1.45,
			},
			heading: {
				fontFamily: "Noto Serif SC",
				fontWeights: ["700"],
				fontSize: 12,
				lineHeight: 1.35,
			},
		},
		notes: "",
		styleRules: [],
	},
};
