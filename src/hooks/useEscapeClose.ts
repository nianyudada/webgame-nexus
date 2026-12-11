import { useEffect, useRef } from 'react';

type CloseHandler = () => void;

const escapeStack: CloseHandler[] = [];
let listenerAttached = false;

function handleGlobalKeyDown(e: KeyboardEvent) {
  if (e.key !== 'Escape') return;
  const top = escapeStack[escapeStack.length - 1];
  if (!top) return;
  e.preventDefault();
  top();
}

function attachIfNeeded() {
  if (listenerAttached || typeof window === 'undefined') return;
  window.addEventListener('keydown', handleGlobalKeyDown);
  listenerAttached = true;
}

function detachIfEmpty() {
  if (!listenerAttached || escapeStack.length > 0 || typeof window === 'undefined') return;
  window.removeEventListener('keydown', handleGlobalKeyDown);
  listenerAttached = false;
}

/**
 * 统一的弹窗/抽屉 ESC 关闭栈（LIFO）：
 * 多层浮层叠加时，按 Escape 只关闭最顶层的那一个，避免误关底层卷宗或弹窗。
 */
export function useEscapeClose(onClose: () => void, enabled = true) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!enabled) return;
    const handler: CloseHandler = () => onCloseRef.current();
    escapeStack.push(handler);
    attachIfNeeded();
    return () => {
      const idx = escapeStack.lastIndexOf(handler);
      if (idx !== -1) escapeStack.splice(idx, 1);
      detachIfEmpty();
    };
  }, [enabled]);
}
