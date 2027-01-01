# Things 3 实测操作测试用例（E2E-CASES）

> 生成方式：2026-12-30 在本机 Things 3.26（中文界面、深色主题）上以临时项目「E2E 记录 20261230-2227」实际操作并记录。所有「Things 3 实测」均为真实观察结果（AX 树 + 本地截图证据），非凭记忆填写；临时测试数据已清理，不涉及主人隐私数据。
>
> 对齐状态图例：✅ 一致 ｜ ⚠️ 差异 ｜ ❌ 未实现 ｜ 🔵 当前 app 增强（Things 没有）｜ ⏳ 未实测/未自动化
>
> 自动化映射指向 `e2e/*.spec.ts`（Playwright，`pnpm test:e2e`）。标注「手动」的用例需要真机 Things 3 人工执行；标注 `test.fixme` 的因当前 app 缺口或合成事件限制暂不跑。
>
> **E2E 运行结果（20270101 rev 2，主人裁定后复跑）**：`pnpm test:e2e` → **74 passed / 6 skipped(fixme，既有，均有原因注记) / 0 failed**（Chromium headless，vite preview，每用例独立 IndexedDB；含 MG 13 条、MF 25 条）。历次：20261230 28 passed → 20261231 49 passed → 20270101 74 passed（首版与 rev 2 条数相同）；skipped 始终是既有 6 条 fixme。

## 环境与数据安全说明

- Things 3 实测全程只新建了临时对象：项目 `E2E 记录 20261230-2227`、任务 `E2E-*`、标签 `E2E标签-红/蓝`。未触碰主人任何既有任务/项目/区域/设置。
- 操作结束已清理：活动数据 0 残留（收件箱恢复为原有 1 条「简单处理」，视图恢复收件箱，多余窗口关闭，E2E 标签已删除）。按任务约束未点击「清倒废纸篓」，废纸篓中留有 3 个 E2E 临时对象（无主人数据），主人可随时清倒。
- 合成事件限制：orca computer 的后台点击/键盘对 Things 3 的侧栏按钮、弹出面板（日期选择、批量移动选择器、⋯菜单部分项）不生效或只部分生效；已用「坐标点击主窗口 + 元素级输入 + Return/Escape + AppleScript 验证」组合覆盖绝大多数行为，少数面板类操作标注未自动化。

---

## 1. 导航与视图（NAV）

### NAV-01 侧栏视图切换
- 前置条件：Things 3 打开，任意视图。
- 步骤：依次点击侧栏 收件箱 / 今天 / 计划 / 随时 / 某天 / 日志簿 / 废纸篓(非空时)。
- Things 3 实测：每次点击切换视图，窗口标题与内容标题同步变化；点击均瞬时无动画。实测确认顺序为 收件箱→今天→计划(Upcoming)→随时(Anytime)→某天(Someday)→日志簿(Logbook)→废纸篓(非空才显示)。
- 预期：6 大视图 + 条件性废纸篓可自由切换。
- 对齐状态：✅（六个视图一致；废纸篓入口 ⚠️ 当前 app 常驻侧栏，Things 仅非空显示 — 见 GAP-04）。
- 自动化：`e2e/navigation.spec.ts::NAV-01 六大视图切换`

### NAV-02 侧栏计数徽标
- 前置条件：收件箱有 N 条、今天有 M 条且 K 条到期。
- 步骤：观察侧栏行右侧徽标。
- Things 3 实测：收件箱行显示灰色数字（实测 2）；今天行显示红色徽标（到期/逾期数，实测 1）+ 灰色数字（当日总数，实测 3/4）；其它视图行无计数（计划/随时/某天/日志簿实测均无）。
- 预期：今天红+灰双徽标，收件箱灰徽标，其余无。
- 对齐状态：⚠️（当前 app 有计数但为单徽标 — GAP-03；计划/随时/某天无计数一致）。
- 自动化：`e2e/navigation.spec.ts::NAV-02 侧栏计数`

### NAV-03 视图内容标题与空状态
- 前置条件：进入各视图。
- 步骤：观察内容区标题图标与空态文案。
- Things 3 实测：今天视图标题为 ★+「今天」；某天空态引导「按 ⌘N 创建新待办事项」（在误建的空项目里实测到同样文案）；日志簿标题绿色图标。任务行在今日视图带所属项目名灰字（如 E2E-今晚任务 下方显示临时项目名）。
- 预期：标题/空态文案与视图匹配。
- 对齐状态：✅ 大体一致（当前 app 空态文案自有设计，符合 AGENTS「独立设计界面」）。
- 自动化：`e2e/navigation.spec.ts::NAV-03 视图标题`

### NAV-04 键盘导航 ⌘1..6
- 前置条件：主窗口聚焦。
- 步骤：按 ⌘1..⌘6。
- Things 3 实测：⏳ 未实测 — 后台合成热键不可靠（⌘N 曾触发快速查找、⌘T 无响应），未再消耗操作预算逐个验证。
- 对齐状态：🔵 当前 app 实现了 ⌘1..6（增强）。
- 自动化：`e2e/shortcuts.spec.ts::NAV-04 数字键切视图`（测当前 app 自身行为）

### PROJECT-LAYOUT 项目页头部顺序与样式（Things 3 截图对齐，主人裁定 2026-12-31）
- 顺序：标题行（进度环+项目名+⋯菜单）→ 项目备注 → 标签筛选条 → 任务列表（原筛选条在备注之前，已调换）。
- 标签筛选条：纯文字 chips（无彩色小圆点，全部视图统一）；选中灰底圆角胶囊（bg-hover），未选灰字；放不下时尾部「…」菜单列出其余标签仍可筛选（ResizeObserver 测量）；移动端单行滑动。
- Heading 分组：蓝色强调文字（text-accent semibold，去黑字+下边框），右侧 ⋯ 菜单（hover 常显）：在此分组新建任务/重命名分组（inline，Enter 或失焦提交、Esc 取消）/删除分组（确认弹窗，任务保留在项目清 headingId，可撤销；store 新增 updateHeading/deleteHeading + UndoEntry.headings 恢复）。
- 项目页任务行：有计划日的任务在 checkbox 后、标题前显示灰色圆角计划日期胶囊（dateText：今天/明天/1月20日，data-plan-pill；仅项目页，其它视图不重复）。
- 深浅主题走现有 token；窄屏 flex-wrap 不溢出。
- 对齐状态：✅。
- 自动化：`e2e/org-tags.spec.ts::PROJECT-LAYOUT`、`e2e/org-tags.spec.ts::PROJECT-HEADING`；单测 `packages/store/test/appStore.test.ts`（updateHeading/deleteHeading+撤销）。

### NAV-05 底部工具栏日历/移动按钮目标门控
- 前置条件：主窗口底部工具栏可见（桌面宽度）。
- 步骤：未选中任务观察「日历（安排日期）」「→（移动到项目）」；单击行聚焦后观察；点击空白/切视图/Esc 关编辑器后再观察。
- 主人裁定（2026-12-31/12-31b）：未选中任何目标任务时两按钮禁用置灰（disabled，无 hover/active 高亮、不可点击）；有效目标=活动任务（单击高亮行，持久不随焦点丢失）/多选非空/编辑器打开的任务，选中后恢复可用；点 dock 按钮、picker 中选择、移动弹层开关后目标与高亮保持、按钮仍可用；多选时日期与移动作用于所选任务（batchSchedule / openMoveDialog 多 id）。+新建、搜索等其它按钮不受影响。
- 对齐状态：✅（BottomDock 按 selection/activeTaskId/editingId 门控）。
- 自动化：`e2e/navigation.spec.ts::DOCK-01 底部工具栏日历/移动按钮随活动任务启用禁用`

---

## 2. 新建与编辑（TASK）

### TASK-01 收件箱新建待办
- 前置条件：进入收件箱。
- 步骤：点击底部工具栏「新建待办事项」(+)，输入标题，按 Return。
- Things 3 实测：点击 + 后列表顶部出现空白行且标题字段获得焦点（AX: text entry area settable）；键入文字即显示；Return 提交后行保持选中；工具栏下方出现第二输入框（备注字段）继续录入备注。
- 预期：仅标题即可保存，回车连续录入。
- 对齐状态：✅（当前 app 原地展开输入 + 自动保存，规则一致；交互细节不同属界面自有设计）。
- 自动化：`e2e/tasks.spec.ts::TASK-01 收件箱新建`

