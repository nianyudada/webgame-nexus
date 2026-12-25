import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  ChevronDown,
  Coins,
  HeartPulse,
  ScrollText,
  Settings,
  Wheat,
} from 'lucide-react';
import { formatYear } from '../core/utils/chrono';
import { getAgeStage, HALL_META } from '../core/data/staticData';
import {
  formatGrain,
  formatSilver,
  isTreasuryDeficit,
  treasuryDeficitAmount,
} from '../core/engine/economyScale';
import { getRebellionTier, REBELLION_TIER_LABEL } from '../core/engine/rebellionResponse';
import { imperialAuthorityLabel } from '../core/engine/powerSystem';
import { GameState, HallId } from '../core/types/game';
import { useEscapeClose } from '../hooks/useEscapeClose';
import { playSound } from '../core/utils/sound';
import { ImperialPlaque } from './ImperialPlaque';
import { PalaceEavesBackdrop } from './PalaceEavesBackdrop';
import { TopBar3D } from './topbar3d/TopBar3D';

interface TopBarProps {
  state: GameState;
  activeHall: HallId;
  activeSubViewLabel?: string;
  pendingCount: number;
  onInspectEmperor: () => void;
  onOpenTodos: () => void;
  onOpenSettings: () => void;
  onOpenMemoBook: () => void;
  memoCount: number;
}

/**
 * 各殿顶栏居中御匾抬头与职责摘要
 */
const HALL_HEADER_INFO: Record<HallId, { title: string; subtitle: string }> = {
  home: {
    title: '大内宫城',
    subtitle: HALL_META.home.summary,
  },
  xuanzheng: {
    title: '宣政殿',
    subtitle: '正衙临朝 · 军国大事面议：谥号 · 立后 · 战争 · 灾异，朝臣在侧以备咨询',
  },
  zichen: {
    title: '紫宸殿',
    subtitle: '内廷独断 · 无外臣无起居注：常折密奏 · 密折核查 · 单独召见 · 先帝遗诏',
  },
  shumi: {
    title: '枢密院',
    subtitle: '调兵与统兵分离 · 三军粮饷体系 · 边境武职限勋贵 · 跨季北伐西征与南蛮平叛',
  },
  dasinong: {
    title: '司农寺',
    subtitle: '常平仓储 · 钱粮承办 · 按道穿透百县实收 · 清丈编审、水利拨付、赈济与流民招抚',
  },
  chengwen: {
    title: '澄闻殿',
    subtitle: '西列·考问地方 · 一问一答，不设朝会；问出疑点转紫宸殿遣使核查',
  },
  huangchengsi: {
    title: '皇城司',
    subtitle: '西列·宫禁缉察 · 掌宫城宿卫、官员卷宗；宿卫三职与缉察之任分权，不得合于一人',
  },
  zongzheng: {
    title: '宗正寺',
    subtitle: '皇家玉牒谱系 · 皇子十六成年立储封王 · 皇女十四及笄赐婚联姻 · 宗室俸禄核定',
  },
  wenhua: {
    title: '崇文殿',
    subtitle: '科举取士 · 刊书修史兴学 · 礼乐典仪 · 起居注与辅臣佞臣录',
  },
  yuqin: {
    title: '清宁殿',
    subtitle: '太医院圣体脉案 · 后宫起居与皇嗣诞育',
  },
  zongmiao: {
    title: '崇元庙',
    subtitle: '列祖本纪 · 先帝谥号 · 岁时祭祀（三年一祭，安宗社、固皇权）',
  },
};

function useIsDesktopLg(): boolean {
  const [isLg, setIsLg] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true,
  );
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsLg(e.matches);
    setIsLg(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return isLg;
}

/**
 * 顶部 3D 飞檐斗拱御栏（滚动全程固定）：
 * - 背景与匾额：Three.js 3D 宫殿飞檐圆椽、双层立体斗拱与四拼雕云泥金御匾（WebGL 失效自动回退矢量版）
 * - 左（永固）：御衡朱印、朝代年号季名、第几季与圣寿脉象（点击直达御览本纪）
 * - 中（突出居中悬匾）：正中 3D 御匾（窄屏自动回退 2D 匾额以对齐换行）
 * - 右（紧邻匾额右侧）：双行宣纸白卷「政况」（点击向下展开朝政实况） + 最右「待办」与「中枢」下拉
 */
