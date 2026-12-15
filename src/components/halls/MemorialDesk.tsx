import React, { useMemo, useState } from 'react';
import { ScrollText } from 'lucide-react';
import { PersonNameLink } from '../PersonNameLink';
import { ArchiveInspectors } from '../../core/engine/personArchiveRef';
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
import { displayOfficialLabel, displayOfficeText, isRedundantSenderName } from '../../core/engine/officeLabel';
import ResidenceCountyPicker from '../ResidenceCountyPicker';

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
          onClick={() => setOpen((v) => !v)}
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
}> = ({ idx, n, state, inspectors }) => {
  const [open, setOpen] = useState(false);
  const off = state.officials[n.candidateId];
  return (
    <div className="p-3 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.1)] space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-[var(--color-ink)]">
          {idx + 1}. <PersonNameLink state={state} name={n.candidateName} preferredId={n.candidateId} inspectors={inspectors} />（{FACTION_META[n.candidateFaction].name}）
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] text-[var(--color-ink-muted)]">主荐：<PersonNameLink state={state} name={n.nominatorName} kind="official" inspectors={inspectors} /> · {n.nominatorOffice}</span>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="text-[11px] text-[var(--color-ink-muted)] hover:text-[var(--color-cinnabar)] underline whitespace-nowrap"
          >
            {open ? '收起' : '阅详'}
          </button>
        </div>
      </div>
      {open && (
        <>
          {off && (
            <div className="text-[var(--color-ink-soft)]">
              {off.entryPath}出身 · 现{displayOfficialLabel(state, off)} · 高级任职履历 {off.careerHistory?.filter((r) => ['libu_personnel','hubu','libu_rites','bingbu','xingbu','gongbu','yushi_zhongcheng','hanlin_xueshi'].includes(r.officeId) || /^dao:[^:]+:(civil|defense|expedition)$/.test(r.officeId)).reduce((a, r) => a + r.seasons, 0) ?? 0} 季
            </div>
          )}
          <div className="text-[var(--color-ink-soft)] leading-relaxed">{n.note}</div>
          <SignatureNote summary={buildSignatureSummary(n, [], state.tutorial?.eunuchName ?? '王谨')} state={state} inspectors={inspectors} />
        </>
      )}
    </div>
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
  /** 2026-12-04：折中人员姓名可点卷宗（缺省时姓名保持纯文本） */
  onInspectOfficial?: (officialId: string) => void;
  onInspectPersonage?: (personId: string) => void;
  onInspectCounty?: (countyId: string) => void;
  onInspectEmperor?: () => void;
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
  onReferCouncil,
  onConveneTuitui,
}) => {
  const inspectors: ArchiveInspectors = { onInspectOfficial, onInspectPersonage, onInspectCounty, onInspectEmperor };
  const pendingMemorials = useMemo(
    () => state.memorials.filter((m) => !m.resolved && (!filter || filter(m))).sort(compareMemorialPriority),
    [state.memorials, filter],
  );
  const [selectedId, setSelectedId] = useState<string | null>(pendingMemorials[0]?.id ?? null);
  const [nominatedOfficialId, setNominatedOfficialId] = useState<string>('');
  /** 御笔改额：按折子 id 分别记住玩家输入的拨付数目 */
  const [grantAmounts, setGrantAmounts] = useState<Record<string, number>>({});
  /** 2026-12-03：分组册立——每组当前选中的候选序号 */
  const [consortPicks, setConsortPicks] = useState<Record<string, number[]>>({});
  /** 全员轮转折：整折裁决、逐组展开详情；展开态只存本地 UI，不入存档 */
  const [expandedRotationPlans, setExpandedRotationPlans] = useState<Record<string, boolean>>({});
  /** 2026-12-15：轮转方案按类型折叠——每类默认显示前 5 组，点开显示该类全部（纯 UI，不入存档） */
  const [expandedRotationTypes, setExpandedRotationTypes] = useState<Record<string, boolean>>({});
  const selectedMemorial: Memorial | undefined =
    pendingMemorials.find((m) => m.id === selectedId) ?? pendingMemorials[0];
  const grantProposed = selectedMemorial?.proposedSilver ?? 0;
  const grantAmount = grantAmounts[selectedMemorial?.id ?? ''] ?? grantProposed;
  const grantMax = Math.min(state.imperialPurser?.balance ?? 0, Math.round(grantProposed * 1.5));
  const grantRatio = grantProposed > 0 ? grantAmount / grantProposed : 1;
  /** 赐婚指定通道：当前可指定的适龄未婚官员 */
  const nominatableOfficials = selectedMemorial?.kind === 'marriage_shortlist'
    ? getNominatableOfficials(state)
    : [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Memorial Queue List */}
          <div className="lg:col-span-5 space-y-2.5">
            {pendingMemorials.length === 0 ? (
              <div className="p-8 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] text-center">
                <ScrollText className="w-6 h-6 mx-auto text-[var(--color-ink-muted)] mb-2" />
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
                    onClick={() => setSelectedId(m.id)}
                    className={`w-full text-left p-4 border transition-colors ${
                      isSelected
                        ? 'bg-[var(--color-paper-bright)] border-[var(--color-cinnabar)]'
                        : 'bg-[var(--color-paper-bright)]/70 border-[rgba(31,28,24,0.12)] hover:border-[rgba(31,28,24,0.3)]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs text-[var(--color-ink-muted)] mb-1">
                      <span className={m.urgent ? 'text-[var(--color-cinnabar)] font-semibold' : ''}>
                        {m.urgent ? '急递 · ' : ''}{kindLabel}
                      </span>
                      <span className="font-mono tabular-nums">第 {m.turn} 季</span>
                    </div>
                    <div className="font-serif font-semibold text-sm text-[var(--color-ink)] mb-1">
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

          {/* Active Memorial Reading & Imperial Rescript Desk */}
          <div className="lg:col-span-7">
            {selectedMemorial ? (
              <div className="bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.16)] p-6 md:p-8 space-y-6">
                <div className="pb-4 border-b border-[rgba(31,28,24,0.12)]">
                  <div className="text-xs text-[var(--color-ink-muted)] mb-1.5">
                    上奏人：{displayOfficeText(state, selectedMemorial.senderOffice)}{!isRedundantSenderName(state, selectedMemorial.senderName, selectedMemorial.senderOffice, selectedMemorial.senderId) && <> <PersonNameLink state={state} name={selectedMemorial.senderName} preferredId={selectedMemorial.senderId} kind="official" inspectors={inspectors} /></>} · {selectedMemorial.groupAttitude ? '朝臣群体 · 附五派朝议表态' : `派系：${FACTION_META[selectedMemorial.senderFaction].name}`}
                  </div>
                  <h3 className="font-serif text-xl font-bold text-[var(--color-ink)]">
                    {selectedMemorial.title}
                  </h3>
                </div>

                <FoldableBody text={selectedMemorial.body} />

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
                    <div className="font-semibold text-[var(--color-ink)] mb-1">三省议处覆奏 · {selectedMemorial.councilProposal.proposerName}</div>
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
                      <div>候选人：<strong className="text-[var(--color-ink)]"><PersonNameLink state={state} name={selectedMemorial.candidate.name} preferredId={selectedMemorial.candidate.id} inspectors={inspectors} /></strong></div>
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
                  return (
                    <div className={`p-4 bg-[var(--color-paper)] border space-y-2 text-xs ${isImpeach ? 'border-[var(--color-ink-muted)] border-l-2' : 'border-[rgba(31,28,24,0.12)]'}`}>
                      <div className="font-serif text-sm font-semibold text-[var(--color-ink)]">
                        {isImpeach ? '御前密参 · 皇城司卷宗（未入法司）' : '皇城司相关密档（事前风闻／密查在案）'}
                      </div>
                      <div className="text-[var(--color-ink-muted)] leading-relaxed">
                        {isImpeach
                          ? '以下为皇城司直达御前之密记，外朝不得与闻、法司亦未得见；付勘时三法司函询本司，以公文移送后方作按验之据。'
                          : '以下为皇城司平日耳目或中使密查所录，未必针对本案、亦未必属实；请自行判断其价值，不可径作实据。'}
                      </div>
                      {logs.map((l, i) => {
                        const key = `${selectedMemorial.id}_${l.turn}_${i}`;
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
                      })}
                    </div>
                  );
                })()}

                {/* 恩荫子弟名册：玩家不能自选，只能准/驳或遣使查家风 */}
                {(selectedMemorial.kind === 'yin_petition' || selectedMemorial.kind === 'yin_investigation') && selectedMemorial.yinCandidate && (
                  <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-2 text-xs">
                    <div className="font-serif text-sm font-semibold text-[var(--color-ink)]">
                      恩荫子弟 · 门第请托（任免权在天子，只可准驳）
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[var(--color-ink-soft)]">
                      <div>被荫子弟：<strong className="text-[var(--color-ink)]"><PersonNameLink state={state} name={selectedMemorial.yinCandidate.name} preferredId={selectedMemorial.yinCandidate.id} inspectors={inspectors} /></strong></div>
                      <div>门第说明：{selectedMemorial.yinFamilyNote}</div>
                      <div>派系继承：{selectedMemorial.yinStanceFaction ? FACTION_META[selectedMemorial.yinStanceFaction].name : '未详'}</div>
                      <div>入仕之途：荫补 · 起家府州属官/县尉</div>
                      <div>乡评：{selectedMemorial.yinCandidate.reputationNote}</div>
                      <div>名额：{selectedMemorial.yinQuotaNote}</div>
                      <div className="sm:col-span-2">
                        家风底细：{selectedMemorial.yinInvestigated
                          ? '已遣使核查，详见奏章正文。'
                          : '未详（须遣御史/中使查其家风与子弟行止，再定准驳）'}
                      </div>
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
                      <NomineeCard key={n.candidateId} idx={idx} n={n} state={state} inspectors={inspectors} />
                    ))}
                    {selectedMemorial.kind === 'high_office_recommendation' && selectedMemorial.coSignatures && selectedMemorial.coSignatures.length > 0 && (
                      <div className="p-3 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.1)]">
                        <div className="font-medium text-[var(--color-ink)] mb-1">同列与元老附署</div>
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

                {/* v2.2.2 考课折（优叙/劾处/近臣）结构化名单：正文之外逐人列考等、分数与拟补阙，姓名可点卷宗 */}
                {(selectedMemorial.kind === 'appraisal_report' || selectedMemorial.kind === 'appraisal_censure' || selectedMemorial.kind === 'courtier_appraisal')
                  && selectedMemorial.appraisalEntries && selectedMemorial.appraisalEntries.length > 0 && (
                  <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-2 text-xs">
                    <div className="font-serif text-sm font-semibold text-[var(--color-ink)]">
                      {selectedMemorial.kind === 'appraisal_censure' ? '劾处名单 · 下下议处'
                        : selectedMemorial.kind === 'courtier_appraisal' ? '近臣考课名单 · 殿前司/皇城司/宗正/内侍'
                        : '优叙名单 · 有阙可迁者'}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[var(--color-ink-soft)]">
                      {selectedMemorial.appraisalEntries.map((e) => (
                        <div key={e.officialId} className="p-2 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.08)]">
                          <div className="flex items-center justify-between gap-2">
                            <strong className="text-[var(--color-ink)]">
                              <PersonNameLink state={state} name={e.name} preferredId={e.officialId} kind="official" inspectors={inspectors} />
                            </strong>
                            <span className={e.grade === '下下' ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-jade)]'}>{e.grade} · {e.score}分</span>
                          </div>
                          <div className="text-[11px] text-[var(--color-ink-muted)]">
                            {e.officeLabel}
                            {e.vacancyOfficeId ? ` → 拟补 ${displayOfficeText(state, e.vacancyOfficeId)}` : ''}
                            {e.warExempt ? ' · 战地暂缓议处' : ''}
                            {e.guardExempt ? ' · 宗室世掌禁军免议' : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* v2.1 全员轮转：整组方案为主、逐组展开详情；旧档无方案时回退为秩满名单 */}
                {selectedMemorial.kind === 'rotation_report' && selectedMemorial.rotationPlans && selectedMemorial.rotationPlans.length > 0 && (
                  <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-2 text-xs">
                    <div className="font-serif text-sm font-semibold text-[var(--color-ink)]">
                      全员轮转方案 · {selectedMemorial.rotationPlans.length}组 /
                      {selectedMemorial.rotationPlans.reduce((n, g) => n + g.moves.length, 0)}员
                    </div>
                    {/* 2026-12-15：按类型分组，每类默认只显前 5 组，避免 72 组平铺刷屏；组内仍可逐组展开详情 */}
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
                                      onClick={() => setExpandedRotationPlans((prev) => ({ ...prev, [expandKey]: !prev[expandKey] }))}
                                      className="shrink-0 text-[11px] text-[var(--color-ink-muted)] hover:text-[var(--color-cinnabar)] underline whitespace-nowrap"
                                    >
                                      {open ? '收起详情' : `阅详情（${g.moves.length}）`}
                                    </button>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--color-ink-muted)]">
                                    <span>{g.moves.length}员</span>
                                    {g.hasHeavier && <span className="text-[var(--color-jade)]">含同秩迁重</span>}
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
                                            （{ROTATION_MOVE_SCOPE_LABELS[mv.scope]} · {mv.moveKind === 'heavier' ? '迁重' : '平调'}
                                            {mv.appraisal ? ` · 上考${mv.appraisal}` : ''}）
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
                    {selectedMemorial.rotationEntries && selectedMemorial.rotationEntries.length > 0 && (
                      <details className="mt-2 border-t border-[rgba(31,28,24,0.08)] pt-2">
                        <summary className="cursor-pointer text-[11px] text-[var(--color-ink-muted)] hover:text-[var(--color-cinnabar)] list-none">
                          阅本届秩满全名单（{selectedMemorial.rotationEntries.length}）▾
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
                                {e.warExempt ? ' · 战事暂缓' : ''}
                                {e.lastAppraisal ? ` · 上考${e.lastAppraisal}` : ''}
                              </div>
                            </div>
                          ))}
                        </div>
                      </details>
                    )}
                  </div>
                )}

                {/* 旧档/旧折：没有结构化方案时仍能看到原秩满名单 */}
                {selectedMemorial.kind === 'rotation_report'
                  && (!selectedMemorial.rotationPlans || selectedMemorial.rotationPlans.length === 0)
                  && selectedMemorial.rotationEntries && selectedMemorial.rotationEntries.length > 0 && (
                  <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-2 text-xs">
                    <div className="font-serif text-sm font-semibold text-[var(--color-ink)]">秩满当迁名单 · 三年一迁</div>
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
                            {e.lastAppraisal ? ` · 上考${e.lastAppraisal}` : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* v2.1 优等腾阙折结构化名单：逐对列优等官与拟腾位者，姓名可点卷宗 */}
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
                          return (
                            <div key={n.candidateId} className={`p-2.5 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.1)] space-y-1 ${already ? 'opacity-50' : ''}`}>
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-medium text-[var(--color-ink)]">
                                  <PersonNameLink state={state} name={n.candidateName} preferredId={n.candidateId} kind="official" inspectors={inspectors} />
                                  （{FACTION_META[n.candidateFaction].name}）
                                </span>
                                <span className="text-[var(--color-ink-muted)]">{already ? '已授' : `荐自${n.nominatorName}`}</span>
                              </div>
                              <div className="text-[var(--color-ink-soft)] leading-relaxed">{n.note}</div>
                            </div>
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
                      <div className="space-y-1.5">
                        {selectedMemorial.marriageLadyCandidates.map((c, i) => (
                          <div key={c.id} className="p-2.5 border border-[rgba(31,28,24,0.12)] bg-[var(--color-paper-bright)] flex flex-wrap items-baseline justify-between gap-2">
                            <div className="text-[var(--color-ink)]">
                              <span className="font-mono text-[var(--color-ink-muted)] mr-1.5">{i + 1}.</span>
                              <strong>{c.name}</strong>
                              <span className="mx-1.5 text-[var(--color-ink-muted)]">·</span>
                              <span>{FACTION_META[c.faction].name}</span>
                              <span className="mx-1.5 text-[var(--color-ink-muted)]">·</span>
                              <span>{c.age}岁</span>
                            </div>
                            <div className="text-[11px] text-[var(--color-ink-soft)]">{c.familyNote}</div>
                          </div>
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
                      <div className="space-y-1.5">
                        {selectedMemorial.marriageCandidates.map((c, i) => (
                          <div key={c.officialId} className="p-2.5 border border-[rgba(31,28,24,0.12)] bg-[var(--color-paper-bright)] flex flex-wrap items-baseline justify-between gap-2">
                            <div className="text-[var(--color-ink)]">
                              <span className="font-mono text-[var(--color-ink-muted)] mr-1.5">{i + 1}.</span>
                              <strong><PersonNameLink state={state} name={c.name} preferredId={c.officialId} kind="official" inspectors={inspectors} /></strong>
                              <span className="mx-1.5 text-[var(--color-ink-muted)]">·</span>
                              <span>{FACTION_META[c.faction].name}</span>
                              <span className="mx-1.5 text-[var(--color-ink-muted)]">·</span>
                              <span>{c.age}岁</span>
                              <span className="mx-1.5 text-[var(--color-ink-muted)]">·</span>
                              <span>{c.officeLabel}</span>
                            </div>
                            <div className="text-[11px] text-[var(--color-ink-soft)]">{c.familyNote}</div>
                          </div>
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
                        可就此折下诏廷推商议：令百官别举，加权票高者三人候圣择，亦可另点他人；改授后原折驳结。占本季一次主动廷议额度。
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
                            ? '削减不足两成：上奏派系好感略损（−1）'
                            : grantRatio >= 0.5
                              ? '削减二至五成：上奏派系颇有怨色（−3）'
                              : '削减过半：上奏派系深以为憾（−5）'}
                      </div>
                    </div>
                  )}
                  {/* 2026-12-03：分组册立——皇后/贵妃/淑妃（或德妃/贤妃）各择一人 */}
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
                            <div className="space-y-1.5">
                              {g.candidates.map((c, ci) => {
                                const active = picks[gi] === ci;
                                const sameFactionAsEmpress = g.rank !== '皇后' && (() => {
                                  const empGroup = groups.find((x) => x.rank === '皇后');
                                  const empPick = picks[groups.indexOf(empGroup!)];
                                  return empGroup?.candidates[empPick]?.familyFaction === c.familyFaction;
                                })();
                                return (
                                  <button
                                    key={c.id}
                                    type="button"
                                    onClick={() => setConsortPicks({
                                      ...consortPicks,
                                      [selectedMemorial.id]: groups.map((_, i) => i === gi ? ci : (picks[i] ?? 0)),
                                    })}
                                    className={`w-full text-left p-2.5 border transition-colors ${active
                                      ? 'border-[var(--color-cinnabar)] bg-[var(--color-paper-muted)]'
                                      : 'border-[rgba(31,28,24,0.15)] hover:border-[var(--color-cinnabar)]'}`}
                                  >
                                    <div className="text-sm font-medium text-[var(--color-ink)]">
                                      {c.name} · {FACTION_META[c.familyFaction].name}
                                      {sameFactionAsEmpress && <span className="ml-2 text-[11px] text-[var(--color-cinnabar)]">与皇后同族，后族势力更集中</span>}
                                    </div>
                                    <div className="text-[11px] text-[var(--color-ink-muted)] mt-0.5">{c.familyNote} · {c.trait} · {getQualitativeLooks(c.talent)} · 年 {c.age} 岁</div>
                                  </button>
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
                        className="w-full text-left p-3.5 border border-[rgba(31,28,24,0.22)] bg-[var(--color-paper)] hover:border-[var(--color-cinnabar)] hover:bg-[var(--color-paper-muted)] text-[var(--color-ink)] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 disabled:opacity-45 disabled:cursor-not-allowed"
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
            ) : (
              <div className="p-10 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] text-center text-sm text-[var(--color-ink-muted)]">
                请于左侧择一奏章御览。
              </div>
            )}
          </div>
        </div>
  );
};
