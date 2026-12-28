/**
 * 祖制任命红线单一真相源
 *
 * 背景：荐举折候选池（nominationSystem）与正式任命链（simulation.appointToOffice）
 * 各自维护一套「谁能授此官」的祖制判定，口径分裂导致两类穿帮：
 * 1) 举荐折列出「后族」候选，玩家选了才在任命链被「后族不得典兵」打回
 * 2) 边镇经略使（dao:*:expedition）的「须勋贵」红线只对中央官生效
 *     清流武官混进候选，选后同样被拒。
 *
 * 本模块只放两条可共用的纯判定（读 state、不掷骰、不改状态）：
 * isMilitaryCommandOffice：是否军职/兵权岗位（含核心军职与一切边镇武职）
 * isFrontierCommandOffice：是否边镇兵权岗位（须勋贵专任）。
 * 候选池与任命链同时调用，保证「折子里出现的人一定授得成」。
 */
import type { GameState } from '../types/game';

/** 中央核心军职：后族不得掌（原 FORBIDDEN_EUNUCH_OFFICES 口径） */
const CORE_MILITARY_OFFICES: ReadonlySet<string> = new Set([
  'shumishi', 'bingbu', 'dianqiansi',
]);

/**
 * 是否军职/兵权岗位——后族典兵红线的作用范围。
 * 覆盖：中央三军职 + 道级经略使/防御使(边) + 府州兵马职(边) + 县尉 + 边寨主/堡监押。
 */
export function isMilitaryCommandOffice(state: GameState, officeId: string): boolean {
  if (CORE_MILITARY_OFFICES.has(officeId)) return true;
  const parts = officeId.split(':');
  if (parts[0] === 'dao') {
    const dao = state.daos[parts[1] as keyof typeof state.daos];
    if (parts[2] === 'expedition') return true; // 经略使：一律边镇兵权
    if (parts[2] === 'defense') return Boolean(dao?.isFrontier);
    return false; // civil / transport 非兵权
  }
  if (parts[0] === 'pf') {
    const pf = state.prefectures[parts[1]];
    const dao = pf ? state.daos[pf.daoId as keyof typeof state.daos] : undefined;
    return Boolean(dao?.isFrontier) && parts[2] !== 'gov'; // 边镇府州兵马职
  }
  if (parts[0] === 'county') {
    const county = state.counties[parts[1]];
    if (parts[2] === 'marshal') return true; // 县尉掌兵
    return Boolean(county?.isFrontierFort); // 边寨主/堡监押
  }
  return false;
}

/**
 * 是否边镇兵权岗位——「按制须由勋贵充任」的作用范围。
 * 与 getOfficeMeta.isFrontierMilitary 的岗位口径对齐（经略使/边镇防御使/县尉/边寨/边镇府州兵马职）。
 */
export function isFrontierCommandOffice(state: GameState, officeId: string): boolean {
  const parts = officeId.split(':');
  if (parts[0] === 'dao') {
    const dao = state.daos[parts[1] as keyof typeof state.daos];
    if (parts[2] === 'expedition') return true;
    if (parts[2] === 'defense') return Boolean(dao?.isFrontier);
    return false;
  }
  if (parts[0] === 'pf') {
    const pf = state.prefectures[parts[1]];
    const dao = pf ? state.daos[pf.daoId as keyof typeof state.daos] : undefined;
    return Boolean(dao?.isFrontier) && parts[2] !== 'gov';
  }
  if (parts[0] === 'county') {
    const county = state.counties[parts[1]];
    const dao = county ? state.daos[county.daoId as keyof typeof state.daos] : undefined;
    // 县尉与寨主/堡监押等武官仅边境道锁勋贵；内地县尉不限派系。
    return Boolean(dao?.isFrontier);
  }
  return false;
}

/**
 * 后族典兵祖制红线：后妃之父同族不得掌任何军职/兵权岗位。
 * 候选池与任命链共用，避免「举荐折列出、任命时打回」。
 */
export function isConsortBarredFromOffice(state: GameState, officeId: string, isConsortClan: boolean): boolean {
  return isConsortClan && isMilitaryCommandOffice(state, officeId);
}
