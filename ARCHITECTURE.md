# Todo Things 架构方案

状态：M2–M4 已完成并通过验收，M5 桌面接入进行中（桌面默认 SQLite，旧 Dexie 数据走首启迁移；剩余为 GUI 点击验收）。可运行工程位于 [apps/web](apps/web/)（浏览器与移动 PWA）和 [apps/desktop](apps/desktop/)（Tauri 2 桌面壳），版本为 0.4.0。目标是桌面使用 Tauri 2，手机使用 PWA，保留浏览器访问。优先验证 macOS 和 iPhone。Windows、Linux 和 Android 的发布范围单独评估。

[路线图](ROADMAP.md)管理验收状态，[开发周期](DEVELOPMENT.md)记录估算和依赖，[项目约束](AGENTS.md)规定数据安全底线。

## 1. 现状与迁移动机

| V3 现状 | 迁移动作 |
| --- | --- |
| [apps/web/src/main.tsx](apps/web/src/main.tsx) 挂载共享应用，[packages/app/src/AppShell.tsx](packages/app/src/AppShell.tsx) 组织页面、快捷键和响应式布局 | 保留共享应用，拆分两个启动入口 |
| [apps/web/vite.config.ts](apps/web/vite.config.ts) 启用 VitePWA，[apps/desktop/vite.config.ts](apps/desktop/vite.config.ts) 不注册 Service Worker | 仅 Web 生成清单、离线缓存和 Service Worker |
| [packages/store/src/appStore.ts](packages/store/src/appStore.ts) 通过注入的存储契约与平台能力读写，通知由应用层展示 | 按职责拆分状态，通过注入的接口读写数据，界面负责反馈 |
| [packages/storage-indexeddb/src/db.ts](packages/storage-indexeddb/src/db.ts) 保留 todo-things-v3，v2 起新增 areas 表并补齐领域字段，v3 起新增重复规则与提醒字段 | 保留 Web 数据库名称、版本升级路径及排序元数据，新增桌面存储实现 |
| [packages/core/src](packages/core/src) 集中类型、日期与视图规则 | 提取纯业务逻辑，弹窗回调和编辑状态留在应用层 |

保留 React、TypeScript、Vite、Tailwind CSS、shadcn/ui、Zustand、Motion 和 dnd-kit。当前 8 个视图与 11 个基础组件作为迁移基线。设计沿用 [DESIGN.md](DESIGN.md)。

## 2. 工程边界

下列为目标目录。首轮只建立有实际调用方的包，现有文档和原型保留原位。当前已建立 `core`、`ui`、`app`、`store`、`storage`、`storage-indexeddb`、`storage-sqlite`、`platform`；`sync`、`server` 尚无调用方，待 M6 接入时创建。

~~~text
08-todo-things/
├── apps/
│   ├── web/                  浏览器和移动 PWA 入口、图标、缓存配置
│   ├── desktop/              Vite 入口、窗口装配及 src-tauri 原生工程
│   └── server/               后续账号、同步和推送服务
├── packages/
│   ├── core/                 领域类型、日期、视图和排序规则
│   ├── ui/                   本地 shadcn 组件、主题、图标
│   ├── app/                  AppShell、业务页面、编辑器和选择器
│   ├── store/                Zustand、用例、撤销和保存协调
│   ├── storage/              存储契约和共用契约测试
│   ├── storage-indexeddb/    Dexie
│   ├── storage-sqlite/       桌面存储适配器
│   ├── platform/             平台能力接口
│   └── sync/                 后续变更队列和冲突处理
├── tooling/                  按需共享类型检查与代码检查配置
├── package.json
├── pnpm-workspace.yaml
├── pnpm-lock.yaml
└── turbo.json
~~~

**依赖方向**为应用入口 → 共享页面 → Store → 业务规则和接口。入口装配具体实现。core 不依赖 React、DOM、Dexie 或 Tauri。ui 不读取业务 Store。共享组件不直接导入原生插件。平台判断集中在入口和能力适配器。

| 责任 | 桌面 | Web 与手机 |
| --- | --- | --- |
| 分发和更新 | Tauri 打包，后续接入签名更新 | HTTPS 部署，Service Worker 更新 |
| 持久化 | SQLite（旧 Dexie 数据通过首启迁移入口导入） | Dexie / IndexedDB |
| 通知 | 原生插件或系统调度，退出后行为需实测 | 授权后的 Web Push，需要联网 |
| 快捷录入 | 后续系统快捷键和独立窗口 | 应用内入口 |
| 导出 | 原生保存对话框（Rust 侧驱动 tauri-plugin-dialog，备份读写仅限专用命令） | 浏览器下载 |

