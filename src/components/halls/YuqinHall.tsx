import React, { useEffect, useState } from 'react';
import { Heart, ScrollText } from 'lucide-react';
import { PersonNameLink } from '../PersonNameLink';
import { HallSection, MetricCard } from '../HallSection';
import { getEmperorPortrait, CONSORT_PORTRAITS, resolvePersonagePortrait } from '../../core/data/portraits';
import { Portrait } from '../Portrait';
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
  const totalChildren = state.royals.filter((r) => r.relation === '皇子' || r.relation === '皇女').length;
  const unresolvedHaremEvents = state.pendingHaremEvents.filter((e) => !e.resolved);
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

  return (
    <div className="space-y-5">
      <div className="hall-header">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[var(--color-ink)]">清宁殿</h2>
          <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
            太医院圣体脉案 · 后宫起居与皇嗣诞育
          </p>
        </div>
      </div>

      {/* 急报区：后宫与外戚待处理事件 */}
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

      {/* 指标区：太医院当季脉案 + 展示区：祖制婚育礼制 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <HallSection
          zone="metrics"
          title="太医院当季脉案"
          right={
            <span className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)]">
              圣寿 {emperor.age} 岁（{stage}）
            </span>
          }
          className="lg:col-span-7 flex flex-col"
          bodyClassName="flex-1 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <MetricCard
                label="圣体安康"
                value={getHealthLabel(emperor.health)}
                mono={false}
                note="起居摄养以太医脉案所言为准"
              />
              <MetricCard
                label="今上皇嗣"
                value={`${totalChildren} 人`}
                note={`在籍后妃 ${consorts.filter((c) => c.alive).length} 位`}
              />
            </div>
            <p className="text-sm text-[var(--color-ink)] bg-[var(--color-paper)] p-3.5 border border-[rgba(31,28,24,0.1)] leading-relaxed font-serif">
              “{emperor.pulseNote}”
            </p>
          </div>

          <div className="pt-3 border-t border-[var(--color-paper-deep)] flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-[var(--color-ink-muted)]">
              太医据脉案随季调理，圣体盈亏见于上列脉象；若龙体劳损，可暂辍政务静养。
            </span>
            <button
              type="button"
              onClick={() => onRoyalAction('rest_emperor')}
              disabled={emperor.health >= 100 || emperor.lastRestTurn === state.turn}
              className="btn-base btn-accent btn-sm shrink-0"
            >
              {emperor.lastRestTurn === state.turn ? '本季已静养' : '静养调理圣体（脉案转佳）'}
            </button>
          </div>
        </HallSection>

        <HallSection
          zone="display"
          title="祖制 · 婚育礼制"
          className="lg:col-span-5 flex flex-col"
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

      {/* 功能区：后宫妃嫔起居录 */}
      <HallSection
        zone="action"
        title="后宫妃嫔起居录"
        subtitle="临幸探视、查阅后妃卷宗，并观其母族根基与恩宠怨望消长"
        right={
          <span className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)]">
            在籍 {consorts.length} 位
          </span>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {consorts.map((c) => {
            const canVisit = c.alive;
            const statusText = !c.alive
              ? '已薨逝'
              : c.pregnantSeasons
              ? `怀胎中（第 ${c.pregnantSeasons}/3 季）`
              : c.cooldownSeasons > 0
              ? `产后调养（尚余 ${c.cooldownSeasons} 季）`
              : c.births >= c.maxBirths
              ? '恩眷难再'
              : c.age >= 40
              ? '已过生育之龄'
              : '可承圣恩';
            const portraitSrc = resolvePersonagePortrait('女', c.age, c.portrait, CONSORT_PORTRAITS[c.rank], c.id);
            return (
              <div
                key={c.id}
                className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] flex flex-col justify-between gap-4"
              >
                <div>
                  {portraitSrc && (
                    <div className="mb-3">
                      <Portrait
                        src={portraitSrc}
                        alt={`${c.name}画像`}
                        size="sm"
                        grayscale={!c.alive}
                      />
                    </div>
                  )}
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-serif text-base font-bold text-[var(--color-ink)]">
                      <PersonNameLink state={state} name={c.name} preferredId={c.id} kind="personage" inspectors={inspectors} />
                    </span>
                    <span className={`text-xs font-semibold ${c.rank === '皇后' ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-jade)]'}`}>
                      {c.rank}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--color-ink-soft)] mt-1">
                    母族：{FACTION_META[c.familyFaction].name} · {c.age}岁 · 已产 {c.births}/{c.maxBirths} 胎
                  </div>
                  <div className="text-xs mt-2 font-medium text-[var(--color-jade)]">
                    状态：{statusText}
                  </div>
                  <div className="text-xs text-[var(--color-ink-muted)] mt-1">
                    母体康健：{c.health >= 75 ? '康泰' : c.health >= 50 ? '略显体虚' : '亏虚须慎'}
                  </div>
                  <div className="text-xs text-[var(--color-ink-soft)] mt-1 space-y-0.5">
                    <div>恩宠：{c.favor >= 75 ? '殊宠' : c.favor >= 45 ? '得宠' : c.favor >= 20 ? '寻常' : '疏远'}</div>
                    <div>势力：{(c.influence ?? 40) >= 70 ? '外戚坐大' : (c.influence ?? 40) >= 45 ? '略有根基' : '势微'}</div>
                    <div className={(c.resentment ?? 0) >= 60 ? 'text-[var(--color-cinnabar)]' : ''}>
                      怨望：{(c.resentment ?? 0) >= 60 ? '积怨难平（易构祸）' : (c.resentment ?? 0) >= 30 ? '微有怨色' : '安分'}
                    </div>
                  </div>
                </div>

                <div className="flex gap-2">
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
                </div>
              </div>
            );
          })}
        </div>
      </HallSection>

      {/* 展示区：陛下御容与镜鉴自省 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <HallSection
          zone="display"
          title="陛下御容"
          subtitle="寝宫明镜 · 燕居自观"
          className="lg:col-span-4"
          bodyClassName="text-center"
        >
          <Portrait
            src={getEmperorPortrait(emperor.age)}
            alt="陛下御容"
            size="lg"
            title={`${emperor.surname}${emperor.emperorName} · 陛下御容`}
            className="mx-auto"
          />
          <div className="text-xs text-[var(--color-ink-muted)] mt-3">
            <PersonNameLink state={state} name={`${emperor.surname}${emperor.emperorName}`} kind="emperor" inspectors={inspectors} /> · 圣寿 {emperor.age} 岁（{stage}）
          </div>
        </HallSection>

        <HallSection
          zone="display"
          title="镜鉴自省"
          icon={<ScrollText className="w-4 h-4 text-[var(--color-cinnabar)]" />}
          className="lg:col-span-8 flex flex-col"
          bodyClassName="flex-1 flex flex-col justify-between gap-4"
        >
          <div className="space-y-2">
            <p className="text-xs text-[var(--color-ink-soft)] leading-relaxed">
              清宁殿乃天子燕居之内寝。铜镜临妆，所照者不过今日之冠冕；镜外之史笔，方记一生之行事。登基改元、册后立妃、皇嗣诞育、边战凯旋、灾异赈济——凡此大事，皆录入本纪，以为后世观鉴。
            </p>
            <p className="text-xs text-[var(--color-ink-muted)] leading-relaxed">
              此像为陛下御容，随年岁推移而改；镜中见今日之圣颜，卷中见半生之功过。登基大典另有巨幅御容，示天下以正统。
            </p>
          </div>
          <div>
            <button
              type="button"
              onClick={() => onOpenEmperorArchive?.()}
              className="btn-base btn-accent btn-md"
            >
              御览本纪 · 皇帝卷宗
            </button>
          </div>
        </HallSection>
      </div>

      {/* 展示区：后族台账——外戚势力/官职/田产一览 */}
      {Object.keys(state.consortClans ?? {}).length > 0 && (
        <HallSection
          zone="display"
          title="后族台账"
          subtitle="后宫定额五人 · 位缺同号顶替 · 三十岁广选德贤二妃"
          bodyClassName="space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {Object.values(state.consortClans!).map((clan) => {
              const consort = state.consorts.find((c) => c.id === clan.consortId);
              return (
                <div
                  key={clan.consortId}
                  className={`p-3 border ${clan.power > 70 ? 'border-[rgba(158,42,43,0.5)]' : 'border-[rgba(31,28,24,0.12)]'} bg-[var(--color-paper)]`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-serif text-sm font-bold text-[var(--color-ink)]">{clan.name}</span>
                    <span className="text-[11px] text-[var(--color-ink-soft)]">
                      {consort ? <PersonNameLink state={state} name={consort.name} preferredId={consort.id} kind="personage" inspectors={inspectors} /> : '已故'} · {FACTION_META[clan.faction].name}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--color-ink-muted)] mt-1.5 space-y-0.5">
                    <div>外戚之势：{getQualitativeClanPower(clan.power)}</div>
                    <div>在朝多士 · 田产颇广</div>
                    {clan.curbed && <div>曾被裁抑，势稍敛。</div>}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed">
            后族不得掌枢密院、兵部、殿前司实兵权职；宫闱事件裁决可增减其势力、官职与田产。嫡子正位东宫时，母族势力越高，派系称颂越厚，然势盛亦招外戚专权之议。
          </p>
        </HallSection>
      )}

      {/* 首次进入清宁殿：内侍禀告祖制婚育礼制 */}
      {showRulesPopup && (
        <div className="modal-backdrop z-[65]" onClick={closeRulesPopup}>
          <div
            className="modal-shell max-w-lg paper-texture p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-baseline justify-between border-b border-[var(--color-paper-deep)] pb-3">
              <h3 className="font-serif text-lg font-bold text-[var(--color-ink)]">内侍禀 · 祖制婚育</h3>
              <span className="text-xs text-[var(--color-ink-muted)]">初入清宁殿</span>
            </div>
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
      )}
    </div>
  );
};
