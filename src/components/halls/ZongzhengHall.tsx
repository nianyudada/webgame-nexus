import React, { useState } from 'react';
import { Crown, Users, ScrollText, ChevronDown, ChevronRight, GitBranch } from 'lucide-react';
import { FACTION_META, getAgeStage, getQualitativeRoyalPower } from '../../data/staticData';
import { resolvePersonagePortrait, ROYAL_PORTRAITS } from '../../data/portraits';
import { Portrait } from '../Portrait';
import { RoyalActionType } from '../../engine/simulation';
import { turnActionUsed } from '../../engine/turnScope';
import { royalPowerScore, royalStipendUnits } from '../../engine/royalPeerageSystem';
import { royalStipendEffect } from '../../engine/officeDutySystem';
import { getPredecessorRootLabel } from '../../engine/lineage';
import { princelyHouseDisplay } from '../../engine/princelyHouse';
import { residenceDisplay } from '../../engine/royalResidence';
import { FactionId, GameState, PERSONALITY_META, RoyalMember } from '../../types/game';
import { ECONOMY_SCALE, formatSilver, isTreasuryDeficit } from '../../engine/economyScale';
import { formatEraYear } from '../../utils/chrono';
import { PersonNameLink } from '../PersonNameLink';

interface ZongzhengHallProps {
  state: GameState;
  onRoyalAction: (action: RoyalActionType, targetId?: string, extraFaction?: FactionId) => void;
  onInspectOffice: (officeId: string) => void;
  onInspectPersonage?: (personId: string) => void;
  onInspectEmperor?: () => void;
}

