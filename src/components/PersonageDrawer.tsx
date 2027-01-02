import React from 'react';
import { X, ScrollText } from 'lucide-react';
import { Portrait } from './Portrait';
import { FACTION_META } from '../core/data/staticData';
import {
  CONSORT_PORTRAITS,
  getKinDisplayPortrait,
  getOfficePortrait,
  isCurrentZongzhengQingRoyal,
  resolvePersonagePortrait,
  resolveKinPortrait,
} from '../core/data/portraits';
import { getPersonageArchive } from '../core/engine/personageArchive';
import { princelyHouseDisplay } from '../core/engine/princelyHouse';
import { PersonNameLink } from './PersonNameLink';
import { Consort, GameState, PERSONALITY_META, PersonageArchiveEntry, RoyalMember } from '../core/types/game';
import { MemoTarget } from '../core/engine/memoNotes';
import { MemoBadge } from './MemoBadge';
import { useEscapeClose } from '../hooks/useEscapeClose';

interface PersonageDrawerProps {
  state: GameState;
  personId: string;
  onClose: () => void;
  /** 卷宗内已带 ID 的亲属/配偶继续可点开对应卷宗 */
  onInspectOfficial?: (officialId: string) => void;
  onInspectPersonage?: (personId: string) => void;
  /** 御览备忘角标：纯玩家批注入口 */
  onOpenMemo?: (target: MemoTarget) => void;
}

const KIND_STYLE: Record<PersonageArchiveEntry['kind'], string> = {
  册封: 'text-[var(--color-cinnabar)]',
  立储: 'text-[var(--color-cinnabar)]',
  封爵: 'text-[var(--color-ochre)]',
  诞育: 'text-[var(--color-jade)]',
  婚配: 'text-[var(--color-jade)]',
  和亲: 'text-[var(--color-ochre)]',
  赐名: 'text-[var(--color-ink)]',
  进封: 'text-[var(--color-ochre)]',
  薨逝: 'text-[var(--color-ink-muted)]',
  宫闱: 'text-[var(--color-ink-soft)]',
  其他: 'text-[var(--color-ink-soft)]',
};

