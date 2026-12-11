/**
 * 官职实职与属性挂钩（2026-11-25）
 *
 * 目的：让"谁坐这个位置"真正影响钱粮与情报，并在卷宗里写明本朝实际职掌。
 * 只提供纯计算/查询函数，不写状态、不产生文案事件；状态写入交由调用方（simulation/taxSystem/supplyTransfer/imperialIntelligence）。
 * 全部字段按旧档缺省兼容：缺员一律按"废弛"处理，不抛错。
 */
import { CountyData, GameState } from '../types/game';
import { effectiveStats } from './officialCapacity';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function holder(state: GameState, officeId: string) {
  const hid = state.centralOffices[officeId as keyof GameState['centralOffices']]?.holderId;
  return hid ? state.officials[hid] : undefined;
}

// ==================== D：本朝实际职掌说明 ====================

/** officeId → 职掌（卷宗展示，不改数值） */
export const OFFICE_DUTY_NOTE: Record<string, string> = {
  shangshuling: '统摄六部、总汇奏议；本朝三省议处中，人事折由吏部会同尚书令主议。',
  zhongshuling: '掌草诏；财赋与礼制折会同户部主议。中书缺员或异派时草诏不力，径发中旨易招朝议反弹。',
  shizhong: '掌门下封驳；诏令与礼制折由侍中主议，中旨可封还。',
  libu_personnel: '掌铨选考课；派系与吏治共同决定铨政成效，寒门录用与世家怨望系于此，缺员则铨补稽迟。',
  hubu: '掌田赋、商税与转运经费；派系与尚书吏治、操守共同决定实收成色，缺员则税课减色。',
  dasinong_qing: '掌常平仓、赈济、招抚流民与清丈编审，为户部财赋、工部工程承办；吏治与操守决定仓储赈济及清丈实效，缺员则钱粮事务废弛。',
  libu_rites: '掌科举、谥议与郊庙；派系与声望、吏治影响科场舞弊风险，缺员则贡院失监。',
  bingbu: '掌兵籍军政；派系与兵略、操守影响兵籍虚实、军械成色与边军士气，缺员则军籍失核。',
  xingbu: '掌刑狱；三法司会审时量刑轻重由其派系与吏治、操守决定，缺员则刑狱积压。',
  gongbu: '掌河工城防营造；吏治决定营造成效，可下令修城濬河，缺员则城防失修。',
  yushi_zhongcheng: '掌御史台纠劾与巡按核查；刑狱折会同刑部主议。',
  hanlin_xueshi: '掌教习宗室与起草制诰，东宫讲读亦出其手。',
  zongzheng_qing: '掌宗室谱牒与禄米；在任可核减虚冒禄米，然宗室有怨；缺员则禄米虚耗。',
  shumishi: '枢密院长官，主持作战议事；主战或持重视朝廷形势，可封驳出师之诏。',
  shumi_fushi: '佐枢密院议事，无封驳之权；枢密使缺员时权署主议。',
  dianqiansi: '掌殿前司直属禁军，每预枢密院战议，常主战说；可校阅操练、与京畿互调兵额，禁军独立出征时由都指挥使统率。',
  guanfeng_1: '三年一任的地方乡绅代表；在席者按人数为朝廷访察隐田与民情，无行政任免权。',
  guanfeng_2: '三年一任的地方乡绅代表；在席者按人数为朝廷访察隐田与民情，无行政任免权。',
  guanfeng_3: '三年一任的地方乡绅代表；在席者按人数为朝廷访察隐田与民情，无行政任免权。',
  bingbi_taijian: '入内内侍省都知，掌内帑奏报与中旨传递；非常朝官，不预外朝铨政。',
  jianjun_dugong: '监军督公；在任且操守尚可时，边情密报更为的确，贪鄙则反致误报。',
  suwei_taijian: '宿卫太监，掌宫禁宿卫；协理内廷密查，其操守影响探访所得详略。',
  xuncha_zhongshi: '巡察中使，奉旨分道密查；为差遣之首，其操守影响刺探所得详略。',
  chenghuangsi: '提举皇城司，直属皇权，专司密奏查获；不属宦官派系，亦不预外朝政务。',
};

