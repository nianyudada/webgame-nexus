import React from 'react';

export type HallZone = 'metrics' | 'action' | 'display' | 'alert';

const ZONE_META: Record<HallZone, { label: string; sectionClass: string; tagClass: string }> = {
  metrics: { label: '指标', sectionClass: 'zone-metrics', tagClass: 'zone-tag-metrics' },
  action: { label: '功能', sectionClass: 'zone-action', tagClass: 'zone-tag-action' },
  display: { label: '展示', sectionClass: 'zone-display', tagClass: 'zone-tag-display' },
  alert: { label: '急报', sectionClass: 'zone-alert', tagClass: 'zone-tag-alert' },
};

interface HallSectionProps {
  zone: HallZone;
  title: string;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  right?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  /** 若设为 true，则主体不加默认内边距（适合自带边框/分隔线的通栏列表与表格） */
  flush?: boolean;
  children: React.ReactNode;
}

/**
 * 殿阁二级/三级语义分区统一容器：
 * 全站除宫城大图（HomeScreen）与枢密院舆图（StrategicMap）外，所有殿阁与子页签均按
 * 急报区（alert）/ 指标区（metrics）/ 功能区（action）/ 展示区（display）四类语义组织。
 */
export const HallSection: React.FC<HallSectionProps> = ({
  zone,
  title,
  subtitle,
  icon,
  right,
  className = '',
  bodyClassName = '',
  flush = false,
  children,
}) => {
  const meta = ZONE_META[zone];
  return (
    <section className={`zone-section ${meta.sectionClass} ${className}`}>
      <header className="zone-header">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`zone-tag ${meta.tagClass}`}>{meta.label}</span>
            <span className="text-[var(--color-ink-muted)] text-[11px]" aria-hidden="true">·</span>
            {icon && <span className="shrink-0 inline-flex items-center">{icon}</span>}
            <h3
              className={`font-serif text-base font-bold leading-snug ${
                zone === 'alert' ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink)]'
              }`}
            >
              {title}
            </h3>
          </div>
          {subtitle && (
            <div className="text-xs text-[var(--color-ink-muted)] leading-relaxed">{subtitle}</div>
          )}
        </div>
        {right && <div className="shrink-0 flex flex-wrap items-center gap-2">{right}</div>}
      </header>
      <div className={`${flush ? '' : 'zone-body'} ${bodyClassName}`}>{children}</div>
    </section>
  );
};

interface MetricCardProps {
  label: React.ReactNode;
  value: React.ReactNode;
  meta?: React.ReactNode;
  note?: React.ReactNode;
  footer?: React.ReactNode;
  /** 数值主色调（默认墨黑） */
  valueClassName?: string;
  /** 数值是否使用等宽数字字体，默认 true */
  mono?: boolean;
  className?: string;
}

/** 指标区通用卡片原语：统一纸色、细框、等宽数字对齐与注脚层次 */
export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  meta,
  note,
  footer,
  valueClassName = 'text-[var(--color-ink)]',
  mono = true,
  className = '',
}) => (
  <div className={`metric-card ${className}`}>
    <div>
      <div className="text-xs text-[var(--color-ink-muted)] flex items-center gap-1.5">{label}</div>
      <div
        className={`${mono ? 'font-mono tabular-nums' : 'font-serif'} text-xl font-bold mt-1 leading-snug ${valueClassName}`}
      >
        {value}
      </div>
      {meta && <div className="text-xs text-[var(--color-ink-muted)] mt-1">{meta}</div>}
      {note && (
        <div className="text-[11px] text-[var(--color-ink-soft)] mt-1.5 leading-relaxed">{note}</div>
      )}
    </div>
    {footer && <div className="mt-2.5 pt-2 border-t border-[var(--color-paper-deep)]">{footer}</div>}
  </div>
);
