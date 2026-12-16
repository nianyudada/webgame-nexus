import React from 'react';
import { Portrait, PortraitSize } from './Portrait';
import { PersonNameLink } from './PersonNameLink';
import { CENTRAL_OFFICES, FACTION_META } from '../core/data/staticData';
import { getOfficePortrait } from '../core/data/portraits';
import { ArchiveInspectors } from '../core/engine/personArchiveRef';
import { CentralOfficeId, GameState } from '../core/types/game';

export type PersonCardLayout = 'card' | 'row';
export type PersonCardTone = 'default' | 'paper' | 'accent' | 'danger' | 'muted';

export interface PersonCardProps {
  /** card = 信息区在上、操作区在下（适合网格卡片）；row = 信息区在左、操作区在右（适合列表与谱系行） */
  layout?: PersonCardLayout;
  /** 紧凑尺寸，用于密集名录、奏折候选、廷议与大朝会列席 */
  compact?: boolean;
  /** 视觉基调 */
  tone?: PersonCardTone;
  /** 选中高亮 */
  selected?: boolean;
  /** 整卡点击事件（可选） */
  onClick?: () => void;

  /** 立绘资源路径 */
  portraitSrc?: string | null;
  portraitAlt?: string;
  portraitSize?: Exclude<PortraitSize, 'hero'>;
  portraitGrayscale?: boolean;
  /** 空缺或低存在感态（灰度 + 半透明） */
  portraitMuted?: boolean;
  portraitTitle?: string;
  /** 无立绘时的古风占位短字（如「幼」「空阙」），保持列宽与垂直对齐 */
  portraitPlaceholder?: string;

  /** 信息区左侧前置控件（如谱系展开箭头） */
  leading?: React.ReactNode;
  /** 人物姓名（建议传 <PersonNameLink /> 或纯文本） */
  name: React.ReactNode;
  /** 官职 / 位分 / 身份称谓 */
  role?: React.ReactNode;
  /** 抬头右侧状态、立场或考等文字（无胶囊，纯文本色阶） */
  status?: React.ReactNode;
  /** 单行简明元信息（如派系 · 年龄 · 任期） */
  meta?: React.ReactNode;
  /** 详细信息内容（位于立绘右侧主栏内） */
  details?: React.ReactNode;
  /** 信息区底部通栏扩展内容（位于立绘行下方，仍属信息区，如问对记录、表态全文） */
  body?: React.ReactNode;

  /** 专属操作区（独立视觉分区；不传则不渲染） */
  actions?: React.ReactNode;
  /** 操作区内容对齐 */
  actionsAlign?: 'end' | 'between' | 'start';
  /** 操作区附加类名（如 row 模式下控制最大宽度） */
  actionsClassName?: string;

  /** 卡片下方附加展开区（如宗正寺「择师」流派选择条） */
  expandedPanel?: React.ReactNode;

  className?: string;
  style?: React.CSSProperties;
  title?: string;
}

const CARD_PORTRAIT_BOX: Record<Exclude<PortraitSize, 'hero'>, string> = {
  sm: 'w-16 h-[86px]',
  md: 'w-[88px] h-[118px]',
  lg: 'w-28 h-[150px]',
};

const CARD_PORTRAIT_SCALE: Record<Exclude<PortraitSize, 'hero'>, string> = {
  sm: 'scale-[1.42]',
  md: 'scale-[1.36]',
  lg: 'scale-[1.32]',
};

const PLACEHOLDER_TEXT: Record<Exclude<PortraitSize, 'hero'>, string> = {
  sm: 'text-sm',
  md: 'text-base',
  lg: 'text-lg',
};

const TONE_CLASS: Record<PersonCardTone, string> = {
  default: '',
  paper: 'person-card-tone-paper',
  accent: 'person-card-tone-accent',
  danger: 'person-card-tone-danger',
  muted: 'person-card-tone-muted',
};

const ALIGN_CLASS: Record<'end' | 'between' | 'start', string> = {
  end: 'justify-end',
  between: 'justify-between',
  start: 'justify-start',
};

/**
 * 全站统一人物卡（左独立立绘画龛 + 右信息与操作区）：
 * - 左区（.person-card-portrait-pane）：独立全高立绘区，放大呈现半身像或古风占位，与右栏以墨线分隔
 * - 右区（.person-card-main）：上方/左侧为人物详细信息（.person-card-info），下方/右侧为专属操作带（.person-card-actions）
 */
