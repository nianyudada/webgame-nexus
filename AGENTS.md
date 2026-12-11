# 《御衡》AI 协作与系统架构指南（AGENTS.md）

> **致所有参与本项目修改的 AI 编码助手**：在编写或改动任何代码之前，请先通读本文件。本项目的核心工程原则是**按目录边界精准检索（改页面跳过非页面目录）、严格复用既有系统与方法、保持视觉与交互统一、每次改动必须留痕**。

---

## 0. 改页面快速跳过清单（提速必看）

本项目已将**页面视图层**与**非页面核心/文档层**彻底隔离。**当任务仅涉及页面布局、UI 样式、文案展示、按钮/页签/弹窗交互时，请严格遵守以下读写范围，不要扫描或通读非页面目录：**

| 分类 | 目录 / 文件 | 修改页面/样式/交互时的处理策略 |
| :--- | :--- | :--- |
| **直接跳过（勿读勿扫）** | `docs/` | 纯设计设定书与剧本文案草稿，不参与构建，**改页面时完全跳过**。 |
| **直接跳过（勿读勿扫）** | `src/core/engine/` | 121 个纯 TS 规则引擎与状态迁移文件，体量最大；**改页面时直接跳过**，勿全文扫描（仅在修改玩法公式/数值时进入）。 |
| **直接跳过（按需查）** | `src/core/data/` | 静态配置、邻接表、画像与事件文案；**改页面时跳过**（仅收尾更新版本记录时编辑 `src/core/data/versionHistory.ts`）。 |
| **直接跳过（按需 grep）** | `src/core/types/` | 全量 `GameState` 类型定义；不要通读全文，确需确认某字段时仅对目标字段名 `grep`。 |
| **直接跳过** | `src/core/utils/` | 纪年（`chrono.ts`）与音效（`sound.ts`）工具，按第 5 节接口名直接复用即可。 |
| **直接跳过** | `public/` | 静态图片与立绘资源，改页面时无需遍历。 |
| **页面主工作区（必看按需读）** | `src/index.css` | 全站 CSS 变量、按钮层级、页签、侧边导航与语义分区样式原语。 |
| **页面主工作区（必看按需读）** | `src/App.tsx` | 顶层页面骨架、左侧一级导航挂载、全局弹窗/抽屉调度。 |
| **页面主工作区（按需读）** | `src/hooks/` | 4 个页面交互 Hook（`useEscapeClose` 等），直接复用勿重写。 |
| **页面主工作区（按需读）** | `src/components/` | 顶栏、左侧导航、弹窗、抽屉、公共 UI 原语与 `halls/` 宫城十殿页面（只读目标殿阁文件即可）。 |

> **搜索技巧**：做页面级 `grep` 时直接限定目录为 `src/components src/hooks src/App.tsx src/index.css`，避免扫进 `src/core/engine/`（121 个文件）和 `docs/`。

---

## 1. 核心协作铁律（不可违背）

1. **禁止重复造轮子 / 禁止随意新写同类方法**
   - 写任何新逻辑之前，**先看本文件第 3、4、5 节索引**，需要时再查对应目录（`src/hooks/`、`src/components/`、`src/index.css` 或 `src/core/`）。
   - 已有同类工具函数、状态 Hook、格式化方法、弹窗壳层或按钮样式时，**必须直接复用或在其上扩展**，严禁在页面组件里重复写一遍相似逻辑（例如：格式化银两/粮食/年号、官员或官职名展示、弹窗 Esc 关闭、奏折分类路由、存档读写、音效触发等）。
   - 若确实需要新增共享能力，应放入对应分层目录（页面交互入 `src/hooks/` 或 `src/components/`，样式原语入 `src/index.css`，纯领域逻辑/数据入 `src/core/`）并在本文件登记。

2. **每次改动必须同步形成历史记录**
   - 任何涉及功能、玩法、平衡、UI、交互或架构重构的改动，在完成代码验证前，**必须同步更新两处记录**：
     1. **面向玩家的版本历史**：`src/core/data/versionHistory.ts`（更新 `CURRENT_VERSION` 并在 `VERSION_HISTORY` 顶部追加条目；保持纯时间倒序、不加类型筛选标签）。
     2. **面向 AI 的架构变更日志**：本文件末尾 **「7. 架构与代码变更历史日志」**（写明日期/版本、改动摘要、涉及模块、新增或调整的公共约定）。

