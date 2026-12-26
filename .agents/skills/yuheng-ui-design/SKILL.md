---
name: yuheng-ui-design
description: 《御衡》前端视觉基调、宣纸朱批设计令牌、四级按钮层级、全局骨架（TopBar/HallSubNav/BottomDock/StrategicMapOverlay）、语义分区（HallSection）、统一人物卡（PersonCard）与弹窗/卷宗栈规范。修改页面布局、样式、组件或交互时阅读。
---

# 《御衡》界面设计与交互规范

## 1. 视觉基调与技术栈

- **栈**：React + TypeScript + Vite + Tailwind CSS v4（`src/index.css` 使用 `@import "tailwindcss";` 与 `@layer components` 定义全站样式原语），图标统一使用 `lucide-react`。
- **视觉基调**：「宣纸朱批」古风理政手账风格：
  - 主底色 `--color-paper: #F5F1E8`
  - 亮纸 `--color-paper-bright: #FAF7F0`
  - 墨色 `--color-ink: #1F1C18`
  - 朱批 `--color-cinnabar: #9E2A2B`
  - 石绿 `--color-jade: #2B5B4E`
  - 赭石 `--color-ochre: #9A6324`

## 2. 页面修改目录边界（快速跳过）

仅涉及页面布局、UI 样式、文案展示、按钮/页签/弹窗交互时：
- **跳过**：`docs/`、`src/core/engine/`（147 个纯 TS 规则引擎文件）、`src/core/data/`（仅收尾更新版本记录时编辑 `src/core/data/versionHistory.ts`）、`src/core/types/`（确需确认字段仅按名 `grep`）、`src/core/utils/`、`public/`。
- **工作区**：`src/index.css`、`src/App.tsx`、`src/hooks/`、`src/components/`（含目标 `halls/` 殿阁文件）。
- 做页面级 `grep` 时限定为 `src/components src/hooks src/App.tsx src/index.css`。

## 3. 四级按钮层级（`.btn-base` + 尺寸 + 级别）

禁止手写零散 `px-* py-* bg-[var(--color-cinnabar)]` 或竞争性的黑底按钮；统一组合 `src/index.css` 类名：

- **尺寸**：`.btn-sm`（紧凑操作，高 ≥ 30px）、`.btn-md`（常规操作，高 ≥ 36px）、`.btn-lg`（扉页/登基主行动，高 ≥ 42px）。
- **级别**：
  - `.btn-primary`（一级主操作 · 朱批实心）：同一视觉区域仅用于唯一核心提交/推进（如「结束本季」「召见问对」「颁诏登基」「确认」）。
  - `.btn-accent`（二级强调 · 朱边亮纸，悬停转实朱）：御批、敕令、立项、下令等需突出但不抢主按钮的指令。
  - `.btn-secondary`（三级常规 · 墨边亮纸）：查看卷宗、筛选、导入/导出、备忘、设置等常规次操作。
  - `.btn-ghost`（四级轻操作 · 素墨无框）：关闭 `×`、返回、收起、图标按钮。
  - `.btn-danger`（峻法/警示 · 淡朱底朱边）：删除、罢免、圈禁、返回标题页等警示/不可逆操作；不可逆删除必须使用组件内行内二次确认（参考 `MemoNoteEditor.tsx`）。

## 4. 全局骨架、底部 Dock 与殿阁结构

- **顶部状态栏（`TopBar.tsx`）**：最左仅留「御衡」朱印，最右仅留「设置」；双翼以浅底宣纸描金样式等宽分列居中御匾两侧（左翼「待办·年号·季节·季度」，右翼「年龄·现银·仓粮·民情」），支持点击展开朝政实况面板。支持 2D / 3D 界面模式切换（默认 2D）。
- **左侧直角占位二级菜单（`HallSubNav.tsx` + `hallViews.ts`）**：存在二级视图的殿阁（宣政、紫宸、枢密、崇文、宗正）在内容流左侧渲染（`sticky top-[72px]`，`.subnav-shell`/`.subnav-item`/`.subnav-item-active`，零圆角、深红白字选中态）。
- **底部居中一体化直角悬浮 Dock（`BottomDock.tsx` + `HallDock` + `StrategicMapOverlay.tsx`）**：统一高度 `--dock-height: 76px`、零圆角、深红白字选中态；最左独立「舆图」入口唤起 `StrategicMapOverlay`（`z-40`，`useEscapeClose`）；中段 `HallDock` 承载宫城十殿；右段合并国库/仓廪/民情与「结束本季」。自动下沉隐藏，保留底缘触发区与 `.dock-trigger-handle`；巡殿引导期间让位给 `TourGuideBar`。
- **殿阁顶栏（`.hall-header`）**：左示殿名 `h2` + 副标题；右仅放单枚非人物类辅助按钮（如「历代先帝本纪全卷」）。不再在五殿内渲染横排二级页签，**也不再把本殿主官塞入顶栏 `.office-chip`**。

