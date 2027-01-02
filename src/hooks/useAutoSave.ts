import { useCallback, useEffect, useRef } from 'react';
import { ActionFeedback } from '../core/engine/feedbackDiff';
import { AUTO_SLOT_ID, flushAutoSave, saveToLocalSlot, SaveResult } from '../core/engine/saveSystem';
import { GameState } from '../core/types/game';

const DEBOUNCE_MS = 300;
const ERROR_THROTTLE_MS = 60_000;

/**
 * 统一管理自动存档落盘：
 * - state 每次变更后经 300ms 防抖写入自动槽
 * - 页面切后台（visibilitychange）或离开（pagehide）时用同步镜像立即落盘
 * - 写入失败时每分钟最多弹出一条警告提示，避免连环刷屏。
 */
export function useAutoSave(
  state: GameState | null,
  onSaveError: (feedback: ActionFeedback) => void
) {
  const stateRef = useRef<GameState | null>(state);
  stateRef.current = state;

  const lastSaveErrorRef = useRef(0);

  const persistAuto = useCallback(
    (s: GameState | null, immediate = false): SaveResult => {
      if (!s) return { ok: true };
      const res = immediate ? flushAutoSave(s) : saveToLocalSlot(AUTO_SLOT_ID, s);
      if (res.ok) return res;
      const now = Date.now();
      // 后台防抖落盘受节流限制；主动退出/切后台的立即落盘必须让玩家看到失败提示
      if (!immediate && now - lastSaveErrorRef.current <= ERROR_THROTTLE_MS) return res;
      lastSaveErrorRef.current = now;
      onSaveError({
        id: `fb_savefail_${now}`,
        mode: 'toast',
        severity: 'warning',
        stamp: '档册未录',
        title: '自动存档失败',
        summary: res.error ?? '浏览器未能保存进度，建议导出 JSON 存档备份。',
        highlights: [],
        deltas: [],
      });
      return res;
    },
    [onSaveError]
  );

  // 任何 state 变化（奏批、任免、工程、廷议、切殿等）都自动落盘
  useEffect(() => {
    if (!state) return;
    const timer = window.setTimeout(() => persistAuto(state), DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [state, persistAuto]);

  // 切后台/离开页面立即同步落盘，防止页面被回收时丢掉防抖窗口内的操作
  useEffect(() => {
    const flush = () => persistAuto(stateRef.current, true);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flush);
    };
  }, [persistAuto]);

  return { stateRef, persistAuto };
}
