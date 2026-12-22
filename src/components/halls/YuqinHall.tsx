import React, { useEffect, useState } from 'react';
import { Heart, HeartPulse, ScrollText } from 'lucide-react';
import { PersonNameLink } from '../PersonNameLink';
import { PersonCard } from '../PersonCard';
import { HallSection, MetricCard } from '../HallSection';
import { getEmperorPortrait, CONSORT_PORTRAITS, resolvePersonagePortrait } from '../../core/data/portraits';
import { FACTION_META, getAgeStage, getHealthLabel, getQualitativeClanPower } from '../../core/data/staticData';
import { YUQIN_THRIFT_FIRST_POPUP, YUQIN_THRIFT_RULES } from '../../core/data/tutorialText';
import { RoyalActionType } from '../../core/engine/simulation';
import { GameState } from '../../core/types/game';
import { useEscapeClose } from '../../hooks/useEscapeClose';

interface YuqinHallProps {
  state: GameState;
  onRoyalAction: (action: RoyalActionType, targetId?: string) => void;
  onResolveHaremEvent?: (eventId: string, choiceId: string) => void;
  onMarkRulesSeen?: () => void;
  onInspectPersonage?: (personId: string) => void;
  onOpenEmperorArchive?: () => void;
}

export const YuqinHall: React.FC<YuqinHallProps> = ({
  state,
  onRoyalAction,
  onResolveHaremEvent,
  onMarkRulesSeen,
  onInspectPersonage,
  onOpenEmperorArchive,
}) => {
  const { emperor, consorts } = state;
  const stage = getAgeStage(emperor.age);
  const livingConsortCount = consorts.filter((c) => c.alive).length;
  const sortedConsorts = [...consorts].sort((a, b) => Number(b.alive) - Number(a.alive));
  const totalChildren = state.royals.filter((r) => r.relation === '皇子' || r.relation === '皇女').length;
  const unresolvedHaremEvents = state.pendingHaremEvents.filter((e) => !e.resolved);
  const clanEntries = Object.values(state.consortClans ?? {});
  const restedThisTurn = emperor.lastRestTurn === state.turn;
  const [showRulesPopup, setShowRulesPopup] = useState(!state.yuqinRulesSeen);
  useEffect(() => {
    setShowRulesPopup(!state.yuqinRulesSeen);
  }, [state.yuqinRulesSeen]);
  const inspectors = { onInspectPersonage, onInspectEmperor: onOpenEmperorArchive };

  const closeRulesPopup = () => {
    setShowRulesPopup(false);
    onMarkRulesSeen?.();
  };
  useEscapeClose(closeRulesPopup, showRulesPopup);

  const scrollToHarem = () => {
    document.getElementById('yuqin-harem-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-8">
      {/* ═══ 第一部分：圣躬起居（皇帝自身） ═══ */}
      <section aria-labelledby="yuqin-emperor-heading" className="space-y-3.5">
        <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[rgba(154,122,68,0.35)]">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2
              id="yuqin-emperor-heading"
              className="font-serif text-lg font-bold text-[var(--color-ink)] tracking-wide"
            >
              圣躬起居
            </h2>
            <span className="text-xs text-[var(--color-ink-muted)]">
              御容镜鉴 · 太医脉案 · 龙体摄养
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span className="font-mono tabular-nums text-[var(--color-ink-muted)]">
              圣寿 {emperor.age} 岁（{stage}）
            </span>
            {unresolvedHaremEvents.length > 0 && (
              <button
                type="button"
                onClick={scrollToHarem}
                className="text-[var(--color-cinnabar)] font-medium hover:underline underline-offset-4 cursor-pointer"
              >
                待裁宫闱密报 {unresolvedHaremEvents.length} 件 ↓
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* 陛下御容 */}
          <HallSection
            zone="display"
            title="陛下御容 · 镜鉴自省"
            icon={<ScrollText className="w-4 h-4 text-[var(--color-cinnabar)]" />}
            className="lg:col-span-5 flex flex-col"
            bodyClassName="flex-1 flex flex-col"
          >
            <PersonCard
              layout="card"
              tone="paper"
              className="flex-1"
              portraitSrc={getEmperorPortrait(emperor.age)}
              portraitAlt="陛下御容"
              portraitSize="lg"
              portraitTitle={`${emperor.surname}${emperor.emperorName} · 陛下御容`}
              name={
                <PersonNameLink state={state} name={`${emperor.surname}${emperor.emperorName}`} kind="emperor" inspectors={inspectors} />
              }
              role="今上御容"
              status={<span className="font-mono tabular-nums text-[var(--color-ink-muted)]">{stage}</span>}
              details={
                <div className="space-y-1.5 text-xs leading-relaxed">
                  <p>
                    清宁殿乃天子燕居之内寝。铜镜临妆，所照者不过今日之冠冕；镜外之史笔，方记一生之行事。
                  </p>
                  <p className="text-[var(--color-ink-muted)]">
                    御容随年岁推移而改。登基改元、册后立妃、边战凯旋、灾异赈济，皆录入本纪以为观鉴。
                  </p>
                </div>
              }
              actions={
                <button
                  type="button"
                  onClick={() => onOpenEmperorArchive?.()}
                  className="btn-base btn-accent btn-sm w-full justify-center"
                >
                  御览本纪 · 皇帝卷宗
                </button>
              }
            />
          </HallSection>

          {/* 太医院当季脉案 */}
          <HallSection
            zone="metrics"
            title="太医院当季脉案"
            icon={<HeartPulse className="w-4 h-4 text-[var(--color-jade)]" />}
            right={
              <span className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)]">
                第 {state.turn} 季脉象
              </span>
            }
            className="lg:col-span-7 flex flex-col"
            bodyClassName="flex-1 flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <MetricCard
                  label="圣体安康"
                  value={getHealthLabel(emperor.health)}
                  mono={false}
                  note="起居摄养以太医脉案所言为准"
                />
                <MetricCard
                  label="本季调养"
                  value={restedThisTurn ? '已静养' : emperor.health >= 100 ? '龙体康泰' : '尚未静养'}
                  mono={false}
                  valueClassName={restedThisTurn || emperor.health >= 100 ? 'text-[var(--color-jade)]' : 'text-[var(--color-ink)]'}
                  note={restedThisTurn ? '太医已依脉象进方调护' : emperor.health >= 100 ? '眼下气血充盈，毋须额外静养' : '若龙体劳损，可暂辍政务静养'}
                />
              </div>
              <div className="bg-[var(--color-paper)] p-4 border border-[rgba(31,28,24,0.12)] space-y-1.5">
                <div className="text-[11px] text-[var(--color-ink-muted)] tracking-wider">太医脉语</div>
                <p className="text-sm text-[var(--color-ink)] leading-relaxed font-serif">
                  “{emperor.pulseNote}”
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--color-paper-deep)] flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[var(--color-ink-muted)]">
                太医据脉案随季调理，圣体盈亏见于上列脉象；暂辍政务可令脉案转佳。
              </span>
              <button
                type="button"
                onClick={() => onRoyalAction('rest_emperor')}
                disabled={emperor.health >= 100 || restedThisTurn}
                className="btn-base btn-accent btn-sm shrink-0"
              >
                {restedThisTurn ? '本季已静养' : '静养调理圣体（脉案转佳）'}
              </button>
            </div>
          </HallSection>
        </div>
      </section>

      {/* ═══ 第二部分：后宫闱仪（后妃、宫闱密报、后族与礼制） ═══ */}
      <section
        id="yuqin-harem-section"
        aria-labelledby="yuqin-harem-heading"
        className="space-y-4 scroll-mt-24"
      >
        <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[rgba(154,122,68,0.35)]">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2
              id="yuqin-harem-heading"
              className="font-serif text-lg font-bold text-[var(--color-ink)] tracking-wide"
            >
              后宫闱仪
            </h2>
            <span className="text-xs text-[var(--color-ink-muted)]">
              宫闱密报 · 后妃起居 · 后族台账 · 婚育礼制
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums text-[var(--color-ink-muted)]">
            <span>在籍后妃 {livingConsortCount} 位</span>
            <span aria-hidden="true" className="text-[var(--color-paper-deep)]">｜</span>
            <span>今上皇嗣 {totalChildren} 人</span>
            {unresolvedHaremEvents.length > 0 && (
              <>
                <span aria-hidden="true" className="text-[var(--color-paper-deep)]">｜</span>
                <span className="text-[var(--color-cinnabar)] font-medium">待裁 {unresolvedHaremEvents.length} 件</span>
              </>
            )}
          </div>
        </div>

        {/* 1. 急报区：后宫与外戚待处理事件 */}
        {unresolvedHaremEvents.length > 0 && (
          <HallSection
            zone="alert"
            title="宫闱密报 · 待陛下裁处"
            right={
              <span className="text-xs font-mono tabular-nums text-[var(--color-cinnabar)]">
                待裁 {unresolvedHaremEvents.length} 件
              </span>
            }
            bodyClassName="space-y-3"
          >
            {unresolvedHaremEvents.map((ev) => (
              <div key={ev.id} className="border border-[var(--color-paper-deep)] p-4 bg-[var(--color-paper)]">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h4 className="font-serif font-bold text-[var(--color-ink)]">{ev.title}</h4>
                  <span className="text-[11px] text-[var(--color-ink-muted)]">
                    {ev.source} · {ev.category} · 第{ev.turn}季
                  </span>
                </div>
                <p className="text-xs text-[var(--color-ink-soft)] leading-relaxed font-serif mt-2">{ev.body}</p>
                <div className="flex flex-wrap gap-2 mt-3">
                  {ev.choices.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      title={ch.hint}
                      onClick={() => onResolveHaremEvent?.(ev.id, ch.id)}
                      className="btn-base btn-secondary btn-sm"
                    >
                      {ch.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </HallSection>
        )}

        {/* 2. 功能区：后宫妃嫔起居录 */}
        <HallSection
          zone="action"
          title="后宫妃嫔起居录"
          subtitle="临幸探视、查阅后妃卷宗，并观其母族根基与恩宠怨望消长"
          right={
            <span className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)]">
              在籍 {livingConsortCount} / 入册 {consorts.length} 位
            </span>
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {sortedConsorts.map((c) => {
              const canVisit = c.alive;
              const statusText = !c.alive
                ? '已薨逝'
                : c.pregnantSeasons
                ? '怀胎中'
                : c.cooldownSeasons > 0
                ? `产后调养（尚余 ${c.cooldownSeasons} 季）`
                : c.births >= c.maxBirths
                ? '恩眷难再'
                : c.age >= 40
                ? '已过生育之龄'
                : '可承圣恩';
              const portraitSrc = resolvePersonagePortrait('女', c.age, c.portrait, CONSORT_PORTRAITS[c.rank], c.id);
              const favorLabel = c.favor >= 75 ? '殊宠' : c.favor >= 45 ? '得宠' : c.favor >= 20 ? '寻常' : '疏远';
              const influenceLabel = (c.influence ?? 40) >= 70 ? '势倾后宫' : (c.influence ?? 40) >= 45 ? '恩宠有加' : '位卑言轻';
              const resentmentLabel = (c.resentment ?? 0) >= 60 ? '积怨难平（易构祸）' : (c.resentment ?? 0) >= 30 ? '微有怨色' : '安分';
              const healthLabel = c.health >= 75 ? '康泰' : c.health >= 50 ? '略显体虚' : '亏虚须慎';
              return (
                <PersonCard
                  key={c.id}
                  layout="card"
                  portraitSize="md"
                  tone={!c.alive ? 'muted' : c.rank === '皇后' ? 'accent' : 'paper'}
                  portraitSrc={portraitSrc}
                  portraitAlt={`${c.name}画像`}
                  portraitGrayscale={!c.alive}
                  name={
                    <PersonNameLink state={state} name={c.name} preferredId={c.id} kind="personage" inspectors={inspectors} />
                  }
                  role={
                    <span className={`font-semibold ${c.rank === '皇后' ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-jade)]'}`}>
                      {c.rank}
                    </span>
                  }
                  status={
                    <span className={c.alive ? 'text-[var(--color-jade)] font-medium' : 'text-[var(--color-ink-muted)]'}>
                      {statusText}
                    </span>
                  }
                  meta={`母族：${FACTION_META[c.familyFaction].name} · ${c.age}岁 · 已产 ${c.births} 胎`}
                  details={
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                      <div>
                        <span className="text-[var(--color-ink-muted)]">母体：</span>
                        <span>{healthLabel}</span>
                      </div>
                      <div>
                        <span className="text-[var(--color-ink-muted)]">恩宠：</span>
                        <span>{favorLabel}</span>
                      </div>
                      <div>
                        <span className="text-[var(--color-ink-muted)]">位势：</span>
                        <span>{influenceLabel}</span>
                      </div>
                      <div className={(c.resentment ?? 0) >= 60 ? 'text-[var(--color-cinnabar)] font-medium' : ''}>
                        <span className="text-[var(--color-ink-muted)]">怨望：</span>
                        <span>{resentmentLabel}</span>
                      </div>
                    </div>
                  }
                  actionsAlign="between"
                  actions={
                    <>
                      <button
                        type="button"
                        onClick={() => onInspectPersonage?.(c.id)}
                        className="btn-base btn-secondary btn-sm flex-1"
                      >
                        <ScrollText className="w-3.5 h-3.5" />
                        卷宗
                      </button>
                      {c.alive && (
                        <button
                          type="button"
                          disabled={!canVisit || c.lastVisitTurn === state.turn}
                          onClick={() => onRoyalAction('visit_consort', c.id)}
                          className="btn-base btn-accent btn-sm flex-1"
                        >
                          <Heart className="w-3.5 h-3.5" />
                          {c.lastVisitTurn === state.turn ? '本季已临幸' : statusText === '可承圣恩' ? '临幸探视' : '探视（不承恩）'}
                        </button>
                      )}
                    </>
                  }
                />
              );
            })}
          </div>
        </HallSection>

        {/* 3. 展示区：后族台账 + 祖制婚育礼制 */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {clanEntries.length > 0 && (
            <HallSection
              zone="display"
              title="后族台账"
              subtitle="后宫定额五人 · 位缺同号顶替 · 三十岁广选德贤二妃"
              className="lg:col-span-7 flex flex-col"
              bodyClassName="flex-1 flex flex-col justify-between gap-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {clanEntries.map((clan) => {
                  const consort = state.consorts.find((c) => c.id === clan.consortId);
                  const isStrong = clan.power >= 70;
                  return (
                    <div
                      key={clan.consortId}
                      className={`p-3.5 border ${isStrong ? 'border-[rgba(158,42,43,0.48)]' : 'border-[rgba(31,28,24,0.12)]'} bg-[var(--color-paper)]`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-serif text-sm font-bold text-[var(--color-ink)]">{clan.name}</span>
                        <span className="text-[11px] text-[var(--color-ink-soft)]">
                          {consort ? <PersonNameLink state={state} name={consort.name} preferredId={consort.id} kind="personage" inspectors={inspectors} /> : '已故'} · {FACTION_META[clan.faction].name}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--color-ink-muted)] mt-2 space-y-0.5">
                        <div className={isStrong ? 'text-[var(--color-cinnabar)] font-medium' : ''}>
                          后族在朝之势：{getQualitativeClanPower(clan.power)}
                        </div>
                        <div>在朝多士 · 田产颇广</div>
                        {clan.curbed && <div>曾被裁抑，势稍敛。</div>}
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed pt-2 border-t border-[var(--color-paper-deep)]">
                后族不得掌枢密院、兵部、殿前司实兵权职；宫闱事件裁决可增减其势力、官职与田产。嫡子正位东宫时，母族势力越高，派系称颂越厚，然势盛亦招外戚专权之议。
              </p>
            </HallSection>
          )}

          <HallSection
            zone="display"
            title="祖制 · 婚育礼制"
            className={`${clanEntries.length > 0 ? 'lg:col-span-5' : 'lg:col-span-12'} flex flex-col`}
            bodyClassName="flex-1 flex flex-col justify-between gap-3 text-xs text-[var(--color-ink-soft)]"
          >
            <ul className="space-y-2 leading-relaxed">
              {YUQIN_THRIFT_RULES.map((rule, i) => (
                <li key={i} className="font-serif leading-relaxed">· {rule}</li>
              ))}
            </ul>
            <div className="pt-2.5 border-t border-[var(--color-paper-deep)] text-[var(--color-ink-muted)]">
              今上已诞育 <span className="font-mono tabular-nums">{totalChildren}</span> 人。
            </div>
          </HallSection>
        </div>
      </section>

      {/* 首次进入清宁殿：内侍禀告祖制婚育礼制 */}
      {showRulesPopup && (
        <div className="modal-backdrop z-[65]" onClick={closeRulesPopup}>
          <div
            className="modal-shell max-w-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 className="font-serif text-lg font-bold text-[var(--color-ink)]">内侍禀 · 祖制婚育</h3>
              <span className="text-xs text-[var(--color-ink-muted)]">初入清宁殿</span>
            </div>
            <div className="p-6 bg-[#FFFDF9] space-y-4">
              <div className="space-y-3 font-serif text-sm text-[var(--color-ink)] leading-relaxed">
                {YUQIN_THRIFT_FIRST_POPUP.map((line, i) => <p key={i}>{line}</p>)}
              </div>
              <div className="pt-2 text-right">
                <button
                  type="button"
                  onClick={closeRulesPopup}
                  className="btn-base btn-primary btn-md"
                >
                  知道了
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