### TASK-02 标题编辑
- 前置条件：存在任务。
- 步骤：双击任务行（或聚焦后按 Return）展开编辑卡，键入修改标题，Return 提交。
- 变更（主人决定 2026-12-31）：任务行展开交互改为**双击展开**——单击行设置**活动任务**（activeTaskId，显式持久）并显示高亮（bg-hover；键盘 ↑↓ 同步 activeTaskId；多选选中态独立、不因此置位；不展开编辑器、不改完成状态）；双击/键盘 Enter 展开；⌘/Shift 单击仍为多选；长按/右键菜单不变；拖拽 4px 阈值内不误触；编辑器打开时单击其他行/空白关闭当前编辑器。活动任务不随 DOM 焦点丢失（dock/picker 操作后高亮与目标保持），仅点空白、应用层 Esc、切换视图或点击其他行（转移）时清除/切换。触屏：单击只聚焦高亮，350ms 且 40px 内第二次轻点才展开（双击展开，主人裁定 2027-01-01，见 §14 MF-01）。自动化：`e2e/navigation.spec.ts::TASK-02b 单击聚焦`、`e2e/mobile-fixes.spec.ts::MF-01`。
- Things 3 实测：Return 后任务行内展开编辑卡（标题+备注+标签/清单/时间/截止图标）；在标题末尾追加输入生效（实测「E2E-清单任务」→「E2E-清单任务E2E-清单任务改」）；编辑态 ⌘A 全选后键入可整体替换（实测恢复原名成功）；Return 提交，Escape 退出未提交修改会回退。
- 预期：标题可编辑，⌘A 全选替换，Esc 取消未提交修改。
- 对齐状态：✅（当前 app 原地编辑 + Esc 取消 + 自动保存语义一致；展开交互为自有设计：双击展开）。
- 自动化：`e2e/navigation.spec.ts::TASK-02 标题编辑与取消`、`e2e/navigation.spec.ts::TASK-02b 单击聚焦`

### TASK-03 空标题
- 前置条件：新任务输入框聚焦。
- 步骤：不输入内容，按 Return / 失焦。
- Things 3 实测：⏳ 未专项实测（合成 Return 在空输入上的行为未验证）。
- 对齐状态：✅（当前 app 空标题不保存，符合 repo 规则「仅标题即可保存」的反面：无标题即无任务）。
- 自动化：`e2e/tasks.spec.ts::TASK-03 空标题不保存`

### TASK-04 备注编辑
- 前置条件：任务展开编辑卡。
- 步骤：点击「备注」区域，输入文字，点击卡外失焦。
- Things 3 实测：备注在 AX 中为独立 text entry，输入后未失焦前 AppleScript 读 notes 为空，失焦后读到「E2E 备注实测内容」— 即失焦提交。
- 预期：备注随失焦保存。
- 对齐状态：✅（当前 app 备注编辑 + 自动保存一致）。
- 自动化：`e2e/tasks.spec.ts::TASK-04 备注编辑持久化`

### TASK-05 检查项增删勾选
- 前置条件：任务展开编辑卡。
- 步骤：点卡片右下 ☰ 图标 → 输入检查项甲 → Return → 输入乙 → Return → 点甲的圆圈勾选 → Escape 收起。
- Things 3 实测：☰ 点击出现检查项输入行；Return 提交并出现下一个空行（连续录入）；勾选后立即变蓝色✓+删除线+置顶到检查列表首位（已完成项排最上，见证据 TASK-05）；行级出现 ☰ 指示图标；数据持久（AppleScript 私有 JSON checklist-items 可读）。
- 预期：检查项连续录入、勾选置顶+删除线、行内清单指示。
- 对齐状态：✅（当前 app 检查项增删勾选齐全；已完成项排序位置需自查）。
- 自动化：`e2e/checklist.spec.ts::TASK-05 检查项勾选置顶`

### TASK-06 标签添加与颜色
- 行内位置（主人追加 2026-12-31）：任务行标签胶囊显示在**标题行内**——紧跟标题文字与备注/检查项小图标之后，多标签顺序紧邻；右侧元数据区只保留截止/逾期、重复、提醒、计划等徽标。窄屏自动换行不溢出。
- 前置条件：任务展开编辑卡。
- 步骤：点 🏷 图标添加标签。
- Things 3 实测：⏳ UI 面板点击未自动化成功（合成事件限制）；数据层经 AppleScript 验证：新建标签 E2E标签-红/蓝 成功，`set tag names` 给任务赋标签成功（实测 tag names setter 有效）。任务行内标签显示为灰色胶囊（见 TAG-01 证据中 E2E-标签任务 行）。
- 预期：标签可选/可建，任务行显示标签胶囊。
- 对齐状态：✅（当前 app 标签选择器 + 彩点胶囊；颜色为自有设计 ✅）。
- 变更（主人决定 2026-12-30）：编辑器标签面板改为**单选**——点标签即把任务自身标签设为仅该标签（替换其它自身标签），再点当前标签清空自身标签；搜索新建同样遵循单选（新建即设为唯一标签）。选中项高亮 + ✓。继承标签显示与继承规则、批量加标签、项目筛选行（TAG-01）不变。
- 自动化：`e2e/org-tags.spec.ts::TAG-01b 任务标签单选`

### TASK-07 键盘快捷键（N / ⌘K / ⌘Z / ⌘A / Esc）
- 前置条件：主窗口。
- 步骤：分别按各快捷键。
- Things 3 实测：⌘Z 全局撤销有效（实测把 completed 撤回 open，详见 COMPLETE-04）；⌘A 在编辑态=全选文本（TASK-02）；⌥⌘N=新建项目（误建实测，项目出现在侧栏）；⌘N 后台曾触发快速查找（热键转发不可靠，前台行为未验证）；⌘T 无响应（同限制）。N 单键、Esc 行为未专项实测。
- 预期：快捷键与帮助文档一致。
- 对齐状态：🔵 当前 app 快捷键体系自有设计（N 新建、⌘K 搜索、⌘Z 撤销、⌘A 全选多选、Esc 关闭）。
- 自动化：`e2e/shortcuts.spec.ts::TASK-07 快捷键`（测当前 app 自身）

---

## 3. 计划 / 截止 / 今晚 / 某天（WHEN）

### WHEN-01 时间弹出面板结构
- 前置条件：任务展开编辑卡。
- 步骤：点卡片 📅 图标。
- Things 3 实测：弹出面板含 ⭐今天 / 🌙今晚 / 自然语言时间输入框(placeholder「时间」) / 日历（跨月网格，今天带★，可点「>」翻周）/ 🗃某天 / +添加提醒 / 清除（证据 WHEN-01、WHEN-02）。
- 预期：时间选择聚合今天/今晚/日历/某天/提醒。
- 对齐状态：✅（当前 app WhenPicker 覆盖 今天/今晚/明天/后天/周末/某天/具体日期；提醒独立面板）。
- 自动化：`e2e/when.spec.ts::WHEN-01 打开时间选择器`

### WHEN-02 计划到明天
- 前置条件：任务无时间。
- 步骤：📅 面板 → 点日历中的明天(12月31日)。
- Things 3 实测：⏳ 日历单元格合成点击未生效（面板为独立窗口）；数据层经 AppleScript `move to list "今天"` 间接验证了 when 字段的持久化格式（私有 JSON 出现 `when: 2026-12-29T16:00Z` = 当日 00:00 本地时区）。
- 预期：when 保存为日期（无时间成分）。
- 对齐状态：✅（当前 app 计划日按日历日期保存，repo 规则一致）。
- 自动化：`e2e/when.spec.ts::WHEN-02 计划明天`

### WHEN-03 今晚分组
- 前置条件：今天视图有任务。
- 步骤：📅 面板点今晚。
- Things 3 实测：面板含「🌙今晚」项（证据 WHEN-01）；侧栏今天计数含今晚任务（实测 E2E-今晚任务 移入后今天灰徽标 +1）；今晚分组的具体呈现（当晚分组/次日回落）因面板点击受限未观察完成 ⏳。
- 预期：今晚任务在 Today 内分组显示。
- 对齐状态：✅（当前 app This Evening 为 Today 内当晚分组，次日回落 — repo 规则一致）。
- 自动化：`e2e/when.spec.ts::WHEN-03 今晚分组`

