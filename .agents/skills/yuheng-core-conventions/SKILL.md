---
name: yuheng-core-conventions
description: 《御衡》核心 Hooks、公共模块复用速查表及核心规则引擎的单一真相源约定（考课择阙、地方官轮转、皇帝直授职、大朝会、岗位系数、派系越线、锁派职位、武官入枢链）。修改核心逻辑、复用工具或新增领域模块时阅读。
---

# 《御衡》核心模块与领域约定

## 1. 既有 Hooks 复用清单（`src/hooks/`）

| Hook | 文件 | 职责与使用约束 |
| :--- | :--- | :--- |
| `useEscapeClose(onClose, enabled?)` | `src/hooks/useEscapeClose.ts` | 模块级 LIFO 栈管理 `Escape` 键关闭；**所有可关闭弹窗/抽屉必须使用此 Hook**，严禁自行注册 `window.addEventListener('keydown', ...)`。 |
| `useAutoSave` | `src/hooks/useAutoSave.ts` | 管理自动存档节流写入与立即写档；勿在其他组件另写 `localStorage` 自动保存。 |
| `useFeedbackQueue` | `src/hooks/useFeedbackQueue.ts` | 统一管理顶部提示消息、事件结果弹窗队列与切档清空；勿在子殿另建 Toast 系统。 |
| `useScenarioDirector` | `src/hooks/useScenarioDirector.ts` | 驱动「东宫习政」新手演练剧本步骤与跳过逻辑。 |

## 2. 公共工具与组件复用速查

| 业务域 | 模块 | 说明（勿重写） |
| :--- | :--- | :--- |
| 底部 Dock / 舆图浮层 / 二级菜单 | `src/components/{HallSidebar,HallSubNav,BottomDock,StrategicMapOverlay}.tsx` + `hallViews.ts` | `HallDock`、`HALL_ICONS`、`HallSubNav`、`HALL_VIEWS`、`BottomDock`、`StrategicMapOverlay` |
| 语义分区与指标卡 | `src/components/HallSection.tsx` | `HallSection`、`MetricCard` |
| 奏折分流与排序 | `src/core/data/memorialRouting.ts` | `isXuanzhengMemorial`、`compareMemorialPriority`、`getMemorialKindLabel` |
| 奏折批阅台 | `src/components/halls/MemorialDesk.tsx` | 宣政殿与紫宸殿共用（含 `FoldableBody`、`SignatureNote`、`NomineeCard`） |
| 银两/粮食/赤字口径 | `src/core/engine/economyScale.ts` | `formatSilver`、`formatGrain`、`isTreasuryDeficit`、`treasuryDeficitAmount`、`financeCost` |
| 纪年与日期展示 | `src/core/utils/chrono.ts` | `formatYear`、`formatEraYear` |
| 古风拟声音效 | `src/core/utils/sound.ts` | `playSound(kind, muted?)`、`setSoundMuted`/`getSoundVolume`/`setSoundVolume`（内置防叠音冷却） |
| 多场景背景音乐 | `src/core/utils/bgm.ts` | `setBgmScene(scene)`、`setBgmPreview`、`setBgmEnabled`/`setBgmVolume`/`subscribeBgmState`（双通道无缝循环与淡入淡出） |
| 存档读写与校验 | `src/core/engine/saveSystem.ts` + `src/components/SaveModal.tsx` | 本地多槽、自动档、JSON 导入导出、存档码互导；严格校验 `CURRENT_SCHEMA_VERSION` |
| 人物/官职译名与跳转 | `src/core/engine/personArchiveRef.ts` + `src/core/engine/officeLabel.ts` + `src/components/PersonNameLink.tsx` | 统一解析中文全称与点击跳转对应卷宗；严禁展示裸内部 ID |
| 全站统一人物卡 | `src/components/PersonCard.tsx` + `src/components/Portrait.tsx` | `PersonCard`、`PresidingOfficeCard`、`getOfficialDisplayPortrait`、`getKinDisplayPortrait` |
| 殿阁视图树与卷宗栈 | `src/components/hallViews.ts` + `src/App.tsx` | 新增导航登记 `HALL_VIEWS`，卷宗打开/关闭一律走 `pushDossier` / `popDossier` |
| 回合内限次校验 | `src/core/engine/turnScope.ts` | `turnActionUsed(state, key, targetId?)` |
| 待办聚合 | `src/core/engine/pendingTodos.ts` | 聚合全殿待处理事项，供 `TopBar` 角标与 `TodoPanel` 使用 |
| 卷宗与疑点状态 | `src/core/engine/dossierView.ts` + `src/core/engine/evidenceIntegrity.ts` | 密档状态、疑点读取、情报互证口径 |
| 主循环与初始化 | `src/core/engine/simulation.ts` + `src/core/engine/initGame.ts` | 换季结算、政务/财政/宗室/文教/军务核心状态迁移 |

## 3. 核心规则引擎单一真相源约定

