/**
 * 候补冗员消化与鼎甲起复：候补五年未补缺外放为县佐挂名
 * 一甲出身者放宽到八年并留一条特旨起复之路（一生一次）。
 *
 * 边界：
 * - 外放者无官员实体、不支俸、不占官缺、不参与铨选考课，仍计入自然死亡
 * - 在册待制与武职候补不参与外放，避免打断待制链与武职候补名录
 * - 起复只回候选池，不直接授官，祖制红线与派系门槛照旧由任命链把关
 * - 零 rng 消耗，玩家侧只显示中文去处与定性说明，不露年限阈值与内部状态名。
 */
import { GameState, Memorial, TalentPoolEntry } from '../types/game';
import { isDaizhi } from './daizhiSystem';
import { SeededRng } from './rng';
import { namedOfficeSender } from './officeLabel';

const ORDINARY_WAIT_YEARS = 5;
const FIRST_CLASS_WAIT_YEARS = 8;
const MAX_PER_BATCH = 4;

function isMilitaryReserveEntry(entry: TalentPoolEntry): boolean {
  return entry.source === '三军战功' || entry.militaryReserve === true;
}

/** 可外放的文职候补：久候无缺、非待制、非武职候补（一甲放宽至八年）。按入池先后排序。 */
function eligibleSinecureCandidates(state: GameState): TalentPoolEntry[] {
  return (state.talentPool ?? [])
    .filter((entry) => {
      const off = state.officials[entry.id];
      if (!off || off.status !== 'reserve') return false;
      // 停铨年龄线优先于候补满5年/一甲满8年外放：年满五十五未补缺者予停铨，不再外放县佐。
      if (off.age >= 55) return false;
      if (entry.inHanlinWaiting) return false;
      if (isMilitaryReserveEntry(entry) || isDaizhi(off)) return false;
      const tier = off.kejuTier ?? entry.kejuTier;
      const years = tier === '一甲' ? FIRST_CLASS_WAIT_YEARS : ORDINARY_WAIT_YEARS;
      return state.year - entry.entryYear >= years;
    })
    .sort((a, b) => a.entryYear - b.entryYear);
}

/** 尚空一员的县（每县仅挂名一名外放县佐；起复或身故腾出后可再放）。 */
function vacantSinecureCounties(state: GameState) {
  const counties = Object.values(state.counties);
  const ordinary = counties.filter((c) => c.type === '县');
  const targets = ordinary.length > 0 ? ordinary : counties;
  return targets.filter((c) => !(c.sinecureAssignees && c.sinecureAssignees.length > 0));
}

/** 供 UI 呈现：可外放候补人数、剩余县额（满额即不可再放）。 */
export function sinecureAvailability(state: GameState): { eligible: number; capacity: number } {
  return { eligible: eligibleSinecureCandidates(state).length, capacity: vacantSinecureCounties(state).length };
}

/**
 * 玩家主动外放：把久候无缺的文职候补随机分派到尚空一员的县佐挂名。
 * - 每县限一名，所有县满额即止；单批至多四人，避免一次刷空
 * - 具体县份由派生种子随机决定，零主 RNG 消耗、可复现
 * - 返回本次外放者姓名（编年由调用方写，避免循环依赖）。
 */
export function settleSinecureAssignees(state: GameState): string[] {
  const candidates = eligibleSinecureCandidates(state).slice(0, MAX_PER_BATCH);
  if (candidates.length === 0) return [];
  const free = vacantSinecureCounties(state);
  if (free.length === 0) return [];

  // 派生种子打乱空县顺序；县份不暴露给玩家选择，系统随机分派
  const rng = new SeededRng(state.rngSeed + state.turn * 7919 + candidates.length * 131);
  const shuffled = [...free];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const settledNames: string[] = [];
  candidates.slice(0, shuffled.length).forEach((entry, index) => {
    const off = state.officials[entry.id];
    if (!off || off.status !== 'reserve') return;
    // 旧档：等第原只在候选池条目上，外放时随人落一份，保证鼎甲日后仍可特旨起复
    if (!off.kejuTier && entry.kejuTier) off.kejuTier = entry.kejuTier;
    const county = shuffled[index];
    if (!county.sinecureAssignees) county.sinecureAssignees = [];
    county.sinecureAssignees.push({
      id: off.id,
      name: off.name,
      source: entry.source,
      year: state.year,
    });
    off.status = 'sinecure';
    off.sinecureCountyId = county.id;
    off.officeLabel = `外放${county.name}县佐`;
    off.hanlinWaiting = false;
    state.talentPool = (state.talentPool ?? []).filter((t) => t.id !== entry.id);
    settledNames.push(off.name);
  });
  return settledNames;
}

/** 有鼎甲久沉下僚时，年初合并出一份特旨起复折；驳回即一生作废。 */
export function generateSinecureRecallMemorial(state: GameState): Memorial | null {
  const eligible = Object.values(state.officials).filter(
    (off) => off.status === 'sinecure' && off.kejuTier === '一甲' && !off.sinecureRecallUsed
  );
  if (eligible.length === 0) return null;
  if (state.memorials.some((m) => !m.resolved && m.kind === 'sinecure_recall')) return null;

  const listed = eligible.slice(0, 3).map((off) => {
    const countyId = off.sinecureCountyId;
    const countyName = countyId
      ? (Object.values(state.counties).find((c) => c.id === countyId)?.name ?? '外县')
      : '外县';
    return { id: off.id, name: off.name, countyName };
  });
  const names = listed.map((p) => `${p.name}（${p.countyName}县佐）`).join('、');
  return {
    id: `mem_sinecure_recall_${state.turn}`,
    turn: state.turn,
    kind: 'sinecure_recall',
    title: '鼎甲沉沦请旨起复折',
    ...namedOfficeSender(state, 'libu_personnel', {
      senderName: '吏部尚书', senderOffice: '吏部', senderFaction: 'qingliu',
    }),
    body: `臣吏部谨奏：向者铨选不继，鼎甲之士久无缺额，权外放各县佐贰候缺。今${names}诸人尚在，才名未坠，久沉下僚，与朝廷求才之意未合。伏乞特旨起复，发回候选池听铨；其或终老外县，亦请明断，臣等谨遵。`,
    resolved: false,
    choices: [
      ...listed.map((p) => ({
        id: `recall:${p.id}`,
        label: `特旨起复${p.name}`,
        costEnergy: 1,
        hint: '还朝候铨，须另简实职；此人一生只此一次',
        style: 'primary' as const,
      })),
      { id: 'no', label: '仍留外县', costEnergy: 1, hint: '省事惜费，清流或以为弃才', style: 'secondary' },
    ],
    sinecureRecallCandidates: listed,
  };
}
