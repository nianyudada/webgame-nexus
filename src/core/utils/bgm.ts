// 古风多场景背景音乐（BGM）双通道淡入淡出与无缝循环播放引擎
// 独立于拟声音效（sound.ts），偏好存 localStorage，不入 GameState、不消费 RNG。

export type BgmSceneId = 'title' | 'court' | 'war' | 'debate' | 'inner';

export interface BgmTrackMeta {
  id: BgmSceneId;
  label: string;
  sceneHint: string;
  src: string;
  /** 同曲循环截点（秒）：提前绕过曲末淡出与底噪尾音 */
  loopEndSec: number;
  /** 同曲无缝循环叠化时长（秒） */
  loopCrossfadeSec: number;
  /** 单曲主观响度微调系数，保证各场景切换时听感平衡 */
  gainTrim: number;
}

const BGM_ENABLED_KEY = 'yuheng_bgm_enabled_v1';
const BGM_VOLUME_KEY = 'yuheng_bgm_volume_v1';
const DEFAULT_BGM_VOLUME = 0.4;
const SCENE_CROSSFADE_MS = 1400;
const RESUME_FADE_MS = 600;
const TICK_INTERVAL_MS = 50;

const BASE_URL = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
const assetUrl = (filename: string) => `${BASE_URL}assets/aistudio/${filename}`;

export const BGM_TRACKS: Record<BgmSceneId, BgmTrackMeta> = {
  title: {
    id: 'title',
    label: '朱门启幕',
    sceneHint: '标题页 · 登基启幕 · 终局本纪',
    src: assetUrl('beneath_the_vermilion_gate_5a8d8957.mp3'),
    loopEndSec: 88.5,
    loopCrossfadeSec: 3.0,
    gainTrim: 0.96,
  },
  court: {
    id: 'court',
    label: '宫城日常',
    sceneHint: '日常理政 · 批折司务 · 宫城诸殿',
    src: assetUrl('ink_on_silk_6f9fb484.mp3'),
    loopEndSec: 159.5,
    loopCrossfadeSec: 3.5,
    gainTrim: 1.0,
  },
  war: {
    id: 'war',
    label: '战守边防',
    sceneHint: '枢密院 · 战守舆图 · 作战议事',
    src: assetUrl('maps_drawn_in_blood_9b9a4e98.mp3'),
    loopEndSec: 62.0,
    loopCrossfadeSec: 2.5,
    gainTrim: 0.92,
  },
  debate: {
    id: 'debate',
    label: '朝堂廷议',
    sceneHint: '常朝廷议 · 诏开廷议 · 大朝会 · 会审',
    src: assetUrl('stones_on_the_board_99fca818.mp3'),
    loopEndSec: 59.0,
    loopCrossfadeSec: 2.5,
    gainTrim: 0.96,
  },
  inner: {
    id: 'inner',
    label: '内廷雅韵',
    sceneHint: '清宁殿 · 宗正寺 · 崇元庙',
    src: assetUrl('ink_on_silk__1__4d5e1f7f.mp3'),
    loopEndSec: 59.5,
    loopCrossfadeSec: 2.8,
    gainTrim: 1.0,
  },
};

export const BGM_TRACK_ORDER: BgmSceneId[] = ['title', 'court', 'war', 'debate', 'inner'];

type DeckRole = 'idle' | 'active' | 'fadingOut';

interface BgmDeck {
  audio: HTMLAudioElement;
  scene: BgmSceneId | null;
  role: DeckRole;
  gain: number;
  fadeFrom: number;
  fadeTo: number;
  fadeStartMs: number;
  fadeDurationMs: number;
  loopTriggered: boolean;
}

export interface BgmSnapshot {
  enabled: boolean;
  volume: number;
  scene: BgmSceneId;
  previewScene: BgmSceneId | null;
  effectiveScene: BgmSceneId;
}

type BgmListener = (snapshot: BgmSnapshot) => void;

let bgmEnabled = readStoredEnabled();
let bgmVolume = readStoredVolume();
let sceneTarget: BgmSceneId = 'title';
let previewTarget: BgmSceneId | null = null;
let decks: [BgmDeck, BgmDeck] | null = null;
let tickTimer: number | null = null;
let pendingAutoplayUnlock = false;
let unlockListenersAttached = false;
let visibilityListenerAttached = false;
let pausedByVisibility = false;
const listeners = new Set<BgmListener>();

function readStoredEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(BGM_ENABLED_KEY);
    if (raw === null) return true;
    return raw !== '0';
  } catch {
    return true;
  }
}

function readStoredVolume(): number {
  if (typeof window === 'undefined') return DEFAULT_BGM_VOLUME;
  try {
    const raw = window.localStorage.getItem(BGM_VOLUME_KEY);
    if (!raw) return DEFAULT_BGM_VOLUME;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return DEFAULT_BGM_VOLUME;
    return Math.max(0.05, Math.min(1, parsed));
  } catch {
    return DEFAULT_BGM_VOLUME;
  }
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function smoothstepCosine(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 0.5 - 0.5 * Math.cos(Math.PI * c);
}

function effectiveScene(): BgmSceneId {
  return previewTarget ?? sceneTarget;
}

function emitChange(): void {
  const snap = getBgmSnapshot();
  listeners.forEach((fn) => {
    try {
      fn(snap);
    } catch {
      /* ignore subscriber errors */
    }
  });
}

function applyDeckVolume(deck: BgmDeck): void {
  const trim = deck.scene ? BGM_TRACKS[deck.scene].gainTrim : 1;
  const vol = !pausedByVisibility ? deck.gain * bgmVolume * trim : 0;
  deck.audio.volume = Math.max(0, Math.min(1, Number.isFinite(vol) ? vol : 0));
}

function resetDeck(deck: BgmDeck): void {
  try {
    deck.audio.pause();
  } catch {
    /* ignore */
  }
  deck.role = 'idle';
  deck.gain = 0;
  deck.fadeFrom = 0;
  deck.fadeTo = 0;
  deck.fadeDurationMs = 0;
  deck.loopTriggered = false;
  deck.audio.volume = 0;
}

function createDeck(): BgmDeck {
  const audio = new Audio();
  audio.preload = 'auto';
  audio.loop = false;
  audio.volume = 0;
  const deck: BgmDeck = {
    audio,
    scene: null,
    role: 'idle',
    gain: 0,
    fadeFrom: 0,
    fadeTo: 0,
    fadeStartMs: 0,
    fadeDurationMs: 0,
    loopTriggered: false,
  };
  // 兜底：若后台节流导致未提前触发叠化而自然播毕，立刻续播保持循环不断
  audio.addEventListener('ended', () => {
    if (deck.role === 'active' && bgmEnabled && !pausedByVisibility && deck.scene) {
      deck.loopTriggered = false;
      deck.audio.currentTime = 0;
      startAudioPlay(deck);
    }
  });
  return deck;
}

function ensureDecks(): [BgmDeck, BgmDeck] | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!decks) {
    decks = [createDeck(), createDeck()];
  }
  ensureVisibilityListener();
  return decks;
}

function ensureTickRunning(): void {
  if (typeof window === 'undefined' || tickTimer !== null) return;
  tickTimer = window.setInterval(tickDecks, TICK_INTERVAL_MS);
}

function stopTickIfIdle(): void {
  if (tickTimer === null) return;
  if (!decks || (!bgmEnabled && decks.every((d) => d.role === 'idle')) || pausedByVisibility) {
    window.clearInterval(tickTimer);
    tickTimer = null;
  }
}

function attachUnlockListeners(): void {
  if (typeof window === 'undefined' || unlockListenersAttached) return;
  unlockListenersAttached = true;
  const unlock = () => {
    detachUnlockListeners();
    pendingAutoplayUnlock = false;
    if (!bgmEnabled || pausedByVisibility) return;
    syncPlayback(SCENE_CROSSFADE_MS);
  };
  window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
  window.addEventListener('keydown', unlock, { capture: true, passive: true });
  (window as unknown as { __yuhengBgmUnlock?: () => void }).__yuhengBgmUnlock = unlock;
}

function detachUnlockListeners(): void {
  if (typeof window === 'undefined' || !unlockListenersAttached) return;
  unlockListenersAttached = false;
  const w = window as unknown as { __yuhengBgmUnlock?: () => void };
  if (w.__yuhengBgmUnlock) {
    window.removeEventListener('pointerdown', w.__yuhengBgmUnlock, { capture: true });
    window.removeEventListener('keydown', w.__yuhengBgmUnlock, { capture: true });
    delete w.__yuhengBgmUnlock;
  }
}

