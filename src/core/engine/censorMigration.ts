// v2.0 旧档迁移：为新增监察御史之前的存档补建七道监察御史槽位与在任官员。
// 独立成文件以避免 saveSystem ↔ initGame 的循环依赖（与 transportMigration 同构）。
import { DaoId, FactionId, GameState, Official } from '../types/game';
import { SeededRng } from './rng';

const SURNAMES_QING = ['苏', '范', '韩', '欧阳', '司马', '吕', '崔', '王', '谢', '陆'];
const SURNAMES_SHEN = ['李', '郑', '卢', '高', '房', '杜', '裴', '柳', '薛', '韦'];
const GIVEN = ['崇义', '知微', '文渊', '景行', '思远', '存诚', '子和', '仲堪', '伯玉', '叔度', '元辅', '季安'];

/** 为缺少监察御史槽位的道补建官员；已有则原样保留。 */
export function migrateCensorOffices(state: GameState): GameState {
  const rng = new SeededRng((state.rngSeed ?? 1) ^ 0x3c9e17);
  const usedNames = new Set<string>(Object.values(state.officials).map((o) => o.name));
  const surname = state.emperor?.surname ?? '李';

  (Object.keys(state.daos) as DaoId[]).forEach((daoId) => {
    const dao = state.daos[daoId];
    const officeId = `dao:${daoId}:censor`;
    if (dao.censorOfficeId && state.localOffices[officeId]) return;

    const faction: FactionId = rng.chance(0.7) ? 'qingliu' : 'shijia';
    const pool = faction === 'qingliu' ? SURNAMES_QING : SURNAMES_SHEN;
    let name = '';
    for (let tries = 0; tries < 30; tries++) {
      const candidate = `${rng.pick(pool)}${rng.pick(GIVEN)}`;
      if (!usedNames.has(candidate)) { name = candidate; break; }
    }
    if (!name) name = `${rng.pick(pool)}御史${rng.int(10, 99)}`;
    usedNames.add(name);

    const id = `off_${officeId}`;
    const age = rng.int(36, 56);
    const official: Official = {
      id,
      name,
      faction,
      entryPath: faction === 'qingliu' ? '科举' : '荫补',
      age,
      lifespan: Math.max(age + 12, rng.int(64, 82)),
      admin: rng.int(60, 86),
      military: rng.int(20, 48),
      prestige: rng.int(50, 78),
      ambition: rng.int(30, 70),
      loyalty: rng.int(58, 85),
      corruption: rng.int(8, 34), // 监察官取清望之臣，贪墨偏低
      intelLevel: 0,
      status: 'active',
      officeId,
      officeLabel: `${dao.name}监察御史`,
      tenureSeasons: rng.int(1, 5),
      hasHeir: rng.chance(0.82),
      bio: `御史台派驻${dao.name}监察官员之言官，${surname}朝清流。`,
      hometownDaoId: daoId,
      careerHistory: [{ officeId, officeLabel: `${dao.name}监察御史`, startTurn: 1, seasons: 1 }],
      conductLog: [],
    };
    state.officials[id] = official;
    state.localOffices[officeId] = { officeId, holderId: id, vacantSeasons: 0 };
    dao.censorOfficeId = officeId;
  });

  return state;
}
