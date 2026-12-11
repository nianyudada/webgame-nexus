// ===== 《御衡》V1.4：州府级失守系统所需的两张静态表 =====
// 1) 人工校正的州府邻接表：异族攻势只能沿接壤州府逐府推进，不得越过腹地。
//    依据 StrategicMap 的 25 府/州/军多边形共享边解析后人工校正
//    （地图外廓大边会让 pf_songzhou 等被误判为“处处接壤”，故不采用机器结果）。
// 2) 异族入侵入口：异族据点/已失守州府的初始接壤对象，攻势由此登陆。

import { DaoId, FrontierFactionId } from '../types/game';

/**
 * 25 州府邻接（无向，双向可走）
 * V1.4 修订：按用户对照游戏地图逐府核定的"东/南/西/北接壤表"整表替换（2026-11-22）。
 * 旧表由地图多边形共享边自动推导，外廓大边把 pf_songzhou（嵩州）误判为处处接壤；
 * 新表为人工核定版，全部双向对称，共 50 条接壤边。
 */
export const PREFECTURE_ADJACENCY: Record<string, string[]> = {
  // 瀚宁道
  pf_xuanwei: ['pf_jinghan', 'pf_weiyuan'], // 宣威军: 靖瀚府、威远军
  pf_weiyuan: ['pf_xuanwei', 'pf_jinghan', 'pf_liangzhou'], // 威远军: 宣威军、靖瀚府、良州
  pf_jinghan: ['pf_xuanwei', 'pf_weiyuan', 'pf_zhenrong', 'pf_dingshuo', 'pf_linzhou', 'pf_xihe'], // 靖瀚府: 宣威军、威远军、镇戎军、定朔府、临州、熙和府
  // 承平道
  pf_xihe: ['pf_jinghan', 'pf_yuanzhou', 'pf_fengjing', 'pf_songzhou', 'pf_liangzhou'], // 熙和府: 靖瀚府、元州、丰靖府、嵩州、良州
  pf_liangzhou: ['pf_weiyuan', 'pf_xihe', 'pf_songzhou'], // 良州: 威远军、熙和府、嵩州
  pf_songzhou: ['pf_xihe', 'pf_liangzhou', 'pf_fengzhou'], // 嵩州: 熙和府、良州、丰州
  // 京畿道（腹地，帝都所在；京兆府失守即亡国）
  pf_jingzhao: ['pf_xizhou', 'pf_yuanzhou', 'pf_zhaozhou'], // 京兆府: 熙州、元州、昭州
  pf_linzhou: ['pf_jinghan', 'pf_zhaozhou', 'pf_yuanzhou', 'pf_dingshuo'], // 临州: 靖瀚府、昭州、元州、定朔府
  pf_zhaozhou: ['pf_jingzhao', 'pf_linzhou', 'pf_wangzhou', 'pf_xizhou', 'pf_huaishuo', 'pf_dingshuo'], // 昭州: 京兆府、临州、望州、熙州、怀朔军、定朔府
  pf_yuanzhou: ['pf_xihe', 'pf_jingzhao', 'pf_linzhou', 'pf_xizhou', 'pf_fengjing'], // 元州: 熙和府、京兆府、临州、熙州、丰靖府
  pf_xizhou: ['pf_jingzhao', 'pf_zhaozhou', 'pf_yuanzhou', 'pf_yunzhou', 'pf_fengjing', 'pf_ningzhou'], // 熙州: 京兆府、昭州、元州、云州、丰靖府、宁州
  // 朔方道（北狄入口）
  pf_dingshuo: ['pf_jinghan', 'pf_linzhou', 'pf_zhaozhou', 'pf_huaishuo', 'pf_anshuo', 'pf_zhenrong'], // 定朔府: 靖瀚府、临州、昭州、怀朔军、安朔军、镇戎军
  pf_zhenrong: ['pf_jinghan', 'pf_dingshuo', 'pf_anshuo'], // 镇戎军: 靖瀚府、定朔府、安朔军
  pf_anshuo: ['pf_dingshuo', 'pf_zhenrong', 'pf_huaishuo'], // 安朔军: 定朔府、镇戎军、怀朔军
  pf_huaishuo: ['pf_zhaozhou', 'pf_dingshuo', 'pf_anshuo', 'pf_wangzhou'], // 怀朔军: 昭州、定朔府、安朔军、望州
  // 青澜道
  pf_minglan: ['pf_chunzhou', 'pf_wangzhou'], // 明澜府: 淳州、望州
  pf_wangzhou: ['pf_zhaozhou', 'pf_huaishuo', 'pf_minglan', 'pf_yunzhou'], // 望州: 昭州、怀朔军、明澜府、云州
  pf_yunzhou: ['pf_xizhou', 'pf_wangzhou', 'pf_chunzhou', 'pf_huaichuan', 'pf_ningzhou'], // 云州: 熙州、望州、淳州、怀川府、宁州
  pf_chunzhou: ['pf_minglan', 'pf_yunzhou', 'pf_huaichuan'], // 淳州: 明澜府、云州、怀川府
  // 宣和道
  pf_huaichuan: ['pf_yunzhou', 'pf_chunzhou', 'pf_taizhou', 'pf_ningzhou'], // 怀川府: 云州、淳州、泰州、宁州
  pf_ningzhou: ['pf_xizhou', 'pf_yunzhou', 'pf_huaichuan', 'pf_taizhou', 'pf_fengjing'], // 宁州: 熙州、云州、怀川府、泰州、丰靖府
  pf_taizhou: ['pf_huaichuan', 'pf_ningzhou', 'pf_suizhou'], // 泰州: 怀川府、宁州、绥州
  // 泰宁道（南蛮入口）
  pf_fengjing: ['pf_xihe', 'pf_yuanzhou', 'pf_xizhou', 'pf_ningzhou', 'pf_fengzhou', 'pf_suizhou'], // 丰靖府: 熙和府、元州、熙州、宁州、丰州、绥州
  pf_fengzhou: ['pf_songzhou', 'pf_fengjing', 'pf_suizhou'], // 丰州: 嵩州、丰靖府、绥州
  pf_suizhou: ['pf_taizhou', 'pf_fengjing', 'pf_fengzhou'], // 绥州: 泰州、丰靖府、丰州
};

