# C 字段表与迁移说明

- 负责人：C（pineapple-snow6）
- 分支：feat/experience-library
- 对应提交：5edcb6c `feat: persist experience batches with stable IDs`
- 依据文件：`packages/db/src/schema/student-experience.ts`、`migrations/20261222092325_bitter_stepford_cuckoos/migration.sql`

---

## 一、字段表

### 1. 新表 `student_experience_batch`（录入批次）

| 字段名       | 类型（SQL）              | 约束                                          | 说明                                                    |
| ------------ | ------------------------ | --------------------------------------------- | ------------------------------------------------------- |
| `user_id`    | text                     | NOT NULL；外键 → `user.id`，ON DELETE CASCADE | 账号归属，复合主键之一                                  |
| `id`         | text                     | NOT NULL                                      | 批次稳定 ID（前端 `crypto.randomUUID()`），复合主键之一 |
| `text`       | text                     | NOT NULL                                      | 本批次的校对全文（原始口述长文）                        |
| `created_at` | timestamp with time zone | NOT NULL，DEFAULT now()                       | 创建时间                                                |

- 复合主键：`PRIMARY KEY (user_id, id)`
- 外键：`user_id → user.id`（约束名 `student_experience_batch_user_id_user_id_fkey`，ON DELETE CASCADE）

### 2. 新列 `student_experience.batch_id`

| 字段名     | 类型（SQL） | 约束                | 说明                                                |
| ---------- | ----------- | ------------------- | --------------------------------------------------- |
| `batch_id` | text        | 可空（无 NOT NULL） | 关联到 `student_experience_batch.id`；旧经历为 NULL |

> 注意：`batch_id` 是**普通文本列，不是外键**（schema 里 `pg.text("batch_id")` 没有 `.references(...)`），与 `student_experience_batch.id` 之间无数据库级引用约束。

### 3. `student_experience` 现有字段对照

| 字段名       | 类型（SQL）              | 约束                                          | 说明                                                                                         |
| ------------ | ------------------------ | --------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `user_id`    | text                     | NOT NULL；外键 → `user.id`，ON DELETE CASCADE | 账号归属，复合主键之一（外键在更早的迁移中已建）                                             |
| `id`         | text                     | NOT NULL                                      | 经历条目稳定 ID（前端 `crypto.randomUUID()`），复合主键之一                                  |
| `batch_id`   | text                     | 可空（**本次新增**）                          | 关联原录入批次                                                                               |
| `data`       | jsonb                    | NOT NULL                                      | 整条经历；TS 类型为 `StudentExperience`（四类判别联合 project / campus / education / skill） |
| `created_at` | timestamp with time zone | NOT NULL，DEFAULT now()                       | 创建时间                                                                                     |

- 复合主键：`PRIMARY KEY (user_id, id)`（不变）

---

## 二、迁移说明

### 1. 迁移文件路径

```
migrations/20261222092325_bitter_stepford_cuckoos/
├── migration.sql    # 正向迁移 SQL（本次新增的建表 + 加列 + 外键）
└── snapshot.json    # drizzle-kit 全库 schema 快照（生成/漂移检测用，非手工编辑）
```

### 2. up 原样 SQL

```sql
CREATE TABLE "student_experience_batch" (
	"user_id" text,
	"id" text,
	"text" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_experience_batch_pkey" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
ALTER TABLE "student_experience" ADD COLUMN "batch_id" text;--> statement-breakpoint
ALTER TABLE "student_experience_batch" ADD CONSTRAINT "student_experience_batch_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;
```

### 3. 回滚（down）说明

`migration.sql` 里**没有 down 段**（drizzle-kit 默认只生成正向迁移）。如需回滚，需手工按逆序执行以下 SQL（本仓库未提供，仅作参考）：

```sql
ALTER TABLE "student_experience_batch" DROP CONSTRAINT "student_experience_batch_user_id_user_id_fkey";
ALTER TABLE "student_experience" DROP COLUMN "batch_id";
DROP TABLE "student_experience_batch";
```

### 4. 旧数据兼容说明

- `batch_id` 是可空列（`ADD COLUMN "batch_id" text`，无 NOT NULL）：已有的 `student_experience` 行会得到 `NULL`，**不会被拒绝、无需回填**，旧「无批次」经历照常读取。
- 新表 `student_experience_batch` 是全新的空表，不影响任何现有数据。
- `student_experience` 的复合主键 `(user_id, id)` 不变，旧接口 `addExperiences` 的 `onConflictDoNothing`（新增不覆盖）语义不变。
- `data` 列在 TS 层从 `Experience` 改成了 `StudentExperience`（四类判别联合，提交 be02fce），但 **SQL 层仍是 `jsonb`，未产生新的 SQL 迁移**；旧经历（无 `type` 字段）读库时由 `normalizeStudentExperience` 补成 `type: "project"` 来兼容。
- `student_experience` 与 `student_experience_batch` 之间**没有外键**，`student_layout` 也只内嵌 `context` jsonb 快照、不引用 `student_experience`——因此硬删经历条目不会影响已生成简历的布局快照与正文。
