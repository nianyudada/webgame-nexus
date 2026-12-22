import { formatYear } from '../../core/utils/chrono';
import React, { useEffect, useState } from 'react';
import { GraduationCap, Scroll, Library, ScrollText, Crown, BookOpen, Landmark, UserRound } from 'lucide-react';
import { FACTION_META, SEASONS, getQualitativeLoyalty, getQualitativeStat } from '../../core/data/staticData';
import { getSanshiPortrait, getOfficePortrait, getOfficialDossierPortrait, getUnassignedPortrait, getHonoraryPortrait, getDaizhiPortrait } from '../../core/data/portraits';
import { PersonCard, PresidingOfficeCard } from '../PersonCard';
import { GameState, MinisterShiyiEntry, Official } from '../../core/types/game';
import { CultureActionId, CulturePolicyPatch, getOfficeMeta } from '../../core/engine/simulation';
import { turnActionUsed } from '../../core/engine/turnScope';
import { DAIZHI_TITLE, DAIZHI_CAP, DAIZHI_WAIT_SEASONS, daizhiList, daizhiVacantOffices, isDemotedDaizhi } from '../../core/engine/daizhiSystem';
import { honoraryRosterActive, honoraryRestoreVacancies } from '../../core/engine/honoraryRankSystem';
import { sinecureAvailability } from '../../core/engine/sinecureSystem';
import { ECONOMY_SCALE } from '../../core/engine/economyScale';
import { PersonNameLink } from '../PersonNameLink';
import { HallSection } from '../HallSection';
import {
  cultureProjectPlan, getRitualPolicy, scholarMoodLabel, wenhuaOfficeLabel,
} from '../../core/engine/cultureSystem';
import { teachingRequiredFor, originDetailLabel, officialOrigin, clerkTrackOf, getCandidatePinLabel, OfficialOrigin } from '../../core/engine/officialOrigin';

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
  /** 崇文殿待制：指定待制与空缺起补 */
  onAppointDaizhi?: (officialId: string, officeId: string) => void;
  /** v2.7 散官荣养：有阙时玩家主动起复 */
  onRestoreHonorary?: (officialId: string, officeId: string) => void;
  /** 2026-12-03：跨殿跳转——起复/议谥实际操作在宣政殿奏折里 */
  onGoHall?: (hall: 'xuanzheng') => void;
  /** 左侧二级悬浮菜单点击直达（focus token 触发，不改 GameState） */
  focusView?: string | null;
  focusToken?: number;
  onSubViewChange?: (view: string) => void;
}

