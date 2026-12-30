# Todo Things

面向个人的任务管理工具，参考 Things 3 的收集、整理、计划、执行和归档流程。首版覆盖 Mac 浏览器和 iPhone PWA，桌面端为 Tauri 2 + SQLite（旧 Dexie 数据经首启迁移入口导入，实际导入按主人指示暂缓）。目前已迁移为 pnpm Workspace + Turborepo 多包工程（M2–M4 已验证，M5 桌面接入大体完成：退出排空、备份导出/导入、SQLite 默认存储与 `.app` 打包已实测；四期桌面原生入口（全局快捷键快速入口小窗、`todo-things://` 深链、原生菜单栏、单实例）已实现，Rust 侧队列与插件事件、前端命令分发已在 Chromium 注入 mock 下端到端实测，锁屏下的真实窗口交互待主人验证）。五期只读系统集成：系统日历事件（Today/计划视图只读展示，EventKit 授权路径与纯函数分组已测）与提醒事项只读导入（预览+确认+去重），主题支持跟随系统实时切换（Chromium emulation 实测）。

| 文档 | 用途 |
| --- | --- |
| [V2 收件箱示例](prototype/inbox.html) | 展开任务、设置计划和截止日期、添加标签与检查项 |
| [V2 随时示例](prototype/anytime.html) | 独立演示项目预览、展开和组内新增 |
| [V2 桌面交互原型](prototype/v2.html) | 参考 Mac 截图，默认打开空项目，独立保存数据 |
| [V1 HTML 交互原型](prototype/index.html) | 浏览器直接打开，体验今天、收件箱和项目。数据仅存当前浏览器，列表选项可重置示例 |
| [产品需求](PRD.md) | 查看版本边界、业务规则和验收场景 |
| [交互设计](INTERACTION.md) | 查看桌面与手机操作、页面状态和异常反馈 |
| [UI 设计规范](DESIGN.md) | 查看布局、明暗主题、组件状态和原型验收标准 |
| [架构方案](ARCHITECTURE.md) | 查看工程边界、持久化契约、Tauri 与同步规划 |
| [开发周期](DEVELOPMENT.md) | 估算投入、安排迭代、调整排期 |
| [路线图](ROADMAP.md) | 查看版本范围、迁移里程碑及验收证据 |
| [项目约束](AGENTS.md) | 开发、评审及测试时共同遵循的规则 |

从 v0.1 开始，先用真实任务走通创建、编辑、完成、恢复和刷新重载。V2 原型文件保留在 [`prototype/`](prototype/) 作为视觉对照，未做修改。

## 运行命令（根目录）

要求 Node 24、pnpm 12.11.2；`packageManager` 已声明。首次安装：

```bash
pnpm install
```

| 命令 | 说明 |
| --- | --- |
| `pnpm dev:web` | Web / 移动 PWA 开发服务器（默认 5173，可带 HMR） |
| `pnpm dev:desktop` | 桌面 WebView 前端开发服务器（固定 1420，可与 `dev:web` 同时运行） |
| `pnpm typecheck` | Turborepo 按包依赖执行 TypeScript 严格检查 |
| `pnpm test` | 单元测试与存储共用契约测试（Vitest + fake-indexeddb） |
| `pnpm build` | 构建 Web（含 PWA manifest 与 Service Worker）与桌面前端（不含 SW） |
| `pnpm build:web` | 仅构建 Web 产物 |
| `pnpm desktop:tauri` | 通过 Tauri CLI 启动桌面开发（先读 `apps/desktop/src-tauri`） |
| `pnpm desktop:bundle` | 构建桌面端并打包（需 Rust 工具链；Cargo.lock 已固定 `cargo-platform 0.3.3` 适配 rustc 1.94） |

## 目录结构

```text
.
├── apps/
│   ├── web/                 浏览器 / 移动 PWA 入口（Vite、index.html、public 图标、vite-plugin-pwa）
│   └── desktop/             桌面 Vite 入口（端口 1420、不注册 SW）与 src-tauri Tauri 2 工程
├── packages/
│   ├── core/                领域类型、日期、视图规则、排序、示例数据（纯 TS）
│   ├── storage/             存储契约接口、共用契约测试、带版本备份的导出/校验/导入
│   ├── storage-indexeddb/   Dexie 实现（数据库 todo-things-v3，v1 schema 与 meta 排序保留）
│   ├── storage-sqlite/      SQLite 实现（同一 SQL 层由 node:sqlite 契约测试与桌面运行时共用）
│   ├── ui/                  shadcn 本地组件、cn、图标、主题 tokens CSS
│   ├── platform/            平台能力接口与 Web/桌面 WebView 适配器
│   ├── store/               Zustand 状态（初始化、编辑、保存协调、撤销、导航、偏好设置）
│   └── app/                 AppShell、8 个视图、编辑器、行/列表、底栏、侧栏、选择器与弹窗
├── tooling/tsconfig/        共享 TypeScript 配置（base / dom / react）
├── screenshots/             历史与本次回归截图
├── prototype/               V1/V2 原型（保留，不修改）
├── package.json             workspace 根脚本与 packageManager
├── pnpm-workspace.yaml      apps/*、packages/*、tooling/*
├── pnpm-lock.yaml           统一锁文件
└── turbo.json               build / typecheck / test / dev 编排与缓存
```

