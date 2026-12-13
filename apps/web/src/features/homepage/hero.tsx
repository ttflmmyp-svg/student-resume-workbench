import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouteContext } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useIsClient } from "usehooks-ts";
import { toast } from "@reactive-resume/ui/components/toast";
import { prefersReducedMotion, SCENE } from "./scroll";
import { Sheet } from "./sheet";
import { CtaLink } from "./ui";
import { authClient } from "@/libs/auth/client";
import { sessionQueryKey } from "@/libs/root-context";

/** The four lines of the headline; the footer repeats them. Lines 2 and 4 are highlighted. */
export const getHeadline = () => ["把课程、比赛、社团", "都写进简历", "换一个岗位", "还能接着用"] as const;

/**
 * 00 Hero. A student resume page sits in the centre, with the headline split to either side and the call to action
 * below it.
 */
export function Hero() {
	const ref = useRef<HTMLElement>(null);

	useEffect(() => {
		const section = ref.current;
		if (!section) return;
		if (prefersReducedMotion()) return void section.style.setProperty("--ld", "1");
		const timer = window.setTimeout(() => section.style.setProperty("--ld", "1"), 120);
		return () => window.clearTimeout(timer);
	}, []);

	const headline = getHeadline();

	return (
		<section
			ref={ref}
			id="top"
			data-scene={SCENE.hero}
			data-pin
			aria-labelledby="hero-title"
			className="relative h-[170vh] min-[900px]:h-[220vh]"
		>
			{/* --pt is the page's centre. Below 900px it sits under the stacked headline (128px + three 10vw lines). */}
			<div className="min-[900px]:short:[--pw:min(24vw,40vh)] sticky top-0 h-svh overflow-clip [--e2:clamp(0,(var(--p)-.16)/.6,1)] [--e:clamp(0,(var(--p)-.03)/.5,1)] [--pt:calc(144px+30vw+var(--pw)*.647)] [--pw:min(46vw,30vh)] motion-reduce:[--ld:1] min-[900px]:[--pt:50%] min-[900px]:[--pw:min(24vw,46vh)]">
				<div className="hero-page absolute top-(--pt) left-1/2 aspect-[612/792] w-(--pw) rounded-paper shadow-paper">
					<Sheet />
				</div>

				<h1
					id="hero-title"
					className="absolute inset-x-(--gutter) top-32 font-display text-[8vw] leading-[1.05] font-light text-ink min-[900px]:sr-only"
				>
					{headline[0]} <br className="min-[900px]:hidden" />
					<em className="text-accent-text">{headline[1]}</em> <br className="min-[900px]:hidden" />
					{headline[2]} <em className="text-accent-text">{headline[3]}</em>
				</h1>

				{/* The headline, drawn as two halves either side of the page (below 900px, stacked above it). Both halves share one
				    size; a translation too long for its side wraps instead of running off screen. */}
				<div
					aria-hidden="true"
					className="hero-headline-start absolute end-[calc(50%+var(--pw)/2+2.6vw)] top-1/2 hidden max-w-[calc(50vw-var(--pw)/2-2.6vw-var(--gutter))] text-end text-[3.4vw] leading-none text-balance text-ink min-[900px]:block"
				>
					<span className="font-anybody block font-light tracking-[-.025em] [font-stretch:calc(112%-var(--e)*12%)]">
						{headline[0]}
					</span>
					<span className="block font-display tracking-[-.02em] text-accent-text italic">{headline[1]}</span>
				</div>
				<div
					aria-hidden="true"
					className="absolute start-[calc(50%+var(--pw)/2+2.6vw)] top-1/2 hidden max-w-[calc(50vw-var(--pw)/2-2.6vw-var(--gutter))] [transform:translate(calc(var(--dir)*(1-var(--e))*6vw),-50%)] text-[3.4vw] leading-none text-balance opacity-[clamp(0,(var(--e)-.5)*3,1)] [transition:transform_.45s_var(--ease)] min-[900px]:block"
				>
					<span className="font-anybody block tracking-[-.025em] text-ink">{headline[2]}</span>
					<span className="block font-display tracking-[-.02em] text-accent-text italic">{headline[3]}</span>
				</div>

				<div className="absolute inset-x-(--gutter) bottom-[clamp(20px,4vh,40px)] z-2 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
					<p className="max-w-full font-display text-base leading-[1.45] text-pretty text-ink-2 min-[900px]:max-w-[min(25em,calc(50vw-var(--pw)/2-5vw))] min-[900px]:text-[clamp(17px,1.3vw,20px)]">
						把课程报告、比赛和社团经历记下来，按目标岗位挑选精修，生成一份可以投递的 PDF 简历。免费、无广告。
					</p>
					<div className="flex flex-col items-end gap-2">
						<CtaLink size="hero" />
						<GuestLink />
					</div>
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