3. **零回归与存档兼容原则**
   - 修改交互或 UI 时，**不得破坏既有游戏机制、数值公式或存档结构**。
   - 若新增 `GameState` 字段，必须提供缺省兜底值或迁移函数（参考 `src/core/engine/*Migration.ts`），保证旧版浏览器本地存档、JSON 文件与存档码皆可无损加载。
   - 严禁使用浏览器原生 `window.alert` / `window.confirm` / `window.open`（使用组件内行内二次确认或统一弹窗）。

---

## 2. 技术栈与目录分层

- **栈**：React + TypeScript + Vite + Tailwind CSS v4（`src/index.css` 使用 `@import "tailwindcss";` 与 `@layer components` 定义全站样式原语），图标统一使用 `lucide-react`。
- **视觉基调**：「宣纸朱批」古风理政手账风格（主底色 `--color-paper: #F5F1E8`、亮纸 `--color-paper-bright: #FAF7F0`、墨色 `--color-ink: #1F1C18`、朱批 `--color-cinnabar: #9E2A2B`、石绿 `--color-jade: #2B5B4E`、赭石 `--color-ochre: #9A6324`）。

```text
/
├── AGENTS.md                       # AI 协作指南、跳过清单与变更日志（唯一必读入口）
├── docs/                           # 【非页面·设计文档，改页面跳过】
│   ├── 御衡-设定与架构书.html
│   └── 新手剧本-东宫习政-剧本文案草稿.md
├── public/                         # 【非页面·静态资源，改页面跳过】立绘与图标
└── src/
    ├── main.tsx                    # React 挂载入口
    ├── App.tsx                     # 【页面层】顶层调度容器：挂载十殿、全局浮层、抽屉与 4 个核心 Hooks
    ├── index.css                   # 【页面层】全站 CSS 变量、焦点环、四级按钮/页签/导航/分区/浮层原语
    ├── hooks/                      # 【页面层】顶层可复用 React Hooks（4 个）
    ├── components/                 # 【页面层】所有 React UI 组件与宫城十殿页面
    │   ├── TopBar.tsx              # 顶部全局状态栏（年号/国库/仓廪/民情 + 待办/备忘/设置/结束本季）
    │   ├── HallSidebar.tsx         # 左侧一级殿阁竖向图标导航栏（移动端自动回退为紧凑横向条）
    │   ├── HallSection.tsx         # 殿阁二级/三级语义分区容器（HallSection）与指标卡原语（MetricCard）
    │   ├── TitleScreen.tsx         # 标题页与登基建朝向导
    │   ├── SettingsModal.tsx       # 统一设置中心（常规与音效 / 存档管理 / 版本历史）
    │   ├── SaveModal.tsx           # 导出 SaveManagerPanel（供 SettingsModal 复用）及独立存档弹窗
    │   ├── FeedbackOverlay.tsx     # 提示队列 Toast 与事件结果确认框
    │   ├── CeremonyModals.tsx      # 召见对话实录弹窗、季末结算与都知条陈弹窗
    │   ├── OfficialDrawer.tsx      # 官职与官员卷宗侧栏抽屉
    │   ├── CountyOfficialDrawer.tsx# 县级官（知县/县尉/寨主/堡监押）卷宗抽屉
    │   ├── PersonageDrawer.tsx     # 宗室/后妃/人物卷宗抽屉
    │   ├── EmperorDrawer.tsx       # 皇帝本纪卷宗抽屉
    │   ├── PersonNameLink.tsx      # 统一可点击人物姓名链接（自动路由到对应卷宗抽屉）
    │   └── halls/                  # 宫城十殿与大殿子模块
    │       ├── HomeScreen.tsx      # 宫城十殿总览大图导航（保持原样）
    │       ├── MemorialDesk.tsx    # 宣政殿与紫宸殿共用奏折批阅台（唯一批折实现）
    │       ├── XuanzhengHall.tsx   # 宣政殿 + halls/xuanzheng/{ActiveDebatePanel,ImpeachmentDocket,VacancyOverviewPanel}
    │       ├── ZichenHall.tsx      # 紫宸殿
    │       ├── ShumiHall.tsx       # 枢密院 + halls/shumi/{GreatWallEngineeringPanel,ShumiAffairsTab,ShumiDiplomacyTab,ShumiWarCouncilModal}
    │       ├── DasinongHall.tsx    # 司农寺
    │       ├── WenhuaHall.tsx      # 崇文殿
    │       ├── ZongzhengHall.tsx   # 宗正寺
    │       ├── ChengwenHall.tsx    # 澄闻殿
    │       ├── HuangchengsiHall.tsx# 皇城司
    │       ├── YuqinHall.tsx       # 清宁殿
    │       └── ZongmiaoHall.tsx    # 崇元庙
    └── core/                       # 【非页面·核心领域层，改页面默认跳过】
        ├── engine/                 # 121 个纯 TypeScript 领域引擎与规则模块
        ├── data/                   # 12 个静态配置、文案、路由口径、画像路径、版本历史（versionHistory.ts）
        ├── types/                  # game.ts 全量 GameState 与领域类型定义
        └── utils/                  # chrono.ts（纪年格式化）、sound.ts（古风拟声音效）
```