运行平台决定可调用的系统能力，视口和输入方式决定布局。桌面窄窗口保留键盘操作，触控平板可使用双栏。桌面移除模拟窗口按钮，保留现有移动端安全区、软键盘适配和底部浮层。

## 3. 工作区与构建

根目录由 pnpm Workspace 管理应用与包，声明 packageManager，统一根锁文件，内部依赖使用 workspace 协议。Turborepo 编排任务，Vite 构建前端，Cargo 管理 Rust 依赖。迁移时同步检查 components.json、TypeScript 路径、包导出、Tailwind 共享源码扫描、CSS 入口和 React 单实例。

| 计划任务 | 编排和缓存规则 |
| --- | --- |
| dev:web / dev:desktop | 独立端口，可同时运行。长期任务不缓存。桌面由 Tauri CLI 启动唯一的前端开发服务 |
| typecheck / test | 按包依赖执行，纳入共享配置和依赖源码变更。存储契约对两种实现运行同一组用例 |
| build | 依赖上游构建，缓存各应用 dist。影响产物的环境变量参与哈希。验证冷构建和缓存命中结果一致 |
| desktop:bundle | 先构建桌面前端，再由 Tauri 消费产物。避免 beforeBuildCommand 重复调用根任务。原生打包与签名关闭 Turbo 缓存 |

桌面 devUrl 对应固定 Vite 端口，frontendDist 指向桌面 dist。Web 产物不包含 Tauri API，桌面产物不注册 Service Worker。共享包即使直接导出源码，也要验证修改后两个应用缓存均失效。以上命令已在根目录可用；由于根 `.gitignore` 只跟踪 Markdown，Turbo 任务输入显式包含源码目录，避免源码变更被缓存忽略。桌面持久化默认 SQLite：`packages/storage-sqlite` 中的 SQL 层同时被 Node 契约测试（node:sqlite）和桌面运行时执行，Rust 侧只提供单连接桥接（rusqlite，事务语义与测试一致）；桌面首次启动检测到旧 Dexie 数据时弹出明确迁移入口，不自动合并。

## 4. 数据与生命周期

