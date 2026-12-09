# 学生简历工作台

面向第一次准备实习或求职的学生。先把课程、比赛、社团或实习经历存下来，再按目标岗位挑选和精修。左侧编辑，右侧预览。确认采用的文案进入当前简历，经历库保留原话，换岗位后可以继续使用同一批素材。

首版交付范围是电脑端网页工作台。选择经历、填写名称并点「进入排版页」时创建简历。排版编辑器自动保存，可以从文档列表重新打开。在首页「经历库」保存的经历原话随账号保存，重新登录后可查看。未完成的简历工作稿在当前标签页自动暂存。原标签页里仍有旧经历时，经历库会显示保存到账号的按钮。

## 首版功能

| 环节 | 学生怎么用 |
| --- | --- |
| 经历库 | 登录后从首页添加经历，补充本人做过的事、产出和原话。可以先录经历，之后再填目标岗位。 |
| 岗位推荐 | 填写目标岗位或粘贴岗位描述，查看推荐理由，也可手动选择条目。 |
| 逐段精修 | 生成候选文案，对照原话核对分工、行动和数字。本人确认后再加入简历。 |
| 排版交付 | 编辑基本信息和教育背景，调整经历顺序，检查右侧预览并下载 PDF。首版目标是一套中文单栏 A4 模板，配合超页提示。 |

前期骨架沿用 Reactive Resume 6.1.2 的登录、编辑器、PDF 预览和导出，并接入账号自己的模型配置。组员用同一份虚构样例验收后，再完善经历库、精修提示词、中文模板和工作台。 [分工、共享样例和接口](协作与接口.md)

每个 PR 由 GitHub Actions 在 Linux 上检查共享 schema、服务端 API 和网页类型，并验证共享样例到简历数据的转换。上游的发布和维护工作流保存在 `.github/workflows-upstream/` 供参考；课程仓库只启用本项目检查流程。

## 本地启动

在 Linux 或 Windows 的 WSL2 Ubuntu 中运行下列命令。先准备 Git、Node.js 26、pnpm 12.23.0、OpenSSL，以及已启动的 Docker 和 Compose。Windows 组员可以把代码克隆到 WSL 的 Linux 文件系统。

1. 在 GitHub 接受私有仓库邀请，用仓库页面的 **Code** 地址克隆，然后在仓库根目录确认工具版本并安装依赖。

   ```bash
   node --version
   pnpm --version
   docker compose version
   pnpm install --frozen-lockfile
   ```

   如果还没有 pnpm，可在 Node.js 26 环境运行 `npm install --global pnpm@12.23.0`。

2. 启动 PostgreSQL。应用文件存到本地 `data/`，开发时可以只启动这一个容器。

   ```bash
   docker compose -f compose.dev.yml up -d --wait postgres
   ```

3. 首次启动生成本机环境。已有 `.env.local` 时保留其中的现有密钥，并核对数据库连接和存储配置。

   ```bash
   if [ ! -e .env.local ]; then
     (
       umask 077
       cat > .env.local <<EOF
   APP_URL=http://localhost:3000
   DATABASE_URL=postgresql://postgres:postgres@localhost:5432/postgres
   STORAGE_BACKEND=local
   AUTH_SECRET=$(openssl rand -hex 32)
   ENCRYPTION_SECRET=$(openssl rand -hex 32)
   EOF
     )
   fi
   ```

4. 运行 `pnpm dev`，打开 [本地工作台](http://localhost:3000)。服务首次启动时会应用数据库迁移。注册本地账号后，去运行 `pnpm dev` 的终端取邮箱验证链接，再登录并进入工作台。

`.env.local` 已被 Git 忽略。保留本机的 `ENCRYPTION_SECRET`，原版用它保护所保存的个人模型密钥。 [上游开发说明](docs/contributing/development.mdx)

## 验收骨架

1. 登录后进入 **文档 → 新建简历（已有文档时点 New document）→ 从我的经历生成 → 继续**，再点 **打开样例 → 载入三段样例**，以「行业研究助理」为目标点击**推荐经历**，检查推荐理由能对应到本人贡献。
2. 勾选两段经历，填好简历名称，点**进入排版页**。在排版页的**经历精修**中逐段生成或手写草稿，核对原话后点**确认加入简历**。调整顺序和模板，检查预览并下载 PDF。从文档列表重新打开这份简历，核对正文和版式。
3. 回到经历库核对三段原话，换一个岗位，再从同一批经历中选择。检查针对岗位写的文案没有覆盖经历原话。同一浏览器标签页内，刷新页面或往返 AI 设置后可以继续编辑。
4. 切到普通模式，将测试限定在虚构资料。通过**配置 AI**打开原版设置页，点**添加连接**，填写自己的服务商、模型、API Key 和适用的 Base URL，再点**保存并测试**。返回工作台，发起一次真实的推荐或精修请求。连接缺失或请求失败时应有提示，已有输入仍可编辑。模型服务商可能按个人账号计费。 [上游 AI 配置说明](docs/guides/using-ai.mdx)

组员合并完成后，请两位非组员独立试用，记录卡点、意见和改后复测结果。

## 上游

本项目基于 Reactive Resume 6.1.2。 [上游项目](https://github.com/reactive-resume/reactive-resume) · [上游 README](README.upstream.md) · [MIT 许可证](LICENSE)
