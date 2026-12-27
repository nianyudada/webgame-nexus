import React, { useState } from 'react';
import { Shield } from 'lucide-react';
import { CHENGHUANGSI_PORTRAIT, getOfficePortrait } from '../../core/data/portraits';
import { PersonCard } from '../PersonCard';
import { DaoId, GameState } from '../../core/types/game';
import { CENTRAL_OFFICES, FACTION_META, getQualitativeFavorDelta } from '../../core/data/staticData';
import { formatSilver } from '../../core/engine/economyScale';
import { getDossierStatus, isIntelStale } from '../../core/engine/dossierView';
import { getDossierCorroborationLabel } from '../../core/engine/evidenceIntegrity';
import { frontierReportKindLabel, frontierReportContradicted } from '../../core/engine/frontierReport';
import { PersonNameLink } from '../PersonNameLink';
import { HallSection, MetricCard } from '../HallSection';
import { formatYear } from '../../core/utils/chrono';
import {
  BRIBE_OFFICIAL_COST, INTEL_UPGRADE_COST, intelCommandCost, intelReliability,
  reliabilityLabel, informantDepthLabel, bribeLoyaltyGain, briefIntelCore,
  IntelCommand, INTEL_TARGET_KIND, intelTargetKey,
} from '../../core/engine/imperialIntelligence';
import {
  GUARD_INITIAL_TROOPS, GUARD_DUTY_ROLES, guardMoraleLabel, palaceSecurityLabel,
  computePalaceSecurity,
} from '../../core/engine/imperialGuardSystem';

interface HuangchengsiHallProps {
  state: GameState;
  onUpgradeIntel: () => void;
  onIntelCommand: (cmd: IntelCommand, targetId?: string) => void;
  onBribeOfficial: (officialId: string) => void;
  onInspectOffice?: (officeId: string) => void;
  /** 宿卫三职现任姓名可点官员卷宗 */
  onInspectOfficial?: (officialId: string) => void;
  onDisasterInquiry?: (daoId: DaoId, method: 'yushi' | 'zhongshi') => void;
}

const INTEL_LEVEL_NAMES = ['察微局未置', '风闻', '密档', '洞察'] as const;

const CAT_LABEL: Record<string, string> = {
  capital_official: '京官', local_official: '地方官', border: '边境', civil: '民情',
  disaster: '灾情', foreign: '异族', faction: '派系', command: '差遣',
};

/**
 * 皇城司（西列后列·察）
 * 宫城宿卫、官员卷宗与缉察。开局已置提举，属官密探未备；玩家可拨内帑六万两自建察微局，满八季且内帑足额后提举亦会奏请置局，两入口互斥去重。
 * 与紫宸殿探查事务互为表里：紫宸殿派出密查所得归入卷宗；卷宗旧账又是下次探查起点。
 */
