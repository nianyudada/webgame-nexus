// ===== 七道转运使 · 粮草转运与跨道划拨=====
//
// 规则（用户确认）：
//  1) 转运使为户部属官、驻道办事，官序视观察/安抚使稍杀半级，高于州府；专司钱粮转运与缺粮划拨。
//  2) 中央调拨：自京兆府常平仓发粮，损耗按该道距京兆府远近分四档。
//  3) 邻道协济：须邻道扣留自身两季军粮后仍有余粮方可成行，损耗按两道间距分三档。
//  4) 转运沿途人吃马喂，另按发粮量计脚价银，由国库支付；粮、银任一不足则不发。
//
// 所有金额按 ECONOMY_SCALE=20 的尺度计；文案统一以 formatGrain / formatSilver 呈现。

import { DaoId, GameState } from '../types/game';
import { RAW_GEO_TABLE } from '../data/staticData';
import {
  ECONOMY_SCALE, GRAIN_PER_SILVER_FREIGHT, canPayWithGrainFallback, formatGrain, formatSilver, payWithGrainFallback,
} from './economyScale';
import { transportOfficialEffect } from './officeDutySystem';
import { sinongOutlineTransportAdjustment } from './sinongOutlineSystem';

export type TransportMode = 'central' | 'neighbor';

/** 一道可行的转运报价；折上选项即按此报价执行，避免文案与实际扣数不一致。 */
export interface TransportQuote {
  id: string;
  mode: TransportMode;
  fromDaoId?: DaoId;
  /** 发出粮数（含在途损耗） */
  sent: number;
  lossRate: number;
  /** 到达本道的粮数 */
  received: number;
  /** 脚价银（国库支付） */
  freight: number;
  /** 来源是否够发；不足时选项仍显示但批次标"不足" */
  available: boolean;
  label: string;
  hint: string;
}

/** 京兆府（京畿道治所）地图坐标，与 staticData 一致 */
const CAPITAL_X = 430;
const CAPITAL_Y = 255;

/** 转运台账条目：供大朝会、年度总录与转运使问对引用 */
export interface TransportLedgerEntry {
  turn: number;
  mode: TransportMode;
  fromName: string;
  toDaoId: DaoId;
  toName: string;
  sent: number;
  received: number;
  freight: number;
}

function daoCoord(daoId: DaoId): { x: number; y: number } | undefined {
  const raw = RAW_GEO_TABLE.find((d) => d.id === daoId);
  return raw ? { x: raw.mapX, y: raw.mapY } : undefined;
}

/** 该道治所距京兆府的直线里数（取整），用于中央调拨损耗分档 */
export function distanceFromCapital(daoId: DaoId): number {
  const c = daoCoord(daoId);
  if (!c) return 0;
  return Math.round(Math.hypot(c.x - CAPITAL_X, c.y - CAPITAL_Y));
}

/** 两道治所间距（取整），用于邻道协济损耗分档 */
export function distanceBetween(a: DaoId, b: DaoId): number {
  const ca = daoCoord(a);
  const cb = daoCoord(b);
  if (!ca || !cb) return 0;
  return Math.round(Math.hypot(ca.x - cb.x, ca.y - cb.y));
}

/**
 * 中央调拨损耗：距京兆府越远，人吃马喂越久。
 * 0（京畿本道）5% ／ <120 12% ／ <160 15% ／ ≥160 18%。
 * 口径说明：此处 <120/<160 专用于脚价与途耗；sinongSystem 的 <130/<180 用于工程工期
 * 两套阈值服务不同结算，不共用同一档位表。
 */
export function centralLossRate(daoId: DaoId): number {
  const d = distanceFromCapital(daoId);
  if (d === 0) return 0.05;
  if (d < 120) return 0.12;
  if (d < 160) return 0.15;
  return 0.18;
}

/** 邻道协济损耗：<100 8% ／ <200 12% ／ ≥200 16%。 */
export function neighborLossRate(from: DaoId, to: DaoId): number {
  const d = distanceBetween(from, to);
  if (d < 100) return 0.08;
  if (d < 200) return 0.12;
  return 0.16;
}

/**
 * 边军本道应担半数粮饷的实际入仓征收比例（明示口径）。
 * 从 simulation.ts 上移至此，供军粮负担与转运口径统一取用。
 */
export const BORDER_LOCAL_COLLECT_RATIO = 0.42;

/** 转运目标储备季数：把缺粮道一次补到两季军粮，避免"每季刚好补一季、每季又缺"的空转。 */
export const TRANSPORT_BUFFER_SEASONS = 2;

/** 本道名义下一季须自筹的军粮（全额口径，供问对展示"应筹"数） */
export function localGrainNeed(dao: GameState['daos'][DaoId]): number {
  if (dao.armyType === '禁军') return 0;
  return Math.round(dao.troops * 0.055 * ECONOMY_SCALE);
}

