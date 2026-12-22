import React, { useId } from 'react';

/**
 * 具仰视景深感的中式宫殿飞檐斗拱矢量顶栏背景（2560×78 居中 1:1 视口恒定画幅）：
 * 精简为三层大气建筑进深（前景透视出檐圆椽 → 中景深影双层立体斗拱 → 远景退凹额枋），
 * 无论 1024px 笔记本还是 2560px 宽屏皆以 1:1 纵高完整呈现三层景深而不裁切。
 */
export const PalaceEavesBackdrop: React.FC = () => {
  const uid = useId().replace(/:/g, '');
  const soffitDepthId = `eaves-soffit-depth-${uid}`;
  const rafterDepthId = `eaves-rafter-depth-${uid}`;
  const shadowWellId = `eaves-shadow-well-${uid}`;
  const castShadowId = `eaves-cast-shadow-${uid}`;
  const timberFrontId = `eaves-timber-front-${uid}`;
  const timberLightId = `eaves-timber-light-${uid}`;
  const timberSideId = `eaves-timber-side-${uid}`;
  const beamLowerId = `eaves-beam-lower-${uid}`;

  const CENTER_X = 1280;

  // 一点透视粗壮圆椽阵列（pitch=40px、精准落于中轴 x=1280，全覆盖 2560px 超宽视口）
  const rafterTopXs = Array.from({ length: 73 }, (_, i) => -160 + i * 40);

  // 对称宏阔双层斗拱阵位（正中 1280±164 拱卫御匾，左右每隔 210px 递次展开至超宽屏）
  const dougongOffsets = [-1214, -1004, -794, -584, -374, -164, 164, 374, 584, 794, 1004, 1214];
  const dougongSpots = dougongOffsets.map((dx) => ({
    cx: CENTER_X + dx,
    polychrome: Math.abs(dx) === 164 || Math.abs(dx) === 794,
  }));

  const renderDougong3D = (cx: number, polychrome: boolean) => {
    // 根据与中轴距离计算透视侧壁方向（左攒见右侧厚壁，右攒见左侧厚壁）
    const rel = Math.max(-1, Math.min(1, (CENTER_X - cx) / 720));
    const sideShift = rel * 4.8;
    const shadowShift = -rel * 2.6;

    return (
      <g key={cx}>
        {/* 投射在幽暗退凹壁面上的斗拱软影（拉开中景与背景纵深） */}
        <g
          transform={`translate(${shadowShift.toFixed(1)}, 3.4)`}
          opacity="0.64"
          fill="#090202"
        >
          <path
            d={`M ${cx - 45} 36.5 C ${cx - 43} 43.2, ${cx - 35} 45.8, ${cx - 24} 45.8 L ${cx + 24} 45.8 C ${cx + 35} 45.8, ${cx + 43} 43.2, ${cx + 45} 36.5 Z`}
          />
          <path
            d={`M ${cx - 29} 47.5 C ${cx - 27.5} 54, ${cx - 21} 56.2, ${cx - 13} 56.2 L ${cx + 13} 56.2 C ${cx + 21} 56.2, ${cx + 27.5} 54, ${cx + 29} 47.5 Z`}
          />
          <polygon points={`${cx - 13},56.8 ${cx + 13},56.8 ${cx + 10.5},67.5 ${cx - 10.5},67.5`} />
        </g>

        {/* ====== 第 1 宏层：宽展慢栱（含透视侧厚与陈旧暗朱底弧） ====== */}
        <path
          d={`M ${cx - 44 + sideShift} 35.2 C ${cx - 42 + sideShift} 42.4, ${cx - 34 + sideShift} 44.8, ${cx - 23 + sideShift} 44.8 L ${cx + 23 + sideShift} 44.8 C ${cx + 34 + sideShift} 44.8, ${cx + 42 + sideShift} 42.4, ${cx + 44 + sideShift} 35.2 Z`}
          fill="#331A17"
        />
        <path
          d={`M ${cx - 44} 35.2 C ${cx - 42.5} 42, ${cx - 34.5} 44.4, ${cx - 23.5} 44.4 L ${cx + 23.5} 44.4 C ${cx + 34.5} 44.4, ${cx + 42.5} 42, ${cx + 44} 35.2 L ${cx + 37.5} 35.2 C ${cx + 36.2} 39.4, ${cx + 31} 40.8, ${cx + 22.5} 40.8 L ${cx - 22.5} 40.8 C ${cx - 31} 40.8, ${cx - 36.2} 39.4, ${cx - 37.5} 35.2 Z`}
          fill="#5B312C"
          stroke="#261311"
          strokeWidth="0.7"
        />
        <path
          d={`M ${cx - 42.5} 35.4 C ${cx - 41} 40.2, ${cx - 33.5} 42, ${cx - 22.8} 42 L ${cx + 22.8} 42 C ${cx + 33.5} 42, ${cx + 41} 40.2, ${cx + 42.5} 35.4 L ${cx + 38.2} 35.4 C ${cx + 37} 38.4, ${cx + 31.5} 39.6, ${cx + 22.5} 39.6 L ${cx - 22.5} 39.6 C ${cx - 31.5} 39.6, ${cx - 37} 38.4, ${cx - 38.2} 35.4 Z`}
          fill={`url(#${timberFrontId})`}
        />
        {[-39.5, -20.5, 20.5, 39.5].map((dx) => (
          <g key={dx}>
            <polygon
              points={`${cx + dx - 4.4 + sideShift * 0.65},31.6 ${cx + dx + 4.4 + sideShift * 0.65},31.6 ${cx + dx + 3.4 + sideShift * 0.65},35.5 ${cx + dx - 3.4 + sideShift * 0.65},35.5`}
              fill={`url(#${timberSideId})`}
            />
            <polygon
              points={`${cx + dx - 4.4},31.6 ${cx + dx + 4.4},31.6 ${cx + dx + 3.4},35.5 ${cx + dx - 3.4},35.5`}
              fill={`url(#${timberLightId})`}
              stroke="#2E2014"
              strokeWidth="0.65"
            />
          </g>
        ))}

        {/* ====== 第 2 宏层：瓜子栱 + 厚重坐斗 ====== */}
        <path
          d={`M ${cx - 29 + sideShift * 0.8} 46.8 C ${cx - 27.5 + sideShift * 0.8} 53.2, ${cx - 21 + sideShift * 0.8} 55.4, ${cx - 12.5 + sideShift * 0.8} 55.4 L ${cx + 12.5 + sideShift * 0.8} 55.4 C ${cx + 21 + sideShift * 0.8} 55.4, ${cx + 27.5 + sideShift * 0.8} 53.2, ${cx + 29 + sideShift * 0.8} 46.8 Z`}
          fill="#311815"
        />
        <path
          d={`M ${cx - 29} 46.8 C ${cx - 27.8} 52.8, ${cx - 21.5} 55, ${cx - 13} 55 L ${cx + 13} 55 C ${cx + 21.5} 55, ${cx + 27.8} 52.8, ${cx + 29} 46.8 L ${cx + 23.6} 46.8 C ${cx + 22.6} 50.4, ${cx + 18.6} 51.8, ${cx + 12} 51.8 L ${cx - 12} 51.8 C ${cx - 18.6} 51.8, ${cx - 22.6} 50.4, ${cx - 23.6} 46.8 Z`}
          fill="#5E332D"
          stroke="#261311"
          strokeWidth="0.7"
        />
        <path
          d={`M ${cx - 27.4} 47 C ${cx - 26.2} 51.1, ${cx - 20.5} 52.7, ${cx - 12.4} 52.7 L ${cx + 12.4} 52.7 C ${cx + 20.5} 52.7, ${cx + 26.2} 51.1, ${cx + 27.4} 47 L ${cx + 24.2} 47 C ${cx + 23.2} 49.6, ${cx + 19} 50.7, ${cx + 12.2} 50.7 L ${cx - 12.2} 50.7 C ${cx - 19} 50.7, ${cx - 23.2} 49.6, ${cx - 24.2} 47 Z`}
          fill={`url(#${timberFrontId})`}
        />
        {[-25.5, 25.5].map((dx) => (
          <polygon
            key={dx}
            points={`${cx + dx - 3.8},43.2 ${cx + dx + 3.8},43.2 ${cx + dx + 2.9},47 ${cx + dx - 2.9},47`}
            fill={`url(#${timberLightId})`}
            stroke="#2E2014"
            strokeWidth="0.6"
          />
        ))}

        {/* 厚实梯形坐斗 */}
        <polygon
          points={`${cx - 12.5 + sideShift * 0.6},55.4 ${cx + 12.5 + sideShift * 0.6},55.4 ${cx + 9.8 + sideShift * 0.6},68 ${cx - 9.8 + sideShift * 0.6},68`}
          fill={`url(#${timberSideId})`}
        />
        <polygon
          points={`${cx - 12.5},55.4 ${cx + 12.5},55.4 ${cx + 9.8},68 ${cx - 9.8},68`}
          fill={`url(#${timberFrontId})`}
          stroke="#2A1D12"
          strokeWidth="0.75"
        />
        <line x1={cx - 11.4} y1="58.8" x2={cx + 11.4} y2="58.8" stroke="#3F2D1D" strokeWidth="0.85" />

        {/* ====== 中轴出挑昂/耍头（带透视侧厚，最近镜头） ====== */}
        <polygon
          points={`${cx - 6.8 + sideShift * 0.85},31.6 ${cx + 6.8 + sideShift * 0.85},31.6 ${cx + 5.2 + sideShift * 0.85},61.2 ${cx - 5.2 + sideShift * 0.85},61.2`}
          fill="#281B12"
        />
        {polychrome ? (
          /* 低饱和古石青与石绿彩画耍头（呼应正中古石青御匾） */
          <g>
            <polygon
              points={`${cx - 6.6},31.6 ${cx + 6.6},31.6 ${cx + 5.2},60.4 ${cx - 5.2},60.4`}
              fill="#334B60"
              stroke="#192734"
              strokeWidth="0.75"
            />
            <rect x={cx - 5.9} y="39.8" width="11.8" height="8.8" fill="#345650" />
            <rect
              x={cx - 4.7}
              y="33.1"
              width="9.4"
              height="5.2"
              fill="none"
              stroke="#DDD7C8"
              strokeWidth="0.75"
              strokeOpacity="0.78"
            />
            <rect
              x={cx - 4.4}
              y="41.2"
              width="8.8"
              height="5.8"
              fill="none"
              stroke="#DDD7C8"
              strokeWidth="0.75"
              strokeOpacity="0.78"
            />
            <rect
              x={cx - 3.9}
              y="50.1"
              width="7.8"
              height="6"
              fill="none"
              stroke="#DDD7C8"
              strokeWidth="0.7"
              strokeOpacity="0.75"
            />
            <circle cx={cx} cy="35.7" r="1.05" fill="#CBB47F" />
            <circle cx={cx} cy="44.1" r="1.05" fill="#CBB47F" />
            <circle cx={cx} cy="53.1" r="0.95" fill="#CBB47F" />
            <polygon
              points={`${cx - 5.2},60.4 ${cx + 5.2},60.4 ${cx + 3.2},64.6 ${cx - 3.2},64.6`}
              fill={`url(#${timberLightId})`}
              stroke="#2E2014"
              strokeWidth="0.6"
            />
          </g>
        ) : (
          <g>
            <polygon
              points={`${cx - 6.4},31.6 ${cx + 6.4},31.6 ${cx + 5},60.8 ${cx - 5},60.8`}
              fill={`url(#${timberLightId})`}
              stroke="#2E2014"
              strokeWidth="0.75"
            />
            <rect x={cx - 5.5} y="40.2" width="11" height="2" fill="#463321" />
            <rect x={cx - 5.1} y="50.8" width="10.2" height="2" fill="#463321" />
            <line
              x1={cx - 2.6}
              y1="32.5"
              x2={cx - 2}
              y2="59.4"
              stroke="#CFBC9E"
              strokeOpacity="0.38"
              strokeWidth="1.1"
            />
            <polygon
              points={`${cx - 5},60.8 ${cx + 5},60.8 ${cx + 3.1},65.2 ${cx - 3.1},65.2`}
              fill="#7E654B"
              stroke="#2E2014"
              strokeWidth="0.6"
            />
          </g>
        )}
      </g>
    );
  };

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 overflow-hidden z-0 bg-[#1B100E]"
    >
      <svg
        viewBox="0 0 2560 78"
        preserveAspectRatio="xMidYMin slice"
        className="absolute top-0 left-1/2 -translate-x-1/2 w-[2560px] h-[78px] block"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id={soffitDepthId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#562E29" />
            <stop offset="58%" stopColor="#3E1F1C" />
            <stop offset="100%" stopColor="#1D0F0E" />
          </linearGradient>

          <linearGradient id={rafterDepthId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#508B92" />
            <stop offset="46%" stopColor="#37676F" />
            <stop offset="100%" stopColor="#1C393F" />
          </linearGradient>

          <linearGradient id={shadowWellId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#140A09" />
            <stop offset="48%" stopColor="#2A1714" />
            <stop offset="100%" stopColor="#170C0B" />
          </linearGradient>

          <linearGradient id={castShadowId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#090404" stopOpacity="0.82" />
            <stop offset="48%" stopColor="#0D0605" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#0D0605" stopOpacity="0" />
          </linearGradient>

          <linearGradient id={timberFrontId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#947B5E" />
            <stop offset="52%" stopColor="#725C44" />
            <stop offset="100%" stopColor="#4E3D2C" />
          </linearGradient>
          <linearGradient id={timberLightId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#AA9273" />
            <stop offset="55%" stopColor="#81694F" />
            <stop offset="100%" stopColor="#5A4733" />
          </linearGradient>
          <linearGradient id={timberSideId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#463423" />
            <stop offset="100%" stopColor="#261B12" />
          </linearGradient>

          <linearGradient id={beamLowerId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6D5842" />
            <stop offset="55%" stopColor="#4F3F2E" />
            <stop offset="100%" stopColor="#35291E" />
          </linearGradient>
        </defs>

        {/* 第一层（前景·最近镜头）：仰视一点透视粗壮古石绿圆椽与彩绘椽头 */}
        <rect x="0" y="0" width="2560" height="30.5" fill={`url(#${soffitDepthId})`} />
        <rect x="0" y="0" width="2560" height="3.2" fill="#284239" />
        <rect x="0" y="3.2" width="2560" height="1.5" fill="#121F1A" opacity="0.72" />

        <g>
          {rafterTopXs.map((xTop) => {
            const dxFromCenter = CENTER_X - xTop;
            // 一点透视收敛（向中轴自然汇聚，同时保持粗壮圆木体量）
            const convergence = Math.max(-148, Math.min(148, dxFromCenter * 0.145));
            const xBot = xTop + convergence;
            const halfWTop = 11.4;
            const halfWBot = 8.9;
            const shadowDx = dxFromCenter >= 0 ? 5.2 : -5.2;
            // 受光高光与背光暗面随透视方位自然落在圆柱两侧
            const litSign = dxFromCenter >= 0 ? -1 : 1;

            return (
              <g key={xTop}>
                {/* 投射在红漆望板上的粗椽深影 */}
                <polygon
                  points={`${(xTop - halfWTop + shadowDx).toFixed(1)},8.2 ${(xTop + halfWTop + shadowDx).toFixed(1)},8.2 ${(xBot + halfWBot + shadowDx * 0.72).toFixed(1)},30.5 ${(xBot - halfWBot + shadowDx * 0.72).toFixed(1)},30.5`}
                  fill="#140807"
                  opacity="0.6"
                />
                {/* 粗壮低饱和古青绿圆椽主体 */}
                <polygon
                  points={`${(xTop - halfWTop).toFixed(1)},8.2 ${(xTop + halfWTop).toFixed(1)},8.2 ${(xBot + halfWBot).toFixed(1)},30.5 ${(xBot - halfWBot).toFixed(1)},30.5`}
                  fill={`url(#${rafterDepthId})`}
                  stroke="#183035"
                  strokeWidth="0.75"
                />
                {/* 圆柱曲面柔和高光带（塑造浑圆木椽体积） */}
                <polygon
                  points={`${(xTop + litSign * 6.8).toFixed(1)},8.5 ${(xTop + litSign * 1.4).toFixed(1)},8.5 ${(xBot + litSign * 1.1).toFixed(1)},30.2 ${(xBot + litSign * 5.2).toFixed(1)},30.2`}
                  fill="#9BC2C7"
                  opacity="0.22"
                />
                <line
                  x1={(xTop + litSign * 4.4).toFixed(1)}
                  y1="9"
                  x2={(xBot + litSign * 3.4).toFixed(1)}
                  y2="29.6"
                  stroke="#BFD6D9"
                  strokeOpacity="0.34"
                  strokeWidth="1.6"
                />
                {/* 圆柱背光卷暗边 */}
                <polygon
                  points={`${(xTop - litSign * 5.4).toFixed(1)},8.5 ${(xTop - litSign * halfWTop).toFixed(1)},8.5 ${(xBot - litSign * halfWBot).toFixed(1)},30.2 ${(xBot - litSign * 4.2).toFixed(1)},30.2`}
                  fill="#102226"
                  opacity="0.44"
                />

                {/* 硕大古彩椽头（陈青环 → 暖素白环 → 黛蓝环 → 淡泥金心） */}
                <circle cx={xTop} cy="8.6" r="11.2" fill="#1C363C" />
                <circle cx={xTop} cy="8.6" r="9.4" fill="#DDD7CC" />
                <circle cx={xTop} cy="8.6" r="6.5" fill="#354F69" />
                <circle cx={xTop} cy="8.6" r="4.1" fill="#967E53" />
                <circle cx={xTop} cy="8.6" r="2.5" fill="#C9B382" />
                {/* 椽头顶部微弧高光 */}
                <path
                  d={`M ${(xTop - 6.8).toFixed(1)} 4.2 A 8.4 8.4 0 0 1 ${(xTop + 6.8).toFixed(1)} 4.2`}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeOpacity="0.26"
                  strokeWidth="1.05"
                />
              </g>
            );
          })}
        </g>

        {/* 第二层（中景·退凹深影）：撩檐枋 + 檐下环境遮蔽阴影 + 双层立体斗拱 */}
        <rect x="0" y="30" width="2560" height="40" fill={`url(#${shadowWellId})`} />
        <rect x="0" y="28.6" width="2560" height="4.6" fill={`url(#${timberFrontId})`} />
        <line x1="0" y1="29.2" x2="2560" y2="29.2" stroke="#C5B090" strokeOpacity="0.38" strokeWidth="0.8" />
        <rect x="0" y="33.2" width="2560" height="18" fill={`url(#${castShadowId})`} />
        <rect x="0" y="44.2" width="2560" height="4.6" fill="#432320" opacity="0.88" />
        <line x1="0" y1="44.4" x2="2560" y2="44.4" stroke="#613731" strokeOpacity="0.48" strokeWidth="0.7" />
        <g>{dougongSpots.map((spot) => renderDougong3D(spot.cx, spot.polychrome))}</g>

        {/* 第三层（远景收口）：沉稳古木大额枋与淡金底界线 */}
        <rect x="0" y="67.8" width="2560" height="1.8" fill="#0B0605" opacity="0.62" />
        <rect x="0" y="69.2" width="2560" height="8.8" fill={`url(#${beamLowerId})`} />
        <line x1="0" y1="69.9" x2="2560" y2="69.9" stroke="#A89272" strokeOpacity="0.35" strokeWidth="0.75" />
        <line x1="0" y1="77.4" x2="2560" y2="77.4" stroke="#C8B185" strokeOpacity="0.45" strokeWidth="1" />
      </svg>

      {/* 随视口左右边缘自适应的轻雾护字暗角（仅覆于 y >= 30px，绝不遮挡粗壮青绿圆椽） */}
      <div
        className="absolute left-0 bottom-0 top-[30px] w-[36%] max-w-[520px]"
        style={{
          background:
            'linear-gradient(90deg, rgba(16, 6, 4, 0.7) 0%, rgba(16, 6, 4, 0.36) 58%, rgba(16, 6, 4, 0) 100%)',
        }}
      />
      <div
        className="absolute right-0 bottom-0 top-[30px] w-[30%] max-w-[440px]"
        style={{
          background:
            'linear-gradient(270deg, rgba(16, 6, 4, 0.66) 0%, rgba(16, 6, 4, 0.32) 55%, rgba(16, 6, 4, 0) 100%)',
        }}
      />
    </div>
  );
};
