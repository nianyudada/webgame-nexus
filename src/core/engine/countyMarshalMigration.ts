// 旧档迁移：为县尉字段加入前的存档补建各县县尉。
// 独立成文件以避免 saveSystem ↔ initGame 的循环依赖。
import { FactionId, GameState } from '../types/game';
import { GIVEN_NAMES, SURNAMES } from '../data/staticData';
import { SeededRng } from './rng';

/** 字符串稳定哈希（FNV-1a 32-bit），用于按 county.id 派生确定性种子。 */
function hashId(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * 为缺少县尉的普通县补建县尉；寨/堡本身为武职，不另设。
 * 已有 marshalName 的县原样保留，避免覆盖玩家档案。
 */
export function migrateCountyMarshals(state: GameState): GameState {
  const usedNames = new Set<string>([
    ...Object.values(state.officials).map((o) => o.name),
    ...Object.values(state.counties).map((c) => c.magistrateName).filter((n): n is string => !!n),
    ...Object.values(state.counties).map((c) => c.marshalName).filter((n): n is string => !!n),
  ]);
  const surname = state.emperor?.surname ?? '李';

  Object.values(state.counties).forEach((c) => {
    if (c.type !== '县' || c.marshalName) return;

    const rng = new SeededRng((state.rngSeed ?? 1) ^ hashId(c.id) ^ 0x3a5c7d);
    const faction: 'xungui' | 'shijia' | 'qingliu' = rng.chance(0.55) ? 'xungui' : rng.pick<'shijia' | 'qingliu'>(['shijia', 'qingliu']);
    const surnamePool = SURNAMES[faction].filter((s: string) => s !== surname);
    const givenPool = faction === 'xungui' ? GIVEN_NAMES.martial : GIVEN_NAMES.scholar;

    let name = '';
    for (let tries = 0; tries < 40; tries++) {
      const candidate = `${rng.pick(surnamePool)}${rng.pick(givenPool)}`;
      if (!usedNames.has(candidate)) { name = candidate; break; }
    }
    if (!name) {
      for (const s of surnamePool) {
        for (const g of givenPool) {
          const candidate = `${s}${g}`;
          if (!usedNames.has(candidate)) { name = candidate; break; }
        }
        if (name) break;
      }
    }
    if (!name) name = `${rng.pick(surnamePool)}县尉${rng.int(10, 99)}`;
    usedNames.add(name);

    c.marshalId = `mar_marshal_${c.id}`;
    c.marshalName = name;
    c.marshalFaction = faction;
    c.marshalMilitary = rng.int(58, 84);
    c.marshalCorruption = rng.int(10, 44);
    c.marshalTenure = rng.int(1, 7);
  });

  return state;
}