## 5. 语义分区规范（除 `HomeScreen` 与 `StrategicMap` 外全站适用）

统一使用 `src/components/HallSection.tsx` 的 `<HallSection zone="metrics" | "action" | "display" | "alert" ... />` 与 `<MetricCard ... />`（对应 `.zone-section`、`.zone-metrics`、`.zone-action`、`.zone-display`、`.zone-alert`、`.zone-header`、`.zone-body`、`.metric-card`、`.action-card`）。

四类分区仅通过宣纸层次、边框、标题色与 `data-zone` 属性区分，**不在界面显式渲染「指标 / 功能 / 展示 / 急报」类型前缀文字**：
- `alert`（急报区）：需当季裁断的紧要事项（弹劾待定罪、围城、失地收复、急递密报、宫闱待裁事件），有则置顶。
- `metrics`（指标区）：核心量化读数与全局状态概览，内部优先组合 `<MetricCard>` 与 `tabular-nums`。
- `action`（功能区）：政令颁行、调兵赈灾、问对审案、差遣探查、宫廷起居等交互操作工作台。
- `display`（展示区）：台账、卷宗、历代实录、规制说明与态势纵览（通栏表格/列表传 `flush`）。

禁止在卡片左侧使用 `border-l-4` 等粗装饰色条，禁止滥用静态圆角胶囊标签。

## 6. 全站统一人物卡规范（`PersonCard.tsx` + `Portrait.tsx`）

- 凡展示具体人物/官职在任者/候选人的卡片，**一律复用 `PersonCard`**：左侧独立大立绘画龛（`.person-card-portrait-pane`）+ 右侧信息与专属操作带（`.person-card-main`），禁止手写零散人物卡。
- **殿阁主官迁入页内（`PresidingOfficeCard`）**：对应殿阁在任主官统一在页内独立 `<HallSection>` 中以 `PresidingOfficeCard` 展示（立绘、姓名、职衔、派系任期、简述 +「卷宗 / 任免」操作带）。
- `layout="card"`（默认 `md` `88×118`）用于网格展示；`layout="row"`（默认 `sm` `64×86`）用于名录、谱系、廷议、作战问策、奏折候选等密集列表。
- 人物姓名链接统一复用 `PersonNameLink.tsx`；无实任与在任立绘同源调用 `getOfficialDisplayPortrait`（外戚/宗正寺卿按 `getKinDisplayPortrait` 与 `isCurrentZongzhengQingRoyal` 规则）。

## 7. 浮层、弹窗与卷宗栈

- **统一弹窗壳层**：必须复用 `.modal-backdrop` + `.modal-shell` + `.modal-header` 并接入 `useEscapeClose`，禁止手写孤立的 `fixed inset-0` 或自行监听 `keydown`。
- **卷宗弹窗栈（`OfficialDrawer`、`CountyOfficialDrawer`、`PersonageDrawer`、`EmperorDrawer`、`LocalLedgerDrawer`）**：统一居中 `.modal-backdrop` + `.modal-shell`，共享 `App.tsx` 的 `dossierTrail` 单一栈；新建/打开/关闭一律走 `pushDossier` / `popDossier`，禁止直接 `set inspecting*`。含立绘卷宗采用 `.dossier-split`（左定宽大立绘固定不随右栏滚动，右栏承载页签与全部详情/操作）。
- **提醒队列**：`FeedbackOverlay.tsx` 的 `ToastStack` 固定于左下角且高于底栏（`fixed bottom-[calc(var(--dock-height)+2rem)] left-5`），以 `AnimatePresence` + `motion.div` 进退场。
- **禁止原生弹窗**：严禁使用 `window.alert` / `window.confirm` / `window.open`。
