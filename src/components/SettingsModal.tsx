import React, { useEffect, useState } from 'react';
import {
  Box,
  Coins,
  FolderDown,
  History,
  Layers,
  LogOut,
  Shield,
  SlidersHorizontal,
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

const NAV_ITEMS: ReadonlyArray<{
  id: SettingsTab;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'general', label: '常规与偏好', Icon: SlidersHorizontal },
  { id: 'saves', label: '存档管理', Icon: FolderDown },
  { id: 'changelog', label: '版本历史', Icon: History },
  { id: 'debug', label: '调试模式', Icon: Wrench },
];

interface SettingSwitchProps {
  checked: boolean;
  label: string;
  onToggle: () => void;
}

const SettingSwitch: React.FC<SettingSwitchProps> = ({ checked, label, onToggle }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={onToggle}
    className="group inline-flex items-center gap-2.5 shrink-0 select-none"
  >
    <span
      aria-hidden="true"
      className={`text-xs font-medium w-9 text-right transition-colors ${
        checked ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink-muted)]'
      }`}
    >
      {checked ? '已开启' : '已关闭'}
    </span>
    <span
      aria-hidden="true"
      className={`relative inline-flex items-center w-10 h-5 border transition-colors ${
        checked
          ? 'bg-[var(--color-cinnabar)] border-[var(--color-cinnabar-dark)]'
          : 'bg-[#E6DFD2] border-[rgba(92,76,54,0.34)] group-hover:border-[rgba(138,108,62,0.58)]'
      }`}
    >
      <span
        className={`block w-3.5 h-3.5 bg-[#FFFDF9] border border-[rgba(31,28,24,0.16)] shadow-sm transition-transform duration-150 ${
          checked ? 'translate-x-[21px]' : 'translate-x-[2px]'
        }`}
      />
    </span>
  </button>
);

