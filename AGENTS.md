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
     1. **面向玩家的版本历史**：`src/core/data/versionHistory.ts`（**同一自然日内的所有改动合并为一条、只升一次版本号**：当日首改追加新条目并更新 `CURRENT_VERSION`，当日后续改动只并入该条不改号；跨日才追加新条目。保持纯时间倒序、不加类型筛选标签）。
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
| 殿阁视图树与卷宗下钻栈 | `src/components/hallViews.ts` + `DossierBreadcrumb.tsx` | 侧栏第三层视图注册表（`HALL_VIEWS`）；卷宗单一栈面包屑。新增导航视图登记 `HALL_VIEWS`，新增卷宗打开/关闭一律走 `pushDossier`/`popDossier`，勿直接 set inspecting* |
| 回合内限次校验 | `src/core/engine/turnScope.ts` | `turnActionUsed(state, key, targetId?)` |
| 待办聚合 | `src/core/engine/pendingTodos.ts` | 聚合全殿待处理事项，供 `TopBar` 角标与 `TodoPanel` 使用 |
| 卷宗与疑点状态 | `src/core/engine/dossierView.ts` + `src/core/engine/evidenceIntegrity.ts` | 密档状态、疑点读取、情报互证口径 |
| 五等考课后果与优等腾阙 | `src/core/engine/governanceAppraisal.ts` + `appraisalConsequence.ts` + `appraisalDisplacement.ts` + `demotionPlacement.ts` | 考等写回与待擢刷新在 `runAnnualAppraisal`；中下降等、下下黜陟统一走 `applyAppraisalConsequence`/`applySilentAppraisalConsequence`；连续两上上腾阙折只做目标筛选与构折，接任预检由 simulation 注入 `appointToOffice` 回调复用全部祖制红线，勿另写门槛。v2.2 追加：贬官降 1~2 级择阙统一走 `demotionPlacement.findDemotionVacancy`（弹劾贬官与考课下下共用），有下位阙则降补留官身、无阙才入候选池待复，唯削职为民写 `wasCommoner`；`Official.appraisalSettledTurn` 防优叙折先贬、劾处折重复处置。同届即时递补：`runAnnualAppraisal` 把本届非免议下下官原职作「预期可用阙」传入 `findAppraisalVacancy` 第五参，优等带 `vacancyOfficeId` 进折；裁决时先照章贬官腾位、把真阙提队首再擢补，勿在别处另写择阙或降幅规则 |
| 地方官全员轮转与整组裁决 | `src/core/engine/rotationSystem.ts` + `simulation.ts` + `src/core/types/game.ts` | `buildRotationPlans`（两两对调→≤5 员短链→空阙补授，本道优先/外道兜底）在造折时由 simulation 注入 `RotationAppointProbe` 做祖制预检；`buildRotationMemorial` 写 `rotationPlans`，`resolveRotation` 按整组准驳，并须透传 `prepareRotationGroup` 先整组腾空原任，县级席位的清旧/回写统一走 `appointRotationOffice`。新增轮转视图只读 `rotationOfficeLabel`，勿再写裸 officeId；新增 streak/方案字段必须可选且兼容旧档。v2.2 追加：`resolveRotation.targetBlocked` 对组内互易目标（属本组 source 席位）直接放行、仅组外 holder 才算占位，勿用 `rotationSeatHolder` 平铺 ID 与方案 officialId 裸比；规划三阶段用 `committedTargets` 按目标席位去重防多组争同席。久任走 `Official.rotationStayedRounds`（满 2 届在 `compareNodes` 置顶、实迁清零，战事暂缓/京畿常驻不计），京畿席位判定统一走 `isJingjiResidentSeat`、顶替准入统一走 `canDisplaceJingji`（外道同轨同品级、考等达上等且严格更优），勿在别处重写正则或评分。 |
| 皇帝直授职（只考课不升迁） | `src/core/engine/directAppointmentOffices.ts` + `staticData.ts` 的 `nominationRoute: 'none'` | `COURTIER_OFFICE_IDS`（殿前司/皇城司/宗正寺卿/四宦官）与 `GUANFENG_OFFICE_IDS`（三观风参议）合并为 `DIRECT_APPOINT_OFFICE_IDS` 单一真相源：`governanceAppraisal.appraisalStreamOf` 与 `appraisalPlacement.findAppraisalVacancy` 共用此表，新增内廷/直属职须登记于此并设 `nominationRoute:'none'`；考课择阙一律排除，勿再靠前缀字符串列举。殿前司补人只能走 `guardCommanderRules`，宗正寺卿/四宦官走卷宗钦点，勿为其生成荐举折。 |
| 大朝会年度议题与殿最周期 | `src/core/engine/courtCeremony.ts` + `governanceAppraisal.ts` + `simulation.ts` + `directAppointmentOffices.ts` + `src/components/halls/GrandCourtAssembly.tsx` | v2.2 新增：`EXTERNAL_COURT_EXCLUDED_EUNUCH_IDS` 是四宦官不上外朝的单一真相源，只在 `buildGrandCourt` 列席处过滤，勿误伤殿前司/皇城司/宗正寺卿/观风参议。`buildDecision` 的殿最年判定统一为 `state.turn - state.lastAppraisalTurn === 1`（考课后紧接春朝）；殿最题固定 strict/lenient/maintain，其余年份从 `DEBATE_EVENTS` 排除 inner 与 `grandCourtAgendaHistory.slice(-3)` 后确定性哈希选题，灾情/边备局势题亦入池，历史只留最近 3 条。选题必须保留原 `rng.chance(0.25)` 及命中时一次 `rng.next()` 骨架，结果不参与选题，主 RNG 零漂移。殿最政策窗口写 `appraisalStrictnessStartTurn/UntilTurn`，由 `effectiveAppraisalStrictness` 收口，窗口外按仍旧贯，旧档无字段按旧行为；`strict +5 / lenient −5` 不改。大朝会直接圣断与「发起廷议」必须共用 `applyGrandCourtDirectChoice` 与 `decision.directChoices`，事件题才走事件效果表；勿在廷议里另写通用 approve/reject 选项造成错配。朝班公问区由 `GrandCourtAssembly.appraisalPolicyLine` 展示档位与中文纪年起讫，勿泄露内部 ID。 |
| 中枢/机要在岗属性系数 | `src/core/engine/officeDutySystem.ts` | v2.2 新增六个纯函数集中承载尚书令章奏流转、监察线查实准确度、内地观察使民情预警、侍中制敕认可度、内侍都知中旨失真、枢密使军议方略；新增岗位系数一律在此扩展并由调用方接入，勿在 simulation/ministrySystem/warfare 等处重写公式。尚书令不覆盖各部尚书 `MINISTRY_ABILITY`，监察线不改弹劾触发与 RNG，观察使不侵入转运使/边境安抚，侍中不碰中书草诏，枢密使不碰主将 `commanderFactor`。廷推高野心风险提示为可选 `CourtNominee.ambitionRiskNote`，仅 UI 展示、不参与计票。v2.2 追加：军议方略 `shumishiStrategyFactor` 已改为佥书优先、旧档空槽回退枢密使；佥书兵籍/军械稽核走 `qianshuArmoryAuditFactor`（乘入 `warfare.armoryFactor`，不碰 `commanderFactor`）。 |
| 派系越线坐大硬后果 | `src/core/engine/factionEntrenchment.ts` + `p2Modifiers.ts` + `simulation.ts` | 五派连续越线第 3 季起实祸、第 5 季质变折、第 3 季起「断然削夺」自救选项，全部集中在该模块，勿在 simulation 里另写修正公式。连续计数用可选 `FactionState.factionEntrenchedSeasons`（退出越线清零）/ `factionEntrenchmentCulminationIssued`，与只增不减的 `overLineSeasons`（终局评分）分离；旧档缺字段按 0/false 兜底。五派修正源必须经 `clampP2Modifier` 收口并写入已存在的 P2 通道（清流→impeachmentHeat、勋贵→军械/军费、世家→vetoChance/clearLandResistance、豪强→localUnrest/叛乱、宦官→guardSecurity/情报失真），不得消费主 RNG；情报失真用独立派生种子。`P2_FLAGS.factionEntrenchment` 为总开关，关闭时计数仍写但实祸/质变折短路。削夺罢职复用现有清槽与出缺登记，只挑可竞争席位（锁派职位罢免仍只能补同派，无意义），罢后须重算势力。 |
| 锁派职位不计势力 | `src/core/engine/factionOfficeLock.ts` + `initGame.ts` + `simulation.ts` | 派系锁职位判定的单一真相源，供 `getOfficeMeta.lockedFaction` 与 `calculateAllFactionPowers` 共用，勿各写清单。凡 `lockedFaction` 职位（边境武职锁勋贵、内侍四职锁宦官、观风参议锁豪强等）无论谁任都不计入该派可竞争势力；因此类职位不可撼动，另在 `initGame.BASE_POWER` 加制度性固定基数（宦官 30/勋贵 60/豪强 50）代表基本盘，可竞争职位仍计入并推动越线。 |
| 武官入枢链与佥书台阶 | `src/core/engine/promotionRules.ts` + `src/core/data/staticData.ts` + `portraits.ts` | 武官升迁链为「边境经略使/京畿防御使(4) → 佥书枢密院事(3) → 枢密使(2)」；`gradeOfOffice` 中佥书 3 品（与六部同品、低于同知 2.5 品），二品仅枢密使与三省。`isNextCareerStepOffice` 收窄枢密使唯一来源为佥书、佥书来源收原经略/京畿防御，勿再让四品直升二品；同知仍禁升枢密使/禁转武职（`isDeputyShumishiTransferForbidden`）。`nextLowerGradeCandidates`、任免面板、荐举折同源生效。开局直接补一名勋贵武官任佥书、不设缺，旧档空槽回退枢密使军议系数。新中央职须同步 `CentralOfficeId`、`staticData.CENTRAL_OFFICES`、`centralInitialFaction`、`portraits.OFFICE_PORTRAITS` 与 `officeDutySystem.OFFICE_DUTY_NOTE`；立绘口径「官职一致换人不换图」，新图沿用枢密使绢本风格、去水印并裁至 1024×1452。 |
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
| **v2.2** (`2026-12-14`) | 大朝会外朝口径、殿最三年周期与廷议同源（同日追加） | `src/core/engine/{courtCeremony,governanceAppraisal,simulation,directAppointmentOffices}.ts`、`src/core/types/game.ts`、`src/components/halls/{GrandCourtAssembly,XuanzhengHall}.tsx`、`src/core/data/versionHistory.ts`、`diag-grand-court-agenda-20261214.ts` | 1. 新增 `EXTERNAL_COURT_EXCLUDED_EUNUCH_IDS` 单一真相源，只列四宦官；`buildGrandCourt` 中央官列席、opinions 与 courtQa 同源过滤，殿前司/宗正寺卿不受影响，皇城司与观风参议本不在外朝中央槽。`buildDecision` 改为殿最年固定题、非殿最年从外朝事件池按近 3 年 key 去重确定性轮换，灾情/边备局势题入池；保留 `rng.chance(0.25)` 及命中一次 `rng.next()` 骨架，主 RNG 零漂移，`grandCourtAgendaHistory` 只留 3 条。<br>2. 殿最宽严从永久生效改为三年窗口：`appraisalStrictnessStartTurn/UntilTurn` 由 `effectiveAppraisalStrictness` 收口，窗口外按仍旧贯，旧档无字段保持旧行为；`strict +5 / lenient −5` 力度不变，仅移动上下两极阈值。<br>3. `applyGrandCourtDirectChoice` 成为直接圣断与廷议裁决的唯一效果入口；`debate_it` 按 `agendaSource` 分流，事件题走事件效果表，殿最/灾赈/边备等直断题沿用 `decision.directChoices` 构造专题廷议，裁决后回写同一效果并结案大朝会，杜绝议题选项错配。新增 `agendaSource/agendaKey/grandCourtAgendaSource` 均可选兼容旧档。<br>4. `GrandCourtAssembly` 朝班公问区新增殿最政策与起讫展示，由 `XuanzhengHall` 用中文纪年季名生成定性文案，不泄露内部 ID。专项 `diag-grand-court-agenda-20261214.ts` 44/44 PASS；历史矩阵（官制 63、属性 45、坐大 54、贬官 29、轮转修复 12、五等 82、俸禄 111、全员轮转 28、内廷 43、严格 17）全绿，lint/build 通过。已重打包并覆盖线上（v2.2，链接不变）。 |
| **v2.2** (`2026-12-14`) | 轮转修正、贬官口径统一、同届递补、属性在岗挂钩、派系坐大与佥书入枢 | `src/core/engine/rotationSystem.ts`、`simulation.ts`、`src/core/types/game.ts`、`src/core/data/versionHistory.ts`、`diag-rotation-fix-verify-20261214.ts` | 1. 对调误判修复：`resolveRotation.targetBlocked` 中目标若属本组 source 席位（组内互易）则直接放行，仅当 holder 为组外人时才判占位——根因是县级 `magistrateOfficialId=mag_xxx` 与组方案 `officialId=mar_xxx` 两套 ID 恒不等、误砍约半数组。`buildRotationPlans` 三阶段新增 `committedTargets` 按目标席位去重，防旧档县令/县尉 officeId 撞车导致多组争同席。实盘首考误判暂缓 31→0。<br>2. 久任优先：新增 `Official.rotationStayedRounds`（旧档缺省 0），收尾对入池未动者 +1、实迁清零（战事暂缓/京畿常驻不计）；`compareNodes` 以"满 2 届"为第一关键字置顶，连续两任 6 年未换地者第三次考课最先配对调任。60 季末态久任 0届318/1届25/2届6/3届及以上0。<br>3. 京畿条件常驻：新增 `isJingjiResidentSeat`；京畿 civil/defense/expedition/censor 秩满仍入池为目标但常驻、不主动挑阙。`buildAdjacency.canDisplaceJingji` 仅放行外道同轨同品级、考等达上等（rank≥3）且严格更优者迁重入京畿席，京畿原任随之调赴外道（heavier）；京畿更优或无人达标则常驻、不计久任/暂留。折面单列京畿常驻人数。<br>4. 复用约定：新增久任/京畿字段均可选带兜底，不改机制公式与存档结构。京畿席位判定统一走 `isJingjiResidentSeat`，勿在别处重写正则。诊断 `diag-rotation-fix-verify-20261214.ts` 12/12 PASS；历史矩阵（轮转 28/28、俸禄轮转 111/111、五等 82/82、考课后果 32/32、官制 63/63）全绿，lint/build 通过。<br>5. 同日追加贬官口径统一与同届即时递补：新建 `demotionPlacement.ts` 抽出 `findDemotionVacancy`，弹劾贬官与考课下下共用——有原职低 1~2 级空阙则降补留官身（`demotedFromGrade`/`dismissedCooldown=4`），无阙才 `status='demoted'` 入候选池；普通贬官不写 `wasCommoner/degradedUntilTurn`，唯削职为民写 `wasCommoner=true` + 12 季且起复自县职始。新增可选 `Official.appraisalSettledTurn` 防优叙折先贬、劾处折重复黜陟。`runAnnualAppraisal` 把本届非免议下下官原职作「预期可用阙」传入 `findAppraisalVacancy` 第五参，裁决时按 `vacancyOfficeId` 反查在任下下官先贬后擢，落实「上级下下、下级上上」同届即时递补；上级无阙且考等皆在中及以上（无人被贬）才记名待擢，详审开关仍零 RNG 漂移。专项 `diag-appraisal-demotion-immediate-20261214.ts` 29/29 PASS，旧考课后果诊断 C 组按新口径适配后 32/32，其余矩阵全绿，lint/build 通过。<br>6. 同日追加内廷/直属职只考课不升迁：新建 `directAppointmentOffices.ts` 收敛 `COURTIER_OFFICE_IDS`（殿前司/皇城司/宗正寺卿/四宦官）与 `GUANFENG_OFFICE_IDS`（三观风参议）为 `DIRECT_APPOINT_OFFICE_IDS` 单一真相源，`governanceAppraisal.appraisalStreamOf` 改引用之、删本地集合。`appraisalPlacement.findAppraisalVacancy` 新增该表排除（修偏差 B：四宦官具体 ID、宗正寺卿、观风参议旧前缀表漏掉，出缺被误判可擢升、落地被派系锁/祖制拒的假成功）。`staticData` 中 `zongzheng_qing`/`dianqiansi` 的 `nominationRoute` 由 `other_civil`/`military` 改 `none`，只参与近臣考课、不生成荐举折；`nominationSystem` 注释同步。补人兜底不变：殿前司走 `guardCommanderRules` 血亲/太监暂署，宗正寺卿/四宦官卷宗钦点。诊断 `diag-internal-office-audit-20261214.ts` 43/43 PASS，历史矩阵全绿，lint/build 通过。未打包上线。<br>7. 同日追加官员属性在岗盲区补齐：`officeDutySystem.ts` 新增六个集中纯函数作为唯一真相源——`chancelleryCoordinationFactor`（尚书令 admin+prestige→flowFactor/cooldownCut）、`censorVerificationBonus`（中丞+本道监察御史 admin+corruption→会审 bonus）、`observerIntelFactor`（内地观察使 admin→新增流民系数，边境恒 1）、`menxiaEdictAcceptanceFactor`（侍中 prestige+admin→抗旨额外概率抵减）、`neishiEdictDistortionFactor`（内侍都知 admin+corruption→中旨执行折扣）、`shumishiStrategyFactor`（枢密使 military+prestige→军械/士气方略系数）。复用约定：尚书令只改 `issueMinistryOrderAction` 冷却、绝不覆盖 `MINISTRY_ABILITY`/部尚书效率；监察线只在 `rng.int(-14,14)` 前加确定性 bonus、不改 `isImpeachmentWorthy`；观察使只乘入 simulation 的新增流民分支、不动转运使与边境安抚；侍中只抵减 `maybeTriggerDisobedience` 第二次额外概率、rng.chance 次数不变；中旨折扣接 `warEdictExecutionFactor`；枢密使方略只乘 `armoryFactor`/`moraleFactor`，`commanderFactor` 仍只读出征主将 military，保住「调兵统兵分离」。廷推高野心提示走可选 `CourtNominee.ambitionRiskNote`（阈值 72 与 personalitySystem 同档）+ `NominationTally` 显示，纯 UI、不改计票、不自动否决。全部函数零 RNG、旧档缺员/缺字段中性兜底；三师荣养虚衔不动、不新增事件链、不改存档结构。诊断 `diag-office-duty-attributes-20261214.ts` 44/44 PASS（含六处接线静态守卫），历史矩阵 28/111/82/32/63/12/29/43 全绿，lint/build 通过；同日仍并入 v2.2、不升号，未打包上线。<br>8. 同日追加派系越线坐大硬后果：新建 `factionEntrenchment.ts` 统一坐大状态与修正源，`FactionState` 加可选 `factionEntrenchedSeasons`（连续越线、退出清零）/`factionEntrenchmentCulminationIssued`（本轮质变折已发），与只增不减的 `overLineSeasons`（终局评分）分离。连续越线第 3 季起五派实祸进已有 P2 通道、全为确定性修正不消费主 RNG：清流→弹劾 heat 与判决分（保留 `rng.int(-14,14)` 原位原序）、勋贵→军械成色 0.94/0.90 与军费 1.08/1.16 并接封驳、世家→vetoChance/清丈阻力、豪强→localUnrest/叛乱压力、宦官→guardSecurity/情报失真（独立派生种子）。第 5 季起每派专属三选一质变折 `entrench_crackdown`/`entrench_concede`/`entrench_gamble`（不自动亡国）；第 3 季起危机折加 `strip_seat`「断然削夺」罢该派 1~2 名可竞争要职，复用清槽/出缺登记/势力重算，真正压低势力。`P2_FLAGS.factionEntrenchment` 总开关，关闭时计数仍写但实祸/质变折短路；旧档缺字段按 0/false 兜底。诊断 `diag-faction-entrenchment-20261214.ts` 43/43 PASS、历史矩阵全绿、lint/build 通过。<br>9. 同日追加锁派职位不计势力与固定基数：新建 `factionOfficeLock.lockedFactionOfOffice` 单一真相源，`getOfficeMeta.lockedFaction` 与 `calculateAllFactionPowers` 共用——锁派职位（勋贵边境武职、宦官内侍、豪强观风等）无论谁任都不计入该派可竞争势力（罢免也只能补同派、削夺无意义）。因勋贵/豪强锁派职位占比高、排除后几乎无法越线，`initGame.BASE_POWER` 加制度性固定基数（宦官 30/勋贵 60/豪强 50）代表基本盘，可竞争职位仍计入推动越线；复测五派开局 power/阈值比 0.40~0.70。<br>10. 同日追加佥书枢密院事加层：`CentralOfficeId` 加 `shumi_qianshu`（三品武职、与六部同品、低于同知 2.5 品），`staticData.CENTRAL_OFFICES` 加定义、`initGame.centralInitialFaction` 开局直接补一名勋贵武官不设缺、portraits 加专属立绘 `m_shumi_qianshu.webp`（仿枢密使绢本像、去龙纹、绯袍持军籍文书，去水印并裁 1024×1452）。升迁链改「经略使/京畿防御使(4)→佥书(3)→枢密使(2)」：`promotionRules.gradeOfOffice` 佥书 3 品，`isNextCareerStepOffice` 枢密使唯一来源收为佥书、佥书来源收原经略/京畿防御，同知仍禁升/禁转武职，`nextLowerGradeCandidates`/任免面板/荐举折同源；`careerLadderFor` 武官线补佥书阶梯。职权：`shumishiStrategyFactor` 改佥书优先读兵略+声望、空槽回退枢密使（旧档兼容），新增 `qianshuArmoryAuditFactor`（吏治→兵籍军械账清、贪腐→采办虚冒）乘入 `warfare.armoryFactor`，不碰 `commanderFactor`、保住调兵统兵分离；召见问答、枢密院同派软警告（扩为三职任两职同派）、`OFFICE_DUTY_NOTE` 同步。重写 `diag-shumishi-career-ladder-20261212.ts`（种子从 1 改 3 因加职改变开局 RNG 落点）63/63 PASS，`diag-office-duty-attributes-20261214.ts` 补旧档回退断言后 45/45 PASS，历史矩阵全绿、lint/build 通过。同日三项仍只并入 v2.2、不升号，已重打包并覆盖线上（v2.2，链接不变）。 |
| **v2.1** (`2026-12-13`) | 界面层级扁平化与五等考课后果重构（当日合并） | `src/components/hallViews.ts`（新）、`DossierBreadcrumb.tsx`（新）、`HallSidebar.tsx`、`TopBar.tsx`、`App.tsx`、`index.css`、`halls/{Xuanzheng,Zichen,Shumi,Wenhua,Zongzheng}Hall.tsx`、`MemorialDesk.tsx`、`src/core/engine/{governanceAppraisal,appraisalConsequence,appraisalDisplacement,officialRelations,simulation,nominationSystem,promotionRules,councilSystem}.ts`、`src/core/types/game.ts`、`src/core/data/{memorialRouting,versionHistory}.ts`、`AGENTS.md` | 纯页面层改动，不改机制/数值/存档。1. 新增 `hallViews.ts` 作为「殿›视图」注册表（五殿导航级子视图，司农寺道选择等筛选器不入表），侧栏常驻树在当前殿下展开第三层；App 以 `{hall,view,token}` focus token 驱动殿内 `useEffect` 切子视图，沿用 xuanzhengFocus 模式、不入 GameState。<br>2. TopBar 待办/备忘/设置合并为单一「中枢」下拉，复用 `useEscapeClose`（enabled=hubOpen）与点击外部关闭；「结束本季」保留主按钮。<br>3. `index.css` 新增 `.seg-control`/`.seg-option` 就地分段原语，枢密院出兵用途、宗正寺已故皇嗣分组、崇文殿礼乐档位三处二级 tab-bar 改分段；`.hall-viewbar` 桌面隐藏、移动保留入口。<br>4. 五类卷宗（office/official/county/personage/emperor）由互斥 state 改为单一 `dossierTrail` 栈，栈顶派生原 `inspecting*` 变量（渲染层零改动），统一 `pushDossier`/`popDossier`/`jumpDossier`/`clearDossier`；新增 `DossierBreadcrumb` 面包屑（点层跳转 + Esc 逐层，复用 LIFO 栈）。系统弹窗不并入卷宗链。<br>5. 约定：新增殿级导航视图须登记 `HALL_VIEWS`；新增卷宗打开入口一律走 `pushDossier`、关闭走 `popDossier`，勿再直接 set inspecting*。验证 tsc/build 通过、UI 诊断 21/21 PASS。<br>6. 五等考课后果重构（同日追加）：`runAnnualAppraisal` 写回考等时按本届刷新 `appraisalPending`（中/中下/下下即清），并累加/清零 `consecutiveTopAppraisals`；`applyAppraisalConsequence` 新增 `skipPromotion` 参数，本届已判无阙的地方优等不再二次择阙，保证详审开关零 RNG 漂移。中下改「降等留任」——`demeritGradePenalty`（封顶 2）叠加到 `getOfficialGrade`，俸禄自动随降、原职与 `gradeOfOffice` 升迁线路不变，优等实授时复一等；中下官不占批折但后果由 `applySilentAppraisalConsequence` 静默落实（旧版只写台账导致降等永不生效）。下下改 `degradeToCountyReserve`：清实职、转 `reserve`、`degradedUntilTurn=turn+4`、`wasCommoner=true` 复用「自县职起复」口径；战地/宗室世掌禁军免议；玩家「削职腾阙」仍是更重的 12 季 dismissed。<br>7. 优等腾阙折：新增 `appraisalDisplacement.ts`（`findDisplacementTarget`/`buildDisplacementMemorial`，纯筛选与构折、不掷骰），折子类型 `merit_displacement` 必须同步登记 `game.ts` 的 `MemorialKind`/`displacementEntries`、`memorialRouting.ts` 的中文标签与优先级、`councilSystem.ts` 人事分流、`MemorialDesk.tsx` 结构化名单。接任预检由 simulation 注入 `appointToOffice` 克隆态试任命回调，祖制红线全部复用任免链、勿在本模块重写；裁决分支同样无条件同步 `appointToOffice` 返回的 state 引用，否则折子 resolved 会写在旧对象上。<br>8. 新增 `Official` 可选字段 `consecutiveTopAppraisals`/`demeritGradePenalty`/`degradedUntilTurn` 均旧档兜底；`getOfficialGrade` 叠加个人降等罚、`simulation.ts` 贬官起点改取 `gradeOfOffice` 避免叠加惩罚。诊断 `diag-appraisal-consequence-v21-20261213.ts` 32/32，五等 82/82、俸禄轮转 110/110、铨选 25/25、严格 17/17、后族 11/11、枢密线 44/44、UI 21/21 全绿。 |
| **v2.1** (`2026-12-13`) | 地方官全员轮转重构（同日合并，不升号） | `src/core/engine/rotationSystem.ts`、`simulation.ts`、`countyAttachment.ts`、`src/core/types/game.ts`、`src/components/halls/MemorialDesk.tsx`、`diag-rotation-full-20261213.ts`、两份历史轮转诊断、`versionHistory.ts`、`AGENTS.md` | 1. 用户拍板四点全部落地：本届秩满地方官全员入池，取消 `ROTATION_BATCH_LIMIT=40`；两两对调优先，三至五员短链兜底，最后空阙单补；平调与迁重均本道优先、全国兜底；本道平调一次仍未升官或迁重者强制外道。<br>2. `rotationSystem.ts` 重写为确定性规划层：`buildRotationPlans` 按 `gradeOfOffice`/`postWeight`/考等排序建邻接，对调须双方互认，短链 `findCycle` 显式以 `ROTATION_MAX_CHAIN=5` 封顶，`daoAllowed`/`targetScore` 落实本道优先与 `mustCrossDao` 外道约束；全程不消费 RNG、不改传入 state。<br>3. 新增 `RotationMoveEntry`、`RotationPlanGroup`、`Memorial.rotationPlans` 与 `Official.rotationDaoLateralStreak`（旧档缺省 0）；`buildRotationMemorial` 由 simulation 注入 `RotationAppointProbe` 在克隆态预检祖制红线，不合格组整组跳过；`rotationOfficeLabel` 统一输出中文官名，杜绝折面槽位 ID 泄露。<br>4. `resolveRotation` 新签名接收 plans 与 `prepareRotationGroup`：`hold_all` 全留，其余按组准驳；`rotate_heavier_only` 只执行 `hasHeavier` 组。对调/短链先在克隆态整组腾空原任再逐人赴新阙，任一步失败整组回退；目标被组外人占据或本季已下敕则整组暂缓，绝不顶替。组后 `finalizeRotationVacancies` 只对真正空下的源任登记 rotation 出缺并清掉已填掉的旧空阙。<br>5. `appointRotationOffice` 在 `appointToOffice` 基础上同步县级 `county` 平铺知县/县尉字段并复用 `onCountyMagistrateAppointment`；升官、同秩迁重、跨道清 streak，本道平调累加。`MemorialDesk` 以整组方案为主视图、可展开单组详情，旧折无 `rotationPlans` 时回退秩满名单。<br>6. 验证：全员轮转专项 28/28、俸禄轮转 111/111、五等考课 82/82，范围诊断 21 样本秩满 3637 人次且无单折硬上限；历史矩阵、lint/build 全通过。旧档/旧折兼容，不打包不上线，等用户检查本地后再授权发布。 |
| **v2.0** (`2026-12-12`) | 官制品级、考课铨选、俸禄轮转与舆图体系重构（当日合并） | `src/core/engine/*`、`src/core/data/*`、`src/core/types/game.ts`、`src/components/**/*`、`src/App.tsx`、`docs/御衡-设定与架构书.html`、多份 `diag-*-20261212.ts` | 1. 官制品级与监察：品级 1~6 + 半级由 `rankOrder` 表达，新建 `promotionRules.ts` 升迁纯判定层与 `censorMigration.ts` 七道监察御史槽位（旧档迁移 + 述职纳入）；弹劾目标扩至中央/道/府州/县、地方官案双署名；候选池收紧起授资格、贬削复起分轨；中使密查改内帑支付。<br>2. 俸禄与轮转：新建 `salarySystem.ts` 逐人品级季俸 + 任地系数，差异化本色禄米/折色银、亏空缓发与补发安全阀；新建 `rotationSystem.ts` 三载秩满折、同轨迁转/40 员上限/战事暂缓，同秩迁重获稳定空阙；修复 `resolveRotation` 误用恒真 `if(outcome)` 的幽灵出缺隐患（应为 `if(outcome.ok)`）。<br>3. 五等考课：`AppraisalGrade` 增「中」档，`appraisalPlacement.ts` 集中择阙，`runAnnualAppraisal` 改决策分组（merit/silent/admonished/censured/courtier/guanfengNotes），三折输出 + 中下诫勉台账；阀门 A 详审控量、阀门 B 分类剥离。门槛文武分轨校准（文上中 115、武 120，上等约 26%）。<br>4. 考课铨选：新增 `appraisalRank`/`appraisalFirstSort`，`appraisalScoreBonus` 按有效考等计分（含 `appraisalPending`）；`pickNominees` 保留原比较器与 RNG 消费顺序、`appraisalScoreBonus*30` 主导；`appraisalPending` 落库兼容旧档；`pendingMeritCandidatesForOffice` 兑现「无阙留任、遇阙优先入荐」。<br>5. 严格按考课与权署：`nextLowerGradeCandidates` 在任下一级取人、退取次等不漂移 RNG；`appointToOffice` 第 6 参 `meritActing` 使破格加「权」；`generateActingReview` 扩至道/府州权署、转正销记名；`county_promotion` 废止、存量折留中归档。<br>6. 舆图：新建纯确定性几何层 `src/core/data/mapGeometry.ts`（Voronoi 共享边连片领地 + 府内完整县界，局部 LCG 不消费主 RNG）；`StrategicMap.tsx` 三视图 + 点选下钻 + 内嵌凡例；再以 `LAYER_OPACITY` 分 base/civil/military 语义分层、`inkCompensation`/`fs()` 字号线宽反向补偿、分级标签与随视野贴边，补辖县/据点下钻详目，不新增 GameState 字段。<br>7. 口径修正与入口：廷议裸 ID 经 `tuituiOfficeLabel` 译中文并扩 `migrateOfficeLabels` 清洗；清流 500→600、世家 205→260；弹劾知县折改本道监察御史主署；`appointCountyOfficialAction` 补全自择县官、大朝会裁决后禁用公问、习政导演层读 `askedIds` 修第 5 季复命。<br>8. 设定联动：修边患豁免读错字段、账本现金口径、加俸基数三处 bug；`lastSeasonDockedCount` 上屏夺俸数、批阅台结构化名单；架构书同步 v2.2 设定。全部诊断（官制 63 / 五等 82 / 俸禄轮换 106 / 铨选 25 / 严格 17 / UI 21 / 县官 22 / 领地 94 / 县界 178 / 升迁折 15）全绿，lint/build 通过。存档结构兼容。<br>9. 后族典兵禁任精确化（同日追加）：`ConsortClan.fatherOfficialId` 新字段——册立后妃时由 `designateConsortFather` 从在册同姓官中确定性择一人为父（不消费 RNG）；`clanSystem.isConsortClanMember` 以该父之 `clanId` 同族精确判后族，替代原「派系相同即后族」（曾误伤 82% 在任官）；`nominationSystem`（荐举折/下一级在任）与 `courtNominationSystem`（廷推）候选池对枢密/兵部/殿前司源头过滤后族；`appointToOffice` 保留红线兜底；高层荐举准奏增「任命是否落地」校验，失败不写假成功朱批、折留未决并回显祖制拒绝。旧档无父亲锚点一律不判后族。专项诊断 11 项通过。<br>10. 枢密使武官升迁线（同日追加）：`promotionRules.ts` 新增 `isMilitaryOffice`/`isDeputyShumishiTransferForbidden`/`isNextCareerStepOffice`/`nextCareerStepOrder`，把"下一迁"从纯品级窗口改为升迁线判定——枢密使取 `dao:*:expedition` 经略使（正途）与 `dao:*:defense` 防御使（备位），同知枢密院事按架构书「不可升枢密使、不得转武职」源头排除；`nominationSystem.eligibleCandidatesForOffice`/`nextLowerGradeCandidates` 与 `simulation.appointToOffice` 复用同一红线，避免荐举"准奏不落地"；`pickNominees` 对枢密使整段顶入下一迁武官而不新增 RNG 消费。`OfficialDrawer` 任免遴选池改为在野候补 + 在任下一迁官，标出现职并禁用后族/储君禁任候选。专项诊断 26 项通过，历史诊断（后族 11 / 严格考课 17 / 考课荐举 25 / 五等考课 82 / 升迁折 15 / UI 21 / 县官 22 / 官制 63 / 舆图 94+178 / 俸禄轮转 106）全绿，lint/build 通过。<br>11. 枢密使来源收窄与迁重路线校准（同日追加）：`isNextCareerStepOffice` 枢密使只收边境道经略使（正途）与京畿道防御使（次途），内地/边境防御使不得直升（须先升本道经略使或迁重为京畿防御使）；显式放行「边境防御使→本道经略使」副手转正（同为四级），`nextCareerStepOrder` 同步排序，荐举折/下一迁/任免面板共用收窄口径；`postWeight` 县级按所属道区分「京畿 6 > 边境 4 > 内地 2」给知县补同秩迁重空间；府州武官命名统一为「府钤辖（最重）/州都监/军知军」五处显示点，明确都监、知军→钤辖为迁重；`appointToOffice` 不设来源硬校验（亲授属破格通道，与考课破格同理），来源收窄只作用铨选链条。专项诊断 40 项通过，历史诊断全绿，lint/build 通过。同日追加：寨主/堡监押文武轨修正——旧 `/^county:(寨|堡)/` 正则匹配槽位前缀失效（实为 `county:ct_xxx`），寨堡武官被误判文官、轮转误入文轨；`isMilitaryOffice`/`rotationLine` 增可选 state 按 `county.type` 判寨堡为武职/武轨、知县为文职/文轨（县尉仍由 `:marshal` 正则判武，无 state 保守回退），`isDeputyShumishiTransferForbidden` 透传 state，荐举/任免/任命三处同步；专项 44+110 项全绿。 |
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
