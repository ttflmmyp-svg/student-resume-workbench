# 四人并行开发与提交

## 仓库所有者邀请四人

打开[仓库访问设置](https://github.com/ttflmmyp-svg/student-resume-workbench/settings/access)，在 Settings → Collaborators → Add people 依次搜索四人的 GitHub 用户名，核对账号后发出邀请，确认各自接受并能看到 Code 页面。个人私有仓库的协作者可推送代码。分支名用于分工，四人都能看到其他分支。

当前私有仓库套餐没有强制分支保护。团队约定所有改动通过 PR 进入 main。D 负责核对最新检查和评审状态。仓库所有者后续如有权限可在 Settings → Branches 对 main 启用须经 PR、一次批准、分支最新及必需检查 check。

## 第一次切换

按[环境指南](01-环境搭建与首次运行.md)克隆，下面四行只选自己的一行。远程分支已由负责人准备，第一次切换时 Git 会自动跟踪同名远程分支。

```bash
git switch feat/experience-writing
git switch feat/resume-layout
git switch feat/experience-library
git switch feat/workbench
```

运行 `git status -sb` 确认当前分支。首次使用 Git 时，用 `git config user.name "你的名字"` 和 `git config user.email "你的 GitHub 提交邮箱"` 配置当前仓库身份。

## 每轮开发

1. 工作区干净后运行 `git fetch origin` 和 `git merge origin/main`。已有本地改动先按文件提交到个人分支。多人改动同一个接口前，先在群里写清字段、调用方、样例、兼容方法，等 D 安排独立接口 PR。
2. 运行 `git diff` 检查变化，使用 `git add -- 文件路径` 逐个加入，`git diff --cached` 核对。只提交虚构材料，排除密钥、本机环境、录音和运行数据。
3. 例如 A 使用 `git commit -m "feat: improve follow-up questions for group projects"`。运行下面的检查并完成自己任务书的手工测试。
4. 再次同步 main。遇到冲突先运行 `git status`，与对应负责人逐段确认，去掉冲突标记，逐个 git add 后执行 `git merge --continue`。需要回到合并前时用 `git merge --abort`。重新验证后 `git push -u origin HEAD`。
5. 在 GitHub → Pull requests → New pull request，base 选择 main，compare 选择个人分支，按模板附上实际结果。检查失败时打开 Actions 里第一个失败步骤，在原分支修复并推送，原 PR 会更新。

```bash
pnpm exec turbo run typecheck --filter=@reactive-resume/schema --filter=@reactive-resume/api --filter=web
pnpm --filter @reactive-resume/schema exec vp test run src/student-resume.test.ts
pnpm --filter web exec vp test run src/features/student-resume/
```

## D 的合并顺序

优先合入向后兼容的共享接口和迁移，随后合入 A、C、B 的独立改动，最后串接 D 的页面。D 的 PR 由 A、B 或 C 中受影响者复核。每次只合一个，检查最新提交的 check 全绿、复核意见已解决、[基础样例](04-公共样例与验收标准.md)通过。选 Create a merge commit，保留个人分支和提交记录。后续 PR 同步新的 main 再测。

主流程回归时先暂停后续合并，在 PR 页面用 Revert 创建回退 PR 或提交小修复。涉及数据库时 C 先检查旧代码可读性，保留已有数据，用后续迁移修复。