依赖方向：应用入口 → `@todo-things/app` → `@todo-things/store` → `@todo-things/core` 与 `@todo-things/storage`；入口装配具体平台与存储实现（`@todo-things/platform`、`@todo-things/storage-indexeddb`、桌面 SQLite 驱动）。`core` 不依赖 React、DOM、Dexie 或 Tauri；`ui` 不读取业务 Store；`app` 通过 React Context 接收 Store 与平台能力，不直接创建存储实现；Web 构建不包含 Tauri API，桌面产物不注册 Service Worker。

## 技术栈

- React 19、TypeScript 7、Vite 8、Tailwind CSS v4、shadcn/ui 体系（Radix UI、cmdk、Sonner）、Motion、dnd-kit、Lucide、Zustand、Dexie（IndexedDB，数据库 `todo-things-v3`）、SQLite（桌面默认，`packages/storage-sqlite` SQL 层 + Tauri rusqlite 单连接桥接；契约测试用 Node 24 内置 node:sqlite）、vite-plugin-pwa（仅 Web）、tauri-plugin-dialog（桌面原生保存/打开对话框）、Turborepo + pnpm Workspace、Vitest + fake-indexeddb。
- 已实现视图：收件箱、今天（普通区与今晚分组）、计划、随时（按项目分组预览、展开/收起、进度环）、某天、日志簿、废纸篓、项目详情（标题、备注、Heading 分组）。
- 核心交互：原地展开编辑器、标题/备注/检查项自动保存（按实体串行提交，失败可重试）、计划日期与截止日期浮层（桌面 Popover / 手机底部面板）、标签 Command、整行拖拽排序（dnd-kit，经存储契约持久化）、任务右键/长按菜单、完成静默且执行列表保留约 2 秒淡出态（撤销经 ⌘Z/菜单）、取消/移动/删除撤销（Sonner）、永久删除与清空废纸篓确认（等待存储提交，失败恢复列表并提示）、深浅主题持久化（`localStorage: todo-things-v3-theme`，通过平台能力注入）、手机 390 宽单栏与悬浮新建按钮。
- 数据：首次启动自动写入与 V2 对等的示例任务；界面「设置 → 重置示例数据…」可恢复初始示例。数据库打开失败进入恢复界面，不自动清库，不以示例数据掩盖异常。Web 保留数据库名 `todo-things-v3`、版本 1 schema 及 `seeded`/`sortOrders` 元数据。桌面数据库位于应用配置目录 `todo-things.sqlite`（WAL）；首次启动检测到旧 Dexie 数据时弹出「导入旧数据」，Dexie 库保留可回退，不自动合并。
- 备份：列表选项菜单「导出备份…/导入备份…」。备份为带版本 JSON（`todo-things-backup` v1，含全部实体、视图排序与 seeded 元数据）；导入前校验结构、ID、引用、检查项、标签、日期与排序，已有数据先预览冲突并确认；导入单事务整库替换，失败保留原数据，提交后核对数量。桌面用原生对话框，Web 用浏览器下载与文件选择。
- 退出保护：桌面关闭窗口前排空待写队列，写入失败弹出「仍要退出/取消退出」确认；Web 在刷新与切后台时尽力提交。
- 截图：[`screenshots/`](screenshots/)（`verify-*.png` 为本次迁移回归截图）。

## 已知限制

- 按主人指示暂缓：Dexie→SQLite 实际数据导入（迁移提示展示与「暂不」保留 Dexie 路径已实测，SQLite 有数据后不再重复弹提示）。
- 桌面菜单「导出备份…/导入备份…」的原生对话框需真实鼠标点击确认（自动化注入下面板偶发不显示；前端→Rust 命令与面板回调链路已实测可用，Web 端导出/导入确认流程已在 Chromium 实测）。
- 桌面持久化改用单一 SQLite 连接桥接而非 tauri-plugin-sql：后者基于连接池，BEGIN/COMMIT 分语句执行会落在不同连接上，无法保证事务原子性（备份导入与多实体写入依赖事务回滚）。Rust→JS 事件投递在本机 WKWebView 下不可靠，退出排空改用 Rust 标志 + 前端轮询。
- `.app`（debug，28.25 MiB）已可构建并启动；`.dmg` 与签名更新未做（本环境无 Finder 自动化）。
- `packages/sync`、`packages/server` 尚无调用方，按架构约定暂不建立。
