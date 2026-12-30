import { formatYear } from '../../core/utils/chrono';
import React, { useEffect, useState } from 'react';
import { GraduationCap, Scroll, Library, ScrollText, Crown, BookOpen, Landmark, UserRound } from 'lucide-react';
import { FACTION_META, SEASONS, getQualitativeLoyalty, getQualitativeStat } from '../../core/data/staticData';
import { getSangongPortrait, getOfficePortrait, getUnassignedPortrait, getHonoraryPortrait, getDaizhiPortrait } from '../../core/data/portraits';
import { PersonCard, PresidingOfficeCard } from '../PersonCard';
import { GameState, MinisterShiyiEntry, Official } from '../../core/types/game';
import { CultureActionId, CulturePolicyPatch, getOfficeMeta } from '../../core/engine/simulation';
import { turnActionUsed } from '../../core/engine/turnScope';
import { HANLIN_DAIZHI_TITLE, DAIZHI_CAP, DAIZHI_WAIT_SEASONS, daizhiList, daizhiVacantOffices, isDemotedDaizhi } from '../../core/engine/daizhiSystem';
import { honoraryRosterActive, honoraryRestoreVacancies } from '../../core/engine/honoraryRankSystem';
import { sinecureAvailability } from '../../core/engine/sinecureSystem';
import { ECONOMY_SCALE } from '../../core/engine/economyScale';
import { PersonNameLink } from '../PersonNameLink';
import { HallSection, MetricCard } from '../HallSection';
import {
  cultureProjectPlan, getRitualPolicy, scholarMoodLabel, wenhuaOfficeLabel,
} from '../../core/engine/cultureSystem';
import { hasCompletedTeaching, teachingRequiredFor, originDetailLabel, officialOrigin, clerkTrackOf, getCandidatePinLabel, OfficialOrigin } from '../../core/engine/officialOrigin';
import { playSound } from '../../core/utils/sound';

interface WenhuaHallProps {
  state: GameState;
  onCultureAction: (
    action: CultureActionId,
    charChoice?: string,
    promoteOfficialId?: string,
    policyPatch?: CulturePolicyPatch
  ) => void;
  onInspectOffice: (officeId: string) => void;
  /** 三公荣养虚衔走 officialId 打开卷宗（其 officeId 已清空） */
  onInspectOfficial?: (officialId: string) => void;
  /** 翰林院待制：指定待制与空缺起补 */
  onAppointDaizhi?: (officialId: string, officeId: string) => void;
  /** 散官荣养：有阙时玩家主动起复 */
  onRestoreHonorary?: (officialId: string, officeId: string) => void;
  /** 跨殿跳转——起复/议谥实际操作在宣政殿奏折里 */
  onGoHall?: (hall: 'xuanzheng') => void;
  /** 左侧二级悬浮菜单点击直达（focus token 触发，不改 GameState） */
  focusView?: string | null;
  focusToken?: number;
  onSubViewChange?: (view: string) => void;
}

type WenhuaSubView = 'rites' | 'chronicle' | 'wenjiao' | 'ritual' | 'starchives' | 'shame' | 'sangong' | 'honorary' | 'hanlin';

/** 卒年取自死亡当季；旧档缺 deathTurn 时退回入录季，避免把入录年误作卒年。 */
const archiveDeathTurn = (entry: MinisterShiyiEntry): number => (
  Number.isFinite(entry.deathTurn) && entry.deathTurn > 0 ? entry.deathTurn : entry.recordedTurn
);

const archiveDeathLabel = (state: GameState, entry: MinisterShiyiEntry): string => {
  const turn = Math.max(1, archiveDeathTurn(entry));
  const year = Math.floor((turn - 1) / 4) + 1;
  const season = SEASONS[(turn - 1) % 4] ?? '春';
  return `${state.emperor.eraName}${formatYear(year)}${season}`;
};

/** 卒年用词：战殁不分品级；善终按死亡当场品级分薨/终/卒；佞臣按定罪伏诛或普通死亡分列。 */
const archiveDeathPhrase = (state: GameState, entry: MinisterShiyiEntry, shame?: boolean): string => {
  const label = archiveDeathLabel(state, entry);
  if (entry.diedInBattle || entry.finalTier === '通谥') {
    return `战殁于${label}${entry.deathCampaignLabel ? `，${entry.deathCampaignLabel}` : ''}`;
  }
  if (shame) {
    const cause = entry.deathCause ?? '';
    return cause.includes('伏诛') || cause.includes('依律') ? `伏诛于${label}` : `死于${label}`;
  }
  const grade = entry.shiyiGrade;
  const tier = grade === undefined ? 3 : Math.ceil(grade);
  const verb = tier <= 1 ? '薨' : tier <= 2 ? '终' : '卒';
  return `${verb}于${label}`;
};

/** 身后定性：死于王事必予恤谥；善终循例议谥或谥议未定；坐罪伏法、削职后病逝各依史笔。 */
const archiveDeathVerdict = (entry: MinisterShiyiEntry, shame?: boolean): string => {
  const cause = entry.deathCause ?? '';
  if (entry.diedInBattle || entry.finalTier === '通谥') {
    return '死于王事，朝廷特予恤谥。';
  }
  if (cause.includes('削职')) {
    return '以罪削职，其后病逝，不复循例议谥。';
  }
  if (shame || cause.includes('伏诛') || cause.includes('依律') || cause.includes('赐死') || cause.includes('诛')) {
    return '坐罪伏法，史笔书其恶。';
  }
  return entry.finalShiyi ? '善终，礼部循例议谥。' : '善终于任，谥议未定。';
};

const sortArchivesByDeath = (entries: MinisterShiyiEntry[]): MinisterShiyiEntry[] => (
  [...entries].sort((a, b) => (
    archiveDeathTurn(a) - archiveDeathTurn(b)
    || a.recordedTurn - b.recordedTurn
    || a.name.localeCompare(b.name)
  ))
);

/** 单条谥号档案卡片（辅臣录/佞臣录共用） */
const ArchiveCard: React.FC<{ entry: MinisterShiyiEntry; shame?: boolean; state: GameState }> = ({ entry, shame, state }) => {
  const portrait = getOfficePortrait(
    entry.isMartial ? 'shumishi' : 'shangshuling',
  );
  return (
    <PersonCard
      layout="card"
      portraitSize="md"
      tone={shame ? 'danger' : 'paper'}
      portraitSrc={portrait}
      portraitAlt={entry.name}
      name={entry.name}
      role={
        <span className={`font-serif font-bold ${shame ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-jade)]'}`}>
          {entry.finalShiyi ? `谥「${entry.finalShiyi}」` : '未定谥'}
        </span>
      }
      status={entry.finalTier ? <span className="text-[var(--color-ink-muted)]">{entry.finalTier}</span> : undefined}
      meta={
        <>
          原任 {entry.peakOfficeLabel} · {archiveDeathPhrase(state, entry, shame)}
        </>
      }
      details={
        <div className="space-y-1">
          {entry.finalMeaning && <div className="italic">谥义：{entry.finalMeaning}</div>}
          <div>
            <span className="text-[var(--color-ink-muted)]">身后：</span>
            {archiveDeathVerdict(entry, shame)}
          </div>
          <div>
            <span className="text-[var(--color-ink-muted)]">生前行状：</span>
            {entry.notableDeeds.map((d, i) => <span key={i}>· {d}{i < entry.notableDeeds.length - 1 ? '　' : ''}</span>)}
          </div>
        </div>
      }
      body={
        entry.playerComment ? (
          <div className="text-xs text-[var(--color-ink)]">
            <strong>御评：</strong>{entry.playerComment}
          </div>
        ) : undefined
      }
    />
  );
};

