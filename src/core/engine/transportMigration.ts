// 旧档迁移：为裁撤转运使之前的存档补建七道转运使槽位与在任官员。
// 独立成文件以避免 saveSystem ↔ initGame 的循环依赖。
import { DaoId, FactionId, GameState, Official } from '../types/game';
import { RAW_GEO_TABLE } from '../data/staticData';
import { SeededRng } from './rng';

const SURNAMES_QING = ['苏', '范', '韩', '欧阳', '司马', '吕', '崔', '王', '谢', '陆'];
const SURNAMES_SHEN = ['李', '郑', '卢', '高', '房', '杜', '裴', '柳', '薛', '韦'];
const GIVEN = ['崇义', '知微', '文渊', '景行', '思远', '存诚', '子和', '仲堪', '伯玉', '叔度', '元辅', '季安'];

/** 为缺少转运使槽位的道补建官员；已有则原样保留。 */
export function migrateTransportOffices(state: GameState): GameState {
  const rng = new SeededRng((state.rngSeed ?? 1) ^ 0x7a11ac);
  const usedNames = new Set<string>(Object.values(state.officials).map((o) => o.name));
  const surname = state.emperor?.surname ?? '李';

  (Object.keys(state.daos) as DaoId[]).forEach((daoId) => {
    const dao = state.daos[daoId];
    const officeId = `dao:${daoId}:transport`;
    if (dao.transportOfficeId && state.localOffices[officeId]) return;

    const faction: FactionId = rng.chance(0.6) ? 'qingliu' : 'shijia';
    const pool = faction === 'qingliu' ? SURNAMES_QING : SURNAMES_SHEN;
    let name = '';
    for (let tries = 0; tries < 30; tries++) {
      const candidate = `${rng.pick(pool)}${rng.pick(GIVEN)}`;
      if (!usedNames.has(candidate)) { name = candidate; break; }
    }
    if (!name) name = `${rng.pick(pool)}转运${rng.int(10, 99)}`;
    usedNames.add(name);

    const id = `off_${officeId}`;
    const age = rng.int(38, 58);
    const official: Official = {
      id,
      name,
      faction,
      entryPath: faction === 'qingliu' ? '科举' : '荫补',
      age,
      lifespan: Math.max(age + 12, rng.int(64, 82)),
      admin: rng.int(58, 84),
      military: rng.int(24, 52),
      prestige: rng.int(48, 76),
      ambition: rng.int(30, 70),
      loyalty: rng.int(55, 82),
      corruption: rng.int(12, 48),
      intelLevel: 0,
      status: 'active',
      officeId,
      officeLabel: `${dao.name}转运使`,
      tenureSeasons: rng.int(1, 5),
      hasHeir: rng.chance(0.82),
      bio: `户部差遣，驻${dao.name}专司粮草转运。${surname}朝旧臣之后。`,
      hometownDaoId: daoId,
      careerHistory: [{ officeId, officeLabel: `${dao.name}转运使`, startTurn: 1, seasons: 1 }],
      conductLog: [],
    };
    state.officials[id] = official;
    state.localOffices[officeId] = { officeId, holderId: id, vacantSeasons: 0 };
    dao.transportOfficeId = officeId;
  });

  return state;
}