type WenhuaSubView = 'rites' | 'wenjiao' | 'ritual' | 'starchives' | 'shame' | 'sanshi' | 'honorary' | 'daizhi' | 'hanlin';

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
  const libuHolder = state.centralOffices.libu_rites.holderId
    ? state.officials[state.centralOffices.libu_rites.holderId]
    : null;

  // v2.9：文举第9季（turn%12===9）放榜，按相位算倒计时，开局首次亦准
  const nextKejuIn = (9 - (state.turn % 12) + 12) % 12 || 12;

  const viewMeta: Record<WenhuaSubView, { heading: string; subtitle: string }> = {
    rites: { heading: '科举与起居注', subtitle: '取士国策 · 登科恩荫 · 本朝国史 · 先帝追尊' },
    hanlin: { heading: '翰林院官员池', subtitle: '在册文职候补总名册' },
    wenjiao: { heading: '刊书修史兴学', subtitle: '文教工程 · 历年实绩' },
    ritual: { heading: '礼乐典仪', subtitle: '祭祀规格 · 朝会仪轨 · 服色车舆' },
    starchives: { heading: '辅臣录', subtitle: '名臣善谥 · 忠烈入录' },
    shame: { heading: '佞臣录', subtitle: '恶谥别存 · 昭兹炯戒' },
    sanshi: { heading: '三公优礼', subtitle: '太尉 · 司徒 · 司空' },
    honorary: { heading: '散官荣养录', subtitle: '虚衔优禄 · 有阙起复' },
    daizhi: { heading: '待制录', subtitle: '候缺待制 · 起补视事' },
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
        const yinLedger = (state.yinLedger ?? []).filter((r) => r.lifetimeUsed < r.lifetimeCap);
        const sinecure = sinecureAvailability(state);

        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* 左栏：功能区（科举与翰林拔擢） + 展示区（登科录与恩荫台账） */}
              <div className="lg:col-span-5 space-y-5">
                <HallSection
                  zone="action"
                  title="科举取士与入仕格局"
                  icon={<GraduationCap className="w-4 h-4 text-[var(--color-cinnabar)]" />}
                  right={
                    <span className="text-xs text-[var(--color-ink-muted)] font-mono tabular-nums">
                      距下科 {nextKejuIn} 季
                    </span>
                  }
                >
                  <div className="space-y-4">
                    <div className="text-xs text-[var(--color-ink-soft)] space-y-1.5 leading-relaxed">
                      <p>崇文殿按制三年一试（每十二回合自动开科）。</p>
                      <p>
                        当前礼部尚书出身 <strong>{libuHolder ? FACTION_META[libuHolder.faction].name : '空缺'}</strong>：
                        {libuHolder?.faction === 'shijia'
                          ? '世家掌礼部，科举与荫补多向门阀子弟倾斜。'
                          : '清流掌礼部，寒门正途畅通，可逐年稀释世家仕途垄断。'}
                      </p>
                    </div>

                    <div className="action-card space-y-2">
                      <div className="text-xs font-semibold text-[var(--color-ink)]">取士国策（下一科生效）</div>
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <label className="flex items-center gap-1.5 text-[var(--color-ink-soft)]">
                          正科
                          <select
                            value={p.quota}
                            onChange={(e) => onCultureAction('keju_policy', undefined, undefined, { quota: Number(e.target.value) as 6 | 8 | 10 })}
                            className="border border-[var(--color-paper-deep)] bg-[var(--color-paper-bright)] px-1.5 py-0.5 text-[var(--color-ink)]"
                          >
                            <option value={6}>6 · 从严</option>
                            <option value={8}>8 · 旧制</option>
                            <option value={10}>10 · 扩招</option>
                          </select>
                        </label>
                        <label className="flex items-center gap-1.5 text-[var(--color-ink-soft)]">
                          恩科
                          <select
                            value={p.enQuota ?? 4}
                            onChange={(e) => onCultureAction('keju_policy', undefined, undefined, { enQuota: Number(e.target.value) as 3 | 4 | 6 })}
                            className="border border-[var(--color-paper-deep)] bg-[var(--color-paper-bright)] px-1.5 py-0.5 text-[var(--color-ink)]"
                          >
                            <option value={3}>3 · 精简</option>
                            <option value={4}>4 · 常额</option>
                            <option value={6}>6 · 广取</option>
                          </select>
                        </label>
                        <label className="flex items-center gap-1.5 text-[var(--color-ink-soft)]">
                          科目
                          <select
                            value={p.examFocus}
                            onChange={(e) => onCultureAction('keju_policy', undefined, undefined, { examFocus: e.target.value as '经义' | '策论' | '实务' })}
                            className="border border-[var(--color-paper-deep)] bg-[var(--color-paper-bright)] px-1.5 py-0.5 text-[var(--color-ink)]"
                          >
                            <option value="经义">经义</option>
                            <option value="策论">策论</option>
                            <option value="实务">实务</option>
                          </select>
                        </label>
                        <label className="flex items-center gap-1.5 text-[var(--color-ink-soft)] cursor-pointer">
                          <input type="checkbox" checked={p.restrictYin} onChange={(e) => onCultureAction('keju_policy', undefined, undefined, { restrictYin: e.target.checked })} className="accent-[var(--color-cinnabar)]" />
                          限荫补
                        </label>
                        <label className="flex items-center gap-1.5 text-[var(--color-ink-soft)] cursor-pointer">
                          <input type="checkbox" checked={p.regionalQuota} onChange={(e) => onCultureAction('keju_policy', undefined, undefined, { regionalQuota: e.target.checked })} className="accent-[var(--color-cinnabar)]" />
                          分道定额
                        </label>
                      </div>
                      <div className="text-[10px] text-[var(--color-ink-muted)]">每变更一项耗银 16,000两，并引起相应派系好感波动。</div>
                    </div>

                    <button
                      type="button"
                      disabled={state.treasury < 60000 || turnActionUsed(state, 'expand_keju')}
                      onClick={() => onCultureAction('expand_keju')}
                      className="btn-base btn-primary btn-md w-full"
                    >
                      {turnActionUsed(state, 'expand_keju') ? '特开恩科（本季已开）' : '特开恩科广取寒门进士（60,000两）'}
                    </button>

                    {waiting.length > 0 && (
                      <div className="pt-3 border-t border-[rgba(31,28,24,0.12)]">
                        <div className="text-xs font-medium text-[var(--color-ink)] mb-2">
                          翰林院庶吉士待诏（{waiting.length}人 · 二甲教习一次、三甲两次，散馆后方入翰林院官员池）
                        </div>
                        <div className="space-y-2 max-h-60 overflow-y-auto pr-0.5">
                          {waiting.map((t) => {
                            const off = state.officials[t.id];
                            const need = off ? teachingRequiredFor(off) : 2;
                            const taught = off?.hanlinTeachCount ?? 0;
                            const tier = off?.kejuTier ?? t.kejuTier;
                            return (
                              <PersonCard
                                key={t.id}
                                layout="row"
                                compact
                                tone="paper"
                                portraitSrc={getUnassignedPortrait(off, 'hanlin_xueshi', '翰林院')}
                                portraitAlt={t.name}
                                name={t.name}
                                role={tier === '一甲' ? '翰林院翰林' : '翰林院庶吉士'}
                                meta={`${tier ? `${tier}·第${t.kejuRank}名 · ` : ''}${off ? originDetailLabel(off) : t.source}${off ? ` · ${getCandidatePinLabel(off, state)}` : ''} · ${FACTION_META[t.faction].name} · ${t.entryYear}年入馆`}
                                actions={
                                  <>
                                    {need > 0 && taught < need && (
                                      <button
                                        type="button"
                                        onClick={() => onCultureAction('teach_hanlin', undefined, t.id)}
                                        className="btn-base btn-secondary btn-sm"
                                        title="10,000两，提才具与忠诚"
                                      >
                                        教习{taught ? ` ${taught}/${need}` : ` 0/${need}`}
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => onCultureAction('promote_hanlin', undefined, t.id)}
                                      className="btn-base btn-accent btn-sm"
                                      title={need === 0 ? '鼎甲免教习，可径行散馆' : taught >= need ? '教习已满，可散馆授官' : `须教习满${need}次`}
                                    >
                                      {need === 0 ? '散馆' : taught >= need ? '散馆' : '拔擢'}
                                    </button>
                                  </>
                                }
                              />
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="pt-3 border-t border-[rgba(31,28,24,0.12)]">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="text-xs font-medium text-[var(--color-ink)]">
                          冗员外放 · 久候无缺者赴县佐候缺
                        </div>
                        <div className="text-[10px] text-[var(--color-ink-muted)]">
                          可放 {sinecure.eligible} 人 · 余额 {sinecure.capacity} 县
                        </div>
                      </div>
                      <div className="text-[10px] text-[var(--color-ink-muted)] mb-2">
                        候补逾五年无缺者（鼎甲八年）可外放；每县仅一员，系统随机分派，不支俸、不占缺。鼎甲日后可特旨起复，一生一次。
                      </div>
                      <button
                        type="button"
                        disabled={sinecure.eligible <= 0 || sinecure.capacity <= 0}
                        onClick={() => onCultureAction('settle_sinecure')}
                        className="btn-base btn-secondary btn-sm w-full"
                      >
                        {sinecure.capacity <= 0
                          ? '各县佐贰额已满'
                          : sinecure.eligible <= 0
                          ? '暂无久候无缺的候补'
                          : '办理冗员外放（每次至多四人）'}
                      </button>
                    </div>
                  </div>
                </HallSection>

                {(records.length > 0 || yinLedger.length > 0) && (
                  <HallSection
                    zone="display"
                    title="历科登科录与恩荫台账"
                    subtitle="常驻榜单与按官阶核定的年度恩荫资格"
                  >
                    <div className="space-y-4">
                      {records.length > 0 && (
                        <div>
                          <div className="text-xs font-semibold text-[var(--color-ink)] mb-1.5">历科登科录（{records.length}科）</div>
                          <div className="space-y-1.5 max-h-40 overflow-y-auto">
                            {records.slice(0, 8).map((r) => (
                              <div key={r.id} className="text-[11px] text-[var(--color-ink-soft)] bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)] p-2">
                                <div className="font-medium text-[var(--color-ink)]">
                                  {r.year}年{r.kind} · 录{r.quota}人 · {r.commonerRatio >= 0.6 ? '寒门居多' : r.commonerRatio <= 0.2 ? '世胄为主' : '寒门与世胄相参'}
                                </div>
                                <div>{r.factionSummary} · {r.moodNote}</div>
                                <div className="text-[10px] text-[var(--color-ink-muted)]">登第：{r.admitted.map((a) => a.rank && a.tier ? `${a.tier}·${a.name}` : a.name).join('、')}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {yinLedger.length > 0 && (
                        <div className={records.length > 0 ? 'pt-3 border-t border-[rgba(31,28,24,0.12)]' : ''}>
                          <div className="text-xs font-semibold text-[var(--color-ink)] mb-1.5">
                            恩荫名额台账（{yinLedger.length}员有资格 · 每年结算 · 不可自选人选）
                          </div>
                          <div className="space-y-1 max-h-32 overflow-y-auto text-[11px] text-[var(--color-ink-soft)]">
                            {yinLedger.slice(0, 12).map((r) => (
                              <div key={r.officialId + r.officeId} className="flex justify-between gap-2">
                                <span className="truncate">{r.officialName}·{r.officeLabel}</span>
                                <span className="shrink-0 font-mono tabular-nums text-[var(--color-ink-muted)]">
                                  年{r.usedThisYear}/{r.annualQuota} · 终身{r.lifetimeUsed}/{r.lifetimeCap}
                                </span>
                              </div>
                            ))}
                          </div>
                          <div className="text-[10px] text-[var(--color-ink-muted)] mt-1.5 leading-relaxed">
                            文职恩荫出身止于道级文主官，不得径升中央；连两考列上上者，由吏部另奏特旨拔擢。武职恩荫出身止于府州军武职，立有战功者可特旨升道级；不合常格暂署者加“权”字。
                          </div>
                        </div>
                      )}
                    </div>
                  </HallSection>
                )}
              </div>

              {/* 右栏：展示区（先帝追尊 + 本朝起居注） */}
              <div className="lg:col-span-7 space-y-5">
                <HallSection
                  zone="display"
                  title="先帝追尊"
                  subtitle="登基首朝礼部拟谥，翰林驳议、门下复核，定谥之后入宗庙大典"
                >
                  <div className="text-xs text-[var(--color-ink-soft)]">
                    先帝谥号：<strong className="font-serif text-sm text-[var(--color-ink)]">{state.emperor.predecessorPosthumous ?? '未定'}</strong>
                    {state.emperor.predecessorTemple && (
                      <span className="ml-3">庙号：<strong className="font-serif text-sm text-[var(--color-ink)]">{state.emperor.predecessorTemple}</strong></span>
                    )}
                  </div>
                </HallSection>

                <HallSection
                  zone="display"
                  title="本朝起居注 · 国史大事记"
                  icon={<Scroll className="w-4 h-4 text-[var(--color-ink-muted)]" />}
                  right={
                    <span className="text-xs text-[var(--color-ink-muted)] font-mono tabular-nums">
                      最近 {Math.min(25, state.chronicle.length)} 条
                    </span>
                  }
                >
                  <div className="divide-y divide-[rgba(31,28,24,0.08)] max-h-[420px] overflow-y-auto text-xs">
                    {state.chronicle.slice(0, 25).map((item, idx) => (
                      <div key={idx} className="py-2.5 flex items-start gap-3">
                        <span className="font-mono tabular-nums text-[var(--color-ink-muted)] whitespace-nowrap shrink-0">
                          {state.emperor.eraName}{formatYear(item.year)}{item.season}
                        </span>
                        <span className="text-[var(--color-ink-muted)] shrink-0">[{item.category}]</span>
                        <span className={item.notable ? 'text-[var(--color-ink)] font-medium' : 'text-[var(--color-ink-soft)]'}>
                          {item.summary}
                        </span>
                        {item.notable && (
                          <span className="ml-auto shrink-0 flex gap-1">
                            {state.chronicleAnnals?.[item.turn] ? (
                              <span className="text-[10px] text-[var(--color-ink-muted)]">{state.chronicleAnnals[item.turn]}</span>
                            ) : (
                              <>
                                <button type="button" title="直书：士林称许、清流好感升、后世史评加分" onClick={() => onCultureAction('chronicle_censure', '直书', String(item.turn))} className="btn-base btn-secondary btn-sm border-[var(--color-jade)] text-[var(--color-jade)]">直书</button>
                                <button type="button" title="讳书：当事者得全、士林窃议、史笔有亏" onClick={() => onCultureAction('chronicle_censure', '讳书', String(item.turn))} className="btn-base btn-secondary btn-sm">讳书</button>
                              </>
                            )}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </HallSection>
              </div>
          </div>
        );
      })()}

      {/* ===== 翰林院官员池：在册文职候补总名册（待诏散馆后入此，姓名可点卷宗） ===== */}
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
          { key: '荫补', label: '荫补文官', note: '正途之外特例 · 武荫补另见武英院候补名录' },
          { key: '吏员', label: '县署文吏', note: '权署知县 · 考课合格后就地转正' },
        ];
        const ranked = Object.values(state.officials)
          .filter((o) => o.status === 'reserve' && !o.hanlinWaiting)
          .map((o) => ({ off: o, origin: originOf(o) }))
          .filter((x): x is { off: Official; origin: OfficialOrigin } => x.origin !== null);

        return (
          <HallSection
            zone="display"
            title="翰林院官员池 · 在册文职候补"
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
      {subView === 'sanshi' && (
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
              const rec = (state.sanshi ?? []).find((r) => r.title === title);
              const holder = rec ? state.officials[rec.officialId] : null;
              return (
                <PersonCard
                  key={title}
                  layout="card"
                  portraitSize="md"
                  tone={rec ? 'accent' : 'muted'}
                  portraitSrc={getSanshiPortrait(title)}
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

      {/* ===== v2.7 散官荣养录 ===== */}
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

      {/* ===== 待制录 ===== */}
      {subView === 'daizhi' && (
        <HallSection
          zone="action"
          title="崇文殿待制录"
          icon={<UserRound className="w-4 h-4 text-[var(--color-cinnabar)]" />}
          subtitle={`无过被顶替者，或考课下下/议罪贬官而无合例下位阙者，降品入「${DAIZHI_TITLE}」录候缺，不占实职。遇同级官职出缺可优先起补；品级随原任官（贬后者按降后品）。`}
          right={
            <span className="text-xs text-[var(--color-ink-muted)] font-mono tabular-nums">
              在录 {daizhiList(state).length} / {DAIZHI_CAP} 人 · 候缺满 {DAIZHI_WAIT_SEASONS} 季改授
            </span>
          }
        >
          {daizhiList(state).length === 0 ? (
            <div className="text-xs text-[var(--color-ink-muted)] border border-dashed border-[rgba(31,28,24,0.18)] p-6 text-center">
              录中暂无待制。以他人顶替现任官职、或贬官而无合例下位阙时，原任依制入录。
            </div>
          ) : (
            <div className="space-y-3">
              {daizhiList(state).map((off) => {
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
                    role={<span className="text-[var(--color-cinnabar)]">{DAIZHI_TITLE}{demoted ? '（贬后）' : ''}</span>}
                    status={
                      <span className={waited >= DAIZHI_WAIT_SEASONS - 2 ? 'text-[var(--color-cinnabar)] font-medium' : 'text-[var(--color-ink-muted)]'}>
                        候缺 {waited} 季{waited >= DAIZHI_WAIT_SEASONS - 2 ? ' · 将满改授之期' : ''}
                      </span>
                    }
                    meta={`${FACTION_META[off.faction]?.name ?? '该派'} · ${demoted ? '贬自' : '原任'} ${formerLabel} · ${getCandidatePinLabel(off, state)} · 第${off.displacedTurn}季入录`}
                    details={`治才 ${getQualitativeStat(off.admin, off.intelLevel)} · 兵略 ${getQualitativeStat(off.military, off.intelLevel)} · 声望 ${getQualitativeStat(off.prestige, off.intelLevel)} · 忠诚 ${getQualitativeLoyalty(off.loyalty, off.intelLevel)}`}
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
      )}
      </section>
    </div>
  );
};
