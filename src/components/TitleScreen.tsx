import React, { useState } from 'react';
import { BookOpen, Check, Dices } from 'lucide-react';
import { formatYear } from '../core/utils/chrono';
import { CURRENT_VERSION } from '../core/data/versionHistory';
import { BACKGROUNDS } from '../core/data/portraits';
import { NewDynastyConfig } from '../core/engine/initGame';
import { loadAnnals } from '../core/engine/annals';
import { AUTO_SLOT_ID, listLocalSlots } from '../core/engine/saveSystem';
import { GameState, GameDifficulty } from '../core/types/game';
import { isHardModeUnlocked } from '../core/engine/difficulty';
import { SettingsTab } from './SettingsModal';
import { playSound } from '../core/utils/sound';
import mainLogoUrl from '../assets/images/yuheng_main_logo_1798297744017.jpg';

interface TitleScreenProps {
  /** withScenario：是否先走「东宫习政」新手剧本演练档 */
  onStartNew: (config: NewDynastyConfig, withScenario: boolean) => void;
  onLoadState: (state: GameState) => void;
  onOpenSettings: (tab?: SettingsTab) => void;
}

/** 首次新档默认勾选东宫习政；看过一次后默认关闭（仍可手动勾选） */
const SCENARIO_SEEN_KEY = 'yuheng_scenario_seen';

const DYNASTY_PRESETS = [
  '大靖', '大宁', '大周', '大盛', '大景', '大雍', '大齐', '大梁',
  '大楚', '大唐', '大明', '大宋', '大陈', '大晋', '大魏', '大昭',
  '大乾', '大承', '大熙', '大衡', '大兴', '大瑞', '大康', '大德',
];

const ERA_PRESETS = [
  '景衡', '永泰', '贞观', '开元', '元丰', '咸平', '景佑', '庆历',
  '嘉佑', '熙宁', '宣和', '建炎', '绍兴', '乾道', '淳熙', '永乐',
  '宣德', '弘治', '嘉靖', '隆庆', '万历', '昭宁', '景明', '太和',
  '元熙', '承平', '延和', '天顺', '政和', '宝庆', '兴元', '咸宁',
];

const SURNAME_PRESETS = [
  '萧', '李', '赵', '朱', '刘', '杨', '陈', '周',
  '高', '石', '郭', '柴', '曹', '孙', '裴', '谢',
  '王', '司马', '宇文', '慕容',
];

const EMPEROR_NAME_PRESETS = [
  '承昭', '元佑', '景玄', '文衡', '允恭', '弘毅', '宣明', '恒远',
  '世渊', '延昭', '宗焕', '守谦', '敬渊', '启明', '怀仁', '克明',
  '崇德', '继光', '明允', '睿泽', '清晏', '钦明', '德厚', '允执',
  '秉衡', '玄湛', '元祯', '景熙', '承乾', '修远', '宏业', '嘉佑',
];

