import React from 'react';
import { CentralOfficeId, GameState, Official } from '../../../core/types/game';
import { FACTION_META } from '../../../core/data/staticData';
import { getOfficePortrait, getOfficialDisplayPortrait, getUnassignedPortrait } from '../../../core/data/portraits';
import {
  describeImpeachmentOutcome,
  getDossierStatus,
  getImpeachmentCaseRows,
  impeachmentResultLabel,
} from '../../../core/engine/dossierView';
import { getDossierCorroborationLabelFor } from '../../../core/engine/evidenceIntegrity';
import { SENTENCE_LABEL, recommendSentence, sentenceChoiceHint } from '../../../core/engine/punishmentSystem';
import { memorialIntelLine } from '../../../core/engine/imperialIntelligence';
import { displayOfficialLabel } from '../../../core/engine/officeLabel';
import { resolvePersonRef } from '../../../core/engine/personArchiveRef';
import { impeachmentSignerShort, impeachmentSignerTier, liveDaliSignerForCase } from '../../../core/engine/impeachmentSystem';
import { PersonNameLink } from '../../PersonNameLink';
import { PersonCard, PresidingOfficeCard } from '../../PersonCard';
import { HallSection } from '../../HallSection';

const IMPEACH_STANCE_LABEL: Record<string, string> = {
  severe: '请依律严办',
  lenient: '请从宽宥',
  neutral: '据律平议',
};

interface ImpeachmentDocketProps {
  state: GameState;
  onResolveVerdict: (caseId: string, choiceId: string) => void;
  onInspectOffice: (officeId: string) => void;
  onInspectOfficial: (officialId: string) => void;
}

/** 根据署名或官职尽量反查在册官员实体，用于展示立绘、派系与卷宗入口 */
function resolveCaseOfficial(
  state: GameState,
  name?: string,
  preferredId?: string,
  fallbackOfficeId?: CentralOfficeId,
): Official | undefined {
  if (preferredId && state.officials[preferredId]) {
    return state.officials[preferredId];
  }
  const cleanName = (name ?? '').trim();
  if (cleanName) {
    const ref = resolvePersonRef(state, cleanName, preferredId, 'official');
    if (ref?.kind === 'official' && state.officials[ref.id]) {
      return state.officials[ref.id];
    }
  }
  if (fallbackOfficeId) {
    const holderId = state.centralOffices[fallbackOfficeId]?.holderId;
    if (holderId && state.officials[holderId]) {
      const holder = state.officials[holderId];
      if (!cleanName || cleanName.includes(holder.name)) {
        return holder;
      }
    }
  }
  return undefined;
}

function buildOfficialMeta(state: GameState, off?: Official): string | undefined {
  if (!off) return undefined;
  const parts = [
    FACTION_META[off.faction].name,
    `${off.age}岁`,
    off.status === 'active'
      ? `任 ${off.tenureSeasons} 季`
      : off.status === 'dead'
      ? '已故'
      : displayOfficialLabel(state, off),
  ];
  return parts.filter(Boolean).join(' · ');
}