/** 按官职名（地方官为动态 officeLabel）匹配职掌 */
const LABEL_DUTY: [string, string][] = [
  ['转运使', '户部属官，驻道专司钱粮转运与缺粮划拨；吏治高则途耗减，贪腐重则脚价虚耗。'],
  ['安抚使', '掌一道民政、积欠追征与灾情奏报；吏治高则清丈与追征见效，贪腐则瞒报。'],
  ['观察使', '掌一道监察与民情风闻；转运使缺员时与安抚使代署转运。'],
  ['经略使', '边镇主将，武略直接决定野战战力；缺员则边备不修。'],
  ['防御使', '掌本道防务；京畿道防御使常驻在京，得与闻枢密院战议。'],
  ['知县', '掌一县赋税与治安；贪腐直接漏税，吏治缓图民生，不入朝班。'],
  ['县尉', '掌一县捕盗、治安与弓手操练；武略定巡辑之效，贪腐侵蚀弓手粮饷。'],
  ['寨主', '边地寨堡武职，兼捕盗与守御，不另设县尉。'],
  ['堡监押', '边地寨堡武职，兼捕盗与守御，不另设县尉。'],
];

/**
 * 取某官在本朝的实际职掌说明。
 * @param officeId 静态官职 id 或 `dao:xxx:civil` 等动态槽位 id
 * @param label 官名（动态槽位按此匹配）
 */
export function officeDutyNote(officeId?: string | null, label?: string): string | undefined {
  if (officeId && OFFICE_DUTY_NOTE[officeId]) return OFFICE_DUTY_NOTE[officeId];
  if (officeId) {
    const tail = officeId.split(':').pop() ?? '';
    const byTail = LABEL_DUTY.find(([key]) => key === tail || tail.includes(key));
    if (byTail) return byTail[1];
  }
  if (label) {
    const byLabel = LABEL_DUTY.find(([key]) => label.includes(key));
    if (byLabel) return byLabel[1];
    const byId = Object.keys(OFFICE_DUTY_NOTE).find((id) => label.includes(OFFICE_DUTY_NOTE[id].slice(0, 2)));
    if (byId) return OFFICE_DUTY_NOTE[byId];
  }
  return undefined;
}

// ==================== A：地方官属性接入钱粮 ====================

/** 知县吏治对夏秋两税的系数：吏治 25→0.90，50→1.00，75→1.10；贪腐≥60 则不许有加成。 */
export function magistrateTaxFactor(c: CountyData): number {
  if (c.vacantSeasons > 0) return 1;
  const factor = 1 + ((c.magistrateAdmin ?? 50) - 50) * 0.004;
  const corrupt = c.magistrateCorruption ?? 30;
  return clamp(corrupt >= 60 ? Math.min(1, factor) : factor, 0.9, 1.1);
}

/** 本道安抚使吏治对清丈成效与积欠追征的系数：缺员 0.8，吏治 50→1.0，90→1.16。 */
export function anfuAdminFactor(state: GameState, daoId: string): number {
  const dao = state.daos[daoId as keyof GameState['daos']];
  const hid = dao ? state.localOffices[dao.civilOfficeId]?.holderId : undefined;
  const off = hid ? state.officials[hid] : undefined;
  if (!off || off.status !== 'active') return 0.8;
  return clamp(0.8 + off.admin * 0.004, 0.8, 1.2);
}

export interface TransportOfficialEffect {
  /** 在既有距离损耗之上追加的途耗（可为负，表示更省） */
  lossDelta: number;
  /** 脚价银系数 */
  freightFactor: number;
  /** 供卷宗/问对展示的定性说明 */
  note: string;
}

/** 转运使吏治与操守影响途耗和脚价：缺员按代署废弛处理。 */
export function transportOfficialEffect(state: GameState, daoId: string): TransportOfficialEffect {
  const dao = state.daos[daoId as keyof GameState['daos']];
  const oid = dao?.transportOfficeId;
  const hid = oid ? state.localOffices[oid]?.holderId : undefined;
  const off = hid ? state.officials[hid] : undefined;
  if (!off || off.status !== 'active') {
    return { lossDelta: 0.03, freightFactor: 1.08, note: '转运使缺员，代署稽核不周，途耗与脚价稍增' };
  }
  // 吏治 50、贪腐 ≤45 为定额基准：不增不减；能吏省耗，贪吏增耗，缺员另加 3%
  const lossDelta = clamp(
    -(off.admin - 50) * 0.0012 + Math.max(0, off.corruption - 45) * 0.0012,
    -0.03, 0.05,
  );
  const freightFactor = clamp(1 + (off.corruption - 40) * 0.003, 0.96, 1.12);
  const note = lossDelta < 0
    ? '转运使稽核得力，途耗稍减'
    : lossDelta > 0.025 ? '转运使贪惰，途耗与脚价俱增' : '转运如常';
  return { lossDelta, freightFactor, note };
}

// ==================== B：县尉实权 ====================

