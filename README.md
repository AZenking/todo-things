# Todo Things

面向个人的任务管理工具，参考 Things 3 的收集、整理、计划、执行和归档流程。首版覆盖 Mac 浏览器和 iPhone PWA。当前处于规划阶段。

| 文档 | 用途 |
| --- | --- |
| [V2 收件箱示例](prototype/inbox.html) | 展开任务、设置计划和截止日期、添加标签与检查项 |
| [V2 随时示例](prototype/anytime.html) | 独立演示项目预览、展开和组内新增 |
| [V2 桌面交互原型](prototype/v2.html) | 参考 Mac 截图，默认打开空项目，独立保存数据 |
| [V1 HTML 交互原型](prototype/index.html) | 浏览器直接打开，体验今天、收件箱和项目。数据仅存当前浏览器，列表选项可重置示例 |
| [产品需求](PRD.md) | 查看版本边界、业务规则和验收场景 |
| [交互设计](INTERACTION.md) | 查看桌面与手机操作、页面状态和异常反馈 |
| [UI 设计规范](DESIGN.md) | 查看布局、明暗主题、组件状态和原型验收标准 |
| [开发周期](DEVELOPMENT.md) | 估算投入、安排迭代、调整排期 |
| [路线图](ROADMAP.md) | 查看版本范围及验收场景 |
| [项目约束](AGENTS.md) | 开发、评审及测试时共同遵循的规则 |

从 v0.1 开始，先用真实任务走通创建、编辑、完成、恢复和刷新重载。技术栈、服务部署方式与开工日期待定。

## V3 原型（React + Vite）

V3 位于 [`v3/`](v3/)，是 V2 原型的正式前端实现；V2 原型文件保留在 [`prototype/`](prototype/) 作为视觉对照，未做修改。

- 源码入口：`v3/src/main.tsx`
- 启动与检查：

  ```bash
  cd v3
  pnpm install
  pnpm dev        # 本地开发服务器
  pnpm typecheck  # TypeScript 严格检查
  pnpm build      # 生产构建（含 PWA manifest 与 Service Worker）
  pnpm preview    # 预览构建产物
  ```

- 技术栈：React 19、TypeScript 7、Vite 8、Tailwind CSS v4、shadcn/ui 体系（Radix UI、cmdk、Sonner）、Motion、dnd-kit、Lucide、Zustand、Dexie（IndexedDB，数据库 `todo-things-v3`）、vite-plugin-pwa。
- 已实现视图：收件箱、今天（普通区与今晚分组）、计划、随时（按项目分组预览、展开/收起、进度环）、某天、日志簿、废纸篓、项目详情（标题、备注、Heading 分组）。
- 核心交互：原地展开编辑器、标题/备注/检查项自动保存、计划日期与截止日期浮层（桌面 Popover / 手机底部面板）、标签 Command、拖拽排序（dnd-kit，持久化到 IndexedDB）、完成/取消/移动/删除撤销（Sonner）、永久删除与清空废纸篓确认、深浅主题持久化（`localStorage: todo-things-v3-theme`）、手机 390 宽单栏与悬浮新建按钮。
- 截图：[`v3/screenshots/`](v3/screenshots/)
- 数据：首次启动自动写入与 V2 对等的示例任务；界面「设置 → 重置示例数据…」可恢复初始示例。