---

## 3. 既有 Hooks 复用清单（`src/hooks/`）

在新增全局交互或状态逻辑前，先确认是否应直接复用以下 Hook：

| Hook | 文件 | 职责与使用约束 |
| :--- | :--- | :--- |
| `useEscapeClose(onClose, enabled?)` | `src/hooks/useEscapeClose.ts` | 模块级 LIFO 栈管理 `Escape` 键关闭；**所有可关闭弹窗/抽屉必须使用此 Hook**，严禁自行注册 `window.addEventListener('keydown', ...)`，避免多层浮层同时关闭。 |
| `useAutoSave` | `src/hooks/useAutoSave.ts` | 管理自动存档节流写入与立即写档；不要在其他组件另写 `localStorage` 自动保存逻辑。 |
| `useFeedbackQueue` | `src/hooks/useFeedbackQueue.ts` | 统一管理顶部提示消息、事件结果弹窗队列与切档清空；不要在子殿另建孤立的 Toast 系统。 |
| `useScenarioDirector` | `src/hooks/useScenarioDirector.ts` | 驱动「东宫习政」新手演练剧本步骤与跳过逻辑。 |

---

## 4. 统一 UI 原语与交互契约（`src/index.css`）

全站样式原语已收敛至 `src/index.css` 的 `@layer components`，**新增或修改任何按钮、页签、抬头、弹窗、抽屉时必须直接组合以下类名**，不要再手写零散的 `px-* py-* bg-[var(--color-cinnabar)]` 或竞争性的黑底按钮：

### 4.1 四级按钮层级（`.btn-base` + 尺寸 + 级别）
- **尺寸**：`.btn-sm`（行内/表格/卡片紧凑操作，高 ≥ 30px）、`.btn-md`（常规操作，高 ≥ 36px）、`.btn-lg`（扉页/登基主行动，高 ≥ 42px）。
- **级别**：
  - `.btn-primary`（一级主操作 · 朱批实心）：同一视觉区域仅用于唯一核心提交/推进（如「结束本季」「召见问对」「颁诏登基」「确认」）。
  - `.btn-accent`（二级强调 · 朱边亮纸，悬停转实朱）：用于御批、敕令、立项、下令等需突出但不抢主按钮的指令。
  - `.btn-secondary`（三级常规 · 墨边亮纸）：用于查看卷宗、筛选、导入/导出、备忘、设置等常规次操作。
  - `.btn-ghost`（四级轻操作 · 素墨无框）：用于关闭 `×`、返回、收起、图标按钮。
  - `.btn-danger`（峻法/警示 · 淡朱底朱边）：用于删除、罢免、圈禁、返回标题页等警示/不可逆操作；不可逆删除必须用行内二次确认状态（参考 `MemoNoteEditor.tsx`）。