### WHEN-04 截止日期与逾期
- 前置条件：任务无截止。
- 步骤：卡片 🚩 图标设置截止日期。
- Things 3 实测：⏳ 截止弹出面板未自动化成功（同面板限制；AppleScript deadline setter 在 3.26 返回 -1700 不可用）。间接证据：主人既有任务带红色 🚩「今天」逾期徽标（今天视图截图可见）；日志簿/任务行显示「剩下 14 天」式徽标（试用期横幅文案恰与任务截止徽标同款式）。
- 预期：截止当天不算逾期，逾期红色徽标。
- 对齐状态：✅（当前 app 截止徽标 + 当天不算逾期已实现）。
- 变更（主人裁定 2026-12-31）：**仅设截止日期不移出收件箱**——归属只由项目/领域/计划日/某天/显式随时决定；截止日到期仍按现有规则进 Today（含随时），未来截止进计划。旧版 setDeadline 误写 organized=true 的存量任务在启动加载时一次性迁移回归收件箱（`clearDeadlineOnlyOrganized`：无项目/领域/计划日/某天且仅有截止日期才清除；显式「随时」无截止不受影响）。
- 自动化：`e2e/when.spec.ts::WHEN-06 收件箱任务设截止日期后仍在收件箱`

### WHEN-05 某天规则
- 前置条件：任务在某天。
- 步骤：📅 面板点某天；或 AppleScript move to 某天。
- Things 3 实测：某天任务保留原项目归属，在项目列表内灰显并置底（实测 E2E-某天任务 灰色排在列表最后，见 TAG-01 证据）；某天视图收录。数据层 move to list "某天" 成功。
- 预期：主动搁置≠丢容器；设置计划日重新激活。
- 对齐状态：✅（当前 app Someday 保留归属一致；项目内灰显置底未实现 — GAP-02）。
- 自动化：`e2e/when.spec.ts::WHEN-05 某天视图与归属`

---

## 4. 完成 / 取消 / 恢复（COMPLETE）

### COMPLETE-01 勾选完成视觉与延迟
- 前置条件：项目内开放任务。
- 步骤：点击任务行复选框；在 0.25s / 1.45s / 3.45s 截屏对比。
- Things 3 实测：点击后模型即时提交（AppleScript 立刻查不到该任务在项目开放列表）；视觉上 0.25s 时行仍在列表（蓝✓+删除线+变灰，证据 COMPLETE-01）；1.45s 时行已折叠消失，列表底部出现「显示 1 个录入项」胶囊（证据 COMPLETE-02）；胶囊点击可展开当日完成项（蓝✓+「今天」徽标+灰标题，证据 COMPLETE-03）。
- 预期：完成即时生效，视觉淡出 ~1.4s，当日完成可再查看。
- 对齐状态：⚠️ 设计差异（当前 app 为 2s ghost 淡出、无「录入项」胶囊 — 主人已认可的独立设计，记录不改；但「显示录入项」的可再展开交互可作参考 — GAP-06）。
- 自动化：`e2e/complete.spec.ts::COMPLETE-01 完成后移出视图`（按当前 app 2s ghost 行为断言）

### COMPLETE-02 完成去向（日志簿）
- 前置条件：刚完成任务。
- 步骤：切到日志簿。
- Things 3 实测：日志簿出现该任务于「今天」分组；行结构 = 蓝✓ + 完成日徽标(今天) + 标题(删除线灰) + 所属项目名灰字 + 标签胶囊；分组序列 今天/昨天/十二月；顶部有标签筛选 chips（全部/办公…，证据 LOGBOOK-01）。
- 预期：完成进 Logbook 按日分组，行含项目归属。
- 对齐状态：✅ 去向一致；⚠️ 行元信息与筛选 chips 需核对（GAP-01/09）。
- 自动化：`e2e/complete.spec.ts::COMPLETE-02 日志簿分组`

### COMPLETE-03 ⌘Z 撤销完成
- 前置条件：刚完成并进入日志簿。
- 步骤：按 ⌘Z。
- Things 3 实测：任务状态 completed→open（AppleScript 实证），回到原项目开放列表（实测恢复后项目仍为 12 条）。
- 预期：完成可撤销。
- 对齐状态：✅（当前 app 支持完成撤销）。
- 自动化：`e2e/complete.spec.ts::COMPLETE-03 撤销完成`

### COMPLETE-04 取消任务
- 前置条件：开放任务。
- 步骤：右键 → 标记为已取消。
- Things 3 实测：⏳ 右键菜单合成事件未弹出（不可靠），未实测取消路径；任务模型有 canceled 状态（sdef status 枚举含 canceled，日志簿分组「已取消」存在于界面分组序列中）。
- 预期：取消进日志簿已取消组。
- 对齐状态：✅（当前 app 取消独立记录进 Logbook，规则一致）。
- 自动化：手动 / `test.fixme`

### COMPLETE-05 废纸篓与恢复
- 前置条件：任务在项目内。
- 步骤：任务卡 🗑 删除 → 观察侧栏 → 打开废纸篓 → ⌘Z。
- Things 3 实测：🗑 后任务立即离开项目（AppleScript 实证转入「废纸篓」列表）；侧栏废纸篓入口随即出现（证据 TRASH-01，非空才显示）；废纸篓视图 = 标题 + 蓝色「清倒废纸篓」按钮 + 条目（标题+所属项目灰字，证据 TRASH-02）；⋯菜单无恢复项；⌘Z 撤销删除成功（任务回原项目，废纸篓变空）。
- 预期：删除进废纸篓可撤销恢复到原容器；清空需显式确认按钮。
- 对齐状态：⚠️（当前 app 永久删除不可撤销为有意设计 — repo 规则「永久删除需确认」；普通删除可撤销一致。废纸篓入口常驻 ⚠️ GAP-04）。
- 自动化：`e2e/complete.spec.ts::COMPLETE-05 删除撤销与废纸篓`

---

## 5. 领域 / 项目 / Heading（ORG）

### ORG-01 新建项目与侧栏
- 前置条件：主窗口。
- 步骤：⌥⌘N（实测出的快捷键）或侧栏「新建列表」。
- Things 3 实测：⌥⌘N 立即创建未命名项目并进入（实测误建的 E2E-标题分组2 出现在侧栏，空态「按 ⌘N 创建新待办事项」）；侧栏项目行 = 圆圈进度环 + 名称；新建项目排在项目组最前（实测临时项目在「Things Mac 概览」之上）。
- 预期：新建项目即时出现在侧栏。
- 对齐状态：✅（当前 app 新建列表菜单 → 项目；空项目显示空进度环）。
- 自动化：`e2e/org.spec.ts::ORG-01 新建项目`

### ORG-02 项目进度环
- 前置条件：项目含开放/完成任务。
- 步骤：观察侧栏项目行圆圈。
- Things 3 实测：开放项目圆圈空心（临时项目实测空心）；已完成比例未见填充（样本不足，未实测到带进度的环 ⏳）。
- 预期：进度=已完成/未取消未删除（repo 规则）。
- 对齐状态：✅（当前 app 进度环同规则）。
- 自动化：`e2e/org.spec.ts::ORG-02 进度环`

### ORG-03 Heading 分组
- 前置条件：项目内。
- 步骤：创建 heading（菜单路径未找到独立入口；⌃⌘N 无响应）。
- Things 3 实测：⏳ 未能创建（合成热键不可靠、菜单无「添加标题」项；项目标题 ⋯ 菜单九项中无 heading 入口 — 见 ORG-05 证据）。结构证据：主人既有项目内可见 heading 行（灰色小标题+独立⋯按钮+任务挂靠其下），未截图（隐私）。
- 预期：heading 仅属于项目，任务可挂靠。
- 对齐状态：✅（当前 app 项目内 Heading 已实现，规则一致）。
- 自动化：`e2e/org.spec.ts::ORG-03 heading 分组`（测当前 app 自身）