export const HuangchengsiHall: React.FC<HuangchengsiHallProps> = ({
  state,
  onUpgradeIntel,
  onIntelCommand,
  onBribeOfficial,
  onInspectOffice,
  onInspectOfficial,
  onDisasterInquiry,
}) => {
  const inspectors = { onInspectOfficial };
  const [bribeTarget, setBribeTarget] = useState<string>('');
  const [cmdTargets, setCmdTargets] = useState<Partial<Record<IntelCommand, string>>>({});
  /** 密档分层：历史区默认折叠，避免常态条目淹没急递 */
  const [historyLogOpen, setHistoryLogOpen] = useState(false);
  /** 密档减负：单条默认只显示核心一句，全文与差异标签按需展开 */
  const [expandedLogs, setExpandedLogs] = useState<Record<string, boolean>>({});
  const intel = state.intelligence;
  const guardTroops = state.imperialGuard?.troops ?? GUARD_INITIAL_TROOPS;
  const guardMorale = state.imperialGuard?.morale ?? 74;
  // 宫城安全实时口径，任免/校阅/调兵后即时更新，不必等季末
  const palaceSecurity = computePalaceSecurity(state);
  const activeOfficials = Object.values(state.officials).filter((o) => o.status === 'active');
  const frontierList = (Object.keys(state.frontiers) as ('beidi' | 'xirong' | 'nanman')[]).map((fk) => ({
    id: fk,
    name: state.frontiers[fk]?.name ?? '该族',
  }));
  const bribePrior = bribeTarget ? (state.imperialPurser?.bribeCounts?.[bribeTarget] ?? 0) : 0;

  const logs = intel?.surveillanceLog ?? [];
  const urgentLogs = logs.filter((l) => l.urgent);
  const normalLogs = logs.filter((l) => !l.urgent);
  // 密档分层：近3季常备案 vs 历史案（历史默认折叠）
  // turn 换季中途可能递增，用 >= 比较避免当季案误判为历史
  const recentLogs = normalLogs.filter((l) => l.turn >= state.turn - 2);
  const historyLogs = normalLogs.filter((l) => l.turn < state.turn - 2);

  type LogType = (typeof logs)[number];
  const renderLog = (l: LogType, key: string, urgent: boolean) => {
    const status = getDossierStatus(state, l);
    const hasOfficialRef = Boolean(l.refKeys?.some((k) => k.startsWith('official:')));
    const corroboration = getDossierCorroborationLabel(state, l);
    const reportKindLabel = frontierReportKindLabel(l.reportKind);
    const borderContradicted = frontierReportContradicted(state, l);
    const stale = isIntelStale(state, l);
    const reporter = l.reporterName ? state.intelligence?.gouDangOfficers?.find((o) => o.name === l.reporterName) : undefined;
    const reporterRel = reporter?.reliability ?? 'normal';
    const lowReliability = (l.reliability ?? 0) < 62;
    // 减负：差异标签只在确有差异时出现，常态不堆叠整行标签
    const diffTags: { text: string; tone: string }[] = [];
    if (hasOfficialRef) {
      const statusTone = status === '核验不符作废'
        ? 'text-[var(--color-ink-muted)]'
        : status === '已移交法司'
        ? 'text-[var(--color-jade)]'
        : status === '密档待移'
        ? 'text-[var(--color-ochre)]'
        : 'text-[var(--color-cinnabar)]';
      diffTags.push({ text: status, tone: statusTone });
    }
    if (reportKindLabel && l.reportKind !== 'merit') diffTags.push({ text: reportKindLabel, tone: 'text-[var(--color-ink-soft)]' });
    if (borderContradicted) diffTags.push({ text: '互见抵牾', tone: 'text-[var(--color-cinnabar)]' });
    if (corroboration) {
      diffTags.push({
        text: corroboration,
        tone: corroboration === '互见抵牾' ? 'text-[var(--color-cinnabar)]'
          : corroboration === '互证相合' ? 'text-[var(--color-jade)]' : 'text-[var(--color-ink-muted)]',
      });
    }
    if (stale) diffTags.push({ text: '旧闻·不可定罪', tone: 'text-[var(--color-ink-muted)]' });
    if (reporterRel !== 'normal') {
      diffTags.push({ text: reporterRel === 'unreliable' ? '署者素多风闻' : '署者素称审慎', tone: reporterRel === 'unreliable' ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-jade)]' });
    }
    const open = Boolean(expandedLogs[key]);
    const core = briefIntelCore(l.core ?? l.text);
    const hasFullText = l.text !== core;
    const canInquire = urgent && l.category === 'disaster' && l.refKeys?.some((k) => k.startsWith('dao:')) && onDisasterInquiry;
    return (
      <div
        key={key}
        className={`text-xs p-3 leading-relaxed border ${
          urgent
            ? 'bg-[rgba(158,42,43,0.03)] border-[rgba(158,42,43,0.48)]'
            : 'bg-[var(--color-paper)] border-[rgba(31,28,24,0.1)]'
        }`}
      >
        <div className={`mb-1 ${urgent ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink-muted)]'}`}>
          {urgent && <strong className="mr-1">［急递］</strong>}
          {l.year && l.season ? `${formatYear(l.year)}${l.season}` : `第 ${l.turn} 季`} · {l.category ? CAT_LABEL[l.category] ?? '密档' : '密档'} · {l.target}
          {l.reliability !== undefined && <span className="ml-1">· 可靠度{reliabilityLabel(l.reliability)}</span>}
          {lowReliability && <span className="ml-1 text-[var(--color-cinnabar)]">· 未确</span>}
        </div>
        <p className="text-[var(--color-ink)]">
          {l.reportKind === 'merit' ? '系边将邀功之报，' : ''}{open ? l.text : core}
        </p>
        {(open || hasFullText || diffTags.length > 0 || canInquire || l.informantDepth !== undefined) && (
          <button
            type="button"
            onClick={() => setExpandedLogs((prev) => ({ ...prev, [key]: !prev[key] }))}
            className="btn-base btn-ghost btn-sm -ml-2 mt-1.5"
          >
            <span>{open ? '收起' : '展开全文'}</span>
          </button>
        )}
        {open && (
          <>
            {diffTags.length > 0 && (
              <div className="mt-1 text-[11px] space-x-2">
                {diffTags.map((t, i) => <span key={i} className={t.tone}>［{t.text}］</span>)}
              </div>
            )}
            {l.informantDepth !== undefined && (
              <div className="text-[11px] text-[var(--color-ink-muted)] mt-1">
                线人：{informantDepthLabel(l.informantDepth)}{lowReliability && ' · 未可据以定罪，宜再差遣核实'}
              </div>
            )}
            {l.reporterName && (
              <div className="text-[11px] text-[var(--color-ink-muted)] mt-1">勾当皇城司公事{l.reporterName}署名</div>
            )}
          </>
        )}
        {open && canInquire && (
          <button
            type="button"
            onClick={() => onDisasterInquiry!(l.refKeys!.find((k) => k.startsWith('dao:'))!.slice(4) as DaoId, 'yushi')}
            className="btn-base btn-accent btn-sm mt-2"
          >
            遣使勘灾 →
          </button>
        )}
      </div>
    );
  };

  const intelLevel = intel?.level ?? 0;
  const purserBalance = state.imperialPurser?.balance ?? 0;
  const factionReportEntries = Object.entries(intel?.factionReports ?? {});
  const chiefHolder = intel?.chiefId ? state.officials[intel.chiefId] : null;

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-8">
      {/* ═══ 第一部分：辑察司务（建置、密档、定向差遣与派系研判） ═══ */}
      <section aria-labelledby="huangchengsi-intel-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[rgba(154,122,68,0.35)]">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2
              id="huangchengsi-intel-heading"
              className="font-serif text-lg font-bold text-[var(--color-ink)] tracking-wide"
            >
              辑察司务
            </h2>
            <span className="text-xs text-[var(--color-ink-muted)]">
              提举建制 · {intelLevel === 0 ? '借道在案' : '风闻密档'} · 定向差遣 · 派系研判
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span className="text-[var(--color-ink-muted)]">
              层级：{INTEL_LEVEL_NAMES[intelLevel]}
            </span>
            {urgentLogs.length > 0 && (
              <span className="font-mono tabular-nums text-[var(--color-cinnabar)] font-medium">
                急递 {urgentLogs.length} 条
              </span>
            )}
            <button
              type="button"
              onClick={() => scrollToSection('huangchengsi-guard-section')}
              className="text-[var(--color-ink-soft)] hover:text-[var(--color-cinnabar)] hover:underline underline-offset-4 cursor-pointer"
            >
              宫城宿卫 ↓
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('huangchengsi-purser-section')}
              className="text-[var(--color-ink-soft)] hover:text-[var(--color-cinnabar)] hover:underline underline-offset-4 cursor-pointer"
            >
              内帑密赐 ↓
            </button>
          </div>
        </div>

        {/* 1. 提举主官与司务建制 */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <HallSection
            zone="display"
            title="提举皇城司"
            subtitle="天子耳目 · 隶属皇权"
            className="lg:col-span-5 flex flex-col"
            bodyClassName="flex-1 flex flex-col"
          >
            <PersonCard
              layout="card"
              portraitSize="md"
              tone="accent"
              className="flex-1"
              portraitSrc={CHENGHUANGSI_PORTRAIT}
              portraitAlt="皇城司主官"
              portraitTitle="皇城司主官 · 内廷缉察服制"
              name={
                chiefHolder ? (
                  <PersonNameLink state={state} name={chiefHolder.name} preferredId={chiefHolder.id} kind="official" inspectors={inspectors} />
                ) : (
                  '提举皇城司'
                )
              }
              role={chiefHolder ? '提举皇城司' : '直禀帝王'}
              status={
                <span className={intelLevel > 0 ? 'text-[var(--color-jade)] font-medium' : 'text-[var(--color-ink-muted)]'}>
                  {intelLevel > 0 ? '察微局已置' : '察微局未置'}
                </span>
              }
              meta={chiefHolder ? `${chiefHolder.age}岁 · 任 ${chiefHolder.tenureSeasons} 季` : '内廷缉察服制'}
              details={
                <>
                  皇城司主官，直禀帝王，掌侦缉密探之事。
                  {intelLevel > 0
                    ? `配副手勾当皇城司公事 ${(intel?.gouDangOfficers ?? []).length} 员，专司探查，朝野、边境，百官、外族动向，密奏直达御前。`
                    : '今察微局未置，可拨内帑六万两径行建局募密探；满八季且内帑积足时，提举亦会奏请置局。未置之前，此处在案记录多借他途入档，非皇城司耳目所获。'}
                </>
              }
              actions={
                onInspectOffice ? (
                  <button
                    type="button"
                    onClick={() => onInspectOffice('chenghuangsi')}
                    className="btn-base btn-secondary btn-sm w-full justify-center"
                  >
                    查阅官职卷宗
                  </button>
                ) : undefined
              }
            />
          </HallSection>

          <HallSection
            zone="metrics"
            title="司务层级与建制"
            icon={<Shield className="w-4 h-4 text-[var(--color-ink-muted)]" />}
            className="lg:col-span-7 flex flex-col"
            bodyClassName="flex-1 flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <MetricCard
                  label="情报层级"
                  value={INTEL_LEVEL_NAMES[intelLevel]}
                  mono={false}
                  note={intelLevel === 0 ? '内帑足六万两即可自建；满八季且内帑足额时提举另奏请置局' : '层级越高，每季密档越详'}
                />
                <MetricCard
                  label={intelLevel === 0 ? '在案记录' : '在档密报'}
                  value={`${logs.length} 条`}
                  note={intelLevel === 0
                    ? '察微局未置，此系覆核、勘灾等借道入案之录，非皇城司密档'
                    : urgentLogs.length > 0
                    ? `内含急递密报 ${urgentLogs.length} 条`
                    : `近三季常备 ${recentLogs.length} 条`}
                />
              </div>
              <div className="text-xs text-[var(--color-ink-soft)] space-y-1 leading-relaxed bg-[var(--color-paper)] p-3.5 border border-[rgba(31,28,24,0.1)]">
                <div>隶属：直属皇权，天子耳目；密奏直达御前，不经外朝，不受百官猜忌。</div>
                <div>经费来源：内帑（现存 <span className="font-mono tabular-nums text-[var(--color-ink)]">{formatSilver(purserBalance)}</span>），由内侍都知每季拨付奏报。</div>
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--color-paper-deep)] space-y-1.5">
              <button
                type="button"
                disabled={intelLevel >= 3 || (intelLevel === 0 && purserBalance < INTEL_UPGRADE_COST[1])}
                onClick={onUpgradeIntel}
                className="btn-base btn-primary btn-md w-full justify-center"
              >
                {intelLevel === 0
                  ? purserBalance < INTEL_UPGRADE_COST[1]
                    ? `内帑未足 · 自建察微局需银 ${formatSilver(INTEL_UPGRADE_COST[1])}`
                    : `拨内帑 ${formatSilver(INTEL_UPGRADE_COST[1])} · 自建察微局募密探`
                  : intelLevel >= 3
                    ? '已臻洞察之境'
                    : `升至${INTEL_LEVEL_NAMES[(intelLevel + 1) as 1 | 2 | 3]} · 耗内帑 ${formatSilver(INTEL_UPGRADE_COST[(intelLevel + 1) as 1 | 2 | 3])}`}
              </button>
              {intelLevel === 0 && (
                <div className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed">
                  自建只须内帑足六万两；满八季且内帑足六万两时，提举皇城司亦会奏请置局募密探（已自建则不重复奏请；奏请未准则四季度内不再奏）。
                </div>
              )}
            </div>
          </HallSection>
        </div>

        {/* 2. 风闻密档（察微局未置时展示分离：仅列借道入案记录，不冒称皇城司密档） */}
        <HallSection
          zone={urgentLogs.length > 0 ? 'alert' : 'display'}
          title={intelLevel === 0 ? '在案记录 · 借道入档' : '风闻密档 · 无所不报'}
          subtitle={intelLevel === 0
            ? '察微局未置，皇城司尚无密探广域密档；以下为紫宸殿遣使覆核、勘灾急报、边塞急递等借他途入案之记录，非皇城司耳目所获，亦不可充作风闻佐证。拨内帑建局之后，方有皇城司密档逐季呈报。'
            : '皇城司常态广域耳目，官员、民情、灾情、边情、派系无所不查，按等级每季呈报。此为内廷密档，与吏部公开履历分开；事前所得未必针对眼前决策。紫宸殿定向密查所得另归核查卷宗。'}
          right={
            logs.length > 0 ? (
              <span className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)]">
                {intelLevel === 0 ? '借道在案' : '在档'} {logs.length} 条{urgentLogs.length > 0 ? ` · 急递 ${urgentLogs.length}` : ''}
              </span>
            ) : undefined
          }
        >
          {logs.length === 0 ? (
            <p className="text-sm text-[var(--color-ink-muted)] py-4 text-center">
              {intelLevel === 0
                ? '尚无借道入案记录。建置察微局后，此处将逐季填充皇城司密档。'
                : '尚无卷宗奏报。设司之后，此处将逐季填充。'}
            </p>
          ) : (
            <div className="space-y-3 max-h-[420px] overflow-y-auto">
              {urgentLogs.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-[var(--color-cinnabar)] mb-1.5">
                    【{intelLevel === 0 ? '急递在案' : '急递密报'} · {urgentLogs.length} 条】灾情与重大边情{intelLevel === 0 ? '（借道入档，非皇城司密探所报）' : ''}
                  </div>
                  <div className="space-y-2">
                    {urgentLogs.slice().reverse().map((l, i) => renderLog(l, `u_${l.turn}_${i}`, true))}
                  </div>
                </div>
              )}
              {recentLogs.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-[var(--color-ink-soft)] mb-1.5">
                    {intelLevel === 0 ? `近三季借道在案记录（${recentLogs.length}） · 覆核、边报等他途所录` : `近三季密档（${recentLogs.length}） · 与眼前决策最相关`}
                  </div>
                  <div className="space-y-2">
                    {recentLogs.slice().reverse().map((l, i) => renderLog(l, `r_${l.turn}_${i}`, false))}
                  </div>
                </div>
              )}
              {historyLogs.length > 0 && (
                <div>
                  <button
                    type="button"
                    onClick={() => setHistoryLogOpen((v) => !v)}
                    className="btn-base btn-ghost btn-sm -ml-2 mb-1"
                  >
                    <span>{historyLogOpen ? '▾' : '▸'}</span>
                    <span>{intelLevel === 0 ? '历史借道在案记录' : '历史密档'}（{historyLogs.length}） · 三季以前，点击{historyLogOpen ? '收起' : '展开'}</span>
                  </button>
                  {historyLogOpen && (
                    <div className="space-y-2">
                      {historyLogs.slice().reverse().map((l, i) => renderLog(l, `h_${l.turn}_${i}`, false))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </HallSection>

        {/* 3. 定向差遣与派系态势 */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <HallSection
            zone="action"
            title="差遣皇城司 · 定向探查"
            subtitle="主动耳目之外，可专项差遣。刺百官、探派系、监边境须先择目标；同目标反复差遣则线人渐深、可靠度渐高，低可靠度只作风闻，不可据以定罪。按内帑现银百分比扣费，密报下季季末呈报。"
            className={`${factionReportEntries.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'} flex flex-col`}
            bodyClassName="flex-1 space-y-2"
          >
            {([
              ['observe_court', '察朝局', '遍察五派态势'],
              ['spy_officials', '刺百官', '密查某臣底细'],
              ['probe_factions', '探派系', '探某派私下动向'],
              ['watch_frontier', '监边境', '刺探异族边情'],
              ['counterintelligence', '反间', '离间敌谍，所费最巨'],
            ] as const).map(([cmd, label, hint]) => {
              const kind = INTEL_TARGET_KIND[cmd];
              const targetId = cmdTargets[cmd] ?? '';
              const key = intelTargetKey(cmd, targetId);
              const depth = (key && intel?.informantDepth?.[key]) || 0;
              const rel = intelReliability(state, cmd, targetId || undefined);
              const needsTarget = kind !== 'none';
              return (
                <div key={cmd} className="flex flex-wrap items-center gap-2 p-2.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                  <span className="font-serif text-xs font-semibold text-[var(--color-ink)] w-[60px] shrink-0">{label}</span>
                  {needsTarget && (
                    <select
                      value={targetId}
                      onChange={(e) => setCmdTargets({ ...cmdTargets, [cmd]: e.target.value })}
                      className="px-2 py-1 text-xs border border-[rgba(31,28,24,0.22)] bg-[var(--color-paper-bright)] text-[var(--color-ink)] max-w-[230px]"
                    >
                      <option value="">择一定向目标</option>
                      {kind === 'official' && activeOfficials.map((o) => (
                        <option key={o.id} value={o.id}>{o.name} · {o.officeLabel}</option>
                      ))}
                      {kind === 'faction' && (['qingliu', 'xungui', 'shijia', 'haoqiang', 'eunuch'] as const).map((fid) => (
                        <option key={fid} value={fid}>{FACTION_META[fid].name}</option>
                      ))}
                      {kind === 'frontier' && frontierList.map((f) => (
                        <option key={f.id} value={f.id}>{f.name}</option>
                      ))}
                    </select>
                  )}
                  <span className="text-[11px] text-[var(--color-ink-muted)]">
                    {needsTarget
                      ? `线人${informantDepthLabel(depth)} · 可靠度${reliabilityLabel(rel)}`
                      : '广域探查，无须定向'}
                  </span>
                  <button
                    type="button"
                    disabled={intelLevel === 0 || (needsTarget && !targetId)}
                    onClick={() => { onIntelCommand(cmd, targetId || undefined); }}
                    title={`${hint} · 按内帑 ${Math.round(({ observe_court: 3, spy_officials: 5, probe_factions: 5, watch_frontier: 7, counterintelligence: 10 } as Record<string, number>)[cmd])}% 抽费`}
                    className="btn-base btn-accent btn-sm ml-auto"
                  >
                    下令 · 约{formatSilver(intelCommandCost(purserBalance, cmd))}
                  </button>
                </div>
              );
            })}
          </HallSection>

          {factionReportEntries.length > 0 && (
            <HallSection
              zone="display"
              title="派系态势 · 密报在案"
              subtitle="察朝局与探派系所得，逐派存档；所述为内廷研判，未必尽实。"
              className="lg:col-span-5 flex flex-col"
              bodyClassName="flex-1 space-y-2"
            >
              {factionReportEntries.map(([fid, note]) => (
                <div key={fid} className="p-3 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)] text-xs text-[var(--color-ink-soft)] leading-relaxed">
                  {note}
                </div>
              ))}
            </HallSection>
          )}
        </div>
      </section>

      {/* ═══ 第二部分：宫城宿卫（宿卫三职与禁军防务） ═══ */}
      <section
        id="huangchengsi-guard-section"
        aria-labelledby="huangchengsi-guard-heading"
        className="space-y-4 scroll-mt-24"
      >
        <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[rgba(154,122,68,0.35)]">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2
              id="huangchengsi-guard-heading"
              className="font-serif text-lg font-bold text-[var(--color-ink)] tracking-wide"
            >
              宫城宿卫
            </h2>
            <span className="text-xs text-[var(--color-ink-muted)]">
              宿卫三职 · 宫城防务 · 殿前禁军
            </span>
          </div>
          <span className={`text-xs font-medium ${palaceSecurity < 40 ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink-muted)]'}`}>
            宫城防务：{palaceSecurityLabel(palaceSecurity)}
          </span>
        </div>

        <HallSection
          zone="display"
          title="宫城宿卫 · 轮值查阅"
          subtitle="祖制分权：殿前司管兵、宿卫太监管门、监军督公监军，是为宿卫三职；本司掌缉察，与三职不得合于一人。宿卫调遣归枢密院，内廷任免在紫宸殿。"
          bodyClassName="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <MetricCard
              label="宫城防务"
              value={palaceSecurityLabel(palaceSecurity)}
              mono={false}
              valueClassName={palaceSecurity < 40 ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink)]'}
              note={palaceSecurity < 40 ? '宿卫废弛，宫变之虞陡增' : '诸司分权，禁掖晏然'}
            />
            <MetricCard
              label="殿前司禁军"
              value={`${guardTroops.toLocaleString()} 人`}
              note="宿卫宫掖之主力"
            />
            <MetricCard
              label="禁军军心"
              value={guardMoraleLabel(guardMorale)}
              mono={false}
              note="调遣归枢密院，任免在紫宸殿"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {GUARD_DUTY_ROLES.map(({ officeId, role }) => {
              const def = CENTRAL_OFFICES[officeId as keyof typeof CENTRAL_OFFICES];
              const holderId = officeId === 'chenghuangsi'
                ? intel?.chiefId
                : state.centralOffices[officeId as 'dianqiansi']?.holderId;
              const holder = holderId ? state.officials[holderId] : null;
              return (
                <PersonCard
                  key={officeId}
                  layout="row"
                  compact
                  tone={holder ? 'paper' : 'muted'}
                  portraitSrc={getOfficePortrait(officeId)}
                  portraitAlt={def?.name ?? '提举皇城司'}
                  portraitMuted={!holder}
                  name={
                    holder ? (
                      <PersonNameLink state={state} name={holder.name} preferredId={holder.id} kind="official" inspectors={inspectors} />
                    ) : (
                      <span className="text-[var(--color-cinnabar)]">空缺</span>
                    )
                  }
                  role={def?.name ?? '提举皇城司'}
                  status={<span className="text-[var(--color-cinnabar)] font-medium">{role}</span>}
                  meta={holder ? `${holder.age}岁 · 任 ${holder.tenureSeasons} 季` : '待简授'}
                  actions={
                    onInspectOffice ? (
                      <button
                        type="button"
                        onClick={() => onInspectOffice(officeId)}
                        className="btn-base btn-secondary btn-sm"
                      >
                        卷宗
                      </button>
                    ) : undefined
                  }
                />
              );
            })}
          </div>
        </HallSection>
      </section>

      {/* ═══ 第三部分：内帑密赐（天子私库收支与秘密赏赐） ═══ */}
      <section
        id="huangchengsi-purser-section"
        aria-labelledby="huangchengsi-purser-heading"
        className="space-y-4 scroll-mt-24"
      >
        <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[rgba(154,122,68,0.35)]">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2
              id="huangchengsi-purser-heading"
              className="font-serif text-lg font-bold text-[var(--color-ink)] tracking-wide"
            >
              内帑密赐
            </h2>
            <span className="text-xs text-[var(--color-ink-muted)]">
              天子私库 · 每季奏报 · 秘密赏赐
            </span>
          </div>
          <span className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)]">
            内帑存银 {formatSilver(purserBalance)}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <HallSection
            zone="display"
            title="内帑 · 内侍都知每季奏报"
            subtitle="内帑为天子私库，来源有夏税拨付、皇庄皇店、罚赎籍没、地方土贡、捐纳抽成五项；支出用于皇城司经费与秘密赏赐拉拢官员。"
            className="lg:col-span-6 flex flex-col"
            bodyClassName="flex-1 flex flex-col justify-between gap-3"
          >
            <div className="space-y-3">
              <MetricCard
                label="内帑存银"
                value={formatSilver(purserBalance)}
                meta={`上季经费 -${formatSilver(state.imperialPurser?.lastUpkeep ?? 0)} · 累计密赐 ${formatSilver(state.imperialPurser?.totalBribes ?? 0)}`}
              />
              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px] font-mono tabular-nums text-[var(--color-ink-muted)] bg-[var(--color-paper)] p-3 border border-[rgba(31,28,24,0.1)]">
                {(state.imperialPurser?.lastIncome ?? []).length > 0 ? (
                  (state.imperialPurser?.lastIncome ?? []).map((inc, i) => (
                    <div key={i}>{inc.source}：+{formatSilver(inc.amount)}</div>
                  ))
                ) : (
                  <div className="col-span-2">本季尚无入账细目</div>
                )}
              </div>
            </div>
            <div className="pt-2.5 border-t border-[var(--color-paper-deep)] text-xs text-[var(--color-ink-muted)] leading-relaxed">
              {intelLevel === 0
                ? '皇城司未设，暂无每季经费支出。'
                : `维护费拖欠季数：${intel?.upkeepSeasons ?? 0}${(intel?.upkeepSeasons ?? 0) > 0 ? '（经费拖欠，当季密档减一条）' : ''}`}
            </div>
          </HallSection>

          <HallSection
            zone="action"
            title="秘密赏赐 · 拉拢官员"
            subtitle="从内帑拨银密赐在任官员，可增其忠心，不经外朝、然频赐亦招风议。同一人屡赐则恩宠渐腻：首次恩宠最厚，其后屡赐渐薄；花费不变。"
            className="lg:col-span-6 flex flex-col"
            bodyClassName="flex-1 flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <label className="block space-y-1.5">
                <span className="text-xs text-[var(--color-ink-muted)]">择定密赐对象</span>
                <select
                  value={bribeTarget}
                  onChange={(e) => setBribeTarget(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-[rgba(31,28,24,0.22)] bg-[var(--color-paper)] text-[var(--color-ink)]"
                >
                  <option value="">择一在任官员</option>
                  {activeOfficials.map((o) => (
                    <option key={o.id} value={o.id}>{o.name} · {o.officeLabel}</option>
                  ))}
                </select>
              </label>
              <div className="p-3 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)] text-xs text-[var(--color-ink-soft)] leading-relaxed">
                {bribeTarget
                  ? `此前密赐 ${bribePrior} 次 · 本次恩宠${getQualitativeFavorDelta(bribeLoyaltyGain(bribePrior))}`
                  : '择人后可见此前密赐次数与本次增益定性。'}
              </div>
            </div>
            <div className="pt-3 border-t border-[var(--color-paper-deep)] flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[var(--color-ink-muted)] font-mono tabular-nums">
                单次耗内帑 {formatSilver(BRIBE_OFFICIAL_COST)}
              </span>
              <button
                type="button"
                disabled={!bribeTarget || purserBalance < BRIBE_OFFICIAL_COST}
                onClick={() => { onBribeOfficial(bribeTarget); setBribeTarget(''); }}
                className="btn-base btn-accent btn-md"
              >
                密赐（内帑 {formatSilver(BRIBE_OFFICIAL_COST)}）
              </button>
            </div>
          </HallSection>
        </div>
      </section>
    </div>
  );
};
