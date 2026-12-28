// @vitest-environment happy-dom
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vite-plus/test";
import { studentResumeSample } from "@reactive-resume/schema/student-resume";
import { LayoutLibraryPicker } from "./layout-library-picker";

const query = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-query", () => ({ useQuery: query }));
vi.mock("@/libs/orpc/client", () => ({
	orpc: { studentResume: { library: { queryOptions: () => ({}) } } },
}));

it("loads the read-only library on open and only selects an unselected type and ID", () => {
	const project = studentResumeSample.experiences.find((entry) => entry.type === "project");
	if (!project) throw new Error("Missing sample project");
	const campus = { ...project, type: "campus" as const, title: "迎新活动", organization: "学生会" };
	const onSelect = vi.fn();
	query.mockReturnValue({ data: [project, campus] });
	render(<LayoutLibraryPicker selected={[project]} onSelect={onSelect} />);
	expect(query).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false }));
	fireEvent.click(screen.getByRole("button", { name: "从经历库添加" }));
	expect(query).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: true }));
	const alreadySelected = screen.getByRole("button", { name: "已选：" + project.title });
	expect(alreadySelected).toBeDisabled();
	fireEvent.click(alreadySelected);
	expect(onSelect).not.toHaveBeenCalled();
	fireEvent.click(screen.getByRole("button", { name: "选择：迎新活动" }));
	expect(onSelect).toHaveBeenCalledExactlyOnceWith(campus);
});

it("offers a retry when the library request fails", () => {
	const refetch = vi.fn();
	query.mockReturnValue({ isError: true, refetch });
	render(<LayoutLibraryPicker selected={[]} onSelect={vi.fn()} />);
	fireEvent.click(screen.getByRole("button", { name: "从经历库添加" }));
	expect(screen.getByRole("alert")).toHaveTextContent("经历库读取失败");
	fireEvent.click(screen.getByRole("button", { name: "重新加载" }));
	expect(refetch).toHaveBeenCalledOnce();
});
