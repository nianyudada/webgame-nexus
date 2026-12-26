import React, { useId } from 'react';
import { HallId } from '../core/types/game';

interface ImperialPlaqueProps {
  activeHall: HallId;
  title: string;
  subtitle?: string;
}

const FOOT_LEFT_D = 'M21 124 H37 V145 C37 152 33 156 29 156 C24 156 21 151 21 144 Z';
const FOOT_RIGHT_D = 'M91 124 H107 V144 C107 151 104 156 99 156 C95 156 91 152 91 145 Z';
const TOP_CANOPY_D =
  'M18 16 C8 15 4 10 8 6 C12 2 22 4 28 9 C36 4 46 6 52 9 C58 3 70 3 76 9 C82 6 92 4 100 9 C106 4 116 2 120 6 C124 10 120 15 110 16 L94 26 H34 Z';
const BOTTOM_BASE_D =
  'M34 118 H94 L106 130 C98 135 88 134 82 129 C75 137 53 137 46 129 C40 134 30 135 22 130 Z';
const SIDE_LEFT_D =
  'M22 14 L34 26 V118 L22 130 C16 124 17 112 21 104 C12 92 12 52 21 40 C17 32 16 20 22 14 Z';
const SIDE_RIGHT_D =
  'M106 14 L94 26 V118 L106 130 C112 124 111 112 107 104 C116 92 116 52 107 40 C111 32 112 20 106 14 Z';

/**
 * 宫殿五块拼装竖式华带斗匾（2D 经典 / 窄屏矢量版，参照太和殿 / 隆宗门竖向剔红描金牌匾）：
 * - 外框：上华盖展翼板、下云托板、左/右华带垂足板 4 块斜拼围合，覆剔红大漆暗纹与描金祥云缠枝雕饰
 * - 匾心：石青群青蓝漆底配细金内框与竖向居中排列阿里妈妈东方大楷贴金大字
 */
