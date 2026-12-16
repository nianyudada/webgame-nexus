# 《御衡》AI 协作与系统架构指南（AGENTS.md）

> **致所有参与本项目修改的 AI 编码助手**：在编写或改动任何代码之前，请先通读本文件。本项目的核心工程原则是**按目录边界精准检索（改页面跳过非页面目录）、严格复用既有系统与方法、保持视觉与交互统一、每次改动必须留痕**。

---

## 0. 改页面快速跳过清单（提速必看）

本项目已将**页面视图层**与**非页面核心/文档层**彻底隔离。**当任务仅涉及页面布局、UI 样式、文案展示、按钮/页签/弹窗交互时，请严格遵守以下读写范围，不要扫描或通读非页面目录：**

| 分类 | 目录 / 文件 | 修改页面/样式/交互时的处理策略 |
| :--- | :--- | :--- |
| **直接跳过（勿读勿扫）** | `docs/` | 纯设计设定书与剧本文案草稿，不参与构建，**改页面时完全跳过**。 |
| **直接跳过（勿读勿扫）** | `src/core/engine/` | 131 个纯 TS 规则引擎与状态迁移文件，体量最大；**改页面时直接跳过**，勿全文扫描（仅在修改玩法公式/数值时进入）。 |
| **直接跳过（按需查）** | `src/core/data/` | 静态配置、邻接表、舆图几何、画像与事件文案；**改页面时跳过**（仅收尾更新版本记录时编辑 `src/core/data/versionHistory.ts`）。 |
| **直接跳过（按需 grep）** | `src/core/types/` | 全量 `GameState` 类型定义；不要通读全文，确需确认某字段时仅对目标字段名 `grep`。 |
| **直接跳过** | `src/core/utils/` | 纪年（`chrono.ts`）与音效（`sound.ts`）工具，按第 5 节接口名直接复用即可。 |
| **直接跳过** | `public/` | 静态图片与立绘资源，改页面时无需遍历。 |
| **页面主工作区（必看按需读）** | `src/index.css` | 全站 CSS 变量、按钮层级、页签、侧边导航与语义分区样式原语。 |
| **页面主工作区（必看按需读）** | `src/App.tsx` | 顶层页面骨架、左侧一级导航挂载、全局弹窗/抽屉调度。 |
| **页面主工作区（按需读）** | `src/hooks/` | 4 个页面交互 Hook（`useEscapeClose` 等），直接复用勿重写。 |
| **页面主工作区（按需读）** | `src/components/` | 顶栏、左侧导航、视图树、卷宗面包屑、弹窗、抽屉、公共 UI 原语与 `halls/` 宫城十殿页面（只读目标殿阁文件即可）。 |

> **搜索技巧**：做页面级 `grep` 时直接限定目录为 `src/components src/hooks src/App.tsx src/index.css`，避免扫进 `src/core/engine/`（131 个文件）和 `docs/`。

---

## 1. 核心协作铁律（不可违背）

1. **禁止重复造轮子 / 禁止随意新写同类方法**
   - 写任何新逻辑之前，**先看本文件第 3、4、5 节索引**，需要时再查对应目录（`src/hooks/`、`src/components/`、`src/index.css` 或 `src/core/`）。
   - 已有同类工具函数、状态 Hook、格式化方法、弹窗壳层或按钮样式时，**必须直接复用或在其上扩展**，严禁在页面组件里重复写一遍相似逻辑（例如：格式化银两/粮食/年号、官员或官职名展示、弹窗 Esc 关闭、奏折分类路由、存档读写、音效触发等）。
   - 若确实需要新增共享能力，应放入对应分层目录（页面交互入 `src/hooks/` 或 `src/components/`，样式原语入 `src/index.css`，纯领域逻辑/数据入 `src/core/`）并在本文件登记。

2. **每次改动必须同步形成历史记录（严格区分玩家口径与技术口径）**
   - 任何涉及功能、玩法、平衡、UI、交互或架构重构的改动，在完成代码验证前，**必须同步更新两处记录**：
     1. **面向玩家的版本历史**：`src/core/data/versionHistory.ts`（**同一自然日内的所有改动合并为一条、只升一次版本号**：当日首改追加新条目并更新 `CURRENT_VERSION`，当日后续改动只并入该条不改号；跨日才追加新条目。保持纯时间倒序、不加类型筛选标签）。
        - **文案硬规范**：`title` 简练明确（10–22 字，不加「当日合并」缀词）；`summary` 限 1–2 句玩家可读白话；`changes` 控制在 4–7 条，按「主题词：白话说明」组织。**严禁**写入代码变量/函数/文件名、诊断脚本通过数、RNG 细节或「重打包上线」等开发流水账。
     2. **面向 AI 的架构变更日志**：本文件末尾 **「7. 架构与代码变更历史日志」**（写明日期/版本、改动摘要、涉及模块、新增或调整的公共约定；**同一版本号仅保留一行**，同日追加直接并入该行，勿拆出重复版本行）。

3. **零回归与存档兼容原则**
   - 修改交互或 UI 时，**不得破坏既有游戏机制、数值公式或存档结构**。
   - 若新增 `GameState` 字段，必须提供缺省兜底值或迁移函数（参考 `src/core/engine/*Migration.ts`），保证旧版浏览器本地存档、JSON 文件与存档码皆可无损加载。
   - 严禁使用浏览器原生 `window.alert` / `window.confirm` / `window.open`（使用组件内行内二次确认或统一弹窗）。

4. **隐田与隐丁数据永不对玩家展示（铁律，长期记忆）**
   - `County.hiddenLandRate`、`County.hiddenPopRate` 及其派生数量、比例、百分比或预警阈值，**永远不得在任何面向玩家的界面中展示**（包括舆图色块、舆图标注、图例、右侧/底部详数面板、州县列表、弹窗、悬浮提示与奏报数值）。
   - 玩家只能通过政令行动（如「清丈隐田」「编审人丁」）与模糊朝政线索间接治理，严禁将隐田/隐丁作为可见数值或分色依据泄露给玩家。

---

## 2. 技术栈与目录分层

- **栈**：React + TypeScript + Vite + Tailwind CSS v4（`src/index.css` 使用 `@import "tailwindcss";` 与 `@layer components` 定义全站样式原语），图标统一使用 `lucide-react`。
- **视觉基调**：「宣纸朱批」古风理政手账风格（主底色 `--color-paper: #F5F1E8`、亮纸 `--color-paper-bright: #FAF7F0`、墨色 `--color-ink: #1F1C18`、朱批 `--color-cinnabar: #9E2A2B`、石绿 `--color-jade: #2B5B4E`、赭石 `--color-ochre: #9A6324`）。