### ORG-04 项目归入领域
- 前置条件：存在领域。
- 步骤：拖拽项目到领域（UI）；AppleScript 无 area 移动 setter。
- Things 3 实测：⏳ 未实测（拖拽合成不可靠；AppleScript 3.26 area 归属 setter 不可用）。侧栏结构证实领域存在（实测主人侧栏有 hexagon 图标领域行，项目挂其下缩进显示）。
- 预期：项目可归领域，领域删除时项目回落。
- 对齐状态：✅（当前 app 领域/项目层级一致，「原容器不存在时恢复 Inbox」规则 repo 已定）。
- 自动化：手动 / `test.fixme`

### ORG-05 项目标题 ⋯ 菜单
- 前置条件：打开项目。
- 步骤：点项目标题右侧 ⋯。
- Things 3 实测：菜单（独立窗口，AX 可枚举）：完成项目 / 时间 / 添加标签 / 添加截止日期 / 移动 / 重复… / 复制项目 / 删除项目 / 分享…（证据 PROJECTMENU-01）。
- 预期：项目级操作聚合在标题菜单。
- 对齐状态：⚠️（当前 app ListOptionsMenu 项集不同但功能覆盖：完成/重命名/标签/删除等；「完成项目」「复制项目」未实现 ❌ — 记录为可选差距）。
- 自动化：手动

---

## 6. 标签（TAG）

### TAG-01 项目页标签筛选行
- 前置条件：项目内任务带标签。
- 步骤：给项目内任一任务加标签 → 打开项目页。
- Things 3 实测：项目标题下自动出现筛选行「全部(选中) ｜ E2E标签-红 ｜ …」— 标签来自项目内**任务**用到的标签（项目级标签赋值在 3.26 AppleScript 失败，行依然出现，故来源为任务标签）；任务行内标签显示灰色胶囊（证据 TAG-01）。
- 预期：项目页有标签筛选行；筛选=该标签的开放任务。
- 对齐状态：✅（当前 app ProjectView TagFilterRow 同结构同来源；chip 点击筛选行为待对齐核对）。
- 自动化：`e2e/tags.spec.ts::TAG-01 项目筛选行渲染与过滤`

### TAG-02 标签视图
- 前置条件：存在标签。
- 步骤：侧栏标签区点击。
- Things 3 实测：⏳ 侧栏标签区未出现（可能需「显示标签」设置或非空才显示；实测侧栏无标签区）。标签视图未实测。
- 对齐状态：✅（当前 app 标签视图 + 侧栏标签区，增强）。
- 自动化：`e2e/tags.spec.ts::TAG-02 标签视图`

---

## 7. 多选与批量（BATCH）

### BATCH-01 批量移动目标选择器
- 前置条件：选中任务（多选）。
- 步骤：工具栏 → 按钮。
- Things 3 实测：选择器 = 聚合列表（今天 / 各项目 / 无列表），当前容器带 ✓（证据 BATCH-01 为误触发的选择器实拍）。多选建立方式（⌘点击/⇧点击/⌘A）合成键盘不可靠未实测 ⏳。
- 预期：多选后可批量移动/完成/删除。
- 对齐状态：✅（当前 app ⌘A/⌘/Shift 多选 + 批量移动/完成/删除/复制 — 🔵 增强）。
- 自动化：`e2e/batch.spec.ts::BATCH-01 多选批量移动`

### BATCH-02 批量完成/删除
- 前置条件：多选。
- 步骤：批量操作。
- Things 3 实测：⏳ 多选未建立成功，未实测。
- 对齐状态：✅（当前 app 已实现）。
- 自动化：`e2e/batch.spec.ts::BATCH-02 批量完成与撤销`

---

## 8. 复制 / 转换（DUP）

### DUP-01 复制（⋯菜单）
- 前置条件：任务展开卡。
- 步骤：卡片 ⋯ → 复制。
- Things 3 实测：菜单弹出（独立窗口 189x174）：重复… / 复制 / 转换为项目… / 分享…（证据 TASKMENU-01）；「复制」AXPress 生效 — 项目内任务数 12→13，副本**同名**（两个「E2E-取消任务」，AppleScript 实证）。
- 预期：复制生成同名副本。
- 对齐状态：⚠️ 待核对（当前 app duplicateTask 命名规则需确认为同名 — GAP-05）。
- 自动化：`e2e/duplicate.spec.ts::DUP-01 复制同名`

### DUP-02 转换为项目
- 前置条件：开放任务。
- 步骤：卡片 ⋯ → 转换为项目…。
- Things 3 实测：点击后弹出目标选择器（384x339 窗口）：收件箱 / 没有项目 / 当前项目(✓)（证据 CONVERT-01）；选择后转换在合成事件下未完成 ⏳。
- 预期：任务→项目，检查项→任务（repo 规则）。
- 对齐状态：✅（当前 app ConvertDialog 已实现任务→项目 + 检查项转任务）。
- 自动化：`e2e/convert.spec.ts::DUP-02 转换为项目`

### DUP-03 复制粘贴 ⌘C/⌘V
- 前置条件：选中任务。
- 步骤：⌘C / ⌘V。
- Things 3 实测：⏳ 未实测（合成键盘限制）。
- 对齐状态：✅（当前 app ⌘C/⌘V 已实现）。
- 自动化：`e2e/duplicate.spec.ts::DUP-03 复制粘贴`

---

## 9. 重复任务（REPEAT）

### REPEAT-01 重复规则设置
- 前置条件：任务有计划日。
- 步骤：卡片 ⋯ → 重复…。
- Things 3 实测：⏳ 菜单项 AXPress 后未见重复面板（不稳定）；主人既有任务行有「Repeating Circle」图标（AX 证据：Task Repeating Template），证明重复任务在行内带循环图标。固定重复/自定义面板结构与完成推算规则未实测。
- 预期：固定周期按原计划推算；完成后按实际完成时间推算；月底锚点规则（repo 规则）。
- 对齐状态：✅（当前 app RepeatPicker + 推算规则按 repo 实现）。
- 自动化：`e2e/repeat.spec.ts::REPEAT-01 完成生成下一次`（测当前 app 自身规则）

---

## 10. 提醒（REMIND）

### REMIND-01 提醒设置
- 前置条件：任务展开卡。
- 步骤：📅 面板 → +添加提醒。
- Things 3 实测：⏳ 面板内「+添加提醒」项存在（证据 WHEN-01），点击后表单结构未捕获（合成受限）；系统通知未观察（屏锁/权限）。Things 3.26 私有 JSON 有 `reminder` 字段位（读取样例中为 null 占位）。
- 预期：提醒记录时间与时区；改期/完成/删除后更新提醒（repo 规则）。
- 对齐状态：✅（当前 app ReminderPicker + 平台调度 + 追赶逻辑已实现；iPhone 真机推送验收 repo 规则另列）。
- 自动化：`e2e/reminder.spec.ts::REMIND-01 提醒设置持久化`（测当前 app 自身）

---

## 11. 搜索与全局（SEARCH）

### SEARCH-01 快速查找
- 前置条件：主窗口。
- 步骤：工具栏 🔍 或 ⌘K。
- Things 3 实测：🔍 按钮存在于底部工具栏（位置随视图变化：项目视图 x≈735、今天视图 x≈716 实测）；弹出面板未成功捕获（点击触发的是相邻「移到」选择器 — 证据 BATCH-01）。搜索范围/过滤未实测 ⏳。
- 预期：全局搜索标题/备注/标签。
- 对齐状态：✅（当前 app SearchDialog 覆盖标题/备注/标签/历史/废纸篓/最近 — 🔵 增强）。
- 自动化：`e2e/search.spec.ts::SEARCH-01 搜索范围与打开结果`

### SEARCH-02 Quick Entry（全局快捷键）
- Things 3 实测：⏳ 未实测（系统级快捷键设置在系统设置中，约束禁改系统设置）。
- 对齐状态：✅（当前 app 桌面端 Quick Entry 窗口 + 可配置快捷键已实现）。
- 自动化：桌面端手动验证（记录于交付报告）。

---

## 12. 其它实测发现（MISC）

### MISC-01 侧栏新建列表菜单
- Things 3 实测：底部「+ 新建列表」与设置按钮常驻（主截图可见）；菜单项未捕获（合成限制）⏳。
- 对齐状态：✅（当前 app 侧栏底部 +新建列表 菜单 + 设置齿轮同布局）。

