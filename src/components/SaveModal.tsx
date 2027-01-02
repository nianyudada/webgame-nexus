import React, { useRef, useState } from 'react';
import { Check, Copy, Download, FileUp, Save, Trash2, Upload, X } from 'lucide-react';
import { formatYear } from '../core/utils/chrono';
import {
  AUTO_SLOT_ID,
  decodeSaveCode,
  deleteLocalSlot,
  encodeSaveCode,
  exportSaveAsJsonFile,
  listLocalSlots,
  MANUAL_SLOTS,
  parseSaveJsonText,
  saveToLocalSlot,
} from '../core/engine/saveSystem';
import { GameState, SaveEnvelope } from '../core/types/game';
import { formatSilver } from '../core/engine/economyScale';
import { useEscapeClose } from '../hooks/useEscapeClose';
import { playSound } from '../core/utils/sound';

export interface SaveManagerPanelProps {
  currentState: GameState | null;
  onClose: () => void;
  onLoadState: (state: GameState) => void;
  /** 游戏中才提供：自动存档后返回标题页，以便另启新朝 */
  onReturnToTitle?: () => void;
}

/**
 * 可复用的存档管理面板（本地多槽位 / JSON 文件导入导出 / 文本存档码互导）。
 * 被 SettingsModal 与 SaveModal 共用，保持单一真相源。
 */
