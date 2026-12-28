import type { StudentExperience } from "@reactive-resume/schema/student-resume";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@reactive-resume/ui/components/dialog";
import { entryName, sectionGuides } from "./field-guides";
import { orpc } from "@/libs/orpc/client";

type LibraryPickerProps = {
	selected: readonly StudentExperience[];
	disabled?: boolean;
	onSelect: (entry: StudentExperience) => void;
};

export function LayoutLibraryPicker({ selected, onSelect, disabled }: LibraryPickerProps) {
	const [open, setOpen] = useState(false);
	const library = useQuery({ ...orpc.studentResume.library.queryOptions(), enabled: open });
	const selectedKeys = new Set(selected.map((entry) => entry.type + ":" + entry.id));

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger disabled={disabled} render={<Button variant="secondary" size="sm" />}>
				从经历库添加
			</DialogTrigger>
			<DialogContent closeLabel="关闭经历库">
				<DialogTitle>从经历库添加</DialogTitle>
				{library.isPending ? (
					<p role="status">正在读取经历库…</p>
				) : library.isError ? (
					<div className="space-y-2">
						<p role="alert">经历库读取失败。</p>
						<Button variant="secondary" onClick={() => void library.refetch()}>
							重新加载
						</Button>
					</div>
				) : library.data.length === 0 ? (
					<p>经历库还没有记录。</p>
				) : (
					<ul className="divide-y divide-line">
						{library.data.map((entry) => {
							const key = entry.type + ":" + entry.id;
							const category = sectionGuides.find((guide) => guide.key === entry.type)?.label;
							const name = entryName(entry).trim() || category || "未命名经历";
							const added = selectedKeys.has(key);
							return (
								<li key={key} className="flex items-center justify-between gap-3 py-2">
									<span className="min-w-0 break-words">
										{name}
										<span className="block text-xs text-ink-2">{category}</span>
									</span>
									<Button
										size="sm"
										variant="secondary"
										disabled={added}
										aria-label={`${added ? "已选" : "选择"}：${name}`}
										onClick={() => {
											onSelect(entry);
											setOpen(false);
										}}
									>
										{added ? "已选" : "选择"}
									</Button>
								</li>
							);
						})}
					</ul>
				)}
			</DialogContent>
		</Dialog>
	);
}