export const ImpeachmentDocket: React.FC<ImpeachmentDocketProps> = ({
  state,
  onResolveVerdict,
  onInspectOffice,
  onInspectOfficial,
}) => {
  const cases = (state.impeachments ?? []).slice().reverse();
  const inProgress = cases.filter((c) => c.status === 'in_progress');
  const reported = cases.filter((c) => c.status === 'reported');
  const closed = cases.filter((c) => c.status === 'closed');
  const inspectors = { onInspectOfficial };
  const [expandedCases, setExpandedCases] = React.useState<Record<string, boolean>>({});
  const [showAllClosed, setShowAllClosed] = React.useState(false);
  const visibleClosed = showAllClosed ? closed : closed.slice(0, 20);

  const stanceText = (stance: string) => (
    <span className={`text-xs font-medium ${
      stance === 'severe' ? 'text-[var(--color-cinnabar)]'
        : stance === 'lenient' ? 'text-[var(--color-jade)]'
        : 'text-[var(--color-ink-muted)]'
    }`}>{IMPEACH_STANCE_LABEL[stance] ?? '据律平议'}</span>
  );

  const renderCase = (c: (typeof cases)[number]) => {
    const target = resolveCaseOfficial(state, c.targetName, c.targetOfficialId);
    const sentenceTarget = target ?? state.officials[c.targetOfficialId];
    const recommended = recommendSentence(c, sentenceTarget, state);
    const accuser = resolveCaseOfficial(state, c.accuserName, c.accuserId);
    const xingbuOff = resolveCaseOfficial(state, c.xingbuName, undefined, 'xingbu');
    const yushiOff = resolveCaseOfficial(state, c.yushiName, undefined, 'yushi_zhongcheng');
    const tier = impeachmentSignerTier(c);
    const censorOff = tier !== 'central' && c.censorName
      ? resolveCaseOfficial(state, c.censorName, c.censorId)
      : undefined;
    const pfCensorOff = tier === 'prefecture' && c.pfCensorName
      ? resolveCaseOfficial(state, c.pfCensorName, c.pfCensorId)
      : undefined;
    // 联名上奏的领衔者：州府军及辖区为按察御史，道级为本道监察御史，中央官为御史中丞
    const leadSigner = tier === 'prefecture'
      ? (pfCensorOff ?? censorOff ?? accuser)
      : tier === 'dao'
      ? (censorOff ?? accuser)
      : accuser;
    const leadSignerName = tier === 'prefecture'
      ? (c.pfCensorName ?? c.censorName ?? c.accuserName)
      : tier === 'dao'
      ? (c.censorName ?? c.accuserName)
      : c.accuserName;
    // 尚未回报的在审案卷按现任大理寺卿实时补署（立案时缺员者），已回报/已结案保留立案原署名
    const liveDali = liveDaliSignerForCase(state, c);
    const daliName = liveDali?.name ?? c.daliName;
    const daliStance = liveDali?.stance ?? c.daliStance;
    const daliNote = liveDali?.note ?? c.daliNote;
    const daliOff = daliName ? resolveCaseOfficial(state, daliName) : undefined;

    const resultLabel = impeachmentResultLabel(c);
    const resultTone = c.result === 'substantiated'
      ? 'text-[var(--color-cinnabar)] font-semibold'
      : c.result === 'false_charge'
      ? 'text-[var(--color-jade)] font-semibold'
      : 'text-[var(--color-ink-muted)]';

    const targetMeta = [
      buildOfficialMeta(state, target),
      `劾以${c.crime}${c.severity ? `（罪${c.severity}）` : ''}`,
      `第 ${c.startTurn} 季立案`,
    ].filter(Boolean).join(' · ');

    return (
      <div key={c.id} className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.14)] space-y-3">
        {/* 被劾官与弹劾人人物卡 */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
          <PersonCard
            layout="row"
            tone={c.result === 'substantiated' ? 'danger' : 'paper'}
            className="xl:col-span-7"
            portraitSrc={getUnassignedPortrait(target, undefined, c.targetLabel)}
            portraitAlt={c.targetName}
            portraitGrayscale={target?.status === 'dead'}
            name={target ? (
              <PersonNameLink
                state={state}
                name={c.targetName}
                preferredId={target.id}
                kind="official"
                inspectors={inspectors}
                showArchiveIcon
              />
            ) : (
              c.targetName
            )}
            role={`被劾官 · ${c.targetLabel}`}
            status={<span className={resultTone}>按验结论：{resultLabel}</span>}
            meta={targetMeta}
            details={
              <span>
                <span className="text-[var(--color-ink-muted)]">外朝证据：</span>
                {c.evidence}
              </span>
            }
          />

          <PersonCard
            layout="row"
            compact
            tone="default"
            className="xl:col-span-5"
            portraitSrc={leadSigner ? getOfficialDisplayPortrait(state, leadSigner) : getOfficePortrait('yushi_zhongcheng')}
            portraitAlt={leadSignerName}
            portraitGrayscale={leadSigner?.status === 'dead'}
            name={leadSigner ? (
              <PersonNameLink
                state={state}
                name={impeachmentSignerShort(c)}
                preferredId={leadSigner.id}
                kind="official"
                inspectors={inspectors}
                showArchiveIcon
              />
            ) : (
              impeachmentSignerShort(c)
            )}
            role={tier === 'prefecture' ? '弹劾人 · 按察御史会同本道监察御史'
              : tier === 'dao' ? '弹劾人 · 本道监察御史会同御史中丞'
              : '弹劾人 · 御史中丞'}
            status={
              <span className="text-[var(--color-ink-muted)]">
                {c.source === 'manual' ? '御旨纠劾' : c.source === 'intel_transfer' ? '密档移文' : '风闻纠劾'}
              </span>
            }
            meta={buildOfficialMeta(state, leadSigner) ?? '台谏纠劾'}
            actions={leadSigner ? undefined : (
              <button
                type="button"
                onClick={() => onInspectOffice('yushi_zhongcheng')}
                className="btn-base btn-secondary btn-sm"
              >
                御史台
              </button>
            )}
          />
        </div>

        {(c.transferredDossiers?.length ?? 0) > 0 && (
          <div className="p-3 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] space-y-1.5 text-xs">
            <div className="font-serif text-[11px] font-semibold text-[var(--color-ink)]">
              皇城司移文在案 · {c.transferredDossiers!.length} 条
              <span className="ml-2 font-normal text-[var(--color-ink-muted)]">
                {c.transferKind === 'proactive' ? '该司主动移送' : '三法司函询移送'} · 经御批以公文入卷
              </span>
            </div>
            <div className="divide-y divide-[rgba(31,28,24,0.08)]">
              {c.transferredDossiers!.slice(-4).reverse().map((d, i) => {
                const status = getDossierStatus(state, {
                  turn: d.turn, target: d.target, text: d.text, reporterName: d.reporterName, category: d.category,
                });
                const corroboration = getDossierCorroborationLabelFor(state, d);
                const statusTone = status === '核验不符作废'
                  ? 'text-[var(--color-ink-muted)] line-through'
                  : status === '已移交法司'
                  ? 'text-[var(--color-jade)]'
                  : status === '密档待移'
                  ? 'text-[var(--color-ochre)]'
                  : 'text-[var(--color-cinnabar)]';
                return (
                  <div key={`${d.turn}_${i}`} className="py-1.5 text-[var(--color-ink-soft)] leading-relaxed">
                    <span className="font-mono tabular-nums text-[var(--color-ink-muted)]">第 {d.turn} 季 · {d.target}： </span>
                    <span className={statusTone}>［{status}］</span>
                    {corroboration && <span className="text-[var(--color-ink-muted)]">［{corroboration}］</span>}
                    {memorialIntelLine(d.text)}
                    {d.reporterName ? <span className="text-[var(--color-ink-muted)]">（勾当皇城司公事{d.reporterName}）</span> : null}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 三法司会审官员人物卡 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          <PersonCard
            layout="card"
            compact
            tone="default"
            portraitSrc={getOfficialDisplayPortrait(state, xingbuOff ?? { officeId: 'xingbu', officeLabel: '刑部尚书' })}
            portraitAlt={c.xingbuName}
            portraitGrayscale={xingbuOff?.status === 'dead'}
            name={xingbuOff ? (
              <PersonNameLink
                state={state}
                name={c.xingbuName}
                preferredId={xingbuOff.id}
                kind="official"
                inspectors={inspectors}
                showArchiveIcon
              />
            ) : (
              c.xingbuName
            )}
            role="刑部尚书 · 主审"
            status={stanceText(c.xingbuStance)}
            meta={buildOfficialMeta(state, xingbuOff)}
            details={c.xingbuNote}
            actions={xingbuOff ? undefined : (
              <button
                type="button"
                onClick={() => onInspectOffice('xingbu')}
                className="btn-base btn-secondary btn-sm"
              >
                刑部官职
              </button>
            )}
          />

          <PersonCard
            layout="card"
            compact
            tone="default"
            portraitSrc={getOfficialDisplayPortrait(state, yushiOff ?? { officeId: 'yushi_zhongcheng', officeLabel: '御史中丞' })}
            portraitAlt={c.yushiName}
            portraitGrayscale={yushiOff?.status === 'dead'}
            name={yushiOff ? (
              <PersonNameLink
                state={state}
                name={c.yushiName}
                preferredId={yushiOff.id}
                kind="official"
                inspectors={inspectors}
                showArchiveIcon
              />
            ) : (
              c.yushiName
            )}
            role={
              tier === 'prefecture'
                ? (c.pfCensorName || c.censorName
                    ? `御史中丞 · 会签（${[c.pfCensorName && `${c.pfCensorName}（按察御史）`, c.censorName && `${c.censorName}（本道监察御史）`].filter(Boolean).join('、')}联署）`
                    : '御史中丞 · 会签')
                : tier === 'dao' && c.censorName
                ? `御史中丞 · 会同本道监察 ${c.censorName}`
                : '御史中丞 · 纠劾'
            }
            status={stanceText(c.yushiStance)}
            meta={buildOfficialMeta(state, yushiOff)}
            details={c.yushiNote}
            actions={
              <>
                {!yushiOff && (
                  <button
                    type="button"
                    onClick={() => onInspectOffice('yushi_zhongcheng')}
                    className="btn-base btn-secondary btn-sm"
                  >
                    御史台官职
                  </button>
                )}
                {pfCensorOff && (
                  <button
                    type="button"
                    onClick={() => onInspectOfficial(pfCensorOff.id)}
                    className="btn-base btn-secondary btn-sm"
                  >
                    按察御史：{pfCensorOff.name}
                  </button>
                )}
                {censorOff && (
                  <button
                    type="button"
                    onClick={() => onInspectOfficial(censorOff.id)}
                    className="btn-base btn-secondary btn-sm"
                  >
                    本道监察：{censorOff.name}
                  </button>
                )}
              </>
            }
          />

          {daliName && (
            <PersonCard
              layout="row"
              compact
              tone="default"
              className="lg:col-span-2"
              portraitSrc={getUnassignedPortrait(daliOff, 'dali_qing', '大理寺卿')}
              portraitAlt={daliName}
              portraitGrayscale={daliOff?.status === 'dead'}
              name={daliOff ? (
                <PersonNameLink
                  state={state}
                  name={daliName}
                  preferredId={daliOff.id}
                  kind="official"
                  inspectors={inspectors}
                  showArchiveIcon
                />
              ) : (
                daliName
              )}
              role="大理寺复核"
              status={daliStance ? stanceText(daliStance) : undefined}
              meta={buildOfficialMeta(state, daliOff)}
              details={daliNote}
            />
          )}
        </div>

        {c.status === 'in_progress' && (
          <div className="text-xs text-[var(--color-ink-muted)]">
            三法司按验中，预计第 {c.dueTurn} 季回报。若弹章仍在宣政殿待批，请先于「面议军国」裁决付法司或留中。
          </div>
        )}
        {c.status === 'reported' && (
          <>
            <div className="text-xs text-[var(--color-ink)] leading-relaxed bg-[var(--color-paper-bright)] p-3 border border-[rgba(31,28,24,0.12)] whitespace-pre-line">
              {c.reportText}
            </div>
            <div className="space-y-2.5 pt-1">
              <div>
                <div className="text-[11px] text-[var(--color-ink-muted)] mb-1.5">圣裁 · 常规处置</div>
                <div className="flex flex-wrap gap-2">
                  {c.result === 'substantiated' ? (
                    <>
                      <div className="w-full text-[11px] text-[var(--color-ink-muted)]">法司议罪：{SENTENCE_LABEL[recommended]}</div>
                      <button type="button" title={sentenceChoiceHint(c, 'sentence_exempt', sentenceTarget, state)} onClick={() => onResolveVerdict(c.id, 'sentence_exempt')} className="btn-base btn-secondary btn-sm">免罚申诫</button>
                      <button type="button" title={sentenceChoiceHint(c, 'sentence_reduce', sentenceTarget, state)} onClick={() => onResolveVerdict(c.id, 'sentence_reduce')} className="btn-base btn-secondary btn-sm">减等发落</button>
                      <button type="button" onClick={() => onResolveVerdict(c.id, 'sentence_recommended')} className="btn-base btn-accent btn-sm">依律：{SENTENCE_LABEL[recommended]}</button>
                      <button type="button" title={sentenceChoiceHint(c, 'sentence_aggravate', sentenceTarget, state)} onClick={() => onResolveVerdict(c.id, 'sentence_aggravate')} className="btn-base btn-secondary btn-sm">加等发落</button>
                    </>
                  ) : c.result === 'false_charge' && c.source === 'manual' ? (
                    <>
                      <button type="button" onClick={() => onResolveVerdict(c.id, 'close_case')} className="btn-base btn-secondary btn-sm">寝议结案</button>
                      <button type="button" onClick={() => onResolveVerdict(c.id, 'reassure_target')} className="btn-base btn-secondary btn-sm border-[var(--color-jade)] text-[var(--color-jade)]">慰谕被劾官</button>
                      <button type="button" onClick={() => onResolveVerdict(c.id, 'monitor')} className="btn-base btn-secondary btn-sm">留案续访</button>
                    </>
                  ) : c.result === 'false_charge' ? (
                    <>
                      <button type="button" onClick={() => onResolveVerdict(c.id, 'rebuke_accuser')} className="btn-base btn-secondary btn-sm">斥责御史</button>
                      <button type="button" onClick={() => onResolveVerdict(c.id, 'warn_both')} className="btn-base btn-secondary btn-sm">告诫双方</button>
                      <button type="button" onClick={() => onResolveVerdict(c.id, 'uphold_accuser')} className="btn-base btn-secondary btn-sm border-[var(--color-jade)] text-[var(--color-jade)]">维护御史续查</button>
                    </>
                  ) : (
                    <>
                      <button type="button" onClick={() => onResolveVerdict(c.id, 'transfer')} className="btn-base btn-secondary btn-sm">明升暗降调离</button>
                      <button type="button" onClick={() => onResolveVerdict(c.id, 'monitor')} className="btn-base btn-secondary btn-sm border-[var(--color-jade)] text-[var(--color-jade)]">留任长期监视</button>
                      <button type="button" onClick={() => onResolveVerdict(c.id, 'close_case')} className="btn-base btn-secondary btn-sm">结案不问</button>
                    </>
                  )}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[var(--color-ink-muted)] mb-1.5">特旨 · 越过法司议罪，仍须在案凭据；冤狱计数、朝局动荡</div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => onResolveVerdict(c.id, 'special_execute')} className="btn-base btn-danger btn-sm">越法特旨赐死</button>
                  <button type="button" onClick={() => onResolveVerdict(c.id, 'special_implicate')} className="btn-base btn-danger btn-sm">越法特旨诛杀</button>
                </div>
              </div>
            </div>
          </>
        )}
        {c.status === 'closed' && (
          <div className="text-xs text-[var(--color-ink-muted)]">已结案 · {c.disposition ?? '—'}（第 {c.closedTurn ?? c.startTurn} 季）</div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* 三法司在任堂官人物卡 */}
      <HallSection
        zone="display"
        title="三法司堂官"
        subtitle="刑部主审、御史台纠劾，会同大理寺复核案卷；堂官操守与派系立场皆会影响按验裁断。"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          <PresidingOfficeCard
            state={state}
            officeId="xingbu"
            roleLabel="刑部尚书 · 主持会审"
            primary
            onInspectOffice={onInspectOffice}
            inspectors={inspectors}
          />
          <PresidingOfficeCard
            state={state}
            officeId="yushi_zhongcheng"
            roleLabel="御史中丞 · 纠劾百官"
            onInspectOffice={onInspectOffice}
            inspectors={inspectors}
          />
          <PresidingOfficeCard
            state={state}
            officeId="dali_qing"
            roleLabel="大理寺卿 · 复核平反"
            onInspectOffice={onInspectOffice}
            inspectors={inspectors}
          />
        </div>
      </HallSection>

      {reported.length > 0 && (
        <HallSection
          zone="alert"
          title="三法司待定罪弹劾案"
          subtitle="刑部尚书主持、御史中丞会签、大理寺复核既毕，请陛下依律或特旨定罪。"
          right={<span className="text-xs font-mono tabular-nums text-[var(--color-cinnabar)]">待裁 {reported.length} 案</span>}
        >
          <div className="space-y-3">{reported.map(renderCase)}</div>
        </HallSection>
      )}

      <HallSection
        zone="display"
        title="在审弹劾案"
        subtitle="御史纠劾在任高官，付三法司按验，一至二季回报。查实方可依律论罪。"
        right={<span className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)]">在审 {inProgress.length} 案</span>}
      >
        {inProgress.length > 0 ? (
          <div className="space-y-3">{inProgress.map(renderCase)}</div>
        ) : (
          <div className="py-8 text-center text-xs text-[var(--color-ink-muted)]">
            {reported.length > 0
              ? '当前无其他在审案件，请处理上方待定罪弹劾案。'
              : '当前无在审弹劾案。御史风闻或卷宗「付御史台纠劾」可开新案。'}
          </div>
        )}
      </HallSection>

      {closed.length > 0 && (
        <HallSection
          zone="display"
          title="已结案卷宗"
          right={<span className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)]">共 {closed.length} 案</span>}
        >
          <div className="space-y-2.5">
            {visibleClosed.map((c) => {
              const target = resolveCaseOfficial(state, c.targetName, c.targetOfficialId);
              const expanded = expandedCases[c.id] ?? false;
              return (
                <React.Fragment key={c.id}>
                  <PersonCard
                    layout="row"
                    compact
                    tone="paper"
                    portraitSrc={getUnassignedPortrait(target, undefined, c.targetLabel)}
                    portraitAlt={c.targetName}
                    portraitGrayscale={target?.status === 'dead'}
                    name={target ? (
                      <PersonNameLink
                        state={state}
                        name={c.targetName}
                        preferredId={target.id}
                        kind="official"
                        inspectors={inspectors}
                        showArchiveIcon
                      />
                    ) : (
                      c.targetName
                    )}
                    role={c.targetLabel}
                    status={
                      <span className="font-mono tabular-nums text-[var(--color-ink-muted)]">
                        按验：{impeachmentResultLabel(c)} · 第 {c.closedTurn ?? c.startTurn} 季结案
                      </span>
                    }
                    meta={[
                      `罪名：${c.crime}${c.severity ? `（罪${c.severity}）` : ''}`,
                      `弹劾人：${c.accuserName}`,
                      `处置：${c.disposition ?? '—'}`,
                    ].join(' · ')}
                    details={<span>{describeImpeachmentOutcome(c)}</span>}
                    actions={
                      <>
                        <button
                          type="button"
                          onClick={() => setExpandedCases((prev) => ({ ...prev, [c.id]: !expanded }))}
                          className="btn-base btn-secondary btn-sm"
                        >
                          {expanded ? '收起案情' : '案情详情'}
                        </button>
                      </>
                    }
                  />
                  {expanded && (
                    <div className="ml-0 xl:ml-16 p-3 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] space-y-1.5">
                      <div className="text-[11px] font-serif font-semibold text-[var(--color-ink)]">案情详情</div>
                      {getImpeachmentCaseRows(c, state).map((row, i) => (
                        <div key={`${row.label}_${i}`} className="text-xs text-[var(--color-ink-soft)] leading-relaxed">
                          <span className="text-[var(--color-ink-muted)]">{row.label}：</span>
                          <span className="whitespace-pre-line">{row.text}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </React.Fragment>
              );
            })}
            {closed.length > 20 && (
              <button
                type="button"
                onClick={() => setShowAllClosed((v) => !v)}
                className="btn-base btn-secondary btn-sm w-full"
              >
                {showAllClosed ? '只显示最近二十案' : `查看更早案卷（另 ${closed.length - 20} 案）`}
              </button>
            )}
          </div>
        </HallSection>
      )}
    </div>
  );
};