export const PersonCard: React.FC<PersonCardProps> = ({
  layout = 'card',
  compact = false,
  tone = 'default',
  selected = false,
  onClick,
  portraitSrc,
  portraitAlt = '',
  portraitSize,
  portraitGrayscale = false,
  portraitMuted = false,
  portraitTitle,
  portraitPlaceholder,
  leading,
  name,
  role,
  status,
  meta,
  details,
  body,
  actions,
  actionsAlign = 'end',
  actionsClassName = '',
  expandedPanel,
  className = '',
  style,
  title,
}) => {
  const resolvedPortraitSize: Exclude<PortraitSize, 'hero'> =
    portraitSize ?? (layout === 'card' && !compact ? 'md' : 'sm');
  const hasPortrait = Boolean(portraitSrc || portraitPlaceholder);

  const cardClasses = [
    'person-card',
    layout === 'row' ? 'person-card-row' : '',
    compact ? 'person-card-compact' : '',
    TONE_CLASS[tone],
    onClick ? 'person-card-interactive' : '',
    selected ? 'person-card-selected' : '',
    !expandedPanel ? className : '',
  ]
    .filter(Boolean)
    .join(' ');

  const cardEl = (
    <div
      className={cardClasses}
      style={!expandedPanel ? style : undefined}
      onClick={onClick}
      title={title}
    >
      {leading && (
        <div
          className={`person-card-leading ${hasPortrait ? '' : 'person-card-leading-solo'}`}
          onClick={onClick ? (e) => e.stopPropagation() : undefined}
        >
          {leading}
        </div>
      )}

      {/* 左区：独立放大立绘区 */}
      {hasPortrait && (
        <div className="person-card-portrait-pane">
          {portraitSrc ? (
            <Portrait
              src={portraitSrc}
              alt={portraitAlt}
              size={resolvedPortraitSize}
              boxClassName={CARD_PORTRAIT_BOX[resolvedPortraitSize]}
              scaleClassName={CARD_PORTRAIT_SCALE[resolvedPortraitSize]}
              grayscale={portraitGrayscale || portraitMuted}
              className={portraitMuted ? 'opacity-45' : ''}
              title={portraitTitle}
            />
          ) : (
            <div
              className={`${CARD_PORTRAIT_BOX[resolvedPortraitSize]} ${PLACEHOLDER_TEXT[resolvedPortraitSize]} shrink-0 border border-[rgba(31,28,24,0.18)] bg-[var(--color-paper-muted)]/75 flex items-center justify-center font-serif text-[var(--color-ink-muted)] select-none`}
              title={portraitTitle}
            >
              {portraitPlaceholder}
            </div>
          )}
        </div>
      )}

      {/* 右区：信息详情与专属操作区 */}
      <div className="person-card-main">
        <div className="person-card-info">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                <span className={`font-serif font-bold text-[var(--color-ink)] ${compact ? 'text-sm' : 'text-[15px]'} leading-snug`}>
                  {name}
                </span>
                {role && (
                  <span className="text-xs text-[var(--color-ink-soft)] leading-snug">
                    {role}
                  </span>
                )}
              </div>
              {status && (
                <div className="text-xs shrink-0 leading-snug">
                  {status}
                </div>
              )}
            </div>

            {meta && (
              <div className="text-xs text-[var(--color-ink-muted)] leading-snug">
                {meta}
              </div>
            )}

            {details && (
              <div className="text-xs text-[var(--color-ink-soft)] leading-relaxed pt-0.5">
                {details}
              </div>
            )}
          </div>

          {body && (
            <div className="pt-2 border-t border-[rgba(31,28,24,0.08)]">
              {body}
            </div>
          )}
        </div>

        {actions && (
          <div
            className={`person-card-actions ${ALIGN_CLASS[actionsAlign]} ${actionsClassName}`}
            onClick={onClick ? (e) => e.stopPropagation() : undefined}
          >
            {actions}
          </div>
        )}
      </div>
    </div>
  );

  if (!expandedPanel) return cardEl;

  return (
    <div className={className} style={style}>
      {cardEl}
      <div className="person-card-expanded">{expandedPanel}</div>
    </div>
  );
};

export interface PresidingOfficeCardProps {
  state: GameState;
  officeId: CentralOfficeId;
  layout?: PersonCardLayout;
  /** 可选覆盖职衔称谓（如「枢密使 · 掌调令」） */
  roleLabel?: string;
  /** 可选右侧状态文本（如司农寺卿「精干/称职/寻常」） */
  status?: React.ReactNode;
  /** 可选自定义详情说明；传 null 隐藏，不传则默认显示官职简述 */
  details?: React.ReactNode | null;
  /** 主责官位高亮（在任用 accent，空缺自动退为 muted） */
  primary?: boolean;
  onInspectOffice: (officeId: string) => void;
  inspectors?: ArchiveInspectors;
  actionLabel?: string;
}

/**
 * 殿阁页内主官人物卡（崇文殿、司农寺、枢密院、宗正寺等共用）
 * 统一把原散落于殿阁顶部的 .office-chip 官职条收拢为页内两分区 PersonCard。
 */
export const PresidingOfficeCard: React.FC<PresidingOfficeCardProps> = ({
  state,
  officeId,
  layout = 'row',
  roleLabel,
  status,
  details,
  primary = false,
  onInspectOffice,
  inspectors,
  actionLabel,
}) => {
  const def = CENTRAL_OFFICES[officeId];
  const slot = state.centralOffices[officeId];
  const holder = slot?.holderId ? state.officials[slot.holderId] : null;
  const resolvedDetails = details === null ? undefined : (details ?? def.summary);

  return (
    <PersonCard
      layout={layout}
      compact
      tone={!holder ? 'muted' : primary ? 'accent' : 'paper'}
      portraitSrc={getOfficePortrait(officeId)}
      portraitAlt={holder ? holder.name : def.name}
      portraitMuted={!holder}
      name={holder ? (
        inspectors?.onInspectOfficial ? (
          <PersonNameLink state={state} name={holder.name} preferredId={holder.id} kind="official" inspectors={inspectors} />
        ) : (
          holder.name
        )
      ) : (
        <span className="text-[var(--color-cinnabar)]">空缺</span>
      )}
      role={roleLabel ?? def.name}
      status={status ?? <span className="text-[var(--color-ink-muted)]">{def.department}</span>}
      meta={holder
        ? `${FACTION_META[holder.faction].name} · ${holder.age}岁 · 任 ${holder.tenureSeasons} 季`
        : `已缺 ${slot?.vacantSeasons ?? 0} 季 · 政务折损`}
      details={resolvedDetails}
      actions={(
        <button
          type="button"
          onClick={() => onInspectOffice(officeId)}
          className={`btn-base btn-sm ${holder ? 'btn-secondary' : 'btn-accent'}`}
        >
          {actionLabel ?? (holder ? '卷宗 / 任免' : '遴选补位')}
        </button>
      )}
    />
  );
};

export default PersonCard;