export const WenhuaHall: React.FC<WenhuaHallProps> = ({
  state,
  onCultureAction,
  onInspectOffice,
  onInspectOfficial,
  onAppointDaizhi,
  onRestoreHonorary,
  onGoHall,
  focusView,
  focusToken,
}) => {
  const inspectors = { onInspectOfficial };
  const [subView, setSubViewState] = useState<WenhuaSubView>('rites');
  useEffect(() => {
    if (focusView) setSubViewState(focusView as WenhuaSubView);
  }, [focusView, focusToken]);
  const [selectedDaizhiOffice, setSelectedDaizhiOffice] = useState<Record<string, string>>({});
  const [chronicleFilter, setChronicleFilter] = useState<string>('all');
  const [chronicleExpanded, setChronicleExpanded] = useState(false);
  const libuHolder = state.centralOffices.libu_rites.holderId
    ? state.officials[state.centralOffices.libu_rites.holderId]
    : null;
  const hanlinHolder = state.centralOffices.hanlin_xueshi?.holderId
    ? state.officials[state.centralOffices.hanlin_xueshi.holderId]
    : null;

  // 文举第9季（turn%12===9）放榜，按相位算倒计时，开局首次亦准
  const nextKejuIn = (9 - (state.turn % 12) + 12) % 12 || 12;

  const viewMeta: Record<WenhuaSubView, { heading: string; subtitle: string }> = {
    rites: { heading: '科举取士', subtitle: '科场概要 · 取士国策 · 特开恩科 · 翰林待诏 · 登科恩荫' },
    chronicle: { heading: '起居注', subtitle: '先帝追尊 · 要事笔削 · 本朝国史大事记' },
    hanlin: { heading: '翰林院官员名录', subtitle: '在册文职候补总名册 · 翰林院待制' },
    wenjiao: { heading: '刊书修史兴学', subtitle: '文教工程 · 历年实绩' },
    ritual: { heading: '礼乐典仪', subtitle: '祭祀规格 · 朝会仪轨 · 服色车舆' },
    starchives: { heading: '辅臣录', subtitle: '名臣善谥 · 忠烈入录' },
    shame: { heading: '佞臣录', subtitle: '恶谥别存 · 昭兹炯戒' },
    sangong: { heading: '三公优礼', subtitle: '太尉 · 司徒 · 司空' },
    honorary: { heading: '散官荣养录', subtitle: '虚衔优禄 · 有阙起复' },
  };
  const currentMeta = viewMeta[subView];

  return (
    <div className="space-y-8">
      {/* ═══ 第一部分：殿署主官 ═══ */}
      <section aria-labelledby="wenhua-offices-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[rgba(154,122,68,0.35)]">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2
              id="wenhua-offices-heading"
              className="font-serif text-lg font-bold text-[var(--color-ink)] tracking-wide"
            >
              殿署主官
            </h2>
            <span className="text-xs text-[var(--color-ink-muted)]">
              礼部尚书 · 翰林院学士
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span className="text-[var(--color-ink-muted)]">
              士林风向：<strong className="text-[var(--color-ink)]">{scholarMoodLabel(state)}</strong>
            </span>
            <button
              type="button"
              onClick={() => document.getElementById('wenhua-view-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="text-[var(--color-ink-soft)] hover:text-[var(--color-cinnabar)] hover:underline underline-offset-4 cursor-pointer"
            >
              {currentMeta.heading} ↓
            </button>
          </div>
        </div>

        <HallSection
          zone="display"
          title="本殿主官"
          subtitle="礼部尚书主科举礼乐，翰林院学士司词命修史"
          right={(
            <span className="text-xs text-[var(--color-ink-soft)]">
              士林风向：<strong className="text-[var(--color-ink)]">{scholarMoodLabel(state)}</strong>
            </span>
          )}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <PresidingOfficeCard
              state={state}
              officeId="libu_rites"
              primary
              onInspectOffice={onInspectOffice}
              inspectors={inspectors}
            />
            <PresidingOfficeCard
              state={state}
              officeId="hanlin_xueshi"
              onInspectOffice={onInspectOffice}
              inspectors={inspectors}
            />
          </div>
        </HallSection>
      </section>

      {/* ═══ 第二部分：当前卷册（左侧二级菜单切换） ═══ */}
      <section
        id="wenhua-view-section"
        aria-labelledby="wenhua-view-heading"
        className="space-y-4 scroll-mt-24"
      >
        <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[rgba(154,122,68,0.35)]">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2
              id="wenhua-view-heading"
              className="font-serif text-lg font-bold text-[var(--color-ink)] tracking-wide"
            >
              {currentMeta.heading}
            </h2>
            <span className="text-xs text-[var(--color-ink-muted)]">
              {currentMeta.subtitle}
            </span>
          </div>
        </div>

      {subView === 'rites' && (() => {
        const p = state.kejuPolicy ?? { quota: 8 as const, enQuota: 4 as const, restrictYin: false, regionalQuota: false, examFocus: '经义' as const };
        const records = [...(state.kejuRecords ?? [])].reverse();
        const waiting = (state.talentPool ?? []).filter((t) => t.inHanlinWaiting)
          .sort((a, b) => (a.kejuRank ?? 999) - (b.kejuRank ?? 999));
        const readyToGraduate = waiting.filter((t) => {
          const off = state.officials[t.id];
          return off ? hasCompletedTeaching(off) : false;
        }).length;
        const needTeaching = waiting.length - readyToGraduate;
        const yinLedger = (state.yinLedger ?? []).filter((r) => r.lifetimeUsed < r.lifetimeCap);
        const sinecure = sinecureAvailability(state);
        const enkeUsed = turnActionUsed(state, 'expand_keju');
        const hanlinActive = Boolean(hanlinHolder && hanlinHolder.status === 'active');

        return (
          <div className="space-y-5">
            {/* 一、指标区：科场概要 */}
            <HallSection
              zone="metrics"
              title="科场概要"
              subtitle="崇文殿按制三年一试（每十二季自动放榜），主试派系与馆内待诏实时一览"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                <MetricCard
                  label={<><GraduationCap className="w-3.5 h-3.5" />距下科正试</>}
                  value={`${nextKejuIn} 季`}
                  note={`正科额 ${p.quota} 人 · 恩科额 ${p.enQuota ?? 4} 人 · 以${p.examFocus}取士`}
                />
                <MetricCard
                  label="主试格局（礼部）"
                  mono={false}
                  value={libuHolder ? FACTION_META[libuHolder.faction].name : '尚书空缺'}
                  valueClassName={libuHolder?.faction === 'shijia' ? 'text-[var(--color-ochre)]' : 'text-[var(--color-jade)]'}
                  note={
                    libuHolder?.faction === 'shijia'
                      ? '世家掌礼部，科举与荫补多向门阀子弟倾斜。'
                      : '清流掌礼部，寒门正途畅通，可逐年稀释门阀垄断。'
                  }
                />
                <MetricCard
                  label="翰林待诏"
                  value={`${waiting.length} 人`}
                  valueClassName={readyToGraduate > 0 ? 'text-[var(--color-cinnabar)]' : undefined}
                  note={
                    waiting.length === 0
                      ? '馆中无待诏庶吉士；放榜后二三甲入馆教习散馆。'
                      : `可散馆 ${readyToGraduate} 人 · 待教习 ${needTeaching} 人`
                  }
                />
                <MetricCard
                  label="冗员外放"
                  value={`可放 ${sinecure.eligible} 人`}
                  note={`各县佐贰余额 ${sinecure.capacity} 县 · 候补逾五年可外放`}
                />
              </div>
            </HallSection>

            {/* 二、功能区：取士国策与特开恩科 */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              <HallSection
                zone="action"
                title="取士国策"
                subtitle="更定后于下一科生效；每变更一项耗银 16,000 两，并引起相应派系好感波动"
                className="lg:col-span-8 flex flex-col"
                bodyClassName="flex-1 flex flex-col justify-between gap-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <label className="action-card space-y-2">
                    <span className="font-serif font-semibold text-[var(--color-ink)]">正科名额</span>
                    <select
                      value={p.quota}
                      onChange={(e) => onCultureAction('keju_policy', undefined, undefined, { quota: Number(e.target.value) as 6 | 8 | 10 })}
                      className="w-full border border-[var(--color-paper-deep)] bg-[var(--color-paper-bright)] px-2 py-1.5 text-[var(--color-ink)]"
                    >
                      <option value={6}>6 人 · 从严</option>
                      <option value={8}>8 人 · 旧制</option>
                      <option value={10}>10 人 · 扩招</option>
                    </select>
                    <span className="text-[11px] text-[var(--color-ink-muted)] leading-snug">控制三年一试常科录取人数</span>
                  </label>

                  <label className="action-card space-y-2">
                    <span className="font-serif font-semibold text-[var(--color-ink)]">恩科名额</span>
                    <select
                      value={p.enQuota ?? 4}
                      onChange={(e) => onCultureAction('keju_policy', undefined, undefined, { enQuota: Number(e.target.value) as 3 | 4 | 6 })}
                      className="w-full border border-[var(--color-paper-deep)] bg-[var(--color-paper-bright)] px-2 py-1.5 text-[var(--color-ink)]"
                    >
                      <option value={3}>3 人 · 精简</option>
                      <option value={4}>4 人 · 常额</option>
                      <option value={6}>6 人 · 广取</option>
                    </select>
                    <span className="text-[11px] text-[var(--color-ink-muted)] leading-snug">特开恩科单次录取寒门人数</span>
                  </label>

                  <label className="action-card space-y-2">
                    <span className="font-serif font-semibold text-[var(--color-ink)]">试士科目</span>
                    <select
                      value={p.examFocus}
                      onChange={(e) => onCultureAction('keju_policy', undefined, undefined, { examFocus: e.target.value as '经义' | '策论' | '实务' })}
                      className="w-full border border-[var(--color-paper-deep)] bg-[var(--color-paper-bright)] px-2 py-1.5 text-[var(--color-ink)]"
                    >
                      <option value="经义">经义</option>
                      <option value="策论">策论</option>
                      <option value="实务">实务</option>
                    </select>
                    <span className="text-[11px] text-[var(--color-ink-muted)] leading-snug">影响取士倾向与相关派系观感</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <label className="action-card flex-row items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={p.restrictYin}
                      onChange={(e) => onCultureAction('keju_policy', undefined, undefined, { restrictYin: e.target.checked })}
                      className="mt-0.5 accent-[var(--color-cinnabar)]"
                    />
                    <span className="space-y-0.5">
                      <span className="block font-serif font-semibold text-[var(--color-ink)]">限荫补</span>
                      <span className="block text-[11px] text-[var(--color-ink-muted)] leading-snug">收紧门阀荫补通道，抑豪强而扶正途</span>
                    </span>
                  </label>

                  <label className="action-card flex-row items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={p.regionalQuota}
                      onChange={(e) => onCultureAction('keju_policy', undefined, undefined, { regionalQuota: e.target.checked })}
                      className="mt-0.5 accent-[var(--color-cinnabar)]"
                    />
                    <span className="space-y-0.5">
                      <span className="block font-serif font-semibold text-[var(--color-ink)]">分道定额</span>
                      <span className="block text-[11px] text-[var(--color-ink-muted)] leading-snug">按道配额取士，均衡南北及边远士气</span>
                    </span>
                  </label>
                </div>
              </HallSection>

              <HallSection
                zone="action"
                title="特开恩科"
                subtitle="正科之外急补寒门才俊"
                className="lg:col-span-4 flex flex-col"
                bodyClassName="flex-1 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5 text-xs text-[var(--color-ink-soft)] leading-relaxed">
                  <div className="flex items-center justify-between border-b border-[rgba(31,28,24,0.1)] pb-2">
                    <span className="text-[var(--color-ink-muted)]">本次录取</span>
                    <span className="font-mono tabular-nums font-semibold text-[var(--color-ink)]">{p.enQuota ?? 4} 名寒门进士</span>
                  </div>
                  <div className="flex items-center justify-between border-b border-[rgba(31,28,24,0.1)] pb-2">
                    <span className="text-[var(--color-ink-muted)]">开科耗银</span>
                    <span className="font-mono tabular-nums font-semibold text-[var(--color-ink)]">60,000 两</span>
                  </div>
                  <p className="text-[11px] text-[var(--color-ink-muted)]">
                    一甲鼎甲免教习直入翰林院官员名录候缺；二三甲入庶吉士待诏。每季限开一次，清流欢欣而世家微词。
                  </p>
                </div>

                <button
                  type="button"
                  disabled={state.treasury < 60000 || enkeUsed}
                  onClick={() => onCultureAction('expand_keju')}
                  className="btn-base btn-primary btn-md w-full"
                >
                  {enkeUsed ? '特开恩科（本季已开）' : '特开恩科广取寒门进士'}
                </button>
              </HallSection>
            </div>

            {/* 三、功能区：翰林待诏教习散馆 & 冗员外放 */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <HallSection
                zone="action"
                title="翰林院庶吉士待诏"
                subtitle={`二甲教习一次、三甲两次，教习每次 10,000 两；${hanlinActive ? `当前翰林学士 ${hanlinHolder!.name} 在任指授` : '当前翰林学士空缺，教习成效减损'}`}
                right={
                  <span className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)]">
                    待诏 {waiting.length} 人
                  </span>
                }
                className="lg:col-span-8"
              >
                {waiting.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[var(--color-ink-muted)] border border-dashed border-[rgba(31,28,24,0.18)]">
                    馆中暂无待诏庶吉士。正科放榜或特开恩科后，二三甲进士将先入此待诏教习，散馆后方转入翰林院官员名录。
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                    {waiting.map((t) => {
                      const off = state.officials[t.id];
                      const need = off ? teachingRequiredFor(off) : 2;
                      const taught = off?.hanlinTeachCount ?? 0;
                      const tier = off?.kejuTier ?? t.kejuTier;
                      const canGraduate = need === 0 || taught >= need;
                      return (
                        <PersonCard
                          key={t.id}
                          layout="row"
                          compact
                          tone={canGraduate ? 'accent' : 'paper'}
                          portraitSrc={getUnassignedPortrait(off, 'hanlin_xueshi', '翰林院')}
                          portraitAlt={t.name}
                          name={
                            off ? (
                              <PersonNameLink state={state} name={t.name} preferredId={off.id} kind="official" inspectors={inspectors} />
                            ) : (
                              t.name
                            )
                          }
                          role={tier === '一甲' ? '翰林院翰林' : '翰林院庶吉士'}
                          status={
                            <span className={canGraduate ? 'text-[var(--color-jade)] font-semibold' : 'text-[var(--color-ochre)]'}>
                              {need === 0 ? '鼎甲免教习' : canGraduate ? '教习已满·可散馆' : `教习 ${taught}/${need}`}
                            </span>
                          }
                          meta={`${tier && t.kejuRank ? `${tier}·第${t.kejuRank}名 · ` : ''}${off ? originDetailLabel(off) : t.source}${off ? ` · ${getCandidatePinLabel(off, state)}` : ''} · ${FACTION_META[t.faction].name} · ${t.entryYear}年入馆`}
                          actions={
                            <>
                              {need > 0 && taught < need && (
                                <button
                                  type="button"
                                  onClick={() => onCultureAction('teach_hanlin', undefined, t.id)}
                                  className="btn-base btn-secondary btn-sm"
                                  title="10,000两，提才具与忠诚"
                                >
                                  教习 {taught}/{need}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onCultureAction('promote_hanlin', undefined, t.id)}
                                className={`btn-base btn-sm ${canGraduate ? 'btn-primary' : 'btn-accent'}`}
                                title={need === 0 ? '鼎甲免教习，可径行散馆' : taught >= need ? '教习已满，可散馆授官' : `须教习满${need}次`}
                              >
                                {canGraduate ? '散馆' : '拔擢'}
                              </button>
                            </>
                          }
                        />
                      );
                    })}
                  </div>
                )}
              </HallSection>

              <HallSection
                zone="action"
                title="冗员外放 · 县佐候缺"
                subtitle="疏通久候无缺的候补官僚"
                className="lg:col-span-4"
                bodyClassName="space-y-4"
              >
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between border-b border-[rgba(31,28,24,0.1)] pb-2">
                    <span className="text-[var(--color-ink-muted)]">可外放人数</span>
                    <span className="font-mono tabular-nums font-semibold text-[var(--color-ink)]">{sinecure.eligible} 人</span>
                  </div>
                  <div className="flex items-center justify-between border-b border-[rgba(31,28,24,0.1)] pb-2">
                    <span className="text-[var(--color-ink-muted)]">县佐余额</span>
                    <span className="font-mono tabular-nums font-semibold text-[var(--color-ink)]">{sinecure.capacity} 县</span>
                  </div>
                  <p className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed">
                    候补逾五年无缺者（鼎甲八年）可外放赴各县佐贰挂名；每县仅一员，系统随机分派，不支俸、不占缺。鼎甲日后可特旨起复，一生一次。
                  </p>
                </div>
                <button
                  type="button"
                  disabled={sinecure.eligible <= 0 || sinecure.capacity <= 0}
                  onClick={() => onCultureAction('settle_sinecure')}
                  className="btn-base btn-secondary btn-md w-full"
                >
                  {sinecure.capacity <= 0
                    ? '各县佐贰额已满'
                    : sinecure.eligible <= 0
                    ? '暂无久候无缺的候补'
                    : '办理冗员外放（每次至多四人）'}
                </button>
              </HallSection>
            </div>

            {/* 四、展示区：历科登科录与恩荫台账 */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <HallSection
                zone="display"
                title="历科登科录"
                subtitle="历次正科与恩科榜单存照"
                right={
                  <span className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)]">
                    共 {records.length} 科
                  </span>
                }
                className="lg:col-span-8"
              >
                {records.length === 0 ? (
                  <p className="text-xs text-[var(--color-ink-muted)] py-6 text-center">
                    尚无登科录。待首次正科放榜或特开恩科后，历科榜单将载录于此。
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                    {records.map((r) => (
                      <div key={r.id} className="text-xs text-[var(--color-ink-soft)] bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] p-3 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-serif font-semibold text-[var(--color-ink)]">
                            {r.year}年{r.kind} · 录 {r.quota} 人
                          </span>
                          <span className="text-[11px] text-[var(--color-ink-muted)]">
                            {r.commonerRatio >= 0.6 ? '寒门居多' : r.commonerRatio <= 0.2 ? '世胄为主' : '寒门与世胄相参'}
                          </span>
                        </div>
                        <div className="text-[11px]">{r.factionSummary} · {r.moodNote}</div>
                        <div className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed">
                          登第：{r.admitted.map((a) => a.rank && a.tier ? `${a.tier}·${a.name}` : a.name).join('、')}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </HallSection>

              <HallSection
                zone="display"
                title="恩荫名额台账"
                subtitle="按官阶核定年度资格，每年结算、不可自选人选"
                right={
                  <span className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)]">
                    {yinLedger.length} 员
                  </span>
                }
                className="lg:col-span-4"
              >
                {yinLedger.length === 0 ? (
                  <p className="text-xs text-[var(--color-ink-muted)] py-6 text-center">
                    当前暂无在册未尽的恩荫资格。
                  </p>
                ) : (
                  <div className="space-y-3">
                    <div className="divide-y divide-[rgba(31,28,24,0.08)] max-h-[240px] overflow-y-auto text-xs pr-1">
                      {yinLedger.slice(0, 16).map((r) => (
                        <div key={r.officialId + r.officeId} className="py-2 flex items-center justify-between gap-2 text-[var(--color-ink-soft)]">
                          <span className="truncate">{r.officialName} · {r.officeLabel}</span>
                          <span className="shrink-0 font-mono tabular-nums text-[11px] text-[var(--color-ink-muted)]">
                            年{r.usedThisYear}/{r.annualQuota} · 终身{r.lifetimeUsed}/{r.lifetimeCap}
                          </span>
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] text-[var(--color-ink-muted)] pt-2 border-t border-[rgba(31,28,24,0.1)] leading-relaxed">
                      恩荫按官阶与门第核定名额，世家、勋贵为基准，豪强减半，清流不开恩荫；难荫为死事恤典，不受名额所限。荫叙子弟量才送入翰林院或武英院，补阙视同科举三甲，教习散馆后方得任官。常规仅任地方，正四品任上连续两考列上等者，文由吏部、武由兵部奏报特旨入中央；武职另须立有战功，并按考课逐级升迁，不合常格暂署者加“权”字。
                    </p>
                  </div>
                )}
              </HallSection>
            </div>
          </div>
        );
      })()}

      {/* ===== 起居注（自「科举与起居注」独立拆出作为第二项二级菜单） ===== */}
      {subView === 'chronicle' && (() => {
        const categories = Array.from(new Set(state.chronicle.map((c) => c.category)));
        const pendingByTurn = new Map<number, (typeof state.chronicle)[number]>();
        state.chronicle.forEach((item) => {
          if (item.notable && !state.chronicleAnnals?.[item.turn] && !pendingByTurn.has(item.turn)) {
            pendingByTurn.set(item.turn, item);
          }
        });
        const pendingNotable = [...pendingByTurn.values()];
        const filteredChronicle = state.chronicle.filter((item) => {
          if (chronicleFilter === 'all') return true;
          if (chronicleFilter === 'notable') return Boolean(item.notable);
          if (chronicleFilter === 'pending') return Boolean(item.notable && !state.chronicleAnnals?.[item.turn]);
          return item.category === chronicleFilter;
        });
        const visibleChronicle = chronicleExpanded || chronicleFilter !== 'all'
          ? filteredChronicle
          : filteredChronicle.slice(0, 25);

        return (
          <div className="space-y-5">
            {/* 一、指标区：史馆概要 */}
            <HallSection
              zone="metrics"
              title="史馆概要"
              subtitle="先帝追尊庙谥与本朝起居注修撰概况"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <MetricCard
                  label="先帝追尊"
                  mono={false}
                  value={state.emperor.predecessorPosthumous ? `谥「${state.emperor.predecessorPosthumous}」` : '尚未定谥'}
                  note={
                    state.emperor.predecessorTemple
                      ? `庙号：${state.emperor.predecessorTemple}（登基首朝礼部拟谥，翰林驳议、门下复核后入宗庙大典）`
                      : '登基首朝礼部拟谥，翰林驳议、门下复核，定谥之后入宗庙大典。'
                  }
                />
                <MetricCard
                  label={<><Scroll className="w-3.5 h-3.5" />在册记事</>}
                  value={`${state.chronicle.length} 条`}
                  note={`涵盖 ${categories.length || 0} 类朝廷典章与军政大事。`}
                />
                <MetricCard
                  label="待定笔削"
                  value={`${pendingNotable.length} 条`}
                  valueClassName={pendingNotable.length > 0 ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-jade)]'}
                  note={
                    pendingNotable.length > 0
                      ? '重大记事可命史官「直书」或「讳书」，每回合条目仅可定一次。'
                      : '当前在册要事均已定笔削。'
                  }
                />
              </div>
            </HallSection>

            {/* 二、急报区：待笔削要事（仅在有待定笔削时置顶） */}
            {pendingNotable.length > 0 && (
              <HallSection
                zone="alert"
                title="待定笔削要事"
                subtitle="直书：士林称许、清流好感升、后世史评加分（世家不悦）；讳书：当事者得全、士林窃议、史笔有亏"
                right={
                  <span className="text-xs font-mono tabular-nums text-[var(--color-cinnabar)]">
                    待裁 {pendingNotable.length} 条
                  </span>
                }
              >
                <div className="divide-y divide-[rgba(31,28,24,0.1)] text-xs">
                  {pendingNotable.map((item) => (
                    <div key={`pending-${item.turn}-${item.category}`} className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--color-ink-muted)]">
                          <span className="font-mono tabular-nums">
                            {state.emperor.eraName}{formatYear(item.year)}{item.season}
                          </span>
                          <span>[{item.category}]</span>
                        </div>
                        <p className="text-[var(--color-ink)] font-medium leading-relaxed">{item.summary}</p>
                      </div>
                      <div className="shrink-0 flex items-center gap-2">
                        <button
                          type="button"
                          title="直书：士林称许、清流好感升、后世史评加分"
                          onClick={() => onCultureAction('chronicle_censure', '直书', String(item.turn))}
                          className="btn-base btn-secondary btn-sm border-[var(--color-jade)] text-[var(--color-jade)]"
                        >
                          直书
                        </button>
                        <button
                          type="button"
                          title="讳书：当事者得全、士林窃议、史笔有亏"
                          onClick={() => onCultureAction('chronicle_censure', '讳书', String(item.turn))}
                          className="btn-base btn-secondary btn-sm"
                        >
                          讳书
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </HallSection>
            )}

            {/* 三、展示区：本朝起居注 · 国史大事记 */}
            <HallSection
              zone="display"
              title="本朝起居注 · 国史大事记"
              icon={<Scroll className="w-4 h-4 text-[var(--color-ink-muted)]" />}
              subtitle="按年号时序备录朝政、人事、军情与谥议；可按门类筛选检阅"
              right={
                <span className="text-xs text-[var(--color-ink-muted)] font-mono tabular-nums">
                  显示 {visibleChronicle.length} / {filteredChronicle.length} 条
                </span>
              }
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-[rgba(31,28,24,0.1)]">
                  {[
                    { key: 'all', label: '全部' },
                    { key: 'notable', label: '仅看要事' },
                    ...(pendingNotable.length > 0 ? [{ key: 'pending', label: `待笔削 (${pendingNotable.length})` }] : []),
                    ...categories.map((cat) => ({ key: cat, label: cat })),
                  ].map((tab) => {
                    const active = chronicleFilter === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => {
                          if (!active) playSound('wood');
                          setChronicleFilter(tab.key);
                        }}
                        className={`btn-base btn-sm ${active ? 'btn-accent' : 'btn-secondary'}`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {visibleChronicle.length === 0 ? (
                  <p className="text-xs text-[var(--color-ink-muted)] py-8 text-center">
                    当前筛选下暂无起居注记录。
                  </p>
                ) : (
                  <div className="divide-y divide-[rgba(31,28,24,0.08)] max-h-[560px] overflow-y-auto text-xs pr-1">
                    {visibleChronicle.map((item, idx) => (
                      <div key={`${item.turn}-${idx}`} className="py-2.5 flex items-start gap-3">
                        <span className="font-mono tabular-nums text-[var(--color-ink-muted)] whitespace-nowrap shrink-0">
                          {state.emperor.eraName}{formatYear(item.year)}{item.season}
                        </span>
                        <span className="text-[var(--color-ink-muted)] shrink-0">[{item.category}]</span>
                        <span className={item.notable ? 'text-[var(--color-ink)] font-medium leading-relaxed' : 'text-[var(--color-ink-soft)] leading-relaxed'}>
                          {item.summary}
                        </span>
                        {item.notable && (
                          <span className="ml-auto shrink-0 flex gap-1.5">
                            {state.chronicleAnnals?.[item.turn] ? (
                              <span className="text-[11px] font-medium text-[var(--color-ink-muted)]">
                                {state.chronicleAnnals[item.turn]}
                              </span>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  title="直书：士林称许、清流好感升、后世史评加分"
                                  onClick={() => onCultureAction('chronicle_censure', '直书', String(item.turn))}
                                  className="btn-base btn-secondary btn-sm border-[var(--color-jade)] text-[var(--color-jade)]"
                                >
                                  直书
                                </button>
                                <button
                                  type="button"
                                  title="讳书：当事者得全、士林窃议、史笔有亏"
                                  onClick={() => onCultureAction('chronicle_censure', '讳书', String(item.turn))}
                                  className="btn-base btn-secondary btn-sm"
                                >
                                  讳书
                                </button>
                              </>
                            )}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {chronicleFilter === 'all' && filteredChronicle.length > 25 && (
                  <div className="pt-2 border-t border-[rgba(31,28,24,0.08)] text-center">
                    <button
                      type="button"
                      onClick={() => setChronicleExpanded((v) => !v)}
                      className="btn-base btn-ghost btn-sm"
                    >
                      {chronicleExpanded ? '收起至最近 25 条' : `展开全部 ${filteredChronicle.length} 条记事`}
                    </button>
                  </div>
                )}
              </div>
            </HallSection>
          </div>
        );
      })()}

      {/* ===== 翰林院官员名录：在册文职候补总名册（待诏散馆后入此，姓名可点卷宗） ===== */}
      {subView === 'hanlin' && (() => {
        const poolById = new Map((state.talentPool ?? []).map((t) => [t.id, t]));
        const isYinMilitary = (o: Official) => o.faction === 'xungui' || (o.military ?? 0) >= 55;
        const originOf = (o: Official): OfficialOrigin | null => {
          const origin = officialOrigin(o);
          if (origin === '翰林' || origin === '庶吉士') return origin;
          if (origin === '荫补') return isYinMilitary(o) ? null : '荫补';
          if (origin === '吏员') return clerkTrackOf(o) === '文' ? '吏员' : null;
          return null;
        };
        const groups: { key: OfficialOrigin; label: string; note: string }[] = [
          { key: '翰林', label: '翰林院翰林', note: '一甲出身 · 免教习 · 散馆后候缺' },
          { key: '庶吉士', label: '翰林院庶吉士', note: '二三甲出身 · 教习满散馆后候缺' },
          { key: '荫补', label: '荫补文官', note: '正途之外特例 · 武荫补另见武英院官员名录' },
          { key: '吏员', label: '县署文吏', note: '权署知县 · 考课合格后就地转正' },
        ];
        const ranked = Object.values(state.officials)
          .filter((o) => o.status === 'reserve' && !o.hanlinWaiting)
          .map((o) => ({ off: o, origin: originOf(o) }))
          .filter((x): x is { off: Official; origin: OfficialOrigin } => x.origin !== null);

        return (
          <HallSection
            zone="display"
            title="翰林院官员名录 · 在册文职候补"
            subtitle="未授实官的文职候补总名册；待诏庶吉士教习散馆后入此，姓名可点开卷宗"
            right={<span className="text-xs text-[var(--color-ink-soft)]">在册 {ranked.length} 人</span>}
          >
            {ranked.length === 0 ? (
              <p className="text-xs text-[var(--color-ink-muted)] leading-relaxed">
                目前无在册文职候补。科举放榜、恩荫入仕或贬谪起复后，候选人员将列入此册。
              </p>
            ) : (
              <div className="space-y-4">
                {groups.map((g) => {
                  const members = ranked
                    .filter((x) => x.origin === g.key)
                    .sort((a, b) =>
                      (poolById.get(a.off.id)?.kejuRank ?? 999) - (poolById.get(b.off.id)?.kejuRank ?? 999)
                      || (poolById.get(a.off.id)?.entryYear ?? 0) - (poolById.get(b.off.id)?.entryYear ?? 0)
                      || a.off.name.localeCompare(b.off.name)
                    );
                  if (members.length === 0) return null;
                  return (
                    <div key={g.key}>
                      <div className="text-xs font-semibold text-[var(--color-ink)] mb-1.5">
                        {g.label}（{members.length}人）
                        <span className="ml-2 font-normal text-[10px] text-[var(--color-ink-muted)]">{g.note}</span>
                      </div>
                      <div className="space-y-2">
                        {members.map(({ off }) => {
                          const entry = poolById.get(off.id);
                          const tier = off.kejuTier ?? entry?.kejuTier;
                          const meta = [
                            tier && entry?.kejuRank ? `${tier}·第${entry.kejuRank}名` : null,
                            originDetailLabel(off),
                            getCandidatePinLabel(off, state),
                            FACTION_META[off.faction].name,
                            entry?.entryYear ? `${entry.entryYear}年入仕` : null,
                          ].filter(Boolean).join(' · ');
                          return (
                            <PersonCard
                              key={off.id}
                              layout="row"
                              compact
                              tone="paper"
                              portraitSrc={getUnassignedPortrait(off, 'hanlin_xueshi', g.label)}
                              portraitAlt={off.name}
                              name={
                                <PersonNameLink
                                  state={state}
                                  name={off.name}
                                  preferredId={off.id}
                                  kind="official"
                                  inspectors={inspectors}
                                />
                              }
                              role={g.label}
                              meta={meta}
                            />
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </HallSection>
        );
      })()}

      {/* ===== 文教：刊经史 / 兴州县学 / 修国史，按道里远近定期 ===== */}
      {subView === 'wenjiao' && (() => {
        const active = (state.pendingProjects ?? []).filter((p) =>
          p.type === 'publish_classics' || p.type === 'found_school' || p.type === 'compile_history'
        );
        const deedList = [...(state.cultureDeeds ?? [])].reverse().slice(0, 12);
        const label = (t: string) => t === 'publish_classics' ? '刊经史颁州县学' : t === 'found_school' ? '兴州县学' : '修国史实录';
        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7">
              <HallSection
                zone="action"
                title="刊书修史兴学"
                icon={<BookOpen className="w-4 h-4 text-[var(--color-cinnabar)]" />}
                subtitle={`下令当季拨工料，按道里远近定期竣工后见效。主导官成色：${wenhuaOfficeLabel(state)} · 士林风向：${scholarMoodLabel(state)}`}
              >
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {([
                      ['publish_classics', '刊经史颁学', '刻板颁行州县学，士林向学、寒门得诵习之资', 2400],
                      ['found_school', '兴州县学', '增县学、固税基、开风化', 1800],
                      ['compile_history', '修国史实录', '据起居注笔削成书，藏于史馆', 3200],
                    ] as const).map(([t, title, desc, cost]) => {
                      const plan = cultureProjectPlan('jingji', t);
                      const seasonText = t === 'compile_history' ? '京畿·2季' : `${plan.distanceTier === '京畿' ? '京畿' : '按道远近'}·${plan.seasons}季封顶`;
                      return (
                        <div key={t} className="action-card space-y-2">
                          <div>
                            <div className="font-serif font-bold text-sm text-[var(--color-ink)]">{title}</div>
                            <div className="text-[11px] text-[var(--color-ink-soft)] mt-1 leading-snug">{desc}</div>
                            <div className="text-[10px] text-[var(--color-ink-muted)] mt-1.5 font-mono tabular-nums">
                              银 {(cost * ECONOMY_SCALE).toLocaleString()} 两 · 精 1 · {seasonText}
                            </div>
                          </div>
                          <select
                            defaultValue=""
                            onChange={(e) => {
                              const daoId = e.target.value;
                              if (daoId) onCultureAction(t, undefined, daoId);
                              e.target.value = '';
                            }}
                            className="w-full border border-[rgba(31,28,24,0.2)] bg-[var(--color-paper-bright)] px-2 py-1.5 text-[11px] text-[var(--color-ink)]"
                          >
                            <option value="">择道兴办…</option>
                            {Object.values(state.daos).map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.name}（{cultureProjectPlan(d.id, t).distanceTier}·{cultureProjectPlan(d.id, t).seasons}季）
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                  {active.length > 0 && (
                    <div className="border border-[var(--color-ochre)]/60 bg-[var(--color-paper)] px-3.5 py-2.5 text-[11px] text-[var(--color-ink-soft)] space-y-1">
                      <div className="font-semibold text-[var(--color-ink)]">在办文教工程（竣工季末见效）</div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1">
                        {active.map((p) => (
                          <span key={p.id}>
                            {state.daos[p.daoId]?.name} · {label(p.type)} · {p.distanceTier ?? ''} {p.seasons ?? ''}季 · 第{p.dueTurn}季告成
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </HallSection>
            </div>
            <div className="lg:col-span-5">
              <HallSection
                zone="display"
                title="文教实绩"
                right={<span className="text-xs text-[var(--color-ink-muted)] font-mono tabular-nums">最近 {deedList.length} 条</span>}
              >
                {deedList.length === 0 ? (
                  <div className="text-xs text-[var(--color-ink-muted)]">尚无文教办理记录。</div>
                ) : (
                  <div className="divide-y divide-[rgba(31,28,24,0.08)] text-xs text-[var(--color-ink-soft)] max-h-[360px] overflow-y-auto">
                    {deedList.map((d, i) => (
                      <div key={i} className="py-2">
                        <span className="text-[var(--color-ink-muted)] font-mono tabular-nums">{d.year}年 · </span>{d.detail}
                      </div>
                    ))}
                  </div>
                )}
              </HallSection>
            </div>
          </div>
        );
      })()}

      {/* ===== 礼乐典仪：祭祀规格 / 朝会仪轨 / 服色车舆，三档国策 ===== */}
      {subView === 'ritual' && (() => {
        const p = getRitualPolicy(state);
        const ranks = ['简', '中', '隆'] as const;
        const rows = [
          ['sacrifice', '祭祀规格', '隆盛则宗室勋贵称善、糜费府库；简素则清流谓其近古，世家讥其失仪。'],
          ['courtRitual', '朝会仪轨', '严整朝仪肃清班列，宽简则君臣相亲而体统稍弛。'],
          ['dressCode', '服色车舆', '隆盛辨等威、彰显门第；简素节用而贵贱之别渐泯。'],
        ] as const;
        return (
          <HallSection
            zone="action"
            title="礼乐典仪 · 定礼正纲"
            icon={<Landmark className="w-4 h-4 text-[var(--color-cinnabar)]" />}
            subtitle="祭祀、朝仪、服色三者各有奢俭，更定则士林风气、宗室与各方派系好感随之而动。每更一项耗银 24,000 两。"
          >
            <div className="space-y-3">
              {rows.map(([key, title, desc]) => (
                <div key={key} className="action-card">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-serif font-bold text-sm text-[var(--color-ink)]">{title}</span>
                    <div className="seg-control">
                      {ranks.map((r) => (
                        <button
                          key={r}
                          type="button"
                          disabled={p[key] === r}
                          onClick={() => onCultureAction('ritual_policy', undefined, undefined, { [key]: r })}
                          className={`seg-option ${p[key] === r ? 'seg-option-active' : ''}`}
                        >
                          {r === '简' ? '简素' : r === '中' ? '旧制' : '隆盛'}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="text-[11px] text-[var(--color-ink-soft)] mt-2 leading-relaxed">{desc}</div>
                </div>
              ))}
            </div>
          </HallSection>
        );
      })()}

      {/* ===== 辅臣录：善谥重臣档案（生平 + 御评 + 官职立绘） ===== */}
      {subView === 'starchives' && (
        <HallSection
          zone="display"
          title="《辅臣录》· 名臣谥议"
          icon={<ScrollText className="w-4 h-4 text-[var(--color-jade)]" />}
          subtitle="录曾任正三品以上、终身无过而卒之臣，并为国捐躯之武将，不论品级一并入录。礼部拟谥、翰林驳议、门下复核，三谥御择其一。"
          right={
            onGoHall && (
              <button type="button" onClick={() => onGoHall('xuanzheng')} className="btn-base btn-accent btn-sm">
                赴宣政殿处理待议谥折 ›
              </button>
            )
          }
        >
          {(() => {
            const entries = state.starchives ?? [];
            if (entries.length === 0) {
              return (
                <div className="text-center py-12 text-sm text-[var(--color-ink-muted)]">
                  尚无名臣入录。正三品以上之臣无过而卒，或武将战死疆场，礼部将奏请议谥。
                </div>
              );
            }
            const martyrs = sortArchivesByDeath(entries.filter((e) => e.diedInBattle || e.finalTier === '通谥'));
            const civil = sortArchivesByDeath(entries.filter((e) => !(e.diedInBattle || e.finalTier === '通谥') && !e.isMartial));
            const martial = sortArchivesByDeath(entries.filter((e) => !(e.diedInBattle || e.finalTier === '通谥') && e.isMartial));
            const groups = [
              { label: '文臣', entries: civil },
              { label: '武臣', entries: martial },
              { label: '忠烈', entries: martyrs },
            ];
            return (
              <div className="space-y-5 max-h-[600px] overflow-y-auto pr-1">
                {groups.map((g) => g.entries.length > 0 && (
                  <div key={g.label}>
                    <div className="text-xs font-semibold text-[var(--color-ink)] mb-2">
                      {g.label}（{g.entries.length}人）
                    </div>
                    <div className="space-y-2">
                      {g.entries.map((entry) => (
                        <ArchiveCard key={`${entry.officialId}-${archiveDeathTurn(entry)}`} state={state} entry={entry} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </HallSection>
      )}

      {/* ===== 佞臣录：恶谥奸臣独立存档（不入辅臣录） ===== */}
      {subView === 'shame' && (
        <HallSection
          zone="display"
          title="《佞臣录》· 恶谥别存"
          icon={<Library className="w-4 h-4 text-[var(--color-cinnabar)]" />}
          subtitle="因罪伏法、或犯罪削职后身死，且经弹劾查实者得恶谥，别为一编，不入《辅臣录》，所以昭炯戒。"
        >
          {(() => {
            const entries = state.shameArchives ?? [];
            if (entries.length === 0) {
              return (
                <div className="text-center py-12 text-sm text-[var(--color-ink-muted)]">
                  幸无奸臣入册。若大臣罪状查实、伏法或削职后身死，礼部将议恶谥，别录于此。
                </div>
              );
            }
            const groups = [
              { label: '文臣', entries: sortArchivesByDeath(entries.filter((e) => !e.isMartial)) },
              { label: '武臣', entries: sortArchivesByDeath(entries.filter((e) => e.isMartial)) },
            ];
            return (
              <div className="space-y-5 max-h-[600px] overflow-y-auto pr-1">
                {groups.map((g) => g.entries.length > 0 && (
                  <div key={g.label}>
                    <div className="text-xs font-semibold text-[var(--color-cinnabar)] mb-2">
                      {g.label}（{g.entries.length}人）
                    </div>
                    <div className="space-y-2">
                      {g.entries.map((entry) => (
                        <ArchiveCard key={`${entry.officialId}-${archiveDeathTurn(entry)}`} state={state} entry={entry} shame />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </HallSection>
      )}

      {/* ===== 三公优礼：太尉/司徒/司空荣养虚衔 ===== */}
      {subView === 'sangong' && (
        <HallSection
          zone="display"
          title="三公优礼 · 优礼不预政"
          icon={<Crown className="w-4 h-4 text-[var(--color-cinnabar)]" />}
          subtitle="太尉、司徒、司空为荣誉虚衔，唯二品可升：太尉限武（枢密使），司徒、司空限文（尚书令/中书令/侍中）；同知枢密院事不授。每季俸禄 8,000两/人，国难可起复，三席不必配齐。"
          right={
            onGoHall && (
              <button type="button" onClick={() => onGoHall('xuanzheng')} className="btn-base btn-secondary btn-sm">
                赴宣政殿议荣养/起复 ›
              </button>
            )
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(['太尉', '司徒', '司空'] as const).map((title) => {
              const rec = (state.sangong ?? []).find((r) => r.title === title);
              const holder = rec ? state.officials[rec.officialId] : null;
              return (
                <PersonCard
                  key={title}
                  layout="card"
                  portraitSize="md"
                  tone={rec ? 'accent' : 'muted'}
                  portraitSrc={getSangongPortrait(title)}
                  portraitAlt={title}
                  portraitMuted={!rec}
                  name={
                    rec ? (
                      <PersonNameLink state={state} name={rec.name} preferredId={rec.officialId} kind="official" inspectors={inspectors} showArchiveIcon />
                    ) : (
                      <span className="text-[var(--color-ink-muted)]">虚位以待</span>
                    )
                  }
                  role={<span className="font-serif font-semibold text-[var(--color-cinnabar)]">{title}</span>}
                  status={
                    rec ? (
                      <span className={rec.restoredTurn ? 'text-[var(--color-cinnabar)] font-medium' : 'text-[var(--color-ink-muted)]'}>
                        {rec.restoredTurn ? `第${rec.restoredTurn}季起复` : `荣养第${state.turn - rec.promotedTurn}季`}
                      </span>
                    ) : (
                      <span className="text-[var(--color-ink-muted)]">空缺</span>
                    )
                  }
                  meta={rec ? `${FACTION_META[rec.faction]?.name ?? '该派'} · 原${rec.formerOfficeLabel}` : undefined}
                  details={
                    rec ? (
                      <div>忠诚：{holder ? getQualitativeLoyalty(holder.loyalty, holder.intelLevel) : '—'}</div>
                    ) : (
                      <div className="text-[var(--color-ink-muted)]">此席空缺。可于宣政殿/官员卷宗对合资格重臣发起荣养奏请。</div>
                    )
                  }
                />
              );
            })}
          </div>
        </HallSection>
      )}

      {/* ===== 散官荣养录 ===== */}
      {subView === 'honorary' && (() => {
        const roster = honoraryRosterActive(state);
        const groups: Array<{ tier: string; label: string; ranks: string[] }> = [
          { tier: 'senior', label: '上散官 · 从二品（文）', ranks: ['光禄大夫'] },
          { tier: 'upper', label: '中散官 · 三品（文武）', ranks: ['金紫光禄大夫', '冠军大将军'] },
          { tier: 'middle', label: '下散官 · 四品（文武）', ranks: ['中散大夫', '折冲都尉'] },
        ];
        return (
          <HallSection
            zone="display"
            title="散官荣养录 · 尊位夺权"
            icon={<Crown className="w-4 h-4 text-[var(--color-cinnabar)]" />}
            subtitle="散官虚衔优禄不预政：从二品、正三品、正四品合例重臣可优礼荣养，夺其实权而存恩礼；所遗职事另择贤能。有合例空阙时，可主动起复，代价逐次递增。从四品转运使、殿前司皇族世掌不在此列。"
          >
            {roster.length === 0 ? (
              <div className="text-xs text-[var(--color-ink-soft)]">散官册空。可于合例重臣卷宗或宣政殿发起优礼荣养。</div>
            ) : (
              <div className="space-y-5">
                {groups.map((g) => {
                  const members = roster.filter((r) => g.ranks.includes(r.rank));
                  return (
                    <div key={g.tier}>
                      <div className="text-xs font-semibold text-[var(--color-cinnabar)] mb-2">{g.label}</div>
                      {members.length === 0 ? (
                        <div className="text-[11px] text-[var(--color-ink-muted)]">此档暂无在册。</div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                          {members.map((r) => {
                            const holder = state.officials[r.officialId];
                            const vac = onRestoreHonorary ? honoraryRestoreVacancies(state, r.officialId) : [];
                            return (
                              <PersonCard
                                key={r.officialId}
                                layout="card"
                                portraitSize="sm"
                                tone="accent"
                                portraitSrc={getHonoraryPortrait(r.line)}
                                portraitAlt={r.name}
                                name={<PersonNameLink state={state} name={r.name} preferredId={r.officialId} kind="official" inspectors={inspectors} />}
                                role={<span className="font-serif font-semibold text-[var(--color-cinnabar)]">{r.rank}</span>}
                                status={<span className="text-[var(--color-ink-muted)]">荣养第{state.turn - r.promotedTurn}季</span>}
                                meta={`${FACTION_META[r.faction]?.name ?? '该派'} · 原${r.formerOfficeLabel}`}
                                details={
                                  <div className="space-y-1">
                                    <div>忠诚：{holder ? getQualitativeLoyalty(holder.loyalty, holder.intelLevel) : '—'}</div>
                                    <div>已起复 {(state.honoraryRestoreCounts?.[r.officialId] ?? 0)} 次</div>
                                    {onRestoreHonorary && (
                                      <div className="text-[var(--color-ink-soft)]">
                                        {vac.length === 0 ? '暂无合例空阙可起复。' : `现有${vac.length}处合例空阙，可起复。`}
                                      </div>
                                    )}
                                  </div>
                                }
                                actions={
                                  onRestoreHonorary && vac.length > 0 ? (
                                    <select
                                      aria-label={`起复${r.name}`}
                                      defaultValue=""
                                      onChange={(e) => {
                                        const oid = e.target.value;
                                        if (oid) onRestoreHonorary(r.officialId, oid);
                                        e.currentTarget.value = '';
                                      }}
                                      className="btn-base btn-secondary btn-sm"
                                    >
                                      <option value="">有阙起复 ›</option>
                                      {vac.map((v) => (
                                        <option key={v.officeId} value={v.officeId}>{v.label}</option>
                                      ))}
                                    </select>
                                  ) : undefined
                                }
                              />
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </HallSection>
        );
      })()}

      {/* ===== 翰林院待制（文）：无过腾阙与贬后降品，各录上限 5 ===== */}
      {subView === 'hanlin' && (() => {
        const civilDaizhi = daizhiList(state, 'civil');
        return (
        <HallSection
          zone="action"
          title="翰林院待制"
          icon={<UserRound className="w-4 h-4 text-[var(--color-cinnabar)]" />}
          subtitle={`原任文职的无过腾阙者，或考课下下/议罪贬官而无合例下位阙者，降一等入「${HANLIN_DAIZHI_TITLE}」候缺，不占实职。无过腾阙者遇同级阙优先起补，贬后降品者次之；品级随原任官（贬后者按降后品），俸禄按品级五成。`}
          right={
            <span className="text-xs text-[var(--color-ink-muted)] font-mono tabular-nums">
              在录 {civilDaizhi.length} / {DAIZHI_CAP} 人 · 候缺满 {DAIZHI_WAIT_SEASONS} 季改授
            </span>
          }
        >
          {civilDaizhi.length === 0 ? (
            <div className="text-xs text-[var(--color-ink-muted)] border border-dashed border-[rgba(31,28,24,0.18)] p-6 text-center">
              院中暂无待制。原任文职无过腾阙、或贬官而无合例下位阙时，依制入录。
            </div>
          ) : (
            <div className="space-y-3">
              {civilDaizhi.map((off) => {
                const vacancies = daizhiVacantOffices(state, off);
                const chosen = selectedDaizhiOffice[off.id] ?? vacancies.find((v) => v.sameTier)?.officeId ?? vacancies[0]?.officeId ?? '';
                const waited = state.turn - (off.displacedTurn ?? state.turn);
                const formerLabel = off.displacedFromOfficeId ? getOfficeMeta(off.displacedFromOfficeId, state).label : '—';
                const demoted = isDemotedDaizhi(off);
                return (
                  <PersonCard
                    key={off.id}
                    layout="row"
                    tone="paper"
                    portraitSrc={getDaizhiPortrait(off.displacedFromOfficeId, formerLabel)}
                    portraitAlt={off.name}
                    name={
                      <PersonNameLink state={state} name={off.name} preferredId={off.id} kind="official" inspectors={inspectors} showArchiveIcon />
                    }
                    role={<span className="text-[var(--color-cinnabar)]">{HANLIN_DAIZHI_TITLE}{demoted ? '（贬后）' : ''}</span>}
                    status={
                      <span className={waited >= DAIZHI_WAIT_SEASONS - 2 ? 'text-[var(--color-cinnabar)] font-medium' : 'text-[var(--color-ink-muted)]'}>
                        候缺 {waited} 季{waited >= DAIZHI_WAIT_SEASONS - 2 ? ' · 将满改授之期' : ''}
                      </span>
                    }
                    meta={`${FACTION_META[off.faction]?.name ?? '该派'} · ${demoted ? '贬自' : '原任'} ${formerLabel} · ${getCandidatePinLabel(off, state)} · 第${off.displacedTurn}季入录`}
                    details={`治才 ${getQualitativeStat(off.admin, off.intelLevel)} · 武略 ${getQualitativeStat(off.military, off.intelLevel)} · 声望 ${getQualitativeStat(off.prestige, off.intelLevel)} · 忠诚 ${getQualitativeLoyalty(off.loyalty, off.intelLevel)}`}
                    actionsClassName="sm:max-w-[380px]"
                    actions={
                      <>
                        <select
                          value={chosen}
                          onChange={(e) => setSelectedDaizhiOffice((prev) => ({ ...prev, [off.id]: e.target.value }))}
                          className="text-xs bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.2)] px-2.5 py-1.5 max-w-[14rem]"
                        >
                          {vacancies.length === 0 && <option value="">暂无相当空缺</option>}
                          {vacancies.map((v) => (
                            <option key={v.officeId} value={v.officeId}>
                              {v.label}{v.sameTier ? '（同级）' : ''}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={!chosen || !onAppointDaizhi}
                          onClick={() => chosen && onAppointDaizhi?.(off.id, chosen)}
                          className="btn-base btn-primary btn-sm"
                        >
                          起补视事
                        </button>
                      </>
                    }
                  />
                );
              })}
            </div>
          )}
        </HallSection>
        );
      })()}
      </section>
    </div>
  );
};
