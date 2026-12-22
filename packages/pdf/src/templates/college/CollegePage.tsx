import type { TemplatePageProps } from "../../document";
import type { Style } from "../../forme/style-types";
import type { TemplateColorRoles, TemplateStyleSlots } from "../shared/types";
import { useMemo } from "react";
import { Page, StyleSheet, View } from "#react-pdf-renderer";
import { useRender } from "../../context";
import { useRenderedSectionIds, useResolvedNode } from "../../semantic/context";
import { semanticNodeKeys } from "../../semantic/node-keys";
import {
	CustomFieldContactItem,
	EmailContactItem,
	LocationContactItem,
	PhoneContactItem,
	WebsiteContactItem,
} from "../shared/contact-item";
import { TemplateProvider } from "../shared/context";
import { filterSections } from "../shared/filtering";
import { getTemplateMetrics } from "../shared/metrics";
import { hasTemplatePicture } from "../shared/picture";
import {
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

type CollegeStyles = Omit<TemplateStyleSlots, "page"> & {
	page: Style;
	header: Style;
	picture: Style;
	headerIdentity: Style;
	headerName: Style;
	headerHeadline: Style;
	contactList: Style;
	contactItem: Style;
	contactText: Style;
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

	return (
		<Page
			{...semanticPageProps}
			size={semanticPageSize ?? pageSize}
			style={composeStyles(styles.page, pageMinHeightStyle, semanticPageStyle)}
		>
			<TemplateProvider pageNodeKey={pageNodeKey} styles={styles} colors={colors}>
				{showHeader && <Header styles={styles} />}
				<SemanticRegionView region="main" style={{ rowGap: metrics.gapY(1.25) }}>
					{sections.map((section) => (
						<Section key={section} section={section} placement="main" />
					))}
				</SemanticRegionView>
			</TemplateProvider>
		</Page>
	);
}

function Header({ styles }: { styles: CollegeStyles }) {
	const { basics, picture } = useRender();
	return (
		<SemanticHeaderView style={styles.header}>
			{hasTemplatePicture(picture) && <SemanticHeaderPicture src={picture.url} style={styles.picture} />}
			<View style={styles.headerIdentity}>
				<Heading style={styles.headerName}>{basics.name}</Heading>
				{basics.headline && <Text style={styles.headerHeadline}>{basics.headline}</Text>}
				<SemanticContactListView style={styles.contactList}>
					<PhoneContactItem phone={basics.phone} style={styles.contactItem} textStyle={styles.contactText} />
					<EmailContactItem email={basics.email} style={styles.contactItem} textStyle={styles.contactText} />
					<WebsiteContactItem website={basics.website} style={styles.contactItem} textStyle={styles.contactText} />
					<LocationContactItem location={basics.location} style={styles.contactItem} textStyle={styles.contactText} />
					{basics.customFields.map((field) => (
						<CustomFieldContactItem
							key={field.id}
							field={field}
							style={styles.contactItem}
							textStyle={styles.contactText}
						/>
					))}
				</SemanticContactListView>
			</View>
		</SemanticHeaderView>
	);
}

function useCollegeTemplate() {
	const { metadata, r, foreground, background, metrics, base } = useTemplateBase();
	return useMemo(() => {
		const colors: TemplateColorRoles = { foreground, background, primary: foreground };
		const styles = StyleSheet.create({
			...base,
			page: {
				...base.page,
				paddingHorizontal: metrics.page.paddingHorizontal,
				paddingVertical: metrics.page.paddingVertical,
				rowGap: metrics.gapY(1.5),
			},
			header: { alignItems: "center" },
			headerIdentity: { width: "100%", alignItems: "center", rowGap: metrics.gapY(0.35) },
			headerName: {
				fontSize: metadata.typography.heading.fontSize * 1.35,
				fontWeight: metadata.typography.heading.fontWeights.at(-1) ?? "700",
				lineHeight: headerNameLineHeight,
				textAlign: "center",
			},
			headerHeadline: { textAlign: "center", fontSize: metadata.typography.body.fontSize },
			contactList: {
				flexDirection: r.row,
				flexWrap: "wrap",
				justifyContent: "center",
				rowGap: metrics.gapY(0.25),
				columnGap: metrics.gapX(2),
			},
			contactItem: { flexDirection: r.row, alignItems: "center" },
			contactText: { fontSize: metadata.typography.body.fontSize, flexShrink: 1 },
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
	}, [metadata, r, foreground, background, metrics, base]);
}