```text
/
├── AGENTS.md                       # AI 协作指南、跳过清单与变更日志（唯一必读入口）
├── build-standalone.cjs            # 单文件 HTML 离线打包脚本（把 dist 内联为单页）
├── docs/                           # 【非页面·设计文档，改页面跳过】
│   └── 新手剧本-东宫习政-剧本文案草稿.md
├── public/                         # 【非页面·静态资源，改页面跳过】立绘与图标
└── src/
    ├── main.tsx                    # React 挂载入口
    ├── App.tsx                     # 【页面层】顶层调度容器：挂载十殿、全局浮层、卷宗栈与 4 个核心 Hooks
    ├── index.css                   # 【页面层】全站 CSS 变量、焦点环、四级按钮/页签/分段/导航/分区/浮层原语
    ├── hooks/                      # 【页面层】顶层可复用 React Hooks（4 个）
    ├── components/                 # 【页面层】所有 React UI 组件与宫城十殿页面
    │   ├── TopBar.tsx              # 顶部栏（宫城首页透明无底、入殿自动冻结防穿透；左：朱印、纪年、第几季与圣寿脉象；右：「待办」+「中枢」下拉）
    │   ├── HallSidebar.tsx         # 导出 HallDock 与 HALL_ICONS：底部居中一体化直角 Dock 的宫城十殿导航段
    │   ├── HallSubNav.tsx          # 殿阁二级视图左侧直角占位菜单（sticky 随滚、深红白字选中态，与右侧正文左右并排）
    │   ├── StrategicMapOverlay.tsx # 全局九州舆图浮层（由 Dock 最左「舆图」唤起，左上角关闭，复用 StrategicMap）
    │   ├── BottomDock.tsx          # 底部居中一体化直角悬浮 Dock（左独立「舆图」｜中 HallDock｜右合并国库/仓廪/民情政况与「结束本季」）
    │   ├── HallSection.tsx         # 殿阁二级/三级语义分区容器（HallSection）与指标卡原语（MetricCard）
    │   ├── TitleScreen.tsx         # 标题页与登基建朝向导
    │   ├── SettingsModal.tsx       # 统一设置中心（常规与音效 / 存档管理 / 版本历史）
    │   ├── SaveModal.tsx           # 导出 SaveManagerPanel（供 SettingsModal 复用）及独立存档弹窗
    │   ├── FeedbackOverlay.tsx     # 提示队列 Toast 与事件结果确认框
    │   ├── CeremonyModals.tsx      # 召见对话实录弹窗、季末结算与都知条陈弹窗
    │   ├── OfficialDrawer.tsx      # 官职与官员卷宗居中弹窗
    │   ├── CountyOfficialDrawer.tsx# 县级官（知县/县尉/寨主/堡监押）卷宗居中弹窗
    │   ├── PersonageDrawer.tsx     # 宗室/后妃/人物卷宗居中弹窗
    │   ├── EmperorDrawer.tsx       # 皇帝本纪卷宗居中弹窗
    │   ├── PersonNameLink.tsx      # 统一可点击人物姓名链接（自动路由到对应卷宗弹窗）
    │   ├── PersonCard.tsx          # 全站统一人物卡（左独立大立绘画龛 + 右信息与操作区）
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
        ├── engine/                 # 131 个纯 TypeScript 领域引擎与规则模块
        ├── data/                   # 13 个静态配置、舆图几何、文案、路由口径、画像路径、版本历史（versionHistory.ts）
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

### 4.2 浮卷式全局骨架、底部 Dock 与殿阁页签
- **顶部状态栏（`TopBar.tsx`）**：宫城首页（`activeHall === 'home'`）透明无背景融于画卷；进入具体殿院（`activeHall !== 'home'`）自动冻结宣纸实底头部（`backdrop-blur-md` + 细底线）避免正文滚动穿透。左示御衡朱印、纪年、第几季与可点开御览本纪的圣寿脉象；右置「待办」入口（含待处理计数，位于「中枢」左侧）与「中枢」下拉（御览备忘 / 系统设置）。
- **左侧直角占位二级菜单（`HallSubNav.tsx` + `hallViews.ts`）**：仅当当前殿阁存在二级视图（宣政、紫宸、枢密、崇文、宗正）时在 `max-w-7xl` 内容流内作为左侧列与右侧正文左右并排布局（`sticky top-[72px]`，`.subnav-shell`/`.subnav-item`/`.subnav-item-active`，零圆角、选中态深红实底配纯白图标与文字），彻底取代五殿原横排页签。
- **底部居中一体化直角悬浮 Dock（`BottomDock.tsx` + `HallDock` + `StrategicMapOverlay.tsx`，统一高度 `--dock-height: 76px`、零圆角、深红白字选中态）**：
  - **最左独立入口**：新增「舆图」入口，点击弹出全局九州舆图浮层 `StrategicMapOverlay`（`z-40`，左上角固定「关闭舆图」按钮并支持 `useEscapeClose`，内置完整 `StrategicMap` 交互与直达枢密院入口，枢密院原有功能不变）。
  - **中段**：`HallDock`（导出于 `src/components/HallSidebar.tsx`），按「宫阙总览 | 前朝军国 | 考察内廷」竖线分组承载宫城十殿。
  - **右段合并**：将国库、仓廪、民情「政况」概览（点击向上展开直角详情面板）与「结束本季」主推进按钮直接合并至 Dock 右侧，整条 Dock 默认居中悬浮；停留 2 秒无操作或页面向下滚动（含殿内滚轮下滚）自动向下隐藏，视口底缘保留 `28px` 高度触发区与居中 `.dock-trigger-handle` 触发檐，移入/点击/聚焦即可浮出（悬停、聚焦或展开政况面板期间不隐藏）；巡殿引导期间整体让位给 `TourGuideBar`。
- **结构顺序**：所有殿阁顶部统一采用 `.hall-header`（左：殿名 `h2` + 副标题；右：仅放单枚非人物类辅助按钮如「历代先帝本纪全卷」），不再在五殿内重复渲染横排二级页签，**也不再把本殿主官塞在顶栏 `.office-chip`**。
- **语义分区规范（除 `HomeScreen` 宫城大图与 `StrategicMap` 枢密院舆图外全站适用）**：
  - 统一使用 `src/components/HallSection.tsx` 的 `<HallSection zone="metrics" | "action" | "display" | "alert" ... />` 与 `<MetricCard ... />`（底层对应 `src/index.css` 的 `.zone-section`、`.zone-metrics`、`.zone-action`、`.zone-display`、`.zone-alert`、`.zone-header`、`.zone-body`、`.metric-card`、`.action-card`）。
  - 四类语义分区仅通过宣纸层次、边框、标题色与 `data-zone` 属性区分，**不在界面上显式渲染「指标 / 功能 / 展示 / 急报」类型前缀文字**：
    - `alert`（急报区）：需当季裁断的紧要事项（弹劾待定罪、围城、失地收复、急递密报、宫闱待裁事件），有则置顶。
    - `metrics`（指标区）：核心量化读数与全局状态概览，内部优先组合 `<MetricCard>` 与等宽对齐数字（`tabular-nums`）。
    - `action`（功能区）：政令颁行、调兵赈灾、问对审案、差遣探查、宫廷起居等交互操作工作台。
    - `display`（展示区）：台账、卷宗、历代实录、规制说明与态势纵览（通栏表格/列表可传 `flush`）。
  - 禁止在卡片左侧使用 `border-l-4` 等粗装饰色条，禁止滥用静态圆角胶囊标签。
- **全站统一人物卡规范（`PersonCard.tsx` + `Portrait.tsx` + `.person-card*`）**：
  - 凡展示具体人物/官职在任者/候选人的卡片，**一律复用 `PersonCard`**，统一采用「左独立大立绘画龛（`.person-card-portrait-pane`：放大呈现半身像或古风占位，浅宣纸底加竖线分隔）+ 右信息与功能区（`.person-card-main`：内含 `.person-card-info` 姓名/职衔/状态/元信息/详情/通栏正文 与 `.person-card-actions` 独立操作带，无操作时不渲染）」，禁止在殿阁或弹窗内手写零散人物卡。
  - **殿阁主官统一迁入页内（`PresidingOfficeCard`）**：凡具体殿阁对应在任主官（如皇城司提举与宿卫、崇文殿礼部/翰林、司农寺卿与户工二部、枢密院三职与殿前司、宗正寺卿），统一在页内独立 `<HallSection>` 中以 `PresidingOfficeCard` 展示（立绘、姓名、职衔、派系任期、简述 + 独立「卷宗 / 任免」操作带），不再放于 `.hall-header` 顶部。
  - `layout="card"`（左大立绘、右上信息、右下操作，默认 `md` `88×118`）用于网格展示（三省六部、后妃、三公、述职、宦官、大朝会六部述职等）；`layout="row"`（左大立绘、中信息、右操作，窄屏右栏上下折行，默认 `sm` `64×86`）用于名录、谱系、廷议、作战问策、奏折候选等密集列表。

### 4.3 浮层（统一缓出弹窗、卷宗弹窗栈与左下角提醒）
- **统一弹窗缓出**：`.modal-backdrop` + `.modal-shell` + `.modal-header` 内置与游戏指引一致的缓出进场动效（`modal-backdrop-in` 260ms 淡入微磨砂、`modal-shell-in` 340ms `cubic-bezier(0.16,1,0.3,1)` 轻升缩放），支持遮罩点击关闭（非强制阻断类弹窗）与 `useEscapeClose`；新增弹窗必须复用该壳层，禁止手写 `fixed inset-0`。
- **卷宗弹窗栈与左右分栏**：五类卷宗（官职/官员/县级/人物/皇帝：`OfficialDrawer`、`CountyOfficialDrawer`、`PersonageDrawer`、`EmperorDrawer`）统一采用居中 `.modal-backdrop` + `.modal-shell`（不再做成右侧抽屉，也不再渲染顶部悬浮 `DossierBreadcrumb` 返回条），共享 `App.tsx` 的 `dossierTrail` 单一栈并由弹窗自身 `useEscapeClose` 逐层关闭；含立绘的三类卷宗（官员/宗室后妃/皇帝）统一采用 `.dossier-split`（左定宽 `.dossier-portrait-pane` + 3:4 `.dossier-portrait-frame` 大立绘不随右栏滚动，右 `.dossier-content-pane` 承载页签与全部详情/操作），人物链接统一复用 `PersonNameLink`。
- **提醒队列**：`FeedbackOverlay.tsx` 的 `ToastStack` 固定于左下角且高于底栏（`fixed bottom-[calc(var(--dock-height)+2rem)] left-5`），以 `AnimatePresence` + `motion.div` 提供缓出进场与退场动画，避免遮挡底部 Dock。

---

## 5. 核心引擎与公共组件复用速查表

开发新功能前，优先复用以下已有模块，避免重复编写同类逻辑：

| 业务域 | 已有模块 | 说明（勿重写） |
| :--- | :--- | :--- |
| 底部一体化 Dock、全局舆图浮层与左侧二级悬浮菜单 | `src/components/{HallSidebar,HallSubNav,BottomDock,StrategicMapOverlay}.tsx` + `hallViews.ts` + `src/index.css` | `HallDock`、`HALL_ICONS`、`HallSubNav`、`HALL_VIEWS`、`BottomDock`、`StrategicMapOverlay` 与 `.dock-*`/`.subnav-*`（直角、深红白字选中态） |
| 殿阁语义分区与指标卡 | `src/components/HallSection.tsx` + `src/index.css` | `HallSection`（`metrics`/`action`/`display`/`alert`）、`MetricCard` 与 `.zone-*`/`.metric-card`/`.action-card` |
| 奏折分流与排序 | `src/core/data/memorialRouting.ts` | `isXuanzhengMemorial`、`compareMemorialPriority`、`getMemorialKindLabel` |
| 奏折批阅界面 | `src/components/halls/MemorialDesk.tsx` | 宣政殿、紫宸殿共用；内含 `FoldableBody`、`SignatureNote`、`NomineeCard` |
| 银两/粮食/赤字口径 | `src/core/engine/economyScale.ts` | `formatSilver`、`formatGrain`、`isTreasuryDeficit`、`treasuryDeficitAmount`、`financeCost` |
| 纪年与日期展示 | `src/core/utils/chrono.ts` | `formatYear`、`formatEraYear` |
| 古风拟声音效 | `src/core/utils/sound.ts` | `playSound(kind, muted?)`（`wood`/`page`/`brush`/`seal`/`drum`/`chime`/`alert`）、`setSoundMuted`/`getSoundVolume`/`setSoundVolume`；内置防叠音冷却、高优先级压制与微幅自然音色扰动，子组件可省略 `muted` 直调 |
| 存档与跨设备迁移 | `src/core/engine/saveSystem.ts` + `src/components/SaveModal.tsx` | 本地多槽、自动档、JSON 导出/导入、存档码互导；面板已抽为 `SaveManagerPanel` 供 `SettingsModal` 复用 |
| 人物/官职/卷宗跳转 | `src/core/engine/personArchiveRef.ts` + `src/core/engine/officeLabel.ts` + `src/components/PersonNameLink.tsx` | 统一解析人物/官职显示文案与点击跳转对应抽屉 |
| 全站统一人物卡 | `src/components/PersonCard.tsx` + `src/components/Portrait.tsx` + `src/index.css` | 左侧独立大立绘画龛 + 右侧信息与专属操作带（`PersonCard` 及殿阁主官专用 `PresidingOfficeCard`，支持 `layout="card"\|"row"`、`boxClassName`/`scaleClassName` 放大立绘、`portraitMuted` 空缺态、`expandedPanel` 展开条），新增人物卡片必须直接复用 |
| 殿阁视图树与卷宗下钻栈 | `src/components/hallViews.ts` + `src/App.tsx` | 左侧二级菜单视图注册表（`HALL_VIEWS`）；`dossierTrail` 卷宗单一栈（已移除顶部 `DossierBreadcrumb` 浮条）。新增导航视图登记 `HALL_VIEWS`，新增卷宗打开/关闭一律走 `pushDossier`/`popDossier`，勿直接 set inspecting* |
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
| **v2.4** (`2026-12-16`) | 季末结算分栏、底栏自动收起、刑狱人物卡与全站拟声音效升级 | `src/core/utils/sound.ts`、`src/components/{CeremonyModals,FeedbackOverlay,BottomDock,TopBar,SettingsModal,SaveModal,TitleScreen,CoronationModal,TutorialDialogueModal,TutorialFlow,EndgameModal,OfficialDrawer,CountyOfficialDrawer,AnnalsModal,StrategicMapOverlay,StrategicMap}.tsx`、`src/components/halls/{MemorialDesk,ZichenHall,XuanzhengHall,DasinongHall,ZongzhengHall}.tsx`、`src/components/halls/xuanzheng/{ImpeachmentDocket,VacancyOverviewPanel}.tsx`、`src/core/engine/{simulation,powerSystem,imperialIntelligence}.ts`、`src/App.tsx`、`src/index.css`、`src/core/data/versionHistory.ts`、`AGENTS.md` | 1. `SeasonSettlementModal` 扩宽至 `max-w-5xl` 并接入 `useEscapeClose(onCancel)`，主体重构为桌面端左右独立滚动分栏：左栏（44% 宽，浅宣底）以 2×3 网格集中展示本季度支/征粮/府库仓廪增减、民心走势、待办读数及急报/结局提示；右栏独立呈现都知条陈五事点阅、皇嗣赐名、临朝催请与本季内廷奏报。<br>2. `FeedbackOverlay.ToastStack` 底部定位由 `bottom-5` 调整为 `bottom-[calc(var(--dock-height)+2rem)]`，随 `--dock-height` 动态避让底部 Dock。<br>3. `BottomDock` 新增停留 2 秒自动向下隐藏、页面与殿内滚动栏捕获向下滚动/滚轮下滚立刻隐藏与底缘 `28px` 高度触发浮出（配合 `motion/react` 驱动底栏、居中 `.dock-trigger-handle` 触发檐与政况详情面板的缓出/缓冲位移渐隐动效；触发檐仅在存在待处理事项时显示一枚朱红圆点，不再累加数字；仅 `:focus-visible` 键盘聚焦锁住底栏，鼠标点击切殿不再残留焦点阻塞下滑或自动收起）。<br>4. `MemorialDesk` 桌面端双栏高度由 `calc(100dvh-308px)` / `min-h-[440px]` 增高至 `calc(100dvh-224px)` / `min-h-[520px]`，`App.tsx` 主容器底边距由 `pb-32` 收为 `pb-14`。<br>5. 修复 `simulation.ts`/`powerSystem.ts`/`imperialIntelligence.ts` 在 `state.rumors` 满 40 条截断后同季生成重复 `rm_<turn>_41` 编号的问题（改为确定性递增去重，零 RNG/字段改动），并在 `ZichenHall.tsx` 渲染键补索引兜底兼容旧档。<br>6. `ImpeachmentDocket`（宣政殿「刑狱·三法司」）顶部新增刑部尚书与御史中丞 `PresidingOfficeCard` 主官区，案件内的被劾官、弹劾人、刑部尚书、御史中丞（含本道监察御史入口）、大理寺复核及已结案涉案官全面统一为 `PersonCard`。<br>7. **拟声音效引擎升级与全站覆盖**：`src/core/utils/sound.ts` 新增 `wood`（檀木轻叩）与 `brush`（朱笔落墨）两类物理建模声源、模块级同步静音 `setSoundMuted`、本地持久化主音量 `getSoundVolume`/`setSoundVolume`（`yuheng_volume_pref`）、同类防叠音冷却与高优先级压制调度、自然频率/截止微扰及 Web Audio 节点自动断连释放；`SettingsModal` 扩充 7 类试听并新增主音量滑块；`App.tsx` 补齐卷宗下钻、全路径切殿、备忘读写、季末点阅/赐名、廷议/大朝会问对音效，并校准宣战/军议/屯田（`drum`）、弹劾/重刑定罪/抄家/叛乱危机（`alert`）、修长城/撤兵（`seal`）与反间密函（`brush`）语义；`MemorialDesk`、`TopBar`、`BottomDock`、`TitleScreen`、`SaveModal`、`CoronationModal`、`TutorialDialogueModal`、`TutorialFlow`、`EndgameModal`、`OfficialDrawer`、`CountyOfficialDrawer`、`AnnalsModal`、`StrategicMapOverlay`、`StrategicMap`、`DasinongHall`、`VacancyOverviewPanel`、`ZongzhengHall` 全部接入轻叩/翻页/落墨/仪式音效。 |
| **v2.3** (`2026-12-15`) | 长城双向阻隔、上奏人去重、佥书入枢、七项瑕疵修正、三公甲/廷议甲、立绘压缩、行政舆图重构与全站人物卡统一 | `src/core/engine/{greatWallSystem,officeLabel,accessionEvents,lineage,shumiFactionCollusion,heavyPunishmentEvidence,sanshiSystem,sanshiHonorMigration,saveSystem,debateStanceResolver,factionStanceAI,debateEvents,activeDebateSystem,powerSystem,simulation}.ts`、`src/core/data/{zoneAdjacency,mapTacticalAdjacency,versionHistory}.ts`、`src/core/types/game.ts`、`src/index.css`、`src/components/{PersonCard,Portrait,StrategicMap,mapCanvasRenderer,OfficialDrawer,CourtDebateModal}.tsx`、`src/components/halls/{MemorialDesk,XuanzhengHall,ZichenHall,ShumiHall,WenhuaHall,ZongzhengHall,YuqinHall,ChengwenHall,HuangchengsiHall,DebatePanel,GrandCourtAssembly}.tsx`、`src/components/halls/shumi/ShumiWarCouncilModal.tsx`、`public/portraits/*.webp`、`AGENTS.md` | 1. **长城双向真相源**：新增 `isZoneFrontallyShieldedByGreatWall`（复用段映射与 `isPrefectureShieldedByGreatWall`），并入 `isZoneReachable`——无侧翼时正面被长城屏蔽的入口敌境不可出兵；绕经已归我相邻敌境不受阻，玄朔关作屏障据点不算绕行通道。`launchCampaign`／枢密院按钮／舆图高亮箭头共用此源，`recover_` 收复豁免。战损仍立（built\|\|damaged）、关破过窗口恢复，敌我对称，零 RNG。<br>2. **战术摘要同步**：`mapTacticalAdjacency` 不再把被长城阻断的府州登记为出塞出发地，`canCounterAttackNow` 不误开；浮层四处文案改双向口径。<br>3. **上奏人去重**：数据源缺额兜底改「某堂官（署理）」；新增 `isRedundantSenderName` 渲染兜底隐去旧档重复官名，真实在册不受影响。<br>4. **佥书入问策席**：`buildWarCouncil` 补佥书一席（同知后、殿前司前），立场随 `zone.difficulty` 分档、文本佐议核军实；`WarOpinion.role` 新增独立值 `shumi_qianshu`，使该席不被封驳裁决（`role==='shumishi'`）与御前定策挑在京武将（`role==='general'`）误命中；在京武将席排除佥书 id；标题/规制文案同步，缺额旧档退回四席。<br>5. **同派坐大单一真相源**：新增 `shumiFactionCollusion(state)`——只看同知是否被枢密使/佥书武官集团同化，武官内部同派或同知权署/空缺皆不算；任命软警告／军议坐大惩罚／枢密院 UI 警告条三处共用，惩罚仍皇权−3＋该派势焰+3、禁军御前定策豁免，文案统一。零新增存档字段、不动封驳概率与主 RNG。<br>6. **查实无文案**：`simulation.ts` 弹劾折转中使核查案时 `reportText:''` 改走 `buildCountyIncumbentReport` 同源生成，不再「已查实却空文案」。<br>7. **问同僚去重缩量**：`summonDialogue.ts` 按官方 id／「官职+姓名」跨层去重、道级同僚限 2 人、每人短评压缩；先照常走完措辞生成、只在展示/留痕层限流，主 RNG 零漂移，`stanceFromDialogue` 只读问题标签不受影响。<br>8. **职位 ID 泄露**：`governanceAppraisal.meritAppraisalBody` 增 state 参数，拟补/拟调之阙走 `displayOfficeText` 译中文。<br>9. **轮转长文折叠**：`MemorialDesk` 方案按 swap/chain/vacancy 分组、每类默认显前 5 组；裁决回执 `r.notes` 与已批卷宗 `resolutionNote` 用可复用 `FoldableBody`（由 MemorialDesk 导出、XuanzhengHall 复用）折叠。只动展示不动算法。<br>10. **宗室与禁军**：殿前司职衔「皇弟亲王/皇子亲王」改玉牒封号（开局封号提为 `INITIAL_BROTHER_TITLE` 常量共用）；`impeachmentSystem` 新增 `isRoyalGuardCommander`——宗室掌禁军自动弹劾评分从宽（密档×6、野心不计）且查实阈值 45→57；`guardCommanderRules.installGuardCommander` 在皇弟与太监之间插入「在京成年远支宗室权署」（`kind:'kin'`），太监为最后兜底。<br>11. **举荐候选红线同源**：新增 `appointmentRedlines.ts`（`isMilitaryCommandOffice`／`isFrontierCommandOffice`／`isConsortBarredFromOffice`），`nominationSystem`（合例候选池＋下一迁候选）与 `simulation.appointToOffice` 三处共用；后族典兵扩及一切军职/兵权（含道级经略使）、边镇经略使勋贵门槛在候选池生效，杜绝「折中列出、准奏打回」。<br>12. 验证：`diag-greatwall-bidirectional-20261215.ts` 38/38、`diag-shumi-qianshu-collusion-20261215.ts` 28/28，历史矩阵全绿；本批按用户约定不跑黑盒诊断、改以白盒链路核对，lint/build 通过。<br>13. **三公甲·刑处置分级**：新增 `heavyPunishmentEvidence.ts` 作单一真相源——流放/抄没/赐死/株连须弹劾在案或密档「已移交法司」（构陷/过期/待移不算），弹劾定罪路径显式豁免；`OfficialDrawer` 重刑按钮无凭据禁用、有凭据首次点击行内「确认执行」，不再用原生 confirm。<br>14. **三公甲·三公优礼统一**：`sanshiSystem.isSanshiEligible` 收为二品（太尉限枢密使、司徒/司空限三省长官，同知枢密院事剔除）；`eligibleSanshiTitle` 按文武选空席；`simulation.idle_title` 由假致仕改走 `promoteToSanshi` 正统三公册；新增 `sanshiHonorMigration.ts` 在存档链把旧「三公优礼」误致仕者迁回在册，文华殿三公页副标题同步口径。<br>15. **廷议甲·朝堂博弈同源**：新增 `debateStanceResolver.ts`——席位五档立场（派系五维政见×选项标签＋原稿锚点＋忠诚/野心/贪腐/兵略/吏治＋国库/边患/灾情/殿最），按在席权重和归一出每选项势头（≥+0.25 顺势/≤-0.25 逆势）；200 条事件池、18 篇主动廷议、旧通用/大朝会回退三链生成时写入 `choiceMomentum` 与按势锁定的 `reshapeCount`（逆势 2/势均 1/顺势 0）。追问改「拉拢翻档＋改口私议」，派生种子只依赖 `rngSeed + debate.id + officialId`，绝不写回主 RNG。裁决逆势收益×0.7（事件池收益/减负字段按白名单打折，代价、布尔授权、税制动作、封驳偏置与科举回写不折）、强推合法另补皇权+2；力斥权重臣可借既有 `stanceTrend.vetoChance` 通道触发封驳（扣皇权、派系躁进、点名，坐大致翻倍），廷推与大朝会直断题不打折。旧档缺字段按原稿 stance 与势均兜底；`CourtDebateModal` 改用 `useEscapeClose`，两处 UI 三档分组加五档强度字与纯文字「众议相合/议论纷纭/众议相左」读数，不露数值。<br>16. **人物立绘批量压缩**：使用 `sharp` 无损观感重缩放压缩 `public/portraits/` 全部 87 张人物立绘（3 张皇帝立绘 640px/q80，84 张大臣/后妃/宗室立绘 384px/q78，跳过 3 张全屏底图），总体积由 17.40 MB 降至 1.45 MB（−91.7%）。<br>17. **版籍（行政）舆图贫富纯色、三类警象图徽与永不展示隐田隐丁铁律**：`mapCanvasRenderer.ts` 新增 `WealthTier`/`WEALTH_TIER_META`/`resolveWealthTier` 统一府/县级色块严格仅按贫富（县均 `taxBase`：殷富/丰足/寻常/瘠贫/边军屯戍）分色；新增 `drawRefugeeIconScreen`（破笠行杖·流民过多）、`drawHighTaxIconScreen`（方孔钱加征·赋税偏重，复用 `taxSystem.isDaoRemitted` 排除蠲免道）、`drawDisasterIconScreen`（旱焰/洪涛/飞蝗/疫瘴·已知灾情）三类明刻风图徽，同步更新 `LegendKind`、嵌入式 Canvas 凡例与 `StrategicMap.tsx` 浮层 SVG 凡例；彻底移除 `PrefectureMetrics`、地图小注、右栏指标格、道级摘要与辖县明细中的 `avgHiddenPct`/`avgHiddenPopPct`/`hiddenPct`，并将「隐田与隐丁数据永不对玩家展示」固化写入 `AGENTS.md` §1 第 4 条铁律。<br>16. **战守舆图点击逻辑反转**：`mapTacticalAdjacency.TacticalSelectionSummary` 新增 `arrows`（主，以选中地块为焦点）/`reverseArrows`（次，反向参考）；选中我方地块/道主显敌军来犯方向、次显我方可出击方向，选中敌方地块/失守府州主显我方可进讨方向（带 sourceDaoId/actionKind 可发起）并保留集中进讨按钮、次显该敌境来犯方向。以两个镜像组合函数 `incomingEnemyArrows`/`outgoingFriendlyArrows` 复用既有 `computeEnemySelectedSummary`/`computeFriendlyOriginArrows` 真相源，仅按 to 节点过滤，长城双向阻隔与可达性口径零改动；Canvas 按 stance 上色与图例（我攻朱红/敌犯橙赭）天然匹配、无需改渲染层。多出发地沿用默认道、不加选道步骤，主 RNG 与存档结构零改动。<br>18. **行政舆图渲染层补齐与灾情口径回归**：`mapCanvasRenderer.ts` 补齐远端 `67e298b` 遗漏的 `WealthTier`/`WEALTH_TIER_META`/`resolveWealthTier` 与 `PrefectureMetrics` 贫富/警象字段，版籍底色与县级色块统一按可见税基分色（军屯单列边军屯戍档），新增 `drawRefugeeIconScreen`/`drawHighTaxIconScreen`/`drawDisasterIconScreen` 供 Canvas 凡例、府州警象与浮层 SVG 图徽共用；`StrategicMap` 道级摘要恢复复用 `visibleDisasterInfo`，瞒报未勘实只写「风闻有异」，不再直读 `dao.disaster`。本批只补页面渲染与文案，机制公式、存档结构与主 RNG 零改动。<br>19. **弹劾查实口径与出阙诊断**：`impeachmentSystem.judgeImpeachment` 贪墨事实分 0.55→0.60（用户拍板退档）、三法司立场合计 ±32→±24（刑部 12/御史 8/大理 4），贪墨 ≥75 豁免孤证 40 分封顶；`evidenceScoreModifier` 的签名与孤证封顶本身不动，仅在 cap 生效判定处加巨贪豁免条件。`reportImpeachments` 的 insufficient 回报折新增 `insufficientEvidenceHint`，按外朝证据/公文移文实况给补证路径。`appraisalPlacement` 新增 `diagnoseVacancyRejection`，复用 `findAppraisalVacancy` 同一套过滤常量与判定函数输出中文官名诊断，`appraisalConsequence` 折上与静默两处无阙 note 附诊断；出阙登记、pendingVacancies 队列、补位规则与祖制过滤零改动。`rng.int(-14,14)` 原位原序，主 RNG 与存档结构零漂移。<br>20. **监军玩法实效化**：新建 `src/core/engine/supervisorEffect.ts` 为单一真相源，`supervisorProfile(state)` 按监军督公贪墨/忠诚分 `vacant`/`clean`/`normal`/`corrupt` 四档，统一供随军中使掣肘概率（0.12/0.24/0.34）、反间与核勋贵 `extraSkillAdj`、季末勋贵好感流失与枢密院事务页文案；`fieldSupervisorBenefits(state,cmp)` 统一给随机扰动幅度、补给贪墨减免、胜仗皇权/宦官好感与惩创削丁口加成，随军勾选的收益/风险首次可感知。`simulation.ts` 保留 `rng.chance` 原位只换概率来源，轻/中度掣肘仅写战役日志、仅重度生成 `supervisor_dispute`；申斥/换人写可选 `ActiveCampaign.supervisorChastened`（旧档缺省 false）并经 `chastenedSupplyRelief` 再减补给损耗，换人/惩处/处斩一并清 `commanderMismatch`。`warfare.ts` 敌方扰动幅度走同一真相源但 `rng.next()` 次数不变；`courtEvents.rollCourtOutcome` 新增可选 `extraSkillAdj=0`，反间与核勋贵共用，核勋贵结果落地边患压力/勋贵好感可见文案；`frontierPopulationSystem.applyPopulationLoss` 新增可选 `extraRate=0` 兜底旧调用。`staticData.riskNote`、`officeDutySystem.OFFICE_DUTY_NOTE`、`ShumiAffairsTab`、`ShumiWarCouncilModal` 同步用玩家能懂的中文说明，不暴露概率数值/内部 officeId。机制公式不改祖制，主 RNG 与旧档零漂移。<br>21. **府州与寨堡实职第 1–3 批**：`officeDutySystem.ts` 新增 F 段统一真相源——`prefectureCivilEffect(state,pfId)` 按知府/知州吏治与操守给 `taxFactor`(0.94~1.06)、`refugeeRelief`(±1) 与中文 note，边地「军」无 `governorOfficeId` 按制度中性 1 返回；`prefectureMilitaryEffect` 按钤辖/都监/知军武略与操守给 `defenseFactor`(0.94~1.06)、`moraleDelta`(±1)；`prefectureMilitaryDaoFactor` 按 `PREFECTURE_STATIONED_TROOPS` 分防兵额加权汇总，外层只乘一次；`fortWardenDaoBonus` 按本道边寨堡在任寨主/堡监押武略与操守均值给守备 −2~+3，缺员不计。`simulation.ts` 按府缓存知府系数并接入田赋、商税与良吏/贪庸流民修正（保底 20 与 ±1 封顶不变），季末道级按加权 `moraleDelta` 修一次 `armyMorale`；`occupationSystem.garrisonDefenseScore` 接入道级武职系数与寨堡加成，不改兵籍归道、长城可达、攻方强度与主 RNG。`LABEL_DUTY` 补知府/知州/钤辖/都监/知军/寨主说明，`OfficialDrawer` 卷宗显示本任成效定性 note。全批纯函数、零 RNG、零新增 GameState 字段，旧档只读现有槽位，不暴露公式与内部 ID。<br>22. **同知/三公/观风/宗正做实第 4–7 批**：`officeDutySystem.ts` 新增 E2 段——`shumiFushiAuditFactor(state)` 按同知枢密院事吏治/操守给 `troopRoll`(0.97~1.03)、`supplyRelief`(0~1) 与 note（佥书管军械、同知管兵籍军费，分工不重叠），缺员中性返回；`sanshiCounselEffect(state)` 读在册未起复三公按声望/忠诚给 `stabilizeDelta`(-1/0/+1)，`isSanshiIncumbent` 供卷宗判定。`simulation.ts` 的 `decideWarCouncilAction` 对 conservative/normal/allout 三档乘 `troopRoll`、custom 亲定不折，银粮预扣与封驳判定仍按原 `scale.troops`（零 RNG 漂移），补给稽核并入 `supplyRelief`；季末 `courtEdictCaution` 衰减改为 `-(3+stabilizeDelta)`。观风参议 `guanfengSurveyStrength` 访察上限 3→5、`guanfengHiddenLandDelta` 基幅 0.01→0.015，但 `guanfengSurveyTargets` 随机掷取仍封顶 3 次、超出按隐田排序确定性补足，主 RNG 零漂移且隐田硬上限 0.55 不变；`royalStipendEffect` 改为 `1.06-admin*0.002`、clamp 0.88~1.04 并补 note，`ZongzhengHall` 禄米卡与 `OfficialDrawer` 卷宗显示中文定性说明。全批纯函数、零 RNG、零新增 GameState 字段，旧档按 `state.sanshi ?? []` 兜底，不暴露概率与内部 ID。<br>23. **观风来源道博弈与军寨田册**：`staticData` 三席改名观风左/中/右参议（左中右仅班次，不锁地理）；`initGame.createOfficial` 增可选 `forcedHometownDaoIds`/`forbiddenHometownDaoIds`，过滤候选池但保持一次 `rng.pick`，开局三席强制不同道；`guanfengSystem` 换届候选籍贯改主荐人本籍道，荐举折读真实道名，三掷文案骨架不变。`officeDutySystem.guanfengSurveyScope` 为访察分道真相源：常规护三席本籍、合查其余四道，两席同籍则护多数席本籍并把少数席本籍列为优先政敌道，旧档无籍贯则全国访察；`guanfengSurveyTargets` 纳入军寨、政敌道优先，随机掷取仍封顶 3 次。`simulation` 观风清丈与屯田扩税基覆盖军寨，风闻写明参议姓名与来源道；普通田赋征收、商税与流民仍按军管旧例排除军寨；零新增 GameState 字段、主 RNG 零漂移，不展示隐田数值与内部 ID。<br>24. **兵燹荒芜率（战乱田亩代价）**：新增可选 `CountyData.warFallowRate`(0~0.4，旧档缺省 0)，真相源 `warFallowSystem.ts`——`addWarFallow`/`reclaimWarFallow`/`warFallowTaxFactor`/`warFallowReclaimFactor`/`warFallowLabel` 全纯函数零 RNG；幅度按用户确认三处：失守 `WAR_FALLOW_ON_FALL`=0.30、围城 `WAR_FALLOW_SIEGE` 猛攻/相持/挫退 0.02/0.01/0.005×factor、战败不加。`fallPrefecture` 与 `applySiegeWear` 累加荒芜率，`recoverPrefecture` 不清零并写中文定性编年（用 `warFallowLabel`，不露数值）；`simulation` 年初结算在 `isNewYear` 块内按民心/边境/灾情复垦一次（×0.75/0.85/0.92，收敛到 0），田赋 `landYield` 乘 `warFallowTaxFactor` 按未荒份额征收。田册 `taxBase` 不在战乱中骤减，失守县税赋层仍按 `occupiedBy` 停收；主 RNG、存档结构、考课五等阈值零改动，玩家侧仅定性文案。<br>25. **作战体系重构与新附善后**：`initGame` 显式分族战和——南蛮开局 `warState:'war'`/`warStartTurn:0`，北狄西戎 `peace`，旧档 `undefined` 仍由 `isFactionAtWar` 兜底为交战。`launchCampaign` 新增 `purpose`/`siegeStrategy`，战期仍只掷一次 `rng.int(zone.minSeasons, zone.maxSeasons)`，强攻 `max(1,base−1)`、长围 `min(maxSeasons+2,base+2)`、野战保持 base，主 RNG 零漂移；`decideWarCouncilAction` 以作战方式定最终 `purpose`，未宣战强攻/长围降级野战，地图与枢密院入口统一。`warfare` 长围费改 `(9000+difficulty*1500)*ECONOMY_SCALE`；`newTerritorySystem.ts` 为归属道与规模真相源（北狄→朔方、西戎→瀚宁，按战后 `populationOf`＋层级/难度推导田亩、丁口、商税、治安、民怨、驻军，王庭高／盟城中／普通低），`territoryNamingSystem` 弃固定模板并写 `zone.linkedDaoId`，玩家侧只给定性等差。新增 `CountyData.newTerritoryGraceYears/EndTurn` optional 与 `MemorialKind 'new_territory_grace'`：赐名后主帅续奏善后折，玩家钦定休养 1/2/3 年；期内县循环早退（田赋商税不征、不记积欠、不入考课，`governanceAppraisal.countiesOf` 同口径过滤）、国库每季按规模与年数付银粮（`newTerritoryGraceUpkeep`，并入边务台账）、反叛门槛/概率按年数下调但仍用原单次 `rng.chance`，期满清字段并写定性编年。占领计数统一：`applyPostWarSettlement` 与 `applyTerritoryNaming` 不再 +1，胜利裁定只标 `pendingNaming`，拓地/实土在 `applyTerritoryNaming` 赐名建置完成时记一次，南蛮改流仍在其凯旋分支记一次；`annualTribute` 注释确认冬季一次入账。<br>26. **全站人物卡两分区视觉统一与殿阁主官入页**：新增统一组件 `src/components/PersonCard.tsx`（含 `PresidingOfficeCard`）、`.person-card*` 样式原语（`src/index.css`）及 `Portrait.tsx` 的 `md` 立绘档位（`w-14 h-[76px]`），将人物信息区（立绘/占位、姓名、职衔、状态、元信息、详情与通栏正文）与专属操作区（`layout="card"` 底栏 / `layout="row"` 右栏，窄屏折行，只读卡省略）彻底分离；全量迁入清宁殿（后妃/镜鉴）、宗正寺（宗正寺卿/今上/玉牒谱系/已故皇嗣/外戚）、崇文殿（礼部尚书与翰林学士/辅臣佞臣录/翰林待诏/三公/待制录）、司农寺（司农寺卿与户工二部）、澄闻殿（述职官）、皇城司（提举/宿卫四职）、宣政殿（三省六部/监察/观风/六部堂上）、紫宸殿（待召名录/已选官/宣召面圣/内廷四宦）、枢密院（枢密使/同知/佥书/殿前司/各道主官/作战议事问策）、廷议（内嵌与弹窗）、大朝会（六部述职/辖区陈情/列席百官）及奏折批阅台（荐举/考课/急递联荐/赐婚/册立后妃），彻底清空各殿顶栏 `.office-chip` 人物条，纯 UI 重构、零逻辑/存档/RNG 变更。<br>27. **奏折台左右分栏独立滚动与上奏人人物卡**：`MemorialDesk.tsx`（紫宸殿内廷批折与宣政殿面议军国共用）桌面端改为视口定高双栏独立滚动（`lg:h-[calc(100dvh-308px)] lg:min-h-[440px]` + 左右各自 `lg:overflow-y-auto overscroll-contain`），左栏增加固定「待批奏折」件数与急递计数顶栏，右栏切折或批毕通过 `readingScrollRef` 自动回顶，彻底免去长折批毕再滚回页顶翻找队列；新增 `MemorialSenderCard`（基于两分区 `PersonCard`），按在册官员/后妃宗室/县级官/具奏官署/朝臣联奏自动解析立绘（或古风占位）与卷宗/官职入口。<br>28. **全站弹窗缓出动效统一、人物卷宗改居中弹窗与左下角缓出提醒**：`src/index.css` 新增 `modal-backdrop-in`/`modal-shell-in` 关键帧，为 `.modal-backdrop`/`.modal-shell` 统一挂载与游戏指引一致的 `cubic-bezier(0.16,1,0.3,1)` 缓出动效与微磨砂底幕，并将 `CeremonyModals`、`NamingPopup`、`CourtDebateModal`、`SaveModal`、`FeedbackOverlay.EventOutcomeModal`、`TutorialScenarioModal`、`TutorialDialogueModal`、`TutorialFlow.LegacyLetterModal` 全量收口对齐；`OfficialDrawer`、`PersonageDrawer`、`CountyOfficialDrawer`、`EmperorDrawer` 四类卷宗由右侧抽屉改为居中 `.modal-backdrop`/`.modal-shell` 弹窗；`FeedbackOverlay.ToastStack` 由右下角迁至左下角（`bottom-5 left-5`）并加 `AnimatePresence` + `motion.div` 缓出进退场动画。<br>29. **移除顶部卷宗返回浮条、人物卡与卷宗弹窗左右分栏及澄闻殿行排布**：删除 `src/components/DossierBreadcrumb.tsx` 与 `App.tsx` 顶部「返回/卷宗/Esc 逐层退回」浮条（保留 `dossierTrail` 栈与弹窗自身 `useEscapeClose` 逐层出栈），四类卷宗弹窗恢复标准垂直居中；`Portrait.tsx` 新增可选 `boxClassName`/`scaleClassName`，`PersonCard.tsx` 与 `src/index.css` 调整为左立绘独立区（`sm` 64×86 / `md` 88×118 / `lg` 112×150）+ 右信息操作区，`ChengwenHall.tsx` 述职官由三列网格改为单列行排布（`layout="row"` + 右侧竖排操作列）；`src/index.css` 新增 `.dossier-split`/`.dossier-portrait-pane`/`.dossier-portrait-frame`/`.dossier-content-pane`，`OfficialDrawer`（`max-w-4xl`）、`PersonageDrawer`（有立绘 `max-w-3xl`）与 `EmperorDrawer`（`max-w-4xl`）统一改为左侧固定大立绘独立区（3:4 全幅 `hero` 像 + 身份铭牌）+ 右侧页签与全部详情操作滚动区。纯 UI 重构，零逻辑/存档/RNG 变更。 |
| **v2.2** (`2026-12-14`) | 派系坐大、佥书入枢、大朝会重构、属性实效、轮转/贬官校准与浮卷式 UI / Canvas 舆图重构深化 | `src/core/engine/{factionEntrenchment,factionOfficeLock,demotionPlacement,directAppointmentOffices,officeDutySystem,rotationSystem,courtCeremony,governanceAppraisal,promotionRules,greatWallSystem,occupationSystem,simulation,initGame}.ts`、`src/core/data/{staticData,portraits,mapGeometry,mapTacticalAdjacency,zoneAdjacency,versionHistory}.ts`、`src/core/types/game.ts`、`src/App.tsx`、`src/index.css`、`src/components/{TopBar,HallSidebar,HallSubNav,BottomDock,StrategicMap,mapCanvasRenderer,StrategicMapOverlay,SettingsModal,hallViews,NominationTally}.tsx`、`src/components/halls/{GrandCourtAssembly,XuanzhengHall,ZichenHall,ShumiHall,WenhuaHall,ZongzhengHall}.tsx`、`AGENTS.md` | 1. **派系坐大与锁派口径**：新建 `factionEntrenchment.ts`（连续越线第 3 季五派实祸入 P2 通道、第 5 季三选一质变折、第 3 季起 `strip_seat` 削夺）与 `factionOfficeLock.ts`（锁派职位不计可竞争势力，以 `initGame.BASE_POWER` 固定基数承托基本盘）。<br>2. **佥书枢密院事加层**：`CentralOfficeId` 新增 `shumi_qianshu`（三品武职，专属立绘 `m_shumi_qianshu.webp`），武官链收为「经略/京畿防御→佥书→枢密使」，新增 `qianshuArmoryAuditFactor` 并将 `shumishiStrategyFactor` 改为佥书优先、旧档空槽回退枢密使。<br>3. **中枢属性在岗生效**：`officeDutySystem.ts` 集中新增尚书令、监察线、内地观察使、侍中、内侍都知与枢密院方略六个零 RNG 纯函数；廷推高野心提示走 `CourtNominee.ambitionRiskNote` 纯 UI 展示。<br>4. **轮转/贬官/直授职校准**：修复县级对调 `targetBlocked` 误判并加 `committedTargets` 去重；新增 `rotationStayedRounds` 久任优先与 `isJingjiResidentSeat` / `canDisplaceJingji` 京畿条件常驻；新建 `demotionPlacement.ts` 统一弹劾与考课下下贬官口径并支持同届即时递补；新建 `directAppointmentOffices.ts` 收敛十项皇帝直授职（`nominationRoute:'none'`、考课择阙排除）。<br>5. **大朝会外朝口径与三年殿最**：`EXTERNAL_COURT_EXCLUDED_EUNUCH_IDS` 过滤四宦官列席；殿最宽严改为三年窗口（`effectiveAppraisalStrictness`），非殿最年近三年去重轮换；直断与廷议统一走 `applyGrandCourtDirectChoice`。<br>6. **浮卷式 UI、高帧率 Canvas 舆图、敌我边界与长城 1:1 共边对齐、战守接壤阻断及设置调试模式**：`TopBar.tsx` 宫城首页通透无底、入殿冻结宣纸头，左示纪年/第几季/圣寿，右上并置「待办」与「中枢」；`BottomDock.tsx` 收敛为居中一体化直角悬浮 Dock（`--dock-height: 76px`，零圆角，深红白字选中态），最左「舆图」唤起全屏黑透遮罩 `StrategicMapOverlay.tsx`（`z-40` 覆盖顶栏与底栏，「关闭舆图」改 `fixed top-3.5 left-3 sm:left-5` 悬浮不占行高，总览/版籍/战守切换置于左侧居中悬浮）；新建 `mapCanvasRenderer.ts` 将 `StrategicMap.tsx` 重构为高 DPI Canvas 2D 引擎（预编译 `Path2D`、滚轮定点缩放 1x–12x 与左键拖拽平移）并配齐三套氛围色板 `MAP_THEMES`（`overview` 古宣 / `census` 青瓷版籍 / `war` 铁灰战备）；北境长城四段改为仅 `built`/`damaged` 时逐段显形；`drawXuanShuoPassScreen` 重绘明代重檐敌楼关城（四态，锚点精准落于 `EDGES.sn_w` 中点 `[418,130]`），并同风格新增 `drawImperialCityScreen`（京兆府皇城：汉白玉须弥座 + 朱红三门宫墙 + 左右小阙楼 + 鎏金重檐庑殿大顶 + 龙纛旗）与 `drawRegionalSeatScreen`（六道首府及迁治治所：砖石单拱城台 + 四齿垛口 + 朱柱厅廊 + 黛青重檐飞檐顶 + 官旗，均支持 `isHostile` 失陷态，同步扩展 `LegendKind` `'citadel'`）；山脉重绘为硬朗折线棱面、东坡斧劈阴面与斜皴笔触的古刻峻峰；渲染图层重排为「地块底色 → 江河湖海与峻峰 → 全层级行政与疆域边界线」；`mapGeometry.ts` 新增尺度自适应分形 `fractureCartographicEdge` 与有机多微地格区域生长县界划分（去重虚线 `internalBorderPath`），并修复石门三隘（断云口）边界错位与双字遮挡；新建纯确定性接壤拓扑引擎 `src/core/data/mapTacticalAdjacency.ts`（统一整合 `PREFECTURE_ADJACENCY`、`ZONE_ADJACENCY` 与对称 `BORDER_PREFECTURE_TO_ZONES`，严格限定进攻仅及直接接壤区域），并将北狄六部与西戎五部多边形全部重构为显式共边多边形（北狄前排四部与大靖北疆四段长城 1:1 共用同一边段：`west` 瀚宁垣 `hn_w+hn_e`：`pf_xuanwei`/`pf_jinghan`↔`bd_xuanheyuan`；`gate` 玄朔关 `sn_w`：`pf_zhenrong`↔`bd_dongying`；`middle` 安朔障 `sn_m`：`pf_anshuo`↔`bd_baicaoyuan`；`east` 怀朔塞 `sn_e`：`pf_huaishuo`↔`bd_tieyaochuan`；后排 `bd_wangting`/`bd_xiaying` 退居深漠不直接接壤中土；西戎 `xr_passes` 东缘精确锁定 `hw_n+hw_s` 对齐 `pf_xuanwei`/`pf_weiyuan`，不再越界外溢至北狄或西南荒原）；`greatWallSystem.ts` 新增分段防护查询单一真相源 `GREAT_WALL_PREFECTURE_SEGMENT` / `isPrefectureShieldedByGreatWall` / `getBlockingGreatWallSegmentForBorder`，由 `occupationSystem.ts`（`isFrontlineFor` / `frontierDistanceByPrefecture`）与 `mapTacticalAdjacency.ts`（`wallBlockedTargets`）共用，任一长城段建成即阻断敌方跨界接壤进攻（我方仍可出塞进攻），`war` 视图开放全部域外敌境点选并在 `mapCanvasRenderer.ts` 新增目标地块脉冲高亮、60fps 条件 `rAF` 弯曲流光箭头及 `wallBlockedSegments` 石青脉冲防线光带与「长城阻隔」印签，右侧浮层同步呈现接壤攻防卡与石青色长城阻断提示并直连 `onOpenWarCouncil` / `onOpenRecoverCouncil` 及枢密院/司农寺实操回调；`HallSubNav.tsx` 居中置左置于 `max-w-7xl` 正文宽度之外，五殿横排页签彻底移除；`SettingsModal.tsx` 新增 `debug` 页签（本地 `yuheng_debug_mode_v1` 开关，不污染 `GameState`），由 `App.tsx` 挂载一键竣工四段长城与玄朔关、国库现银 +100 万两、国家仓廪 +100 万石三项调试回调。 |
| **v2.1** (`2026-12-13`) | 界面层级扁平化、五等考课后果重构与地方官全员轮转 | `src/components/{hallViews.ts,DossierBreadcrumb.tsx,HallSidebar.tsx,TopBar.tsx}`、`src/App.tsx`、`src/index.css`、`src/components/halls/{Xuanzheng,Zichen,Shumi,Wenhua,Zongzheng}Hall.tsx`、`MemorialDesk.tsx`、`src/core/engine/{governanceAppraisal,appraisalConsequence,appraisalDisplacement,rotationSystem,officialRelations,simulation,nominationSystem,promotionRules,councilSystem,countyAttachment}.ts`、`src/core/types/game.ts`、`src/core/data/{memorialRouting,versionHistory}.ts`、`AGENTS.md` | 1. **界面扁平化**：新增 `hallViews.ts` 与侧栏三级视图树；`TopBar` 待办/备忘/设置合并为「中枢」下拉；新增 `.seg-control`/`.seg-option` 就地分段控件，`.hall-viewbar` 桌面端隐藏、移动端保留；五类卷宗改由 `dossierTrail` 单一栈驱动并配 `DossierBreadcrumb`。<br>2. **五等考课后果**：待擢资格随本届考等刷新；中下改「降等留任」（`demeritGradePenalty` 叠加品级与俸禄并后台静默落实）；下下解任贬入候补；新增 `appraisalDisplacement.ts` 支撑连续两上上无阙「优等腾阙折」（`merit_displacement`，复接任免祖制红线）。<br>3. **全员轮转**：取消 40 员单折上限，重写 `rotationSystem.ts` 为「两两对调 → ≤5 员短链 → 空阙单补」确定性规划层，落实本道优先/连续本道平调强制外道（`rotationDaoLateralStreak`）、克隆态祖制预检、整组原子腾空与县级平铺回写（`appointRotationOffice`），`MemorialDesk` 升级为整组方案视图。 |
| **v2.0** (`2026-12-12`) | 官制品级、五等考课铨选、俸禄轮转与九州舆图体系重构 | `src/core/engine/{promotionRules,censorMigration,salarySystem,rotationSystem,appraisalPlacement,governanceAppraisal,nominationSystem,courtNominationSystem,clanSystem,simulation,officeLabel}.ts`、`src/core/data/{mapGeometry,staticData,versionHistory}.ts`、`src/core/types/game.ts`、`src/components/{StrategicMap,OfficialDrawer,halls/*}.tsx` | 1. **官制与监察**：统一 1~6 品与官序，新建 `promotionRules.ts` 与 `censorMigration.ts`（七道监察御史及旧档迁移），弹劾扩至四级并收紧起复资格。<br>2. **俸禄与轮转**：新建 `salarySystem.ts`（品级季俸、本折兼支与亏空缓发补发）与 `rotationSystem.ts`（三载秩满轮转，按 `county.type` 校正寨堡武官文武轨）。<br>3. **五等考课与铨选**：新增「中」档与 `appraisalPlacement.ts`，考等成为铨选第一关键字；非上等破格加「权」并扩权署复奏，废止旧知县升迁折。<br>4. **九州舆图**：新建纯确定性几何层 `src/core/data/mapGeometry.ts`（Voronoi 连片领地 + 完整县界），`StrategicMap.tsx` 升级为三视图语义分层与缩放反向补偿。<br>5. **后族与武官升迁线**：`ConsortClan.fatherOfficialId` 精准锚定后族并源头过滤兵权禁任；确立武官正途来源与府州武官命名（府钤辖/州都监/军知军），修正廷议裸官名与东宫习政复命口径。 |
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
