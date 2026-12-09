import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { AppShell } from "./-components/app-shell";
import { createNoindexFollowMeta } from "@/libs/seo";

export const Route = createFileRoute("/dashboard")({
	component: RouteComponent,
	beforeLoad: ({ context, location }) => {
		if (!context.session) throw redirect({ to: "/auth/login", search: { callbackURL: location.href }, replace: true });
		if (/^\/dashboard\/(applications|career|settings\/profile)(?:\/|$)/.test(location.pathname)) throw redirect({ to: "/dashboard", replace: true });
		return { session: context.session };
	},
	head: () => ({
		meta: [createNoindexFollowMeta()],
	}),
});

function RouteComponent() {
	const { session } = Route.useRouteContext();
	return (
		<AppShell key={session.user.id}>
			<Outlet />
		</AppShell>
	);
}
