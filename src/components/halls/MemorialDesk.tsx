import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollText } from 'lucide-react';
import { PersonNameLink } from '../PersonNameLink';
import { PersonCard } from '../PersonCard';
import {
  CONSORT_PORTRAITS,
  fallbackPortrait,
  getLocalOfficePortrait,
  getOfficePortrait,
  getOfficialDisplayPortrait,
  getKinDisplayPortrait,
  getUnassignedPortrait,
  isCurrentZongzhengQingRoyal,
  resolveKinPortrait,
  resolvePersonagePortrait,
} from '../../core/data/portraits';
import {
  ArchiveInspectors,
  resolvePersonRef,
} from '../../core/engine/personArchiveRef';
import { FACTION_META, getQualitativeLooks } from '../../core/data/staticData';
import { getNominatableOfficials } from '../../core/engine/marriageSystem';
import { compareMemorialPriority, getMemorialKindLabel } from '../../core/data/memorialRouting';
import { GameState, Memorial } from '../../core/types/game';
import { activeDebateUsedThisSeason } from '../../core/engine/activeDebateSystem';
import { canConveneRejectedDebate } from '../../core/engine/courtNominationSystem';
import { buildSignatureSummary, SignatureEntry } from '../../core/engine/signatureNote';
import { formatSilver } from '../../core/engine/economyScale';
import { getDossierStatus } from '../../core/engine/dossierView';
import { getDossierCorroborationLabel } from '../../core/engine/evidenceIntegrity';
import { memorialIntelLine } from '../../core/engine/imperialIntelligence';
import { displayOfficialLabel, displayOfficeText, getPostLocationLabel, isRedundantSenderName } from '../../core/engine/officeLabel';
import ResidenceCountyPicker from '../ResidenceCountyPicker';
import { playSound } from '../../core/utils/sound';
import { originDetailLabel } from '../../core/engine/officialOrigin';

/** 全员轮转：整组方案的类型与迁动口径（纯展示，不泄露内部槽位 ID） */
const ROTATION_PLAN_TYPE_LABELS: Record<'swap' | 'chain' | 'vacancy', string> = {
  swap: '两两对调',
  chain: '短链互易',
  vacancy: '空阙补授',
};
const ROTATION_MOVE_SCOPE_LABELS: Record<'same_dao' | 'cross_dao' | 'vacancy', string> = {
  same_dao: '本道',
  cross_dao: '外道',
  vacancy: '补阙',
};

