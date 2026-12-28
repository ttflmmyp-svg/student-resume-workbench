import type { TemplatePageProps } from "../../document";
import type { Style } from "../../forme/style-types";
import type { TemplateColorRoles, TemplateStyleSlots } from "../shared/types";
import { useMemo } from "react";
import { deriveCollegeInformation } from "@reactive-resume/resume/college-information";
import { Page, StyleSheet, View } from "#react-pdf-renderer";
import { useRender } from "../../context";
import { resolvedPdfFlowProps } from "../../semantic/adapter";
import { SemanticNodeKeyProvider, useRenderedSectionIds, useResolvedNode } from "../../semantic/context";
import { semanticNodeKeys } from "../../semantic/node-keys";
import { EmailContactItem, PhoneContactItem } from "../shared/contact-item";
import { TemplateProvider } from "../shared/context";
import { filterSections } from "../shared/filtering";
import { getTemplateMetrics } from "../shared/metrics";
import { hasTemplatePicture } from "../shared/picture";
import {
	Bold,
	Heading,
	SemanticContactListView,
	SemanticHeaderPicture,
	SemanticHeaderView,
	SemanticRegionView,
	Text,
} from "../shared/primitives";
import { Section } from "../shared/sections";
import { composeStyles, headerNameLineHeight } from "../shared/styles";
import { useTemplateBase } from "../shared/template-base";

const COLLEGE_GROUPS = [
	{ title: "教育背景", sections: ["education"] },
	{ title: "实践经历", sections: ["experience", "projects", "volunteer"] },
] as const;

type CollegeStyles = Omit<TemplateStyleSlots, "page" | "section" | "sectionHeading"> & {
	page: Style;
	section: Style;
	sectionHeading: Style;
	header: Style;
	picture: Style;
	headerIdentity: Style;
	headerName: Style;
	contactList: Style;
	contactItem: Style;
	contactText: Style;
	informationList: Style;
};

/** College-recommended Chinese format: compact black type, ruled headings and one clear reading column. */
export function CollegePage({ page, pageSize, pageMinHeightStyle, showHeader, pageNumber }: TemplatePageProps) {
	const data = useRender();
	const pageNodeKey = semanticNodeKeys.page(pageNumber);
	const { style: semanticPageStyle, size: semanticPageSize, ...semanticPageProps } = useResolvedNode(pageNodeKey);
	const { colors, styles } = useCollegeTemplate();
	const metrics = getTemplateMetrics(data.metadata.page);
	const sections = useRenderedSectionIds(
		pageNodeKey,
		filterSections([...page.main, ...(page.fullWidth ? [] : page.sidebar)], data),
	);
	const grouped = new Set<string>(["summary", ...COLLEGE_GROUPS.flatMap((group) => group.sections)]);
	const otherSections = sections.filter(
		(section) => !grouped.has(section) && section !== "skills" && section !== "awards",
	);
	const information = deriveCollegeInformation(data).filter((item) => item.label.trim() && item.content.trim());

	return (
		<Page
			{...semanticPageProps}
			size={semanticPageSize ?? pageSize}
			style={composeStyles(styles.page, pageMinHeightStyle, semanticPageStyle)}
		>
			<TemplateProvider pageNodeKey={pageNodeKey} styles={styles} colors={colors}>
				{showHeader && <Header styles={styles} />}
				<SemanticRegionView region="main" style={{ rowGap: metrics.gapY(1.25) }}>
					{COLLEGE_GROUPS.map((group) => {
						const visibleSections = group.sections.filter((section) => sections.includes(section));
						return visibleSections.length > 0 ? (
							<CollegeGroup key={group.title} title={group.title} sections={visibleSections} styles={styles} />
						) : null;
					})}
					{(information.length > 0 || otherSections.length > 0) && (
						<CollegeInformation
							pageNodeKey={pageNodeKey}
							information={information}
							sections={otherSections}
							styles={styles}
						/>
					)}
				</SemanticRegionView>
			</TemplateProvider>
		</Page>
	);
}

function CollegeInformation({
	pageNodeKey,
	information,
	sections,
	styles,
}: {
	pageNodeKey: string;
	information: { id: string; label: string; content: string }[];
	sections: readonly string[];
	styles: CollegeStyles;
}) {
	const nodeKey = semanticNodeKeys.section(pageNodeKey, "skills");
	const resolved = useResolvedNode(nodeKey);
	return (
		<SemanticNodeKeyProvider nodeKey={nodeKey}>
			<View
				{...resolvedPdfFlowProps(resolved)}
				data-resume-node={nodeKey}
				style={composeStyles(styles.section, resolved.style)}
			>
				<Heading bindSemanticNode={false} style={composeStyles(styles.sectionHeading)}>
					其他信息
				</Heading>
				<View style={styles.informationList}>
					{information.map((item) => (
						<Text key={item.id} bindSemanticNode={false}>
							<Bold bindSemanticNode={false}>{item.label}：</Bold>
							{item.content}
						</Text>
					))}
				</View>
				{sections.map((section) => (
					<Section key={section} section={section} placement="main" showHeading={false} />
				))}
			</View>
		</SemanticNodeKeyProvider>
	);
}