/** 后妃 / 宗室的个人档案卷宗 */
export const PersonageDrawer: React.FC<PersonageDrawerProps> = ({ state, personId, onClose, onInspectOfficial, onInspectPersonage, onOpenMemo }) => {
  useEscapeClose(onClose);
  const consort: Consort | undefined = (state.consorts ?? []).find((c) => c.id === personId);
  const royal: RoyalMember | undefined = (state.royals ?? []).find((r) => r.id === personId)
    ?? (state.externalRelatives ?? []).find((r) => r.id === personId);
  if (!consort && !royal) return null;

  const inspectors = { onInspectOfficial, onInspectPersonage };
  const archive = getPersonageArchive(state, personId);
  const name = consort?.name ?? royal?.name ?? '';
  const source = (consort ?? royal)!;
  // 同身份他人已用立绘：老存档缺字段时兜底也避开，避免两名皇妹卷宗撞脸
  const groupKey = royal ? (royal.isCrownPrince ? '太子' : royal.relation) : '';
  const usedPortraits = royal
    ? (state.royals ?? [])
        .filter((o) => o.id !== personId && (o.isCrownPrince ? '太子' : o.relation) === groupKey && o.portrait)
        .map((o) => o.portrait as string)
    : [];
  // 外戚任官者优选官职相，与外戚册、官员名录、卷宗同源；其余沿用既有口径
  const portraitSrc = consort
    ? resolvePersonagePortrait('女', consort.age, consort.portrait, CONSORT_PORTRAITS[consort.rank], consort.id)
    : royal!.relation === '外戚'
    ? getKinDisplayPortrait(state, royal!, usedPortraits)
    : isCurrentZongzhengQingRoyal(state, royal!.id)
    ? getOfficePortrait('zongzheng_qing')
    : resolveKinPortrait(royal!, usedPortraits);
  const detailed = Boolean(royal && (royal.relation === '皇弟' || royal.relation === '皇子' || royal.title.includes('亲王') || royal.title.includes('太子')));

  return (
    <div className="modal-backdrop z-[70]" onClick={onClose}>
      <div
        className={`modal-shell ${portraitSrc ? 'max-w-3xl' : 'max-w-xl'}`}
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header items-start shrink-0">
          <div className="min-w-0">
            <h2 className="font-serif text-lg font-bold text-[var(--color-ink)] flex items-center gap-2">
              <ScrollText className="w-5 h-5 text-[var(--color-cinnabar)]" />
              {name} · 卷宗
              {onOpenMemo && (
                <MemoBadge
                  state={state}
                  category="personage"
                  id={personId}
                  label={name}
                  onOpenMemo={onOpenMemo}
                />
              )}
            </h2>
            <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
              {consort
                ? `后宫·${consort.rank} · 父族${FACTION_META[consort.familyFaction].name} · ${consort.alive ? `${consort.age}岁` : '已薨'}`
                : royal
                ? `宗室·${royal.relation} · ${royal.title}${royal.isCrownPrince ? '（东宫储君）' : ''} · ${royal.alive ? `${royal.age}岁` : '已故'}`
                : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭个人卷宗"
            className="btn-base btn-ghost p-2 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="dossier-split">
          {/* 左侧独立大立绘区（未成年无立绘时自动退为单栏） */}
          {portraitSrc && (
            <aside className="dossier-portrait-pane">
              <div className="dossier-portrait-frame">
                <Portrait
                  src={portraitSrc}
                  alt={`${name}画像`}
                  size="hero"
                  grayscale={!source.alive}
                />
              </div>
              <div className="w-full text-center space-y-1">
                <div className="font-serif text-base font-bold text-[var(--color-ink)]">{name}</div>
                <div className="text-xs text-[var(--color-ink-soft)]">
                  {consort ? consort.rank : royal!.title}
                </div>
                <div className="text-[11px] text-[var(--color-ink-muted)] pt-0.5 border-t border-[rgba(31,28,24,0.1)]">
                  {consort ? '后宫御容' : `宗室御容 · ${royal!.relation}`} · {source.alive ? `${source.age} 岁` : '已故'}
                </div>
              </div>
            </aside>
          )}

          <div className="dossier-content-pane">
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {/* 基本信息：皇弟/太子/亲王更详细 */}
          <section className="bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] p-4 space-y-2 text-xs text-[var(--color-ink-soft)]">
            <h3 className="font-serif font-semibold text-sm text-[var(--color-ink)] border-b border-[rgba(31,28,24,0.1)] pb-2">玉牒小传</h3>
            {consort && (
              <>
                <div>位号：<strong className="text-[var(--color-ink)]">{consort.rank}</strong></div>
                <div>父族：<strong className="text-[var(--color-ink)]">{FACTION_META[consort.familyFaction].name}</strong></div>
                <div>诞育：<strong className="text-[var(--color-ink)]">{consort.births} 胎</strong></div>
                <div>恩眷：<strong className="text-[var(--color-ink)]">{(consort.favor ?? 0) >= 70 ? '优渥' : (consort.favor ?? 0) >= 40 ? '平平' : '疏淡'}</strong></div>
              </>
            )}
            {royal && (
              <>
                <div>身份：<strong className="text-[var(--color-ink)]">{royal.relation} · {royal.title}</strong></div>
                {detailed && <div>资质：<strong className="text-[var(--color-ink)]">{royal.talent >= 75 ? '聪慧拔群' : royal.talent >= 55 ? '中正守成' : '平庸'}</strong></div>}
                {detailed && royal.personality && <div>性情：<strong className="text-[var(--color-ink)]">{PERSONALITY_META[royal.personality]?.name ?? ''}</strong></div>}
                {royal.tutorFaction && <div>延师：<strong className="text-[var(--color-ink)]">{FACTION_META[royal.tutorFaction].name}名宿</strong></div>}
                {(() => {
                  const houseText = princelyHouseDisplay(state, royal);
                  return houseText ? <div>潜邸：<strong className="text-[var(--color-ink)]">{houseText}</strong></div> : null;
                })()}
                {royal.commandsGuards && <div>职掌：<strong className="text-[var(--color-ink)]">典皇城禁军</strong></div>}
                {royal.marriedFaction && <div>赐婚：<strong className="text-[var(--color-ink)]">{FACTION_META[royal.marriedFaction].name}</strong></div>}
                {royal.marriedFrontier && <div>联姻：<strong className="text-[var(--color-ink)]">已与边藩联姻</strong></div>}
                {royal.isExternal ? (
                  <>
                    <div>母（先帝皇妹、已故公主）：<strong className="text-[var(--color-ink)]">{royal.parentName ?? '某公主'}</strong></div>
                    <div>父（驸马、已故）：<strong className="text-[var(--color-ink)]">{royal.spouseName ?? '某'}</strong></div>
                  </>
                ) : (
                  <>
                    {royal.motherId && <div>生母：<strong className="text-[var(--color-ink)]"><PersonNameLink state={state} preferredId={royal.motherId} kind="personage" inspectors={inspectors}>{state.consorts?.find((c) => c.id === royal.motherId)?.name ?? '生母'}</PersonNameLink></strong></div>}
                    {(royal.spouseId || royal.spouseName) && <div>配偶：<strong className="text-[var(--color-ink)]"><PersonNameLink state={state} name={royal.spouseName} preferredId={royal.spouseId} kind="auto" inspectors={inspectors}>{royal.spouseName ?? '配偶'}</PersonNameLink></strong></div>}
                  </>
                )}
                {detailed && <div>子嗣：<strong className="text-[var(--color-ink)]">{royal.childrenCount} 人</strong></div>}
                {!royal.alive && <div>薨逝：<strong className="text-[var(--color-ink)]">{royal.deathCause ?? '病逝'}</strong></div>}
              </>
            )}
          </section>

          {/* 事件时间线 */}
          <section className="space-y-3">
            <h3 className="font-serif font-semibold text-sm text-[var(--color-ink)] border-b border-[rgba(31,28,24,0.1)] pb-2">
              生平纪事（{archive.length}）
            </h3>
            {archive.length === 0 && (
              <div className="text-xs text-[var(--color-ink-muted)] italic">尚无纪事。</div>
            )}
            {archive.map((e, i) => (
              <div key={i} className="border-l-2 border-[var(--color-cinnabar)]/40 pl-3.5 py-0.5">
                <div className="flex items-baseline gap-2">
                  <span className="text-[11px] font-mono tabular-nums text-[var(--color-ink-muted)]">
                    第{e.season}季 · {e.seasonName}
                  </span>
                  <span className={`text-xs font-semibold ${KIND_STYLE[e.kind]}`}>〔{e.kind}〕</span>
                </div>
                <div className="text-xs text-[var(--color-ink)] leading-relaxed font-serif mt-0.5">{e.text}</div>
              </div>
            ))}
            </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
