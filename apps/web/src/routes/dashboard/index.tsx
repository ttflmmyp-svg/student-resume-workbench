import { createFileRoute, redirect } from "@tanstack/react-router";
import { legacyDocumentsSearch } from "./-documents-search";
import { StudentResumeWorkbench } from "@/features/student-resume/workbench";
import { getPageTitle } from "@/libs/seo";

export const Route = createFileRoute("/dashboard/")({
	head: () => ({ meta: [{ title: getPageTitle("经历库") }] }),
	validateSearch: (search: Record<string, unknown>) => ({ documents: legacyDocumentsSearch(search) }),
	beforeLoad: ({ search }) => {
		if (search.documents) throw redirect({ to: "/dashboard/documents", search: search.documents, replace: true });
	},
	component: () => <StudentResumeWorkbench libraryOnly />,
});