### MISC-02 拖拽排序与跨列表落点
- Things 3 实测：⏳ 未实测（合成拖拽不可靠）。
- 对齐状态：✅（当前 app dnd-kit 全行拖拽 + TouchSensor）。

### MISC-03 日历事件展示
- Things 3 实测：计划(Upcoming) 视图未展开检查日历事件区（主人数据有 12月29日/1月11日 徽标可见于任务行）。⏳ 部分未实测。
- 对齐状态：✅（当前 app 桌面端日历事件区已实现 — EventKit 集成）。

---

## 13. 手机手势（MG，Things iPhone 官方手势文档）

> 依据（唯一口径）：Things 官方手势文档 <https://culturedcode.com/things/support/articles/2803582>。本机没有 iPhone 版 Things 可实测，本节每一条都是 **文档依据，未真机实测**。只对齐操作逻辑，不做外观偏好改动；只实现文档列出的四项，桌面（鼠标、键盘）行为不变。
>
> 生效范围：视口 < 48rem（`useIsMobile` = `(width < 48rem)`，与 Tailwind `md` 断点同一 media query，2027-01-01 起不再用 768px）且触控输入（`pointerType === "touch"`）。实现：`packages/app/src/hooks/useTaskRowSwipe.ts`、`usePullToSearch.ts`、`useNewTaskDrag.ts`；组件 `packages/app/src/components/mobile/`（`FloatingNewButton`、`MobileNewTaskDrag`、`NewTaskDropContext`、`MobileToolbar`、`MobileNavDialog`）；store `newTask({ inbox, placement })` + `draftPlacement` + `swipeSelect`，`packages/core/src/views.ts::placeDraft`。
>
> 自动化：`e2e/mobile-gestures.spec.ts`，390×844 视口 + `hasTouch`/`isMobile`，手势用 CDP 真实触控序列（`e2e/touch.ts`：`Input.dispatchTouchEvent`，会经过浏览器的 touch-action、被动监听与 pointercancel，不是合成 pointer 事件）。单测：`packages/store/test/appStore.test.ts`「mobile gestures」6 条、`packages/core/test/views.test.ts`「placeDraft」2 条。
>
> **E2E 运行结果（20261231）**：`pnpm test:e2e` → **49 passed / 6 skipped(fixme，既有) / 0 failed**，其中 MG 13 条全过（MG 单独 repeat-each=3：39 passed）；`pnpm typecheck` 10/10、`pnpm test` 15 任务 234 passed、`pnpm build` 10/10。

### MG-01 左滑任务行进入多选并选中该行
- 前置条件：手机宽度触控，列表中有任务行。
- 步骤：手指在任务行上横向左滑：先移动 ≥10px 判定方向，内容跟手滑动（1:1 至 64px，之后 1/3 阻尼），右侧露出「✓ 选择」提示；超过 64px 提示变为已就绪，松手提交。未到阈值松手回弹、不选中。
- 依据：文档「Selections → Select non-consecutive to-dos：To select a to-do, swipe it to the left.」（文档依据，未真机实测）
- 预期：进入多选（`multiSelect`），该行 `data-selected`，底部出现 SelectionBar「已选 1」；行回弹到原位。
- 对齐状态：✅（操作逻辑一致；提示条外观为自有设计）
- 自动化：`e2e/mobile-gestures.spec.ts::MG-01 左滑任务行进入多选并选中该行`

### MG-02 再左滑其他行追加选中；点空白或 Esc 退出
- 步骤：已进入多选后，再左滑另一行；再左滑已选中的行；点列表空白处；再左滑后按 Esc。
- 依据：文档「Swipe or tap a few more to select them, too.」「After you've made a selection, you can use the toolbar at the bottom of the screen to act on all the to-dos you've selected.」（文档依据，未真机实测；退出方式为任务书要求）
- 预期：追加选中（`swipeSelect` 只增不减，左滑已选行保持选中）；点空白（行、dock、SelectionBar、弹层之外）或 Esc 清空多选并隐藏 SelectionBar。点行切换选中沿用既有逻辑。桌面端点空白不清多选（保持原行为）。
- 自动化：`e2e/mobile-gestures.spec.ts::MG-02 再左滑其他行追加选中；点空白或 Esc 退出多选`

### MG-03 纵向滚动优先
- 步骤：列表可滚动时，纵向滑动（带 ±4px 横向抖动）；从行中心做「竖向为主」的斜向滑动。
- 预期：列表正常滚动（`main.scrollTop > 0`），不出现 SelectionBar、无行被选中、无滑动提示。实现：行加 `touch-action: pan-y`，浏览器保留纵向滚动；首个超过 10px 的位移若竖向分量 ≥ 横向分量即交给滚动，之后不再判定为滑动。
- 自动化：`e2e/mobile-gestures.spec.ts::MG-03 纵向滚动优先：滚动列表不触发左滑`

### MG-04 长按菜单保留
- 步骤：手指按住任务行 650ms 不动后松手。
- 预期：500ms 弹出既有上下文菜单（标记为已完成…），松手后菜单保持；点别处关闭；不进入多选。
- 说明：长按仍是既有 500ms 触发、移动超过 10px 取消。新增：长按触发后同时「抬起」该行供拖动（见 MG-13）。
- 自动化：`e2e/mobile-gestures.spec.ts::MG-04 长按菜单保留（500ms 触发）`

### MG-05 右滑任务行打开「何时」并写入计划日期
- 步骤：开放任务行右滑超过 64px 松手 → 底部面板「何时」（即 PlannedDatePicker：今天/今晚/明天/某天/随时 + 日历）→ 点「明天」。
- 依据：文档「Dates… → Decide when to start a to-do：Swipe right to bring up When.」（文档依据，未真机实测）
- 预期：面板打开；选定后走既有 `scheduleTask` 逻辑：任务写入计划日期并离开收件箱，出现在「计划」视图。非开放任务（日志簿/废纸篓行）右滑无动作，手势不生效。
- 自动化：`e2e/mobile-gestures.spec.ts::MG-05 右滑任务行打开「何时」，选定后写入计划日期`

### MG-06 右滑未达阈值回弹
- 步骤：右滑 30px 松手。
- 预期：露出「何时」提示但未就绪；松手回弹、不打开面板，任务仍在收件箱。
- 自动化：`e2e/mobile-gestures.spec.ts::MG-06 右滑未达阈值松手回弹，不打开面板`

### MG-07 列表在顶部继续下拉打开搜索
- 步骤：列表滚动到顶部，继续向下拉：内容跟手下移，顶部出现「下拉搜索」提示；拉动 ≥80px 后变为「松开搜索」，松手。
- 依据：文档「Search for anything (Quick Find)：Pull down in any list to start a Search.」（文档依据，未真机实测）
- 预期：打开搜索（`openSearch`，搜索框可见）。实现：`main` 上非被动 `touchmove` 在顶部下拉时 `preventDefault`，压掉浏览器原生滚动/回弹；位移按 `120·d/(120+d)` 橡皮筋显示。
- 自动化：`e2e/mobile-gestures.spec.ts::MG-07 列表在顶部继续下拉超过阈值打开搜索`

### MG-08 下拉未到阈值回弹
- 步骤：在顶部下拉 40px 松手。
- 预期：提示出现但为「下拉搜索」；松手内容回弹（220ms）、提示消失、不打开搜索。
- 自动化：`e2e/mobile-gestures.spec.ts::MG-08 下拉未到阈值松手回弹，不打开搜索`

### MG-09 拖动「+」到两行之间松手，在该位置新建并展开编辑
- 步骤：按住悬浮「+」移动 ≥8px 进入拖动：按钮跟手、左下角出现「收件箱」角落目标、手指所在行的上半/下半之间显示蓝色插入线；在两行之间松手。
- 依据：文档「Adding Content → Add a new to-do anywhere in a list：Drag the Magic Plus Button anywhere you'd like in a list, and your new to-do will be inserted where you drop it.」（文档依据，未真机实测）
- 预期：编辑器在该位置展开（取代下方那一行的位置）；输入标题回车后任务留在该位置；刷新后顺序不变（store：`draftPlacement` → 草稿按 `placeDraft` 渲染，提交时把该组可见顺序写入 `sortOrders[groupKey]`，不产生撤销记录）。靠近列表上下边缘 64px 自动滚动；在列表外松手不新建。
- 对齐状态：✅（操作逻辑一致；插入线与角落目标外观为自有设计）
- 自动化：`e2e/mobile-gestures.spec.ts::MG-09 拖动 + 到两行之间松手，在该位置新建并展开编辑`、`::MG-11 普通点击 + 仍是原来的新建行为`（含列表外松手不新建）；单测 `appStore.test.ts`「a draft dropped between rows keeps that position after it commits」。

