import React from 'react';
import { ScrollText } from 'lucide-react';
import { GameState } from '../core/types/game';
import {
  ArchiveInspectors,
  PersonNameKind,
  canOpenPersonArchive,
  openPersonArchive,
  resolvePersonRef,
} from '../core/engine/personArchiveRef';

interface PersonNameLinkProps {
  state: GameState;
  name?: string;
  preferredId?: string;
  kind?: PersonNameKind;
  inspectors: ArchiveInspectors;
  className?: string;
  children?: React.ReactNode;
  title?: string;
  /** 姓名后附一枚小卷宗图标，作为"可点看卷宗"的可视提示（替代冗余的「查看卷宗」按钮）。默认关闭。 */
  showArchiveIcon?: boolean;
}

/**
 * 2026-12-04：可点击人员姓名。
 * 用 span 而非 button，避免在奏章列表 / 官职卡片等已有 button 内造成嵌套交互元素。
 */
export const PersonNameLink: React.FC<PersonNameLinkProps> = ({
  state,
  name,
  preferredId,
  kind = 'auto',
  inspectors,
  className,
  children,
  title,
  showArchiveIcon = false,
}) => {
  const content = children ?? name ?? '';
  const ref = resolvePersonRef(state, name, preferredId, kind);
  const icon = showArchiveIcon
    ? <ScrollText className="inline-block w-3 h-3 ml-0.5 align-[-1px] opacity-55" aria-hidden="true" />
    : null;
  if (!ref || !canOpenPersonArchive(ref, inspectors)) {
    return <span className={className}>{content}</span>;
  }
  return (
    <span
      className={`${className ?? ''} cursor-pointer hover:text-[var(--color-cinnabar)] hover:underline underline-offset-2`.trim()}
      title={title ?? '点击查看卷宗'}
      onClick={(e) => {
        e.stopPropagation();
        openPersonArchive(ref, inspectors);
      }}
    >
      {content}{icon}
    </span>
  );
};