export const SettingsModal: React.FC<SettingsModalProps> = ({
  currentState,
  initialTab = 'general',
  muted,
  onToggleMute,
  uiMode,
  onChangeUiMode,
  onToggleHideNoDoubt,
  onToggleDetailAppraisalReview,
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

  const handleReturnClick = () => {
    if (!onReturnToTitle) return;
    onReturnToTitle();
    onClose();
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
        className="modal-shell max-w-4xl md:h-[min(650px,86vh)]"
      >
        {/* 顶栏 */}
        <div className="modal-header shrink-0">
          <div className="flex items-baseline gap-2.5">
            <h2
              id="settings-modal-title"
              className="font-serif text-xl font-bold text-[var(--color-ink)]"
            >
              系统设置
            </h2>
            <span className="font-mono tabular-nums text-[11px] text-[var(--color-ink-muted)]">
              {CURRENT_VERSION}
            </span>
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

        {/* 左菜单 + 右内容主体 */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          <aside className="shrink-0 md:w-[196px] bg-[#F4EDE0]/85 border-b md:border-b-0 md:border-r border-[rgba(154,122,68,0.24)] flex flex-col justify-between">
            <nav
              aria-label="设置分类"
              className="flex md:flex-col gap-1 p-2 md:p-3 overflow-x-auto md:overflow-x-visible"
            >
              {NAV_ITEMS.map(({ id, label, Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => {
                      if (!active) playSound('wood');
                      setActiveTab(id);
                    }}
                    className={`whitespace-nowrap shrink-0 md:w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 text-sm font-serif border transition-colors ${
                      active
                        ? 'bg-[var(--color-cinnabar)] border-[var(--color-cinnabar-dark)] text-[#FFF8EB] font-semibold shadow-[inset_0_1px_0_rgba(255,232,196,0.22)]'
                        : 'border-transparent text-[var(--color-ink-soft)] hover:bg-[#EAE0CE] hover:text-[var(--color-ink)]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#FCE6BE]' : 'text-[var(--color-ochre)]'}`} />
                      <span>{label}</span>
                    </span>
                    {id === 'changelog' && (
                      <span
                        className={`hidden md:inline font-mono tabular-nums text-[10px] ${
                          active ? 'text-[#FCE6BE]/85' : 'text-[var(--color-ink-muted)]'
                        }`}
                      >
                        {CURRENT_VERSION}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {currentState && onReturnToTitle && (
              <div className="hidden md:block p-3 border-t border-[rgba(154,122,68,0.2)]">
                <button
                  type="button"
                  onClick={handleReturnClick}
                  className="btn-base btn-danger btn-sm w-full"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  返回标题页
                </button>
                <p className="mt-1.5 text-[11px] leading-snug text-[var(--color-ink-muted)] text-center">
                  当前进度已自动保存
                </p>
              </div>
            )}
          </aside>

          <main className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-7 bg-[#FFFDF9]">
            {activeTab === 'general' && (
              <div className="space-y-6">
                <header className="pb-3.5 border-b border-[rgba(31,28,24,0.1)]">
                  <h3 className="font-serif text-lg font-bold text-[var(--color-ink)]">常规与偏好</h3>
                  <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                    调整界面模式、背景音乐、拟声音效与局内显示偏好。
                  </p>
                </header>

                {/* 界面显示 */}
                <section className="space-y-3">
                  <h4 className="font-serif text-xs font-semibold tracking-[0.14em] text-[var(--color-ochre)]">
                    界面显示
                  </h4>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 border border-[rgba(138,108,62,0.18)] bg-[var(--color-paper)]/45">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--color-ink)]">显示模式</div>
                      <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                        涵盖顶栏御匾、底栏案台与九州舆图，切换即时生效。
                      </p>
                    </div>
                    <div
                      role="radiogroup"
                      aria-label="界面显示模式"
                      className="seg-control shrink-0 self-start sm:self-auto"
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
                  </div>
                </section>

                {/* 声音与配乐 */}
                <section className="space-y-3">
                  <h4 className="font-serif text-xs font-semibold tracking-[0.14em] text-[var(--color-ochre)]">
                    声音与配乐
                  </h4>

                  {/* 背景音乐 */}
                  <div className="border border-[rgba(138,108,62,0.18)] bg-[var(--color-paper)]/45 p-4 space-y-3.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[var(--color-ink)]">古风背景音乐</div>
                        <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                          随场景自动淡入淡出无缝循环
                          {bgmSnap.enabled && (
                            <>
                              <span className="mx-1.5">·</span>
                              <span>
                                {bgmSnap.previewScene ? '正在试听：' : '当前乐章：'}
                                <span className="text-[var(--color-ink)] font-medium">
                                  {currentBgmTrack.label}
                                </span>
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                      <SettingSwitch
                        checked={bgmSnap.enabled}
                        label="古风背景音乐"
                        onToggle={() => {
                          playSound('wood');
                          setBgmEnabled(!bgmSnap.enabled);
                        }}
                      />
                    </div>

                    <div className="pt-3 border-t border-[rgba(31,28,24,0.08)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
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
                        onChange={(e) => setBgmVolume(Number(e.target.value) / 100)}
                        className="w-full sm:w-52 accent-[var(--color-cinnabar)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      />
                    </div>

                    <div className="pt-3 border-t border-[rgba(31,28,24,0.08)] space-y-2">
                      <div className="text-xs text-[var(--color-ink-muted)]">
                        乐章试听{bgmSnap.previewScene ? '（再次点击或关闭设置恢复当前场景配乐）' : ''}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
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
                  </div>

                  {/* 拟声音效 */}
                  <div className="border border-[rgba(138,108,62,0.18)] bg-[var(--color-paper)]/45 p-4 space-y-3.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[var(--color-ink)]">宫廷拟声音效</div>
                        <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                          轻叩、翻折、落墨、落印、堂鼓、玉磬与惊堂警锣。
                        </p>
                      </div>
                      <SettingSwitch
                        checked={!muted}
                        label="宫廷拟声音效"
                        onToggle={onToggleMute}
                      />
                    </div>

                    <div className="pt-3 border-t border-[rgba(31,28,24,0.08)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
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
                        className="w-full sm:w-52 accent-[var(--color-cinnabar)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      />
                    </div>

                    <div className="pt-3 border-t border-[rgba(31,28,24,0.08)] space-y-2">
                      <div className="text-xs text-[var(--color-ink-muted)]">音效试听</div>
                      <div className="flex flex-wrap gap-1.5">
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
                  </div>
                </section>

                {/* 理政偏好 */}
                <section className="space-y-3">
                  <h4 className="font-serif text-xs font-semibold tracking-[0.14em] text-[var(--color-ochre)]">
                    理政偏好
                  </h4>
                  {currentState && (onToggleHideNoDoubt || onToggleDetailAppraisalReview) ? (
                    <div className="border border-[rgba(138,108,62,0.18)] bg-[var(--color-paper)]/45 divide-y divide-[rgba(31,28,24,0.08)]">
                      {onToggleHideNoDoubt && (
                        <div className="flex items-center justify-between gap-4 p-4">
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-[var(--color-ink)]">
                              紫宸殿召见隐去无疑点官员
                            </div>
                            <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                              召见名单默认只列出有疑点或待勘核的臣僚，减少翻找。
                            </p>
                          </div>
                          <SettingSwitch
                            checked={hideNoDoubt}
                            label="紫宸殿召见隐去无疑点官员"
                            onToggle={() => {
                              playSound('wood');
                              onToggleHideNoDoubt(!hideNoDoubt);
                            }}
                          />
                        </div>
                      )}

                      {onToggleDetailAppraisalReview && (
                        <div className="flex items-center justify-between gap-4 p-4">
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-[var(--color-ink)]">
                              优叙详审（考课高分无阙亦呈折）
                            </div>
                            <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                              开启后，上上/上中若无实阙可迁仍呈入优叙折，由你亲手敲定。
                            </p>
                          </div>
                          <SettingSwitch
                            checked={detailAppraisalReview}
                            label="优叙详审"
                            onToggle={() => {
                              playSound('wood');
                              onToggleDetailAppraisalReview(!detailAppraisalReview);
                            }}
                          />
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-4 border border-[rgba(138,108,62,0.16)] bg-[var(--color-paper)]/30 text-xs text-[var(--color-ink-muted)]">
                      进入朝局后可在此调整紫宸殿召见筛选、优叙详审等局内偏好。
                    </div>
                  )}
                </section>

                {/* 窄屏退出按钮（桌面端固定于左侧栏底部） */}
                {currentState && onReturnToTitle && (
                  <div className="md:hidden pt-3 border-t border-[rgba(31,28,24,0.1)]">
                    <button
                      type="button"
                      onClick={handleReturnClick}
                      className="btn-base btn-danger btn-md w-full"
                    >
                      <LogOut className="w-4 h-4" />
                      返回标题页
                    </button>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'saves' && (
              <div className="space-y-5">
                <header className="pb-3.5 border-b border-[rgba(31,28,24,0.1)]">
                  <h3 className="font-serif text-lg font-bold text-[var(--color-ink)]">存档管理</h3>
                  <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                    管理本地多槽位进度，支持 JSON 文件与文本存档码互导。
                  </p>
                </header>
                <SaveManagerPanel
                  currentState={currentState}
                  onClose={onClose}
                  onLoadState={onLoadState}
                />
              </div>
            )}

            {activeTab === 'changelog' && (
              <div className="space-y-5">
                <header className="pb-3.5 border-b border-[rgba(31,28,24,0.1)]">
                  <h3 className="font-serif text-lg font-bold text-[var(--color-ink)]">版本历史</h3>
                  <div className="mt-1 text-xs text-[var(--color-ink-muted)] font-mono tabular-nums flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span>当前版本 <strong className="text-[var(--color-cinnabar)]">{CURRENT_VERSION}</strong></span>
                    <span aria-hidden="true">·</span>
                    <span>共记录 {VERSION_HISTORY.length} 次迭代</span>
                    <span aria-hidden="true">·</span>
                    <span>最近更新 {VERSION_HISTORY[0]?.date}</span>
                  </div>
                </header>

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
                          <h4 className="font-serif text-base font-bold text-[var(--color-ink)]">
                            {entry.title}
                          </h4>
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
                <header className="pb-3.5 border-b border-[rgba(31,28,24,0.1)]">
                  <h3 className="font-serif text-lg font-bold text-[var(--color-ink)]">调试模式</h3>
                  <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                    用于快速测试城防工程、军务与财政系统。
                  </p>
                </header>

                <div className="flex items-center justify-between gap-4 p-4 border border-[rgba(138,108,62,0.18)] bg-[var(--color-paper)]/45">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[var(--color-ink)]">启用局内调试工具</div>
                    <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                      开启后可执行下方城防竣工与银粮增补操作。
                    </p>
                  </div>
                  <SettingSwitch
                    checked={debugEnabled}
                    label="调试模式"
                    onToggle={handleToggleDebugMode}
                  />
                </div>

                {!debugEnabled ? (
                  <p className="text-xs text-[var(--color-ink-muted)]">
                    请先开启上方调试开关，以解锁城墙竣工与银粮增补项。
                  </p>
                ) : !currentState ? (
                  <p className="text-xs text-[var(--color-ink-muted)]">
                    当前尚未进入朝局，进入游戏后可在此使用全部调试功能。
                  </p>
                ) : (
                  <section className="space-y-3">
                    {debugNotice && (
                      <div className="px-3.5 py-2 text-xs font-medium text-[var(--color-jade)] bg-[rgba(43,91,78,0.08)] border border-[rgba(43,91,78,0.28)]">
                        {debugNotice}
                      </div>
                    )}

                    <div className="border border-[rgba(138,108,62,0.18)] bg-[var(--color-paper)]/45 divide-y divide-[rgba(31,28,24,0.08)]">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-sm font-serif font-semibold text-[var(--color-ink)]">
                            <Shield className="w-4 h-4 text-[var(--color-jade)] shrink-0" />
                            <span>一键完成城墙和玄朔关</span>
                          </div>
                          <p className="text-xs text-[var(--color-ink-muted)] mt-1">
                            立即竣工东、中、西三段北境长城与玄朔关城；当前：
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
                          className="btn-base btn-accent btn-md shrink-0 self-start sm:self-auto"
                        >
                          {wallFullyBuilt ? '已全线完固' : '立即竣工'}
                        </button>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-sm font-serif font-semibold text-[var(--color-ink)]">
                            <Coins className="w-4 h-4 text-[var(--color-ochre)] shrink-0" />
                            <span>增加 100 万两现银</span>
                          </div>
                          <p className="text-xs text-[var(--color-ink-muted)] mt-1">
                            向国库直接拨入现银 100 万两；当前：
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
                          className="btn-base btn-primary btn-md shrink-0 self-start sm:self-auto"
                        >
                          +100 万两
                        </button>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-sm font-serif font-semibold text-[var(--color-ink)]">
                            <Wheat className="w-4 h-4 text-[var(--color-jade)] shrink-0" />
                            <span>增加 100 万石粮食</span>
                          </div>
                          <p className="text-xs text-[var(--color-ink-muted)] mt-1">
                            向国家仓廪直接拨入粮食 100 万石；当前：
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
                          className="btn-base btn-primary btn-md shrink-0 self-start sm:self-auto"
                        >
                          +100 万石
                        </button>
                      </div>
                    </div>
                  </section>
                )}
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};
