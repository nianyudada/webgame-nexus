import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  FolderDown,
  History,
  LogOut,
  Save,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  CURRENT_VERSION,
  VERSION_HISTORY,
} from '../core/data/versionHistory';
import { GameState } from '../core/types/game';
import { playSound, SoundKind } from '../core/utils/sound';
import { SaveManagerPanel } from './SaveModal';
import { useEscapeClose } from '../hooks/useEscapeClose';

export type SettingsTab = 'general' | 'saves' | 'changelog';

interface SettingsModalProps {
  currentState: GameState | null;
  initialTab?: SettingsTab;
  muted: boolean;
  onToggleMute: () => void;
  onToggleHideNoDoubt?: (value: boolean) => void;
  onToggleDetailAppraisalReview?: (value: boolean) => void;
  onSaveAutoNow?: () => void;
  onOpenAnnals?: () => void;
  onLoadState: (state: GameState) => void;
  onReturnToTitle?: () => void;
  onClose: () => void;
}

const SOUND_PREVIEWS: Array<{ kind: SoundKind; label: string }> = [
  { kind: 'page', label: '宣纸翻页' },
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
  onToggleHideNoDoubt,
  onToggleDetailAppraisalReview,
  onSaveAutoNow,
  onOpenAnnals,
  onLoadState,
  onReturnToTitle,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEscapeClose(onClose);

  const hideNoDoubt = currentState?.settings.hideNoDoubtSummon ?? false;
  const detailAppraisalReview = currentState?.detailAppraisalReview === true;

  const handleSaveNowClick = () => {
    if (!onSaveAutoNow) return;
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
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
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
              {/* Audio Section */}
              <section className="pb-6 border-b border-[rgba(31,28,24,0.1)] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-serif text-base font-semibold text-[var(--color-ink)]">
                      宫廷拟声音效
                    </h3>
                    <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                      翻折、落印、堂鼓、玉磬与惊堂警锣均由内置声场合成，当前状态：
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
                      onClick={() => onToggleHideNoDoubt(!hideNoDoubt)}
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
                      onClick={() => onToggleDetailAppraisalReview(!detailAppraisalReview)}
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
                    onClick={() => setActiveTab('saves')}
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
                    onClick={() => setActiveTab('changelog')}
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
        </div>
      </div>
    </div>
  );
};