function pickDistinctRandom(pool: string[], current: string, exclude: Set<string> = new Set()): string {
  const candidates = pool.filter((item) => item !== current && !exclude.has(item));
  const list = candidates.length > 0 ? candidates : pool.filter((item) => !exclude.has(item));
  const fallback = list.length > 0 ? list : pool;
  return fallback[Math.floor(Math.random() * fallback.length)];
}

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

  const rollDynasty = () => {
    playSound('wood');
    setDynastyName((cur) => pickDistinctRandom(DYNASTY_PRESETS, cur.trim()));
    setFormError('');
  };

  const rollEra = () => {
    playSound('wood');
    const usedEras = new Set(loadAnnals().map((a) => a.eraName.trim()));
    setEraName((cur) => pickDistinctRandom(ERA_PRESETS, cur.trim(), usedEras));
    setFormError('');
  };

  const rollSurname = () => {
    playSound('wood');
    setSurname((cur) => pickDistinctRandom(SURNAME_PRESETS, cur.trim()));
    setFormError('');
  };

  const rollEmperorName = () => {
    playSound('wood');
    setEmperorName((cur) => pickDistinctRandom(EMPEROR_NAME_PRESETS, cur.trim()));
    setFormError('');
  };

  const rollAllFields = () => {
    playSound('wood');
    const usedEras = new Set(loadAnnals().map((a) => a.eraName.trim()));
    setDynastyName((cur) => pickDistinctRandom(DYNASTY_PRESETS, cur.trim()));
    setEraName((cur) => pickDistinctRandom(ERA_PRESETS, cur.trim(), usedEras));
    setSurname((cur) => pickDistinctRandom(SURNAME_PRESETS, cur.trim()));
    setEmperorName((cur) => pickDistinctRandom(EMPEROR_NAME_PRESETS, cur.trim()));
    setFormError('');
  };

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
    <div className="relative min-h-screen overflow-hidden bg-[#1B1510] flex flex-col justify-between px-4 sm:px-6 py-6 sm:py-9">
      {/* 全幅宫阙画卷背景与纯净暗角罩层（图片上不叠加任何底纹） */}
      <img
        src={BACKGROUNDS.palace}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="pointer-events-none select-none fixed inset-0 w-full h-full object-cover object-center opacity-65 scale-[1.02]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_90%_75%_at_50%_24%,rgba(22,16,12,0.34)_0%,rgba(18,13,10,0.68)_66%,rgba(14,10,8,0.82)_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-3 sm:inset-5 border border-[rgba(200,162,90,0.24)]"
      />

      <div className="relative z-10 max-w-[1380px] w-full mx-auto flex-1 flex flex-col justify-center">
        {mode === 'cover' ? (
          <div className="w-full grid grid-cols-1 lg:grid-cols-[minmax(0,340px)_minmax(300px,1fr)_minmax(0,340px)] xl:grid-cols-[minmax(0,370px)_minmax(340px,1fr)_minmax(0,370px)] items-center gap-8 lg:gap-6 xl:gap-10 py-3 sm:py-5">
            {/* 左侧辅助信息：朝政要旨（无背景框，暗调柔字退隐于宫阙画卷之上） */}
            <aside
              aria-label="朝政要旨"
              className="title-side-column title-enter-delay-2 order-2 lg:order-1 text-left px-1 sm:px-2"
            >
              <div className="flex items-center gap-2.5 text-[11px] font-serif tracking-[0.22em] text-[#B8A382]/80 pb-2.5 mb-4 border-b border-[rgba(200,162,90,0.18)]">
                <span>朝堂博弈策略推演</span>
                <span aria-hidden="true" className="h-px flex-1 bg-gradient-to-r from-[rgba(200,162,90,0.22)] to-transparent" />
              </div>

              <p className="text-xs text-[#AEA08B]/85 leading-relaxed font-serif mb-5">
                官职为棋，派系为势。一纸任免，搅动朝堂沉浮；一纸奏疏，藏尽人心立场。
              </p>

              <dl className="space-y-4">
                <div>
                  <dt className="font-serif text-[13px] font-semibold tracking-[0.08em] text-[#C8B596]/90 mb-1">
                    五派制衡 · 暗流潜涌
                  </dt>
                  <dd className="text-xs text-[#9E907C]/85 leading-relaxed">
                    清流、勋贵、世家、豪强、宦官，五股力量相互角力牵制；皇权总揽其上。一派逾矩，危机自生。
                  </dd>
                </div>
                <div>
                  <dt className="font-serif text-[13px] font-semibold tracking-[0.08em] text-[#C8B596]/90 mb-1">
                    治及州府 · 双轨巡察
                  </dt>
                  <dd className="text-xs text-[#9E907C]/85 leading-relaxed">
                    疆域分七道，统二十五府州军、百余县堡。县政仰仗道府举荐驳查；亦遣御史、中使密访，勘核地方虚实。
                  </dd>
                </div>
                <div>
                  <dt className="font-serif text-[13px] font-semibold tracking-[0.08em] text-[#C8B596]/90 mb-1">
                    三军分权 · 边烽长燃
                  </dt>
                  <dd className="text-xs text-[#9E907C]/85 leading-relaxed">
                    调兵权、统兵权两相分离，边地文武互制。北狄西戎南蛮寇边，战事历季不休；战后可施以羁縻、改道、改土归流，安靖疆土。
                  </dd>
                </div>
                <div>
                  <dt className="font-serif text-[13px] font-semibold tracking-[0.08em] text-[#C8B596]/90 mb-1">
                    七维谥法 · 三议定谥
                  </dt>
                  <dd className="text-xs text-[#9E907C]/85 leading-relaxed">
                    自少年登基，至暮年归终。大行之后，礼部初拟、翰林驳议、门下核定，敲定谥号、庙号，载入国史。
                  </dd>
                </div>
              </dl>
            </aside>

            {/* 正中视觉主轴：大徽标 + 御衡大字 + 纵向三项大作主菜单 */}
            <main className="order-1 lg:order-2 w-full max-w-md mx-auto flex flex-col items-center text-center py-2 sm:py-4">
              {/* 居中大主徽标：朱门青铜铺首衔环 */}
              <div className="title-logo-frame title-enter mb-6 sm:mb-7">
                <img
                  src={mainLogoUrl}
                  alt="御衡主徽标"
                  referrerPolicy="no-referrer"
                  className="block w-36 h-36 sm:w-44 sm:h-44 md:w-48 md:h-48 object-cover select-none"
                />
              </div>

              {/* 游戏主名与弱化副题 */}
              <div className="title-enter-delay-1 flex flex-col items-center">
                <div className="flex items-center justify-center gap-4 sm:gap-5">
                  <span
                    aria-hidden="true"
                    className="w-10 sm:w-14 h-px bg-gradient-to-r from-transparent via-[rgba(229,198,130,0.58)] to-[rgba(229,198,130,0.82)]"
                  />
                  <h1 className="title-main-heading text-5xl sm:text-6xl md:text-[68px] leading-none tracking-[0.28em] pl-[0.28em]">
                    御衡
                  </h1>
                  <span
                    aria-hidden="true"
                    className="w-10 sm:w-14 h-px bg-gradient-to-l from-transparent via-[rgba(229,198,130,0.58)] to-[rgba(229,198,130,0.82)]"
                  />
                </div>

                <p className="mt-3.5 text-xs sm:text-[13px] font-serif tracking-[0.26em] pl-[0.26em] text-[#E6D8BE]/70">
                  官职为棋 · 派系为势
                </p>
              </div>

              {/* 居中纵向三项主菜单 */}
              <nav
                aria-label="主菜单"
                className="title-enter-delay-2 mt-9 sm:mt-11 w-full max-w-[272px] sm:max-w-[296px] flex flex-col gap-3.5"
              >
                <button
                  type="button"
                  onClick={() => {
                    playSound('page');
                    setMode('setup');
                  }}
                  className="title-menu-btn title-menu-btn-primary"
                >
                  <span className="flex items-center justify-center gap-3.5 font-display text-lg sm:text-[20px] tracking-[0.26em] pl-[0.26em]">
                    <span aria-hidden="true" className="title-menu-ornament title-menu-ornament-left">◆</span>
                    <span>新启帝业</span>
                    <span aria-hidden="true" className="title-menu-ornament title-menu-ornament-right">◆</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (quickResume) {
                      onLoadState(quickResume.state);
                    } else {
                      playSound('wood');
                      onOpenSettings('saves');
                    }
                  }}
                  className="title-menu-btn title-menu-btn-secondary"
                >
                  <span className="flex items-center justify-center gap-3.5 font-display text-lg sm:text-[19px] tracking-[0.26em] pl-[0.26em]">
                    <span aria-hidden="true" className="title-menu-ornament title-menu-ornament-left">◆</span>
                    <span>前朝旧档</span>
                    <span aria-hidden="true" className="title-menu-ornament title-menu-ornament-right">◆</span>
                  </span>
                  <span className="text-[11px] font-sans tracking-[0.06em] text-[#D8C5A2]/68">
                    {quickResume
                      ? `${quickResume.summary.dynastyName} · ${quickResume.summary.eraName}${formatYear(quickResume.summary.year)}${quickResume.summary.season}`
                      : '暂无本地存档 · 点击管理导入'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    playSound('wood');
                    onOpenSettings('general');
                  }}
                  className="title-menu-btn title-menu-btn-secondary"
                >
                  <span className="flex items-center justify-center gap-3.5 font-display text-lg sm:text-[19px] tracking-[0.26em] pl-[0.26em]">
                    <span aria-hidden="true" className="title-menu-ornament title-menu-ornament-left">◆</span>
                    <span>典制设置</span>
                    <span aria-hidden="true" className="title-menu-ornament title-menu-ornament-right">◆</span>
                  </span>
                </button>
              </nav>
            </main>

            {/* 右侧辅助信息：宫城十殿图录（无背景框，暗调柔字退隐于宫阙画卷之上） */}
            <aside
              aria-label="宫城十殿"
              className="title-side-column title-enter-delay-2 order-3 text-left px-1 sm:px-2"
            >
              <div className="flex items-center gap-2.5 text-[11px] font-serif tracking-[0.22em] text-[#B8A382]/80 pb-2.5 mb-3.5 border-b border-[rgba(200,162,90,0.18)]">
                <span>宫城十殿 · 一殿一事</span>
                <span aria-hidden="true" className="h-px flex-1 bg-gradient-to-r from-[rgba(200,162,90,0.22)] to-transparent" />
              </div>

              <ul className="space-y-2 text-xs text-[#9E907C]/85">
                <li className="pb-1.5 border-b border-[rgba(200,162,90,0.1)]"><span className="font-serif font-semibold text-[#C8B596]/90">宣政殿</span><span className="mx-1.5 text-[#C8A25A]/35">｜</span>正衙临朝：军国大事，廷议朝会</li>
                <li className="pb-1.5 border-b border-[rgba(200,162,90,0.1)]"><span className="font-serif font-semibold text-[#C8B596]/90">紫宸殿</span><span className="mx-1.5 text-[#C8A25A]/35">｜</span>内廷独断：批阅奏章，臣僚奏对</li>
                <li className="pb-1.5 border-b border-[rgba(200,162,90,0.1)]"><span className="font-serif font-semibold text-[#C8B596]/90">清宁殿</span><span className="mx-1.5 text-[#C8A25A]/35">｜</span>燕居内闱：诊视安和，教养皇嗣</li>
                <li className="pb-1.5 border-b border-[rgba(200,162,90,0.1)]"><span className="font-serif font-semibold text-[#C8B596]/90">崇元庙</span><span className="mx-1.5 text-[#C8A25A]/35">｜</span>奉祀先祖：岁时致祭，评定功过</li>
                <li className="pb-1.5 border-b border-[rgba(200,162,90,0.1)]"><span className="font-serif font-semibold text-[#C8B596]/90">司农寺</span><span className="mx-1.5 text-[#C8A25A]/35">｜</span>东掌钱粮：税漕仓储，稽核簿账</li>
                <li className="pb-1.5 border-b border-[rgba(200,162,90,0.1)]"><span className="font-serif font-semibold text-[#C8B596]/90">崇文殿</span><span className="mx-1.5 text-[#C8A25A]/35">｜</span>东掌文礼：科举抡才，刊书修史</li>
                <li className="pb-1.5 border-b border-[rgba(200,162,90,0.1)]"><span className="font-serif font-semibold text-[#C8B596]/90">宗正寺</span><span className="mx-1.5 text-[#C8A25A]/35">｜</span>东掌宗籍：玉牒修谱，册储婚封</li>
                <li className="pb-1.5 border-b border-[rgba(200,162,90,0.1)]"><span className="font-serif font-semibold text-[#C8B596]/90">澄闻殿</span><span className="mx-1.5 text-[#C8A25A]/35">｜</span>西掌考绩：外官述职，询对考校</li>
                <li className="pb-1.5 border-b border-[rgba(200,162,90,0.1)]"><span className="font-serif font-semibold text-[#C8B596]/90">枢密院</span><span className="mx-1.5 text-[#C8A25A]/35">｜</span>西掌兵事：调兵核饷，筹策边防</li>
                <li><span className="font-serif font-semibold text-[#C8B596]/90">皇城司</span><span className="mx-1.5 text-[#C8A25A]/35">｜</span>西掌侦缉：宫禁宿卫，察侦秘情</li>
              </ul>

              <p className="mt-4 pt-2.5 border-t border-[rgba(200,162,90,0.14)] text-[11px] text-[#9E907C]/70">
                支持本地多槽自动保存 · 支持 JSON 文件与存档码互导
              </p>
            </aside>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="max-w-2xl w-full mx-auto bg-[#FFFDF9] border border-[rgba(200,162,90,0.58)] border-t-[3px] border-t-[var(--color-cinnabar)] shadow-[0_28px_72px_rgba(0,0,0,0.58)] overflow-hidden"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-8 py-5 border-b border-[rgba(154,122,68,0.28)] panel-header-brocade">
              <div>
                <h2 className="font-serif text-2xl font-bold text-[var(--color-ink)]">登基大典 · 拟定国号年号</h2>
                <p className="text-xs text-[var(--color-ink-muted)] mt-1">
                  二十岁承继祖业，宗室皆随国姓
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={rollAllFields}
                  className="btn-base btn-secondary btn-sm"
                >
                  <Dices className="w-3.5 h-3.5 text-[var(--color-ochre)]" />
                  全部随机
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playSound('page');
                    setMode('cover');
                  }}
                  className="btn-base btn-secondary btn-sm"
                >
                  返回扉页
                </button>
              </div>
            </div>

            <div className="p-5 sm:p-8 md:p-9 bg-[#FFFDF9]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 mb-6">
                <div>
                  <label
                    htmlFor="setup-dynasty-name"
                    className="block text-sm font-serif font-semibold text-[var(--color-ink)] mb-1.5"
                  >
                    国号 <span className="text-[var(--color-cinnabar)]">*</span>
                  </label>
                  <div className="flex items-stretch">
                    <input
                      id="setup-dynasty-name"
                      type="text"
                      maxLength={4}
                      value={dynastyName}
                      onChange={(e) => { setDynastyName(e.target.value); setFormError(''); }}
                      className="flex-1 min-w-0 px-3.5 py-2.5 bg-[var(--color-paper)] border border-[rgba(138,108,62,0.36)] border-r-0 text-sm text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-cinnabar)]"
                      placeholder="如：大靖、大宁"
                    />
                    <button
                      type="button"
                      onClick={rollDynasty}
                      title="随机拟定国号"
                      aria-label="随机拟定国号"
                      className="btn-base btn-secondary px-3 shrink-0 border-[rgba(138,108,62,0.36)] text-xs text-[var(--color-ochre)] hover:text-[var(--color-cinnabar)]"
                    >
                      <Dices className="w-3.5 h-3.5" />
                      随机
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="setup-era-name"
                    className="block text-sm font-serif font-semibold text-[var(--color-ink)] mb-1.5"
                  >
                    年号 <span className="text-[var(--color-cinnabar)]">*</span>
                  </label>
                  <div className="flex items-stretch">
                    <input
                      id="setup-era-name"
                      type="text"
                      maxLength={4}
                      value={eraName}
                      onChange={(e) => { setEraName(e.target.value); setFormError(''); }}
                      className="flex-1 min-w-0 px-3.5 py-2.5 bg-[var(--color-paper)] border border-[rgba(138,108,62,0.36)] border-r-0 text-sm text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-cinnabar)]"
                      placeholder="如：景衡、永泰"
                    />
                    <button
                      type="button"
                      onClick={rollEra}
                      title="随机拟定年号（自动避开历代已用）"
                      aria-label="随机拟定年号"
                      className="btn-base btn-secondary px-3 shrink-0 border-[rgba(138,108,62,0.36)] text-xs text-[var(--color-ochre)] hover:text-[var(--color-cinnabar)]"
                    >
                      <Dices className="w-3.5 h-3.5" />
                      随机
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="setup-surname"
                    className="block text-sm font-serif font-semibold text-[var(--color-ink)] mb-1.5"
                  >
                    国姓（宗室同姓）
                  </label>
                  <div className="flex items-stretch">
                    <input
                      id="setup-surname"
                      type="text"
                      maxLength={2}
                      value={surname}
                      onChange={(e) => setSurname(e.target.value)}
                      className="flex-1 min-w-0 px-3.5 py-2.5 bg-[var(--color-paper)] border border-[rgba(138,108,62,0.36)] border-r-0 text-sm text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-cinnabar)]"
                      placeholder="如：萧、李、赵"
                    />
                    <button
                      type="button"
                      onClick={rollSurname}
                      title="随机拟定国姓"
                      aria-label="随机拟定国姓"
                      className="btn-base btn-secondary px-3 shrink-0 border-[rgba(138,108,62,0.36)] text-xs text-[var(--color-ochre)] hover:text-[var(--color-cinnabar)]"
                    >
                      <Dices className="w-3.5 h-3.5" />
                      随机
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="setup-emperor-name"
                    className="block text-sm font-serif font-semibold text-[var(--color-ink)] mb-1.5"
                  >
                    帝王名讳 <span className="text-[var(--color-cinnabar)]">*</span>
                  </label>
                  <div className="flex items-stretch">
                    <input
                      id="setup-emperor-name"
                      type="text"
                      maxLength={4}
                      value={emperorName}
                      onChange={(e) => { setEmperorName(e.target.value); setFormError(''); }}
                      className="flex-1 min-w-0 px-3.5 py-2.5 bg-[var(--color-paper)] border border-[rgba(138,108,62,0.36)] border-r-0 text-sm text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-cinnabar)]"
                      placeholder="如：承昭、元佑"
                    />
                    <button
                      type="button"
                      onClick={rollEmperorName}
                      title="随机拟定帝王名讳"
                      aria-label="随机拟定帝王名讳"
                      className="btn-base btn-secondary px-3 shrink-0 border-[rgba(138,108,62,0.36)] text-xs text-[var(--color-ochre)] hover:text-[var(--color-cinnabar)]"
                    >
                      <Dices className="w-3.5 h-3.5" />
                      随机
                    </button>
                  </div>
                </div>
              </div>

              <div className="mb-5">
                <span id="setup-difficulty-label" className="block text-sm font-serif font-semibold text-[var(--color-ink)] mb-2">治世难度</span>
                <div
                  role="radiogroup"
                  aria-labelledby="setup-difficulty-label"
                  className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={difficulty === 'normal'}
                    onClick={() => {
                      playSound('wood');
                      setDifficulty('normal');
                      setFormError('');
                    }}
                    className={`group text-left px-4 py-3 border transition-colors ${
                      difficulty === 'normal'
                        ? 'border-[var(--color-cinnabar)] bg-[#FCF3F0]'
                        : 'border-[rgba(138,108,62,0.32)] bg-[#FFFFFF] hover:border-[rgba(161,42,43,0.45)] hover:bg-[#F7F1E4]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 font-serif font-semibold text-[var(--color-ink)] leading-snug">
                      <span
                        aria-hidden="true"
                        className={`inline-flex items-center justify-center w-4 h-4 rounded-full border shrink-0 transition-colors ${
                          difficulty === 'normal'
                            ? 'border-[var(--color-cinnabar)] bg-white'
                            : 'border-[rgba(92,76,54,0.48)] bg-white group-hover:border-[rgba(161,42,43,0.65)]'
                        }`}
                      >
                        {difficulty === 'normal' && (
                          <span className="w-2 h-2 rounded-full bg-[var(--color-cinnabar)]" />
                        )}
                      </span>
                      <span>常制</span>
                    </div>
                    <p className="text-xs text-[var(--color-ink-soft)] mt-1 leading-relaxed pl-[26px]">
                      承平之世，边患缓、仓廪足。得谥"上"可启难制。
                    </p>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={difficulty === 'hard' && hardUnlocked}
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
                    className={`group text-left px-4 py-3 border transition-colors ${
                      !hardUnlocked
                        ? 'border-[rgba(138,108,62,0.2)] bg-[#EFEAE0] text-[#8F8576] cursor-not-allowed'
                        : difficulty === 'hard'
                        ? 'border-[var(--color-cinnabar)] bg-[#FCF3F0]'
                        : 'border-[rgba(138,108,62,0.32)] bg-[#FFFFFF] hover:border-[rgba(161,42,43,0.45)] hover:bg-[#F7F1E4]'
                    }`}
                  >
                    <div className={`flex items-center gap-2.5 font-serif font-semibold leading-snug ${!hardUnlocked ? 'text-[#766B5B]' : 'text-[var(--color-ink)]'}`}>
                      <span
                        aria-hidden="true"
                        className={`inline-flex items-center justify-center w-4 h-4 rounded-full border shrink-0 transition-colors ${
                          !hardUnlocked
                            ? 'border-[rgba(118,107,91,0.36)] bg-[#E7E1D5]'
                            : difficulty === 'hard'
                            ? 'border-[var(--color-cinnabar)] bg-white'
                            : 'border-[rgba(92,76,54,0.48)] bg-white group-hover:border-[rgba(161,42,43,0.65)]'
                        }`}
                      >
                        {difficulty === 'hard' && hardUnlocked && (
                          <span className="w-2 h-2 rounded-full bg-[var(--color-cinnabar)]" />
                        )}
                      </span>
                      <span>
                        难制 {!hardUnlocked && <span className="text-[11px] text-[var(--color-ink-muted)] font-normal">（未开启）</span>}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--color-ink-soft)] mt-1 leading-relaxed pl-[26px]">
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
                  role="checkbox"
                  aria-checked={withScenario}
                  onClick={() => {
                    playSound('wood');
                    setWithScenario((v) => !v);
                  }}
                  className={`group w-full text-left px-4 py-3 border transition-colors ${
                    withScenario
                      ? 'border-[var(--color-cinnabar)] bg-[#FCF3F0]'
                      : 'border-[rgba(138,108,62,0.32)] bg-[#FFFFFF] hover:border-[rgba(161,42,43,0.45)] hover:bg-[#F7F1E4]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 font-serif font-semibold text-[var(--color-ink)] leading-snug">
                    <span
                      aria-hidden="true"
                      className={`inline-flex items-center justify-center w-4 h-4 border shrink-0 transition-colors ${
                        withScenario
                          ? 'border-[var(--color-cinnabar)] bg-[var(--color-cinnabar)] text-white'
                          : 'border-[rgba(92,76,54,0.48)] bg-white group-hover:border-[rgba(161,42,43,0.65)]'
                      }`}
                    >
                      {withScenario && <Check className="w-3 h-3" strokeWidth={3} />}
                    </span>
                    <span>先入东宫习政（约十季）</span>
                  </div>
                  <p className="text-xs text-[var(--color-ink-soft)] mt-1 leading-relaxed pl-[26px]">
                    演练剧本，可随时跳过，完成后开启正式新局。以储君之身随先帝逐季习政，十季通晓各殿职司与为君之道。
                  </p>
                </button>
              </div>

              <div className={`mb-5 text-xs ${formError ? 'text-[var(--color-cinnabar)] font-medium' : 'text-[var(--color-ink-muted)]'}`}>
                {formError || '带 * 三项皆必填，各限一至四字；年号不得与历代崇元庙已录入者重复。'}
              </div>

              <div className="pt-4 border-t border-[rgba(145,114,64,0.24)] flex flex-wrap items-center justify-between gap-4">
                <span className="text-xs text-[var(--color-ink-soft)] font-serif flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-[var(--color-ochre)]" />
                  御名：{dynastyName || '—'} · {eraName || '—'}元年 · {surname || '萧'}{emperorName || '—'}
                </span>
                <button
                  type="submit"
                  className="btn-base btn-primary btn-lg"
                >
                  {withScenario ? '先入东宫习政 ▸' : '颁诏登基'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>

      <footer className="relative z-10 max-w-5xl w-full mx-auto pt-4 text-center text-[11px] tracking-[0.08em] text-[#CFC1A8]/55 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1">
        <span className="font-serif">御衡 · 朝堂均势与帝王理政推演</span>
        <span aria-hidden="true" className="text-[var(--color-gold)]/35">·</span>
        <button
          type="button"
          onClick={() => {
            playSound('wood');
            onOpenSettings('changelog');
          }}
          className="font-mono tabular-nums text-[#CFC1A8]/65 hover:text-[var(--color-gold-bright)] transition-colors"
        >
          {CURRENT_VERSION} 更新日志
        </button>
      </footer>
    </div>
  );
};