/**
 * 本道每季实际军粮负担（A2 口径）：
 * 边军名义应担半数，但其中仅 42% 实征本道仓储、余者朝廷以现银暗补（见 simulation.ts 边军扣粮段）
 * 镇军全额自筹；禁军全额出国库故为 0。请拨阈值与本道储备一律按此实际负担计
 * 消除"边军存粮够一季半仍被判缺粮"的虚警。
 */
export function localGrainBurden(dao: GameState['daos'][DaoId]): number {
  if (dao.armyType === '禁军') return 0;
  const full = localGrainNeed(dao);
  return dao.armyType === '边军' ? Math.round(full * BORDER_LOCAL_COLLECT_RATIO) : full;
}

/**
 * 转运应补缺口：把本道仓储补到「两季实际军粮负担」水位。
 * 缺粮折的触发看一季负担（低于一季才上折），但发粮量按两季缺口计。
 */
export function transportGap(state: GameState, daoId: DaoId): number {
  const dao = state.daos[daoId];
  if (!dao) return 0;
  const targetStock = localGrainBurden(dao) * TRANSPORT_BUFFER_SEASONS;
  return Math.max(0, Math.round(targetStock - dao.grainStock));
}

/**
 * 邻道可协济余粮：先扣留自身两季军粮（按实际负担），余者方可外调。
 * 禁军道无本道军粮负担，但同样留一季行政仓储基量（边 1900 / 内 800 石 ×20）。
 */
export function daoGrainSurplus(state: GameState, daoId: DaoId): number {
  const dao = state.daos[daoId];
  if (!dao) return 0;
  const reserve = localGrainBurden(dao) * TRANSPORT_BUFFER_SEASONS + (dao.isFrontier ? 1900 : 800) * ECONOMY_SCALE;
  return Math.max(0, Math.round(dao.grainStock - reserve));
}

/** 脚价银：人吃马喂，中央每石 0.02 两，邻道每石 0.025 两（挑夫骡马、沿途供给） */
function freightFor(mode: TransportMode, sent: number): number {
  return Math.max(1, Math.round(sent * (mode === 'central' ? 0.02 : 0.025)));
}

function needLabel(daoId: DaoId, received: number, lossRate: number, freight: number, available: boolean): string {
  const suffix = available ? '' : '（来源不足，此议难行）';
  return `实到 ${formatGrain(received)}，沿途不无耗损，脚价 ${formatSilver(freight)}${suffix}`;
}

/**
 * 为缺粮道生成中央调拨 + 最多两条邻道协济的报价。
 * @param shortfall 本道补足目标储备水位的缺口（石）；调用方传 transportGap（两季缓冲缺口）
 *                  一次转运可支撑约两季。
 */
export function buildTransportQuotes(state: GameState, targetDaoId: DaoId, shortfall: number): TransportQuote[] {
  const quotes: TransportQuote[] = [];
  const target = state.daos[targetDaoId];
  if (!target || shortfall <= 0) return quotes;

  // 转运使治才/操守：在距离定额之上修正途耗，脚价按操守虚报程度放大。
  // 司农寺岁计「转运纾困」只在原定额上酌减，不替代转运使本职。
  const eff = transportOfficialEffect(state, targetDaoId);
  const outlineAdj = sinongOutlineTransportAdjustment(state);
  const adjusted = (rate: number) => Math.min(0.24, Math.max(0.01, rate + eff.lossDelta + outlineAdj.lossDelta));
  const sentFor = (lossRate: number) => Math.max(1, Math.ceil(shortfall / (1 - lossRate)));

  // 中央调拨：自京兆府常平仓发粮
  {
    const lossRate = adjusted(centralLossRate(targetDaoId));
    const sent = sentFor(lossRate);
    const received = Math.round(sent * (1 - lossRate));
    const freight = Math.max(1, Math.round(freightFor('central', sent) * eff.freightFactor * outlineAdj.freightMultiplier));
    const available = state.grain >= sent && canPayWithGrainFallback(state, freight);
    quotes.push({
      id: 'central',
      mode: 'central',
      sent,
      lossRate,
      received,
      freight,
      available,
      label: '请朝廷自京兆府调拨常平仓粮',
      hint: needLabel(targetDaoId, received, lossRate, freight, available),
    });
  }

  // 邻道协济：先取运程最近者，均须留足自身两季军粮方得成行。
  const donorIds = (Object.keys(state.daos) as DaoId[])
    .filter((id) => id !== targetDaoId && daoGrainSurplus(state, id) > 0)
    .sort((a, b) => distanceBetween(a, targetDaoId) - distanceBetween(b, targetDaoId))
    .slice(0, 2);

  donorIds.forEach((fromId) => {
    const lossRate = adjusted(neighborLossRate(fromId, targetDaoId));
    const wantSent = sentFor(lossRate);
    const surplus = daoGrainSurplus(state, fromId);
    const sent = Math.min(wantSent, surplus);
    const received = Math.round(sent * (1 - lossRate));
    const freight = Math.max(1, Math.round(freightFor('neighbor', sent) * eff.freightFactor * outlineAdj.freightMultiplier));
    const available = canPayWithGrainFallback(state, freight) && sent >= Math.ceil(shortfall * 0.5);
    const fromName = state.daos[fromId].name;
    quotes.push({
      id: `neighbor:${fromId}`,
      mode: 'neighbor',
      fromDaoId: fromId,
      sent,
      lossRate,
      received,
      freight,
      available,
      label: `乞${fromName}协济`,
      hint: needLabel(fromId, received, lossRate, freight, available),
    });
  });

  // 方案A：把转运使才具的定性说明接进每条报价提示，换能吏/贪吏在折上可感知。
  // 只追加中文定性、不新增系数；「转运如常」不显示，避免噪声。
  if (eff.note !== '转运如常') {
    quotes.forEach((q) => { q.hint = `${q.hint}（${eff.note}）`; });
  }

  return quotes;
}

