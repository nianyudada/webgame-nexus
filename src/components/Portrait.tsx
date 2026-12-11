import React from 'react';

/**
 * 人物立绘统一组件：全站仅两种尺寸。
 * - size='sm'：40×56，取半身（原图为 2:3 全身像，用 1.5 倍放大配合容器裁切取头至腰）。
 * - size='lg'：96×128，取半身偏上（1.35 倍放大）。
 * - size='hero'：登基大典御容专用，保持父容器既定巨幅比例（aspect-[3/4]），不在此限。
 * 原图 object-position 无法放大，故用 transform: scale + transform-origin: top，
 * 由外层容器 overflow-hidden 裁出半身；border 画在容器上，不随图片放大而变粗。
 */
type PortraitSize = 'sm' | 'lg' | 'hero';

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
}

const SIZE_BOX: Record<Exclude<PortraitSize, 'hero'>, string> = {
  sm: 'w-10 h-14',   // 40×56
  lg: 'w-24 h-32',   // 96×128
};

const SIZE_SCALE: Record<Exclude<PortraitSize, 'hero'>, string> = {
  sm: 'scale-[1.5]',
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
      className={`${SIZE_BOX[size]} relative overflow-hidden shrink-0 border border-[rgba(31,28,24,0.22)] bg-[var(--color-paper-muted)] ${className}`}
      title={title}
    >
      <img
        src={src}
        alt={alt}
        className={`absolute inset-0 w-full h-full object-cover object-top origin-top ${SIZE_SCALE[size]} ${grayscale ? 'grayscale' : ''}`}
      />
    </div>
  );
};

export default Portrait;
