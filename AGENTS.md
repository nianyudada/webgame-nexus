# 《御衡》AI 协作指南（AGENTS.md）

> **所有 AI 编码助手动手前必读**。本文件仅保留**每次会话必须遵守的铁律**与**项目私有技能索引**（保持精简 `< 24KB`，禁止追加长篇变更日志）。详细规范已拆分至 `.agents/skills/`，历史变更已迁至 `docs/architecture-changelog.md`。

---

## 1. 协作铁律（不可违背）

1. **发现冲突不许直接干，必须先问用户（最高优先级）**
   - 当新需求与既有设定、现行代码、接口契约、存档结构、文档说明存在**任何冲突或歧义**，或发现新旧两套设定/代码并存且无法唯一确认口径时，**严禁自行拍板、臆断取舍或直接修改代码**。
   - 必须**先暂停动手**，向用户清晰说明：冲突点在哪里、各自影响什么范围、有哪些可选处理方案，等用户明确确认后再执行改动。

2. **严禁只改注释保留旧代码**
   - 变更设定、停用功能或统一规则口径时，**严禁只修改/删除注释而保留旧实现、失效分支、废止占位代码、兼容性空转抽骰或死字段**。
   - 必须同步清理并统一真实代码逻辑，确保注释与实际执行行为严格一致；除非用户明确指示保留旧逻辑，否则不得留存“挂名新设定、实跑旧代码”的半成品。

3. **禁止重复造轮子，按目录边界精准检索**
   - 写新逻辑或新 UI 前，先查阅下方私有技能（`.agents/skills/`）确认是否已有可复用的 Hook、公共组件、样式原语或领域函数。
   - 仅改页面/样式/交互时，跳过 `docs/`、`src/core/engine/`、`src/core/data/`（收尾改 `versionHistory.ts` 除外）、`src/core/types/`（仅按字段名 `grep`）、`src/core/utils/`、`public/`；`grep` 限定于 `src/components src/hooks src/App.tsx src/index.css`。

4. **信息展示与交互红线**
   - **隐田与隐丁永不对玩家展示**：`County.hiddenLandRate`、`County.hiddenPopRate` 及其派生数量、比例、百分比或预警阈值，严禁出现在任何面向玩家的界面、舆图、图例、弹窗、悬浮提示或奏报数值中。
   - **内部 ID 永不外泄**：官职、州县、道名等面向玩家展示一律走中文全称（`officeLabel.ts`），严禁裸显内部标识。
   - **禁止原生弹窗**：严禁使用 `window.alert` / `window.confirm` / `window.open`；可关闭浮层一律复用 `useEscapeClose`。

5. **每次改动必须双轨留痕并保持存档口径一致**
   - 涉及功能、玩法、平衡、UI、交互或规范的改动，收尾前须同步更新 `src/core/data/versionHistory.ts`（玩家口径）与 `docs/architecture-changelog.md`（技术口径），同一自然日合并至同一 `v0.XX` 版本条目；两处均须严格按版本与日期倒序（最新置顶），玩家日志每条须以「新增了 / 修改了 / 删除了 / 修复了 / 优化了 / 调整了」开头。
   - 本项目**不保留旧版存档迁移兼容层**，存档以 `saveSystem.ts` 的 `CURRENT_SCHEMA_VERSION` 为准；若确需变更存档结构，按铁律 1 先与用户确认。

---

## 2. 项目私有技能索引（按需阅读）

执行对应任务前，必须先读取相关私有技能的 `SKILL.md`：

| 私有技能 | 路径 | 何时必读 |
| :--- | :--- | :--- |
| **界面设计与交互规范** | `.agents/skills/yuheng-ui-design/SKILL.md` | 修改页面布局、CSS 原语、按钮层级、顶栏/底栏/二级菜单、语义分区、`PersonCard` 人物卡、弹窗或卷宗栈 |
| **核心模块与领域约定** | `.agents/skills/yuheng-core-conventions/SKILL.md` | 复用 Hooks 与公共工具、修改规则引擎、处理考课/轮转/直授/大朝会/岗位系数/派系越线/锁派/升迁链/心腹近臣 |
| **留痕、版本与验证规范** | `.agents/skills/yuheng-release-log/SKILL.md` | 更新 `versionHistory.ts`、维护 `docs/architecture-changelog.md`、执行改动完成后的核验清单 |

> **历史架构日志**：完整历史变更表格已迁至 `docs/architecture-changelog.md`（仅在需要追溯历史演进时按需检索，日常改代码勿全文通读）。

---

## 3. 快速验证清单

改动收尾前确认：
1. `npm run lint`（`tsc --noEmit`）与 `npm run build` 均通过。
2. 未出现“只改注释保留旧代码”，遇到冲突已向用户确认。
3. 未泄露隐田/隐丁数值或内部 ID。
4. 已同步 `src/core/data/versionHistory.ts` 与 `docs/architecture-changelog.md`（遵循 `.agents/skills/yuheng-release-log/SKILL.md`）。