export const ImperialPlaque: React.FC<ImperialPlaqueProps> = ({
  activeHall,
  title,
  subtitle,
}) => {
  const uid = useId().replace(/:/g, '');
  const frameGoldId = `plaqueFrameGold-${uid}`;
  const ornamentGoldId = `plaqueOrnamentGold-${uid}`;
  const glyphGoldId = `plaqueGlyphGold-${uid}`;
  const railTopId = `plaqueRailTop-${uid}`;
  const railBottomId = `plaqueRailBottom-${uid}`;
  const railSideId = `plaqueRailSide-${uid}`;
  const boardBlueId = `plaqueBoardBlue-${uid}`;
  const lacquerPatternId = `plaqueLacquerPat-${uid}`;
  const sheenGradId = `plaqueLacquerSheen-${uid}`;
  const redFrameClipId = `plaqueRedFrameClip-${uid}`;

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

          <linearGradient id={ornamentGoldId} x1="0" y1="0" x2="0.6" y2="1">
            <stop offset="0%" stopColor="#FFEEC0" />
            <stop offset="48%" stopColor="#E0B152" />
            <stop offset="100%" stopColor="#A67422" />
          </linearGradient>

          <linearGradient id={glyphGoldId} x1="0" y1="0" x2="0.4" y2="1">
            <stop offset="0%" stopColor="#FFFDF0" />
            <stop offset="30%" stopColor="#FCE49A" />
            <stop offset="72%" stopColor="#DDA842" />
            <stop offset="100%" stopColor="#A06E1A" />
          </linearGradient>

          <linearGradient id={railTopId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#B82D27" />
            <stop offset="48%" stopColor="#8F1C18" />
            <stop offset="100%" stopColor="#5E0E0D" />
          </linearGradient>
          <linearGradient id={railBottomId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#BE322B" />
            <stop offset="52%" stopColor="#921D19" />
            <stop offset="100%" stopColor="#63100F" />
          </linearGradient>
          <linearGradient id={railSideId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#620F0E" />
            <stop offset="34%" stopColor="#A62520" />
            <stop offset="68%" stopColor="#921D19" />
            <stop offset="100%" stopColor="#4F0B0B" />
          </linearGradient>

          {/* 剔红雕漆暗锦底纹（细菱格雕漆与漆面微纹） */}
          <pattern
            id={lacquerPatternId}
            width="10"
            height="10"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M5 0.6 L9.4 5 L5 9.4 L0.6 5 Z"
              stroke="#3D0707"
              strokeOpacity="0.42"
              strokeWidth="0.65"
            />
            <path
              d="M5 2.4 L7.6 5 L5 7.6 L2.4 5 Z"
              stroke="#E97B60"
              strokeOpacity="0.16"
              strokeWidth="0.45"
            />
            <circle cx="5" cy="5" r="0.65" fill="#F2C278" fillOpacity="0.18" />
          </pattern>

          {/* 左上斜阳照拂大漆清漆高光渐变 */}
          <linearGradient id={sheenGradId} x1="0.08" y1="0.04" x2="0.92" y2="0.96">
            <stop offset="0%" stopColor="#FFE6BE" stopOpacity="0.22" />
            <stop offset="32%" stopColor="#FFBA8A" stopOpacity="0.06" />
            <stop offset="62%" stopColor="#2A0404" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#1A0202" stopOpacity="0.26" />
          </linearGradient>

          <clipPath id={redFrameClipId}>
            <path d={FOOT_LEFT_D} />
            <path d={FOOT_RIGHT_D} />
            <path d={TOP_CANOPY_D} />
            <path d={BOTTOM_BASE_D} />
            <path d={SIDE_LEFT_D} />
            <path d={SIDE_RIGHT_D} />
          </clipPath>

          <linearGradient id={boardBlueId} x1="0" y1="0" x2="0.2" y2="1">
            <stop offset="0%" stopColor="#1E4C9F" />
            <stop offset="52%" stopColor="#143578" />
            <stop offset="100%" stopColor="#0B204E" />
          </linearGradient>
        </defs>

        {/* 左/右下延双云垂足底板 */}
        <path
          d={FOOT_LEFT_D}
          fill={`url(#${railSideId})`}
          stroke={`url(#${frameGoldId})`}
          strokeWidth="1.6"
        />
        <path
          d={FOOT_RIGHT_D}
          fill={`url(#${railSideId})`}
          stroke={`url(#${frameGoldId})`}
          strokeWidth="1.6"
        />

        {/* 块 2：上华盖云翼板底板 */}
        <path
          d={TOP_CANOPY_D}
          fill={`url(#${railTopId})`}
          stroke={`url(#${frameGoldId})`}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />

        {/* 块 3：下雕云托板底板 */}
        <path
          d={BOTTOM_BASE_D}
          fill={`url(#${railBottomId})`}
          stroke={`url(#${frameGoldId})`}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />

        {/* 块 4：左华带板底板 */}
        <path
          d={SIDE_LEFT_D}
          fill={`url(#${railSideId})`}
          stroke={`url(#${frameGoldId})`}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />

        {/* 块 5：右华带板底板 */}
        <path
          d={SIDE_RIGHT_D}
          fill={`url(#${railSideId})`}
          stroke={`url(#${frameGoldId})`}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />

        {/* 朱红大漆剔红暗锦材质与斜阳清漆光泽层 */}
        <g clipPath={`url(#${redFrameClipId})`}>
          <rect x="0" y="0" width="128" height="160" fill={`url(#${lacquerPatternId})`} />
          <rect x="0" y="0" width="128" height="160" fill={`url(#${sheenGradId})`} />
        </g>

        {/* 雕漆内凹暗沟槽（勾勒立面浮雕厚重感） */}
        <g
          stroke="#3B0606"
          strokeOpacity="0.62"
          strokeWidth="1.35"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {/* 上华盖祥云暗影槽 */}
          <path d="M24 13.8 C30 9.6 39 10.2 44.5 13.6 C49.5 16.4 55 15.6 58.2 12.2" />
          <path d="M104 13.8 C98 9.6 89 10.2 83.5 13.6 C78.5 16.4 73 15.6 69.8 12.2" />
          {/* 左右华带缠枝云纹暗影槽 */}
          <path d="M23.5 34.8 C27.8 41.2 18.2 50.2 21.8 58.2 C25.2 65.8 17.5 74.2 21.8 82.8 C25.8 90.8 18.4 99.8 23.6 109.2" />
          <path d="M104.5 34.8 C100.2 41.2 109.8 50.2 106.2 58.2 C102.8 65.8 110.5 74.2 106.2 82.8 C102.2 90.8 109.6 99.8 104.4 109.2" />
          {/* 下云托如意纹暗影槽 */}
          <path d="M38.5 125.6 C45.5 122.4 52.5 128.4 59.2 126.2" />
          <path d="M89.5 125.6 C82.5 122.4 75.5 128.4 68.8 126.2" />
        </g>

        {/* 鎏金祥云缠枝雕饰（沥粉贴金主纹） */}
        <g
          stroke={`url(#${ornamentGoldId})`}
          strokeWidth="1.05"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.9"
        >
          {/* 上华盖中央宝珠如意与双翼卷云 */}
          <path
            d="M64 8.2 L67.2 12.2 L64 16.2 L60.8 12.2 Z"
            fill={`url(#${ornamentGoldId})`}
            strokeWidth="0.7"
          />
          <path d="M58 12.2 C54.5 9.2 49.5 9.6 47 13.4 C45.2 16.2 40.5 16.8 37.2 14.2 C33.8 11.4 27.6 10.6 22.8 13.2" />
          <path d="M70 12.2 C73.5 9.2 78.5 9.6 81 13.4 C82.8 16.2 87.5 16.8 90.8 14.2 C94.2 11.4 100.4 10.6 105.2 13.2" />
          <path d="M14 10.8 C16.6 8.2 21.2 8.8 22.4 11.4" strokeWidth="0.9" />
          <path d="M114 10.8 C111.4 8.2 106.8 8.8 105.6 11.4" strokeWidth="0.9" />
          <path d="M36.5 21.8 H91.5" strokeWidth="0.7" strokeOpacity="0.65" />

          {/* 左华带缠枝祥云卷草 */}
          <path d="M23.2 33.8 C27.6 40.4 17.8 49.4 21.5 57.4 C25 65 17.2 73.6 21.5 82 C25.6 90 18 99 23.2 108.4" />
          <path d="M24.2 46.2 C28.2 45 29.8 49.4 26.2 51.6" strokeWidth="0.85" />
          <path d="M20.2 69.6 C16.4 68.4 16.2 74 19.8 75.2" strokeWidth="0.85" />
          <path d="M24.4 91.6 C28.2 90.6 29.6 95 26 97" strokeWidth="0.85" />
          <line x1="29.8" y1="30" x2="29.8" y2="114" strokeWidth="0.65" strokeOpacity="0.52" />

          {/* 右华带缠枝祥云卷草（对称） */}
          <path d="M104.8 33.8 C100.4 40.4 110.2 49.4 106.5 57.4 C103 65 110.8 73.6 106.5 82 C102.4 90 110 99 104.8 108.4" />
          <path d="M103.8 46.2 C99.8 45 98.2 49.4 101.8 51.6" strokeWidth="0.85" />
          <path d="M107.8 69.6 C111.6 68.4 111.8 74 108.2 75.2" strokeWidth="0.85" />
          <path d="M103.6 91.6 C99.8 90.6 98.4 95 102 97" strokeWidth="0.85" />
          <line x1="98.2" y1="30" x2="98.2" y2="114" strokeWidth="0.65" strokeOpacity="0.52" />

          {/* 下雕云托板如意云纹 */}
          <path d="M58.4 126.4 C60.4 123.2 67.6 123.2 69.6 126.4 C67.2 130.6 60.8 130.6 58.4 126.4 Z" />
          <path d="M37.8 124.8 C44.8 121.6 51.8 127.6 58.4 125.6" />
          <path d="M90.2 124.8 C83.2 121.6 76.2 127.6 69.6 125.6" />
          <path d="M36.5 121.4 H91.5" strokeWidth="0.65" strokeOpacity="0.58" />

          {/* 左右双云垂足如意卷纹 */}
          <path d="M25.6 135.2 C25.6 139.6 32.4 139.6 32.4 144.4 C32.4 148 29.8 150.2 27.6 149" strokeWidth="0.9" />
          <path d="M102.4 135.2 C102.4 139.6 95.6 139.6 95.6 144.4 C95.6 148 98.2 150.2 100.4 149" strokeWidth="0.9" />
        </g>

        {/* 鎏金点睛乳钉宝珠 */}
        <g fill="#FCE6A8" opacity="0.88">
          <circle cx="48.5" cy="18.2" r="1.15" />
          <circle cx="79.5" cy="18.2" r="1.15" />
          <circle cx="24.2" cy="72" r="1.15" />
          <circle cx="103.8" cy="72" r="1.15" />
          <circle cx="64" cy="126.4" r="1.3" />
          <circle cx="29" cy="144.2" r="1.15" />
          <circle cx="99" cy="144.2" r="1.15" />
        </g>

        {/* 四角鎏金斜拼榫梁（暗槽托底 + 鎏金脊线） */}
        <g stroke="#3E0807" strokeWidth="3.2" strokeLinecap="round" strokeOpacity="0.72">
          <line x1="21" y1="14" x2="34" y2="26" />
          <line x1="107" y1="14" x2="94" y2="26" />
          <line x1="21" y1="130" x2="34" y2="118" />
          <line x1="107" y1="130" x2="94" y2="118" />
        </g>
        <g stroke="#FCE8AC" strokeWidth="1.9" strokeLinecap="round">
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
        {/* 匾心四角细金回纹折角 */}
        <g stroke="#E9C46A" strokeOpacity="0.42" strokeWidth="0.8" fill="none">
          <path d="M38 34 V30 H42" />
          <path d="M90 34 V30 H86" />
          <path d="M38 110 V114 H42" />
          <path d="M90 110 V114 H86" />
        </g>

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
