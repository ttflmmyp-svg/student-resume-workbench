import type { StudentProfile } from "@reactive-resume/schema/student-resume";
import { Input } from "@reactive-resume/ui/components/input";

const PROFILE_FIELDS = [
	{ key: "name", label: "姓名", placeholder: "你的姓名", type: "text" },
	{ key: "email", label: "邮箱", placeholder: "you@example.com", type: "email" },
	{ key: "phone", label: "电话", placeholder: "手机号", type: "tel" },
	{ key: "school", label: "学校", placeholder: "学校全称（如「示例大学」）", type: "text" },
	{ key: "major", label: "专业", placeholder: "就读专业", type: "text" },
	{ key: "degree", label: "学历", placeholder: "本科 / 硕士 / 专科", type: "text" },
	{ key: "educationPeriod", label: "就读时间", placeholder: "如「2024.09 至今」", type: "text" },
] as const;

/**
 * 基本信息：姓名、联系方式与教育背景。进入排版页时自动带入简历（姓名/邮箱/电话进基本信息，学校/专业/学历/时间进教育背景），
 * 不用每份简历重填。
 */
export function ProfileForm({
	profile,
	onChange,
}: {
	profile: StudentProfile;
	onChange: (patch: Partial<StudentProfile>) => void;
}) {
	return (
		<section aria-label="基本信息" className="space-y-3 rounded-lg border border-line p-4">
			<h2 className="text-base font-semibold">基本信息</h2>
			<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
				{PROFILE_FIELDS.map((field) => (
					<label key={field.key} className="grid gap-1.5 text-sm font-medium">
						{field.label}
						<Input
							type={field.type}
							value={profile[field.key]}
							placeholder={field.placeholder}
							onChange={(event) => onChange({ [field.key]: event.target.value } as Partial<StudentProfile>)}
						/>
					</label>
				))}
			</div>
			<p className="text-xs text-ink-3">填一次即可，进入排版页会自动带入姓名、联系方式与教育背景。</p>
		</section>
	);
}
