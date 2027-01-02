import React, { useEffect, useState } from 'react';
import { Crown, Users, ScrollText, ChevronDown, ChevronRight } from 'lucide-react';
import { FACTION_META, getQualitativeRoyalPower } from '../../core/data/staticData';
import { getEmperorPortrait, getKinDisplayPortrait, getOfficePortrait, isCurrentZongzhengQingRoyal, resolveKinPortrait } from '../../core/data/portraits';
import { PersonCard, PresidingOfficeCard } from '../PersonCard';
import { RoyalActionType } from '../../core/engine/simulation';
import { turnActionUsed } from '../../core/engine/turnScope';
import { royalPowerScore, royalStipendUnits } from '../../core/engine/royalPeerageSystem';
import { royalStipendEffect } from '../../core/engine/officeDutySystem';
import { getPredecessorRootLabel } from '../../core/engine/lineage';
import { princelyHouseDisplay } from '../../core/engine/princelyHouse';
import { residenceDisplay } from '../../core/engine/royalResidence';
import { FactionId, GameState, RoyalMember } from '../../core/types/game';
import { ECONOMY_SCALE, formatSilver, isTreasuryDeficit } from '../../core/engine/economyScale';
import { formatEraYear } from '../../core/utils/chrono';
import { PersonNameLink } from '../PersonNameLink';
import { HallSection, MetricCard } from '../HallSection';
import { playSound } from '../../core/utils/sound';

interface ZongzhengHallProps {
  state: GameState;
  onRoyalAction: (action: RoyalActionType, targetId?: string, extraFaction?: FactionId) => void;
  onInspectOffice: (officeId: string) => void;
  onInspectPersonage?: (personId: string) => void;
  onInspectEmperor?: () => void;
  /** 左侧二级悬浮菜单点击直达（focus token 触发，不改 GameState） */
  focusView?: string | null;
  focusToken?: number;
  onSubViewChange?: (view: string) => void;
}

