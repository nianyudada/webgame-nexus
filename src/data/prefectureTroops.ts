/**
 * 州府级分防驻军配置（2026-11-22 用户核定）
 * 道兵额按州府分级：京畿禁军拱卫京师、边军抗外敌、有南蛮峒之内地镇军稍多、其余镇军从简。
 * 每州府数值加总 = 所在道 initialTroops；开局写入 stationedTroops 作为分防基数。
 * 旧档缺 stationedTroops 时，地图按旧公式（军事区78%/其余22%或均分）兜底。
 *
 * 2026-12-11：分防数字改为派生显示——兵籍归道、分驻州府，道兵额增减时地图同步缩放。
 * 仍不写回 stationedTroops，旧档零迁移风险。
 */
import { RAW_GEO_TABLE } from './staticData';
import { DaoData, PrefectureData } from '../types/game';

const INITIAL_TROOPS_BY_DAO: Record<string, number> = Object.fromEntries(
  RAW_GEO_TABLE.map((d) => [d.id, d.initialTroops]),
);

const ARMY_CAP: Record<DaoData['armyType'], number> = {
  禁军: 50000,
  边军: 60000,
  镇军: 40000,
};

/** 地图“分防兵额”展示值：按本道现额相对初始兵额缩放，允许募兵补至 cap 后超过基数。 */
export function displayStationedTroops(
  pf: PrefectureData,
  dao: DaoData | undefined,
  militaryCount: number,
  prefectureCount: number,
): number {
  if (!dao) return pf.stationedTroops ?? 0;
  const legacy = pf.isMilitaryZone
    ? Math.round((dao.troops * 0.78) / Math.max(1, militaryCount))
    : militaryCount > 0
      ? Math.round((dao.troops * 0.22) / Math.max(1, prefectureCount - militaryCount))
      : Math.round(dao.troops / Math.max(1, prefectureCount));
  const base = pf.stationedTroops;
  if (base == null) return legacy; // 旧档：沿用原公式（已基于当前兵额）
  const initial = INITIAL_TROOPS_BY_DAO[dao.id] ?? base;
  if (initial <= 0) return base;
  const scaled = Math.round(base * (dao.troops ?? 0) / initial);
  return Math.max(0, Math.min(ARMY_CAP[dao.armyType] ?? 60000, scaled));
}
export const PREFECTURE_STATIONED_TROOPS: Record<string, number> = {
  // 京畿道 50,000 —— 京兆府帝都禁军核心，2 倍于他州
  pf_jingzhao: 18000,
  pf_linzhou: 8000,
  pf_zhaozhou: 8000,
  pf_yuanzhou: 8000,
  pf_xizhou: 8000,
  // 朔方道 57,000 —— 全境接壤北狄；前沿三军均等、治所定朔府略低（不与异族直接接壤）
  pf_dingshuo: 12540,
  pf_zhenrong: 14820,
  pf_anshuo: 14820,
  pf_huaishuo: 14820,
  // 瀚宁道 51,000 —— 全境接壤西戎；前沿二军均等、治所府略低
  pf_jinghan: 15300,
  pf_xuanwei: 17850,
  pf_weiyuan: 17850,
  // 青澜道 17,000 —— 无峒，治所府略高、各州均衡
  pf_minglan: 4760,
  pf_wangzhou: 4080,
  pf_yunzhou: 4080,
  pf_chunzhou: 4080,
  // 宣和道 18,000 —— 泰州有白夷峒，兵额独高
  pf_huaichuan: 4680,
  pf_ningzhou: 4320,
  pf_taizhou: 9000,
  // 泰宁道 31,000 —— 丰靖府(黑水峒)+绥州(雷公峒)高，丰州无峒较低
  pf_fengjing: 12400,
  pf_suizhou: 10850,
  pf_fengzhou: 7750,
  // 承平道 28,000 —— 熙和府(盘瓠峒)最高
  pf_xihe: 12600,
  pf_liangzhou: 8400,
  pf_songzhou: 7000,
};
