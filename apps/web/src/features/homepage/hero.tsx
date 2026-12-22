import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouteContext } from "@tanstack/react-router";
import { useState } from "react";
import { useIsClient } from "usehooks-ts";
import { toast } from "@reactive-resume/ui/components/toast";
import { SCENE } from "./scroll";
import { Sheet } from "./sheet";
import { CtaLink, Doodle } from "./ui";
import { authClient } from "@/libs/auth/client";
import { sessionQueryKey } from "@/libs/root-context";

/** The headline shown in the hero and the footer. */
export const getHeadline = () => "走过的每一步，都算数";

/**
 * 00 Hero. Scroll-driven: the headline starts centred with a paper plane beside it, then moves to the top as the plane
 * glides down to the resume, which fades in with its corner doodles and the call to action.
 */
export function Hero() {
	return (
		<section
			id="top"
			data-scene={SCENE.hero}
			data-pin
			aria-labelledby="hero-title"
			className="relative h-[170vh] min-[900px]:h-[220vh]"
		>
			<div className="sticky top-0 h-svh overflow-clip [--e:clamp(0,(var(--p)-.08)/.45,1)] [--pw:min(40vw,46vh)] [--resume:clamp(0,(var(--e)-.3)/.55,1)]">
				<h1
					id="hero-title"
					className="absolute top-[calc(50%-(var(--e)*32vh))] left-1/2 z-10 -translate-x-1/2 -translate-y-1/2 text-center font-display text-[clamp(30px,6vw,64px)] leading-[1.1] font-light tracking-[-.01em] whitespace-nowrap text-ink"
				>
					走过的每一步，都算数
				</h1>

				<Doodle
					name="plane"
					wipe="1"
					eager
					sizes="8vw"
					className="top-[40vh] left-[22vw] w-[8vw] [transform:rotate(calc(-10deg-var(--e)*30deg))_translate(calc(var(--e)*(31vw+var(--pw)/2)),calc(var(--e)*(17vh+var(--pw)*0.647)))]"
				/>

				<div className="hero-page absolute top-[56vh] left-1/2 aspect-[612/792] w-(--pw) -translate-x-1/2 -translate-y-1/2 scale-[calc(.92+.08*var(--resume))] opacity-(--resume)">
					<Sheet />
				</div>

				<Doodle
					name="paperclip"
					wipe="var(--resume)"
					sizes="5vw"
					className="top-[calc(56vh-var(--pw)*0.647-3vh)] left-[calc(50%-var(--pw)/2-2vw)] w-[5vw]"
				/>
				<Doodle
					name="note"
					wipe="var(--resume)"
					sizes="7vw"
					className="top-[56vh] left-[calc(50%-var(--pw)/2-24vw)] w-[7vw] -translate-y-1/2"
				/>
				<Doodle name="pencil" wipe="var(--resume)" sizes="6vw" className="right-[13vw] bottom-[3vh] w-[6vw]" />

				<span className="absolute top-[56vh] right-[calc(50%+var(--pw)/2+2.5vw)] hidden -translate-y-1/2 text-end font-display text-[clamp(20px,2.4vw,32px)] text-ink-2 opacity-(--resume) min-[900px]:block">
					第一份简历，
				</span>
				<span className="absolute top-[56vh] left-[calc(50%+var(--pw)/2+2.5vw)] hidden -translate-y-1/2 text-start font-display text-[clamp(20px,2.4vw,32px)] text-ink-2 opacity-(--resume) min-[900px]:block">
					从这里开始，
				</span>

				<p className="absolute bottom-[clamp(20px,5vh,44px)] left-(--gutter) max-w-[30em] font-display text-[clamp(15px,1.3vw,18px)] leading-relaxed text-pretty text-ink-2 opacity-(--resume)">
					把课程、比赛、社团的经历，按岗位挑好、精修，生成一份能投的 PDF 简历。
				</p>

				<div className="absolute right-(--gutter) bottom-[clamp(20px,5vh,44px)] flex flex-col items-end gap-2 opacity-(--resume)">
					<CtaLink size="hero" />
					<GuestLink />
				</div>
			</div>
		</section>
	);
}

/**
 * "Try it without an account", under the hero's call to action, where the server allows guests: a guest session opens
 * Documents, and signing up later keeps the work. The build's prerendered page has no route to read flags from, so
 * the link appears once the live page has loaded.
 */
function GuestLink() {
	return useIsClient() ? <GuestLinkButton /> : null;
}

function GuestLinkButton() {
	const { flags, session } = useRouteContext({ strict: false });
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const [pending, setPending] = useState(false);
	if (!flags?.allowGuestLogin || session) return null;

	const failed = (message?: string) => {
		setPending(false);
		toast.add({ type: "error", description: message || t`Couldn't continue as a guest. Try again.` });
	};
	const start = async () => {
		setPending(true);
		try {
			const { error } = await authClient.signIn.anonymous();
			if (error) return failed(error.message);
			await queryClient.invalidateQueries({ queryKey: sessionQueryKey });
			void navigate({ to: "/dashboard" });
		} catch {
			failed();
		}
	};

	return (
		<button
			type="button"
			disabled={pending}
			onClick={() => void start()}
			className="font-ui text-sm text-ink-2 underline underline-offset-3 transition-colors hover:text-ink disabled:opacity-60"
		>
			<Trans>Try it without an account</Trans>
		</button>
	);
}