function CollegeGroup({
	title,
	sections,
	styles,
}: {
	title: string;
	sections: readonly string[];
	styles: CollegeStyles;
}) {
	return (
		<View style={composeStyles(styles.section)}>
			<Heading style={composeStyles(styles.sectionHeading)}>{title}</Heading>
			{sections.map((section) => (
				<Section key={section} section={section} placement="main" showHeading={false} />
			))}
		</View>
	);
}

function Header({ styles }: { styles: CollegeStyles }) {
	const { basics, picture } = useRender();
	return (
		<SemanticHeaderView reservePictureSpace={false} style={styles.header}>
			{hasTemplatePicture(picture) && <SemanticHeaderPicture src={picture.url} style={styles.picture} />}
			<View style={styles.headerIdentity}>
				<Heading style={styles.headerName}>{basics.name}</Heading>
				<SemanticContactListView style={styles.contactList}>
					<PhoneContactItem
						phone={basics.phone}
						prefix="电话："
						style={styles.contactItem}
						textStyle={styles.contactText}
					/>
					<EmailContactItem
						email={basics.email}
						prefix="电子邮件："
						style={styles.contactItem}
						textStyle={styles.contactText}
					/>
				</SemanticContactListView>
			</View>
		</SemanticHeaderView>
	);
}

function useCollegeTemplate() {
	const { picture, metadata, r, foreground, background, metrics, base } = useTemplateBase();
	return useMemo(() => {
		const pictureVisible = hasTemplatePicture(picture);
		const pictureHeight = picture.size / picture.aspectRatio;
		const colors: TemplateColorRoles = { foreground, background, primary: foreground };
		const styles = StyleSheet.create({
			...base,
			page: {
				...base.page,
				paddingHorizontal: metrics.page.paddingHorizontal,
				paddingVertical: metrics.page.paddingVertical,
				rowGap: metrics.gapY(1.5),
			},
			header: { alignItems: "center", ...(pictureVisible ? { minHeight: pictureHeight } : {}) },
			headerIdentity: {
				width: "100%",
				...(pictureVisible ? { height: pictureHeight } : {}),
				alignItems: "center",
				justifyContent: "flex-start",
				paddingTop: pictureVisible ? pictureHeight * 0.25 : 0,
				rowGap: metrics.gapY(0.35),
			},
			headerName: {
				fontSize: metadata.typography.heading.fontSize * 1.35,
				fontWeight: metadata.typography.heading.fontWeights.at(-1) ?? "700",
				lineHeight: headerNameLineHeight,
				textAlign: "center",
			},
			contactList: {
				flexDirection: r.row,
				flexWrap: "wrap",
				justifyContent: "center",
				rowGap: metrics.gapY(0.25),
				columnGap: metrics.gapX(2),
			},
			contactItem: { flexDirection: r.row, alignItems: "center" },
			contactText: { fontSize: metadata.typography.body.fontSize, flexShrink: 1 },
			informationList: { rowGap: metrics.gapY(0.25) },
			section: { flexDirection: "column", rowGap: metrics.gapY(0.5) },
			sectionHeading: {
				fontSize: metadata.typography.heading.fontSize * 0.92,
				fontWeight: metadata.typography.heading.fontWeights.at(-1) ?? "700",
				borderBottomWidth: 0.8,
				borderBottomColor: foreground,
				paddingBottom: metrics.gapY(0.25),
				textAlign: r.sectionHeadingTextAlign,
			},
			sectionItems: { rowGap: metrics.itemGapY * 0.75 },
			item: { rowGap: metrics.gapY(0.25) },
			inlineItemHeaderLeading: { flexShrink: 1, fontWeight: metadata.typography.body.fontWeights.at(-1) ?? "700" },
			inlineItemHeaderTrailing: { flexGrow: 1, flexShrink: 0, textAlign: r.rtl ? "left" : "right" },
			levelContainer: { width: "100%" },
			levelItem: { borderColor: foreground },
			levelItemActive: { backgroundColor: foreground },
		});
		return {
			colors,
			styles: { ...styles, icon: { display: "none" } } satisfies CollegeStyles,
		};
	}, [picture, metadata, r, foreground, background, metrics, base]);
}
