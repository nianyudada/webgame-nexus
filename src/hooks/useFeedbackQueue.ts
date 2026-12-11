import { useCallback, useEffect, useRef, useState } from 'react';
import { ActionFeedback } from '../core/engine/feedbackDiff';

const MAX_TOASTS = 3;
const TOAST_TTL_MS = 6200;

/**
 * 统一管理悬浮朱批提示队列（ToastStack）与重大事件结算弹窗（EventOutcomeModal）。
 * 自动限制同屏条数并在卸载时清理全部定时器。
 */
export function useFeedbackQueue() {
  const [toasts, setToasts] = useState<ActionFeedback[]>([]);
  const [activeModal, setActiveModal] = useState<ActionFeedback | null>(null);
  const toastTimersRef = useRef<Record<string, number>>({});

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimersRef.current[id];
    if (timer !== undefined) {
      window.clearTimeout(timer);
      delete toastTimersRef.current[id];
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const clearAllFeedback = useCallback(() => {
    Object.values(toastTimersRef.current).forEach((t) => window.clearTimeout(t));
    toastTimersRef.current = {};
    setToasts([]);
    setActiveModal(null);
  }, []);

  const pushToast = useCallback(
    (item: ActionFeedback) => {
      setToasts((prev) => {
        const next = [...prev, item];
        if (next.length > MAX_TOASTS) {
          const evicted = next.shift();
          if (evicted && toastTimersRef.current[evicted.id] !== undefined) {
            window.clearTimeout(toastTimersRef.current[evicted.id]);
            delete toastTimersRef.current[evicted.id];
          }
        }
        return next;
      });
      toastTimersRef.current[item.id] = window.setTimeout(() => {
        dismissToast(item.id);
      }, TOAST_TTL_MS);
    },
    [dismissToast]
  );

  useEffect(() => {
    return () => {
      Object.values(toastTimersRef.current).forEach((t) => window.clearTimeout(t));
    };
  }, []);

  return {
    toasts,
    activeModal,
    setActiveModal,
    pushToast,
    dismissToast,
    clearAllFeedback,
  };
}