function ensureVisibilityListener(): void {
  if (typeof document === 'undefined' || visibilityListenerAttached) return;
  visibilityListenerAttached = true;
  document.addEventListener('visibilitychange', () => {
    if (!decks) return;
    if (document.hidden) {
      pausedByVisibility = true;
      for (const d of decks) {
        if (d.role === 'fadingOut') {
          resetDeck(d);
        } else if (d.role === 'active') {
          try {
            d.audio.pause();
          } catch {
            /* ignore */
          }
        }
      }
      stopTickIfIdle();
    } else {
      pausedByVisibility = false;
      if (!bgmEnabled) return;
      const active = decks.find((d) => d.role === 'active');
      if (active && active.scene === effectiveScene()) {
        active.gain = 0;
        active.fadeFrom = 0;
        active.fadeTo = 1;
        active.fadeStartMs = nowMs();
        active.fadeDurationMs = RESUME_FADE_MS;
        applyDeckVolume(active);
        startAudioPlay(active);
        ensureTickRunning();
      } else {
        syncPlayback(RESUME_FADE_MS);
      }
    }
  });
}

function startAudioPlay(deck: BgmDeck): void {
  const playPromise = deck.audio.play();
  if (playPromise && typeof playPromise.catch === 'function') {
    playPromise.catch(() => {
      pendingAutoplayUnlock = true;
      attachUnlockListeners();
    });
  }
}

function startDeckFade(deck: BgmDeck, to: number, durationMs: number): void {
  deck.fadeFrom = deck.gain;
  deck.fadeTo = to;
  deck.fadeStartMs = nowMs();
  deck.fadeDurationMs = Math.max(0, durationMs);
  if (deck.fadeDurationMs === 0) {
    deck.gain = to;
    applyDeckVolume(deck);
  }
}

function loadTrackIntoDeck(deck: BgmDeck, scene: BgmSceneId): void {
  const meta = BGM_TRACKS[scene];
  if (deck.scene !== scene || !deck.audio.src) {
    deck.scene = scene;
    deck.audio.src = meta.src;
  }
  try {
    deck.audio.currentTime = 0;
  } catch {
    /* src 尚未加载元数据，默认即从 0 开始 */
  }
  deck.loopTriggered = false;
}

function crossfadeToScene(target: BgmSceneId, durationMs: number, forceRestart = false): void {
  const pair = ensureDecks();
  if (!pair) return;

  const active = pair.find((d) => d.role === 'active') ?? null;
  if (active && active.scene === target && !forceRestart) {
    // 已在播放同一乐章：若被浏览器拦截过则重拉一次播放，并确保淡入至满额
    if (active.audio.paused && !pausedByVisibility) {
      startAudioPlay(active);
    }
    if (active.fadeTo < 1 || active.gain < 1) {
      startDeckFade(active, 1, Math.min(durationMs, RESUME_FADE_MS));
    }
    ensureTickRunning();
    return;
  }

  // 选空闲或正在淡出的通道作为入场通道；当前活跃通道转为淡出
  const incoming = active ? (pair[0] === active ? pair[1] : pair[0]) : pair[0];
  resetDeck(incoming);

  if (active) {
    active.role = 'fadingOut';
    startDeckFade(active, 0, durationMs);
  }

  loadTrackIntoDeck(incoming, target);
  incoming.role = 'active';
  incoming.gain = 0;
  applyDeckVolume(incoming);
  startDeckFade(incoming, 1, durationMs);

  if (!pausedByVisibility) {
    startAudioPlay(incoming);
    ensureTickRunning();
  }
}

function syncPlayback(fadeMs = SCENE_CROSSFADE_MS): void {
  if (!bgmEnabled) {
    if (decks) {
      for (const d of decks) {
        if (d.role !== 'idle') {
          d.role = 'fadingOut';
          startDeckFade(d, 0, 260);
        }
      }
      ensureTickRunning();
    }
    return;
  }
  crossfadeToScene(effectiveScene(), fadeMs, false);
}