/** 县尉巡辑期望：缺员 0.4；寻常 60 武略/30 贪腐约 0.76（四季三晋）；武高贪低可达 1.0 以上。 */
export function marshalPatrolFactor(c: CountyData): number {
  if (!c.marshalId || !c.marshalName) return 0.4;
  const mil = c.marshalMilitary ?? 60;
  const corrupt = c.marshalCorruption ?? 30;
  return clamp(0.4 + mil * 0.008 - corrupt * 0.004, 0.2, 1.6);
}

/** 县尉贪腐侵蚀弓手粮饷，转成每季新增流民（50 以下不侵蚀）。 */
export function marshalCorruptionLeak(c: CountyData): number {
  if (!c.marshalId || !c.marshalName) return 0;
  return Math.round(Math.max(0, (c.marshalCorruption ?? 30) - 50) * 0.08);
}

// ==================== C：空闲京官补权责 ====================

const GUANFENG_IDS = ['guanfeng_1', 'guanfeng_2', 'guanfeng_3'] as const;

/** 在席观风参议人数（丁忧/停职等不算） */
export function guanfengSeatCount(state: GameState): number {
  return GUANFENG_IDS.filter((id) => {
    const off = holder(state, id);
    return Boolean(off && off.status === 'active');
  }).length;
}

/**
 * 观风参议访察力度（2026-12-10）：席位不变，但各席吏治决定访察县数与隐田下调成效。
 * 吏治 50 → 权重 1.0（与旧口径一致）；25 → 0.7；75 → 1.3；封顶 1.5。
 * 纯函数、零 RNG；旧档无实效字段时按 50 计。
 */
export function guanfengSurveyStrength(state: GameState): { seats: number; weight: number; targetCount: number } {
  const officials = GUANFENG_IDS.map((id) => holder(state, id))
    .filter((off): off is NonNullable<typeof off> => Boolean(off && off.status === 'active'));
  const seats = officials.length;
  if (seats <= 0) return { seats: 0, weight: 0, targetCount: 0 };
  const weight = officials.reduce(
    (sum, off) => sum + clamp(1 + (effectiveStats(off).admin - 50) * 0.012, 0.7, 1.5), 0,
  ) / seats;
  return { seats, weight, targetCount: Math.min(3, Math.max(0, Math.round(seats * weight))) };
}

/** 观风参议单县隐田下调幅度：吏治 50 时仍为旧口径 0.01。 */
export function guanfengHiddenLandDelta(state: GameState): number {
  return 0.01 * guanfengSurveyStrength(state).weight;
}

/**
 * 观风参议本季可访察的县（隐田较高者优先）；实际隐田下调与风闻由 simulation 写入。
 */
export function guanfengSurveyTargets(state: GameState, pick: <T>(arr: T[]) => T): CountyData[] {
  const { targetCount } = guanfengSurveyStrength(state);
  if (targetCount <= 0) return [];
  const pool = Object.values(state.counties)
    .filter((c) => !c.isFrontierFort && (c.hiddenLandRate ?? 0.12) > 0.03)
    .sort((a, b) => (b.hiddenLandRate ?? 0) - (a.hiddenLandRate ?? 0));
  if (!pool.length) return [];
  const chosen: CountyData[] = [];
  for (let i = 0; i < targetCount && pool.length; i++) {
    // 在隐田最高者中取一人，避免每次都是同一县
    const top = pool.slice(0, Math.min(4, pool.length));
    const c = pick(top);
    chosen.push(c);
    pool.splice(pool.indexOf(c), 1);
  }
  return chosen;
}

/** 监军督公 / 宿卫太监 / 巡察中使对密报详略的加成；贪鄙者反致误报。 */
export function eunuchIntelBonus(state: GameState, kind: 'frontier' | 'investigate'): number {
  let bonus = 0;
  if (kind === 'frontier') {
    const off = holder(state, 'jianjun_dugong');
    if (off && off.status === 'active') {
      bonus += off.corruption >= 60 ? -1 : off.loyalty >= 55 ? 1 : 0;
    }
  } else {
    for (const id of ['suwei_taijian', 'xuncha_zhongshi']) {
      const off = holder(state, id);
      if (off && off.status === 'active') bonus += off.corruption >= 60 ? -1 : 1;
    }
  }
  return clamp(bonus, -1, 2);
}

/** 宗正寺卿对宗室禄米的核减与宗室怨望：核减得力则省银而招怨，缺员/贪腐则虚耗而见好。 */
export function royalStipendEffect(state: GameState): { factor: number; favorDelta: number } {
  const off = holder(state, 'zongzheng_qing');
  if (!off || off.status !== 'active' || off.corruption >= 55) {
    return { factor: 1.06, favorDelta: 1 };
  }
  return { factor: clamp(1.06 - off.admin * 0.0015, 0.9, 1.02), favorDelta: -1 };
}