export interface TransportExecution {
  ok: boolean;
  note: string;
}

/**
 * 执行一笔转运划拨。调用方须先 cloneState。
 * 扣发方粮、国库脚价，收粮方入仓；任一不足则不改状态并回报原因。
 */
export function executeTransport(state: GameState, quote: TransportQuote, targetDaoId: DaoId): TransportExecution {
  const target = state.daos[targetDaoId];
  if (!target) return { ok: false, note: '本道已不存在的划拨请求，作罢。' };

  if (!canPayWithGrainFallback(state, quote.freight)) {
    return { ok: false, note: `国库银 ${formatSilver(state.treasury)} 与常平仓可折粮皆不足，脚价 ${formatSilver(quote.freight)} 无从支给，转运暂缓。` };
  }
  // 脚价折粮与中央发粮同出常平仓：先按合计校验库存，杜绝同批粮被支出两次
  const freightGrainShort = Math.max(0, quote.freight - state.treasury) * GRAIN_PER_SILVER_FREIGHT;
  if (quote.mode === 'central' && state.grain < quote.sent + freightGrainShort) {
    return { ok: false, note: `常平仓仅余 ${formatGrain(state.grain)}，不足以发 ${formatGrain(quote.sent)} 并折付脚价，转运暂缓。` };
  }
  if (quote.mode !== 'central' && state.grain < freightGrainShort) {
    return { ok: false, note: `常平仓仅余 ${formatGrain(state.grain)}，不足以折付脚价，转运暂缓。` };
  }
  if (quote.mode !== 'central') {
    const source = quote.fromDaoId ? state.daos[quote.fromDaoId] : undefined;
    if (!source || source.grainStock < quote.sent) {
      return { ok: false, note: `${source?.name ?? '来源道'}仓储不足，协济作罢。` };
    }
  }

  // 前置合计校验已通过：先结脚价，再扣发粮，脚价失败时发粮尚未扣除、无需回滚
  const grainForFreight = payWithGrainFallback(state, quote.freight);
  if (grainForFreight < 0) {
    return { ok: false, note: '脚价折粮结算失败，转运未发。' };
  }
  if (quote.mode === 'central') {
    state.grain -= quote.sent;
  } else {
    state.daos[quote.fromDaoId!].grainStock -= quote.sent;
  }
  target.grainStock += quote.received;

  const fromName = quote.mode === 'central' ? '京兆府常平仓' : state.daos[quote.fromDaoId!].name;
  const entry: TransportLedgerEntry = {
    turn: state.turn,
    mode: quote.mode,
    fromName,
    toDaoId: targetDaoId,
    toName: target.name,
    sent: quote.sent,
    received: quote.received,
    freight: quote.freight,
  };
  state.transportLedger = [entry, ...(state.transportLedger ?? [])].slice(0, 60);

  return {
    ok: true,
    note: `自${fromName}发粮 ${formatGrain(quote.sent)}，沿途不无耗损，${target.name}实收 ${formatGrain(quote.received)}；脚价 ${formatSilver(quote.freight)}${grainForFreight > 0 ? `以常平仓粮 ${formatGrain(grainForFreight)} 折兑` : '由国库支给'}。`,
  };
}

/** 供转运使问对展示的定额说明（不暴露内部随机数） */
export function describeTransportRules(daoId: DaoId): string {
  const d = distanceFromCapital(daoId);
  const rate = centralLossRate(daoId);
  const lossWord = rate >= 0.18 ? '耗损较剧' : rate >= 0.15 ? '耗损不轻' : rate >= 0.12 ? '略有耗损' : '所耗有限';
  return `本道距京兆府约 ${d} 里，朝廷调拨粮草${lossWord}；邻道协济则视两道远近，另计脚价。`;
}