### 4.2 殿阁结构、一级侧边导航、语义分区与页签
- **一级导航**：统一由 `src/components/HallSidebar.tsx` 提供，桌面端为左侧固定竖向列表（按「宫阙总览 / 前朝军国 / 考察内廷」分组并配 `HALL_ICONS` 图标，样式原语为 `.hall-nav-item` / `.hall-nav-item-active`），移动端回退为顶部紧凑横向条。
- **结构顺序**：所有殿阁顶部统一采用「`.hall-header`（左：殿名 `h2` + 一行副标题；右：仅放 `.office-chip` 官职入口或单枚辅助按钮，**严禁把二级 `.tab-bar` 塞入 `.hall-header`**）」在上；凡有二级页签者，`.tab-bar` 一律作为独立一行紧跟在 `.hall-header` 正下方（不随页面宽窄漂移到标题右侧），且每个二级 `.tab-item` 均配 `lucide-react` `w-3.5 h-3.5 shrink-0` 语义图标。
- **官职检视入口**：统一使用 `.office-chip`，点击走 `onInspectOffice`。
- **分段页签**：统一使用 `.tab-bar` 容器 + `.tab-item` / `.tab-item-active` 项（支持 `flex-wrap`，单行文字不折行，不再使用高饱和实心红块当页签）。
- **语义分区规范（除 `HomeScreen` 宫城大图与 `StrategicMap` 枢密院舆图外全站适用）**：
  - 统一使用 `src/components/HallSection.tsx` 的 `<HallSection zone="metrics" | "action" | "display" | "alert" ... />` 与 `<MetricCard ... />`（底层对应 `src/index.css` 的 `.zone-section`、`.zone-metrics`、`.zone-action`、`.zone-display`、`.zone-alert`、`.zone-header`、`.zone-body`、`.metric-card`、`.action-card`）。
  - 四类语义分区仅通过宣纸层次、边框、标题色与 `data-zone` 属性区分，**不在界面上显式渲染「指标 / 功能 / 展示 / 急报」类型前缀文字**：
    - `alert`（急报区）：需当季裁断的紧要事项（弹劾待定罪、围城、失地收复、急递密报、宫闱待裁事件），有则置顶。
    - `metrics`（指标区）：核心量化读数与全局状态概览，内部优先组合 `<MetricCard>` 与等宽对齐数字（`tabular-nums`）。
    - `action`（功能区）：政令颁行、调兵赈灾、问对审案、差遣探查、宫廷起居等交互操作工作台。
    - `display`（展示区）：台账、卷宗、历代实录、规制说明与态势纵览（通栏表格/列表可传 `flush`）。
  - 禁止在卡片左侧使用 `border-l-4` 等粗装饰色条，禁止滥用静态圆角胶囊标签。

### 4.3 浮层（弹窗 & 卷宗抽屉）
- **弹窗**：`.modal-backdrop` + `.modal-shell` + `.modal-header`，支持遮罩点击关闭（非强制阻断类弹窗）与 `useEscapeClose`。
- **抽屉**：`.drawer-backdrop` + `.drawer-shell` + `.drawer-header`，支持遮罩点击关闭与 `useEscapeClose`；人物卷宗链接统一复用 `PersonNameLink` 与四类专用 Drawer。

---

## 5. 核心引擎与公共组件复用速查表

开发新功能前，优先复用以下已有模块，避免重复编写同类逻辑：

| 业务域 | 已有模块 | 说明（勿重写） |
| :--- | :--- | :--- |
| 一级殿阁竖向导航与图标 | `src/components/HallSidebar.tsx` + `src/index.css` | `HallSidebar`、`HALL_ICONS` 与 `.hall-nav-item`/`.hall-nav-item-active` |
| 殿阁语义分区与指标卡 | `src/components/HallSection.tsx` + `src/index.css` | `HallSection`（`metrics`/`action`/`display`/`alert`）、`MetricCard` 与 `.zone-*`/`.metric-card`/`.action-card` |
| 奏折分流与排序 | `src/core/data/memorialRouting.ts` | `isXuanzhengMemorial`、`compareMemorialPriority`、`getMemorialKindLabel` |
| 奏折批阅界面 | `src/components/halls/MemorialDesk.tsx` | 宣政殿、紫宸殿共用；内含 `FoldableBody`、`SignatureNote`、`NomineeCard` |
| 银两/粮食/赤字口径 | `src/core/engine/economyScale.ts` | `formatSilver`、`formatGrain`、`isTreasuryDeficit`、`treasuryDeficitAmount`、`financeCost` |
| 纪年与日期展示 | `src/core/utils/chrono.ts` | `formatYear`、`formatEraYear` |
| 古风拟声音效 | `src/core/utils/sound.ts` | `playSound(kind, muted)`（`page`/`seal`/`drum`/`chime`/`alert`） |
| 存档与跨设备迁移 | `src/core/engine/saveSystem.ts` + `src/components/SaveModal.tsx` | 本地多槽、自动档、JSON 导出/导入、存档码互导；面板已抽为 `SaveManagerPanel` 供 `SettingsModal` 复用 |
| 人物/官职/卷宗跳转 | `src/core/engine/personArchiveRef.ts` + `src/core/engine/officeLabel.ts` + `src/components/PersonNameLink.tsx` | 统一解析人物/官职显示文案与点击跳转对应抽屉 |
| 回合内限次校验 | `src/core/engine/turnScope.ts` | `turnActionUsed(state, key, targetId?)` |
| 待办聚合 | `src/core/engine/pendingTodos.ts` | 聚合全殿待处理事项，供 `TopBar` 角标与 `TodoPanel` 使用 |
| 卷宗与疑点状态 | `src/core/engine/dossierView.ts` + `src/core/engine/evidenceIntegrity.ts` | 密档状态、疑点读取、情报互证口径 |
| 主循环与核心指令 | `src/core/engine/simulation.ts` + `src/core/engine/initGame.ts` | 换季结算、政务/财政/宗室/文教/军务核心状态迁移 |