/** 内侍省录要朱批：中性计数不参可否；点击展开附议/中立/驳议分组名录 */
const SignatureNote: React.FC<{
  summary: ReturnType<typeof buildSignatureSummary>;
  state: GameState;
  inspectors: ArchiveInspectors;
}> = ({ summary, state, inspectors }) => {
  const [open, setOpen] = useState(false);
  const groups: { key: string; label: string; items: SignatureEntry[]; cls: string }[] = [
    { key: 'agree', label: '附议', items: summary.entries.agree, cls: 'text-[var(--color-jade)]' },
    { key: 'neutral', label: '中立', items: summary.entries.neutral, cls: 'text-[var(--color-ink-muted)]' },
    { key: 'disagree', label: '驳议', items: summary.entries.disagree, cls: 'text-[var(--color-cinnabar)]' },
  ];
  return (
    <div className="mt-2 border-l-2 border-[var(--color-cinnabar)]/60 pl-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="text-[11px] text-[var(--color-cinnabar)] leading-relaxed font-serif">
          {summary.note}
        </div>
        <button
          type="button"
          onClick={() => {
            playSound('wood');
            setOpen((v) => !v);
          }}
          className="shrink-0 text-[11px] text-[var(--color-ink-muted)] hover:text-[var(--color-cinnabar)] underline whitespace-nowrap"
        >
          {open ? '收起名录' : `阅名录（${summary.agreeCount + summary.neutralCount + summary.disagreeCount}）`}
        </button>
      </div>
      {open && (
        <div className="mt-1.5 space-y-1.5">
          {groups.map((g) => (
            <div key={g.key}>
              <div className={`text-[11px] font-medium ${g.cls}`}>{g.label} · {g.items.length}臣</div>
              {g.items.length === 0 ? (
                <div className="text-[11px] text-[var(--color-ink-soft)]">无</div>
              ) : (
                g.items.map((entry, i) => (
                  <div key={i} className="text-[11px] text-[var(--color-ink-soft)] leading-relaxed whitespace-pre-line pl-2">
                    <PersonNameLink state={state} name={entry.name} kind="official" inspectors={inspectors}>
                      {entry.text}
                    </PersonNameLink>
                  </div>
                ))
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/** 折子正文：逐条台词用标记包住后默认折叠，全文仍随折子存档，不丢信息 */
export const FoldableBody: React.FC<{ text: string }> = ({ text }) => {
  const nodes: React.ReactNode[] = [];
  const re = /⟦FOLD:([^⟧]+)⟧\n?([\s\S]*?)\n?⟦\/FOLD⟧/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) nodes.push(<React.Fragment key={`p${i++}`}>{text.slice(last, m.index)}</React.Fragment>);
    nodes.push(
      <details key={`d${i++}`} className="my-1.5 border-l-2 border-[var(--color-cinnabar)]/60 pl-2.5">
        <summary className="cursor-pointer text-[11px] text-[var(--color-ink-muted)] hover:text-[var(--color-cinnabar)] list-none">阅{m[1]} ▾</summary>
        <div className="mt-1 text-[var(--color-ink-soft)]">{m[2]}</div>
      </details>
    );
    last = re.lastIndex;
  }
  if (last < text.length) nodes.push(<React.Fragment key={`p${i++}`}>{text.slice(last)}</React.Fragment>);
  return <div className="text-sm text-[var(--color-ink)] leading-loose whitespace-pre-line">{nodes}</div>;
};

/** 荐举名单：默认只列姓名·派系·主荐，履历、荐语与附议名录按需展开 */
const NomineeCard: React.FC<{
  idx: number;
  n: NonNullable<Memorial['nominees']>[number];
  state: GameState;
  inspectors: ArchiveInspectors;
  targetOfficeId?: string;
}> = ({ idx, n, state, inspectors, targetOfficeId }) => {
  const [open, setOpen] = useState(false);
  const off = state.officials[n.candidateId];
  return (
    <PersonCard
      layout="row"
      compact
      tone="default"
      portraitSrc={getUnassignedPortrait(
        off,
        targetOfficeId,
        targetOfficeId ? displayOfficeText(state, targetOfficeId) : undefined,
      )}
      portraitAlt={n.candidateName}
      name={(
        <>
          {idx + 1}. <PersonNameLink state={state} name={n.candidateName} preferredId={n.candidateId} inspectors={inspectors} />
        </>
      )}
      role={FACTION_META[n.candidateFaction].name}
      meta={(
        <>
          主荐：<PersonNameLink state={state} name={n.nominatorName} kind="official" inspectors={inspectors} /> · {n.nominatorOffice}
        </>
      )}
      body={open ? (
        <div className="space-y-1.5 text-xs">
          {off && (
            <div className="text-[var(--color-ink-soft)]">
              {originDetailLabel(off)} · 现{displayOfficialLabel(state, off)} · 高级任职履历 {off.careerHistory?.filter((r) => ['libu_personnel','hubu','libu_rites','bingbu','xingbu','gongbu','yushi_zhongcheng','hanlin_xueshi'].includes(r.officeId) || /^dao:[^:]+:(civil|defense|expedition)$/.test(r.officeId)).reduce((a, r) => a + r.seasons, 0) ?? 0} 季
            </div>
          )}
          <div className="text-[var(--color-ink-soft)] leading-relaxed">{n.note}</div>
          <SignatureNote summary={buildSignatureSummary(n, [], state.tutorial?.eunuchName ?? '王谨')} state={state} inspectors={inspectors} />
        </div>
      ) : undefined}
      actions={(
        <button
          type="button"
          onClick={() => {
            playSound('wood');
            setOpen((v) => !v);
          }}
          className="btn-base btn-secondary btn-sm"
        >
          {open ? '收起' : '阅详'}
        </button>
      )}
    />
  );
};

/** 按官署名称推断对应的中央官职 ID（仅在未关联到具体个人时用于取立绘与官职卷宗入口） */
function inferCentralOfficeFromText(officeText: string): string | null {
  if (!officeText || /联名|群体|前线/.test(officeText)) return null;
  if (officeText.includes('吏部')) return 'libu_personnel';
  if (officeText.includes('户部')) return 'hubu';
  if (officeText.includes('礼部')) return 'libu_rites';
  if (officeText.includes('兵部')) return 'bingbu';
  if (officeText.includes('刑部')) return 'xingbu';
  if (officeText.includes('工部')) return 'gongbu';
  if (officeText.includes('宗正')) return 'zongzheng_qing';
  if (officeText.includes('司农')) return 'dasinong_qing';
  if (officeText.includes('御史')) return 'yushi_zhongcheng';
  if (officeText.includes('翰林')) return 'hanlin_xueshi';
  if (officeText.includes('佥书枢密') || officeText.includes('签书枢密')) return 'shumi_qianshu';
  if (officeText.includes('同知枢密') || officeText.includes('枢密副使')) return 'shumi_fushi';
  if (officeText.includes('枢密')) return 'shumishi';
  if (officeText.includes('殿前司')) return 'dianqiansi';
  if (officeText.includes('皇城司')) return 'chenghuangsi';
  if (officeText.includes('巡察中使')) return 'xuncha_zhongshi';
  if (officeText.includes('监军')) return 'jianjun_dugong';
  if (officeText.includes('宿卫')) return 'suwei_taijian';
  if (officeText.includes('内侍') || officeText.includes('秉笔')) return 'bingbi_taijian';
  if (officeText.includes('尚书令')) return 'shangshuling';
  if (officeText.includes('中书')) return 'zhongshuling';
  if (officeText.includes('门下') || officeText.includes('侍中')) return 'shizhong';
  if (officeText.includes('观风')) return 'guanfeng_1';
  return null;
}

/** 奏章上奏人人物卡：兼容在册官员、后妃/宗室、县级官、具奏官署与联名群体 */
const MemorialSenderCard: React.FC<{
  state: GameState;
  memorial: Memorial;
  inspectors: ArchiveInspectors;
  onInspectOffice: (officeId: string) => void;
}> = ({ state, memorial, inspectors, onInspectOffice }) => {
  const officeText = displayOfficeText(state, memorial.senderOffice).trim();
  const redundantName = isRedundantSenderName(state, memorial.senderName, memorial.senderOffice, memorial.senderId);

  const directOfficial = memorial.senderId ? state.officials[memorial.senderId] : undefined;
  const resolvedRef = directOfficial
    ? ({ kind: 'official', id: directOfficial.id } as const)
    : !memorial.groupAttitude && !redundantName
    ? resolvePersonRef(state, memorial.senderName, memorial.senderId, 'auto')
    : undefined;

  if (resolvedRef?.kind === 'official') {
    const off = state.officials[resolvedRef.id];
    if (off) {
      const roleText = officeText || displayOfficialLabel(state, off);
      const metaParts = [
        FACTION_META[off.faction].name,
        `${off.age}岁`,
        off.status === 'active' ? `任 ${off.tenureSeasons} 季` : displayOfficialLabel(state, off),
        memorial.groupAttitude ? '附五派朝议表态' : '',
      ].filter(Boolean);
      const canInspectOfficial = typeof inspectors.onInspectOfficial === 'function';
      const fallbackOfficeId = off.officeId || inferCentralOfficeFromText(officeText);
      return (
        <PersonCard
          layout="row"
          compact
          tone="paper"
          portraitSrc={getOfficialDisplayPortrait(state, off)}
          portraitAlt={off.name}
          name={<PersonNameLink state={state} name={off.name} preferredId={off.id} kind="official" inspectors={inspectors} showArchiveIcon />}
          role={roleText}
          status={<span className="text-[var(--color-ink-muted)]">上奏人</span>}
          meta={metaParts.join(' · ')}
          actions={
            !canInspectOfficial && fallbackOfficeId ? (
              <button
                type="button"
                onClick={() => onInspectOffice(fallbackOfficeId)}
                className="btn-base btn-secondary btn-sm"
              >
                查看官职
              </button>
            ) : undefined
          }
        />
      );
    }
  }

  if (resolvedRef?.kind === 'personage') {
    const consort = (state.consorts ?? []).find((c) => c.id === resolvedRef.id);
    const royal = (state.royals ?? []).find((r) => r.id === resolvedRef.id)
      ?? (state.externalRelatives ?? []).find((r) => r.id === resolvedRef.id);
    let portraitSrc: string | undefined;
    if (consort) {
      portraitSrc = resolvePersonagePortrait('女', consort.age, consort.portrait, CONSORT_PORTRAITS[consort.rank] ?? CONSORT_PORTRAITS['贵妃'], consort.id);
    } else if (royal) {
      portraitSrc = royal.relation === '外戚'
        ? getKinDisplayPortrait(state, royal)
        : isCurrentZongzhengQingRoyal(state, royal.id)
        ? getOfficePortrait('zongzheng_qing')
        : resolveKinPortrait(royal);
    }
    return (
      <PersonCard
        layout="row"
        compact
        tone="paper"
        portraitSrc={portraitSrc}
        portraitPlaceholder={!portraitSrc ? (consort ? '宫' : '宗') : undefined}
        portraitAlt={memorial.senderName}
        name={<PersonNameLink state={state} name={memorial.senderName} preferredId={resolvedRef.id} kind="personage" inspectors={inspectors} showArchiveIcon />}
        role={officeText || undefined}
        status={<span className="text-[var(--color-ink-muted)]">上奏人</span>}
        meta={memorial.groupAttitude ? '朝臣群体 · 附五派朝议表态' : FACTION_META[memorial.senderFaction].name}
        actions={undefined}
      />
    );
  }

  if (resolvedRef?.kind === 'county') {
    const county = state.counties[resolvedRef.id];
    return (
      <PersonCard
        layout="row"
        compact
        tone="paper"
        portraitSrc={getLocalOfficePortrait(officeText, county?.type)}
        portraitAlt={memorial.senderName}
        name={<PersonNameLink state={state} name={memorial.senderName} kind="auto" inspectors={inspectors} showArchiveIcon />}
        role={officeText || undefined}
        status={<span className="text-[var(--color-ink-muted)]">上奏人</span>}
        meta={FACTION_META[memorial.senderFaction].name}
        actions={undefined}
      />
    );
  }

  const inferredOfficeId = memorial.groupAttitude ? null : inferCentralOfficeFromText(officeText);
  const isLocalTitle = /(观察使|安抚使|经略使|防御使|转运使|监察御史|知府|知州|知军|知县|县尉|寨主|堡监押|钤辖|都监)/.test(officeText);
  const portraitSrc = inferredOfficeId
    ? getOfficePortrait(inferredOfficeId)
    : isLocalTitle
    ? getLocalOfficePortrait(officeText)
    : undefined;
  const portraitPlaceholder = !portraitSrc
    ? (memorial.groupAttitude || /联名/.test(officeText) ? '朝' : /前线|军/.test(officeText) ? '军' : '署')
    : undefined;
  const trimmedName = (memorial.senderName ?? '').trim();
  const displayName = !redundantName && trimmedName ? trimmedName : (officeText || '具奏官署');
  const displayRole = !redundantName && trimmedName && officeText && officeText !== trimmedName ? officeText : undefined;

  return (
    <PersonCard
      layout="row"
      compact
      tone="paper"
      portraitSrc={portraitSrc}
      portraitPlaceholder={portraitPlaceholder}
      portraitAlt={displayName}
      name={displayName}
      role={displayRole}
      status={<span className="text-[var(--color-ink-muted)]">{memorial.groupAttitude ? '朝臣联奏' : '上奏官署'}</span>}
      meta={memorial.groupAttitude ? '朝臣群体 · 附五派朝议表态' : `派系：${FACTION_META[memorial.senderFaction].name}`}
      actions={
        inferredOfficeId ? (
          <button
            type="button"
            onClick={() => onInspectOffice(inferredOfficeId)}
            className="btn-base btn-secondary btn-sm"
          >
            查看官职
          </button>
        ) : undefined
      }
    />
  );
};

interface MemorialDeskProps {
  state: GameState;
  /** 要显示的折子集；不传则显示全部未批折子 */
  filter?: (m: Memorial) => boolean;
  title?: string;
  emptyHint?: string;
  onResolveMemorial: (memorialId: string, choiceId: string, amount?: number) => void;
  onInspectOffice: (officeId: string) => void;
  /** 折中人员姓名可点卷宗（缺省时姓名保持纯文本） */
  onInspectOfficial?: (officialId: string) => void;
  onInspectPersonage?: (personId: string) => void;
  onInspectCounty?: (countyId: string) => void;
  onInspectEmperor?: () => void;
  /** 折中候补候选卷宗（受限展示家世乡评与核查后底细） */
  onInspectCandidate?: (memorialId: string) => void;
  /** 内侍都知：把本折发三省议处（可选，仅紫宸殿传入） */
  onReferCouncil?: (memorialId: string) => void;
  /** 荐举折内直接发起「驳罢举荐」廷议（与特召廷议共用每季一次额度） */
  onConveneTuitui?: (memorialId: string) => void;
}

/** 奏章批阅台（宣政殿拟谥折 / 紫宸殿政务折共用） */
export const MemorialDesk: React.FC<MemorialDeskProps> = ({
  state,
  filter,
  emptyHint = '本殿待批折子已尽。您可前往他殿调度军政，或点击右上角"结束本季"。',
  onResolveMemorial,
  onInspectOffice,
  onInspectOfficial,
  onInspectPersonage,
  onInspectCounty,
  onInspectEmperor,
  onInspectCandidate,
  onReferCouncil,
  onConveneTuitui,
}) => {
  const inspectors: ArchiveInspectors = { onInspectOfficial, onInspectPersonage, onInspectCounty, onInspectEmperor, onInspectCandidate };
  const pendingMemorials = useMemo(
    () => state.memorials.filter((m) => !m.resolved && (!filter || filter(m))).sort(compareMemorialPriority),
    [state.memorials, filter],
  );
  const [selectedId, setSelectedId] = useState<string | null>(pendingMemorials[0]?.id ?? null);
  const [nominatedOfficialId, setNominatedOfficialId] = useState<string>('');
  /** 御笔改额：按折子 id 分别记住玩家输入的拨付数目 */
  const [grantAmounts, setGrantAmounts] = useState<Record<string, number>>({});
  /** 分组册立——每组当前选中的候选序号 */
  const [consortPicks, setConsortPicks] = useState<Record<string, number[]>>({});
  /** 全员轮转折：整折裁决、逐组展开详情；展开态只存本地 UI，不入存档 */
  const [expandedRotationPlans, setExpandedRotationPlans] = useState<Record<string, boolean>>({});
  /** 轮转方案按类型折叠——每类默认显示前 5 组，点开显示该类全部（纯 UI，不入存档） */
  const [expandedRotationTypes, setExpandedRotationTypes] = useState<Record<string, boolean>>({});
  const selectedMemorial: Memorial | undefined =
    pendingMemorials.find((m) => m.id === selectedId) ?? pendingMemorials[0];
  const readingScrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (readingScrollRef.current) {
      readingScrollRef.current.scrollTop = 0;
    }
  }, [selectedMemorial?.id]);
  const urgentCount = useMemo(
    () => pendingMemorials.filter((m) => m.urgent).length,
    [pendingMemorials],
  );
  const grantProposed = selectedMemorial?.proposedSilver ?? 0;
  const grantAmount = grantAmounts[selectedMemorial?.id ?? ''] ?? grantProposed;
  const grantMax = Math.min(state.imperialPurser?.balance ?? 0, Math.round(grantProposed * 1.5));
  const grantRatio = grantProposed > 0 ? grantAmount / grantProposed : 1;
  /** 赐婚指定通道：当前可指定的适龄未婚官员 */
  const nominatableOfficials = selectedMemorial?.kind === 'marriage_shortlist'
    ? getNominatableOfficials(state)
    : [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:h-[calc(100dvh-176px)] lg:min-h-[520px] lg:items-stretch">
      {/* 左侧：紫檀奏折匣独立滚动队列 */}
      <div className="lg:col-span-5 content-paper-brocade border border-[rgba(154,122,68,0.34)] shadow-[0_6px_20px_rgba(27,22,19,0.08)] flex flex-col lg:h-full lg:min-h-0">
        <div className="shrink-0 px-4 py-3 panel-header-brocade border-b border-[rgba(154,122,68,0.28)] flex items-center justify-between gap-2">
          <span className="plaque-font text-[15px] tracking-wider text-[var(--color-ink)]">待批奏折匣</span>
          <span className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)] flex items-center gap-2.5">
            {urgentCount > 0 && (
              <span className="px-1.5 py-0.5 bg-[var(--color-cinnabar)] text-[#FFF9F0] border border-[rgba(226,194,126,0.45)] font-semibold leading-none">急递 {urgentCount}</span>
            )}
            <span>共 {pendingMemorials.length} 件</span>
          </span>
        </div>
        <div className="p-2.5 space-y-2 lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain">
          {pendingMemorials.length === 0 ? (
            <div className="p-8 bg-[var(--color-paper-bright)] border border-[rgba(138,108,62,0.24)] text-center">
              <ScrollText className="w-6 h-6 mx-auto text-[var(--color-ochre)]/70 mb-2" />
              <div className="font-serif text-base font-semibold text-[var(--color-ink)]">御案已清</div>
              <p className="text-xs text-[var(--color-ink-muted)] mt-1">
                {emptyHint}
              </p>
            </div>
          ) : (
            pendingMemorials.map((m) => {
              const isSelected = selectedMemorial?.id === m.id;
              const kindLabel = getMemorialKindLabel(m.kind);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    if (selectedMemorial?.id !== m.id) playSound('page');
                    setSelectedId(m.id);
                  }}
                  className={`w-full text-left p-3.5 border transition-all ${
                    isSelected
                      ? 'bg-gradient-to-b from-[#FFFDF7] to-[#F7EEDD] border-[var(--color-cinnabar)] shadow-[0_4px_14px_rgba(123,29,30,0.14),inset_0_2px_0_var(--color-cinnabar)]'
                      : m.urgent
                      ? 'bg-[#FFFDF9] border-[rgba(161,42,43,0.34)] hover:border-[var(--color-cinnabar)] hover:shadow-[0_3px_10px_rgba(123,29,30,0.1)]'
                      : 'bg-[#FAF6EC] border-[rgba(138,108,62,0.24)] hover:border-[rgba(154,99,36,0.52)] hover:bg-[#FFFDF9]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-[var(--color-ink-muted)] mb-1">
                    <span className={m.urgent ? 'text-[var(--color-cinnabar)] font-serif font-semibold' : 'font-serif'}>
                      {m.urgent ? '急递 · ' : ''}{kindLabel}
                    </span>
                    <span className="font-mono tabular-nums">第 {m.turn} 季</span>
                  </div>
                  <div className="font-serif font-bold text-sm text-[var(--color-ink)] mb-1">
                    {m.title}
                  </div>
                  <div className="text-xs text-[var(--color-ink-soft)]">
                    {displayOfficeText(state, m.senderOffice)}{!isRedundantSenderName(state, m.senderName, m.senderOffice, m.senderId) && <> <PersonNameLink state={state} name={m.senderName} preferredId={m.senderId} kind="official" inspectors={inspectors} /></>} · {m.groupAttitude ? '朝臣群体' : FACTION_META[m.senderFaction].name}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* 右侧：奏章御览与朱批独立滚动御案卷轴 */}
      <div className="lg:col-span-7 content-paper-brocade border border-[rgba(154,122,68,0.38)] border-t-[3px] border-t-[var(--color-cinnabar)] shadow-[0_8px_26px_rgba(27,22,19,0.09),inset_0_1px_0_rgba(255,255,255,0.92)] flex flex-col lg:h-full lg:min-h-0">
        {selectedMemorial ? (
          <>
            <div className="shrink-0 px-6 py-4 panel-header-brocade border-b border-[rgba(154,122,68,0.28)]">
              <div className="flex items-center justify-between gap-2 text-xs text-[var(--color-ink-muted)] mb-1">
                <span className={selectedMemorial.urgent ? 'text-[var(--color-cinnabar)] font-serif font-bold' : 'font-serif text-[var(--color-ochre)]'}>
                  {selectedMemorial.urgent ? '急递 · ' : ''}{getMemorialKindLabel(selectedMemorial.kind)}
                </span>
                <span className="font-mono tabular-nums">第 {selectedMemorial.turn} 季</span>
              </div>
              <h3 className="font-serif text-xl font-bold tracking-wide text-[var(--color-ink)]">
                {selectedMemorial.title}
              </h3>
            </div>
            <div
              ref={readingScrollRef}
              className="p-6 md:p-7 space-y-5 lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain"
            >
              <div className="pb-4 border-b border-[rgba(138,108,62,0.22)]">
                <MemorialSenderCard
                  state={state}
                  memorial={selectedMemorial}
                  inspectors={inspectors}
                  onInspectOffice={onInspectOffice}
                />
              </div>

            <FoldableBody text={selectedMemorial.body} />

                {/* 两批折联名上奏：文／武考课折与轮转折分别联名署（吏部尚书＋尚书令、兵部尚书＋枢密使） */}
                {selectedMemorial.coSigners && selectedMemorial.coSigners.length > 0 && (
                  <div className="p-3 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.1)] text-xs text-[var(--color-ink-soft)] leading-relaxed">
                    <span className="font-serif font-semibold text-[var(--color-ink)]">联名具奏：</span>
                    {selectedMemorial.coSigners.join('、')}
                  </div>
                )}

                {/* 联名附署：枢密兵部联名请筑北疆长城等联名折，展示共同署名官署与姓名 */}
                {selectedMemorial.kind !== 'high_office_recommendation' &&
                  selectedMemorial.coSignatures && selectedMemorial.coSignatures.length > 0 && (
                    <div className="p-3 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.1)] text-xs text-[var(--color-ink-soft)] leading-relaxed">
                      <span className="font-serif font-semibold text-[var(--color-ink)]">联名附署：</span>
                      {selectedMemorial.coSignatures.map((s, i) => (
                        <span key={i}>
                          {i > 0 && '、'}
                          {s.office}{s.name && s.name !== s.office ? s.name : ''}
                        </span>
                      ))}
                    </div>
                  )}

                {/* 枢密院录案：战后裁定折附议，裁定权仍在宣政殿 */}
                {selectedMemorial.shumiDossierNote && (
                  <div className="p-4 bg-[var(--color-paper-muted)] border-l-2 border-[var(--color-cinnabar)] text-xs text-[var(--color-ink-soft)] leading-relaxed whitespace-pre-line">
                    <div className="font-serif font-bold text-[var(--color-ink)] mb-1">枢密院录案 · 附议</div>
                    {selectedMemorial.shumiDossierNote}
                  </div>
                )}

                {/* 三省议处覆议：已议处的折子显示建议，玩家可照准或改判 */}
                {selectedMemorial.councilProposal && (
                  <div className="p-3 bg-[var(--color-paper-muted)] border border-[var(--color-paper-deep)] text-xs leading-relaxed">
                    <div className="font-semibold text-[var(--color-ink)] mb-1">有司覆奏 · {selectedMemorial.councilProposal.proposerName}</div>
                    <div className="text-[var(--color-ink-soft)]">{selectedMemorial.councilProposal.text}</div>
                    <div className="text-[11px] text-[var(--color-ink-muted)] mt-1.5">所议派系：{FACTION_META[selectedMemorial.councilProposal.stanceFaction].name} · {selectedMemorial.councilProposal.stanceNote}</div>
                  </div>
                )}

                {/* County Recommendation Box (strictly NO self-pick dropdown!) */}
                {selectedMemorial.kind === 'county_recommendation' && selectedMemorial.candidate && (
                  <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-2 text-xs">
                    <div className="font-serif text-sm font-semibold text-[var(--color-ink)]">
                      道府举荐名单
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[var(--color-ink-soft)]">
                      <div>候选人：<strong className="text-[var(--color-ink)]"><PersonNameLink state={state} name={selectedMemorial.candidate.name} preferredId={selectedMemorial.id} kind="candidate" inspectors={inspectors} showArchiveIcon /></strong></div>
                      <div>拟任地：{selectedMemorial.countyName}</div>
                      <div>家世履历：{selectedMemorial.candidate.hometownNote}</div>
                      <div>公开乡评：{selectedMemorial.candidate.reputationNote}</div>
                      <div>
                        真实底细：<span>未详（须遣巡按御史或巡察中使核查方可知晓）</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* 皇城司相关密档：事前广域耳目或中使密查所得，未必针对本案、未必属实。
                    2026-12-02：弹劾/移文折改称"御前密参"，明确未入法司；须函询/移文方可作按验之据。 */}
                {(() => {
                  // 移文折正文已列密档摘抄，不再重复展示御前密参
                  if (selectedMemorial.kind === 'huangchengsi_transfer') return null;
                  const isImpeach = selectedMemorial.kind === 'official_impeachment';
                  const candId = selectedMemorial.candidate?.id ?? selectedMemorial.yinCandidate?.id;
                  const countyId = selectedMemorial.countyId;
                  const officialId = selectedMemorial.targetOfficialId ?? selectedMemorial.transferTargetOfficialId;
                  const keys = [
                    candId ? `candidate:${candId}` : '',
                    countyId ? `county:${countyId}` : '',
                    officialId ? `official:${officialId}` : '',
                  ].filter(Boolean);
                  if (keys.length === 0) return null;
                  const allLogs = (state.intelligence?.surveillanceLog ?? []).filter((l) =>
                    l.refKeys?.some((k) => keys.includes(k))
                  );
                  // 已随公文移交法司者，在御前密参中隐去（台账另列在案）
                  const movedKeys = new Set(
                    (state.impeachments ?? [])
                      .find((c) => c.id === selectedMemorial.impeachmentCaseId)?.transferredDossiers
                      ?.map((d) => `${d.turn}|${d.text}`) ?? []
                  );
                  const logs = allLogs.filter((l) => !movedKeys.has(`${l.turn}|${l.text}`)).slice(-4).reverse();
                  if (logs.length === 0) return null;
                  // 展示分离：勾当皇城司公事署名者为皇城司耳目／中使密查所录；无署名者为澄闻殿问对、召对或覆核留痕，
                  // 不冒充皇城司密档，亦不得以察微局未置之身自称「风闻佐证」。
                  const hcsLogs = logs.filter((l) => Boolean(l.reporterName));
                  const dialogueLogs = logs.filter((l) => !l.reporterName);
                  const renderLog = (l: NonNullable<typeof logs>[number], i: number, suffix: string) => {
                    const key = `${selectedMemorial.id}_${suffix}_${l.turn}_${i}`;
                    const status = getDossierStatus(state, l);
                    const corroboration = getDossierCorroborationLabel(state, l);
                    const statusTone = status === '核验不符作废'
                      ? 'text-[var(--color-ink-muted)]'
                      : status === '已移交法司'
                      ? 'text-[var(--color-jade)]'
                      : status === '密档待移'
                      ? 'text-[var(--color-ochre)]'
                      : 'text-[var(--color-cinnabar)]';
                    return (
                      <div key={key} className="pl-3 border-l-2 border-[rgba(31,28,24,0.2)] text-[var(--color-ink-soft)] leading-relaxed">
                        <span className="font-mono tabular-nums text-[var(--color-ink-muted)]">第 {l.turn} 季 · </span>
                        <span className={statusTone}>［{status}］</span>
                        {corroboration && <span className={corroboration === '互见抵牾' ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink-muted)]'}>［{corroboration}］</span>}
                        {memorialIntelLine(l.text)}
                        {l.reporterName ? <span className="text-[var(--color-ink-muted)]">（勾当皇城司公事{l.reporterName}）</span> : null}
                      </div>
                    );
                  };
                  return (
                    <div className="space-y-2">
                      {hcsLogs.length > 0 && (
                        <div className={`p-4 bg-[var(--color-paper)] border space-y-2 text-xs ${isImpeach ? 'border-[var(--color-ink-muted)] border-l-2' : 'border-[rgba(31,28,24,0.12)]'}`}>
                          <div className="font-serif text-sm font-semibold text-[var(--color-ink)]">
                            {isImpeach ? '御前密参 · 皇城司卷宗（未入法司）' : '皇城司相关密档（事前风闻／密查在案）'}
                          </div>
                          <div className="text-[var(--color-ink-muted)] leading-relaxed">
                            {isImpeach
                              ? '以下为皇城司直达御前之密记，外朝不得与闻、法司亦未得见；付勘时三法司函询本司，以公文移送后方作按验之据。'
                              : '以下为皇城司平日耳目或中使密查所录，未必针对本案、亦未必属实；请自行判断其价值，不可径作实据。'}
                          </div>
                          {hcsLogs.map((l, i) => renderLog(l, i, 'hcs'))}
                        </div>
                      )}
                      {dialogueLogs.length > 0 && (
                        <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-2 text-xs">
                          <div className="font-serif text-sm font-semibold text-[var(--color-ink)]">
                            问对与覆核在案（非皇城司耳目）
                          </div>
                          <div className="text-[var(--color-ink-muted)] leading-relaxed">
                            以下为澄闻殿问对、紫宸殿召对或御史按验所留之记录，并非皇城司密探所报；不可充作风闻佐证，亦不可径作实据。
                          </div>
                          {dialogueLogs.map((l, i) => renderLog(l, i, 'dlg'))}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* 荫叙子弟名册：恩荫只可准/驳或遣使查家风；难荫为恤典特旨、不受名额所限 */}
                {(selectedMemorial.kind === 'yin_petition'
                  || selectedMemorial.kind === 'yin_investigation'
                  || selectedMemorial.kind === 'nanyin_petition') && selectedMemorial.yinCandidate && (
                  <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-2 text-xs">
                    <div className="font-serif text-sm font-semibold text-[var(--color-ink)]">
                      {selectedMemorial.kind === 'nanyin_petition'
                        ? '难荫子弟 · 死事恤典（特旨荫子，不受恩荫名额所限）'
                        : '恩荫子弟 · 门第请托（任免权在天子，只可准驳）'}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[var(--color-ink-soft)]">
                      <div>被荫子弟：<strong className="text-[var(--color-ink)]"><PersonNameLink state={state} name={selectedMemorial.yinCandidate.name} preferredId={selectedMemorial.id} kind="candidate" inspectors={inspectors} showArchiveIcon /></strong></div>
                      <div>门第说明：{selectedMemorial.yinFamilyNote}</div>
                      <div>派系继承：{selectedMemorial.yinStanceFaction ? FACTION_META[selectedMemorial.yinStanceFaction].name : '未详'}</div>
                      <div>入仕之途：荫补 · 量才送入{selectedMemorial.nanyinAcademy ?? (selectedMemorial.yinCandidate.military > selectedMemorial.yinCandidate.admin ? '武英院' : '翰林院')}，视同科举三甲教习</div>
                      <div>乡评：{selectedMemorial.yinCandidate.reputationNote}</div>
                      {selectedMemorial.kind === 'nanyin_petition'
                        ? <div>恤典：难荫非常之典，不占恩荫名额</div>
                        : <div>名额：{selectedMemorial.yinQuotaNote}</div>}
                      {selectedMemorial.kind !== 'nanyin_petition' && (
                        <div className="sm:col-span-2">
                          家风底细：{selectedMemorial.yinInvestigated
                            ? '已遣使核查，详见奏章正文。'
                            : '未详（须遣御史/中使查其家风与子弟行止，再定准驳）'}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {(selectedMemorial.kind === 'high_office_recommendation' || selectedMemorial.kind === 'prefecture_recommendation' || selectedMemorial.kind === 'long_vacancy_recommendation' || selectedMemorial.kind === 'guanfeng_recommendation' || selectedMemorial.kind === 'acting_review') && selectedMemorial.nominees && (
                  <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-3 text-xs">
                    <div className="font-serif text-sm font-semibold text-[var(--color-ink)]">
                      {selectedMemorial.kind === 'acting_review' ? '铨选合例名单 · 权署去留' : '诸臣荐举名单 · 任免权在天子'}
                    </div>
                    {selectedMemorial.kind === 'high_office_recommendation' && selectedMemorial.clerkNote && (
                      <div className="text-[var(--color-ink-soft)] leading-relaxed border-b border-[rgba(31,28,24,0.08)] pb-2">
                        {selectedMemorial.clerkNote}
                      </div>
                    )}
                    {selectedMemorial.nominees.map((n, idx) => (
                      <NomineeCard key={n.candidateId} idx={idx} n={n} state={state} inspectors={inspectors} targetOfficeId={selectedMemorial.targetOfficeId} />
                    ))}
                    {selectedMemorial.kind === 'high_office_recommendation' && selectedMemorial.coSignatures && selectedMemorial.coSignatures.length > 0 && (
                      <div className="p-3 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.1)]">
                        <div className="font-medium text-[var(--color-ink)] mb-1">本系联名附署</div>
                        <SignatureNote summary={buildSignatureSummary(
                          { endorsements: selectedMemorial.coSignatures.map((s) => ({ name: s.name, office: s.office, faction: s.faction, note: s.note })) },
                          [],
                          state.tutorial?.eunuchName ?? '王谨',
                        )} state={state} inspectors={inspectors} />
                      </div>
                    )}
                    {selectedMemorial.kind === 'high_office_recommendation' && selectedMemorial.selfNominationByShijia && (
                      <div className="p-3 bg-[var(--color-paper-bright)] border border-[var(--color-ochre)]/40 text-[var(--color-ink-soft)] leading-relaxed">
                        世家自陈：门下封驳之职，旧例多取衣冠旧族，敢以本派贤者自荐。
                      </div>
                    )}
                    {selectedMemorial.kind === 'high_office_recommendation' && (
                      <div className="text-[var(--color-ink-muted)]">
                        按您的意思，从荐中择人或自择人选，皆为天子任免之权，不因此减损任何派系忠诚；唯破格授非本官倾向派系方有朝议反弹。
                      </div>
                    )}
                    {/* 内侍省录要落款：只司传奏纪录，不参可否（与朱批汇总同一数据源） */}
                    <div className="text-right text-[11px] text-[var(--color-cinnabar)] font-serif border-t border-[rgba(31,28,24,0.08)] pt-2">
                      {buildSignatureSummary({}, [], state.tutorial?.eunuchName ?? '王谨').eunuchNote}
                    </div>
                  </div>
                )}

                {/* 考课折（优叙/劾处/近臣）结构化名单：正文之外逐人列考等、分数与拟补阙，姓名可点卷宗 */}
                {(selectedMemorial.kind === 'appraisal_report' || selectedMemorial.kind === 'appraisal_censure' || selectedMemorial.kind === 'courtier_appraisal')
                  && selectedMemorial.appraisalEntries && selectedMemorial.appraisalEntries.length > 0 && (
                  <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-2 text-xs">
                    <div className="font-serif text-sm font-semibold text-[var(--color-ink)]">
                      {selectedMemorial.kind === 'appraisal_censure' ? '劾处名单 · 下下议处'
                        : selectedMemorial.kind === 'courtier_appraisal' ? '近臣考课名单 · 殿前司/皇城司/宗正/内侍'
                        : '优叙名单 · 有阙可迁者'}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {selectedMemorial.appraisalEntries.map((e) => {
                        const off = state.officials[e.officialId];
                        return (
                          <PersonCard
                            key={e.officialId}
                            layout="row"
                            compact
                            tone="default"
                            portraitSrc={getUnassignedPortrait(off, e.vacancyOfficeId, e.officeLabel)}
                            portraitAlt={e.name}
                            name={<PersonNameLink state={state} name={e.name} preferredId={e.officialId} kind="official" inspectors={inspectors} />}
                            role={e.officeLabel}
                            status={
                              <span className={`font-medium ${e.grade === '下下' ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-jade)]'}`}>
                                {e.grade} · {e.score}分
                              </span>
                            }
                            meta={[
                              e.vacancyOfficeId ? `拟补 ${displayOfficeText(state, e.vacancyOfficeId)}` : '',
                              e.warExempt ? '战地暂缓议处' : '',
                              e.guardExempt ? '宗室世掌禁军免议' : '',
                            ].filter(Boolean).join(' · ') || undefined}
                          />
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 第一批考课折：逐人列五等、本届俸禄增减与处置结论，点名连续两考中下 */}
                {(selectedMemorial.kind === 'appraisal_report' || selectedMemorial.kind === 'courtier_appraisal')
                  && selectedMemorial.appraisalDecisions && selectedMemorial.appraisalDecisions.length > 0 && (
                  <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-2 text-xs">
                    <div className="font-serif text-sm font-semibold text-[var(--color-ink)]">
                      {selectedMemorial.appraisalTrack === 'military' ? '武官考课名录'
                        : selectedMemorial.kind === 'courtier_appraisal' ? '近臣考课名录'
                          : '文官考课名录'} · {selectedMemorial.appraisalDecisions.length}员
                    </div>
                    <div className="text-[11px] text-[var(--color-ink-muted)]">
                      本届俸禄增减止于本次考课周期，下届重评；地方正六品县级下下及连续两考中下已依例不经朱批自动削职为民。
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {selectedMemorial.appraisalDecisions.map((d) => {
                        const off = state.officials[d.officialId];
                        const salaryTag = d.salaryDelta === 1 ? '俸禄加两成'
                          : d.salaryDelta === -1 ? '俸禄减两成' : '俸禄不变';
                        return (
                          <PersonCard
                            key={d.officialId}
                            layout="row"
                            compact
                            tone="default"
                            portraitSrc={getUnassignedPortrait(off, d.targetOfficeId, d.officeLabel)}
                            portraitAlt={d.name}
                            name={<PersonNameLink state={state} name={d.name} preferredId={d.officialId} kind="official" inspectors={inspectors} />}
                            role={d.officeLabel}
                            status={
                              <span className={`font-medium ${d.grade === '下下' || d.consecutiveLowMiddle ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-jade)]'}`}>
                                {d.grade} · {d.score}分
                              </span>
                            }
                            meta={[
                              d.consecutiveLowMiddle ? '连续两考中下·视同下等' : '',
                              salaryTag,
                              d.targetOfficeLabel ? `拟补 ${d.targetOfficeLabel}` : '',
                              d.provisional ? '加「权」字署理' : '',
                              d.warExempt ? '战地暂缓升调' : '',
                              d.guardExempt ? '宗室世掌禁军免议' : '',
                            ].filter(Boolean).join(' · ') || undefined}
                          />
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 强制拔擢随第一批考课折落位；同分争阙钦定折仅旧档兼容（新档已撤销）；旧档轮转折兼容 */}
                {(selectedMemorial.kind === 'appraisal_report' || selectedMemorial.kind === 'rotation_report' || selectedMemorial.kind === 'contested_slot_choice')
                  && ((selectedMemorial.forcedPromotions && selectedMemorial.forcedPromotions.length > 0)
                    || (selectedMemorial.contestedSlots && selectedMemorial.contestedSlots.length > 0)) && (
                  <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-2 text-xs">
                    {selectedMemorial.forcedPromotions && selectedMemorial.forcedPromotions.length > 0 && (
                      <>
                        <div className="font-serif text-sm font-semibold text-[var(--color-ink)]">
                          连续两考上上强制拔擢 · {selectedMemorial.forcedPromotions.length}员
                        </div>
                        {selectedMemorial.forcedPromotions.map((f) => (
                          <div key={f.officialId} className="text-[var(--color-ink-soft)]">
                            <PersonNameLink state={state} name={f.name} preferredId={f.officialId} kind="official" inspectors={inspectors} />
                            ：{f.fromOfficeLabel} → {f.toOfficeLabel}
                            {f.replacedName ? `（让位于${f.replacedName}，先降一级实授，无阙入待制录）` : ''}
                          </div>
                        ))}
                      </>
                    )}
                    {selectedMemorial.contestedSlots && selectedMemorial.contestedSlots.length > 0 && (
                      <>
                        <div className="font-serif text-sm font-semibold text-[var(--color-ink)] pt-1">
                          同分争阙 · 待圣裁钦定
                        </div>
                        {selectedMemorial.contestedSlots.map((c) => (
                          <div key={c.officeId} className="text-[var(--color-ink-soft)]">
                            {c.officeLabel}：{c.candidates.map((x) => x.name).join('、')}（考等相同，请于朱批中钦定一人）
                          </div>
                        ))}
                      </>
                    )}
                  </div>
                )}

                {/* 全员轮转：整组方案为主、逐组展开详情 */}
                {selectedMemorial.kind === 'rotation_report' && selectedMemorial.rotationPlans && selectedMemorial.rotationPlans.length > 0 && (
                  <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-2 text-xs">
                    {(() => {
                      const entries = selectedMemorial.rotationEntries ?? [];
                      const moved = new Set(selectedMemorial.rotationPlans!.flatMap((g) => g.moves.map((m) => m.officialId)));
                      const exempt = entries.filter((e) => e.warExempt).length;
                      const retained = entries.length - moved.size - exempt;
                      return (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pb-1 border-b border-[rgba(31,28,24,0.10)] text-[var(--color-ink-soft)]">
                          <span className="font-serif font-semibold text-[var(--color-ink)]">本届参与更调 {entries.length} 员</span>
                          <span>实迁 {moved.size} 员</span>
                          <span>战事暂缓 {exempt} 员</span>
                          <span>暂留待阙 {Math.max(0, retained)} 员</span>
                        </div>
                      );
                    })()}
                    <div className="font-serif text-sm font-semibold text-[var(--color-ink)]">
                      全员更调方案 · {selectedMemorial.rotationPlans.length}组 /
                      {selectedMemorial.rotationPlans.reduce((n, g) => n + g.moves.length, 0)}员
                    </div>
                    {/* 按类型分组，每类默认只显前 5 组，避免 72 组平铺刷屏；组内仍可逐组展开详情 */}
                    <div className="space-y-3">
                      {(['swap', 'chain', 'vacancy'] as const).map((type) => {
                        const group = selectedMemorial.rotationPlans!.map((g, gi) => ({ g, gi })).filter(({ g }) => g.type === type);
                        if (!group.length) return null;
                        const typeOpen = expandedRotationTypes[`${selectedMemorial.id}:${type}`] ?? false;
                        const visible = typeOpen ? group : group.slice(0, 5);
                        const hidden = group.length - visible.length;
                        return (
                          <div key={type} className="space-y-2">
                            <div className="flex items-center justify-between gap-2 border-b border-[rgba(31,28,24,0.10)] pb-1">
                              <span className="font-serif text-[var(--color-ink)]">
                                {ROTATION_PLAN_TYPE_LABELS[type]} · {group.length}组
                              </span>
                              {hidden > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setExpandedRotationTypes((prev) => ({ ...prev, [`${selectedMemorial.id}:${type}`]: true }))}
                                  className="text-[11px] text-[var(--color-ink-muted)] hover:text-[var(--color-cinnabar)] underline whitespace-nowrap"
                                >
                                  展开余下{hidden}组
                                </button>
                              )}
                              {typeOpen && group.length > 5 && (
                                <button
                                  type="button"
                                  onClick={() => setExpandedRotationTypes((prev) => ({ ...prev, [`${selectedMemorial.id}:${type}`]: false }))}
                                  className="text-[11px] text-[var(--color-ink-muted)] hover:text-[var(--color-cinnabar)] underline whitespace-nowrap"
                                >
                                  收起
                                </button>
                              )}
                            </div>
                            {visible.map(({ g, gi }) => {
                              const expandKey = `${selectedMemorial.id}:${g.id}`;
                              const open = expandedRotationPlans[expandKey] ?? false;
                              return (
                                <div key={g.id} className="p-2 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.08)] space-y-1">
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <div className="font-medium text-[var(--color-ink)]">
                                        {gi + 1}. {g.label}
                                      </div>
                                      <div className="text-[11px] text-[var(--color-ink-soft)]">{g.note}</div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        playSound('wood');
                                        setExpandedRotationPlans((prev) => ({ ...prev, [expandKey]: !prev[expandKey] }));
                                      }}
                                      className="shrink-0 text-[11px] text-[var(--color-ink-muted)] hover:text-[var(--color-cinnabar)] underline whitespace-nowrap"
                                    >
                                      {open ? '收起详情' : `阅详情（${g.moves.length}）`}
                                    </button>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--color-ink-muted)]">
                                    <span>{g.moves.length}员</span>
                                    {g.hasHeavier && <span className="text-[var(--color-jade)]" title="品级照旧，任地由轻移重（内地→京畿或边境，京畿与边境并为最重阙；州军→府）">含同秩迁重</span>}
                                  </div>
                                  {open && (
                                    <div className="mt-1 pt-1 border-t border-[rgba(31,28,24,0.08)] space-y-1">
                                      {g.moves.map((mv, mi) => (
                                        <div key={`${mv.officialId}:${mi}`} className="flex flex-wrap items-center gap-1 text-[11px] text-[var(--color-ink-soft)]">
                                          <strong className="text-[var(--color-ink)]">
                                            <PersonNameLink state={state} name={mv.name} preferredId={mv.officialId} kind="official" inspectors={inspectors} />
                                          </strong>
                                          <span>{mv.fromOfficeLabel}</span>
                                          <span className="text-[var(--color-cinnabar)]">→</span>
                                          <span>{mv.toOfficeLabel}</span>
                                          <span className="text-[var(--color-ink-muted)]">
                                            （{ROTATION_MOVE_SCOPE_LABELS[mv.scope]} · {mv.moveKind === 'heavier'
                                              ? `迁重${getPostLocationLabel(state, mv.fromOfficeId) && getPostLocationLabel(state, mv.toOfficeId) && getPostLocationLabel(state, mv.fromOfficeId) !== getPostLocationLabel(state, mv.toOfficeId) ? `（${getPostLocationLabel(state, mv.fromOfficeId)}→${getPostLocationLabel(state, mv.toOfficeId)}，品级照旧）` : ''}`
                                              : '平调'}
                                            {mv.appraisal ? ` · 考等${mv.appraisal}` : ''}）
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                    {selectedMemorial.rotationEntries && selectedMemorial.rotationEntries.length > 0 && (() => {
                      const movedIds = new Set(selectedMemorial.rotationPlans!.flatMap((g) => g.moves.map((m) => m.officialId)));
                      return (
                        <details className="mt-2 border-t border-[rgba(31,28,24,0.08)] pt-2">
                          <summary className="cursor-pointer text-[11px] text-[var(--color-ink-muted)] hover:text-[var(--color-cinnabar)] list-none">
                            阅本届参与更调全名单（{selectedMemorial.rotationEntries.length}）▾
                          </summary>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2 text-[var(--color-ink-soft)]">
                            {selectedMemorial.rotationEntries.map((e) => (
                              <div key={e.officialId} className="p-2 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.08)]">
                                <div className="flex items-center justify-between gap-2">
                                  <strong className="text-[var(--color-ink)]">
                                    <PersonNameLink state={state} name={e.name} preferredId={e.officialId} kind="official" inspectors={inspectors} />
                                  </strong>
                                  <span className="text-[11px] text-[var(--color-ink-muted)]">
                                    {e.line === 'military' ? '武' : e.line === 'censor' ? '监察' : '文'} · 本任{e.tenureSeasons}季
                                  </span>
                                </div>
                                <div className="text-[11px] text-[var(--color-ink-muted)]">
                                  {e.officeLabel}
                                  {e.warExempt ? ' · 战事暂缓' : movedIds.has(e.officialId) ? ' · 实迁' : ' · 暂留待阙'}
                                  {e.lastAppraisal ? ` · 考等${e.lastAppraisal}` : ''}
                                </div>
                              </div>
                            ))}
                          </div>
                        </details>
                      );
                    })()}
                  </div>
                )}

                {/* 旧档/旧折：没有结构化方案时仍能看到原入池名单 */}
                {selectedMemorial.kind === 'rotation_report'
                  && (!selectedMemorial.rotationPlans || selectedMemorial.rotationPlans.length === 0)
                  && selectedMemorial.rotationEntries && selectedMemorial.rotationEntries.length > 0 && (
                  <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-2 text-xs">
                    <div className="font-serif text-sm font-semibold text-[var(--color-ink)]">本届参与更调全名单（旧档折）</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[var(--color-ink-soft)]">
                      {selectedMemorial.rotationEntries.map((e) => (
                        <div key={e.officialId} className="p-2 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.08)]">
                          <div className="flex items-center justify-between gap-2">
                            <strong className="text-[var(--color-ink)]">
                              <PersonNameLink state={state} name={e.name} preferredId={e.officialId} kind="official" inspectors={inspectors} />
                            </strong>
                            <span className="text-[11px] text-[var(--color-ink-muted)]">
                              {e.line === 'military' ? '武' : e.line === 'censor' ? '监察' : '文'} · 本任{e.tenureSeasons}季
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--color-ink-muted)]">
                            {e.officeLabel}
                            {e.warExempt ? ' · 战事暂缓' : ''}
                            {e.lastAppraisal ? ` · 考等${e.lastAppraisal}` : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 优等腾阙折结构化名单：逐对列优等官与拟腾位者，姓名可点卷宗 */}
                {selectedMemorial.kind === 'merit_displacement'
                  && selectedMemorial.displacementEntries && selectedMemorial.displacementEntries.length > 0 && (
                  <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-2 text-xs">
                    <div className="font-serif text-sm font-semibold text-[var(--color-ink)]">
                      优等腾阙名单 · 连两考上上而无阙
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[var(--color-ink-soft)]">
                      {selectedMemorial.displacementEntries.map((e) => (
                        <div key={e.meritOfficialId} className="p-2 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.08)] space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <strong className="text-[var(--color-ink)]">
                              <PersonNameLink state={state} name={e.meritName} preferredId={e.meritOfficialId} kind="official" inspectors={inspectors} />
                            </strong>
                            <span className="text-[11px] text-[var(--color-jade)]">连两考上上</span>
                          </div>
                          <div className="text-[11px] text-[var(--color-ink-muted)]">{e.meritOfficeLabel}</div>
                          <div className="text-[11px] text-[var(--color-cinnabar)]">
                            拟腾：
                            <PersonNameLink state={state} name={e.targetName} preferredId={e.targetOfficialId} kind="official" inspectors={inspectors} />
                            （{e.targetOfficeLabel} · 本任{e.targetTenure}季 · 年{e.targetAge}
                            {e.targetGrade ? ` · 考${e.targetGrade}` : ''}{e.canRetireEarly ? ' · 可致仕' : ''}）
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {selectedMemorial.kind === 'shumi_emergency' && selectedMemorial.shumiEmergency && (
                  <div className="p-4 bg-[var(--color-paper)] border border-[var(--color-cinnabar)]/40 space-y-3 text-xs">
                    <div className="font-serif text-sm font-semibold text-[var(--color-cinnabar)]">
                      军国急递 · 三省联荐（逐职补授，两职补齐即结案）
                    </div>
                    {([
                      ['枢密使', selectedMemorial.shumiEmergency.shumishi, 'appoint_shumi_'],
                      ['同知枢密院事', selectedMemorial.shumiEmergency.fushi, 'appoint_fushi_'],
                    ] as const).map(([label, list, prefix]) => (
                      <div key={label} className="space-y-1.5">
                        <div className="font-semibold text-[var(--color-ink)]">{label}</div>
                        {list.length === 0 ? (
                          <div className="text-[var(--color-ink-muted)]">（三省暂无合例人选，可于卷宗自择）</div>
                        ) : list.map((n) => {
                          const already = !selectedMemorial.choices.some((c) => c.id === `${prefix}${n.candidateId}`);
                          const off = state.officials[n.candidateId];
                          return (
                            <PersonCard
                              key={n.candidateId}
                              layout="row"
                              compact
                              tone={already ? 'muted' : 'default'}
                              portraitSrc={getUnassignedPortrait(off, label === '枢密使' ? 'shumishi' : 'shumi_fushi', label)}
                              portraitAlt={n.candidateName}
                              portraitMuted={already}
                              name={<PersonNameLink state={state} name={n.candidateName} preferredId={n.candidateId} kind="official" inspectors={inspectors} />}
                              role={FACTION_META[n.candidateFaction].name}
                              status={<span className="text-[var(--color-ink-muted)]">{already ? '已授' : `荐自${n.nominatorName}`}</span>}
                              details={n.note}
                              className={already ? 'opacity-65' : ''}
                            />
                          );
                        })}
                      </div>
                    ))}
                    <div className="text-[var(--color-ink-muted)]">
                      联名：{selectedMemorial.shumiEmergency.proposers.join('、') || '三省长官'}
                    </div>
                  </div>
                )}

                <div className="pt-4 border-t border-[rgba(31,28,24,0.12)] space-y-2.5">
                  {/* 赐婚/选妃名册：各派系候选（均无负面） */}
                  {selectedMemorial.kind === 'marriage_shortlist' && selectedMemorial.marriageSubjectType === 'prince'
                    && selectedMemorial.marriageLadyCandidates && (
                    <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-3 text-xs">
                      <div className="font-serif text-sm font-semibold text-[var(--color-ink)]">
                        宗正寺海选名册 · 为<PersonNameLink state={state} name={selectedMemorial.marriagePrincessName} preferredId={selectedMemorial.marriagePrincessId} kind="personage" inspectors={inspectors} />钦定王妃
                      </div>
                      <div className="text-[var(--color-ink-muted)] leading-relaxed">
                        宗正寺卿遍择世家良女，各派系具名以闻。钦点其一或令再选，于宗正寺卿并诸候选皆无罚；唯纳妃既成，其家族派系好感乃涨，来年或有子嗣入玉牒。
                      </div>
                      <div className="space-y-2">
                        {selectedMemorial.marriageLadyCandidates.map((c, i) => (
                          <PersonCard
                            key={c.id}
                            layout="row"
                            compact
                            tone="default"
                            portraitSrc={fallbackPortrait(CONSORT_PORTRAITS['贵妃'], c.id)}
                            portraitAlt={c.name}
                            name={`${i + 1}. ${c.name}`}
                            role={FACTION_META[c.faction].name}
                            meta={`${c.age}岁`}
                            details={c.familyNote}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                  {selectedMemorial.kind === 'marriage_shortlist' && selectedMemorial.marriageCandidates && selectedMemorial.marriageSubjectType !== 'prince' && (
                    <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-3 text-xs">
                      <div className="font-serif text-sm font-semibold text-[var(--color-ink)]">
                        宗正寺海选名册 · 为<PersonNameLink state={state} name={selectedMemorial.marriagePrincessName} preferredId={selectedMemorial.marriagePrincessId} kind="personage" inspectors={inspectors} />钦定驸马
                      </div>
                      <div className="text-[var(--color-ink-muted)] leading-relaxed">
                        宗正寺卿遍择天下适龄良士，各派系具名以闻。钦点其一、令再选或另行指定，于宗正寺卿并诸候选皆无罚；唯赐婚既成，其家族忠诚与派系好感乃涨。
                      </div>
                      <div className="space-y-2">
                        {selectedMemorial.marriageCandidates.map((c, i) => (
                          <PersonCard
                            key={c.officialId}
                            layout="row"
                            compact
                            tone="default"
                            portraitSrc={getOfficialDisplayPortrait(state, state.officials[c.officialId] ?? { officeLabel: c.officeLabel })}
                            portraitAlt={c.name}
                            name={(
                              <>
                                {i + 1}. <PersonNameLink state={state} name={c.name} preferredId={c.officialId} kind="official" inspectors={inspectors} />
                              </>
                            )}
                            role={c.officeLabel}
                            meta={`${FACTION_META[c.faction].name} · ${c.age}岁`}
                            details={c.familyNote}
                          />
                        ))}
                      </div>
                      {/* 指定通道：独立于名单，从全部适龄未婚官员中钦点 */}
                      <div className="pt-2 border-t border-[rgba(31,28,24,0.1)] space-y-2">
                        <div className="text-[var(--color-ink-soft)]">若不欲取名单中人，可径行指定在册适龄未婚官员：</div>
                        <div className="flex flex-wrap gap-2">
                          <select
                            value={nominatedOfficialId}
                            onChange={(e) => setNominatedOfficialId(e.target.value)}
                            className="flex-1 min-w-[200px] px-2 py-1.5 text-xs border border-[rgba(31,28,24,0.25)] bg-[var(--color-paper-bright)] text-[var(--color-ink)]"
                          >
                            <option value="">— 选择官员 —</option>
                            {nominatableOfficials.map((o) => (
                              <option key={o.id} value={o.id}>{o.label}</option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={!nominatedOfficialId}
                            onClick={() => {
                              if (nominatedOfficialId) onResolveMemorial(selectedMemorial.id, `marry_${nominatedOfficialId}`);
                            }}
                            className="btn-base btn-primary btn-sm"
                          >
                            赐婚此人
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {onReferCouncil && !selectedMemorial.councilHandled && (
                    <button
                      type="button"
                      onClick={() => onReferCouncil(selectedMemorial.id)}
                      className="btn-base btn-secondary btn-sm w-full mb-3 border-dashed"
                    >
                      命内侍都知发此折于三省议处
                    </button>
                  )}
                  {selectedMemorial && onConveneTuitui && canConveneRejectedDebate(state, selectedMemorial.id) && (
                    <div className="mb-3 p-3 bg-[var(--color-paper-muted)] border border-[var(--color-cinnabar)]/40 space-y-1.5">
                      <div className="text-xs font-serif font-bold text-[var(--color-ink)]">所荐未惬圣意？</div>
                      <div className="text-[11px] text-[var(--color-ink-soft)] leading-relaxed">
                        可就此折下诏廷推商议：令百官别举，得荐多者三人候圣择，亦可另点他人；改授后原折驳结。占本季一次主动廷议额度。
                      </div>
                      <button
                        type="button"
                        disabled={activeDebateUsedThisSeason(state)}
                        onClick={() => onConveneTuitui(selectedMemorial.id)}
                        className="btn-base btn-accent btn-sm"
                      >
                        {activeDebateUsedThisSeason(state) ? '本季廷议额度已用' : '发起廷推商议'}
                      </button>
                    </div>
                  )}
                  {selectedMemorial.customAmountField && (
                    <div className="mb-3 p-3 border border-[var(--color-cinnabar)] bg-[rgba(154,99,36,0.06)]">
                      <label className="block text-xs text-[var(--color-ink-soft)] mb-2">
                        御笔酌定拨付数目（户部所拟 {formatSilver(grantProposed)} · 内帑现银 {formatSilver(state.imperialPurser?.balance ?? 0)}）
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={grantMax}
                        step={100}
                        value={grantAmount}
                        onChange={(e) => setGrantAmounts({
                          ...grantAmounts,
                          [selectedMemorial.id]: Math.min(grantMax, Math.max(0, Math.round(Number(e.target.value) || 0))),
                        })}
                        className="w-full px-2.5 py-2 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.2)] text-[var(--color-ink)]"
                      />
                      <div className="mt-1.5 text-[11px] text-[var(--color-ink-muted)]">
                        {grantRatio >= 1
                          ? '如数或加拨：不损好感，上奏派系称颂'
                          : grantRatio >= 0.8
                            ? '削减不足两成：上奏派系好感略损'
                            : grantRatio >= 0.5
                              ? '削减二至五成：上奏派系颇有怨色'
                              : '削减过半：上奏派系深以为憾'}
                      </div>
                    </div>
                  )}
                  {/* 分组册立——皇后/贵妃/淑妃（或德妃/贤妃）各择一人 */}
                  {selectedMemorial.consortSelectionGroups && selectedMemorial.consortSelectionGroups.length > 0 && (() => {
                    const groups = selectedMemorial.consortSelectionGroups;
                    const picks = consortPicks[selectedMemorial.id] ?? groups.map(() => 0);
                    const allPicked = picks.length === groups.length && groups.every((g, i) => Number.isInteger(picks[i]) && picks[i] >= 0 && picks[i] < g.candidates.length);
                    return (
                      <div className="mb-4 space-y-3">
                        <div className="text-xs font-medium text-[var(--color-ink-muted)]">逐档钦定后妃</div>
                        {groups.map((g, gi) => (
                          <div key={`${selectedMemorial.id}-${g.rank}`} className="border border-[rgba(31,28,24,0.15)] p-2.5 bg-[var(--color-paper)]">
                            <div className="text-xs font-serif font-bold text-[var(--color-ink)] mb-2">{g.title} · 择一</div>
                            <div className="space-y-2">
                              {g.candidates.map((c, ci) => {
                                const active = picks[gi] === ci;
                                const sameFactionAsEmpress = g.rank !== '皇后' && (() => {
                                  const empGroup = groups.find((x) => x.rank === '皇后');
                                  const empPick = picks[groups.indexOf(empGroup!)];
                                  return empGroup?.candidates[empPick]?.familyFaction === c.familyFaction;
                                })();
                                const pickCandidate = () => setConsortPicks({
                                  ...consortPicks,
                                  [selectedMemorial.id]: groups.map((_, i) => i === gi ? ci : (picks[i] ?? 0)),
                                });
                                return (
                                  <PersonCard
                                    key={c.id}
                                    layout="row"
                                    compact
                                    tone="default"
                                    selected={active}
                                    onClick={pickCandidate}
                                    portraitSrc={fallbackPortrait(CONSORT_PORTRAITS[g.rank] ?? CONSORT_PORTRAITS['贵妃'], c.id)}
                                    portraitAlt={c.name}
                                    name={c.name}
                                    role={FACTION_META[c.familyFaction].name}
                                    status={sameFactionAsEmpress ? (
                                      <span className="text-[var(--color-cinnabar)]">与皇后同族，后族势力更集中</span>
                                    ) : undefined}
                                    meta={`${c.familyNote} · ${c.trait} · ${getQualitativeLooks(c.talent)} · 年 ${c.age} 岁`}
                                    actions={(
                                      <button
                                        type="button"
                                        onClick={pickCandidate}
                                        className={`btn-base btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                                      >
                                        {active ? '已择' : '选定'}
                                      </button>
                                    )}
                                  />
                                );
                              })}
                            </div>
                          </div>
                        ))}
                        <button
                          type="button"
                          disabled={!allPicked}
                          onClick={() => onResolveMemorial(selectedMemorial.id, `set:${picks.join(':')}`)}
                          className="btn-base btn-primary btn-md w-full"
                        >
                          钦定册立
                        </button>
                      </div>
                    );
                  })()}
                  <ResidenceCountyPicker
                    key={selectedMemorial.id}
                    state={state}
                    memorial={selectedMemorial}
                    onResolve={(choiceId) => onResolveMemorial(selectedMemorial.id, choiceId)}
                  />
                  <div className="text-xs font-medium text-[var(--color-ink-muted)] mb-2">御笔朱批裁决</div>
                  {selectedMemorial.choices.filter((ch) => ch.id !== 'marriage_nomination').map((ch) => {
                    // 零耗银选项不受国库盈亏影响：国库为负时 0 > 负数会把所有免费折子误禁用
                    const costSilver = ch.costSilver ?? 0;
                    const lacksSilver = costSilver > 0 && costSilver > state.treasury;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        disabled={lacksSilver}
                        onClick={() => onResolveMemorial(selectedMemorial.id, ch.id, grantAmount)}
                        className="w-full text-left p-3.5 border border-[rgba(31,28,24,0.22)] bg-[var(--color-paper)] hover:border-[var(--color-cinnabar)] hover:bg-[var(--color-paper-muted)] text-[var(--color-ink)] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 disabled:bg-[#EFEAE0] disabled:text-[#9A8F7E] disabled:border-[rgba(96,84,68,0.22)] disabled:cursor-not-allowed"
                      >
                        <div>
                          <div className="text-sm font-medium">{ch.label}</div>
                          {ch.hint && (
                            <div className="text-xs mt-0.5 text-[var(--color-ink-muted)]">
                              {ch.hint}
                            </div>
                          )}
                        </div>
                        <div className="text-xs font-mono tabular-nums whitespace-nowrap shrink-0">
                          {ch.costSilver ? `银-${formatSilver(ch.costSilver)}` : ''}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
            ) : (
              <div className="p-10 flex-1 flex items-center justify-center text-center text-sm text-[var(--color-ink-muted)]">
                请于左侧择一奏章御览。
              </div>
            )}
          </div>
        </div>
  );
};