/**
 * 异族入侵登陆点：仅列出**真正与异族据点接壤**的州府，开局即为前沿。
 * 2026-12-11 修正：旧表误把治所府城当入口——定朔府/靖瀚府不与异族直接接壤，
 * 须待外围军寨失守后才成为前沿（见 prefectureTroops.ts 的分防说明与 staticData 的隘口方向）。
 */
export const INVASION_ENTRY_PREFECTURES: Record<FrontierFactionId, string[]> = {
  // 北狄：近塞牧地南下，直接面对镇戎/安朔/怀朔三座边寨；定朔府是寨后治所
  beidi: ['pf_zhenrong', 'pf_anshuo', 'pf_huaishuo'],
  // 西戎：不直接接壤任何州府——石门隘/赤岭口/断云口三隘横亘在宣威、威远之前。
  // 三隘失守并经一季反应窗口后，宣威/威远才暴露为前沿（见 occupationSystem.isXirongPassGateOpen）。
  xirong: [],
  // 南蛮：四大峒所在州——黑水峒→丰靖府、雷公峒→绥州、盘瓠峒→熙和府、白夷峒→泰州
  nanman: ['pf_fengjing', 'pf_suizhou', 'pf_xihe', 'pf_taizhou'],
};

/** 南蛮不得进犯的州府（帝都及北方诸道；宣和道仅开放白夷峒所在的泰州，怀川/宁州仍禁） */
export const NANMAN_FORBIDDEN_PREFECTURES: string[] = [
  'pf_jingzhao', 'pf_linzhou', 'pf_zhaozhou', 'pf_yuanzhou', 'pf_xizhou',
  'pf_dingshuo', 'pf_zhenrong', 'pf_anshuo', 'pf_huaishuo',
  'pf_jinghan', 'pf_xuanwei', 'pf_weiyuan',
  'pf_wangzhou', 'pf_minglan', 'pf_yunzhou', 'pf_chunzhou',
  'pf_huaichuan', 'pf_ningzhou',
];

/** 取某道初始治所（该道第一个 type==='府' 的州府）——由 staticData 在初始化时写入 dao.originalSeatPfId */
export function inferSeatPrefectureId(prefectures: { id: string; daoId: string; type: string }[], daoId: DaoId): string | undefined {
  const inDao = prefectures.filter((p) => p.daoId === daoId);
  return (inDao.find((p) => p.type === '府') ?? inDao[0])?.id;
}