function tickDecks(): void {
  if (!decks || pausedByVisibility) {
    stopTickIfIdle();
    return;
  }

  const tNow = nowMs();
  let anyActiveOrFading = false;

  for (const d of decks) {
    if (d.role === 'idle') continue;
    anyActiveOrFading = true;

    if (d.fadeDurationMs > 0) {
      const progress = (tNow - d.fadeStartMs) / d.fadeDurationMs;
      if (progress >= 1) {
        d.gain = d.fadeTo;
        d.fadeDurationMs = 0;
      } else {
        const eased = smoothstepCosine(progress);
        d.gain = d.fadeFrom + (d.fadeTo - d.fadeFrom) * eased;
      }
      applyDeckVolume(d);
    }

    if (d.role === 'fadingOut' && d.gain <= 0.002 && d.fadeDurationMs === 0) {
      resetDeck(d);
    }
  }

  // 检查当前主通道是否到达无缝循环叠化窗口
  if (bgmEnabled) {
    const active = decks.find((d) => d.role === 'active');
    if (active && active.scene && !active.loopTriggered && !active.audio.paused) {
      const meta = BGM_TRACKS[active.scene];
      const naturalDuration = Number.isFinite(active.audio.duration) && active.audio.duration > 4
        ? active.audio.duration
        : meta.loopEndSec + 1;
      const effectiveEnd = Math.min(meta.loopEndSec, Math.max(4, naturalDuration - 0.8));
      const triggerAt = Math.max(2, effectiveEnd - meta.loopCrossfadeSec);

      if (active.audio.currentTime >= triggerAt) {
        active.loopTriggered = true;
        crossfadeToScene(active.scene, Math.round(meta.loopCrossfadeSec * 1000), true);
      }
    }
  }

  if (!anyActiveOrFading) {
    stopTickIfIdle();
  }
}

/** 切换游戏场景对应的背景音乐（同场景重复调用无副作用） */
export function setBgmScene(scene: BgmSceneId): void {
  if (sceneTarget === scene) {
    // 若尚未解锁播放但刚初始化，确保监听就位
    if (bgmEnabled && !decks && typeof window !== 'undefined') {
      syncPlayback(SCENE_CROSSFADE_MS);
    }
    return;
  }
  sceneTarget = scene;
  if (bgmEnabled && !previewTarget) {
    syncPlayback(SCENE_CROSSFADE_MS);
  }
  emitChange();
}

/** 设置页临时试听某一乐章；传入 null 恢复当前游戏场景配乐 */
export function setBgmPreview(scene: BgmSceneId | null): void {
  if (previewTarget === scene) return;
  previewTarget = scene;
  if (bgmEnabled) {
    syncPlayback(900);
  }
  emitChange();
}

export function isBgmEnabled(): boolean {
  return bgmEnabled;
}

export function setBgmEnabled(enabled: boolean): void {
  const next = Boolean(enabled);
  if (bgmEnabled === next) {
    if (next && pendingAutoplayUnlock) {
      pendingAutoplayUnlock = false;
      detachUnlockListeners();
      syncPlayback(RESUME_FADE_MS);
    }
    return;
  }
  bgmEnabled = next;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(BGM_ENABLED_KEY, next ? '1' : '0');
    }
  } catch {
    /* 隐私模式忽略 */
  }
  if (!next) {
    previewTarget = null;
    pendingAutoplayUnlock = false;
    detachUnlockListeners();
  }
  syncPlayback(next ? RESUME_FADE_MS : 260);
  emitChange();
}

export function getBgmVolume(): number {
  return bgmVolume;
}

export function setBgmVolume(volume: number): void {
  const clamped = Math.max(0.05, Math.min(1, Number.isFinite(volume) ? volume : DEFAULT_BGM_VOLUME));
  bgmVolume = clamped;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(BGM_VOLUME_KEY, clamped.toFixed(2));
    }
  } catch {
    /* 隐私模式忽略 */
  }
  if (decks) {
    for (const d of decks) {
      if (d.role !== 'idle') {
        applyDeckVolume(d);
      }
    }
  }
  emitChange();
}

export function getBgmSnapshot(): BgmSnapshot {
  return {
    enabled: bgmEnabled,
    volume: bgmVolume,
    scene: sceneTarget,
    previewScene: previewTarget,
    effectiveScene: effectiveScene(),
  };
}

export function subscribeBgmState(listener: BgmListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
