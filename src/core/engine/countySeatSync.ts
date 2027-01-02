/**
 * 县级官实体离任 → county 平铺字段回写
 *
 * 根因：县级官实体（知县 `county:${countyId}`、县尉 `county:${countyId}:marshal`）在自然死亡/赐死/株连/致仕/丁忧/考课削职
 * 时，只把 Official 标为非在任、清 officeId，但 county 的知县/县尉平铺字段未被清空
 * 确保官员卸任/身故时同步清理县署平铺字段，避免出现幽灵在任。
 * 会清平铺字段。本模块提供统一回写出口，供所有实体离任入口调用。
 *
 * 幂等：仅当平铺字段仍指向该实体（id 或姓名一致）才清，避免批量处罚重复调用误伤继任者。
 * 知县出缺置 vacantSeasons=1 触发举荐折；县尉出缺仅清 mar_*，不占用知县缺额计数。
 */
import { GameState, Official } from '../types/game';
import { effectiveStats } from './officialCapacity';

/** 由官员实体的 officeId / 平铺字段反查所属 county */
function countyOf(state: GameState, off: Official) {
  const id = off.officeId;
  if (id?.startsWith('county:')) {
    // 县尉为 county:<id>:marshal，先剥离 :marshal 后缀直接命中所属县，避免先失配再回退遍历
    const cid = id.slice(7).split(':')[0];
    if (state.counties[cid]) return state.counties[cid];
  }
  // officeId 已被前置逻辑清空时，按 id/姓名反查（覆盖 clearSlot 先清 officeId 的调用序）
  return Object.values(state.counties).find((c) =>
    (c.magistrateOfficialId && c.magistrateOfficialId === off.id) ||
    (c.magistrateId && c.magistrateId === off.id) ||
    (c.marshalOfficialId && c.marshalOfficialId === off.id) ||
    (c.marshalId && c.marshalId === off.id) ||
    (c.magistrateName && c.magistrateName === off.name) ||
    (c.marshalName && c.marshalName === off.name)
  );
}

/**
 * 实体离任时同步清 county 平铺字段。
 * @param reason 仅用于占位与将来编年，不改变清字段行为
 * @returns 是否实际清了某县的席位
 */
export function vacateCountySeat(
  state: GameState,
  off: Official,
  reason: 'battle_death' | 'death' | 'execute' | 'retirement' | 'mourning' | 'dismissal' | 'transfer',
): boolean {
  if (!state.counties) return false;
  const c = countyOf(state, off);
  if (!c) return false;

  const isMarshal = off.countyRole === 'marshal'
    || (c.marshalOfficialId && c.marshalOfficialId === off.id)
    || (c.marshalId && c.marshalId === off.id)
    || (c.marshalName && c.marshalName === off.name && !c.marshalOfficialId && !c.marshalId);

  if (isMarshal) {
    // 县尉：仅当平铺字段仍指向本人才清（幂等）
    const pointsToMe = (c.marshalOfficialId === off.id) || (c.marshalId === off.id)
      || (!c.marshalOfficialId && !c.marshalId && c.marshalName === off.name);
    if (!pointsToMe) return false;
    c.marshalId = null;
    c.marshalOfficialId = undefined;
    c.marshalName = null;
    c.marshalFaction = null;
    c.marshalMilitary = 0;
    c.marshalCorruption = 0;
    c.marshalTenure = 0;
    return true;
  }

  // 知县/寨主/堡监押：仅当平铺字段仍指向本人才清
  const pointsToMe = (c.magistrateOfficialId === off.id) || (c.magistrateId === off.id)
    || (c.magistrateName && c.magistrateName === off.name);
  if (!pointsToMe) return false;
  c.magistrateId = null;
  c.magistrateOfficialId = undefined;
  c.magistrateName = null;
  c.magistrateFaction = null;
  c.magistrateTenure = 0;
  c.magistratePersonality = undefined;
    // 出缺计数：仅 death/retirement/mourning/dismissal/execute 置 1
  if (reason !== 'transfer' && (c.vacantSeasons ?? 0) <= 0) c.vacantSeasons = 1;
  return true;
}

/**
 * 落位到县级席位时回写 county 平铺字段（与 vacateCountySeat 成对）。
 * 单一真相源：授职主函数 appointToOffice、考课规划 appraisalCyclePlanner 共用，
 * 避免县席平铺字段与官员实体脱节。
 */
export function fillCountySeat(state: GameState, off: Official, officeId: string): void {
  if (!officeId.startsWith('county:') || !state.counties) return;
  const m = /^county:([^:]+?)(:marshal)?$/.exec(officeId);
  if (!m) return;
  const c = state.counties[m[1]];
  if (!c) return;
  const isMarshal = Boolean(m[2]);
  off.countyRole = isMarshal ? 'marshal' : 'magistrate';
  off.hometownDaoId = c.daoId;
  if (isMarshal) {
    c.marshalId = off.id;
    c.marshalOfficialId = off.id;
    c.marshalName = off.name;
    c.marshalFaction = off.faction;
    c.marshalMilitary = off.military;
    c.marshalCorruption = off.corruption;
    c.marshalTenure = 0;
    c.marshalPersonality = off.personality;
  } else {
    c.magistrateId = off.id;
    c.magistrateOfficialId = off.id;
    c.magistrateName = off.name;
    c.magistrateFaction = off.faction;
    c.magistrateAdmin = off.admin;
    c.magistrateCorruption = off.corruption;
    c.magistrateTenure = 0;
    c.magistratePersonality = off.personality;
    c.vacantSeasons = 0;
    c.underInvestigation = false;
  }
}

/**
 * 实体属性 → county 平铺快照回写
 *
 * 根因：季度田赋/商税/巡辑读 county.magistrateAdmin、marshalMilitary 等平铺快照
 * 而跨年老化只改 Official.admin/military，从不回写，长期对局里「卷宗里的官员」
 * 与「实际计税用的属性」越差越远。挽留超龄的隐性降效也经 effectiveStats 计入快照。
 *
 * 只同步能力与操守；任期、在任状态、缺额计数仍由 simulation 统一管理。
 * 纯赋值、不掷骰；仅按 id 匹配，避免同名误伤继任者。
 */
export function syncCountyOfficialSnapshot(state: GameState, off: Official): void {
  if (!state.counties || off.status === 'dead') return;
  const stats = effectiveStats(off);
  const corruption = Math.round(off.corruption ?? 30);
  for (const c of Object.values(state.counties)) {
    if (c.marshalOfficialId === off.id || c.marshalId === off.id) {
      c.marshalMilitary = Math.round(stats.military);
      c.marshalCorruption = corruption;
      return;
    }
    if (c.magistrateOfficialId === off.id || c.magistrateId === off.id) {
      c.magistrateAdmin = Math.round(stats.admin);
      c.magistrateCorruption = corruption;
      return;
    }
  }
}
