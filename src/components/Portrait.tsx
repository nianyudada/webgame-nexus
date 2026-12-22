import React from 'react';

/**
 * 人物立绘统一组件：全站统一尺寸体系。
 * - size='sm'：40×56，适合列表行与紧凑人物卡（1.5 倍放大取半身）。
 * - size='md'：56×76，适合网格人物卡（1.42 倍放大取半身）。
 * - size='lg'：96×128，适合卷宗抽屉与御容主展（1.35 倍放大）。
 * - size='hero'：登基大典御容专用，保持父容器既定巨幅比例（aspect-[3/4]），不在此限。
 * 原图 object-position 无法放大，故用 transform: scale + transform-origin: top，
 * 由外层容器 overflow-hidden 裁出半身；border 画在容器上，不随图片放大而变粗。
 */
export type PortraitSize = 'sm' | 'md' | 'lg' | 'hero';

interface PortraitProps {
  src: string;
  alt: string;
  size?: PortraitSize;
  grayscale?: boolean;
  /** 附加到外层容器的类名（如 mx-auto、border 颜色覆盖等） */
  className?: string;
  title?: string;
  /** hero 模式下图片自身的类名（父容器负责比例与裁切） */
  imgClassName?: string;
  /** 可选覆盖尺寸容器类名（如 PersonCard 左侧独立大立绘区） */
  boxClassName?: string;
  /** 可选覆盖半身放大比例类名 */
  scaleClassName?: string;
}

const SIZE_BOX: Record<Exclude<PortraitSize, 'hero'>, string> = {
  sm: 'w-10 h-14',      // 40×56
  md: 'w-14 h-[76px]',  // 56×76
  lg: 'w-24 h-32',      // 96×128
};

const SIZE_SCALE: Record<Exclude<PortraitSize, 'hero'>, string> = {
  sm: 'scale-[1.5]',
  md: 'scale-[1.42]',
  lg: 'scale-[1.35]',
};

export const Portrait: React.FC<PortraitProps> = ({
  src,
  alt,
  size = 'sm',
  grayscale = false,
  className = '',
  title,
  imgClassName = '',
  boxClassName,
  scaleClassName,
}) => {
  if (size === 'hero') {
    return (
      <img
        src={src}
        alt={alt}
        title={title}
        className={`w-full h-full object-cover object-top ${grayscale ? 'grayscale' : ''} ${imgClassName}`}
      />
    );
  }
  return (
    <div
      className={`${boxClassName ?? SIZE_BOX[size]} relative overflow-hidden shrink-0 border border-[rgba(122,92,50,0.45)] bg-[#DED2BC] shadow-[0_3px_10px_rgba(24,18,12,0.14)] ${className}`}
      title={title}
    >
      <img
        src={src}
        alt={alt}
        className={`absolute inset-0 w-full h-full object-cover object-top origin-top ${scaleClassName ?? SIZE_SCALE[size]} ${grayscale ? 'grayscale' : ''}`}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 shadow-[inset_0_0_12px_rgba(24,18,12,0.2)] ring-1 ring-inset ring-[rgba(226,194,126,0.28)]"
      />
    </div>
  );
};

export default Portrait;
