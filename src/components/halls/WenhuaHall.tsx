import { formatYear, formatEraYear } from '../../utils/chrono';
import React, { useState } from 'react';
import { GraduationCap, Scroll, Library, ScrollText, Crown, BookOpen, Landmark, UserRound } from 'lucide-react';
import { FACTION_META, getQualitativeLoyalty, getQualitativeStat } from '../../data/staticData';
import { getSanshiPortrait, getOfficePortrait } from '../../data/portraits';
import { Portrait } from '../Portrait';
import { GameState, MinisterShiyiEntry } from '../../types/game';
import { CultureActionId, CulturePolicyPatch, getOfficeMeta } from '../../engine/simulation';
import { turnActionUsed } from '../../engine/turnScope';
import { DAIZHI_TITLE, DAIZHI_CAP, DAIZHI_WAIT_SEASONS, daizhiList, daizhiVacantOffices } from '../../engine/daizhiSystem';
import { ECONOMY_SCALE } from '../../engine/economyScale';
import { PersonNameLink } from '../PersonNameLink';
import {
  cultureProjectPlan, getRitualPolicy, scholarMoodLabel, wenhuaOfficeLabel,
} from '../../engine/cultureSystem';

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
  /** 2026-12-03：跨殿跳转——起复/议谥实际操作在宣政殿奏折里 */
  onGoHall?: (hall: 'xuanzheng') => void;
}

type WenhuaSubView = 'rites' | 'wenjiao' | 'ritual' | 'starchives' | 'shame' | 'sanshi' | 'daizhi';

/** 单条谥号档案卡片（辅臣录/佞臣录共用） */
const ArchiveCard: React.FC<{ entry: MinisterShiyiEntry; shame?: boolean }> = ({ entry, shame }) => {
  const portrait = getOfficePortrait(
    entry.isMartial ? 'shumishi' : 'shangshuling',
  );
  return (
    <div className={`bg-[var(--color-paper)] border p-4 flex gap-4 ${shame ? 'border-[rgba(120,40,30,0.35)]' : 'border-[rgba(31,28,24,0.14)]'}`}>
      <Portrait
        src={portrait}
        alt={entry.name}
        size="sm"
      />
      <div className="flex-1 min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-serif text-base font-bold text-[var(--color-ink)]">{entry.name}</span>
          <span className={`font-serif text-sm font-bold ${shame ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-jade)]'}`}>
            {entry.finalShiyi ? `谥「${entry.finalShiyi}」` : '未定谥'}
          </span>
          <span className="text-[11px] text-[var(--color-ink-muted)]">{entry.finalTier ?? ''}</span>
        </div>
        <div className="text-xs text-[var(--color-ink-soft)]">
          原任 {entry.peakOfficeLabel} · {entry.eraYearLabel}入录
          {entry.diedInBattle && <span className="text-[var(--color-cinnabar)]"> · 死于王事</span>}
        </div>
        {entry.finalMeaning && (
          <div className="text-xs text-[var(--color-ink-soft)] italic">谥义：{entry.finalMeaning}</div>
        )}
        <div className="text-xs text-[var(--color-ink-soft)] leading-relaxed">
          <span className="text-[var(--color-ink-muted)]">生前行状：</span>
          {entry.notableDeeds.map((d, i) => <span key={i}>· {d}{i < entry.notableDeeds.length - 1 ? '　' : ''}</span>)}
        </div>
        {entry.playerComment && (
          <div className="mt-2 pt-2 border-t border-[rgba(31,28,24,0.08)] text-xs text-[var(--color-ink)]">
            <strong>御评：</strong>{entry.playerComment}
          </div>
        )}
      </div>
    </div>
  );
};