| 领域 | 核心模块 | 关键不变量 |
| :--- | :--- | :--- |
| 五等考课与优等腾阙 | `governanceAppraisal.ts` + `appraisalConsequence.ts` + `appraisalDisplacement.ts` + `demotionPlacement.ts` + `vacancyEligibility.ts` | 考等写回与待擢刷新在 `runAnnualAppraisal`；中下降等/下下黜陟统一走 `applyAppraisalConsequence` / `applySilentAppraisalConsequence`；贬官降 1~2 级择阙统一走 `demotionPlacement.findDemotionVacancy`（唯削职为民写 `wasCommoner`）；`Official.appraisalSettledTurn` 防重复处置；优叙与调补择阙统一复用 `vacancyEligibility`。 |
| 全员逐级升迁总闸门 | `promotionRules.ts` + `vacancyEligibility.ts` + `nominationSystem.ts` + `courtNominationSystem.ts` | `isNextCareerStepOffice` 窗口严格 `<= toGrade + 1`；`progressivePromotionCheck` 统一覆盖在任、待调、待制、贬后降品待制、无现职候补/致仕及武官入枢阶梯，豁免 `DIRECT_APPOINT_OFFICE_IDS`；除授、荐举、廷推与荣养起复均同源接入，禁止另写跨级门槛。 |
| 地方官全员轮转 | `rotationSystem.ts` + `simulation.ts` | `buildRotationPlans` 由 simulation 注入 `RotationAppointProbe` 做祖制预检；`resolveRotation` 按整组准驳并透传 `prepareRotationGroup` 先整组腾空，县级席位走 `appointRotationOffice`；`targetBlocked` 对组内互易目标放行；规划阶段用 `committedTargets` 去重；京畿席位与顶替准入走 `isJingjiResidentSeat` / `canDisplaceJingji`。展示只读 `rotationOfficeLabel`，不得暴露内部回退明细。 |
| 皇帝直授职 | `directAppointmentOffices.ts` + `staticData.ts` | `COURTIER_OFFICE_IDS` 与 `GUANFENG_OFFICE_IDS` 合并为 `DIRECT_APPOINT_OFFICE_IDS` 单一真相源，均设 `nominationRoute: 'none'`；考课择阙一律排除。殿前司补人走 `guardCommanderRules`，宗正寺卿/四宦官走卷宗钦点，勿生成荐举折。 |
| 大朝会年度议题与殿最 | `courtCeremony.ts` + `governanceAppraisal.ts` + `GrandCourtAssembly.tsx` | `EXTERNAL_COURT_EXCLUDED_EUNUCH_IDS` 是四宦官不上外朝的单一真相源；殿最年判定 `state.turn - state.lastAppraisalTurn === 1`；政策窗口由 `effectiveAppraisalStrictness` 收口；直接圣断与「发起廷议」共用 `applyGrandCourtDirectChoice` 与 `decision.directChoices`。 |
| 中枢/机要在岗系数 | `officeDutySystem.ts` | 集中承载尚书令章奏流转、监察线查实准确度、内地观察使民情预警、侍中制敕认可度、内侍都知中旨失真、枢密使军议方略（佥书优先）、佥书兵籍/军械稽核；新增岗位系数一律在此扩展。 |
| 派系越线坐大硬后果 | `factionEntrenchment.ts` + `p2Modifiers.ts` | 五派连续越线第 3 季起实祸、第 5 季质变折、第 3 季起「断然削夺」；连续计数 `factionEntrenchedSeasons` 与终局统计 `overLineSeasons` 分离；修正源经 `clampP2Modifier` 写入 P2 通道，不得消费主 RNG；`P2_FLAGS.factionEntrenchment` 为总开关。 |
| 锁派职位不计势力 | `factionOfficeLock.ts` + `initGame.ts` | 凡 `lockedFaction` 职位无论谁任都不计入可竞争势力；基础盘统一由 `initGame.BASE_POWER` 承载（含 `sanlaoPowerContribution` 动态豪强三老底盘）。 |
| 武官入枢链与佥书台阶 | `promotionRules.ts` + `staticData.ts` + `portraits.ts` | 武官链：`边境经略使/京畿防御使(4) → 佥书枢密院事(3) → 枢密使(2)`；枢密使唯一来源为佥书；同知禁升枢密使/禁转武职（`isDeputyShumishiTransferForbidden`）。新增中央职须同步 `CentralOfficeId`、`CENTRAL_OFFICES`、`centralInitialFaction`、`OFFICE_PORTRAITS` 与 `OFFICE_DUTY_NOTE`。 |
| 皇帝心腹近臣 | `confidantSystem.ts` + `debateStanceResolver.ts` + `courtCeremony.ts` + `powerSystem.ts` + `personalitySystem.ts` + `courtEvents.ts` | 心腹与宗室血亲/远支/外戚分列、不带宗室身份；朝议表态恒拱卫圣意，枢密使/侍中为心腹时不触发封驳；展示层只给史笔定性、不露忠诚数值/门槛/名额。 |

## 4. 目录速览

```text
/
├── AGENTS.md                       # 精简铁律与技能索引（保持 < 24KB）
├── .agents/skills/                 # 项目私有技能（按任务按需读取）
├── docs/
│   ├── architecture-changelog.md   # AI 面向的完整架构与代码变更历史日志
│   └── 新手剧本-东宫习政-剧本文案草稿.md
├── build-standalone.cjs            # 单文件 HTML 离线打包脚本
├── public/                         # 静态立绘与图标
└── src/
    ├── main.tsx / App.tsx / index.css
    ├── hooks/                      # 4 个页面交互 Hooks
    ├── components/                 # 全局外壳、弹窗、卷宗、halls/ 宫城十殿
    └── core/
        ├── engine/                 # 147 个纯 TypeScript 规则引擎模块
        ├── data/                   # 14 个静态配置、几何、文案、版本历史（versionHistory.ts）
        ├── types/game.ts           # 全量 GameState 与领域类型
        └── utils/                  # chrono.ts / sound.ts / bgm.ts
```
