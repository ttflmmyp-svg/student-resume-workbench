import { describe, expect, it } from "vitest";
import { splitExperiences } from "./split-experiences";

const spoken =
	"我大一参加学院迎新，负责签到。后来参加市场调查比赛，负责整理问卷。上学期做新能源汽车行业报告，我负责查年报。";

describe("splitExperiences", () => {
	it("splits the shared three-part spoken sample into three editable candidates", () => {
		const candidates = splitExperiences(spoken);

		expect(candidates).toHaveLength(3);
		expect(candidates.map((item) => item.title)).toEqual(["学院迎新", "市场调查比赛", "新能源汽车行业报告"]);
		expect(candidates.map((item) => item.source)).toEqual([
			"我大一参加学院迎新，负责签到",
			"后来参加市场调查比赛，负责整理问卷",
			"上学期做新能源汽车行业报告，我负责查年报",
		]);
		for (const item of candidates) {
			expect(item.id).toBeTruthy();
			expect(item.role).toBe("");
			expect(item.period).toBe("");
			expect(item.contribution).toBe("");
			expect(item.deliverable).toBe("");
		}
	});

	it("keeps one sentence per candidate so the student can merge as needed", () => {
		const candidates = splitExperiences("参加社团迎新，负责签到。随后参加市场调查比赛，负责整理问卷。");

		expect(candidates.map((item) => item.source)).toEqual([
			"参加社团迎新，负责签到",
			"随后参加市场调查比赛，负责整理问卷",
		]);
	});

	it("falls back to the source as the title when no activity stands out", () => {
		const [candidate] = splitExperiences("就是随便聊聊。");

		expect(candidate?.title).toBe("就是随便聊聊");
		expect(candidate?.source).toBe("就是随便聊聊");
	});

	it("returns no candidates for blank input", () => {
		expect(splitExperiences("")).toEqual([]);
		expect(splitExperiences("   \n。")).toEqual([]);
	});

	it("assigns a unique id to each candidate", () => {
		const ids = splitExperiences(spoken).map((item) => item.id);

		expect(new Set(ids).size).toBe(ids.length);
	});
});
