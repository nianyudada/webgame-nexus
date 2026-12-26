import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Box,
  Coins,
  FolderDown,
  History,
  Layers,
  LogOut,
  Music,
  Save,
  Shield,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Wheat,
  Wrench,
  X,
} from 'lucide-react';
import {
  CURRENT_VERSION,
  VERSION_HISTORY,
} from '../core/data/versionHistory';
import { formatGrain, formatSilver } from '../core/engine/economyScale';
import { greatWallStatusLabel, isGreatWallFullyRestored } from '../core/engine/greatWallSystem';
import { GameState } from '../core/types/game';
import {
  BGM_TRACK_ORDER,
  BGM_TRACKS,
  BgmSnapshot,
  getBgmSnapshot,
  setBgmEnabled,
  setBgmPreview,
  setBgmVolume,
  subscribeBgmState,
} from '../core/utils/bgm';
import { getSoundVolume, playSound, setSoundVolume, SoundKind } from '../core/utils/sound';
import { SaveManagerPanel } from './SaveModal';
import { useEscapeClose } from '../hooks/useEscapeClose';

export type SettingsTab = 'general' | 'saves' | 'changelog' | 'debug';
export type UiVisualMode = '2d' | '3d';

const DEBUG_MODE_PREF_KEY = 'yuheng_debug_mode_v1';

interface SettingsModalProps {
  currentState: GameState | null;
  initialTab?: SettingsTab;
  muted: boolean;
  onToggleMute: () => void;
  uiMode: UiVisualMode;
  onChangeUiMode: (mode: UiVisualMode) => void;
  onToggleHideNoDoubt?: (value: boolean) => void;
  onToggleDetailAppraisalReview?: (value: boolean) => void;
  onSaveAutoNow?: () => void;
  onOpenAnnals?: () => void;
  onLoadState: (state: GameState) => void;
  onReturnToTitle?: () => void;
  onDebugCompleteGreatWall?: () => void;
  onDebugAddSilver?: () => void;
  onDebugAddGrain?: () => void;
  onClose: () => void;
}

