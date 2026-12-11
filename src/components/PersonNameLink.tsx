import React from 'react';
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
}) => {
  const content = children ?? name ?? '';
  const ref = resolvePersonRef(state, name, preferredId, kind);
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
      {content}
    </span>
  );
};