1. 按任务、项目、分组、标签、领域、视图排序和元数据定义读写契约。涉及多个实体的修改通过同一工作单元提交。Store 逐步拆出初始化、编辑、保存、撤销、导航和偏好设置。任务与项目的归属互斥：任务要么直属领域（`areaId`），要么属于项目（领域经项目继承）；删除领域把其项目和直属任务移到未归类，删除标签在同一事务内清理任务/项目/领域的引用。
2. 支持即时界面反馈，只有本地事务成功后才确认已保存。永久删除和清空废纸篓必须等待提交。失败时恢复列表或保留可重试草稿，不能先提示成功。数据库打开失败进入恢复界面，禁止自动清库或用示例数据掩盖异常。
3. 自动保存按实体顺序提交，避免旧写入覆盖新值。桌面退出时排空待写队列（关闭/退出手势在 Rust 置标志并拦住窗口关闭，前端轮询标志后 flush 全部待写与失败重试，失败弹出「还有未保存的修改」确认框，可取消退出；确认退出经 `request_exit` 结束进程）；手机切后台与页面隐藏时尽力提交（pagehide/visibilitychange），不能依赖退出回调完成持久化。
4. 桌面壳先经 Dexie 过渡验证，现已默认 SQLite。浏览器、PWA 和桌面 WebView 不假设共享存储。Web 升级保留既有来源、数据库名和数据。桌面首次导入须有明确入口，不自动合并多个来源。
5. 备份为带格式版本的 JSON（`todo-things-backup` v3，含任务、项目、分组、标签、领域、容器标签/归属、重复规则与提醒、视图排序与 seeded 元数据）；仍可导入 v1/v2 备份并自动补默认值（无领域、`areaId` null、项目 `tagIds` 空、标签无颜色、重复与提醒字段 null）。导入前做纯校验（ID、唯一性、引用、检查项、标签、日期格式、历史状态、排序引用、任务归属互斥、重复规则与提醒合法性），已有数据时先预览冲突并需明确确认；导入在单事务内整库替换，失败自动回滚保留源库，提交后重读核对数量。禁止双写与自动合并；桌面首启迁移复用同一导入路径。空库导入已由契约测试覆盖。
6. SQLite 写入由统一数据服务协调。独立快速录入窗口提交成功后通知主窗口按 ID 刷新。窗口各自持有内存状态，重新聚焦时补读遗漏变更。按窗口配置最小权限，快速录入无需任意 SQL、文件或系统命令权限。
7. 重复实例在完成任务/取消时生成：固定周期按计划日、完成后重复按实际完成日推算（`packages/core/src/repeat.ts` 纯函数，月末取当月末并保锚点，闰年 2 月 29 折算）；以（重复链 originId，下一计划日）判重，保证同一批次只生成一次。撤销与重开删除尚未被编辑的自动生成实例。提醒为一次性绝对时间戳，按实例独立存储；结束任务清除提醒，应用内 30 秒巡检 + 平台 scheduler（浏览器 Notification API / Tauri 通知插件，仅应用运行期间有效，关闭期间到点的提醒在下次打开时补发一次并记录 fired 键防重复）。
8. 多选与批量操作（PRD R04）：选择按视图注册可见任务顺序（`selection` slice），导航/筛选变化即清理；⌘/Shift 点选与 ⌘A、Esc 清空已实现，移动端从任务菜单进入多选。批量完成/取消/删除/移动/改期/加标签/创建副本先整事务写入，失败退回逐条写入，未成功项保留选中并由通知内"重试"只处理失败项；整批共享一条撤销记录。多选（>1 行）期间禁用行拖拽。复制创建新身份：保留标题/备注/检查项/标签/日期/归属/重复规则，清空提醒与 spawn 关系、状态 open；⌘C/⌘V 使用应用内剪贴板，⌘V 无内部内容时回退为剪贴板文本新建任务（已实测）。任务转项目：标题/备注/直接标签入项目，检查项按当前顺序转项目任务，原任务移入废纸篓，预览对话框确认后单事务执行，撤销删除新项目与新任务并恢复原任务（已实测）。
9. 检查项支持拖拽与上移/下移按钮重排并持久化（`reorderChecklist` 直改 checklist 数组顺序）；备注中仅 http(s) 绝对链接渲染为可点击链接（`packages/core/src/notes.ts`，编辑仍在多行输入框内，编辑态不受影响）。全局快捷键（N/⌘K/⌘F/⌘A/⌘C/⌘V/Enter/Space/Delete/⌘Z/Esc/↑↓）在输入框聚焦与中文组词（isComposing/keyCode 229）时不截获，已在 Chromium 合成事件实测。设置面板提供主题（浅/深两态）、侧栏显示领域/标签开关、通知权限状态与请求、备份导入导出、重置示例与快捷键列表；UI 偏好经 platform `getSetting/setSetting`（localStorage）持久化，刷新后恢复（已实测）。搜索含备注为勾选项，历史与废纸篓为独立范围分组，空查询显示最近搜索（会话内保存）。

10. 桌面原生入口（`apps/desktop/src-tauri/src/lib.rs`）：原生菜单（文件/编辑/显示/窗口/帮助）动作经轮询命令队列（`poll_app_commands`，与退出标志同一模式）驱动前端 store 动作，菜单加速键由系统菜单消费、前端 keydown 不重复处理；`todo-things://` 深链（Info.plist CFBundleURLTypes）的 add/show 经同一队列交给共享纯函数 `apps/desktop/src/deep-link.ts` 解析校验（长度上限、必填、未知路由拒绝）；Quick Entry 为独立 `quick-entry.html` 窗口（tauri global-shortcut 插件，默认 ⌘⇧Space，设置面板可改/禁，注册失败恢复默认并提示），保存经同一 SQLite 单连接桥接写入并以 `quick_entry_saved` 通知主窗口合并（`importExternalTasks`）；单实例插件把二次启动转为聚焦主窗口并转发 argv 中的 URL；macOS 进程退出 App Nap（objc2 beginActivity）保证锁屏/遮挡时计时器可用。冷启动 URL 在 `deep_link.get_current()` 读取并入队，前端缓冲命令直到 `initialize` 完成后执行。

11. 系统日历与提醒事项（phase 5，只读）：`packages/core/src/calendar.ts` 纯函数按本地日分组（跨天事件按天展开并说明、全天优先排序、病态跨度有界）；platform `listCalendarEvents/listReminders` Web 返回 unsupported，桌面经 Rust EventKit（objc2-event-kit，主线程 + run_on_main_thread 通道，requestFullAccessTo* 授权，未授权/拒绝返回标记不崩溃）；只读取标题/时间/全天标志，绝不创建、修改、删除系统数据。Today/Upcoming 在对应日期组渲染只读日历事件（muted、不可勾选、不参与计数/搜索/排序），查询每分钟每范围限频并按 revision 缓存；提醒事项导入走设置面板只读预览 + 确认后建 Inbox 任务，按外部标识去重（platform setting 持久化已导入 ID，仅写入成功后记录）。主题偏好 light/dark/system：system 实时跟随 `prefers-color-scheme`，持久化于 platform setting，旧值兼容映射（phase 1–4 的既有深色映射为显式 dark）。