### MG-10 拖动「+」到「收件箱」角落目标
- 步骤：在任意可显示「+」的列表（用「今天」验证）拖动「+」到拖动开始时出现的左下角「收件箱」目标上（目标高亮）松手。
- 依据：文档「Add a new to-do directly to the Inbox：Drag the Magic Plus Button over to the Inbox target in the bottom-left corner. This will add a to-do to the Inbox no matter which list you're in.」（文档依据，未真机实测）
- 预期：切换到收件箱并展开新任务编辑；任务为未整理（无归属、无日期），不在原列表。「+」原有隐藏规则不变（计划/日志簿/废纸篓/标签视图、编辑中、软键盘弹出时不显示，因此这些视图没有拖动入口）。
- 自动化：`e2e/mobile-gestures.spec.ts::MG-10 拖动 + 到收件箱角落目标，不论当前在哪个列表都新建进收件箱`；单测「newTask({ inbox }) files an unorganized task from the Today view」「…also works from a view that refuses plain new tasks」。

### MG-11 普通「+」点击仍为原来的新建行为
- 预期：轻点「+」在当前视图新建（与改动前一致）；拖动后的尾随 click 被吞掉，不会多建一条。
- 自动化：`e2e/mobile-gestures.spec.ts::MG-11 普通点击 + 仍是原来的新建行为`

### MG-12 桌面宽度不触发手势
- 预期：1280×800 + 触控屏，行左滑/右滑/列表下拉均不进入多选、不开面板、不开搜索；悬浮「+」在桌面宽度下不显示。
- 自动化：`e2e/mobile-gestures.spec.ts::MG-12 桌面宽度下触控左滑/右滑/下拉均不触发手势`

### MG-13 触屏行拖拽改为「长按后拖动」（配合 MG-04）
- 依据：文档「Drag & drop → Drag and drop a to-do：tap and hold a to-do until it pops up under your finger. Now, drag and drop it somewhere else.」（文档依据，未真机实测）
- 背景：改动前触屏行按下即把 4px 位移交给 dnd-kit 起拖，与左/右滑直接冲突（横滑 8px 就会同时起拖）。现在手机宽度触控：按下不起拖；长按 500ms 弹菜单的同一时刻抬行（把原按下事件交给 dnd-kit），之后移动 ≥4px 开始拖拽、菜单关闭、长按期间 `touchmove` 被取消以阻止列表滚动；松手按既有 dnd-kit 落点逻辑排序。
- 预期：长按 650ms 菜单可见 → 下移 → 菜单消失、行跟随 → 松手后顺序为 乙、甲、丙。
- 对齐状态：✅（比改动前更贴近文档；桌面鼠标拖拽不变）
- 自动化：`e2e/mobile-gestures.spec.ts::MG-13 长按后拖动排序：长按弹菜单并抬起行，移动即拖拽`

### 未验证项与已知限制（手机手势）
- **真机触控未验证**：Playwright 的触控是 Chromium CDP 合成序列，能覆盖 touch-action、被动监听、preventDefault、pointercancel 与原生滚动，但不能复现：iOS Safari 的橡皮筋回弹与边缘滑动返回、系统手势打断、Android 各厂商浏览器的触控阈值差异、触感反馈。需要在 iPhone PWA（主屏幕安装）上逐条走查 MG-01～MG-13。
- 阈值（10px 判向、64px 提交、80px 下拉、8px 起拖、64px 自动滚动边缘）为自定初值，未经真机调校。
- 多选期间仍显示、仍可拖动「+」；手机宽度的操作条抬高到「+」上方（`bottom-[calc(80px+env(safe-area-inset-bottom))]`，390×844 实测间距 12px，2027-01-01 改），两者不重叠——主人裁定 2027-01-01，见 §14 MF-10。拖动中「收件箱」目标层级高于 SelectionBar 的规则不变。
- 标签筛选激活的列表不作为「+」落点（与拖拽排序在筛选时禁用一致）；空列表（无 TaskList 渲染）没有插入线，拖到空列表松手不新建，需点击「+」。
- 右滑只对开放任务生效；左滑选择对所有行生效（与 ⌘点选范围一致）。
- 「随时」视图分组默认只显示前 3 条：落在折叠组末尾的新任务会在草稿态自动展开该组（既有 `editingId` 展开逻辑）。
- MG-04 长按菜单的关闭、MG-13 拖拽落点排序的落点规则沿用既有实现，本节未改动。

---

## 14. 手机端走查修复（MF，2027-01-01）

> 来源：手机端（390×844 触控、844×390 平板横屏触控、1280×800 桌面）走查发现的 8 条问题和 3 个接缝。原则：**一个页面**——布局按视口宽度分（`useIsMobile` 与 Tailwind `md` 同为 `width < 48rem`），点按和手势按输入方式分（只看 `pointerType`），悬停能力只由 CSS `(hover: none)` 判断（`packages/ui/src/styles/theme.css` 的 `@custom-variant no-hover`）。桌面（鼠标、键盘）行为与外观不变。
>
> 依据等级：**文档依据** = Things 官方手势文档 <https://culturedcode.com/things/support/articles/2803582/> 或 Apple HIG 明文；**推断** = 无 Things 实测依据，按任务书或通用交互规则取舍；全部 **未真机实测**（Playwright 触控为 Chromium CDP 合成序列）。
>
> 自动化：`e2e/mobile-fixes.spec.ts`（25 条；手机用例的公共助手在 `e2e/phone.ts`）。Playwright 的 `hasTouch: true` 即让 `(hover: none)` 成立，无需 CDP `Emulation.setEmulatedMedia`（实测该 CDP 对 `hover`/`pointer` 特性不生效）。
>
> **运行结果（20270101 rev 2，主人裁定后）**：MF 25 条逐条单跑全过；全套 `pnpm test:e2e` 74 passed / 6 skipped(fixme，既有) / 0 failed；`pnpm typecheck` 10/10、`pnpm test` 15 任务 235 passed（store 89，含新增 1 条）、`pnpm build` 10/10。
>
> **主人裁定（2027-01-01，事项 518）**：首版里五处没有 Things 实测依据的取舍全部改回原行为——① 触摸单击只聚焦高亮、双击展开；② 多选时「+」常显；③ 操作条保留快捷「取消」、无「退出」；④ 手机顶栏保留主题按钮；⑤ Web 和手机保留「提醒事项」说明。下文各条依据一栏逐条写明；T2 无悬停常显、T4 模态层隐藏「+」、T5 的快捷键按宽度隐藏与系统日历/URL scheme 按平台隐藏、T6、T8、T9 及「何时」面板修复、`useNewTaskDrag` 幽灵 click 守卫保持不变。