const SOUND_PREVIEWS: Array<{ kind: SoundKind; label: string }> = [
  { kind: 'wood', label: '檀木轻叩' },
  { kind: 'page', label: '宣纸翻页' },
  { kind: 'brush', label: '朱笔落墨' },
  { kind: 'seal', label: '玉玺落印' },
  { kind: 'drum', label: '宫廷堂鼓' },
  { kind: 'chime', label: '玉磬和鸣' },
  { kind: 'alert', label: '惊堂警锣' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  currentState,
  initialTab = 'general',
  muted,
  onToggleMute,
  uiMode,
  onChangeUiMode,
  onToggleHideNoDoubt,
  onToggleDetailAppraisalReview,
  onSaveAutoNow,
  onOpenAnnals,
  onLoadState,
  onReturnToTitle,
  onDebugCompleteGreatWall,
  onDebugAddSilver,
  onDebugAddGrain,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [volumePct, setVolumePct] = useState<number>(() => Math.round(getSoundVolume() * 100));
  const [bgmSnap, setBgmSnap] = useState<BgmSnapshot>(() => getBgmSnapshot());
  const [savedNotice, setSavedNotice] = useState(false);
  const [debugEnabled, setDebugEnabled] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(DEBUG_MODE_PREF_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [debugNotice, setDebugNotice] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    const unsub = subscribeBgmState(setBgmSnap);
    return () => {
      unsub();
      setBgmPreview(null);
    };
  }, []);

  useEscapeClose(onClose);

  const bgmVolumePct = Math.round(bgmSnap.volume * 100);
  const currentBgmTrack = BGM_TRACKS[bgmSnap.effectiveScene];

  const hideNoDoubt = currentState?.settings.hideNoDoubtSummon ?? false;
  const detailAppraisalReview = currentState?.detailAppraisalReview === true;
  const wallFullyBuilt = currentState ? isGreatWallFullyRestored(currentState) : false;

  const handleToggleDebugMode = () => {
    playSound('wood');
    const next = !debugEnabled;
    setDebugEnabled(next);
    try {
      window.localStorage.setItem(DEBUG_MODE_PREF_KEY, next ? '1' : '0');
    } catch {
      /* 隐私模式忽略 */
    }
  };

  const triggerDebugNotice = (msg: string) => {
    setDebugNotice(msg);
    window.setTimeout(() => {
      setDebugNotice((prev) => (prev === msg ? null : prev));
    }, 2400);
  };

  const handleSaveNowClick = () => {
    if (!onSaveAutoNow) return;
    playSound('brush');
    onSaveAutoNow();
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2200);
  };

  return (
    <div
      className="modal-backdrop z-50"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        className="modal-shell max-w-3xl"
      >
        {/* Header */}
        <div className="modal-header shrink-0">
          <div>
            <h2
              id="settings-modal-title"
              className="font-serif text-xl font-bold text-[var(--color-ink)]"
            >
              系统设置
            </h2>
            <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
              音效与理政偏好 · 存档管理 · 版本历史（{CURRENT_VERSION}）
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-base btn-ghost p-2"
            aria-label="关闭设置"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Primary Tab Navigation */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-[rgba(31,28,24,0.1)] bg-[var(--color-paper)]/60 shrink-0">
          <div className="tab-bar w-fit max-w-full overflow-x-auto">
            {(
              [
                ['general', '常规与偏好', SlidersHorizontal],
                ['saves', '存档管理', FolderDown],
                ['changelog', '版本历史', History],
                ['debug', '调试模式', Wrench],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  if (activeTab !== id) playSound('wood');
                  setActiveTab(id);
                }}
                className={`tab-item ${activeTab === id ? 'tab-item-active' : ''}`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Tab Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1">
          {activeTab === 'general' && (
            <div className="space-y-6">
              {/* 2D / 3D Interface Display Mode */}
              <section className="pb-6 border-b border-[rgba(31,28,24,0.1)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-serif text-base font-semibold text-[var(--color-ink)]">
                    界面显示模式（2D / 3D）
                  </h3>
                  <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                    涵盖顶栏飞檐御匾、底栏导航案台与九州舆图，默认采用经典 2D 界面，切换即时生效。当前：
                    <span className="font-medium text-[var(--color-ink)] ml-1">
                      {uiMode === '3d' ? '3D 立体宫阙' : '2D 经典界面'}
                    </span>
                  </p>
                </div>
                <div
                  role="radiogroup"
                  aria-label="界面显示模式"
                  className="seg-control shrink-0"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={uiMode === '2d'}
                    onClick={() => {
                      if (uiMode !== '2d') onChangeUiMode('2d');
                    }}
                    className={`seg-option min-h-[34px] px-3.5 text-xs gap-1.5 font-serif ${
                      uiMode === '2d' ? 'seg-option-active' : ''
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5 shrink-0" />
                    <span>2D 经典</span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={uiMode === '3d'}
                    onClick={() => {
                      if (uiMode !== '3d') onChangeUiMode('3d');
                    }}
                    className={`seg-option min-h-[34px] px-3.5 text-xs gap-1.5 font-serif ${
                      uiMode === '3d' ? 'seg-option-active' : ''
                    }`}
                  >
                    <Box className="w-3.5 h-3.5 shrink-0" />
                    <span>3D 立体</span>
                  </button>
                </div>
              </section>

              {/* Background Music (BGM) Section */}
              <section className="pb-6 border-b border-[rgba(31,28,24,0.1)] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-serif text-base font-semibold text-[var(--color-ink)]">
                      古风背景音乐
                    </h3>
                    <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                      随场景自动淡入淡出无缝循环，与拟声音效独立调节；当前状态：
                      <span className="font-medium text-[var(--color-ink)] ml-1">
                        {bgmSnap.enabled ? '已开启' : '已关闭'}
                      </span>
                      {bgmSnap.enabled && (
                        <>
                          <span className="mx-1.5">·</span>
                          <span>
                            {bgmSnap.previewScene ? '正在试听：' : '当前乐章：'}
                            <span className="font-medium text-[var(--color-ink)]">
                              {currentBgmTrack.label}
                            </span>
                            （{currentBgmTrack.sceneHint}）
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      playSound('wood');
                      setBgmEnabled(!bgmSnap.enabled);
                    }}
                    className={`btn-base btn-md shrink-0 ${bgmSnap.enabled ? 'btn-primary' : 'btn-secondary'}`}
                  >
                    {bgmSnap.enabled ? <Music className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                    {bgmSnap.enabled ? '关闭音乐' : '开启音乐'}
                  </button>
                </div>

                {/* 背景音乐音量调节滑块 */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
                  <label htmlFor="yuheng-bgm-volume" className="text-xs text-[var(--color-ink-soft)] shrink-0">
                    音乐音量
                    <span className="font-mono tabular-nums font-medium text-[var(--color-ink)] ml-1.5">
                      {bgmSnap.enabled ? `${bgmVolumePct}%` : '已关闭'}
                    </span>
                  </label>
                  <input
                    id="yuheng-bgm-volume"
                    type="range"
                    min={5}
                    max={100}
                    step={5}
                    disabled={!bgmSnap.enabled}
                    value={bgmVolumePct}
                    onChange={(e) => {
                      const nextPct = Number(e.target.value);
                      setBgmVolume(nextPct / 100);
                    }}
                    className="w-full sm:w-56 accent-[var(--color-cinnabar)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  />
                </div>

                {/* 五大场景乐章试听（关闭设置后自动切回当前场景配乐） */}
                <div>
                  <div className="text-xs text-[var(--color-ink-soft)] mb-2">
                    乐章试听
                    {!bgmSnap.enabled
                      ? '（请先开启背景音乐后试听）'
                      : bgmSnap.previewScene
                      ? '（再次点击或关闭设置即恢复当前场景配乐）'
                      : '（点击可试听各场景乐章，关闭设置自动恢复）'}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {BGM_TRACK_ORDER.map((id) => {
                      const track = BGM_TRACKS[id];
                      const isPreviewing = bgmSnap.previewScene === id;
                      const isLiveActive = !bgmSnap.previewScene && bgmSnap.scene === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          disabled={!bgmSnap.enabled}
                          title={track.sceneHint}
                          onClick={() => {
                            playSound('wood');
                            setBgmPreview(isPreviewing ? null : id);
                          }}
                          className={`btn-base btn-sm ${
                            isPreviewing || isLiveActive ? 'btn-accent' : 'btn-secondary'
                          }`}
                        >
                          {track.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              {/* Audio Section */}
              <section className="pb-6 border-b border-[rgba(31,28,24,0.1)] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-serif text-base font-semibold text-[var(--color-ink)]">
                      宫廷拟声音效
                    </h3>
                    <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                      轻叩、翻折、落墨、落印、堂鼓、玉磬与惊堂警锣均由内置声场合成，当前状态：
                      <span className="font-medium text-[var(--color-ink)] ml-1">
                        {muted ? '已静音' : '已开启'}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onToggleMute}
                    className={`btn-base btn-md ${muted ? 'btn-secondary' : 'btn-primary'}`}
                  >
                    {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    {muted ? '开启音效' : '切换静音'}
                  </button>
                </div>

                {/* 音量调节滑块 */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
                  <label htmlFor="yuheng-sound-volume" className="text-xs text-[var(--color-ink-soft)] shrink-0">
                    音效音量
                    <span className="font-mono tabular-nums font-medium text-[var(--color-ink)] ml-1.5">
                      {muted ? '静音' : `${volumePct}%`}
                    </span>
                  </label>
                  <input
                    id="yuheng-sound-volume"
                    type="range"
                    min={10}
                    max={100}
                    step={5}
                    disabled={muted}
                    value={volumePct}
                    onChange={(e) => {
                      const nextPct = Number(e.target.value);
                      setVolumePct(nextPct);
                      setSoundVolume(nextPct / 100);
                    }}
                    onPointerUp={() => {
                      if (!muted) playSound('wood', false);
                    }}
                    onKeyUp={() => {
                      if (!muted) playSound('wood', false);
                    }}
                    className="w-full sm:w-56 accent-[var(--color-cinnabar)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  />
                </div>

                <div>
                  <div className="text-xs text-[var(--color-ink-soft)] mb-2">
                    音效试听{muted ? '（请先开启音效后试听）' : ''}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {SOUND_PREVIEWS.map((item) => (
                      <button
                        key={item.kind}
                        type="button"
                        disabled={muted}
                        onClick={() => playSound(item.kind, false)}
                        className="btn-base btn-secondary btn-sm"
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* In-Game Preferences */}
              <section className="pb-6 border-b border-[rgba(31,28,24,0.1)] space-y-4">
                <div>
                  <h3 className="font-serif text-base font-semibold text-[var(--color-ink)]">
                    理政显示偏好
                  </h3>
                  <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                    偏好随当前朝局存档记录，随时可在对应殿阁或此处调整。
                  </p>
                </div>

                {currentState && onToggleHideNoDoubt ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2">
                    <div>
                      <div className="text-sm font-medium text-[var(--color-ink)]">
                        紫宸殿召见隐去无疑点官员
                      </div>
                      <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                        开启后，召见名单默认只列出有疑点或待勘核的臣僚，减少翻找；当前：
                        <span className="font-medium text-[var(--color-ink)] ml-1">
                          {hideNoDoubt ? '已开启' : '已关闭'}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        playSound('wood');
                        onToggleHideNoDoubt(!hideNoDoubt);
                      }}
                      className={`btn-base btn-md ${hideNoDoubt ? 'btn-accent' : 'btn-secondary'}`}
                    >
                      {hideNoDoubt ? '显示全部官员' : '隐去无疑点官员'}
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-[var(--color-ink-muted)]">
                    进入朝局后可在此调整紫宸殿召见筛选等局内偏好。
                  </p>
                )}

                {currentState && onToggleDetailAppraisalReview ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2 border-t border-[rgba(31,28,24,0.1)]">
                    <div>
                      <div className="text-sm font-medium text-[var(--color-ink)]">
                        优叙详审（考课高分无阙亦呈折）
                      </div>
                      <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                        默认关闭：上上/上中若无实阙可迁，吏部后台记名加俸留任，不占奏折名额；
                        开启后此类官员也进入优叙折，由你亲手敲定。当前：
                        <span className="font-medium text-[var(--color-ink)] ml-1">
                          {detailAppraisalReview ? '已开启' : '已关闭'}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        playSound('wood');
                        onToggleDetailAppraisalReview(!detailAppraisalReview);
                      }}
                      className={`btn-base btn-md ${detailAppraisalReview ? 'btn-accent' : 'btn-secondary'}`}
                    >
                      {detailAppraisalReview ? '关闭详审' : '开启详审'}
                    </button>
                  </div>
                ) : null}
              </section>

              {/* Quick Actions */}
              <section className="space-y-3">
                <h3 className="font-serif text-base font-semibold text-[var(--color-ink)]">
                  快捷入口
                </h3>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      playSound('wood');
                      setActiveTab('saves');
                    }}
                    className="btn-base btn-secondary btn-md"
                  >
                    <FolderDown className="w-3.5 h-3.5" />
                    管理本地与导出存档
                  </button>

                  {currentState && onSaveAutoNow && (
                    <button
                      type="button"
                      onClick={handleSaveNowClick}
                      className="btn-base btn-secondary btn-md"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {savedNotice ? '已立即写入自动档' : '立即写入自动存档'}
                    </button>
                  )}

                  {currentState && onOpenAnnals && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAnnals();
                      }}
                      className="btn-base btn-secondary btn-md"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      查阅历代帝王本纪
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      playSound('wood');
                      setActiveTab('changelog');
                    }}
                    className="btn-base btn-secondary btn-md"
                  >
                    <History className="w-3.5 h-3.5" />
                    查看版本历史（{CURRENT_VERSION}）
                  </button>

                  {currentState && onReturnToTitle && (
                    <button
                      type="button"
                      onClick={() => {
                        onReturnToTitle();
                        onClose();
                      }}
                      className="btn-base btn-danger btn-md"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      返回标题页
                    </button>
                  )}
                </div>
              </section>
            </div>
          )}

          {activeTab === 'saves' && (
            <SaveManagerPanel
              currentState={currentState}
              onClose={onClose}
              onLoadState={onLoadState}
              onReturnToTitle={onReturnToTitle}
            />
          )}

          {activeTab === 'changelog' && (
            <div className="space-y-5">
              {/* Clean chronological summary line */}
              <div className="pb-3 border-b border-[rgba(31,28,24,0.1)] text-xs text-[var(--color-ink-muted)] font-mono tabular-nums flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>当前版本 <strong className="text-[var(--color-cinnabar)]">{CURRENT_VERSION}</strong></span>
                <span aria-hidden="true">·</span>
                <span>共记录 {VERSION_HISTORY.length} 次迭代</span>
                <span aria-hidden="true">·</span>
                <span>最近更新 {VERSION_HISTORY[0]?.date}</span>
              </div>

              {/* Reverse-chronological editorial version timeline */}
              <div className="divide-y divide-[rgba(31,28,24,0.1)]">
                {VERSION_HISTORY.map((entry, idx) => (
                  <article
                    key={entry.version}
                    className={idx === 0 ? 'pb-5' : 'py-5'}
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-mono tabular-nums text-xs font-bold text-[var(--color-cinnabar)]">
                          {entry.version}
                        </span>
                        <h3 className="font-serif text-base font-bold text-[var(--color-ink)]">
                          {entry.title}
                        </h3>
                      </div>
                      <span className="text-xs text-[var(--color-ink-muted)] font-mono tabular-nums whitespace-nowrap">
                        {entry.date}
                      </span>
                    </div>

                    <p className="text-xs text-[var(--color-ink-soft)] mt-1.5 leading-relaxed">
                      {entry.summary}
                    </p>

                    <ul className="mt-3 space-y-1.5 text-sm text-[var(--color-ink)] leading-relaxed list-disc pl-5 marker:text-[var(--color-ink-muted)]">
                      {entry.changes.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>
                  </article>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'debug' && (
            <div className="space-y-5">
              {/* Debug Mode Master Switch */}
              <section className="pb-5 border-b border-[rgba(31,28,24,0.1)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-serif text-base font-semibold text-[var(--color-ink)]">
                    调试模式
                  </h3>
                  <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                    用于快速测试城防工程、军务与财政系统，开启后即可执行下方局内调试项；当前：
                    <span className="font-medium text-[var(--color-ink)] ml-1">
                      {debugEnabled ? '已开启' : '已关闭'}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleToggleDebugMode}
                  className={`btn-base btn-md shrink-0 ${debugEnabled ? 'btn-accent' : 'btn-secondary'}`}
                >
                  <Wrench className="w-4 h-4" />
                  {debugEnabled ? '关闭调试模式' : '开启调试模式'}
                </button>
              </section>

              {!debugEnabled ? (
                <p className="text-xs text-[var(--color-ink-muted)]">
                  请先点击上方「开启调试模式」，以解锁城墙竣工与银粮增补调试项。
                </p>
              ) : !currentState ? (
                <p className="text-xs text-[var(--color-ink-muted)]">
                  当前尚未进入朝局，进入游戏后可在此使用全部调试功能。
                </p>
              ) : (
                <section className="space-y-3">
                  {debugNotice && (
                    <div className="px-3 py-2 text-xs font-medium text-[var(--color-jade)] bg-[rgba(43,91,78,0.08)] border border-[rgba(43,91,78,0.28)]">
                      {debugNotice}
                    </div>
                  )}

                  {/* 1. 一键完成城墙和玄朔关 */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper)]/65">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-sm font-serif font-semibold text-[var(--color-ink)]">
                        <Shield className="w-4 h-4 text-[var(--color-jade)] shrink-0" />
                        <span>一键完成城墙和玄朔关</span>
                      </div>
                      <p className="text-xs text-[var(--color-ink-muted)] mt-1">
                        立即竣工东、中、西三段北境长城与玄朔关城，并恢复全线完固状态；当前状态：
                        <span className="font-medium text-[var(--color-ink)] ml-1">
                          {greatWallStatusLabel(currentState)}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!onDebugCompleteGreatWall || wallFullyBuilt}
                      onClick={() => {
                        onDebugCompleteGreatWall?.();
                        triggerDebugNotice('北境三段长城与玄朔关已全部竣工完固。');
                      }}
                      className="btn-base btn-accent btn-md shrink-0"
                    >
                      {wallFullyBuilt ? '已全线完固' : '立即竣工'}
                    </button>
                  </div>

                  {/* 2. 增加 100 万两现银 */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper)]/65">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-sm font-serif font-semibold text-[var(--color-ink)]">
                        <Coins className="w-4 h-4 text-[var(--color-ochre)] shrink-0" />
                        <span>增加 100 万两现银</span>
                      </div>
                      <p className="text-xs text-[var(--color-ink-muted)] mt-1">
                        向国库直接拨入现银 100 万两；当前国库现银：
                        <span className="font-mono tabular-nums font-medium text-[var(--color-ink)] ml-1">
                          {formatSilver(currentState.treasury)}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!onDebugAddSilver}
                      onClick={() => {
                        onDebugAddSilver?.();
                        triggerDebugNotice('国库现银已增加 100.0 万两。');
                      }}
                      className="btn-base btn-primary btn-md shrink-0"
                    >
                      +100 万两
                    </button>
                  </div>

                  {/* 3. 增加 100 万石粮食 */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper)]/65">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-sm font-serif font-semibold text-[var(--color-ink)]">
                        <Wheat className="w-4 h-4 text-[var(--color-jade)] shrink-0" />
                        <span>增加 100 万石粮食</span>
                      </div>
                      <p className="text-xs text-[var(--color-ink-muted)] mt-1">
                        向国家仓廪直接拨入粮食 100 万石；当前国家仓廪：
                        <span className="font-mono tabular-nums font-medium text-[var(--color-ink)] ml-1">
                          {formatGrain(currentState.grain)}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!onDebugAddGrain}
                      onClick={() => {
                        onDebugAddGrain?.();
                        triggerDebugNotice('国家仓廪已增加 100.0 万石粮食。');
                      }}
                      className="btn-base btn-primary btn-md shrink-0"
                    >
                      +100 万石
                    </button>
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
