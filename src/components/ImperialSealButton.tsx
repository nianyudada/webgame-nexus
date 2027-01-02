import React from 'react';
import { ArrowRight } from 'lucide-react';
import imperialJadeSealUrl from '../assets/images/imperial_jade_seal.webp';

interface ImperialSealButtonProps {
  disabled?: boolean;
  /** 禁用时的具体原因提示（缺省按旧文案） */
  disabledReason?: string;
  onClick: () => void;
}

/**
 * 底部右端「结束本季」红漆主推进钮：
 * 保留经典朱红御批按钮本体，于按钮文字左侧配以宋制青黄玉盘龙传国玉玺 3D 实物
 * 常态微悬蓄势、悬停时触发玉玺直落盖印动效（印身下压、底影收紧并泛朱金印痕微芒）。
 */
export const ImperialSealButton: React.FC<ImperialSealButtonProps> = ({
  disabled = false,
  disabledReason,
  onClick,
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label="结束本季"
      title={disabled ? (disabledReason ?? '请先完成当前演练指引') : '盖印结束本季，推进至下一季'}
      className={`dock-advance-btn group relative h-full pl-2.5 pr-4 sm:pl-3 sm:pr-5 flex items-center gap-2 sm:gap-2.5 shrink-0 select-none ${
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
      }`}
    >
      {/* 左侧：宋制青黄玉盘龙 3D 玉玺实物（常态微悬蓄势，hover 盖印直落） */}
      <span
        aria-hidden="true"
        className="relative flex items-end justify-center w-[58px] sm:w-[66px] h-full shrink-0 pointer-events-none"
      >
        {/* 静止案面层：盖印朱金印痕光晕 + 贴合玉玺底部的落影 */}
        <span className="seal-stamp-impact absolute bottom-[4px] inset-x-0 mx-auto w-[56px] sm:w-[62px] h-[20px] rounded-full" />
        <span className="seal-stamp-shadow absolute bottom-[6px] inset-x-0 mx-auto w-[48px] sm:w-[54px] h-[14px] rounded-full" />

        {/* 3D 黄玉盘龙玉玺实物本体 */}
        <img
          src={imperialJadeSealUrl}
          alt=""
          draggable={false}
          className="seal-stamp-body relative z-10 w-[58px] h-[59px] sm:w-[66px] sm:h-[67px] mb-[6px] object-contain"
        />
      </span>

      {/* 右侧：原版朱红按钮「结束本季」文字与箭头 */}
      <span className="inline-flex items-center gap-1.5 font-serif text-[14px] sm:text-[15px] font-semibold tracking-[0.1em] text-white whitespace-nowrap drop-shadow-[0_1px_2px_rgba(32,6,6,0.65)]">
        <span>结束本季</span>
        <ArrowRight className="w-4 h-4 shrink-0 text-[#F7DFAA] transition-transform duration-200 group-hover:translate-x-0.5" />
      </span>
    </button>
  );
};
