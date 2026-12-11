import React from 'react';
import { Baby } from 'lucide-react';
import { GameState } from '../core/types/game';

interface NamingPopupProps {
  state: GameState;
  /** 当前待赐名的队列项（队首） */
  entry: NonNullable<GameState['pendingRoyalNaming']>[number];
  onChoose: (royalId: string, name: string) => void;
}

/** 太监报喜赐名弹窗：新生皇嗣诞生后弹出，拟三名由皇帝钦定其一。 */
export const NamingPopup: React.FC<NamingPopupProps> = ({ state, entry, onChoose }) => {
  const eunuch = state.tutorial?.eunuchName ?? '王谨';
  const isPrince = entry.relation === '皇子';
  const generationNote = isPrince
    ? `宗正寺依字辈「${state.generationName?.heirGenerationChar ?? '承'}」字拟名，皇子共用。`
    : '皇女不设字辈，然名亦须天子亲定。';
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-3 md:p-6 bg-[rgba(20,18,15,0.62)]">
      <div className="w-full max-w-md bg-[var(--color-paper-bright)] border-2 border-[var(--color-cinnabar)] shadow-2xl paper-texture">
        <div className="px-5 py-4 border-b-2 border-[var(--color-cinnabar)] flex items-center gap-2">
          <Baby className="w-5 h-5 text-[var(--color-cinnabar)]" />
          <span className="font-serif text-lg font-bold text-[var(--color-ink)]">天家添丁 · 钦定御名</span>
        </div>
        <div className="p-5 space-y-5">
          <div className="bg-[var(--color-paper)] border border-[var(--color-paper-deep)] p-4">
            <p className="text-sm text-[var(--color-ink)] leading-relaxed font-serif">
              「启陛下，{eunuch}叩贺——{entry.motherName ? `${entry.motherName}` : '后宫'}诞下{isPrince ? '皇子' : '皇女'}！宗正寺依祖制，拟定三个名称备选，请陛下钦定其一，录入玉牒，昭告崇元庙。」
            </p>
            <p className="text-[11px] text-[var(--color-ink-muted)] mt-2 leading-relaxed">{generationNote}</p>
          </div>
          <div>
            <div className="text-xs font-medium text-[var(--color-ink-muted)] mb-2">钦定御名</div>
            <div className="grid grid-cols-3 gap-2">
              {entry.candidates.map((name, i) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => onChoose(entry.id, name)}
                  className="py-4 border border-[rgba(31,28,24,0.28)] bg-[var(--color-paper)] hover:bg-[var(--color-paper-muted)] hover:border-[var(--color-cinnabar)] text-[var(--color-ink)] transition-colors"
                >
                  <div className="text-[11px] text-[var(--color-ink-muted)] mb-1">{['上', '中', '下'][i] ?? '次'}拟</div>
                  <div className="font-serif text-lg font-bold tracking-widest">{name}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