export const ZongzhengHall: React.FC<ZongzhengHallProps> = ({
  state,
  onRoyalAction,
  onInspectOffice,
  onInspectPersonage,
  onInspectEmperor,
  focusView,
  focusToken,
}) => {
  const inspectors = { onInspectPersonage, onInspectEmperor };
  const livingRoyals = state.royals.filter((r) => r.alive);
  const crownPrince = livingRoyals.find((r) => r.isCrownPrince);
  const childrenCount = state.royals.filter((r) => r.relation === '皇子' || r.relation === '皇女').length;
  const stipendUnits = royalStipendUnits(state);
  const stipendEffect = royalStipendEffect(state);
  const stipendFactor = stipendEffect.factor;
  const fiefOffset = Object.values(state.royalFiefIncome ?? {}).reduce((a, b) => a + b, 0);
  const stipendCost = Math.max(0, Math.round(stipendUnits * 500 * ECONOMY_SCALE * stipendFactor) - fiefOffset);
  const branchRoyals = state.royals.filter((r) => r.relation === '远支宗室');
  const branchCount = branchRoyals.filter((r) => r.alive).length;
  const [registryTab, setRegistryTabState] = useState<'tree' | 'branch' | 'deceased' | 'external'>('tree');
  useEffect(() => {
    if (focusView) setRegistryTabState(focusView as typeof registryTab);
  }, [focusView, focusToken]);
  const [deceasedGroupBy, setDeceasedGroupBy] = useState<'cause' | 'year'>('cause');
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [tutorTargetId, setTutorTargetId] = useState<string | null>(null);
  const royalPower = royalPowerScore(state);
  const toggleNode = (id: string) => setCollapsed((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);

  const childrenOf = (parentKey: string): RoyalMember[] => {
    if (parentKey === 'predecessor') {
      // 皇家正谱只载先帝所出（皇弟/皇妹）；远支宗室系先帝从兄弟之裔，另立「宗支另册」，不附正谱根下
      return state.royals.filter((r) => r.relation === '皇弟' || r.relation === '皇妹');
    }
    if (parentKey === 'emperor') {
      return state.royals
        .filter((r) => (r.relation === '皇子' || r.relation === '皇女') && (r.parentId === 'emperor' || !r.parentId))
        .sort((a, b) => Number(b.isLegitimate === true) - Number(a.isLegitimate === true) || b.age - a.age);
    }
    // 皇家正谱不挂远支宗室：远支系先帝从兄弟之后，统一归入「宗支另册」按世次存照
    return [];
  };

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

  const renderNode = (r: RoyalMember, depth: number): React.ReactNode => {
    const kids = childrenOf(r.id);
    const isCollapsed = collapsed.includes(r.id);
    const groupKey = r.isCrownPrince ? '太子' : r.relation;
    const usedPortraits = state.royals
      .filter((o) => o.id !== r.id && (o.isCrownPrince ? '太子' : o.relation) === groupKey && o.portrait)
      .map((o) => o.portrait as string);
    // 现任宗正寺卿用官职立绘（白发紫袍老臣），与宗室远支立绘区分
    const portraitSrc = isCurrentZongzhengQingRoyal(state, r.id)
      ? getOfficePortrait('zongzheng_qing')
      : resolveKinPortrait(r, usedPortraits);
    const houseText = princelyHouseDisplay(state, r);
    const residenceText = residenceDisplay(r, state);
    const isUnderage = r.gender === '女' ? r.age < 14 : r.age < 16;

    return (
      <div key={r.id} className="space-y-2">
        <PersonCard
          layout="row"
          compact
          tone={!r.alive ? 'muted' : r.confined ? 'danger' : r.isCrownPrince ? 'accent' : 'paper'}
          style={{ marginLeft: `${depth * 20}px` }}
          leading={
            <button
              type="button"
              onClick={() => toggleNode(r.id)}
              className={`w-5 h-5 shrink-0 flex items-center justify-center text-[var(--color-ink-muted)] hover:text-[var(--color-cinnabar)] ${kids.length === 0 ? 'invisible' : ''}`}
              title={isCollapsed ? '展开子嗣' : '收起子嗣'}
            >
              {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          }
          portraitSrc={portraitSrc}
          portraitAlt={`${r.name}画像`}
          portraitGrayscale={!r.alive}
          portraitPlaceholder={isUnderage ? '幼' : undefined}
          name={
            <PersonNameLink state={state} name={r.name} preferredId={r.id} kind="personage" inspectors={inspectors} />
          }
          role={`${r.relation} · ${r.title}`}
          status={
            <span className="inline-flex flex-wrap items-center gap-x-1.5">
              {r.isCrownPrince && <span className="font-semibold text-[var(--color-cinnabar)]">储君</span>}
              {r.isLegitimate === true && <span className="font-semibold text-[var(--color-cinnabar)]">嫡出</span>}
              {r.isLegitimate === true && r.relation === '皇子' && !r.isCrownPrince && <span className="font-semibold text-[var(--color-ochre)]">嫡长</span>}
              {r.commandsGuards && <span className="font-semibold text-[var(--color-ochre)]">掌禁军</span>}
              {r.confined && <span className="font-semibold text-[var(--color-cinnabar)]">圈禁中</span>}
              {r.marriedFrontier && <span className="font-semibold text-[var(--color-ochre)]">已与边藩联姻</span>}
              {(r.resentment ?? 0) >= 40 && (
                <span className="font-semibold text-[var(--color-cinnabar)]">
                  怨望{(r.resentment ?? 0) >= 70 ? '深' : '渐生'}
                </span>
              )}
            </span>
          }
          meta={
            <>
              {r.alive ? `${r.age}岁` : '已故'}
              {r.peerage?.fiefCountyId && ` · 食邑${state.counties[r.peerage.fiefCountyId]?.name ?? ''}`}
              {r.tutorFaction && ` · 师出${FACTION_META[r.tutorFaction].name}`}
              {houseText && ` · 潜邸${houseText}`}
              {residenceText && ` · ${residenceText}`}
              {r.spouseName && <> · 妃 <PersonNameLink state={state} name={r.spouseName} kind="personage" inspectors={inspectors} /></>}
            </>
          }
          details={
            <>
              {r.alive ? `资质：${r.talent >= 75 ? '聪慧' : r.talent >= 55 ? '中正' : '平庸'}` : `薨逝：${r.deathCause ?? '病逝'}`}
              {kids.length > 0 && ` · 子嗣 ${kids.length} 人`}
            </>
          }
          actionsClassName="sm:max-w-[360px]"
          actions={
            <>
              {r.alive && r.relation === '皇子' && r.age >= 16 && !r.isCrownPrince && (
                <button
                  type="button"
                  disabled={turnActionUsed(state, 'designate_heir')}
                  onClick={() => onRoyalAction('designate_heir', r.id)}
                  className="btn-base btn-primary btn-sm"
                >
                  {turnActionUsed(state, 'designate_heir') ? '册立皇太子（本季已立）' : '册立皇太子'}
                </button>
              )}
              {r.alive && r.relation === '皇子' && r.age >= 16 && !r.peerage && (
                <button
                  type="button"
                  onClick={() => onRoyalAction('request_peerage', r.id)}
                  className="btn-base btn-secondary btn-sm border-[var(--color-ochre)] text-[var(--color-ochre)]"
                >
                  请封王
                </button>
              )}
              {r.alive && r.relation === '皇子' && !r.isCrownPrince && r.peerage
                && !r.peerage.residenceCountyId && !r.peerage.residencePrefectureId && (
                <button
                  type="button"
                  onClick={() => onRoyalAction('arrange_residence', r.id)}
                  title={r.peerage.residencePlan === 'stay' ? '此前留京，仍可随时安排就藩' : undefined}
                  className="btn-base btn-secondary btn-sm border-[var(--color-ochre)] text-[var(--color-ochre)]"
                >
                  安排就藩
                </button>
              )}
              {r.alive && r.isCrownPrince && (
                <button
                  type="button"
                  onClick={() => onRoyalAction('regency', r.id)}
                  disabled={r.lastRegencyTurn === state.turn}
                  title={r.lastRegencyTurn === state.turn ? '本季已监国' : undefined}
                  className="btn-base btn-accent btn-sm"
                >
                  敕令监国
                </button>
              )}
              {r.alive && !r.tutorFaction && (r.relation === '皇子' || r.relation === '皇弟') && r.age >= 7 && (
                <button
                  type="button"
                  onClick={() => setTutorTargetId(tutorTargetId === r.id ? null : r.id)}
                  className="btn-base btn-secondary btn-sm"
                >
                  择师
                </button>
              )}
              {r.alive && !r.isCrownPrince && (r.relation === '皇弟' || r.relation === '皇子' || r.relation === '远支宗室') && (
                <button
                  type="button"
                  onClick={() => onRoyalAction(r.confined ? 'release_royal' : 'confine_royal', r.id)}
                  className={`btn-base btn-sm ${r.confined
                    ? 'btn-secondary border-[var(--color-jade)] text-[var(--color-jade)]'
                    : 'btn-danger'}`}
                >
                  {r.confined ? '解除圈禁' : '圈禁'}
                </button>
              )}
              {r.alive && (r.relation === '皇弟' || r.relation === '皇子') && r.age >= 16 && !r.spouseName && !r.spouseId && (
                <button
                  type="button"
                  onClick={() => onRoyalAction('request_marriage', r.id)}
                  className="btn-base btn-accent btn-sm"
                >
                  下诏选妃
                </button>
              )}
              {r.alive && (r.relation === '皇女' || r.relation === '皇妹') && r.age >= 14 && !r.marriedFaction && !r.marriedOfficialId && !r.marriedFrontier && (
                <button
                  type="button"
                  onClick={() => onRoyalAction('request_marriage', r.id)}
                  className="btn-base btn-accent btn-sm"
                >
                  下诏赐婚
                </button>
              )}
              <button
                type="button"
                onClick={() => onInspectPersonage?.(r.id)}
                className="btn-base btn-secondary btn-sm"
              >
                <ScrollText className="w-3.5 h-3.5" /> 卷宗
              </button>
            </>
          }
          expandedPanel={
            tutorTargetId === r.id ? (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[var(--color-ink-muted)]">延请名师：</span>
                {(['qingliu', 'shijia', 'imperial'] as FactionId[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    disabled={turnActionUsed(state, 'educate_child', r.id)}
                    onClick={() => { onRoyalAction('educate_child', r.id, f); setTutorTargetId(null); }}
                    className="btn-base btn-secondary btn-sm"
                  >
                    {turnActionUsed(state, 'educate_child', r.id) ? `${FACTION_META[f].name}名宿（本季已议）` : `${FACTION_META[f].name}名宿`}
                  </button>
                ))}
                <button type="button" onClick={() => setTutorTargetId(null)} className="btn-base btn-ghost btn-sm">收起</button>
              </div>
            ) : undefined
          }
        />
        {!isCollapsed && kids.map((kid) => renderNode(kid, depth + 1))}
      </div>
    );
  };

  const registryMeta = registryTab === 'tree'
    ? {
        heading: '宗室谱牒',
        subtitle: `国姓：${state.emperor.surname}氏 · 可在此立储、封王、就藩、监国、择师、圈禁与赐婚`,
        countLabel: `在册健在 ${livingRoyals.length} 位`,
      }
    : registryTab === 'branch'
    ? {
        heading: '宗支另册',
        subtitle: '远支宗室，系先帝从兄弟之裔，于宗支为疏，别立一册，附玉牒支系以存世次',
        countLabel: `在册健在 ${branchCount} 位`,
      }
    : registryTab === 'deceased'
    ? {
        heading: '已故皇嗣',
        subtitle: '已薨逝皇子皇女名录，附薨逝缘由与生母供玉牒存照',
        countLabel: `已故 ${deceasedChildren.list.length} 人`,
      }
    : {
        heading: '外戚另册',
        subtitle: '先帝皇妹所出，从驸马之姓，属外戚，不入玉牒正谱，另册登记以别宗支；其母与驸马皆已薨，惟子辈在世',
        countLabel: `外戚 ${(state.externalRelatives ?? []).length} 人`,
      };

  const scrollToRegistry = () => {
    document.getElementById('zongzheng-registry-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-8">
      {/* ═══ 第一部分：寺署与宗制（主官职守与宗室/东宫总览） ═══ */}
      <section aria-labelledby="zongzheng-overview-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[rgba(154,122,68,0.35)]">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2
              id="zongzheng-overview-heading"
              className="font-serif text-lg font-bold text-[var(--color-ink)] tracking-wide"
            >
              寺署与宗制
            </h2>
            <span className="text-xs text-[var(--color-ink-muted)]">
              本寺主官 · 储君定分 · 宗俸岁入
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span className="font-mono tabular-nums text-[var(--color-ink-muted)]">
              在册健在宗室 {livingRoyals.length} 位
            </span>
            <button
              type="button"
              onClick={scrollToRegistry}
              className="text-[var(--color-ink-soft)] hover:text-[var(--color-cinnabar)] hover:underline underline-offset-4 cursor-pointer"
            >
              {registryMeta.heading} ↓
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <HallSection
            zone="display"
            title="本寺主官"
            subtitle="宗正寺卿掌皇族玉牒、封爵赐婚与宗室禄米核定"
            className="lg:col-span-5 flex flex-col"
            bodyClassName="flex-1 flex flex-col"
          >
            <PresidingOfficeCard
              state={state}
              officeId="zongzheng_qing"
              layout="card"
              primary
              onInspectOffice={onInspectOffice}
            />
          </HallSection>

          <HallSection
            zone="metrics"
            title="宗室与东宫概览"
            subtitle="国本储位、皇嗣规模、季度宗俸与诸王食邑一览"
            className="lg:col-span-7 flex flex-col"
            bodyClassName="flex-1 flex flex-col justify-center"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <MetricCard
                label={<><Crown className="w-3.5 h-3.5" />东宫储君状态</>}
                mono={false}
                value={
                  crownPrince
                    ? <>皇太子 · <PersonNameLink state={state} name={crownPrince.name} preferredId={crownPrince.id} kind="personage" inspectors={inspectors} />（{crownPrince.age}岁）</>
                    : '储位尚虚'
                }
                note="皇子年满十六岁成年方可立储，早定储君可固宗室稳定与庙号资格。"
              />
              <MetricCard
                label={<><Users className="w-3.5 h-3.5" />皇嗣子嗣规模</>}
                value={`已诞育 ${childrenCount} 人`}
                note="子嗣稀少则国本不固，过多增宗俸负担。"
              />
              <MetricCard
                label="每季宗室俸禄支出"
                value={`${formatSilver(stipendCost)} / 季`}
                note={
                  <>
                    远支宗室 {branchCount} 位（宗室力量）。
                    {stipendEffect.note && ` ${stipendEffect.note}。`}
                    {isTreasuryDeficit(state) && ' 国库亏空中，本季暂缓部分禄米、记为欠禄。'}
                  </>
                }
              />
              <MetricCard
                label="宗室势力 · 王府岁入"
                mono={false}
                value={`${getQualitativeRoyalPower(royalPower.total)} · 食邑若干`}
                note={`亲王 ${royalPower.princes} · 掌禁军 ${royalPower.guards} · 圈禁 ${royalPower.confined}；本季王府得 ${formatSilver(royalPower.fiefIncome)}。`}
              />
            </div>
          </HallSection>
        </div>
      </section>

      {/* ═══ 第二部分：皇家玉牒（谱系处置 / 已故皇嗣 / 外戚另册，左侧菜单切换） ═══ */}
      <section
        id="zongzheng-registry-section"
        aria-labelledby="zongzheng-registry-heading"
        className="space-y-4 scroll-mt-24"
      >
        <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[rgba(154,122,68,0.35)]">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2
              id="zongzheng-registry-heading"
              className="font-serif text-lg font-bold text-[var(--color-ink)] tracking-wide"
            >
              {state.emperor.dynastyName}皇家玉牒
            </h2>
            <span className="text-xs text-[var(--color-ink-muted)]">
              当前卷册：{registryMeta.heading}
            </span>
          </div>
          <span className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)]">
            {registryMeta.countLabel}
          </span>
        </div>

        <HallSection
          zone={registryTab === 'tree' ? 'action' : 'display'}
          title={registryMeta.heading}
          subtitle={registryMeta.subtitle}
          right={
            <span className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)]">
              {registryMeta.countLabel}
            </span>
          }
          flush
        >
        {registryTab === 'tree' ? (
          <div>
            <div className="p-3 border-b border-[rgba(31,28,24,0.12)] bg-[var(--color-paper)]">
              <button type="button" onClick={() => toggleNode('predecessor')}
                className="flex items-center gap-2 text-xs font-serif font-semibold text-[var(--color-ink)] hover:text-[var(--color-cinnabar)]">
                {collapsed.includes('predecessor') ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                {getPredecessorRootLabel(state)}
                <span className="text-[var(--color-ink-muted)] font-normal">· 本支所自出</span>
              </button>
            </div>
            {!collapsed.includes('predecessor') && (
              <div className="p-3 space-y-2">
                <PersonCard
                  layout="row"
                  compact
                  tone="accent"
                  style={{ marginLeft: '20px' }}
                  portraitSrc={getEmperorPortrait(state.emperor.age)}
                  portraitAlt="今上御容"
                  name={
                    <PersonNameLink state={state} name={`${state.emperor.surname}${state.emperor.emperorName}`} kind="emperor" inspectors={inspectors} />
                  }
                  role={<span className="text-[var(--color-cinnabar)] font-semibold">今上</span>}
                  meta={`${state.emperor.age}岁 · 在位第${state.year}年`}
                  details="御极天下，皇嗣见下"
                  actions={
                    onInspectEmperor ? (
                      <button type="button" onClick={onInspectEmperor} className="btn-base btn-secondary btn-sm">
                        <ScrollText className="w-3.5 h-3.5" /> 本纪
                      </button>
                    ) : undefined
                  }
                />
                {childrenOf('emperor').map((r) => renderNode(r, 2))}
                {childrenOf('predecessor').map((r) => renderNode(r, 1))}
                {childrenOf('emperor').length === 0 && childrenOf('predecessor').length === 0 && (
                  <div className="p-6 text-center text-xs text-[var(--color-ink-muted)]">谱牒尚无在册宗室。</div>
                )}
              </div>
            )}
          </div>
        ) : registryTab === 'branch' ? (
          <div>
            <div className="px-5 py-2.5 text-[11px] text-[var(--color-ink-soft)] bg-[var(--color-paper)] border-b border-[rgba(31,28,24,0.08)]">
              远支宗室，系先帝从兄弟之裔，于宗支为疏，别立一册，附玉牒支系以存世次，不附先帝正谱之下。
            </div>
            {branchRoyals.length === 0 ? (
              <div className="p-8 text-center text-xs text-[var(--color-ink-muted)]">
                宗支另册尚空。宗正寺寻访宗支或远支添丁后，将按世次登记于此。
              </div>
            ) : (
              <div className="p-3 space-y-2">
                {branchRoyals.map((r) => {
                  const portraitSrc = isCurrentZongzhengQingRoyal(state, r.id)
                    ? getOfficePortrait('zongzheng_qing')
                    : resolveKinPortrait(r);
                  return (
                    <PersonCard
                      key={r.id}
                      layout="row"
                      compact
                      tone={r.alive ? 'paper' : 'muted'}
                      portraitSrc={portraitSrc}
                      portraitAlt={`${r.name}画像`}
                      portraitGrayscale={!r.alive}
                      portraitPlaceholder={!portraitSrc ? '幼' : undefined}
                      name={
                        <PersonNameLink state={state} name={r.name} preferredId={r.id} kind="personage" inspectors={inspectors} />
                      }
                      role={`${r.relation} · ${r.title}`}
                      status={
                        <span className={r.alive ? 'text-[var(--color-jade)]' : 'text-[var(--color-ink-muted)]'}>
                          {r.alive ? '在世' : `已故（${r.deathCause ?? '病逝'}）`}
                        </span>
                      }
                      meta={`${r.alive ? `${r.age}岁` : `享年 ${r.age} 岁`} · 先帝从兄弟之后`}
                      actions={
                        <button
                          type="button"
                          onClick={() => onInspectPersonage?.(r.id)}
                          className="btn-base btn-secondary btn-sm"
                        >
                          <ScrollText className="w-3.5 h-3.5" /> 卷宗
                        </button>
                      }
                    />
                  );
                })}
              </div>
            )}
          </div>
        ) : registryTab === 'deceased' ? (
          <div>
            <div className="px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--color-ink-soft)] bg-[var(--color-paper)] border-b border-[rgba(31,28,24,0.08)]">
              <span>已故皇嗣共 {deceasedChildren.list.length} 人，附薨逝缘由与生母，供玉牒存照。</span>
              <div className="seg-control">
                <button type="button" onClick={() => { if (deceasedGroupBy !== 'cause') playSound('wood'); setDeceasedGroupBy('cause'); }}
                  className={`seg-option ${deceasedGroupBy === 'cause' ? 'seg-option-active' : ''}`}>按死因</button>
                <button type="button" onClick={() => { if (deceasedGroupBy !== 'year') playSound('wood'); setDeceasedGroupBy('year'); }}
                  className={`seg-option ${deceasedGroupBy === 'year' ? 'seg-option-active' : ''}`}>按年份</button>
              </div>
            </div>
            {deceasedChildren.list.length === 0 ? (
              <div className="p-8 text-center text-xs text-[var(--color-ink-muted)]">
                玉牒暂无已故皇嗣。皇子皇女薨逝后将在此存照。
              </div>
            ) : (
              [...deceasedChildren.groups.entries()].map(([group, items]) => (
                <div key={group}>
                  <div className="px-5 py-2 bg-[var(--color-paper-muted)] text-xs font-serif font-semibold text-[var(--color-ink)] border-b border-[rgba(31,28,24,0.08)]">
                    {group} · {items.length} 人
                  </div>
                  <div className="p-3 space-y-2">
                    {items.map((item) => {
                      const r = item.royal;
                      const portraitSrc = resolveKinPortrait(r);
                      return (
                        <PersonCard
                          key={r.id}
                          layout="row"
                          compact
                          tone="muted"
                          portraitSrc={portraitSrc}
                          portraitAlt={`${r.name}画像`}
                          portraitGrayscale
                          portraitPlaceholder={!portraitSrc ? '幼' : undefined}
                          name={
                            <span className="text-[var(--color-ink-muted)] line-through decoration-[var(--color-ink-muted)]/50">
                              <PersonNameLink state={state} name={r.name} preferredId={r.id} kind="personage" inspectors={inspectors} />
                            </span>
                          }
                          role={`${r.relation} · ${r.gender === '男' ? '皇子' : '皇女'}`}
                          status={r.isLegitimate === true ? <span className="font-semibold text-[var(--color-cinnabar)]">嫡出</span> : undefined}
                          meta={`享年 ${r.age} 岁 · 薨逝：${item.cause}${item.deathYear ? ` · ${formatEraYear(state.emperor.eraName, item.deathYear)}${item.deathSeason ?? ''}` : ''}${item.deathTurn ? `（第${item.deathTurn}季）` : ''}`}
                          details={
                            <>生母：{item.motherName ? <PersonNameLink state={state} name={item.motherName} kind="personage" inspectors={inspectors} /> : '未载'}</>
                          }
                          actions={
                            <button
                              type="button"
                              onClick={() => onInspectPersonage?.(r.id)}
                              className="btn-base btn-secondary btn-sm"
                            >
                              <ScrollText className="w-3.5 h-3.5" /> 卷宗
                            </button>
                          }
                        />
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <div>
            <div className="px-5 py-2.5 text-[11px] text-[var(--color-ink-soft)] bg-[var(--color-paper)] border-b border-[rgba(31,28,24,0.08)]">
              先帝皇妹所出，从驸马之姓，属外戚，不入玉牒正谱，另册登记以别宗支；其母与驸马皆已薨，惟子辈在世。和亲所出不在此列。
            </div>
            {(state.externalRelatives ?? []).length === 0 ? (
              <div className="p-8 text-center text-xs text-[var(--color-ink-muted)]">
                外戚册尚空。赐婚公主诞育子女后，将按驸马姓氏登记于此。
              </div>
            ) : (
              <div className="p-3 space-y-2">
                {(state.externalRelatives ?? []).map((r) => {
                  const surname = r.surname ?? r.name.slice(0, 1);
                  // 外戚册任官者优选官职相，与官员名录、卷宗同源；未任官者回落外戚立绘池
                  const portraitSrc = getKinDisplayPortrait(state, r);
                  return (
                    <PersonCard
                      key={r.id}
                      layout="row"
                      compact
                      tone={r.alive ? 'paper' : 'muted'}
                      portraitSrc={portraitSrc}
                      portraitAlt={`${r.name}画像`}
                      portraitGrayscale={!r.alive}
                      portraitPlaceholder={!portraitSrc ? '幼' : undefined}
                      name={
                        <PersonNameLink state={state} name={r.name} preferredId={r.id} kind="personage" inspectors={inspectors} />
                      }
                      role={`${surname}氏 · ${r.gender === '男' ? '子' : '女'}`}
                      status={
                        <span className={r.alive ? 'text-[var(--color-jade)]' : 'text-[var(--color-ink-muted)]'}>
                          {r.alive ? '在世' : `已故（${r.deathCause ?? '病逝'}）`}
                        </span>
                      }
                      meta={`${r.age}岁`}
                      details={
                        <>
                          母（先帝皇妹、已故）：{r.parentName ? <PersonNameLink state={state} name={r.parentName} kind="personage" inspectors={inspectors} /> : '某公主'}
                          {' · '}
                          父（驸马、已故）：{r.spouseName ? <PersonNameLink state={state} name={r.spouseName} kind="auto" inspectors={inspectors} /> : '某'}
                        </>
                      }
                      actions={
                        <button
                          type="button"
                          onClick={() => onInspectPersonage?.(r.id)}
                          className="btn-base btn-secondary btn-sm"
                        >
                          <ScrollText className="w-3.5 h-3.5" /> 卷宗
                        </button>
                      }
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}
      </HallSection>
      </section>
    </div>
  );
};