12. 任务行交互（对齐 Things 3）：拖拽手柄与行内「更多」按钮已移除——dnd-kit listeners 绑定整行（PointerSensor 距离 4、触屏 TouchSensor 距离 8，滚动优先；多选 >1 行仍禁拖），键盘排序经行焦点 + Space 起拖、方向键移动（Enter 打开编辑器）；任务菜单改右键/触屏长按 500ms/ContextMenu 键或 Shift+F10 打开（`TaskContextMenu`，portal 至 body、锚定光标、Radix 碰撞翻转，Esc/点外关闭；长按移动超 10px 取消菜单改为拖拽，拖后点击被抑制）。手机宽度触控（`useIsMobile` = `(width < 48rem)`，与 Tailwind `md` 断点同一 media query；输入方式只看 `pointerType`，悬停能力只看 CSS `(hover: none)`，变体 `no-hover:`）：行左滑进入多选、右滑打开「何时」、下拉搜索；行拖动改为「长按后拖动」（按下不起拖，长按 500ms 弹菜单的同一时刻把原按下事件交给 dnd-kit 抬行，之后移动 ≥4px 开始拖拽，长按期间 `touchmove` 被取消）；手指单击只聚焦并高亮（activeTaskId），350ms 且 40px 内第二次轻点才原地展开（主人裁定 2027-01-01），手势结束后的尾随 click 被抑制，日志簿/废纸篓行只聚焦，多选下轻点切换选中；`newTask` 开始新建时在同一次 `ctx.set` 里清掉 activeTaskId，草稿是唯一高亮。悬浮「+」（Magic Plus，可拖入两行之间或收件箱角落目标）在编辑中、软键盘弹出和任何模态层打开期间不渲染（`useModalLayerOpen` 读 Radix 给 body 的 `pointer-events: none` 锁），多选期间照常显示，且只接受按下点在自身上的 click；多选操作条在手机宽度为「完成/取消/删除/更多」，抬高到「+」上方（`bottom-[calc(80px+env(safe-area-inset-bottom))]`，间距 12px，桌面 `md:bottom-6` 不变）。完成行为：勾选完成不再弹提示（`applyTaskUpdate` `silent` / 批量 `silentToast`），执行视图（Today/Inbox/计划/随时/某天/项目/领域/标签/搜索）中完成的行经 `completionGhosts`（store 每行 2s 平台定时器）保留淡出态（实心勾 + 删除线变淡）后移出；撤销（⌘Z）在任何时刻恢复行并清 ghost；重复实例照旧在点击时生成，Logbook/废纸篓不受影响；侧栏计数仍即时更新（仅视图行延迟）。桌面 Overlay 标题栏顶部 44px 空白条经 `data-tauri-drag-region` 拖动窗口、双击最大化（capability `core:window:allow-start-dragging`/`allow-toggle-maximize`），仅桌面渲染，不覆盖侧栏行与内容。

## 5. 后续同步和提醒

双端本地运行不等于自动同步。后续为所有业务实体和视图排序补版本信息，用本地事务同时写入变更和 outbox。操作 ID 去重，设备游标增量拉取。按账号隔离缓存，保留冲突版本供恢复。清空废纸篓后仍保留同步删除标记，直到满足清理条件。

提醒按设备登记通道，按任务实例和调度版本去重。改期和完成时撤销旧调度。PWA 推送、桌面关闭窗口后提醒、彻底退出后的提醒分别测试，不把联网推送视为离线保证。正式服务端与原生增强另行排期。

## 6. 迁移决策与参考

先在工作区跑通现有 Web，再抽共享模块和存储，最后接桌面。每阶段可独立回归。验收与回退条件见[路线图 M1–M6](ROADMAP.md)。

- [Turborepo 仓库结构](https://turborepo.dev/docs/crafting-your-repository/structuring-a-repository)与[任务配置](https://turborepo.dev/docs/crafting-your-repository/configuring-tasks)
- [Tauri Vite 接入](https://v2.tauri.app/start/frontend/vite/)、[SQL 插件](https://v2.tauri.app/plugin/sql/)与[窗口权限](https://v2.tauri.app/security/capabilities/)
