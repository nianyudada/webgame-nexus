import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  ChevronDown,
  Coins,
  HeartPulse,
  ScrollText,
  Settings,
  Users,
  Wheat,
} from 'lucide-react';
import { formatYear } from '../core/utils/chrono';
import { FACTION_META, getAgeStage, HALL_META } from '../core/data/staticData';
import {
  formatGrain,
  formatSilver,
  isTreasuryDeficit,
  treasuryDeficitAmount,
} from '../core/engine/economyScale';
import { factionStanceTrendText } from '../core/engine/factionStanceTrend';
import { getRebellionTier, REBELLION_TIER_LABEL } from '../core/engine/rebellionResponse';
import { imperialAuthorityLabel } from '../core/engine/powerSystem';
import { FactionId, GameState, HallId } from '../core/types/game';
import { useEscapeClose } from '../hooks/useEscapeClose';
import { playSound } from '../core/utils/sound';
import { ImperialPlaque } from './ImperialPlaque';
import { PalaceEavesBackdrop } from './PalaceEavesBackdrop';
import { TopBar3D } from './topbar3d/TopBar3D';
import knockerMarkImg from '../assets/images/yuheng_knocker_mark.webp';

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
  /** 是否启用 3D 宫殿飞檐与立体御匾（默认 false，使用经典 2D 矢量版） */
  enable3D?: boolean;
}

/** 朝堂五派（与紫宸殿风闻口径一致，仅示定性态势，不露精确势力数值） */
const COURT_FACTION_IDS: FactionId[] = ['qingliu', 'xungui', 'shijia', 'haoqiang', 'eunuch'];

