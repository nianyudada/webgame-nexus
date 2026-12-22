import React, { useEffect, useRef, useState } from 'react';
import { Bell, ChevronDown, HeartPulse, ScrollText, Settings } from 'lucide-react';
import { formatYear } from '../core/utils/chrono';
import { getAgeStage, HALL_META } from '../core/data/staticData';
import { GameState, HallId } from '../core/types/game';
import { useEscapeClose } from '../hooks/useEscapeClose';
import { playSound } from '../core/utils/sound';
import { ImperialPlaque } from './ImperialPlaque';
import { PalaceEavesBackdrop } from './PalaceEavesBackdrop';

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

/**
 * 顶部飞檐斗拱三段合璧御栏（滚动全程固定）：
 * - 背景：纯矢量中式古建飞檐青绿圆椽、彩绘椽头与层叠斗拱额枋
 * - 左（永固）：御衡朱印、朝代年号季名、第几季与圣寿脉象（点击直达御览本纪）
 * - 中（突出居中悬匾）：中式四拼雕云泥金御匾（悬于飞檐斗拱之间）
 * - 右（永固）：「待办」入口与「中枢」下拉（御览备忘 / 系统设置）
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
  const hubRef = useRef<HTMLDivElement>(null);
  useEscapeClose(() => setHubOpen(false), hubOpen);

  useEffect(() => {
    if (!hubOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (hubRef.current && !hubRef.current.contains(e.target as Node)) setHubOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [hubOpen]);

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

  return (
    <header className="sticky top-0 z-30 px-4 lg:px-7 pt-4 pb-1.5 bg-[#221614] border-b border-[rgba(206,182,134,0.38)] shadow-[0_8px_24px_rgba(14,7,5,0.4)]">
      {/* 矢量中式宫殿飞檐圆椽与斗拱额枋背景 */}
      <PalaceEavesBackdrop />

      {/* 匾额及前景栏位后方的半透明黑色遮罩，压暗飞檐背景以突出正中御匾与左右文字 */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 z-[1] bg-black/40"
      />

      <div className="relative z-10 flex flex-wrap lg:grid lg:grid-cols-[1fr_auto_1fr] items-center justify-between gap-x-4 gap-y-2">
        {/* 左（永固）：御衡朱印、朝代年号季名、季次与圣寿脉象 */}
        <div className="order-1 lg:justify-self-start flex items-center gap-2 sm:gap-2.5 min-w-0 whitespace-nowrap drop-shadow-[0_1px_3px_rgba(16,8,6,0.9)]">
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
            className="hidden sm:inline-flex items-center gap-1.5 px-2 py-1 border border-[rgba(212,188,140,0.26)] bg-[rgba(24,14,12,0.52)] hover:border-[rgba(212,188,140,0.56)] hover:bg-[rgba(38,22,19,0.72)] text-xs text-[var(--color-ivory-muted)] hover:text-[#F7F2E8] transition-colors shrink-0"
          >
            <HeartPulse className={`w-3.5 h-3.5 shrink-0 ${pulseTone}`} />
            <span className="font-mono tabular-nums font-medium text-[#F7F2E8]">
              圣寿 {state.emperor.age} 岁
            </span>
            <span className="hidden 2xl:inline text-[#DDD0BA]">· {stage}</span>
            <span className={`hidden 2xl:inline font-medium ${pulseTone}`}>· {pulseShort}</span>
          </button>
        </div>

        {/* 中（突出居中悬匾）：中式四拼雕云泥金御匾（悬于飞檐斗拱之间） */}
        <div className="order-3 lg:order-2 w-full lg:w-auto flex justify-center lg:justify-self-center min-w-0 lg:-mb-4 lg:-mt-1.5">
          <ImperialPlaque
            activeHall={activeHall}
            title={hallInfo.title}
            subtitle={hallInfo.subtitle}
          />
        </div>

        {/* 右（永固）：待办入口 + 中枢下拉 */}
        <div className="order-2 lg:order-3 lg:justify-self-end flex items-center gap-2 shrink-0">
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
    </header>
  );
};