export const WenhuaHall: React.FC<WenhuaHallProps> = ({
  state,
  onCultureAction,
  onInspectOffice,
  onInspectOfficial,
  onAppointDaizhi,
  onGoHall,
}) => {
  const inspectors = { onInspectOfficial };
  const [subView, setSubView] = useState<WenhuaSubView>('rites');
  const [selectedDaizhiOffice, setSelectedDaizhiOffice] = useState<Record<string, string>>({});
  const libuHolder = state.centralOffices.libu_rites.holderId
    ? state.officials[state.centralOffices.libu_rites.holderId]
    : null;
  const hanlinHolder = state.centralOffices.hanlin_xueshi.holderId
    ? state.officials[state.centralOffices.hanlin_xueshi.holderId]
    : null;

  const nextKejuIn = Math.max(1, 12 - (state.turn - state.lastKejuTurn));

  return (
    <div className="space-y-6">
      <div className="hall-header">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[var(--color-ink)]">崇文殿</h2>
          <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
            科举取士 · 刊书修史兴学 · 礼乐典仪 · 起居注与辅臣佞臣录
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-2.5 py-1.5 border border-[rgba(31,28,24,0.12)] bg-[var(--color-paper)] text-[var(--color-ink-soft)]">
            士林风向：<strong className="text-[var(--color-ink)]">{scholarMoodLabel(state)}</strong>
          </span>
          <button
            type="button"
            onClick={() => onInspectOffice('libu_rites')}
            className="office-chip"
          >
            礼部尚书：<strong>{libuHolder ? `${libuHolder.name}·${FACTION_META[libuHolder.faction].name}` : '空缺'}</strong>
          </button>
          <button
            type="button"
            onClick={() => onInspectOffice('hanlin_xueshi')}
            className="office-chip"
          >
            翰林院学士：<strong>{hanlinHolder ? `${hanlinHolder.name}·${FACTION_META[hanlinHolder.faction].name}` : '空缺'}</strong>
          </button>
        </div>
      </div>

      {/* 崇文殿子导航 */}
      <div className="tab-bar">
        {([
          ['rites', '科举与起居注', GraduationCap],
          ['wenjiao', '刊书修史兴学', BookOpen],
          ['ritual', '礼乐典仪', Landmark],
          ['starchives', `辅臣录 (${(state.starchives ?? []).length})`, Scroll],
          ['shame', `佞臣录 (${(state.shameArchives ?? []).length})`, Library],
          ['sanshi', '三公优礼', Crown],
          ['daizhi', `待制录 (${daizhiList(state).length}/${DAIZHI_CAP})`, UserRound],
        ] as const).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSubView(key)}
            className={`tab-item ${subView === key ? 'tab-item-active' : ''}`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {subView === 'rites' && (
      <>
      {/* 2026-12-04：先帝谥号由登基首朝礼部拟谥折一次性钦定，此处只作只读追尊展示，不再提供玩家自由追改入口。 */}
      <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.14)]">
        <div className="text-xs text-[var(--color-ink-soft)]">
          先帝追尊：谥号 <strong className="text-[var(--color-ink)]">{state.emperor.predecessorPosthumous ?? '未定'}</strong>
          {state.emperor.predecessorTemple && ` · 庙号 ${state.emperor.predecessorTemple}`}
          <span className="ml-2 text-[var(--color-ink-muted)]">（登基首朝礼部拟谥，翰林驳议、门下复核）</span>
        </div>
      </div>
      {/* Two columns: Keju examination + Imperial Chronicle */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.14)] p-5 space-y-4">
          <h3 className="font-serif text-base font-bold text-[var(--color-ink)] flex items-center gap-2">
            <GraduationCap className="w-4 h-4 text-[var(--color-ink-muted)]" />
            科举取士与入仕格局
          </h3>
          <div className="text-xs text-[var(--color-ink-soft)] space-y-2 leading-relaxed">
            <p>崇文殿按制三年一试（每十二回合自动开科），距下次正科尚余 <strong className="font-mono tabular-nums text-[var(--color-ink)]">{nextKejuIn}</strong> 季。</p>
            <p>
              当前礼部尚书出身 <strong>{libuHolder ? FACTION_META[libuHolder.faction].name : '空缺'}</strong>：
              {libuHolder?.faction === 'shijia'
                ? '世家掌礼部，科举与荫补多向门阀子弟倾斜。'
                : '清流掌礼部，寒门正途畅通，可逐年稀释世家仕途垄断。'}
            </p>
          </div>
          {/* 取士国策：影响下一科录取，每次调整按变更项耗银 */}
          {(() => {
            const p = state.kejuPolicy ?? { quota: 4 as const, restrictYin: false, regionalQuota: false, examFocus: '经义' as const };
            return (
              <div className="border border-[var(--color-paper-deep)] p-3 space-y-2 bg-[var(--color-paper)]">
                <div className="text-xs font-semibold text-[var(--color-ink)]">取士国策（下一科生效）</div>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <label className="flex items-center gap-1.5 text-[var(--color-ink-soft)]">
                    名额
                    <select
                      value={p.quota}
                      onChange={(e) => onCultureAction('keju_policy', undefined, undefined, { quota: Number(e.target.value) as 3 | 4 | 6 })}
                      className="border border-[var(--color-paper-deep)] bg-[var(--color-paper-bright)] px-1 py-0.5 text-[var(--color-ink)]"
                    >
                      <option value={3}>3 · 从严</option>
                      <option value={4}>4 · 旧制</option>
                      <option value={6}>6 · 扩招</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-1.5 text-[var(--color-ink-soft)]">
                    科目
                    <select
                      value={p.examFocus}
                      onChange={(e) => onCultureAction('keju_policy', undefined, undefined, { examFocus: e.target.value as '经义' | '策论' | '实务' })}
                      className="border border-[var(--color-paper-deep)] bg-[var(--color-paper-bright)] px-1 py-0.5 text-[var(--color-ink)]"
                    >
                      <option value="经义">经义</option>
                      <option value="策论">策论</option>
                      <option value="实务">实务</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-1.5 text-[var(--color-ink-soft)]">
                    <input type="checkbox" checked={p.restrictYin} onChange={(e) => onCultureAction('keju_policy', undefined, undefined, { restrictYin: e.target.checked })} />
                    限荫补
                  </label>
                  <label className="flex items-center gap-1.5 text-[var(--color-ink-soft)]">
                    <input type="checkbox" checked={p.regionalQuota} onChange={(e) => onCultureAction('keju_policy', undefined, undefined, { regionalQuota: e.target.checked })} />
                    分道定额
                  </label>
                </div>
                <div className="text-[10px] text-[var(--color-ink-muted)]">每变更一项耗银 16,000两，并引起相应派系好感波动。</div>
              </div>
            );
          })()}

          <button
            type="button"
            disabled={state.treasury < 60000 || turnActionUsed(state, 'expand_keju')}
            onClick={() => onCultureAction('expand_keju')}
            className="w-full py-2.5 text-xs font-medium bg-[var(--color-ink)] hover:bg-[var(--color-cinnabar)] disabled:opacity-40 text-[var(--color-paper-bright)] transition-colors"
          >
            {turnActionUsed(state, 'expand_keju') ? '特开恩科（本季已开）' : '特开恩科广取寒门进士（60,000两）'}
          </button>

          {/* 登科录：常驻榜单，可查历科录取与士林风向 */}
          {(() => {
            const records = [...(state.kejuRecords ?? [])].reverse();
            if (!records.length) return null;
            return (
              <div className="border-t border-[rgba(31,28,24,0.12)] pt-3">
                <div className="text-xs font-semibold text-[var(--color-ink)] mb-1.5">历科登科录（{records.length}科）</div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {records.slice(0, 8).map((r) => (
                    <div key={r.id} className="text-[11px] text-[var(--color-ink-soft)] bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)] p-2">
                      <div className="font-medium text-[var(--color-ink)]">
                        {r.year}年{r.kind} · 录{r.quota}人 · {r.commonerRatio >= 0.6 ? '寒门居多' : r.commonerRatio <= 0.2 ? '世胄为主' : '寒门与世胄相参'}
                      </div>
                      <div>{r.factionSummary} · {r.moodNote}</div>
                      <div className="text-[10px] text-[var(--color-ink-muted)]">登第：{r.admitted.map((a) => a.name).join('、')}</div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* 翰林院待诏名册：中进士者先在翰林院待诏，须经拔擢方入候选池 */}
          {(() => {
            const waiting = (state.talentPool ?? []).filter((t) => t.inHanlinWaiting);
            if (waiting.length === 0) return null;
            return (
              <div className="pt-3 border-t border-[rgba(31,28,24,0.12)]">
                <div className="text-xs font-medium text-[var(--color-ink)] mb-1.5">
                  翰林院待诏（{waiting.length}人 · 须拔擢后方入候选池）
                </div>
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {waiting.map((t) => (
                    <div key={t.id} className="flex items-center justify-between gap-2 p-2 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                      <div className="text-[11px] text-[var(--color-ink-soft)] min-w-0">
                        <span className="font-medium text-[var(--color-ink)]">{t.name}</span>
                        {' · '}{t.source}{' · '}{FACTION_META[t.faction].name} · {t.entryYear}年入馆
                      </div>
                      <div className="shrink-0 flex gap-1">
                        {(state.officials[t.id]?.hanlinTeachCount ?? 0) < 2 && (
                          <button
                            type="button"
                            onClick={() => onCultureAction('teach_hanlin', undefined, t.id)}
                            className="px-2 py-1 text-[11px] border border-[var(--color-ink-muted)] text-[var(--color-ink-soft)] hover:border-[var(--color-ink)]"
                            title="10,000两，提才具与忠诚"
                          >
                            教习{state.officials[t.id]?.hanlinTeachCount ? ` ${state.officials[t.id].hanlinTeachCount}/2` : ''}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onCultureAction('promote_hanlin', undefined, t.id)}
                          className="px-2 py-1 text-[11px] border border-[var(--color-cinnabar)] text-[var(--color-cinnabar)] hover:bg-[var(--color-cinnabar)] hover:text-[var(--color-paper-bright)] disabled:opacity-40"
                          title={(state.officials[t.id]?.hanlinTeachCount ?? 0) > 0 ? '已经教习' : undefined}
                        >
                          拔擢
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* 恩荫名额台账（固定制度，不设宽严国策）：按官位层级定名额，每年结算，终身有定限 */}
          {(() => {
            const ledger = (state.yinLedger ?? []).filter((r) => r.lifetimeUsed < r.lifetimeCap);
            if (ledger.length === 0) return null;
            return (
              <div className="pt-3 border-t border-[rgba(31,28,24,0.12)]">
                <div className="text-xs font-medium text-[var(--color-ink)] mb-1.5">
                  恩荫名额台账（{ledger.length}员有资格 · 每年结算 · 不可自选人选）
                </div>
                <div className="space-y-1 max-h-32 overflow-y-auto text-[11px] text-[var(--color-ink-soft)]">
                  {ledger.slice(0, 12).map((r) => (
                    <div key={r.officialId + r.officeId} className="flex justify-between gap-2">
                      <span className="truncate">{r.officialName}·{r.officeLabel}</span>
                      <span className="shrink-0 font-mono tabular-nums text-[var(--color-ink-muted)]">
                        年{r.usedThisYear}/{r.annualQuota} · 终身{r.lifetimeUsed}/{r.lifetimeCap}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="text-[10px] text-[var(--color-ink-muted)] mt-1 leading-relaxed">
                  文职恩荫出身极难升至三省长官（须更多高级履历，否则加“权”字）；武职一路不受此限。
                </div>
              </div>
            );
          })()}
        </div>

        <div className="lg:col-span-7 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.14)] p-5 space-y-3">
          <h3 className="font-serif text-base font-bold text-[var(--color-ink)] flex items-center gap-2">
            <Scroll className="w-4 h-4 text-[var(--color-ink-muted)]" />
            本朝起居注 · 国史大事记（最近 {Math.min(25, state.chronicle.length)} 条）
          </h3>
          <div className="divide-y divide-[rgba(31,28,24,0.08)] max-h-[360px] overflow-y-auto text-xs">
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
                        <button type="button" title="直书：士林称许、清流好感升、后世史评加分" onClick={() => onCultureAction('chronicle_censure', '直书', String(item.turn))} className="text-[10px] px-1.5 py-0.5 border border-[var(--color-jade)] text-[var(--color-jade)] hover:bg-[rgba(43,91,78,0.08)]">直书</button>
                        <button type="button" title="讳书：当事者得全、士林窃议、史笔有亏" onClick={() => onCultureAction('chronicle_censure', '讳书', String(item.turn))} className="text-[10px] px-1.5 py-0.5 border border-[rgba(31,28,24,0.25)] text-[var(--color-ink-soft)] hover:border-[var(--color-cinnabar)]">讳书</button>
                      </>
                    )}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
      </>
      )}

      {/* ===== 文教：刊经史 / 兴州县学 / 修国史，按道里远近定期 ===== */}
      {subView === 'wenjiao' && (() => {
        const active = (state.pendingProjects ?? []).filter((p) =>
          p.type === 'publish_classics' || p.type === 'found_school' || p.type === 'compile_history'
        );
        const deedList = [...(state.cultureDeeds ?? [])].reverse().slice(0, 12);
        const label = (t: string) => t === 'publish_classics' ? '刊经史颁州县学' : t === 'found_school' ? '兴州县学' : '修国史实录';
        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.14)] p-5 space-y-4">
              <div>
                <h3 className="font-serif text-base font-bold text-[var(--color-ink)] flex items-center gap-2">
                  <BookOpen className="w-4 w-4 text-[var(--color-ink-muted)]" />
                  刊书修史兴学
                </h3>
                <p className="text-xs text-[var(--color-ink-muted)] mt-1 leading-relaxed">
                  文教非一蹴而就：下令当季只拨工料，按道里远近定期竣工后见效。京畿快、远道慢；国史在京修撰，例以两季成书。
                  崇文殿主导官（翰林学士、礼部尚书）成色：{wenhuaOfficeLabel(state)}。士林风向：{scholarMoodLabel(state)}。
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {([
                  ['publish_classics', '刊经史颁学', '刻板颁行州县学，士林向学、寒门得诵习之资', 2400],
                  ['found_school', '兴州县学', '增县学、固税基、开风化', 1800],
                  ['compile_history', '修国史实录', '据起居注笔削成书，藏于史馆', 3200],
                ] as const).map(([t, title, desc, cost]) => {
                  const plan = cultureProjectPlan('jingji', t);
                  const seasonText = t === 'compile_history' ? '京畿·2季' : `${plan.distanceTier === '京畿' ? '京畿' : '按道远近'}·${plan.seasons}季封顶`;
                  return (
                    <div key={t} className="border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper)] p-3 space-y-1.5 flex flex-col">
                      <div className="font-serif font-bold text-sm text-[var(--color-ink)]">{title}</div>
                      <div className="text-[10px] text-[var(--color-ink-soft)] leading-snug flex-1">{desc}</div>
                      <div className="text-[10px] text-[var(--color-ink-muted)]">银 {(cost * ECONOMY_SCALE).toLocaleString()} 两 · 精 1 · {seasonText}</div>
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          const daoId = e.target.value;
                          if (daoId) onCultureAction(t, undefined, daoId);
                          e.target.value = '';
                        }}
                        className="w-full border border-[var(--color-paper-deep)] bg-[var(--color-paper-bright)] px-1 py-1 text-[11px] text-[var(--color-ink)]"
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
                <div className="border border-[var(--color-ochre)] bg-[var(--color-paper-muted)] p-2 text-[11px] text-[var(--color-ink-soft)] space-y-1">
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
            <div className="lg:col-span-5 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.14)] p-5">
              <h3 className="font-serif text-base font-bold text-[var(--color-ink)] mb-2">文教实绩（最近 {deedList.length} 条）</h3>
              {deedList.length === 0 ? (
                <div className="text-xs text-[var(--color-ink-muted)]">尚无文教办理记录。</div>
              ) : (
                <div className="divide-y divide-[rgba(31,28,24,0.08)] text-[11px] text-[var(--color-ink-soft)] max-h-[360px] overflow-y-auto">
                  {deedList.map((d, i) => (
                    <div key={i} className="py-1.5">
                      <span className="text-[var(--color-ink-muted)]">{d.year}年 · </span>{d.detail}
                    </div>
                  ))}
                </div>
              )}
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
          <div className="bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.14)] p-6 space-y-4">
            <div className="pb-3 border-b border-[rgba(31,28,24,0.1)]">
              <h3 className="font-serif text-lg font-bold text-[var(--color-ink)] flex items-center gap-2">
                <Landmark className="w-5 w-5 text-[var(--color-cinnabar)]" />
                礼乐典仪 · 定礼正纲
              </h3>
              <p className="text-xs text-[var(--color-ink-muted)] mt-1 leading-relaxed">
                礼者，国之纲纪。祭祀、朝仪、服色三者各有奢俭，更定则士林风气、宗室与各方派系好感随之而动。每更一项耗银 24,000 两。
              </p>
            </div>
            <div className="space-y-3">
              {rows.map(([key, title, desc]) => (
                <div key={key} className="border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper)] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-serif font-bold text-sm text-[var(--color-ink)]">{title}</span>
                    <div className="flex gap-1">
                      {ranks.map((r) => (
                        <button
                          key={r}
                          type="button"
                          disabled={p[key] === r}
                          onClick={() => onCultureAction('ritual_policy', undefined, undefined, { [key]: r })}
                          className={`px-3 py-1 text-xs border transition-colors ${p[key] === r
                            ? 'bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)] border-[var(--color-cinnabar)]'
                            : 'border-[rgba(31,28,24,0.18)] text-[var(--color-ink-soft)] hover:border-[var(--color-cinnabar)]'}`}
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
          </div>
        );
      })()}

      {/* ===== 辅臣录：善谥重臣档案（生平 + 御评 + 官职立绘） ===== */}
      {subView === 'starchives' && (
        <div className="bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.14)] p-6 space-y-4">
          <div className="pb-3 border-b border-[rgba(31,28,24,0.1)]">
            <h3 className="font-serif text-lg font-bold text-[var(--color-ink)] flex items-center gap-2">
              <ScrollText className="w-5 h-5 text-[var(--color-jade)]" />
              《辅臣录》· 名臣谥议
            </h3>
            <p className="text-xs text-[var(--color-ink-muted)] mt-1 leading-relaxed">
              录三省长官、枢密使与三公善终者之行迹。礼部拟谥、翰林驳议、门下复核，三谥御择其一。
              战死武将恤谥亦入此录（不限级别）。谥法分文臣、武臣、通谥三类，字有高下。
            </p>
            {onGoHall && (
              <button type="button" onClick={() => onGoHall('xuanzheng')} className="mt-2 text-xs text-[var(--color-cinnabar)] hover:underline">
                赴宣政殿处理待议谥折 ›
              </button>
            )}
          </div>
          {(state.starchives ?? []).length === 0 ? (
            <div className="text-center py-12 text-sm text-[var(--color-ink-muted)]">
              尚无名臣入录。三省长官、枢密使或三公去世后，礼部将奏请议谥。
            </div>
          ) : (
            <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
              {(state.starchives ?? []).map((entry, i) => <ArchiveCard key={i} entry={entry} />)}
            </div>
          )}
        </div>
      )}

      {/* ===== 佞臣录：恶谥奸臣独立存档（不入辅臣录） ===== */}
      {subView === 'shame' && (
        <div className="bg-[var(--color-paper-bright)] border border-[rgba(120,40,30,0.25)] p-6 space-y-4">
          <div className="pb-3 border-b border-[rgba(120,40,30,0.15)]">
            <h3 className="font-serif text-lg font-bold text-[var(--color-cinnabar)] flex items-center gap-2">
              <Library className="w-5 h-5" />
              《佞臣录》· 恶谥别存
            </h3>
            <p className="text-xs text-[var(--color-ink-muted)] mt-1 leading-relaxed">
              贪墨败德、忠心沦丧或被诛削职者，得恶谥，别为一编，不入《辅臣录》。
              谥法有云"惩恶劝善"，此录即所以昭炯戒。
            </p>
          </div>
          {(state.shameArchives ?? []).length === 0 ? (
            <div className="text-center py-12 text-sm text-[var(--color-ink-muted)]">
              幸无奸臣入册。若大臣贪酷乱政而卒，礼部将议恶谥，别录于此。
            </div>
          ) : (
            <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
              {(state.shameArchives ?? []).map((entry, i) => <ArchiveCard key={i} entry={entry} shame />)}
            </div>
          )}
        </div>
      )}

      {/* ===== 三公优礼：太尉/司徒/司空荣养虚衔 ===== */}
      {subView === 'sanshi' && (
        <div className="bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.14)] p-6 space-y-4">
          <div className="pb-3 border-b border-[rgba(31,28,24,0.1)]">
            <h3 className="font-serif text-lg font-bold text-[var(--color-ink)] flex items-center gap-2">
              <Crown className="w-5 h-5 text-[var(--color-cinnabar)]" />
              三公优礼 · 优礼不预政
            </h3>
            <p className="text-xs text-[var(--color-ink-muted)] mt-1 leading-relaxed">
              太尉、司徒、司空为荣誉虚衔，唯三省长官与枢密使可升。升任者优禄养望、可议政而不掌实权，
              不听其言亦无派系之损。每季俸禄国库支银 8,000两/人；国难之际可起复。三席不必配齐。
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(['太尉', '司徒', '司空'] as const).map((title) => {
              const rec = (state.sanshi ?? []).find((r) => r.title === title);
              const holder = rec ? state.officials[rec.officialId] : null;
              return (
                <div key={title} className={`border p-4 space-y-2 ${rec ? 'border-[var(--color-cinnabar)] bg-[var(--color-paper)]' : 'border-[rgba(31,28,24,0.14)] bg-[var(--color-paper-muted)]'}`}>
                  <Portrait src={getSanshiPortrait(title)} alt={title} size="lg" />
                  <div className="font-serif text-lg font-bold text-[var(--color-ink)]">{title}</div>
                  {rec ? (
                    <div className="text-xs text-[var(--color-ink-soft)] space-y-1">
                      <div>现任：<strong className="text-[var(--color-ink)]"><PersonNameLink state={state} name={rec.name} preferredId={rec.officialId} kind="official" inspectors={inspectors} /></strong>（原{rec.formerOfficeLabel}）</div>
                      <div>派系：{FACTION_META[rec.faction]?.name ?? rec.faction}</div>
                      <div>忠诚：{holder ? getQualitativeLoyalty(holder.loyalty, holder.intelLevel) : '—'} · 荣养起第{state.turn - rec.promotedTurn}季</div>
                      {rec.restoredTurn && <div className="text-[var(--color-cinnabar)]">已于第{rec.restoredTurn}季起复</div>}
                      {holder && onInspectOfficial && (
                        <button
                          type="button"
                          onClick={() => onInspectOfficial(holder.id)}
                          className="mt-1 text-[var(--color-cinnabar)] hover:underline"
                        >
                          查看卷宗 ›
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="text-xs text-[var(--color-ink-muted)]">此席空缺。可于宣政殿/官员卷宗对合资格重臣发起荣养奏请。</div>
                  )}
                </div>
              );
            })}
          </div>
          {onGoHall && (
            <p className="text-xs text-[var(--color-ink-muted)] mt-3">
              荣养、起复之奏请皆在宣政殿裁断。
              <button type="button" onClick={() => onGoHall('xuanzheng')} className="ml-2 text-[var(--color-cinnabar)] hover:underline">赴宣政殿 ›</button>
            </p>
          )}
        </div>
      )}

      {subView === 'daizhi' && (
        <div className="bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.14)] p-5 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[rgba(31,28,24,0.10)] pb-3">
            <h3 className="font-serif text-base font-bold text-[var(--color-ink)] flex items-center gap-2">
              <UserRound className="w-4 h-4 text-[var(--color-ink-muted)]" />
              崇文殿待制录
            </h3>
            <span className="text-xs text-[var(--color-ink-muted)]">
              在录 {daizhiList(state).length} / {DAIZHI_CAP} 人 · 候缺满 {DAIZHI_WAIT_SEASONS} 季改授
            </span>
          </div>
          <p className="text-xs text-[var(--color-ink-soft)] leading-relaxed">
            无过而被他人顶替、暂未转任之员，授「{DAIZHI_TITLE}」虚衔以备顾问，不占实职。遇同级官职出缺优先起补；员额五人，候缺逾一年则按才具改授低一级职。
          </p>
          {daizhiList(state).length === 0 ? (
            <div className="text-xs text-[var(--color-ink-muted)] border border-dashed border-[rgba(31,28,24,0.18)] p-6 text-center">
              录中暂无待制。以他人顶替现任官职时，原任无过者自动入录。
            </div>
          ) : (
            <div className="space-y-3">
              {daizhiList(state).map((off) => {
                const vacancies = daizhiVacantOffices(state, off);
                const chosen = selectedDaizhiOffice[off.id] ?? vacancies.find((v) => v.sameTier)?.officeId ?? vacancies[0]?.officeId ?? '';
                const waited = state.turn - (off.displacedTurn ?? state.turn);
                const formerLabel = off.displacedFromOfficeId ? getOfficeMeta(off.displacedFromOfficeId, state).label : '—';
                return (
                  <div key={off.id} className="bg-[var(--color-paper)] border border-[rgba(31,28,24,0.14)] p-4 flex flex-wrap gap-4 items-start">
                    <Portrait src={getOfficePortrait('shangshuling')} alt={off.name} size="sm" />
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="font-serif text-base font-bold text-[var(--color-ink)]"><PersonNameLink state={state} name={off.name} preferredId={off.id} kind="official" inspectors={inspectors} /></span>
                        <span className="text-xs text-[var(--color-cinnabar)]">{DAIZHI_TITLE}</span>
                        <span className="text-[11px] text-[var(--color-ink-muted)]">{FACTION_META[off.faction]?.name ?? off.faction}</span>
                      </div>
                      <div className="text-xs text-[var(--color-ink-soft)]">
                        原任 {formerLabel} · 第{off.displacedTurn}季入录 · 候缺 {waited} 季
                        {waited >= DAIZHI_WAIT_SEASONS - 2 && <span className="text-[var(--color-cinnabar)]"> · 将满改授之期</span>}
                      </div>
                      <div className="text-xs text-[var(--color-ink-soft)]">
                        吏治 {getQualitativeStat(off.admin, off.intelLevel)} · 兵略 {getQualitativeStat(off.military, off.intelLevel)} · 声望 {getQualitativeStat(off.prestige, off.intelLevel)} · 忠诚 {getQualitativeLoyalty(off.loyalty, off.intelLevel)}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <select
                          value={chosen}
                          onChange={(e) => setSelectedDaizhiOffice((prev) => ({ ...prev, [off.id]: e.target.value }))}
                          className="text-xs bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.18)] px-2 py-1 max-w-[16rem]"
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
                          className="px-3 py-1 text-xs bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)] disabled:opacity-40"
                        >
                          起补视事
                        </button>
                        {onInspectOfficial && (
                          <button type="button" onClick={() => onInspectOfficial(off.id)} className="text-xs text-[var(--color-cinnabar)] hover:underline">
                            查看卷宗 ›
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