function getFactionFavorLabel(favor: number): string {
  if (favor >= 80) return '感戴圣恩';
  if (favor >= 60) return '恭顺';
  if (favor >= 40) return '观望';
  return '怨望渐生';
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
 * 顶部飞檐斗拱御栏（滚动全程固定）：
 * - 背景与匾额：默认 2D 矢量飞檐与竖式御匾，可在设置切换 3D 宫殿飞檐与立体御匾
 * - 最左：独立「御衡」朱印
 * - 贴匾左翼（浅底宣纸描金）：单行无标「年号 · 季节 · 季度」
 * - 正中：竖式御匾
 * - 贴匾右翼（浅底宣纸描金）：合体「年龄 · 银 · 粮 · 民情」展开条与「待办」入口
 * - 最右：独立深紫檀「设置」入口（下拉含御览备忘与系统设置）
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
  enable3D = false,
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
  const pulsePaperTone =
    state.emperor.health >= 72
      ? 'text-[var(--color-jade)]'
      : state.emperor.health >= 48
      ? 'text-[var(--color-ochre)]'
      : 'text-[var(--color-cinnabar)]';

  const seasonPaperTone =
    state.season === '春'
      ? 'text-[var(--color-jade)]'
      : state.season === '夏'
      ? 'text-[var(--color-cinnabar)]'
      : state.season === '秋'
      ? 'text-[var(--color-ochre)]'
      : 'text-[#2C4766]';

  const isTaxSeason = state.season === '夏' || state.season === '秋';
  const deficit = isTreasuryDeficit(state);
  const rebellionTier = getRebellionTier(state);

  const hasFactionCrisis = COURT_FACTION_IDS.some(
    (fid) => (state.factions[fid]?.crisisStage ?? 0) >= 2,
  );
  const polityHasAlert =
    state.emperor.health < 48 || deficit || rebellionTier === 'critical' || hasFactionCrisis;

  // 浅底宣纸上的民情语义色（顶栏贴匾翼笺与展开面板共用）
  const rebellionPaperTone =
    rebellionTier === 'critical'
      ? 'text-[var(--color-cinnabar)]'
      : rebellionTier === 'boiling'
      ? 'text-[var(--color-ochre)]'
      : rebellionTier === 'unrest'
      ? 'text-[var(--color-ink)]'
      : 'text-[var(--color-jade)]';

  const use3DBackdrop = enable3D && !webglFailed;
  const use3DPlaque = use3DBackdrop && isDesktopLg;

  return (
    <header className="sticky top-0 z-30 px-3 sm:px-4 lg:px-6 pt-3 pb-2 bg-[#221614] border-b border-[rgba(219,175,86,0.38)] shadow-[0_8px_24px_rgba(14,7,5,0.44)]">
      {/* 2D 矢量飞檐（默认）或 3D 宫殿飞檐圆椽、双层斗拱与正中悬匾（WebGL 失效自动降级为 2D） */}
      {use3DBackdrop ? (
        <TopBar3D
          title={hallInfo.title}
          showPlaque={use3DPlaque}
          onWebGLFailed={() => setWebglFailed(true)}
        />
      ) : (
        <PalaceEavesBackdrop />
      )}

      {/* 3D 模式下启用从左向右渐变光影罩层，呼应左侧斜阳向右自然衰减；2D 模式保持原矢量飞檐通透层次 */}
      {use3DBackdrop && (
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 z-[1] bg-gradient-to-r from-[#ffdca0]/[0.08] via-black/[0.12] to-black/50"
        />
      )}

      <div className="relative z-10 flex flex-wrap lg:grid lg:grid-cols-[1fr_auto_1fr] items-center justify-between gap-x-2 gap-y-2 min-h-[62px]">
        {/* 最左：独立「御衡」主徽标（原图精抠青铜兽首衔环与放大御书文字共置于同一框内） */}
        <div className="order-1 lg:justify-self-start flex items-center shrink-0">
          <span className="topbar-logo-seal" aria-label="御衡">
            <img
              src={knockerMarkImg}
              alt=""
              aria-hidden="true"
              className="h-[28px] sm:h-[32px] w-auto object-contain shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.68)]"
            />
            <span className="topbar-logo-title">御衡</span>
          </span>
        </div>

        {/* 正中对称组：嵌套 1fr_auto_1fr 保证左右两翼宣纸条自动取较大者严格等宽，且中央御匾始终严密居中 */}
        <div className="order-3 lg:order-2 w-full lg:w-auto flex flex-wrap lg:grid lg:grid-cols-[1fr_auto_1fr] items-center justify-center gap-2 lg:gap-0 min-w-0">
          {/* 贴匾左翼（浅底宣纸描金，4 格）：待办 · 年号 · 季节 · 季度 */}
          <div
            className={`topbar-wing ${use3DPlaque ? '' : 'lg:-mr-2 lg:pr-1.5'}`}
            aria-label={`待办与纪年：${state.emperor.dynastyName}·${state.emperor.eraName}${formatYear(state.year)}，${state.season}季，第${state.turn}季`}
          >
            <button
              type="button"
              onClick={onOpenTodos}
              title={pendingCount > 0 ? `本季有 ${pendingCount} 项待办事项` : '查看本季案头待办'}
              aria-label={pendingCount > 0 ? `待办事项，${pendingCount} 项待处理` : '待办事项'}
              data-alert={pendingCount > 0 ? 'true' : undefined}
              className="topbar-wing-cell topbar-wing-action-cell"
            >
              <Bell
                className={`w-3.5 h-3.5 shrink-0 ${
                  pendingCount > 0 ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ochre)]'
                }`}
              />
              <span className="font-serif">待办</span>
              {pendingCount > 0 && (
                <span className="px-1.5 py-[1px] text-[11px] font-mono tabular-nums font-semibold leading-none bg-[var(--color-cinnabar)] text-[#FFF8EB]">
                  {pendingCount}
                </span>
              )}
            </button>

            <span aria-hidden="true" className="topbar-wing-divider" />

            <span className="topbar-wing-cell font-serif tracking-wide">
              {state.emperor.dynastyName}·{state.emperor.eraName}{formatYear(state.year)}
            </span>

            <span aria-hidden="true" className="topbar-wing-divider" />

            <span className={`topbar-wing-cell font-serif ${seasonPaperTone}`}>
              {state.season}季
            </span>

            <span aria-hidden="true" className="topbar-wing-divider" />

            <span className="topbar-wing-cell font-mono tabular-nums text-[var(--color-ochre)]">
              第 {state.turn} 季
            </span>
          </div>

          {/* 正中（突出居中竖向悬匾）：桌面端 3D 模式由场景绘制御匾，2D/窄屏/降级渲染 2D 竖匾 */}
          <div className="flex justify-center relative z-20 shrink-0">
            {use3DPlaque ? (
              <div
                title={hallInfo.subtitle ? `${hallInfo.title} · ${hallInfo.subtitle}` : hallInfo.title}
                aria-label={`${hallInfo.title}：${hallInfo.subtitle}`}
                className="w-[124px] h-[64px] shrink-0"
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

          {/* 贴匾右翼（浅底宣纸描金，4 格，与左翼严格等宽）：年龄 · 银 · 粮 · 民情 */}
          <div
            className={`relative flex items-stretch ${use3DPlaque ? '' : 'lg:-ml-2'}`}
            ref={polityRef}
          >
            <button
              type="button"
              onClick={() => {
                playSound('wood');
                setHubOpen(false);
                setPolityOpen((v) => !v);
              }}
              aria-expanded={polityOpen}
              aria-label={`圣寿${state.emperor.age}岁，现银${formatSilver(state.treasury)}，仓粮${formatGrain(state.grain)}，民情${REBELLION_TIER_LABEL[rebellionTier]}，点击展开朝政实况与五派态势`}
              title={polityOpen ? '收起朝政实况' : '点击展开圣寿、国库、仓廪、民情与五派态势'}
              data-active={polityOpen ? 'true' : undefined}
              data-alert={polityHasAlert ? 'true' : undefined}
              className={`topbar-wing topbar-wing-btn flex-1 ${use3DPlaque ? '' : 'lg:pl-1.5'}`}
            >
              <span className="topbar-wing-cell" title={`圣寿 ${state.emperor.age} 岁 · ${stage}（${pulseShort}）`}>
                <HeartPulse className={`w-3.5 h-3.5 shrink-0 ${pulsePaperTone}`} />
                <span className="font-mono tabular-nums">{state.emperor.age}岁</span>
              </span>

              <span aria-hidden="true" className="topbar-wing-divider" />

              <span className="topbar-wing-cell" title={`国库现银：${formatSilver(state.treasury)}`}>
                <Coins
                  className={`w-3.5 h-3.5 shrink-0 ${
                    deficit ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ochre)]'
                  }`}
                />
                <span
                  className={`font-mono tabular-nums ${
                    deficit ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink)]'
                  }`}
                >
                  {formatSilver(state.treasury)}
                </span>
              </span>

              <span aria-hidden="true" className="topbar-wing-divider" />

              <span className="topbar-wing-cell" title={`全国仓廪：${formatGrain(state.grain)}`}>
                <Wheat className="w-3.5 h-3.5 shrink-0 text-[var(--color-jade)]" />
                <span className="font-mono tabular-nums">{formatGrain(state.grain)}</span>
              </span>

              <span aria-hidden="true" className="topbar-wing-divider" />

              <span className="topbar-wing-cell" title={`天下民情：${REBELLION_TIER_LABEL[rebellionTier]}`}>
                <Users className={`w-3.5 h-3.5 shrink-0 ${rebellionPaperTone}`} />
                <span className={`font-serif ${rebellionPaperTone}`}>
                  {REBELLION_TIER_LABEL[rebellionTier]}
                </span>
                <ChevronDown
                  className={`w-3 h-3 shrink-0 text-[var(--color-ochre)] transition-transform duration-150 ${
                    polityOpen ? 'rotate-180 text-[var(--color-cinnabar)]' : ''
                  }`}
                />
              </span>
            </button>

            {/* 向下展开的朝政实况面板（纯实底宣纸，含圣躬、财赋民情与五派态势） */}
            <AnimatePresence>
              {polityOpen && (
                <motion.section
                  initial={{ opacity: 0, y: -8, scale: 0.985 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.985 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  aria-label="朝政实况与五派态势"
                  className="absolute left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-0 xl:left-0 xl:right-auto top-full mt-2 w-[min(94vw,470px)] bg-[var(--color-paper-bright)] border border-[rgba(219,175,86,0.56)] border-t-[3px] border-t-[var(--color-cinnabar)] shadow-[0_24px_52px_rgba(12,9,6,0.44)] overflow-hidden z-50"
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

                  {/* 圣躬脉象条 + 查阅御览本纪入口 */}
                  <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-[rgba(145,114,64,0.18)] bg-[rgba(236,225,203,0.34)]">
                    <div className="flex items-center gap-2 text-xs min-w-0">
                      <HeartPulse className={`w-3.5 h-3.5 shrink-0 ${pulsePaperTone}`} />
                      <span className="text-[var(--color-ink-muted)]">圣寿</span>
                      <span className="font-mono tabular-nums font-semibold text-[var(--color-ink)]">
                        {state.emperor.age} 岁
                      </span>
                      <span aria-hidden="true" className="text-[var(--color-ink-muted)]">·</span>
                      <span className="font-serif text-[var(--color-ink-soft)]">{stage}</span>
                      <span aria-hidden="true" className="text-[var(--color-ink-muted)]">·</span>
                      <span className={`font-serif font-medium ${pulsePaperTone}`}>{pulseShort}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPolityOpen(false);
                        onInspectEmperor();
                      }}
                      className="btn-base btn-secondary btn-sm text-xs shrink-0"
                    >
                      御览本纪
                    </button>
                  </div>

                  {/* 财赋、仓廪、民情、威柄 */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3 px-5 py-4 text-xs">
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
                      <div className={`font-serif text-base font-semibold ${rebellionPaperTone}`}>
                        {REBELLION_TIER_LABEL[rebellionTier]}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="text-xs text-[var(--color-ink-muted)]">朝廷威柄</div>
                      <div className="font-serif text-base font-semibold text-[var(--color-ink)]">
                        {imperialAuthorityLabel(state)}
                      </div>
                    </div>
                  </div>

                  {/* 五派朝堂态势 */}
                  <div className="border-t border-[rgba(145,114,64,0.22)] px-5 py-3.5">
                    <div className="flex items-baseline justify-between gap-2 mb-2">
                      <span className="font-serif text-xs font-bold text-[var(--color-ink)] tracking-wide">
                        五派态势
                      </span>
                    </div>

                    <div className="divide-y divide-[rgba(31,28,24,0.08)]">
                      {COURT_FACTION_IDS.map((fid) => {
                        const faction = state.factions[fid];
                        const meta = FACTION_META[fid];
                        if (!faction) return null;

                        const favorLabel = getFactionFavorLabel(faction.favor ?? 50);
                        const trendLabel = factionStanceTrendText(state, fid);

                        const statusText =
                          faction.crisisStage === 2
                            ? `越警戒线 · ${meta.crisisName}`
                            : faction.crisisStage === 1
                            ? '逼近警戒'
                            : (faction.atrophySeasons ?? 0) > 0
                            ? '日渐式微'
                            : '均衡可控';
                        const statusColor =
                          faction.crisisStage === 2
                            ? 'text-[var(--color-cinnabar)] font-semibold'
                            : faction.crisisStage === 1
                            ? 'text-[var(--color-ochre)] font-medium'
                            : (faction.atrophySeasons ?? 0) > 0
                            ? 'text-[var(--color-ink-muted)]'
                            : 'text-[var(--color-jade)]';

                        return (
                          <div
                            key={fid}
                            className="py-1.5 flex items-baseline justify-between gap-3 text-xs"
                          >
                            <div className="flex items-baseline gap-2 min-w-0">
                              <span className="font-serif font-semibold text-[var(--color-ink)] shrink-0">
                                {meta.name}
                              </span>
                              <span className="text-[11px] text-[var(--color-ink-muted)] truncate">
                                {favorLabel}
                                {trendLabel ? ` · ${trendLabel}` : ''}
                              </span>
                            </div>
                            <span className={`shrink-0 font-serif text-xs ${statusColor}`}>
                              {statusText}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </motion.section>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* 最右：仅留独立「设置」入口（紫檀描金檐牌，展开御览备忘与系统设置） */}
        <div className="order-2 lg:order-3 lg:justify-self-end relative shrink-0" ref={hubRef}>
          <button
            type="button"
            onClick={() => {
              playSound('wood');
              setPolityOpen(false);
              setHubOpen((v) => !v);
            }}
            title="设置与御览备忘"
            aria-label="打开设置"
            aria-expanded={hubOpen}
            data-active={hubOpen ? 'true' : undefined}
            className="topbar-tablet topbar-tablet-btn"
          >
            <span className="topbar-tablet-cell">
              <Settings className="w-3.5 h-3.5 shrink-0 text-[#DBAF56]" />
              <span className="font-serif">设置</span>
              <ChevronDown
                className={`w-3 h-3 shrink-0 text-[#CBB386] transition-transform duration-150 ${
                  hubOpen ? 'rotate-180 text-[#F9E3A6]' : ''
                }`}
              />
            </span>
          </button>

          {hubOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full mt-2 z-50 w-52 border border-[rgba(219,175,86,0.48)] border-t-2 border-t-[#DBAF56] lacquer-dropdown py-1 shadow-[0_16px_36px_rgba(10,7,5,0.52)]"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => openHubItem(onOpenMemoBook)}
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-xs text-[var(--color-ivory)] hover:bg-[rgba(219,175,86,0.14)] transition-colors"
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
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-xs text-[var(--color-ivory)] hover:bg-[rgba(219,175,86,0.14)] transition-colors"
              >
                <Settings className="w-3.5 h-3.5 shrink-0 text-[var(--color-gold)]" />
                <span className="flex-1 font-serif">系统设置</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