export const TopBar: React.FC<TopBarProps> = ({
  state,
  activeHall,
  pendingCount,
  onInspectEmperor,
  onOpenTodos,
  onOpenSettings,
  onOpenMemoBook,
  memoCount,
}) => {
  const [hubOpen, setHubOpen] = useState(false);
  const [polityOpen, setPolityOpen] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  const hubRef = useRef<HTMLDivElement>(null);
  const polityRef = useRef<HTMLDivElement>(null);
  const isDesktopLg = useIsDesktopLg();

  useEscapeClose(() => setHubOpen(false), hubOpen);
  useEscapeClose(() => setPolityOpen(false), polityOpen);

  useEffect(() => {
    if (!hubOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (hubRef.current && !hubRef.current.contains(e.target as Node)) setHubOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [hubOpen]);

  useEffect(() => {
    if (!polityOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (polityRef.current && !polityRef.current.contains(e.target as Node)) setPolityOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [polityOpen]);

  const openHubItem = (action: () => void) => {
    setHubOpen(false);
    action();
  };

  const hallInfo = HALL_HEADER_INFO[activeHall];

  const stage = getAgeStage(state.emperor.age);
  const pulseShort =
    state.emperor.health >= 72
      ? '脉象康泰'
      : state.emperor.health >= 48
      ? '微有劳损'
      : '龙体告急';
  const pulseTone =
    state.emperor.health >= 72
      ? 'text-[#8EC0AC]'
      : state.emperor.health >= 48
      ? 'text-[#D6B882]'
      : 'text-[#DC8A8A]';

  const isTaxSeason = state.season === '夏' || state.season === '秋';
  const deficit = isTreasuryDeficit(state);
  const rebellionTier = getRebellionTier(state);
  const rebellionTone =
    rebellionTier === 'critical'
      ? 'text-[var(--color-cinnabar)]'
      : rebellionTier === 'boiling'
      ? 'text-[var(--color-ochre)]'
      : rebellionTier === 'unrest'
      ? 'text-[var(--color-ink)]'
      : 'text-[var(--color-jade)]';

  const use3DPlaque = !webglFailed && isDesktopLg;

  return (
    <header className="sticky top-0 z-30 px-4 lg:px-6 pt-3 pb-2 bg-[#221614] border-b border-[rgba(206,182,134,0.34)] shadow-[0_8px_24px_rgba(14,7,5,0.4)]">
      {/* 3D 宫殿飞檐圆椽、双层斗拱与正中悬匾（WebGL 失效自动降级为矢量飞檐） */}
      {!webglFailed ? (
        <TopBar3D
          title={hallInfo.title}
          showPlaque={use3DPlaque}
          onWebGLFailed={() => setWebglFailed(true)}
        />
      ) : (
        <PalaceEavesBackdrop />
      )}

      {/* 两侧柔暗遮罩，压暗左右檐下文字底景而不遮挡正中 3D 御匾 */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 z-[1] bg-gradient-to-r from-black/55 via-black/15 to-black/55"
      />

      <div className="relative z-10 flex flex-wrap lg:grid lg:grid-cols-[1fr_auto_1fr] items-center justify-between gap-x-3 gap-y-2 min-h-[62px]">
        {/* 左（永固）：御衡朱印、朝代年号季名、季次与圣寿脉象 */}
        <div className="order-1 lg:justify-self-start flex items-center gap-2 min-w-0 whitespace-nowrap drop-shadow-[0_1px_3px_rgba(16,8,6,0.9)]">
          <span className="seal-stamp-imperial px-2 py-1 text-xs font-bold leading-none select-none shrink-0">
            御衡
          </span>
          <span className="font-serif font-bold text-[14px] sm:text-[15px] tracking-wide text-[#F7F2E8] shrink-0">
            {state.emperor.dynastyName}·{state.emperor.eraName}{formatYear(state.year)}{state.season}
          </span>
          <span aria-hidden="true" className="text-[#CEB37A]/65 text-[10px] shrink-0">
            ◆
          </span>
          <span className="font-mono tabular-nums text-xs sm:text-[13px] font-medium text-[#E2CDA0] shrink-0">
            第 {state.turn} 季
          </span>
          <span aria-hidden="true" className="text-[var(--color-gold)]/50 shrink-0 hidden sm:inline">
            ·
          </span>
          <button
            type="button"
            onClick={onInspectEmperor}
            title={`圣寿 ${state.emperor.age} 岁 · ${stage}（${pulseShort}），点击查阅御览本纪`}
            className="hidden sm:inline-flex items-center gap-1.5 px-2 py-1 border border-[rgba(212,188,140,0.28)] bg-[rgba(24,14,12,0.72)] hover:border-[rgba(212,188,140,0.58)] hover:bg-[rgba(38,22,19,0.88)] text-xs text-[var(--color-ivory-muted)] hover:text-[#F7F2E8] transition-colors shrink-0"
          >
            <HeartPulse className={`w-3.5 h-3.5 shrink-0 ${pulseTone}`} />
            <span className="font-mono tabular-nums font-medium text-[#F7F2E8]">
              圣寿 {state.emperor.age} 岁
            </span>
            <span className="hidden 2xl:inline text-[#DDD0BA]">· {stage}</span>
            <span className={`hidden 2xl:inline font-medium ${pulseTone}`}>· {pulseShort}</span>
          </button>
        </div>

        {/* 中（突出居中竖向悬匾）：桌面端由 3D 场景绘制御匾，此处保留精准居中占位与无障碍提示；窄屏/降级渲染 2D 竖匾 */}
        <div className="order-3 lg:order-2 w-full lg:w-auto flex justify-center lg:justify-self-center min-w-0">
          {use3DPlaque ? (
            <div
              title={hallInfo.subtitle ? `${hallInfo.title} · ${hallInfo.subtitle}` : hallInfo.title}
              aria-label={`${hallInfo.title}：${hallInfo.subtitle}`}
              className="w-[132px] h-[64px] shrink-0"
            >
              <span className="sr-only">{hallInfo.title}</span>
            </div>
          ) : (
            <div className="lg:-mb-12 lg:-mt-1">
              <ImperialPlaque
                activeHall={activeHall}
                title={hallInfo.title}
                subtitle={hallInfo.subtitle}
              />
            </div>
          )}
        </div>

        {/* 右：紧邻匾额右侧的「政况」双行宣纸白卷 + 最右「待办」与「中枢」 */}
        <div className="order-2 lg:order-3 w-full lg:w-auto flex items-center justify-end lg:justify-between gap-2.5 min-w-0">
          {/* 政况白卷（桌面端紧贴匾额右侧；点击向下展开朝政实况） */}
          <div className="relative shrink-0" ref={polityRef}>
            <button
              type="button"
              onClick={() => {
                playSound('wood');
                setHubOpen(false);
                setPolityOpen((v) => !v);
              }}
              aria-expanded={polityOpen}
              aria-label={`朝政政况：现银${formatSilver(state.treasury)}，仓粮${formatGrain(state.grain)}，民情${REBELLION_TIER_LABEL[rebellionTier]}，点击展开详情`}
              title={polityOpen ? '收起朝政实况' : '点击向下展开国库、仓廪、民情与朝廷威柄详情'}
              className="group relative flex flex-col items-stretch text-left transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
            >
              {/* 上卷轴杆与鎏金轴头 */}
              <span aria-hidden="true" className="relative flex items-center -mx-1 h-[4px]">
                <span className="w-1.5 h-[5px] bg-[#CFA75A] shrink-0" />
                <span className="flex-1 h-[4px] bg-[#3B261B]" />
                <span className="w-1.5 h-[5px] bg-[#CFA75A] shrink-0" />
              </span>

              {/* 白色宣纸卷身（双行排布） */}
              <span
                className={`px-2 xl:px-2.5 py-1 flex flex-col gap-0.5 border-x transition-colors shadow-[0_6px_16px_rgba(12,6,4,0.42)] ${
                  polityOpen
                    ? 'bg-gradient-to-b from-[#FFFDF7] to-[#EDE2C8] border-[#9E2A2B]'
                    : 'bg-gradient-to-b from-[#FAF6EC] via-[#F2EBDC] to-[#E7DCC5] border-[#BFA36F] group-hover:from-[#FFFDF8] group-hover:to-[#EFE4CC]'
                }`}
              >
                <span className="flex items-center gap-1.5 whitespace-nowrap leading-none">
                  <Coins
                    className={`w-3 h-3 shrink-0 ${
                      deficit ? 'text-[var(--color-cinnabar)]' : 'text-[#9A6324]'
                    }`}
                  />
                  <span
                    className={`font-mono tabular-nums text-[12px] font-bold leading-none ${
                      deficit ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink)]'
                    }`}
                  >
                    {formatSilver(state.treasury)}
                  </span>
                  <span aria-hidden="true" className="w-px h-2.5 bg-[rgba(122,96,56,0.32)] shrink-0" />
                  <Wheat className="w-3 h-3 shrink-0 text-[var(--color-jade)]" />
                  <span className="font-mono tabular-nums text-[12px] font-bold leading-none text-[var(--color-ink)]">
                    {formatGrain(state.grain)}
                  </span>
                </span>

                <span className="flex items-center justify-between gap-1.5 whitespace-nowrap leading-none pt-0.5 border-t border-[rgba(128,100,58,0.18)]">
                  <span className="inline-flex items-center gap-1">
                    <span
                      aria-hidden="true"
                      className="px-1 py-[1px] text-[9px] font-serif font-bold leading-none bg-[var(--color-cinnabar)] text-[#FFF9F0]"
                    >
                      政
                    </span>
                    <span className="hidden xl:inline text-[11px] font-serif text-[var(--color-ink-muted)] leading-none">
                      民情
                    </span>
                    <span className={`font-serif text-[11px] font-bold leading-none ${rebellionTone}`}>
                      {REBELLION_TIER_LABEL[rebellionTier]}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-serif text-[var(--color-ink-muted)]">
                    <span className="hidden xl:inline">{polityOpen ? '收卷' : '详览'}</span>
                    <ChevronDown
                      className={`w-3 h-3 shrink-0 text-[#8E6F38] transition-transform duration-150 ${
                        polityOpen ? 'rotate-180 text-[var(--color-cinnabar)]' : ''
                      }`}
                    />
                  </span>
                </span>
              </span>

              {/* 下卷轴杆与鎏金轴头 */}
              <span aria-hidden="true" className="relative flex items-center -mx-1 h-[4px]">
                <span className="w-1.5 h-[5px] bg-[#CFA75A] shrink-0" />
                <span className="flex-1 h-[4px] bg-[#3B261B]" />
                <span className="w-1.5 h-[5px] bg-[#CFA75A] shrink-0" />
              </span>
            </button>

            {/* 向下展开的朝政实况面板（纯实底宣纸，不叠加 backdrop-filter） */}
            <AnimatePresence>
              {polityOpen && (
                <motion.section
                  initial={{ opacity: 0, y: -8, scale: 0.985 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.985 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  aria-label="朝政数值详情"
                  className="absolute left-0 lg:left-auto lg:right-0 xl:left-0 xl:right-auto top-full mt-2 w-[min(92vw,440px)] bg-[var(--color-paper-bright)] border border-[rgba(154,118,62,0.52)] border-t-[3px] border-t-[var(--color-cinnabar)] shadow-[0_24px_52px_rgba(12,9,6,0.42)] overflow-hidden z-50"
                >
                  <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-[rgba(145,114,64,0.26)] bg-gradient-to-b from-[#F5EEDD] to-[#ECE1CB]">
                    <div className="flex items-center gap-2 text-sm text-[var(--color-ink)]">
                      <span className="plaque-font font-bold text-base">朝政实况</span>
                      <span aria-hidden="true" className="text-[var(--color-ink-muted)]">·</span>
                      <span className="font-serif text-[var(--color-ink-soft)]">
                        {state.emperor.dynastyName}·{state.emperor.eraName}{formatYear(state.year)}{state.season}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPolityOpen(false)}
                      className="btn-base btn-ghost btn-sm text-xs"
                    >
                      收起
                      <ChevronDown className="w-4 h-4 rotate-180" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3 p-5 text-xs">
                    <div className="space-y-1">
                      <div className="text-xs text-[var(--color-ink-muted)]">国库现银</div>
                      <div className={`font-mono tabular-nums text-base font-semibold ${deficit ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink)]'}`}>
                        {formatSilver(state.treasury)}
                      </div>
                      {deficit ? (
                        <div className="font-mono tabular-nums text-xs text-[var(--color-cinnabar)]">
                          亏空 {formatSilver(treasuryDeficitAmount(state))}
                        </div>
                      ) : (
                        <div className="text-xs text-[var(--color-ink-muted)]">收支尚平</div>
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="text-xs text-[var(--color-ink-muted)]">全国仓廪</div>
                      <div className="font-mono tabular-nums text-base font-semibold text-[var(--color-ink)]">
                        {formatGrain(state.grain)}
                      </div>
                      <div className={`text-xs ${isTaxSeason ? 'text-[var(--color-jade)]' : 'text-[var(--color-ink-muted)]'}`}>
                        {isTaxSeason ? '本季征田赋' : '冬春无田赋'}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="text-xs text-[var(--color-ink-muted)]">天下民情</div>
                      <div className={`font-serif text-base font-semibold ${rebellionTone}`} title="民情仅示档位，不公开叛乱压力数值">
                        {REBELLION_TIER_LABEL[rebellionTier]}
                      </div>
                      <div className="text-xs text-[var(--color-ink-muted)]">仅示档位</div>
                    </div>

                    <div className="space-y-1">
                      <div className="text-xs text-[var(--color-ink-muted)]">朝廷威柄</div>
                      <div className="font-serif text-base font-semibold text-[var(--color-ink)]" title="朝廷威柄以档位示人">
                        {imperialAuthorityLabel(state)}
                      </div>
                      <div className="text-xs text-[var(--color-ink-muted)]">仅示档位</div>
                    </div>
                  </div>
                </motion.section>
              )}
            </AnimatePresence>
          </div>

          {/* 最右：圣寿（窄屏）、待办、中枢 */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onInspectEmperor}
              title={`圣寿 ${state.emperor.age} 岁 · ${stage}（${pulseShort}），点击查阅御览本纪`}
              aria-label={`圣寿 ${state.emperor.age} 岁，查阅御览本纪`}
              className="sm:hidden btn-base btn-hud btn-md px-2"
            >
              <HeartPulse className={`w-3.5 h-3.5 shrink-0 ${pulseTone}`} />
              <span className="font-mono tabular-nums text-xs">{state.emperor.age}岁</span>
            </button>

            <button
              type="button"
              onClick={onOpenTodos}
              title={pendingCount > 0 ? `本季有 ${pendingCount} 项待办事项` : '查看本季案头待办'}
              aria-label={pendingCount > 0 ? `待办事项，${pendingCount} 项待处理` : '待办事项'}
              className={`btn-base btn-hud btn-md ${
                pendingCount > 0 ? 'border-[rgba(226,112,112,0.65)]' : ''
              }`}
            >
              <Bell
                className={`w-3.5 h-3.5 shrink-0 ${
                  pendingCount > 0 ? 'text-[#F28482]' : 'text-[var(--color-gold)]'
                }`}
              />
              <span className="font-serif">待办</span>
              {pendingCount > 0 && (
                <span className="px-1.5 py-0.5 text-[11px] font-mono tabular-nums font-semibold leading-none bg-[var(--color-cinnabar)] text-[#FFF9F0] border border-[rgba(226,194,126,0.45)]">
                  {pendingCount}
                </span>
              )}
            </button>

            <div className="relative" ref={hubRef}>
              <button
                type="button"
                onClick={() => {
                  playSound('wood');
                  setPolityOpen(false);
                  setHubOpen((v) => !v);
                }}
                title="中枢：御览备忘与系统设置"
                aria-label="打开中枢"
                aria-expanded={hubOpen}
                className={`btn-base btn-hud btn-md ${
                  hubOpen ? 'border-[var(--color-gold-bright)]' : ''
                }`}
              >
                <Settings className="w-3.5 h-3.5 shrink-0 text-[var(--color-gold)]" />
                <span className="font-serif">中枢</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 text-[var(--color-ivory-muted)] transition-transform duration-150 ${
                    hubOpen ? 'rotate-180 text-[var(--color-gold-bright)]' : ''
                  }`}
                />
              </button>

              {hubOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full mt-2 z-50 w-52 border border-[rgba(200,162,90,0.45)] border-t-2 border-t-[var(--color-gold)] lacquer-dropdown py-1 shadow-[0_16px_36px_rgba(10,7,5,0.48)]"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => openHubItem(onOpenMemoBook)}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-xs text-[var(--color-ivory)] hover:bg-[rgba(200,162,90,0.14)] transition-colors"
                  >
                    <ScrollText className="w-3.5 h-3.5 shrink-0 text-[var(--color-gold)]" />
                    <span className="flex-1 font-serif">御览备忘</span>
                    {memoCount > 0 && (
                      <span className="font-mono tabular-nums text-[10px] text-[var(--color-gold-bright)]">{memoCount}</span>
                    )}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => openHubItem(onOpenSettings)}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-xs text-[var(--color-ivory)] hover:bg-[rgba(200,162,90,0.14)] transition-colors"
                  >
                    <Settings className="w-3.5 h-3.5 shrink-0 text-[var(--color-gold)]" />
                    <span className="flex-1 font-serif">系统设置</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