export const SaveManagerPanel: React.FC<SaveManagerPanelProps> = ({
  currentState,
  onClose,
  onLoadState,
  onReturnToTitle,
}) => {
  const [slots, setSlots] = useState<Record<string, SaveEnvelope | null>>(() => listLocalSlots());
  const [activeTab, setActiveTab] = useState<'local' | 'file' | 'code'>('local');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [importPreview, setImportPreview] = useState<SaveEnvelope | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [exportedCode, setExportedCode] = useState('');
  const [copied, setCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refreshSlots = () => setSlots(listLocalSlots());

  const handleSaveToSlot = (slotId: string) => {
    if (!currentState) return;
    const res = saveToLocalSlot(slotId, currentState);
    if (res.ok && !res.skipped) {
      playSound('brush');
      refreshSlots();
      setFeedback({
        kind: 'ok',
        text: `已写入本地存档槽位（${slotId === AUTO_SLOT_ID ? '自动档' : slotId.replace('slot_', '档位 ')}）。`,
      });
    } else if (res.skipped) {
      playSound('alert');
      setFeedback({ kind: 'err', text: '东宫习政演练中按制不写入正式存档，演练结束或另启新朝后方可存盘。' });
    } else {
      playSound('alert');
      setFeedback({ kind: 'err', text: res.error ?? '保存失败。' });
    }
  };

  const handleDeleteSlot = (slotId: string) => {
    playSound('wood');
    deleteLocalSlot(slotId);
    refreshSlots();
    setFeedback({ kind: 'ok', text: '已清除该本地存档槽位。' });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseSaveJsonText(text);
      if (parsed.ok) {
        playSound('page');
        setImportPreview(parsed.envelope);
        setFeedback({ kind: 'ok', text: '校验通过！请核对下方存档摘要后点击“确认载入”。' });
      } else {
        playSound('alert');
        setImportPreview(null);
        setFeedback({ kind: 'err', text: parsed.error });
      }
    };
    reader.onerror = () => {
      playSound('alert');
      setFeedback({ kind: 'err', text: '读取本地文件失败，请重试。' });
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleGenerateCode = () => {
    if (!currentState) return;
    const code = encodeSaveCode(currentState);
    if (!code) {
      playSound('alert');
      setExportedCode('');
      setFeedback({ kind: 'err', text: '东宫习政演练中按制不可生成正式存档码，演练结束或另启新朝后再试。' });
      return;
    }
    playSound('brush');
    setExportedCode(code);
    setFeedback({ kind: 'ok', text: '已生成当前进度的完整存档码，可复制至任意设备恢复。' });
  };

  const handleCopyCode = async () => {
    if (!exportedCode) return;
    try {
      await navigator.clipboard.writeText(exportedCode);
      playSound('brush');
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      playSound('alert');
      setFeedback({ kind: 'err', text: '无法自动写入剪贴板，请手动全选文本框复制。' });
    }
  };

  const handleParseCode = () => {
    const parsed = decodeSaveCode(codeInput);
    if (parsed.ok) {
      playSound('page');
      setImportPreview(parsed.envelope);
      setFeedback({ kind: 'ok', text: '存档码校验通过！请核对摘要后确认载入。' });
    } else {
      playSound('alert');
      setImportPreview(null);
      setFeedback({ kind: 'err', text: parsed.error });
    }
  };

  const formatTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleString('zh-CN', {
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-4">
      {/* Sub-mode selector */}
      <div className="tab-bar w-fit max-w-full overflow-x-auto">
        {(
          [
            ['local', '本地存档槽位'],
            ['file', 'JSON 文件导入导出'],
            ['code', '文本存档码互导'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              if (activeTab !== id) playSound('wood');
              setActiveTab(id);
              setFeedback(null);
            }}
            className={`tab-item ${activeTab === id ? 'tab-item-active' : ''}`}
          >
            {label}
          </button>
        ))}
      </div>

      {currentState?.tutorial?.scenarioActive && (
        <div className="px-4 py-3 text-sm border bg-[rgba(158,42,43,0.08)] border-[rgba(158,42,43,0.3)] text-[var(--color-cinnabar)]">
          东宫习政演练中：进度按制不写入正式存档，亦不可导出 JSON 或生成存档码；演练结束或另启新朝后恢复。
        </div>
      )}

      {feedback && (
        <div
          className={`px-4 py-3 text-sm border ${
            feedback.kind === 'ok'
              ? 'bg-[rgba(43,91,78,0.08)] border-[rgba(43,91,78,0.3)] text-[var(--color-jade)]'
              : 'bg-[rgba(158,42,43,0.08)] border-[rgba(158,42,43,0.3)] text-[var(--color-cinnabar)]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {activeTab === 'local' && (
        <div className="space-y-3">
          {[AUTO_SLOT_ID, ...MANUAL_SLOTS].map((slotId, index) => {
            const env = slots[slotId];
            const isAuto = slotId === AUTO_SLOT_ID;
            const label = isAuto ? '自动存档（每次操作）' : `手工档位 ${index}`;
            return (
              <div
                key={slotId}
                className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2 text-sm font-serif font-semibold text-[var(--color-ink)]">
                    <span>{label}</span>
                    {env && (
                      <>
                        <span className="text-[var(--color-ink-muted)] font-sans">·</span>
                        <span>
                          {env.summary.dynastyName} {env.summary.eraName}
                          {formatYear(env.summary.year)}
                          {env.summary.season}
                        </span>
                      </>
                    )}
                  </div>
                  {env ? (
                    <div className="text-xs text-[var(--color-ink-muted)] font-mono tabular-nums mt-1">
                      帝讳{env.summary.emperorName}（{env.summary.emperorAge}岁） · 第{env.summary.turn}季 · 国库{' '}
                      {formatSilver(env.summary.treasury)} · 保存于 {formatTime(env.summary.savedAt)}
                    </div>
                  ) : (
                    <div className="text-xs text-[var(--color-ink-muted)] mt-1">空槽位</div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!isAuto && currentState && (
                    <button
                      type="button"
                      onClick={() => handleSaveToSlot(slotId)}
                      className="btn-base btn-secondary btn-sm"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {env ? '覆盖保存' : '存入此槽'}
                    </button>
                  )}
                  {env && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onLoadState(env.state);
                          onClose();
                        }}
                        className="btn-base btn-accent btn-sm"
                      >
                        读取进度
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSlot(slotId)}
                        className="btn-base btn-ghost p-1.5 text-[var(--color-ink-muted)] hover:text-[var(--color-cinnabar)]"
                        aria-label="删除此槽位"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
          {onReturnToTitle && (
            <div className="pt-3 border-t border-[rgba(31,28,24,0.1)]">
              <button
                type="button"
                onClick={() => {
                  onReturnToTitle();
                  onClose();
                }}
                className="btn-base btn-danger btn-sm"
              >
                返回标题页（新启帝业）
              </button>
              <p className="text-[11px] text-[var(--color-ink-muted)] mt-1.5">
                当前进度已自动保存，返回后可随时续档。
              </p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'file' && (
        <div className="space-y-5">
          <div className="p-5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)]">
            <h3 className="font-serif text-base font-semibold text-[var(--color-ink)] mb-1">
              导出当前进度为 JSON 存档文件
            </h3>
            <p className="text-xs text-[var(--color-ink-muted)] mb-4">
              包含完整朝臣名录、七道百县、在途战事、在办核查与校验码，可用于本地长期备份或分享。
            </p>
            <button
              type="button"
              disabled={!currentState}
              onClick={() => {
                if (currentState) {
                  if (!exportSaveAsJsonFile(currentState)) {
                    playSound('alert');
                    setFeedback({ kind: 'err', text: '东宫习政演练中按制不可导出正式存档，演练结束或另启新朝后再试。' });
                    return;
                  }
                  playSound('brush');
                  setFeedback({ kind: 'ok', text: '已触发 JSON 存档文件下载。' });
                }
              }}
              className="btn-base btn-primary btn-md"
            >
              <Download className="w-4 h-4" />
              下载 JSON 存档文件
            </button>
          </div>

          <div className="p-5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)]">
            <h3 className="font-serif text-base font-semibold text-[var(--color-ink)] mb-1">
              从本地导入 JSON 存档文件
            </h3>
            <p className="text-xs text-[var(--color-ink-muted)] mb-4">
              导入前将自动核验文件版本与完整性校验码，核验无误并经您确认后才会覆盖当前朝政。
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="btn-base btn-secondary btn-md"
            >
              <FileUp className="w-4 h-4" />
              选择本地 .json 存档文件
            </button>
          </div>
        </div>
      )}

      {activeTab === 'code' && (
        <div className="space-y-5">
          {currentState && (
            <div className="p-5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-serif text-base font-semibold text-[var(--color-ink)]">导出文本存档码</h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleGenerateCode}
                    className="btn-base btn-accent btn-sm"
                  >
                    生成存档码
                  </button>
                  {exportedCode && (
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="btn-base btn-secondary btn-sm"
                    >
                      {copied ? (
                        <Check className="w-3.5 h-3.5 text-[var(--color-jade)]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copied ? '已复制' : '复制全文'}
                    </button>
                  )}
                </div>
              </div>
              {exportedCode && (
                <textarea
                  readOnly
                  value={exportedCode}
                  rows={3}
                  className="w-full p-2.5 text-xs font-mono bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.16)] text-[var(--color-ink-soft)]"
                />
              )}
            </div>
          )}

          <div className="p-5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-3">
            <h3 className="font-serif text-base font-semibold text-[var(--color-ink)]">粘贴文本存档码导入</h3>
            <textarea
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              rows={3}
              placeholder="在此粘贴以 YH1: 开头的完整存档码..."
              className="w-full p-2.5 text-xs font-mono bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.16)] text-[var(--color-ink)]"
            />
            <button
              type="button"
              disabled={!codeInput.trim()}
              onClick={handleParseCode}
              className="btn-base btn-secondary btn-md"
            >
              <Upload className="w-3.5 h-3.5" />
              校验并解析存档码
            </button>
          </div>
        </div>
      )}

      {/* Import Preview Box */}
      {importPreview && (
        <div className="p-5 bg-[var(--color-paper-muted)] border border-[rgba(43,91,78,0.4)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs text-[var(--color-jade)] font-semibold mb-1">待载入存档核验通过</div>
            <div className="font-serif font-bold text-base text-[var(--color-ink)]">
              {importPreview.summary.dynastyName} · {importPreview.summary.eraName}
              {formatYear(importPreview.summary.year)}
              {importPreview.summary.season}（帝讳{importPreview.summary.emperorName}）
            </div>
            <div className="text-xs text-[var(--color-ink-soft)] font-mono tabular-nums mt-1">
              第 {importPreview.summary.turn} 季 · 圣寿 {importPreview.summary.emperorAge} 岁 · 国库{' '}
              {formatSilver(importPreview.summary.treasury)} · 校验码 {importPreview.checksum}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onLoadState(importPreview.state);
              onClose();
            }}
            className="btn-base btn-primary btn-md"
          >
            确认载入此档
          </button>
        </div>
      )}
    </div>
  );
};

export const SaveModal: React.FC<SaveManagerPanelProps> = (props) => {
  useEscapeClose(props.onClose);
  return (
    <div className="modal-backdrop z-50" onClick={props.onClose}>
      <div
        className="modal-shell max-w-3xl max-h-[92vh] sm:max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header shrink-0">
          <div>
            <h2 className="font-serif text-xl font-bold text-[var(--color-ink)]">起居注 · 存档阁</h2>
            <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
              本地多槽位保存 · JSON 存档文件导入导出 · 文本存档码跨设备迁移
            </p>
          </div>
          <button
            type="button"
            onClick={props.onClose}
            className="btn-base btn-ghost p-2 shrink-0"
            aria-label="关闭存档阁"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 sm:p-6 overflow-y-auto flex-1">
          <SaveManagerPanel {...props} />
        </div>
      </div>
    </div>
  );
};
