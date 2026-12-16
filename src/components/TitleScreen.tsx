import React, { useState } from 'react';
import { BookOpen, FileUp, FolderOpen, ScrollText, Settings, Shield } from 'lucide-react';
import { formatYear } from '../core/utils/chrono';
import { CURRENT_VERSION } from '../core/data/versionHistory';
import { NewDynastyConfig } from '../core/engine/initGame';
import { loadAnnals } from '../core/engine/annals';
import { AUTO_SLOT_ID, listLocalSlots } from '../core/engine/saveSystem';
import { GameState, GameDifficulty } from '../core/types/game';
import { isHardModeUnlocked } from '../core/engine/difficulty';
import { SettingsTab } from './SettingsModal';
import { playSound } from '../core/utils/sound';

interface TitleScreenProps {
  /** withScenario：是否先走「东宫习政」新手剧本演练档 */
  onStartNew: (config: NewDynastyConfig, withScenario: boolean) => void;
  onLoadState: (state: GameState) => void;
  onOpenSettings: (tab?: SettingsTab) => void;
}

/** 首次新档默认勾选东宫习政；看过一次后默认关闭（仍可手动勾选） */
const SCENARIO_SEEN_KEY = 'yuheng_scenario_seen';

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onStartNew,
  onLoadState,
  onOpenSettings,
}) => {
  const [mode, setMode] = useState<'cover' | 'setup'>('cover');
  const [withScenario, setWithScenario] = useState(() => {
    try { return window.localStorage.getItem(SCENARIO_SEEN_KEY) !== '1'; } catch { return true; }
  });
  const [dynastyName, setDynastyName] = useState('');
  const [eraName, setEraName] = useState('');
  const [surname, setSurname] = useState('萧');
  const [emperorName, setEmperorName] = useState('');
  const [difficulty, setDifficulty] = useState<GameDifficulty>('normal');
  const [formError, setFormError] = useState('');
  const hardUnlocked = isHardModeUnlocked();

  const slots = listLocalSlots();
  const autoSave = slots[AUTO_SLOT_ID];
  const anySave = Object.values(slots).find((s) => s !== null);
  const quickResume = autoSave ?? anySave ?? null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const fields = [
      { label: '国号', value: dynastyName.trim() },
      { label: '年号', value: eraName.trim() },
      { label: '御名', value: emperorName.trim() },
    ];
    for (const f of fields) {
      if (!f.value) {
        playSound('alert');
        setFormError(`请拟定${f.label}。`);
        return;
      }
      // 中文一字一码位；1-4 字
      if ([...f.value].length < 1 || [...f.value].length > 4) {
        playSound('alert');
        setFormError(`${f.label}须为一至四字，请更之。`);
        return;
      }
    }
    // 年号不得与历代（本局崇元庙已录入）重复
    const usedEras = loadAnnals().map((a) => a.eraName.trim());
    if (usedEras.includes(eraName.trim())) {
      playSound('alert');
      setFormError('此号已见于前朝，请更之。');
      return;
    }
    if (difficulty === 'hard' && !isHardModeUnlocked()) {
      playSound('alert');
      setFormError('难制尚未开启：须于常制下得一上谥，方得起此难制。');
      return;
    }
    setFormError('');
    onStartNew({
      dynastyName: dynastyName.trim(),
      eraName: eraName.trim(),
      surname: surname.trim() || '萧',
      emperorName: emperorName.trim(),
      difficulty,
    }, withScenario);
    try { window.localStorage.setItem(SCENARIO_SEEN_KEY, '1'); } catch { /* 隐私模式忽略 */ }
  };

  return (
    <div className="min-h-screen paper-texture flex flex-col justify-between px-4 sm:px-6 py-6 sm:py-10">
      <div className="max-w-5xl w-full mx-auto flex-1 flex flex-col justify-center">
        {mode === 'cover' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            {/* Left Cover Column */}
            <div className="lg:col-span-7 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.14)] p-8 md:p-12 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-3 text-xs text-[var(--color-ink-muted)] tracking-widest mb-6">
                  <span>朝堂博弈策略推演</span>
                </div>

                <div className="flex items-start gap-5 mb-6">
                  <div className="seal-stamp w-14 h-14 flex items-center justify-center text-2xl font-bold shrink-0 leading-none select-none">
                    御衡
                  </div>
                  <div>
                    <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-[var(--color-ink)] mb-2">
                      御衡
                    </h1>
                    <p className="text-base text-[var(--color-ink-soft)] leading-relaxed">
                      官职为棋，派系为势。一纸任免，搅动朝堂沉浮；一纸奏疏，藏尽人心立场。
                    </p>
                  </div>
                </div>

                <div className="h-px bg-[rgba(31,28,24,0.1)] my-7" />

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5 text-sm">
                  <div>
                    <dt className="font-serif font-semibold text-[var(--color-ink)] mb-1">五派制衡 · 暗流潜涌</dt>
                    <dd className="text-[var(--color-ink-soft)] leading-relaxed">
                      清流、勋贵、世家、豪强、宦官，五股力量相互角力牵制；皇权总揽其上。一派逾矩，危机自生。
                    </dd>
                  </div>
                  <div>
                    <dt className="font-serif font-semibold text-[var(--color-ink)] mb-1">治及州府 · 双轨巡察</dt>
                    <dd className="text-[var(--color-ink-soft)] leading-relaxed">
                      疆域分七道，统二十五府州军、百余县堡。县政仰仗道府举荐驳查；亦遣御史、中使密访，勘核地方虚实。
                    </dd>
                  </div>
                  <div>
                    <dt className="font-serif font-semibold text-[var(--color-ink)] mb-1">三军分权 · 边烽长燃</dt>
                    <dd className="text-[var(--color-ink-soft)] leading-relaxed">
                      调兵权、统兵权两相分离，边地文武互制。北狄西戎南蛮寇边，战事历季不休；战后可施以羁縻、改道、改土归流，安靖疆土。
                    </dd>
                  </div>
                  <div>
                    <dt className="font-serif font-semibold text-[var(--color-ink)] mb-1">七维谥法 · 三议定谥</dt>
                    <dd className="text-[var(--color-ink-soft)] leading-relaxed">
                      自少年登基，至暮年归终。大行之后，礼部初拟、翰林驳议、门下核定，敲定谥号、庙号，载入国史。
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="mt-10 pt-6 border-t border-[rgba(31,28,24,0.1)] flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    playSound('page');
                    setMode('setup');
                  }}
                  className="btn-base btn-primary btn-lg"
                >
                  新启帝业
                </button>
                {quickResume && (
                  <button
                    type="button"
                    onClick={() => onLoadState(quickResume.state)}
                    className="btn-base btn-accent btn-lg"
                  >
                    <FolderOpen className="w-4 h-4" />
                    续前朝旧档（{quickResume.summary.dynastyName}·{quickResume.summary.eraName}{formatYear(quickResume.summary.year)}{quickResume.summary.season}）
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    playSound('wood');
                    onOpenSettings('saves');
                  }}
                  className="btn-base btn-secondary btn-lg"
                >
                  <FileUp className="w-4 h-4" />
                  存档管理
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playSound('wood');
                    onOpenSettings('general');
                  }}
                  className="btn-base btn-secondary btn-lg"
                >
                  <Settings className="w-4 h-4" />
                  设置
                </button>
              </div>
            </div>

            {/* Right Architectural Summary Column */}
            <div className="lg:col-span-5 bg-[var(--color-paper-muted)] border border-[rgba(31,28,24,0.12)] p-8 flex flex-col justify-between">
              <div>
                <h2 className="font-serif text-lg font-semibold text-[var(--color-ink)] mb-4">
                  宫城十殿 · 一殿一事
                </h2>
                <ul className="space-y-2 text-sm text-[var(--color-ink-soft)]">
                  <li className="pb-2 border-b border-[rgba(31,28,24,0.08)]"><span className="font-serif font-semibold text-[var(--color-ink)]">宣政殿</span><span className="mx-2 text-[var(--color-ink-muted)]">｜</span>正衙临朝：军国大事，廷议朝会</li>
                  <li className="pb-2 border-b border-[rgba(31,28,24,0.08)]"><span className="font-serif font-semibold text-[var(--color-ink)]">紫宸殿</span><span className="mx-2 text-[var(--color-ink-muted)]">｜</span>内廷独断：批阅奏章，臣僚奏对</li>
                  <li className="pb-2 border-b border-[rgba(31,28,24,0.08)]"><span className="font-serif font-semibold text-[var(--color-ink)]">清宁殿</span><span className="mx-2 text-[var(--color-ink-muted)]">｜</span>燕居内闱：诊视安和，教养皇嗣</li>
                  <li className="pb-2 border-b border-[rgba(31,28,24,0.08)]"><span className="font-serif font-semibold text-[var(--color-ink)]">崇元庙</span><span className="mx-2 text-[var(--color-ink-muted)]">｜</span>奉祀先祖：岁时致祭，评定功过</li>
                  <li className="pb-2 border-b border-[rgba(31,28,24,0.08)]"><span className="font-serif font-semibold text-[var(--color-ink)]">司农寺</span><span className="mx-2 text-[var(--color-ink-muted)]">｜</span>东掌钱粮：税漕仓储，稽核簿账</li>
                  <li className="pb-2 border-b border-[rgba(31,28,24,0.08)]"><span className="font-serif font-semibold text-[var(--color-ink)]">崇文殿</span><span className="mx-2 text-[var(--color-ink-muted)]">｜</span>东掌文礼：科举抡才，刊书修史</li>
                  <li className="pb-2 border-b border-[rgba(31,28,24,0.08)]"><span className="font-serif font-semibold text-[var(--color-ink)]">宗正寺</span><span className="mx-2 text-[var(--color-ink-muted)]">｜</span>东掌宗籍：玉牒修谱，册储婚封</li>
                  <li className="pb-2 border-b border-[rgba(31,28,24,0.08)]"><span className="font-serif font-semibold text-[var(--color-ink)]">澄闻殿</span><span className="mx-2 text-[var(--color-ink-muted)]">｜</span>西掌考绩：外官述职，询对考校</li>
                  <li className="pb-2 border-b border-[rgba(31,28,24,0.08)]"><span className="font-serif font-semibold text-[var(--color-ink)]">枢密院</span><span className="mx-2 text-[var(--color-ink-muted)]">｜</span>西掌兵事：调兵核饷，筹策边防</li>
                  <li><span className="font-serif font-semibold text-[var(--color-ink)]">皇城司</span><span className="mx-2 text-[var(--color-ink-muted)]">｜</span>西掌侦缉：宫禁宿卫，察侦秘情</li>
                </ul>
              </div>

              <div className="mt-6 pt-5 border-t border-[rgba(31,28,24,0.12)] text-xs text-[var(--color-ink-muted)] flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5" />
                  支持本地多槽自动保存
                </span>
                <span className="flex items-center gap-1.5">
                  <ScrollText className="w-3.5 h-3.5" />
                  支持 JSON 文件与存档码互导
                </span>
              </div>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="max-w-2xl w-full mx-auto bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.14)] p-4 sm:p-8 md:p-10"
          >
            <div className="flex items-center justify-between mb-6 pb-4 border-b border-[rgba(31,28,24,0.1)]">
              <div>
                <h2 className="font-serif text-2xl font-bold text-[var(--color-ink)]">登基大典 · 拟定国号年号</h2>
                <p className="text-xs text-[var(--color-ink-muted)] mt-1">
                  二十岁承继祖业，宗室皆随国姓
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  playSound('page');
                  setMode('cover');
                }}
                className="btn-base btn-ghost btn-sm"
              >
                返回扉页
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 mb-6">
              <label className="block">
                <span className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">国号 <span className="text-[var(--color-cinnabar)]">*</span></span>
                <input
                  type="text"
                  maxLength={4}
                  value={dynastyName}
                  onChange={(e) => { setDynastyName(e.target.value); setFormError(''); }}
                  className="w-full px-3.5 py-2.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.2)] text-sm text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-cinnabar)]"
                  placeholder="如：大靖、大宁"
                />
              </label>

              <label className="block">
                <span className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">年号 <span className="text-[var(--color-cinnabar)]">*</span></span>
                <input
                  type="text"
                  maxLength={4}
                  value={eraName}
                  onChange={(e) => { setEraName(e.target.value); setFormError(''); }}
                  className="w-full px-3.5 py-2.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.2)] text-sm text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-cinnabar)]"
                  placeholder="如：景衡、永泰"
                />
              </label>

              <label className="block">
                <span className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">国姓（宗室同姓）</span>
                <input
                  type="text"
                  maxLength={2}
                  value={surname}
                  onChange={(e) => setSurname(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.2)] text-sm text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-cinnabar)]"
                  placeholder="如：萧、李、赵"
                />
              </label>

              <label className="block">
                <span className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">帝王名讳 <span className="text-[var(--color-cinnabar)]">*</span></span>
                <input
                  type="text"
                  maxLength={4}
                  value={emperorName}
                  onChange={(e) => { setEmperorName(e.target.value); setFormError(''); }}
                  className="w-full px-3.5 py-2.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.2)] text-sm text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-cinnabar)]"
                  placeholder="如：承昭、元佑"
                />
              </label>
            </div>

            <div className="mb-5">
              <span className="block text-sm font-medium text-[var(--color-ink)] mb-2">治世难度</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    playSound('wood');
                    setDifficulty('normal');
                    setFormError('');
                  }}
                  className={`text-left px-4 py-3 border transition-colors ${
                    difficulty === 'normal'
                      ? 'border-[var(--color-cinnabar)] bg-[rgba(168,58,46,0.06)]'
                      : 'border-[rgba(31,28,24,0.2)] hover:bg-[var(--color-paper-muted)]'
                  }`}
                >
                  <div className="flex items-center gap-2 font-serif font-semibold text-[var(--color-ink)]">
                    <span className={`inline-block w-3 h-3 rounded-full border ${difficulty === 'normal' ? 'border-[var(--color-cinnabar)] bg-[var(--color-cinnabar)]' : 'border-[rgba(31,28,24,0.4)]'}`} />
                    常制
                  </div>
                  <p className="text-xs text-[var(--color-ink-soft)] mt-1 leading-relaxed">
                    承平之世，边患缓、仓廪足。得谥"上"可启难制。
                  </p>
                </button>
                <button
                  type="button"
                  disabled={!hardUnlocked}
                  title={!hardUnlocked ? '须于常制下得一上谥，方启难制' : undefined}
                  onClick={() => {
                    if (!hardUnlocked) {
                      playSound('alert');
                      setFormError('难制尚未开启：须于常制下得一上谥，方得起此难制。');
                      return;
                    }
                    playSound('wood');
                    setDifficulty('hard');
                    setFormError('');
                  }}
                  className={`text-left px-4 py-3 border transition-colors ${
                    !hardUnlocked
                      ? 'border-[rgba(31,28,24,0.12)] bg-[var(--color-paper-muted)] opacity-60 cursor-not-allowed'
                      : difficulty === 'hard'
                      ? 'border-[var(--color-cinnabar)] bg-[rgba(168,58,46,0.06)]'
                      : 'border-[rgba(31,28,24,0.2)] hover:bg-[var(--color-paper-muted)]'
                  }`}
                >
                  <div className="flex items-center gap-2 font-serif font-semibold text-[var(--color-ink)]">
                    <span className={`inline-block w-3 h-3 rounded-full border ${difficulty === 'hard' && hardUnlocked ? 'border-[var(--color-cinnabar)] bg-[var(--color-cinnabar)]' : 'border-[rgba(31,28,24,0.4)]'}`} />
                    难制 {!hardUnlocked && <span className="text-[10px] text-[var(--color-ink-muted)] font-normal">（未开启）</span>}
                  </div>
                  <p className="text-xs text-[var(--color-ink-soft)] mt-1 leading-relaxed">
                    {hardUnlocked
                      ? '乱世板荡，三族威胁更深、仓廪更薄。唯此制得谥顶级（武、明、宣、成）。'
                      : '须于常制下得一上谥后开启。'}
                  </p>
                </button>
              </div>
            </div>

            {/* 东宫习政新手剧本：独立演练档，可随时跳过，完成后开启正式新局 */}
            <div className="mb-5">
              <button
                type="button"
                onClick={() => {
                  playSound('wood');
                  setWithScenario((v) => !v);
                }}
                className={`w-full text-left px-4 py-3 border transition-colors ${
                  withScenario
                    ? 'border-[var(--color-cinnabar)] bg-[rgba(168,58,46,0.06)]'
                    : 'border-[rgba(31,28,24,0.2)] hover:bg-[var(--color-paper-muted)]'
                }`}
              >
                <div className="flex items-center gap-2 font-serif font-semibold text-[var(--color-ink)]">
                  <span className={`inline-block w-3.5 h-3.5 border flex items-center justify-center text-[10px] leading-none ${withScenario ? 'border-[var(--color-cinnabar)] bg-[var(--color-cinnabar)] text-white' : 'border-[rgba(31,28,24,0.4)]'}`}>
                    {withScenario ? '✓' : ''}
                  </span>
                  先入东宫习政（约十季）
                </div>
                <p className="text-xs text-[var(--color-ink-soft)] mt-1 leading-relaxed pl-[26px]">
                  演练剧本，可随时跳过，完成后开启正式新局。以储君之身随先帝逐季习政，十季通晓各殿职司与为君之道。
                </p>
              </button>
            </div>

            <div className={`mb-4 text-xs ${formError ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink-muted)]'}`}>
              {formError || '带 * 三项皆必填，各限一至四字；年号不得与历代崇元庙已录入者重复。'}
            </div>

            <div className="flex items-center justify-between gap-4">
              <span className="text-xs text-[var(--color-ink-muted)] flex items-center gap-1.5">
                <BookOpen className="w-4 h-4" />
                御名：{dynastyName || '—'} · {eraName || '—'}元年 · {surname || '萧'}{emperorName || '—'}
              </span>
              <button
                type="submit"
                className="btn-base btn-primary btn-lg"
              >
                {withScenario ? '先入东宫习政 ▸' : '颁诏登基'}
              </button>
            </div>
          </form>
        )}
      </div>

      <footer className="max-w-5xl w-full mx-auto pt-6 text-center text-xs text-[var(--color-ink-muted)] flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
        <span>御衡 · 朝堂均势与帝王理政推演</span>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={() => {
            playSound('wood');
            onOpenSettings('changelog');
          }}
          className="font-mono tabular-nums text-[var(--color-ink-soft)] hover:text-[var(--color-cinnabar)] underline underline-offset-4 transition-colors"
        >
          当前版本 {CURRENT_VERSION}（查看版本历史）
        </button>
      </footer>
    </div>
  );
};