export const ZongzhengHall: React.FC<ZongzhengHallProps> = ({
  state,
  onRoyalAction,
  onInspectOffice,
  onInspectPersonage,
  onInspectEmperor,
}) => {
  const inspectors = { onInspectPersonage, onInspectEmperor };
  const qingHolder = state.centralOffices.zongzheng_qing.holderId
    ? state.officials[state.centralOffices.zongzheng_qing.holderId]
    : null;
  const livingRoyals = state.royals.filter((r) => r.alive);
  const crownPrince = livingRoyals.find((r) => r.isCrownPrince);
  const childrenCount = state.royals.filter((r) => r.relation === '皇子' || r.relation === '皇女').length;
  // 2026-12-03：与 simulation 季末俸禄结算同式（原 650×20 为错误展示值）
  const stipendUnits = royalStipendUnits(state);
  const stipendFactor = royalStipendEffect(state).factor;
  const fiefOffset = Object.values(state.royalFiefIncome ?? {}).reduce((a, b) => a + b, 0);
  const stipendCost = Math.max(0, Math.round(stipendUnits * 500 * ECONOMY_SCALE * stipendFactor) - fiefOffset);
  const branchCount = state.royals.filter((r) => r.relation === '远支宗室' && r.alive).length;
  const externalCount = (state.externalRelatives ?? []).filter((r) => r.alive).length;
  const [registryTab, setRegistryTab] = useState<'tree' | 'deceased' | 'external'>('tree');
  const [deceasedGroupBy, setDeceasedGroupBy] = useState<'cause' | 'year'>('cause');
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [tutorTargetId, setTutorTargetId] = useState<string | null>(null);
  const royalPower = royalPowerScore(state);
  const toggleNode = (id: string) => setCollapsed((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);

  /** 取某人子女：谱牒树按 parentId 归集；老存档无 parentId 时按已知身份兜底 */
  const childrenOf = (parentKey: string): RoyalMember[] => {
    if (parentKey === 'predecessor') {
      return state.royals.filter((r) => r.relation === '皇弟' || r.relation === '皇妹');
    }
    if (parentKey === 'emperor') {
      // 2026-12-03：嫡子在前、同嫡出按年齿排序，呼应"立嫡以长"
      return state.royals
        .filter((r) => (r.relation === '皇子' || r.relation === '皇女') && (r.parentId === 'emperor' || !r.parentId))
        .sort((a, b) => Number(b.isLegitimate === true) - Number(a.isLegitimate === true) || b.age - a.age);
    }
    return state.royals.filter((r) => r.parentId === parentKey && r.relation === '远支宗室');
  };

  /** 2026-12-03：已故皇嗣一览——按死因/薨逝年份归集，独立于在世谱牒树 */
  const deceasedChildren = (() => {
    const list = state.royals
      .filter((r) => !r.alive && (r.relation === '皇子' || r.relation === '皇女'))
      .map((r) => {
        const deathEntry = (state.personageArchives?.[r.id] ?? []).find((e) => e.kind === '薨逝');
        const mother = state.consorts.find((c) => c.id === r.motherId);
        return {
          royal: r,
          cause: r.deathCause ?? '病逝',
          deathYear: deathEntry?.year,
          deathSeason: deathEntry?.seasonName,
          deathTurn: deathEntry?.season ?? 0,
          motherName: mother?.name,
        };
      })
      .sort((a, b) => b.deathTurn - a.deathTurn);
    const groupKey = (item: typeof list[number]): string =>
      deceasedGroupBy === 'cause' ? item.cause : item.deathYear ? `${item.deathYear}年` : '年份未详';
    const groups = new Map<string, typeof list>();
    list.forEach((item) => {
      const key = groupKey(item);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(item);
    });
    return { list, groups };
  })();

  /** 递归渲染一个谱牒节点及其子树 */
  const renderNode = (r: RoyalMember, depth: number): React.ReactNode => {
    const kids = childrenOf(r.id);
    const isCollapsed = collapsed.includes(r.id);
    const groupKey = r.isCrownPrince ? '太子' : r.relation;
    const usedPortraits = state.royals
      .filter((o) => o.id !== r.id && (o.isCrownPrince ? '太子' : o.relation) === groupKey && o.portrait)
      .map((o) => o.portrait as string);
    const portraitSrc = resolvePersonagePortrait(
      r.gender, r.age, r.portrait,
      ROYAL_PORTRAITS[groupKey] ?? ROYAL_PORTRAITS['皇子'],
      r.id, usedPortraits,
    );
    return (
      <div key={r.id}>
        <div
          className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[rgba(31,28,24,0.08)]"
          style={{ paddingLeft: `${12 + depth * 22}px` }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => toggleNode(r.id)}
              className={`w-5 h-5 shrink-0 flex items-center justify-center text-[var(--color-ink-muted)] hover:text-[var(--color-cinnabar)] ${kids.length === 0 ? 'invisible' : ''}`}
              title={isCollapsed ? '展开子嗣' : '收起子嗣'}
            >
              {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {portraitSrc && (
              <Portrait src={portraitSrc} alt={`${r.name}画像`} size="sm" grayscale={!r.alive} />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-serif text-sm font-bold text-[var(--color-ink)]"><PersonNameLink state={state} name={r.name} preferredId={r.id} kind="personage" inspectors={inspectors} /></span>
                <span className="text-xs text-[var(--color-ink-muted)]">
                  {r.relation} · {r.title} · {r.alive ? `${r.age}岁` : '已故'}
                  {r.peerage?.fiefCountyId && ` · 食邑${state.counties[r.peerage.fiefCountyId]?.name ?? ''}`}
                </span>
                {r.isLegitimate === true && <span className="text-xs font-semibold text-[var(--color-cinnabar)]">· 嫡出</span>}
                {r.isLegitimate === true && r.relation === '皇子' && !r.isCrownPrince && <span className="text-xs font-semibold text-[var(--color-ochre)]">· 嫡长</span>}
                {r.isCrownPrince && <span className="text-xs font-semibold text-[var(--color-cinnabar)]">· 储君</span>}
                {r.commandsGuards && <span className="text-xs font-semibold text-[var(--color-ochre)]">· 掌禁军</span>}
                {r.confined && <span className="text-xs font-semibold text-[var(--color-ink-muted)]">· 圈禁中</span>}
                {(r.resentment ?? 0) >= 40 && <span className="text-xs font-semibold text-[var(--color-cinnabar)]">· 怨望{(r.resentment ?? 0) >= 70 ? '深' : '渐生'}</span>}
                {r.tutorFaction && <span className="text-xs text-[var(--color-ink-soft)]">· 师出{FACTION_META[r.tutorFaction].name}</span>}
                {(() => {
                  const houseText = princelyHouseDisplay(state, r);
                  return houseText ? <span className="text-xs text-[var(--color-ink-soft)]">· 潜邸{houseText}</span> : null;
                })()}
                {(() => {
                  const residenceText = residenceDisplay(r, state);
                  return residenceText ? <span className="text-xs text-[var(--color-ink-soft)]">· {residenceText}</span> : null;
                })()}
                {r.spouseName && <span className="text-xs text-[var(--color-ink-soft)]">· 妃 <PersonNameLink state={state} name={r.spouseName} kind="personage" inspectors={inspectors} /></span>}
              </div>
              <div className="text-[11px] text-[var(--color-ink-muted)] mt-0.5">
                {r.alive ? `资质：${r.talent >= 75 ? '聪慧' : r.talent >= 55 ? '中正' : '平庸'}` : `薨逝：${r.deathCause ?? '病逝'}`}
                {kids.length > 0 && ` · 子嗣 ${kids.length} 人`}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {r.alive && r.relation === '皇子' && r.age >= 16 && !r.isCrownPrince && (
              <button type="button" disabled={turnActionUsed(state, 'designate_heir')}
                onClick={() => onRoyalAction('designate_heir', r.id)}
                className="btn-base btn-primary btn-sm">
                {turnActionUsed(state, 'designate_heir') ? '册立皇太子（本季已立）' : '册立皇太子'}
              </button>
            )}
            {r.alive && r.relation === '皇子' && r.age >= 16 && !r.peerage && (
              <button type="button" onClick={() => onRoyalAction('request_peerage', r.id)}
                className="btn-base btn-secondary btn-sm border-[var(--color-ochre)] text-[var(--color-ochre)]">
                请封王
              </button>
            )}
            {r.alive && r.relation === '皇子' && !r.isCrownPrince && r.peerage
              && !r.peerage.residenceCountyId && !r.peerage.residencePrefectureId && (
              <button type="button" onClick={() => onRoyalAction('arrange_residence', r.id)}
                title={r.peerage.residencePlan === 'stay' ? '此前留京，仍可随时安排就藩' : undefined}
                className="btn-base btn-secondary btn-sm border-[var(--color-ochre)] text-[var(--color-ochre)]">
                安排就藩
              </button>
            )}
            {r.alive && r.isCrownPrince && (
              <button type="button" onClick={() => onRoyalAction('regency', r.id)}
                disabled={r.lastRegencyTurn === state.turn}
                title={r.lastRegencyTurn === state.turn ? '本季已监国' : undefined}
                className="btn-base btn-accent btn-sm">
                敕令监国
              </button>
            )}
            {r.alive && !r.tutorFaction && (r.relation === '皇子' || r.relation === '皇弟') && r.age >= 7 && (
              <button type="button" onClick={() => setTutorTargetId(tutorTargetId === r.id ? null : r.id)}
                className="btn-base btn-secondary btn-sm">
                择师
              </button>
            )}
            {r.alive && !r.isCrownPrince && (r.relation === '皇弟' || r.relation === '皇子' || r.relation === '远支宗室') && (
              <button type="button"
                onClick={() => onRoyalAction(r.confined ? 'release_royal' : 'confine_royal', r.id)}
                className={`btn-base btn-sm ${r.confined
                  ? 'btn-secondary border-[var(--color-jade)] text-[var(--color-jade)]'
                  : 'btn-danger'}`}>
                {r.confined ? '解除圈禁' : '圈禁'}
              </button>
            )}
            {r.alive && (r.relation === '皇弟' || r.relation === '皇子') && r.age >= 16 && !r.spouseName && !r.spouseId && (
              <button type="button" onClick={() => onRoyalAction('request_marriage', r.id)}
                className="btn-base btn-accent btn-sm">
                下诏选妃
              </button>
            )}
            {r.alive && (r.relation === '皇女' || r.relation === '皇妹') && r.age >= 14 && !r.marriedFaction && !r.marriedOfficialId && (
              <button type="button" onClick={() => onRoyalAction('request_marriage', r.id)}
                className="btn-base btn-accent btn-sm">
                下诏赐婚
              </button>
            )}
            <button type="button" onClick={() => onInspectPersonage?.(r.id)}
              className="btn-base btn-secondary btn-sm">
              <ScrollText className="w-3.5 h-3.5" /> 卷宗
            </button>
          </div>
        </div>
        {tutorTargetId === r.id && (
          <div className="px-3 py-2 bg-[var(--color-paper-muted)] flex flex-wrap items-center gap-2 text-xs" style={{ paddingLeft: `${24 + depth * 22}px` }}>
            <span className="text-[var(--color-ink-muted)]">延请名师：</span>
            {(['qingliu', 'shijia', 'imperial'] as FactionId[]).map((f) => (
              <button key={f} type="button" disabled={turnActionUsed(state, 'educate_child', r.id)}
                onClick={() => { onRoyalAction('educate_child', r.id, f); setTutorTargetId(null); }}
                className="btn-base btn-secondary btn-sm">
                {turnActionUsed(state, 'educate_child', r.id) ? `${FACTION_META[f].name}名宿（本季已议）` : `${FACTION_META[f].name}名宿`}
              </button>
            ))}
            <button type="button" onClick={() => setTutorTargetId(null)} className="btn-base btn-ghost btn-sm">收起</button>
          </div>
        )}
        {!isCollapsed && kids.map((kid) => renderNode(kid, depth + 1))}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="hall-header">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[var(--color-ink)]">宗正寺</h2>
          <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
            皇家玉牒谱系 · 皇子十六成年立储封王 · 皇女十四及笄赐婚联姻 · 宗室俸禄核定
          </p>
        </div>
        <button
          type="button"
          onClick={() => onInspectOffice('zongzheng_qing')}
          className="office-chip"
        >
          宗正寺卿：<strong>{qingHolder ? `${qingHolder.name}·${FACTION_META[qingHolder.faction].name}` : '空缺'}</strong>
        </button>
      </div>

      {/* Royal Overview Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)]">
          <div className="text-xs text-[var(--color-ink-muted)] flex items-center gap-1">
            <Crown className="w-3.5 h-3.5" />
            东宫储君状态
          </div>
          <div className="font-serif text-lg font-bold text-[var(--color-ink)] mt-1">
            {crownPrince ? <>皇太子 · <PersonNameLink state={state} name={crownPrince.name} preferredId={crownPrince.id} kind="personage" inspectors={inspectors} />（{crownPrince.age}岁）</> : '储位尚虚'}
          </div>
          <div className="text-xs text-[var(--color-ink-muted)] mt-1">
            皇子年满十六岁成年方可立储，早定储君可固宗室稳定与庙号资格。
          </div>
        </div>

        <div className="p-4 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)]">
          <div className="text-xs text-[var(--color-ink-muted)] flex items-center gap-1">
            <Users className="w-3.5 h-3.5" />
            皇嗣子嗣规模
          </div>
          <div className="font-mono tabular-nums text-lg font-bold text-[var(--color-ink)] mt-1">
            已诞育 {childrenCount} 人
          </div>
          <div className="text-xs text-[var(--color-ink-muted)] mt-1">
            子嗣稀少则国本不固，过多增宗俸负担。
          </div>
        </div>

        <div className="p-4 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)]">
          <div className="text-xs text-[var(--color-ink-muted)]">每季宗室俸禄支出</div>
          <div className="font-mono tabular-nums text-lg font-bold text-[var(--color-ink)] mt-1">
            {formatSilver(stipendCost)} / 季
          </div>
          <div className="text-xs text-[var(--color-ink-muted)] mt-1">
            在册健在宗室 {livingRoyals.length} 位；远支宗室 {branchCount} 位（宗室力量）。
            {isTreasuryDeficit(state) && ' 国库亏空中，本季暂缓四成禄米、记为欠禄。'}
          </div>
        </div>

        <div className="p-4 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)]">
          <div className="text-xs text-[var(--color-ink-muted)]">宗室势力 · 王府岁入</div>
          <div className="font-serif text-lg font-bold text-[var(--color-ink)] mt-1">
            {getQualitativeRoyalPower(royalPower.total)} · 食邑若干
          </div>
          <div className="text-xs text-[var(--color-ink-muted)] mt-1">
            亲王 {royalPower.princes} · 掌禁军 {royalPower.guards} · 圈禁 {royalPower.confined}；本季王府得 {formatSilver(royalPower.fiefIncome)}。
          </div>
        </div>
      </div>

      {/* 宗室谱牒：折叠树 + 外戚另册 */}
      <div className="bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.14)]">
        <div className="px-5 py-3.5 bg-[var(--color-paper-muted)] flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-serif font-semibold text-[var(--color-ink)]">
            {state.emperor.dynastyName}皇家玉牒（国姓：{state.emperor.surname}氏）
          </div>
          <div className="tab-bar bg-[var(--color-paper)]">
            <button
              type="button"
              onClick={() => setRegistryTab('tree')}
              className={`tab-item ${registryTab === 'tree' ? 'tab-item-active' : ''}`}
            >
              <GitBranch className="w-3.5 h-3.5" /> 宗室谱牒
            </button>
            <button
              type="button"
              onClick={() => setRegistryTab('deceased')}
              className={`tab-item ${registryTab === 'deceased' ? 'tab-item-active' : ''}`}
            >
              <ScrollText className="w-3.5 h-3.5" /> 已故皇嗣（{deceasedChildren.list.length}）
            </button>
            <button
              type="button"
              onClick={() => setRegistryTab('external')}
              className={`tab-item ${registryTab === 'external' ? 'tab-item-active' : ''}`}
            >
              外戚另册（{externalCount}）
            </button>
          </div>
        </div>

        {registryTab === 'tree' ? (
          <div className="divide-y divide-[rgba(31,28,24,0.08)]">
            {/* 先帝虚拟根：用议谥结果命名 */}
            <div className="p-3 border-b border-[rgba(31,28,24,0.12)] bg-[var(--color-paper)]">
              <button type="button" onClick={() => toggleNode('predecessor')}
                className="flex items-center gap-2 text-xs font-serif font-semibold text-[var(--color-ink)] hover:text-[var(--color-cinnabar)]">
                {collapsed.includes('predecessor') ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                {getPredecessorRootLabel(state)}
                <span className="text-[var(--color-ink-muted)] font-normal">· 本支所自出</span>
              </button>
            </div>
            {!collapsed.includes('predecessor') && (
              <>
                {/* 今上：皇帝本人作为谱系节点 */}
                <div className="p-3 border-b border-[rgba(31,28,24,0.08)]" style={{ paddingLeft: '34px' }}>
                  <div className="flex items-center gap-2">
                    <Crown className="w-4 h-4 text-[var(--color-cinnabar)]" />
                    <span className="font-serif text-sm font-bold text-[var(--color-ink)]">
                      今上 · <PersonNameLink state={state} name={`${state.emperor.surname}${state.emperor.emperorName}`} kind="emperor" inspectors={inspectors} />
                    </span>
                    <span className="text-xs text-[var(--color-ink-muted)]">{state.emperor.age}岁 · 在位第{state.year}年</span>
                  </div>
                  <div className="text-[11px] text-[var(--color-ink-muted)] mt-0.5" style={{ paddingLeft: '24px' }}>御极天下，皇嗣见下</div>
                </div>
                {childrenOf('emperor').map((r) => renderNode(r, 2))}
                {childrenOf('predecessor').map((r) => renderNode(r, 1))}
                {childrenOf('emperor').length === 0 && childrenOf('predecessor').length === 0 && (
                  <div className="p-6 text-center text-xs text-[var(--color-ink-muted)]">谱牒尚无在册宗室。</div>
                )}
              </>
            )}
          </div>
        ) : registryTab === 'deceased' ? (
          <div className="divide-y divide-[rgba(31,28,24,0.08)]">
            <div className="px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--color-ink-soft)] bg-[var(--color-paper)]">
              <span>已故皇嗣共 {deceasedChildren.list.length} 人，附薨逝缘由与生母，供玉牒存照。</span>
              <div className="tab-bar">
                <button type="button" onClick={() => setDeceasedGroupBy('cause')}
                  className={`tab-item ${deceasedGroupBy === 'cause' ? 'tab-item-active' : ''}`}>按死因</button>
                <button type="button" onClick={() => setDeceasedGroupBy('year')}
                  className={`tab-item ${deceasedGroupBy === 'year' ? 'tab-item-active' : ''}`}>按年份</button>
              </div>
            </div>
            {deceasedChildren.list.length === 0 ? (
              <div className="p-8 text-center text-xs text-[var(--color-ink-muted)]">
                玉牒暂无已故皇嗣。皇子皇女薨逝后将在此存照。
              </div>
            ) : (
              [...deceasedChildren.groups.entries()].map(([group, items]) => (
                <div key={group}>
                  <div className="px-5 py-2 bg-[var(--color-paper-muted)] text-xs font-serif font-semibold text-[var(--color-ink)]">
                    {group} · {items.length} 人
                  </div>
                  {items.map((item) => {
                    const r = item.royal;
                    return (
                      <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-serif text-sm font-bold text-[var(--color-ink-muted)] line-through decoration-[var(--color-ink-muted)]/50"><PersonNameLink state={state} name={r.name} preferredId={r.id} kind="personage" inspectors={inspectors} /></span>
                            <span className="text-xs text-[var(--color-ink-muted)]">
                              {r.relation} · {r.gender === '男' ? '皇子' : '皇女'} · 享年 {r.age} 岁
                            </span>
                            {r.isLegitimate === true && <span className="text-xs font-semibold text-[var(--color-cinnabar)]">· 嫡出</span>}
                          </div>
                          <div className="text-[11px] text-[var(--color-ink-soft)] mt-0.5">
                            生母：{item.motherName ? <PersonNameLink state={state} name={item.motherName} kind="personage" inspectors={inspectors} /> : '未载'} · 薨逝：{item.cause}
                            {item.deathYear ? ` · ${formatEraYear(state.emperor.eraName, item.deathYear)}${item.deathSeason ?? ''}` : ''}
                            {item.deathTurn ? `（第${item.deathTurn}季）` : ''}
                          </div>
                        </div>
                        <button type="button" onClick={() => onInspectPersonage?.(r.id)}
                          className="btn-base btn-secondary btn-sm shrink-0">
                          <ScrollText className="w-3.5 h-3.5" /> 卷宗
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="divide-y divide-[rgba(31,28,24,0.08)]">
            <div className="px-5 py-2.5 text-[11px] text-[var(--color-ink-soft)] bg-[var(--color-paper)]">
              赐婚公主所出子女随驸马之姓，属外戚，不入玉牒正谱，另册登记以别宗支。和亲所出不在此列。
            </div>
            {(state.externalRelatives ?? []).length === 0 ? (
              <div className="p-8 text-center text-xs text-[var(--color-ink-muted)]">
                外戚册尚空。赐婚公主诞育子女后，将按驸马姓氏登记于此。
              </div>
            ) : (
              (state.externalRelatives ?? []).map((r) => {
                const surname = r.surname ?? r.name.slice(0, 1);
                return (
                  <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-serif text-sm font-bold text-[var(--color-ink)]"><PersonNameLink state={state} name={r.name} preferredId={r.id} kind="personage" inspectors={inspectors} /></span>
                        <span className="text-xs text-[var(--color-ink-muted)]">
                          {surname}氏 · {r.gender === '男' ? '子' : '女'} · {r.age}岁
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--color-ink-soft)] mt-0.5">
                        母：{r.parentName ? <PersonNameLink state={state} name={r.parentName} kind="personage" inspectors={inspectors} /> : '某公主'} · 父（驸马）：{r.spouseName ? <PersonNameLink state={state} name={r.spouseName} kind="auto" inspectors={inspectors} /> : '某'} · {r.alive ? '在世' : `已故（${r.deathCause ?? '病逝'}）`}
                      </div>
                    </div>
                    <button type="button" onClick={() => onInspectPersonage?.(r.id)}
                      className="btn-base btn-secondary btn-sm shrink-0">
                      <ScrollText className="w-3.5 h-3.5" /> 卷宗
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
};
