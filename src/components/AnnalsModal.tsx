import { formatYear, formatEraYear } from '../core/utils/chrono';
import { useMemo, useState } from 'react';
import { AnnalsEntry } from '../core/types/game';
import {
  AnnalsSortMode,
  compareAnnals,
  deleteAnnals,
  filterAnnals,
  loadAnnals,
  sortAnnals,
  updateAnnalsNote,
} from '../core/engine/annals';
import { useEscapeClose } from '../hooks/useEscapeClose';
import { playSound } from '../core/utils/sound';
import { legacyOverallDescriptor, legacyScoreDescriptor } from '../core/engine/emperorChronicle';

interface AnnalsModalProps {
  onClose: () => void;
}

const DIM_LABELS: { key: keyof AnnalsEntry['dimensions']; label: string; max: number }[] = [
  { key: 'minsheng', label: '民生', max: 15 },
  { key: 'caizheng', label: '财政', max: 15 },
  { key: 'lizhi', label: '吏治', max: 15 },
  { key: 'paixi', label: '朝局', max: 15 },
  { key: 'zongshi', label: '宗室稳定', max: 15 },
  { key: 'junzheng', label: '军政', max: 15 },
  { key: 'zaiyi', label: '灾异应对', max: 10 },
];

export const AnnalsModal: React.FC<AnnalsModalProps> = ({ onClose }) => {
  useEscapeClose(onClose);
  const [entries, setEntries] = useState<AnnalsEntry[]>(() => loadAnnals());
  const [sortMode, setSortMode] = useState<AnnalsSortMode>('recent');
  const [filterTag, setFilterTag] = useState<string>('');
  const [detailId, setDetailId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [chronicleCategory, setChronicleCategory] = useState('全部');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    entries.forEach((e) => e.endingTags.forEach((t) => set.add(t)));
    return Array.from(set);
  }, [entries]);

  const visible = useMemo(() => {
    const filtered = filterTag ? filterAnnals(entries, { endingTag: filterTag }) : entries;
    return sortAnnals(filtered, sortMode);
  }, [entries, filterTag, sortMode]);

  const detail = entries.find((e) => e.id === detailId) ?? null;

  const handleDelete = (id: string) => {
    // 行内二次确认：首次点击仅置确认态，再次点击方执行不可逆删除（不使用原生弹窗）
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    setConfirmDeleteId(null);
    deleteAnnals(id);
    setEntries(loadAnnals());
    if (detailId === id) setDetailId(null);
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  };

  const comparison = compareIds.length === 2
    ? compareAnnals(entries.find((e) => e.id === compareIds[0])!, entries.find((e) => e.id === compareIds[1])!)
    : null;

  const saveNote = () => {
    if (!detail) return;
    updateAnnalsNote(detail.id, noteDraft);
    setEntries(loadAnnals());
    setEditingNote(false);
  };

  return (
    <div className="modal-backdrop z-[70]" onClick={onClose}>
      <div
        className="modal-shell max-w-5xl paper-texture"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 页头 */}
        <div className="modal-header shrink-0">
          <div>
            <h2 className="font-serif text-xl font-bold text-[var(--color-ink)]">历代崇元庙</h2>
            <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">一朝一代，皆在此间。</p>
          </div>
          <button
            type="button"
            className="btn-base btn-secondary btn-md"
            onClick={onClose}
          >
            关闭
          </button>
        </div>

        {entries.length === 0 ? (
          <div className="flex-1 flex items-center justify-center p-10">
            <p className="font-serif text-[var(--color-ink-soft)] text-center leading-relaxed">
              崇元庙尚无牌位。<br />待陛下龙驭上宾之日，此间自会添上第一位先帝。
            </p>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-6">
            {/* 左栏：列表与筛选 */}
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="tab-bar">
                  <button
                    type="button"
                    className={`tab-item ${sortMode === 'recent' ? 'tab-item-active' : ''}`}
                    onClick={() => {
                      if (sortMode !== 'recent') playSound('wood');
                      setSortMode('recent');
                    }}
                  >
                    由近及远
                  </button>
                  <button
                    type="button"
                    className={`tab-item ${sortMode === 'generation' ? 'tab-item-active' : ''}`}
                    onClick={() => {
                      if (sortMode !== 'generation') playSound('wood');
                      setSortMode('generation');
                    }}
                  >
                    世代顺序
                  </button>
                </div>
                <select
                  value={filterTag}
                  onChange={(e) => setFilterTag(e.target.value)}
                  className="px-2.5 py-1.5 border border-[rgba(31,28,24,0.2)] bg-[var(--color-paper-bright)] text-[var(--color-ink)]"
                >
                  <option value="">全部标签</option>
                  {allTags.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>

              <div className="flex flex-col gap-2">
                {visible.map((e) => (
                  <div
                    key={e.id}
                    className={`border p-3 cursor-pointer transition-colors ${
                      detailId === e.id
                        ? 'border-[var(--color-cinnabar)] bg-[var(--color-paper-muted)]'
                        : 'border-[var(--color-paper-deep)] hover:bg-[var(--color-paper-muted)]'
                    }`}
                    onClick={() => { setDetailId(e.id); setEditingNote(false); setNoteDraft(e.note); setConfirmDeleteId(null); }}
                  >
                    <div className="flex justify-between items-start">
                      <div className="font-serif font-bold text-[var(--color-ink)]">
                        {e.eraName}·{e.fullTitle}
                      </div>
                      <input
                        type="checkbox"
                        title="选入对比（最多两位）"
                        checked={compareIds.includes(e.id)}
                        onChange={() => toggleCompare(e.id)}
                        onClick={(ev) => ev.stopPropagation()}
                        className="ml-2"
                      />
                    </div>
                    <div className="text-xs text-[var(--color-ink-muted)] mt-1">
                      在位 {e.reignYears} 年（{e.reignTurns} 季）· {legacyOverallDescriptor(e.totalScore)}
                    </div>
                    <div className="text-xs text-[var(--color-cinnabar)] mt-1 font-serif">
                      {e.endingTags.join('、')}
                    </div>
                    <div className="text-[10px] text-[var(--color-ink-muted)] mt-1">
                      录入于 {new Date(e.recordedAt).toLocaleString('zh-CN')}
                    </div>
                  </div>
                ))}
              </div>

              {compareIds.length === 1 && (
                <p className="text-xs text-[var(--color-ink-muted)]">再选一位先帝即可对观。</p>
              )}
            </div>

            {/* 右栏：详情 / 对比 */}
            <div className="min-h-[300px]">
              {comparison ? (
                <div className="border border-[var(--color-cinnabar)] p-5 paper-texture">
                  <h3 className="font-serif text-xl font-bold text-[var(--color-cinnabar)] mb-4">{comparison.title}</h3>
                  <div className="font-mono text-sm leading-relaxed text-[var(--color-ink)] space-y-1">
                    {comparison.lines.map((line, i) => <div key={i}>{line}</div>)}
                  </div>
                  <button
                    className="mt-4 text-xs px-3 py-1 border border-[var(--color-paper-deep)]"
                    onClick={() => setCompareIds([])}
                  >退出对观</button>
                </div>
              ) : detail ? (
                <div className="space-y-5">
                  <div className="border-b border-[var(--color-paper-deep)] pb-3">
                    <h3 className="font-serif text-2xl font-bold text-[var(--color-ink)]">
                      {detail.eraName}·{detail.fullTitle}
                    </h3>
                    <p className="text-xs text-[var(--color-ink-muted)] mt-1">
                      {detail.dynastyName} · 在位{detail.reignYears}年 · {detail.eraStart}—{detail.eraEnd}年 · {legacyOverallDescriptor(detail.totalScore)}
                    </p>
                  </div>

                  {/* 在位概要 */}
                  <section>
                    <h4 className="font-serif font-bold text-[var(--color-cinnabar)] mb-2">在位概要</h4>
                    <div className="grid grid-cols-4 gap-2 text-xs text-[var(--color-ink)]">
                      {DIM_LABELS.map((d) => (
                        <div key={d.key} className="border border-[var(--color-paper-deep)] p-2 text-center">
                          <div className="text-[var(--color-ink-muted)]">{d.label}</div>
                          <div className="font-serif font-semibold text-sm">{legacyScoreDescriptor(detail.dimensions[d.key], d.max)}</div>
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-[var(--color-ink-soft)] mt-2">
                      结局：{detail.endingTags.join('、')}
                    </p>
                  </section>

                  {/* 大事纪略：类别筛选（旧本纪无 category 者归「旧纪」） */}
                  <section>
                    <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
                      <h4 className="font-serif font-bold text-[var(--color-cinnabar)]">大事纪略</h4>
                      <div className="flex flex-wrap gap-1 text-[10px]">
                        {['全部', '政事', '人事', '军务', '灾异', '宗室', '外交', '谥议', '旧纪'].map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setChronicleCategory(cat)}
                            className={`px-1.5 py-0.5 border ${chronicleCategory === cat
                              ? 'border-[var(--color-cinnabar)] text-[var(--color-cinnabar)]'
                              : 'border-[rgba(31,28,24,0.12)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'}`}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="max-h-40 overflow-y-auto space-y-1 text-xs text-[var(--color-ink)]">
                      {(() => {
                        const entries = detail.notableChronicles.filter(
                          (c) => chronicleCategory === '全部'
                            || c.category === chronicleCategory
                            || (chronicleCategory === '旧纪' && !c.category),
                        );
                        return entries.length === 0
                          ? <p className="text-[var(--color-ink-muted)]">此类无足纪之事。</p>
                          : entries.map((c, i) => (
                              <div key={i} className="border-l-2 border-[var(--color-paper-deep)] pl-2">
                                {formatYear(c.year)}{c.season}{c.category ? `·${c.category}` : ''}：{c.text}
                              </div>
                            ));
                      })()}
                    </div>
                  </section>

                  {/* 国史评断 */}
                  <section>
                    <h4 className="font-serif font-bold text-[var(--color-cinnabar)] mb-2">国史评断</h4>
                    <p className="text-xs text-[var(--color-ink-soft)] mb-2">谥义：{detail.posthumousMeaning}</p>
                    <div className="space-y-1 font-serif text-sm text-[var(--color-ink)] leading-relaxed">
                      {detail.historyParagraphs.map((p, i) => <p key={i}>{p}</p>)}
                      {detail.successorComment && <p>{detail.successorComment}</p>}
                    </div>
                    {detail.eventTagReview && detail.eventTagReview.length > 0 && (
                      <div className="mt-2 space-y-1 font-serif text-xs text-[var(--color-ink-soft)] leading-relaxed">
                        <div className="font-semibold text-[var(--color-cinnabar)]">得失之鉴</div>
                        {detail.eventTagReview.map((line, i) => <p key={i}>{line}</p>)}
                      </div>
                    )}
                  </section>

                  {/* 一世得失 */}
                  <section>
                    <h4 className="font-serif font-bold text-[var(--color-cinnabar)] mb-2">一世得失</h4>
                    <p className="text-xs text-[var(--color-ink)]">
                      {detail.behaviorTags.length ? detail.behaviorTags.join('、') : '无显著倾向'}
                    </p>
                  </section>

                  {/* 御笔手记 */}
                  <section>
                    <h4 className="font-serif font-bold text-[var(--color-cinnabar)] mb-2">御笔手记</h4>
                    {editingNote ? (
                      <div>
                        <textarea
                          value={noteDraft}
                          onChange={(e) => setNoteDraft(e.target.value.slice(0, 200))}
                          maxLength={200}
                          rows={3}
                          className="w-full border border-[var(--color-paper-deep)] bg-transparent p-2 text-sm font-serif text-[var(--color-ink)]"
                          placeholder="记教训、记心得、记下一局想试什么……（限二百字）"
                        />
                        <div className="flex gap-2 mt-2">
                          <button className="text-xs px-3 py-1 bg-[var(--color-cinnabar)] text-white" onClick={saveNote}>存笔</button>
                          <button className="text-xs px-3 py-1 border border-[var(--color-paper-deep)]" onClick={() => setEditingNote(false)}>作罢</button>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <p className="text-sm font-serif text-[var(--color-ink-soft)] min-h-[2rem]">
                          {detail.note || '（尚无手记）'}
                        </p>
                        <button
                          className="text-xs px-3 py-1 border border-[var(--color-paper-deep)] mt-1"
                          onClick={() => { setNoteDraft(detail.note); setEditingNote(true); }}
                        >{detail.note ? '改笔' : '提笔'}</button>
                      </div>
                    )}
                  </section>

                  <div className="flex gap-2 pt-2 border-t border-[var(--color-paper-deep)]">
                    <button
                      className="text-xs px-3 py-1.5 border border-[var(--color-cinnabar)] text-[var(--color-cinnabar)]"
                      onClick={() => {
                        if (compareIds.includes(detail.id)) setCompareIds(compareIds.filter((x) => x !== detail.id));
                        else setCompareIds(compareIds.length >= 2 ? [compareIds[1], detail.id] : [...compareIds, detail.id]);
                      }}
                    >与先帝对观</button>
                    <button
                      className={confirmDeleteId === detail.id
                        ? 'btn-base btn-danger btn-sm'
                        : 'text-xs px-3 py-1.5 border border-[var(--color-paper-deep)] text-[var(--color-ink-soft)]'}
                      onClick={() => handleDelete(detail.id)}
                    >{confirmDeleteId === detail.id ? '确认移出（不可撤销）' : '移出崇元庙'}</button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-center h-full text-[var(--color-ink-muted)] font-serif">
                  选一位先帝牌位，查阅其本纪。
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
