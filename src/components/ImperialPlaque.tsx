import React, { useId } from 'react';
import { HallId } from '../core/types/game';

interface ImperialPlaqueProps {
  activeHall: HallId;
  title: string;
  subtitle?: string;
}

/**
 * 宫殿四拼华带横匾（低饱和古石青蓝底 + 定制书法矢量路径贴金字）：
 * - 外框：上、下、左、右 4 块如意云头雕花板 45° 斜拼榫合
 * - 匾心：低饱和古石青（黛蓝）漆面底板配细金内框
 * - 匾字：全十一殿定制书法图片亚像素抠取的纯矢量 SVG 路径，覆以鎏金渐变与浮雕沉影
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
  const boardGlowId = `plaqueBoardGlow-${uid}`;

  const chars = Array.from(title);
  const charCount = Math.max(1, chars.length);
  // 在中央匾心内框（x: 35.5..200.5, y: 19.5..56.5, 中心 (118, 38)）内按字数均布居中，规避跨浏览器 letter-spacing 偏移
  const step = charCount <= 3 ? 35 : charCount === 4 ? 32 : Math.min(32, 134 / charCount);
  const fontSize = charCount <= 3 ? 27.5 : charCount === 4 ? 25.5 : Math.min(25, step * 0.82);
  const startX = 118 - ((charCount - 1) * step) / 2;

  return (
    <div
      key={activeHall}
      title={subtitle ? `${title} · ${subtitle}` : title}
      className="imperial-plaque-wrap relative w-[196px] h-[63px] sm:w-[224px] sm:h-[72px] select-none shrink-0"
    >
      <span className="sr-only">{title}</span>
      {/* 整体纯矢量宫殿御匾（含四拼华带雕框、低饱和古石青匾心、矢量书法贴金大字） */}
      <svg
        viewBox="0 0 236 76"
        fill="none"
        role="img"
        aria-label={title}
        className="block w-full h-full pointer-events-none"
      >
        <defs>
          {/* 外框古雅淡鎏金线条渐变 */}
          <linearGradient id={frameGoldId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F0E4C4" />
            <stop offset="48%" stopColor="#CEB277" />
            <stop offset="100%" stopColor="#8E723F" />
          </linearGradient>

          {/* 书法贴金御书渐变（古香槟金→暖哑金→沉古铜金） */}
          <linearGradient id={glyphGoldId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F6EBD0" />
            <stop offset="38%" stopColor="#DFC686" />
            <stop offset="76%" stopColor="#BF9F5C" />
            <stop offset="100%" stopColor="#9A7B40" />
          </linearGradient>

          {/* 4 块雕花板陈旧紫檀暗红漆面 */}
          <linearGradient id={railTopId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#632927" />
            <stop offset="100%" stopColor="#411C1B" />
          </linearGradient>
          <linearGradient id={railBottomId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4C1F1E" />
            <stop offset="100%" stopColor="#321515" />
          </linearGradient>
          <linearGradient id={railSideId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#3E1919" />
            <stop offset="50%" stopColor="#5D2625" />
            <stop offset="100%" stopColor="#3E1919" />
          </linearGradient>

          {/* 匾心低饱和古石青（沉静灰黛蓝）漆面底板 */}
          <linearGradient id={boardBlueId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2F3F50" />
            <stop offset="48%" stopColor="#253342" />
            <stop offset="100%" stopColor="#1B2530" />
          </linearGradient>

          {/* 匾心内凹沉静光影与微弱釉面柔光 */}
          <radialGradient id={boardGlowId} cx="50%" cy="32%" r="64%">
            <stop offset="0%" stopColor="#5A6F85" stopOpacity="0.2" />
            <stop offset="62%" stopColor="#253342" stopOpacity="0" />
            <stop offset="100%" stopColor="#0C1219" stopOpacity="0.46" />
          </radialGradient>
        </defs>

        {/* ========== 构件 1：上雕花华盖板（四角斜接） ========== */}
        <g>
          <path
            d="M14 5 C20 1.5 29 2 35 5.5 C46 1.8 60 2.2 70 6 C84 2 102 1.2 118 1.2 C134 1.2 152 2 166 6 C176 2.2 190 1.8 201 5.5 C207 2 216 1.5 222 5 L204 16 H32 Z"
            fill={`url(#${railTopId})`}
            stroke={`url(#${frameGoldId})`}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M35 9.5 C47 6.2 60 6.8 72 9.8 C88 6.2 103 5.2 118 5.2 C133 5.2 148 6.2 164 9.8 C176 6.8 189 6.2 201 9.5"
            stroke={`url(#${frameGoldId})`}
            strokeWidth="1.05"
            strokeLinecap="round"
            strokeOpacity="0.88"
          />
          <circle cx="118" cy="8.6" r="1.8" fill={`url(#${frameGoldId})`} />
          <circle cx="72" cy="9.4" r="1.2" fill={`url(#${frameGoldId})`} />
          <circle cx="164" cy="9.4" r="1.2" fill={`url(#${frameGoldId})`} />
        </g>

        {/* ========== 构件 2：下雕花托板（四角斜接 + 云脚） ========== */}
        <g>
          <path
            d="M32 60 H204 L222 71 C216 74.5 207 74 201 70.5 C190 74.2 176 73.8 166 70 C152 74 134 74.8 118 74.8 C102 74.8 84 74 70 70 C60 73.8 46 74.2 35 70.5 C29 74 20 74.5 14 71 Z"
            fill={`url(#${railBottomId})`}
            stroke={`url(#${frameGoldId})`}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M35 66.5 C47 69.8 60 69.2 72 66.2 C88 69.8 103 70.8 118 70.8 C133 70.8 148 69.8 164 66.2 C176 69.2 189 69.8 201 66.5"
            stroke={`url(#${frameGoldId})`}
            strokeWidth="1.05"
            strokeLinecap="round"
            strokeOpacity="0.88"
          />
          <circle cx="118" cy="67.4" r="1.8" fill={`url(#${frameGoldId})`} />
          <circle cx="72" cy="66.6" r="1.2" fill={`url(#${frameGoldId})`} />
          <circle cx="164" cy="66.6" r="1.2" fill={`url(#${frameGoldId})`} />
        </g>

        {/* ========== 构件 3：左雕花华带板（上下斜接） ========== */}
        <g>
          <path
            d="M14 5 L32 16 V60 L14 71 C7.5 68.5 5 62.5 8.5 57 C3 52.5 3 44.5 8 40 C3 35.5 3 27.5 8.5 23 C5 17.5 7.5 11.5 14 5 Z"
            fill={`url(#${railSideId})`}
            stroke={`url(#${frameGoldId})`}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M25.5 20 C19 20.5 15 23.8 14 28 C10.8 29.6 9.5 33.5 10.8 38 C9.5 42.5 10.8 46.4 14 48 C15 52.2 19 55.5 25.5 56"
            stroke={`url(#${frameGoldId})`}
            strokeWidth="1.15"
            strokeLinecap="round"
            strokeOpacity="0.9"
          />
          <path
            d="M23 27.5 C19 29.8 17.5 33.5 17.5 38 C17.5 42.5 19 46.2 23 48.5"
            stroke={`url(#${frameGoldId})`}
            strokeWidth="1"
            strokeLinecap="round"
            strokeOpacity="0.78"
          />
          <circle cx="14" cy="38" r="1.7" fill={`url(#${frameGoldId})`} />
        </g>

        {/* ========== 构件 4：右雕花华带板（上下斜接，与左对称） ========== */}
        <g>
          <path
            d="M222 5 L204 16 V60 L222 71 C228.5 68.5 231 62.5 227.5 57 C233 52.5 233 44.5 228 40 C233 35.5 233 27.5 227.5 23 C231 17.5 228.5 11.5 222 5 Z"
            fill={`url(#${railSideId})`}
            stroke={`url(#${frameGoldId})`}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M210.5 20 C217 20.5 221 23.8 222 28 C225.2 29.6 226.5 33.5 225.2 38 C226.5 42.5 225.2 46.4 222 48 C221 52.2 217 55.5 210.5 56"
            stroke={`url(#${frameGoldId})`}
            strokeWidth="1.15"
            strokeLinecap="round"
            strokeOpacity="0.9"
          />
          <path
            d="M213 27.5 C217 29.8 218.5 33.5 218.5 38 C218.5 42.5 217 46.2 213 48.5"
            stroke={`url(#${frameGoldId})`}
            strokeWidth="1"
            strokeLinecap="round"
            strokeOpacity="0.78"
          />
          <circle cx="222" cy="38" r="1.7" fill={`url(#${frameGoldId})`} />
        </g>

        {/* ========== 四角鎏金斜拼榫缝 ========== */}
        <g stroke="#FCE8AC" strokeWidth="1.45" strokeLinecap="round" strokeOpacity="0.92">
          <line x1="15.5" y1="6" x2="32" y2="16" />
          <line x1="220.5" y1="6" x2="204" y2="16" />
          <line x1="15.5" y1="70" x2="32" y2="60" />
          <line x1="220.5" y1="70" x2="204" y2="60" />
        </g>

        {/* ========== 中央匾心（低饱和古石青蓝底 + 沉雕细金内框） ========== */}
        <rect
          x="32"
          y="16"
          width="172"
          height="44"
          fill={`url(#${boardBlueId})`}
          stroke={`url(#${frameGoldId})`}
          strokeWidth="1.5"
        />
        <rect
          x="32"
          y="16"
          width="172"
          height="44"
          fill={`url(#${boardGlowId})`}
        />
        {/* 匾心上沿内陷微阴影，增强木框与匾心的层次景深 */}
        <line x1="33" y1="17.2" x2="203" y2="17.2" stroke="#080F18" strokeOpacity="0.58" strokeWidth="1.4" />
        <rect
          x="35.5"
          y="19.5"
          width="165"
          height="37"
          stroke="#DCBA6E"
          strokeOpacity="0.34"
          strokeWidth="0.8"
        />

        {/* ========== 阿里妈妈东方大楷贴金匾字（鎏金浮雕质感 + 底层沉影） ========== */}
        <g
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={fontSize}
          fontWeight={400}
          style={{ fontFamily: 'var(--font-display)', fontSynthesisWeight: 'none' }}
        >
          {/* 浮雕底层沉影（模拟贴金木刻大字凸起投影） */}
          {chars.map((ch, idx) => (
            <text
              key={`shadow-${idx}`}
              x={(startX + idx * step + 0.7).toFixed(2)}
              y="39.4"
              fill="#08101A"
              fillOpacity="0.82"
            >
              {ch}
            </text>
          ))}
          {/* 主体鎏金渐变大楷字 */}
          {chars.map((ch, idx) => (
            <text
              key={`glyph-${idx}`}
              x={(startX + idx * step).toFixed(2)}
              y="38.3"
              fill={`url(#${glyphGoldId})`}
              stroke="#5A421D"
              strokeOpacity="0.32"
              strokeWidth="0.35"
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