---

## 6. 验证清单

每次代码修改完成后，必须确认：
1. TypeScript 类型检查与 Vite 打包均无错误（`npm run lint` / `tsc --noEmit` 与 `npm run build`）。
2. `src/core/data/versionHistory.ts` 已同步最新改动（含 `CURRENT_VERSION`）。
3. 本文件下方「7. 架构与代码变更历史日志」已追加本次技术变更记录。

---

## 7. 架构与代码变更历史日志

> 按时间倒序记录每次改动的技术脉络、涉及模块与公共约定演进，供后续 AI 快速对齐上下文。

| 版本 / 日期 | 改动主题 | 涉及模块 | 架构与复用约定变化 |
| :--- | :--- | :--- | :--- |
| **v1.9** (`2026-12-11`) | 项目目录分层整理（非页面文件归集与改页面跳过规范） | `docs/`、`src/core/{engine,data,types,utils}/`、`src/App.tsx`、`src/hooks/*`、`src/components/**/*`、`src/core/data/versionHistory.ts`、`AGENTS.md` | 1. 根目录下设定书与剧本文案草稿统一移入 `docs/`。<br>2. 非页面核心代码（原 `src/{engine,data,types,utils}`）整体归集至 `src/core/`，页面层（`src/components/`、`src/hooks/`、`src/App.tsx`、`src/index.css`）同步更新导入路径。<br>3. 在 `AGENTS.md` 顶部新增「§0 改页面快速跳过清单」，明确改页面时跳过 `docs/` 与 `src/core/`，提升后续迭代检索效率。 |
| **v1.8** (`2026-12-11`) | 二级页签全局置下加图标、隐藏分区类型前缀文字 | `src/components/HallSection.tsx`、`src/index.css`、`src/components/halls/{XuanzhengHall,ZichenHall,ShumiHall,WenhuaHall}.tsx`、`src/core/data/versionHistory.ts`、`AGENTS.md` | 1. 宣政殿、紫宸殿、枢密院、崇文殿的二级 `.tab-bar` 全部统一置于 `.hall-header` 正下方且配齐 `lucide-react` 语义图标。<br>2. 移除 `HallSection` 标题前显式的分区类型文字与 `.zone-tag*` 规则，保留 `data-zone` 与底色/边框视觉区分。 |
| **v1.7** (`2026-12-11`) | 一级殿阁导航移至左侧竖向图标栏 | `src/components/HallSidebar.tsx`、`src/index.css`、`src/App.tsx`、`src/core/data/versionHistory.ts`、`AGENTS.md` | 新增 `HallSidebar` 与 `HALL_ICONS`、`.hall-nav-item`/`.hall-nav-item-active` 原语，桌面端将一级导航从顶部横向条改为左侧固定竖向图标列表，保留移动端紧凑横向回退与全部角标/引导拦截逻辑。 |
| **v1.6** (`2026-12-11`) | 各殿阁二级/三级语义分区梳理与样式统一（保留宫城大图与枢密院舆图） | `src/index.css`、`src/components/HallSection.tsx`、`src/components/halls/{DasinongHall,WenhuaHall,ZongzhengHall,XuanzhengHall,ZichenHall,ShumiHall,HuangchengsiHall,YuqinHall,ChengwenHall,ZongmiaoHall}.tsx`、`halls/xuanzheng/{ActiveDebatePanel,ImpeachmentDocket,VacancyOverviewPanel}.tsx`、`halls/shumi/{ShumiAffairsTab,ShumiDiplomacyTab,GreatWallEngineeringPanel}.tsx`、`src/core/data/versionHistory.ts`、`AGENTS.md` | 1. 新增 `HallSection` 与 `MetricCard` 共享组件及 `.zone-section`/`.zone-{metrics,action,display,alert}`/`.metric-card`/`.action-card` 样式原语。<br>2. 除 `HomeScreen.tsx` 与 `StrategicMap.tsx` 外，全站九殿及二级/三级子面板全部按「急报 / 指标 / 功能 / 展示」四类语义分区重组，消除粗左边框与零散按钮/页签样式。 |
| **v1.5** (`2026-12-11`) | 精简版本历史、建立 AI 架构文档、全站 UI 与交互层级统一 | `AGENTS.md`、`src/index.css`、`src/hooks/useEscapeClose.ts`、`src/core/data/versionHistory.ts`、`src/components/SettingsModal.tsx`、`TopBar.tsx`、`TitleScreen.tsx`、全部弹窗/抽屉与宫城十殿组件 | 1. 确立 `src/index.css` 四级按钮（`.btn-*`）、`.tab-bar`/`.tab-item`、`.hall-header`/`.office-chip`、`.modal-*`/`.drawer-*` 样式原语。<br>2. 新增 `useEscapeClose` LIFO 栈接管全部可关闭弹窗/抽屉的 Esc 键；替换 `MemoNoteEditor` 原生 `window.confirm` 为行内二次确认。<br>3. 移除 `versionHistory.ts` 与 `SettingsModal.tsx` 中的版本类型标签筛选，保留简洁时间轴。<br>4. 建立本文件 `AGENTS.md`，约定「先查后复用」与「每次改动双处留痕」。 |
| **v1.4** (`2026-12-11`) | 统一设置中心与核心页面逻辑重构 | `src/components/SettingsModal.tsx`、`SaveModal.tsx`、`TopBar.tsx`、`TitleScreen.tsx`、`App.tsx`、`src/hooks/{useAutoSave,useFeedbackQueue,useScenarioDirector}.ts`、`src/core/data/{memorialRouting,versionHistory}.ts`、`src/components/halls/{MemorialDesk,XuanzhengHall,ZichenHall,ShumiHall,YuqinHall}.tsx`、`halls/xuanzheng/*`、`halls/shumi/*` | 1. 抽离 `SaveManagerPanel` 融入 `SettingsModal`，统一音效、偏好、存档与版本历史入口。<br>2. 抽离 `useAutoSave`、`useFeedbackQueue`、`useScenarioDirector` 瘦身 `App.tsx`。<br>3. 统一宣政/紫宸奏折分流口径到 `memorialRouting.ts`，拆分 `XuanzhengHall` 与 `ShumiHall` 子模块。 |
| **v1.3** (`2026-12-11`) | 玄朔关长城工程与东宫习政演练 | `src/core/engine/{greatWallSystem,scenarioDemo,seasonChecklist,imperialGuardSystem}.ts`、`src/core/data/tutorialScenario.ts`、`src/components/TutorialScenarioModal.tsx` | 引入分段长城工程、十季新手演练剧本、季末都知条陈清单与禁军直属天子体系。 |
| **v1.2** (`2026-12-09`) | 澄闻殿述职深化与地方官实体化 | `src/core/engine/{countyOfficialEntity,countyMarshalEntity,ministrySystem,vacancyOverview}.ts`、`src/components/halls/ChengwenHall.tsx` | 县令/县尉实体化入库，引入部务实绩与全国缺阙总览。 |
| **v1.1** (`2026-12-05`) | 情报互证、御览备忘与谥法校准 | `src/core/engine/{memoNotes,evidenceIntegrity,endgame}.ts`、`src/components/{MemoBookModal,MemoNoteEditor,MemoBadge}.tsx` | 引入手账备忘系统与多源情报互证机制。 |
| **v1.0** (`2026-12-03`) | 宫城十殿格局、古风拟声与存档体系 | `src/core/engine/{simulation,initGame,saveSystem}.ts`、`src/core/utils/sound.ts`、宫城十殿基础框架 | 确立十殿架构、Web Audio 古风拟声合成引擎与本地多槽/JSON/存档码持久化体系。 |