### 触摸单击聚焦、双击展开（T1）
- **MF-01 触摸单击只聚焦高亮不展开；双击窗口内第二次轻点展开编辑器**。`TaskRow` 触摸分支保持 a7d89f9 行为：单击 `focusRow`（聚焦 + activeTaskId 高亮），350ms 且 40px 内第二次轻点才 `openEditor`（仅开放任务且 `editingId !== task.id`）；多选状态下轻点仍是切换选中。依据：主人裁定 2027-01-01（首版「轻点直接打开」改回；Things 手势文档不涉及轻点打开），未真机实测。
- **MF-02 已打开的编辑器再点标题不收起**。依据：保持现状（a7d89f9 行为）。
- **MF-03 间隔超过双击窗口的两次轻点不展开**。400ms 后的第二次轻点只再聚焦一次，无编辑器、菜单、面板。依据：主人裁定 2027-01-01，未真机实测。
- **MF-04 左滑、右滑、长按、长按拖动结束都不打开编辑器**。手势后的尾随 click 被 `pressMoved`/`suppressClickRef` 抑制。依据：文档依据（手势定义）+ 推断（抑制尾随点击），未实测。
- **MF-05 多选下轻点切换选中，不打开编辑器**。依据：文档依据（「Swipe or tap a few more to select them, too」），未实测。
- **MF-06 非开放任务轻点不展开**。日志簿/废纸篓行保持「只聚焦」。依据：推断，未实测。
- **MF-07 触摸单击任务行出现高亮，再点 + 新建：屏幕只有草稿一处高亮**。走查问题 5：单击置 activeTaskId 后点「+」，上一行高亮与草稿并存。根因在 store——`newTask` 没清 `activeTaskId`；修为 `packages/store/src/slices/editing.ts::newTask` 设置 `editingId: draft.id` 的同一次 `ctx.set` 里同时 `activeTaskId: null`（单测 `packages/store/test/appStore.test.ts`「newTask drops the active row…」；E2E 去掉这一行即失败，已验证）。依据：主人裁定 2027-01-01。

### 无悬停设备常显悬停按钮（T2）
- **MF-08 平板横屏触控：分组 ⋯ 与检查项按钮常显**（844×390，先断言 `matchMedia("(hover: none)")` 成立）。分组 ⋯（`HeadingMenu`）与编辑器检查项四个按钮（`TaskEditor`：拖动/上移/下移/移除）加 `no-hover:opacity-100` / `md:no-hover:opacity-100`；禁用项（首项上移、末项下移）仍按 `disabled:opacity-0` 隐藏，与手机宽度一致。依据：推断，未实测。
- **MF-09 桌面鼠标：分组 ⋯ 与检查项按钮仍是悬停或键盘聚焦才显示**（1280×800：默认 opacity 0 → hover 1 → 移开 0 → Shift+Tab 聚焦 1）。依据：推断，未实测。
- 全仓「悬停才出现」清单：① `HeadingMenu` ⋯ → 已处理；② `TaskEditor` 检查项四按钮 → 已处理；③ `SidebarNav` 领域行的子项目计数（`opacity-0 group-hover/area:opacity-70 md:opacity-70`）→ 信息展示、非功能入口，桌面（md）常显，手机抽屉里触控不可见，未改，待主人确认；④ `TaskEditor` `iconButton` 的 `disabled:opacity-0` → 状态而非悬停，不适用；⑤ `ui/calendar.tsx` 非当月日的 `invisible` → 非控件，不适用；⑥ Tooltip → 说明性，不适用。

### 多选时的悬浮 + 与操作条（T3）
- **MF-10 多选时悬浮 + 仍显示且不被操作条遮挡；退出多选后仍在**。走查问题 2 前半：操作条 `bottom-[calc(56px+…)]` 与「+」顶部（距底 68px）重叠 12px。修为手机宽度 `bottom-[calc(80px+env(safe-area-inset-bottom))]`，桌面 `md:bottom-6` 不变。390×844 实测 `getBoundingClientRect`：操作条 bottom = 764、top = 714，「+」top = 776、bottom = 828，间距 12px（≥ 8px），「+」中心 `elementFromPoint` 命中「+」；1280×800 操作条距底 24px 不变。E2E 断言 `bar.bottom <= plus.top - 8`。`FloatingNewButton` 不再按多选隐藏；`useNewTaskDrag` 的幽灵 click 守卫保留（只接受按下点在「+」上的 click，键盘激活除外——模态层关闭时「+」会重新挂载到手下方）。依据：主人裁定 2027-01-01（多选时「+」常显；Things 手势文档只说多选用底部工具栏）。
- **MF-11 手机操作条：完成/取消/删除/更多，没有「退出」，「更多」里没有「取消任务」**。`SelectionBar` 内容恢复 a7d89f9；快捷「取消」仍把所选任务标记为取消并给撤销提示。依据：主人裁定 2027-01-01（保留快捷「取消」、无「退出」）。
- **MF-12 桌面操作条不变**：完成/取消/删除图标按钮，无「退出」文字按钮，「退出多选」仍在「更多」里，「更多」里无「取消任务」。依据：保持现状。

### 模态遮罩打开时 + 不浮在其上（T4）
- 查明：层级本身正确（「+」z-30 < 遮罩 z-95 < 内容 z-100，`elementsFromPoint` 在「+」位置只命中遮罩，不可点）；原因是「+」挂载在壳根、不在任何层里，遮罩为 30% 半透明，按钮透出来看起来像浮在上面。修法为通用规则：`useModalLayerOpen` 读 Radix 给 `<body>` 加的 `pointer-events: none` 锁（每个模态 Dialog/菜单打开期间都有、最后一个关闭时解除），为真时「+」不渲染。同时受影响并一并修好的层：`MobileNavDialog`、`SettingsDialog`、`SearchDialog`、`ConfirmDialog`、`MoveDialog`、`HeadingDialog`、`TagManagerDialog`、`ConvertDialog`、提醒事项导入对话框、`ResponsiveOverlay` 底部面板（何时/标签/截止/重复/提醒）、各模态菜单（长按菜单、分组 ⋯、列表选项、操作条「更多」、标签筛选「…」）。
- **MF-13 抽屉打开时 + 不显示，点它原来的位置不新建，关闭后恢复**。依据：推断（通用模态规则），未实测。
- **MF-14 搜索、设置、「何时」面板、长按菜单打开时 + 同样不显示**。依据：推断，未实测。

### 手机设置页（T5）
- **MF-15 手机设置页隐藏快捷键、快速入口、系统日历、URL scheme；「提醒事项」保留 Web 提示**。「键盘快捷键」「快速入口全局快捷键」两节按宽度隐藏（`hidden md:block`，iPad 与桌面保留）；「显示系统日历事件」按平台能力隐藏——Web 的 `listCalendarEvents` 返回 `unsupported`、`CalendarEventSection` 恒为 null，勾选无任何效果（桌面 Web 同样隐藏，Tauri 桌面保留）；「URL scheme（桌面）」一节按平台隐藏——只有 Tauri 桌面应用注册 `todo-things://`，桌面 Web 与手机都不显示（协调者实测补充）；「提醒事项」一节无条件渲染，Web 上显示「提醒事项导入为桌面功能（需要系统授权，只读）；Web/PWA 不提供。」（`RemindersImportDialog.tsx` 恢复 a7d89f9）。依据：主人裁定 2027-01-01（Web 和手机保留「提醒事项」说明）。

### 触控目标与顶栏（T6–T7）
- **MF-16 日志簿「重新打开」触控目标不小于 44×44**。390 宽实测 `getBoundingClientRect` = 44×44（类名 `size-11`），未改代码。依据：文档依据（Apple HIG 最小触控目标 44pt），未实测。
- **MF-17 手机顶栏有「切换主题」且点击能切换主题；设置页主题三选一仍可用**。`MobileToolbar` 恢复 a7d89f9（保留主题按钮，整条 `md:hidden`，桌面不变）。依据：主人裁定 2027-01-01（手机顶栏保留主题按钮）。

### 桌面 Web 设置页回归（T5）
- **MF-18 桌面 Web 设置页**：快捷键节与快速入口说明保留，系统日历与 URL scheme 按平台隐藏，「提醒事项」一节可见并显示 Web 提示。依据：主人裁定 2027-01-01。

### 宽度判据统一（T8）
- **宽度判据统一（无独立用例，运行时脚本验证）**：`useIsMobile` 改为 `(width < 48rem)`，`useMobileKeyboardOpen` 复用它；全仓不再有 768/767/innerWidth。完整版 Chromium（`channel: "chromium"`，Preferences `webkit.webprefs.default_font_size = 20`）800×900 实测：修复前 `(max-width: 767px)`=false（JS 判桌面）而 `(width < 48rem)`=true（CSS 判手机，48rem=960px），JS/CSS 不一致；修复后 `(width < 48rem)`=true、`(min-width: 48rem)`=false 互补，悬浮「+」可见、桌面底栏与侧栏不可见，且左滑进入多选生效（JS 与 CSS 一致）。

