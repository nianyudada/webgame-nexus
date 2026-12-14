import React from 'react';
import { ChevronLeft } from 'lucide-react';
import { useEscapeClose } from '../hooks/useEscapeClose';

export interface DossierEntry {
  /** 卷宗类型，决定渲染哪一个抽屉 */
  kind: 'office' | 'official' | 'county' | 'personage' | 'emperor';
  /** 实体 id（皇帝卷宗固定为 emperor） */
  id: string;
  /** 面包屑/display 标签 */
  label: string;
}

interface DossierBreadcrumbProps {
  trail: DossierEntry[];
  onBack: () => void;
  onJump: (index: number) => void;
}

/**
 * 卷宗下钻面包屑（页面层浮层）：一条横条显示「人物 › 官员 › 官职」路径，
 * 点任一层回到该层，点返回或按 Esc 退回上一层。
 *
 * 它复用 useEscapeClose LIFO 栈；与栈顶抽屉同挂同卸，Esc 只退一层，
 * 避免抽屉各自关闭时把整条链一起清空。
 */
export const DossierBreadcrumb: React.FC<DossierBreadcrumbProps> = ({ trail, onBack, onJump }) => {
  useEscapeClose(onBack);

  return (
    <div
      className="fixed top-14 left-2 md:left-4 z-[80] max-w-[calc(100vw-1rem)] md:max-w-[min(30rem,calc(100vw-38rem))] flex items-center gap-2 px-3 py-1.5 text-[11px] bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.16)] rounded shadow-md flex-wrap"
      role="navigation"
      aria-label="卷宗下钻路径"
    >
      <button
        type="button"
        onClick={onBack}
        className="btn-base btn-ghost px-1.5 py-1 shrink-0 inline-flex items-center gap-0.5"
        aria-label="返回上一层卷宗"
      >
        <ChevronLeft className="w-3.5 h-3.5" />
        返回
      </button>
      <span className="text-[var(--color-ink-muted)] shrink-0">卷宗</span>
      {trail.map((entry, i) => {
        const isLast = i === trail.length - 1;
        return (
          <React.Fragment key={`${entry.kind}:${entry.id}:${i}`}>
            <span className="text-[var(--color-ink-muted)]" aria-hidden="true">›</span>
            <button
              type="button"
              disabled={isLast}
              onClick={() => onJump(i)}
              className={`max-w-[16rem] truncate px-1 py-0.5 rounded transition-colors ${
                isLast
                  ? 'text-[var(--color-cinnabar)] font-medium cursor-default'
                  : 'text-[var(--color-ink-soft)] hover:text-[var(--color-ink)] hover:bg-[var(--color-paper-deep)]/50'
              }`}
              title={entry.label}
              aria-current={isLast ? 'page' : undefined}
            >
              {entry.label}
            </button>
          </React.Fragment>
        );
      })}
      <span className="ml-auto text-[var(--color-ink-muted)] shrink-0">Esc 逐层退回</span>
    </div>
  );
};

export default DossierBreadcrumb;
