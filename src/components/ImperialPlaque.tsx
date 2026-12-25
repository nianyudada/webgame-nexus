import React, { useId } from 'react';
import { HallId } from '../core/types/game';

interface ImperialPlaqueProps {
  activeHall: HallId;
  title: string;
  subtitle?: string;
}

/**
 * 宫殿五块拼装竖式华带斗匾（WebGL 降级 / 窄屏矢量版，参照太和殿 / 隆宗门竖向牌匾样式）：
 * - 外框：上华盖展翼板、下云托板、左/右华带垂足板 4 块斜拼围合
 * - 匾心：石青群青蓝漆底配细金内框与竖向居中排列阿里妈妈东方大楷贴金大字
 */
export const ImperialPlaque: React.FC<ImperialPlaqueProps> = ({
  activeHall,
  title,
  subtitle,
}) => {
  const uid = useId().replace(/:/g, '');
  const frameGoldId = `plaqueFrameGold-${uid}`;
  const glyphGoldId = `plaqueGlyphGold-${uid}`;
  const railTopId = `plaqueRailTop-${uid}`;
  const railBottomId = `plaqueRailBottom-${uid}`;
  const railSideId = `plaqueRailSide-${uid}`;
  const boardBlueId = `plaqueBoardBlue-${uid}`;

  const chars = Array.from(title);
  const charCount = Math.max(1, chars.length);
  // 中央竖式匾心（x: 34..94, y: 26..118，中心 (64, 72)）竖向均布
  const step = charCount <= 2 ? 32 : charCount === 3 ? 26 : charCount === 4 ? 20.5 : Math.min(18, 78 / charCount);
  const fontSize = charCount <= 2 ? 25 : charCount === 3 ? 23 : charCount === 4 ? 18.5 : Math.max(13, step * 0.86);
  const startY = 72 - ((charCount - 1) * step) / 2;

  return (
    <div
      key={activeHall}
      title={subtitle ? `${title} · ${subtitle}` : title}
      className="imperial-plaque-wrap relative w-[86px] h-[108px] sm:w-[96px] sm:h-[120px] select-none shrink-0"
    >
      <span className="sr-only">{title}</span>
      <svg
        viewBox="0 0 128 160"
        fill="none"
        role="img"
        aria-label={title}
        className="block w-full h-full pointer-events-none"
      >
        <defs>
          <linearGradient id={frameGoldId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFF2C8" />
            <stop offset="50%" stopColor="#DBAF56" />
            <stop offset="100%" stopColor="#946820" />
          </linearGradient>

          <linearGradient id={glyphGoldId} x1="0" y1="0" x2="0.4" y2="1">
            <stop offset="0%" stopColor="#FFFDF0" />
            <stop offset="30%" stopColor="#FCE49A" />
            <stop offset="72%" stopColor="#DDA842" />
            <stop offset="100%" stopColor="#A06E1A" />
          </linearGradient>

          <linearGradient id={railTopId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#AA2724" />
            <stop offset="100%" stopColor="#6B1312" />
          </linearGradient>
          <linearGradient id={railBottomId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#BA302B" />
            <stop offset="100%" stopColor="#771615" />
          </linearGradient>
          <linearGradient id={railSideId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#701312" />
            <stop offset="50%" stopColor="#A62522" />
            <stop offset="100%" stopColor="#590E0E" />
          </linearGradient>

          <linearGradient id={boardBlueId} x1="0" y1="0" x2="0.2" y2="1">
            <stop offset="0%" stopColor="#1E4C9F" />
            <stop offset="52%" stopColor="#143578" />
            <stop offset="100%" stopColor="#0B204E" />
          </linearGradient>
        </defs>

        {/* 左/右下延双云垂足 */}
        <path
          d="M21 124 H37 V145 C37 152 33 156 29 156 C24 156 21 151 21 144 Z"
          fill={`url(#${railSideId})`}
          stroke={`url(#${frameGoldId})`}
          strokeWidth="1.6"
        />
        <path
          d="M91 124 H107 V144 C107 151 104 156 99 156 C95 156 91 152 91 145 Z"
          fill={`url(#${railSideId})`}
          stroke={`url(#${frameGoldId})`}
          strokeWidth="1.6"
        />

        {/* 块 2：上华盖云翼板 */}
        <path
          d="M18 16 C8 15 4 10 8 6 C12 2 22 4 28 9 C36 4 46 6 52 9 C58 3 70 3 76 9 C82 6 92 4 100 9 C106 4 116 2 120 6 C124 10 120 15 110 16 L94 26 H34 Z"
          fill={`url(#${railTopId})`}
          stroke={`url(#${frameGoldId})`}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />

        {/* 块 3：下雕云托板 */}
        <path
          d="M34 118 H94 L106 130 C98 135 88 134 82 129 C75 137 53 137 46 129 C40 134 30 135 22 130 Z"
          fill={`url(#${railBottomId})`}
          stroke={`url(#${frameGoldId})`}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />

        {/* 块 4：左华带板 */}
        <path
          d="M22 14 L34 26 V118 L22 130 C16 124 17 112 21 104 C12 92 12 52 21 40 C17 32 16 20 22 14 Z"
          fill={`url(#${railSideId})`}
          stroke={`url(#${frameGoldId})`}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />

        {/* 块 5：右华带板 */}
        <path
          d="M106 14 L94 26 V118 L106 130 C112 124 111 112 107 104 C116 92 116 52 107 40 C111 32 112 20 106 14 Z"
          fill={`url(#${railSideId})`}
          stroke={`url(#${frameGoldId})`}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />

        {/* 四角鎏金斜拼榫梁 */}
        <g stroke="#FCE8AC" strokeWidth="2.1" strokeLinecap="round">
          <line x1="21" y1="14" x2="34" y2="26" />
          <line x1="107" y1="14" x2="94" y2="26" />
          <line x1="21" y1="130" x2="34" y2="118" />
          <line x1="107" y1="130" x2="94" y2="118" />
        </g>

        {/* 块 1：深凹石青蓝底匾心 */}
        <rect
          x="34"
          y="26"
          width="60"
          height="92"
          fill={`url(#${boardBlueId})`}
          stroke={`url(#${frameGoldId})`}
          strokeWidth="1.8"
        />
        <line x1="35" y1="27.5" x2="93" y2="27.5" stroke="#060E20" strokeOpacity="0.65" strokeWidth="2" />
        <line x1="35.5" y1="27" x2="35.5" y2="117" stroke="#060E20" strokeOpacity="0.45" strokeWidth="1.6" />

        {/* 竖排阿里妈妈东方大楷贴金匾字 */}
        <g
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={fontSize}
          fontWeight={400}
          style={{ fontFamily: 'var(--font-display)', fontSynthesisWeight: 'none' }}
        >
          {chars.map((ch, idx) => (
            <text
              key={`shadow-${idx}`}
              x="65"
              y={(startY + idx * step + 1.4).toFixed(2)}
              fill="#050B1C"
              fillOpacity="0.82"
            >
              {ch}
            </text>
          ))}
          {chars.map((ch, idx) => (
            <text
              key={`glyph-${idx}`}
              x="64"
              y={(startY + idx * step).toFixed(2)}
              fill={`url(#${glyphGoldId})`}
              stroke="#684816"
              strokeOpacity="0.48"
              strokeWidth="0.45"
              paintOrder="stroke"
            >
              {ch}
            </text>
          ))}
        </g>
      </svg>
    </div>
  );
};