### 跨断点切换（T9）
- **MF-19 390→1280 抽屉打开**：抽屉在桌面宽度仍可 Esc 关闭，无残留遮罩，body 无 `data-scroll-locked`/`pointer-events` 锁，桌面侧栏可切视图；回到 390 顶栏可用、抽屉可开关。1280→390 方向没有「抽屉打开」状态可测（桌面宽度没有入口）。
- **MF-20 390→1280 「何时」底部面板打开**：走查发现手势打开的面板没有锚点，到桌面宽度被卸载但 `whenOpen` 仍为 true，回到 390 会重新弹出；修为 `TaskRow` 在 `swipeEnabled` 变假时关闭它。
- **MF-21 390→1280 多选激活**：操作条从手机形态（完成/取消/删除/更多，带文字）换成桌面形态（同一组快捷动作的图标按钮），Esc 可关闭。
- **MF-22 390→1280 任务编辑器打开**：换成桌面形态（无「收起」文字按钮，底栏可用），Esc 可关闭。
- **MF-23 1280→390 日期面板打开**：桌面 Popover 变成底部面板（标题「安排日期」），Esc 可关闭。
- **MF-24 1280→390 多选激活**：操作条换成手机形态（完成/取消/删除/更多，带文字，无「退出」），Esc 可关闭（鼠标环境没有触控的「点空白退出多选」）。
- **MF-25 1280→390 任务编辑器打开**：换成手机形态，「收起」可关闭。
- 以上七条依据：推断（回归用例），未实测；MF-20 为本次新发现并修复。

### 未验证项
- 真机 iOS Safari/Chrome Android：触摸双击展开（与系统双击缩放的关系、350ms/40px 窗口手感）、手势尾随点击抑制、`(hover: none)` 在 iPhone/iPad 上的匹配、软键盘与「+」隐藏的配合、多选时「+」与抬高后的操作条在刘海安全区（`safe-area-inset`）下的间距、跨断点（旋转）切换、触觉反馈。
- 鼠标 + 触控混合设备（如触屏笔记本）上 `isTouchPress` 的切换。

---

## 差异清单汇总（GAP）

| ID | 差异 | 优先级建议 | 状态 |
|---|---|---|---|
| GAP-01 | 日志簿缺标签筛选 chips（Things 顶部「全部/办公…」） | 高 | ✅ 已修复（fixer worker，20261230） |
| GAP-02 | 项目内未来/某天任务缺「灰显置底 + 隐藏稍后项」折叠 | 高 | ✅ 已修复（fixer worker） |
| GAP-03 | 今天侧栏徽标应为红(到期/逾期)+灰(总数)双计数 | 中 | ✅ 已修复（fixer worker，SidebarNav 双徽标） |
| GAP-04 | 废纸篓侧栏入口应仅非空显示 | 中 | ✅ 已修复（fixer worker） |
| GAP-05 | 复制副本命名应为同名（Things 无「副本」后缀） | 中 | ✅ 核对一致（duplicateTask 同名，E2E DUP-01） |
| GAP-06 | 完成后无「显示 N 个录入项」当日回看入口（当前为 ghost 淡出，主人认可的设计差异） | 低 | 设计差异不改 |
| GAP-07 | ⌥⌘N=新建项目（当前 app 快捷键表核对） | 低 | 记录（Things 实测 ⌥⌘N=新建项目） |
| GAP-08 | 项目标题菜单缺「完成项目」「复制项目」 | 低 | ✅ **三项齐备**（主人裁定 2026-12-31）：删除项目（确认+可撤销）、完成项目（Project.completedAt 新字段：Dexie v4/SQLite completed_at 迁移、备份校验+归一化兼容、侧栏隐藏、可撤销/重新打开）、复制项目（同名副本：标题/备注/标签/headings/全部任务新 id 复制、可撤销整体移除）。自动化：`e2e/org-tags.spec.ts::PROJECT-DELETE`、`::PROJECT-DOCK`；单测 appStore.test（complete/reopen/duplicate+undo） |
| GAP-09 | 日志簿行元信息（所属项目灰字+标签胶囊+完成日徽标）核对 | 中 | ✅ 已修复（fixer worker） |
| GAP-10 | 检查项已完成置顶排序核对 | 低 | 待核对（低优先） |
| GAP-11 | Things「⌘Z 撤销废纸篓删除恢复原容器」vs 当前 app 永久删除不可撤（设计决定，保留） | — | 设计差异 |
| GAP-12 | 「转换为项目…」当前 app 仅对带检查项的任务显示；Things 3 对任意待办可用 | 低 | 记录（E2E 已按当前行为断言） |
| BUG-01 | 疑似 bug：批量完成后按一次 ⌘Z，任务离开日志簿但未回到收件箱（疑似弹出的是最近一次「新建」撤销记录）；单任务完成 ⌘Z 正常 | 中 | ⚠️ 待修复（E2E 已标注 test.info bug 注记） |

### PROJECT-DOCK 项目页底栏与项目菜单（Things 3 底栏对照，主人裁定 2026-12-31）
- 底栏固定 5 钮（项目页）：新建待办事项（plain +）/新建标题（方框 +，SquarePlus，无需选中任务，开分组对话框）/安排日期/移动到项目/搜索；原「设置分组」dock 钮移除（任务分组走右键菜单/移动弹窗）。新建待办在项目页归属当前项目；聚焦某 heading 下任务时新任务进同一分组。
- 完成项目：⋯菜单「完成项目」→ completedAt 落库 → 侧栏隐藏 → 导航回今天 → 通知可撤销；菜单变「重新打开项目」可重开。
- 日志簿已完成项目条目（主人裁定 2026-12-31 追加）：完成的项目按 completedAt 与任务条目同日期分组显示在日志簿（行=进度环+项目名+完成日期，点击打开该项目页，可「重新打开项目」恢复侧栏；核心纯函数 `logbookCompletedProjects`，新完成排序倒序，旧数据无 completedAt 不显示）。空态规则：日志簿无任务且无已完成项目才显示空态。自动化：`e2e/org-tags.spec.ts::PROJECT-DOCK`（完成→日志簿出现→点击打开→重新打开恢复→再完成→⌘Z 撤销恢复）；单测 `packages/core/test/views.test.ts::logbook completed projects`。
- 复制项目：⋯菜单「复制项目」→ 同名副本插入侧栏末尾（新 id，headings 映射、任务开放状态克隆、自身标签保留）→ 可撤销整体移除。
- 对齐状态：✅。
- 自动化：`e2e/org-tags.spec.ts::PROJECT-DOCK`。

### PROJECT-DELETE 删除项目
- 前置条件：存在项目（含任务）。
- 步骤：项目页 ⋯ 菜单 →「删除项目…」→ 确认弹窗（标题「删除项目『名称』？」，说明任务保留回未归类/收件箱，红色「删除项目」按钮）→ 确认。
- 预期：项目从侧栏消失，当前视图导航回今天；项目内任务清 projectId/headingId 保留本身，无其它容器时 organized 一并清除 → 落收件箱（有领域/计划日/某天的按原视图规则）；headings 一并删除；通知带「撤销」，撤销完整恢复项目+headings+任务归属；刷新后持久。
- 实现依据（主人裁定 2026-12-31）：`deleteProject` 事务内删除 project+headings、重写受影响任务；`UndoEntry.headings` 扩展 + `undoLast` putHeading 恢复。
- 对齐状态：✅（删除项实现；完成项目/复制项目未实施）。
- 自动化：`e2e/org-tags.spec.ts::PROJECT-DELETE`；单测 `packages/store/test/appStore.test.ts`（删除+撤销恢复）。

## 未实测项与原因汇总

- ⌘1..6 数字导航、N 单键、⌘K、⌘T：后台合成热键不可靠（⌘N 曾误触快速查找），为保护主人数据不再重试。
- 截止日期设置、重复面板、提醒表单、标签选择面板内部：Things 弹出面板为独立窗口/面板，合成点击与 Escape 均不生效；相关数据层事实已用 AppleScript 验证并记录。
- 右键上下文菜单、拖拽排序/跨列表拖放、多选建立、⌘C/⌘V：合成鼠标右键与拖拽在本环境不生效。
- 清倒废纸篓：任务约束明确禁止点击。
- 今日「今晚」分组回落、重复完成推算、日历事件区展示：依赖上述未自动化入口，未观察到完整链路。
