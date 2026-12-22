import { describe, expect, it } from "vite-plus/test";
import { parseCollegeEducationDescription } from "./college-content";

describe("college education description", () => {
	it("separates courses, honors and student positions", () => {
		expect(
			parseCollegeEducationDescription(
				"<p>主修消费者行为、市场调研与数据分析；获校级二等奖学金，担任学院学生会宣传部干事。</p>",
			),
		).toEqual({
			coreCourses: ["消费者行为、市场调研与数据分析"],
			honors: ["校级二等奖学金"],
			positions: ["学院学生会宣传部干事"],
			remaining: [],
		});
	});

	it("keeps unrelated education details", () => {
		expect(parseCollegeEducationDescription("核心课程：微观经济学、高等数学；预计明年毕业")).toEqual({
			coreCourses: ["微观经济学、高等数学"],
			honors: [],
			positions: [],
			remaining: ["预计明年毕业"],
		});
	});
});
