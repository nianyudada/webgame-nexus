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
  shumi_qianshu: '枢密院武职副贰，掌军议方略、兵籍勘核与军械采办稽核，并汇总边情军报（与皇城司主动密探分途）；无统兵权、无封驳权。吏治高则兵籍账清、军械成色足，操守差则采办虚冒。为武官由经略使/京畿防御使升入枢密使的必经台阶。',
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

// ==================== E：中枢统筹与机要办事系数（v2.2）====================
// 约定（用户 2026-12-14 拍板）：
// 1. 只做「中枢统筹/机要」层面，不覆盖、不叠加各部尚书自带的 MINISTRY_ABILITY——
//    尚书懒政仍拖本部，中枢强只减少跨部阻滞与奏议堆压。
// 2. 全部为确定性纯函数、零 RNG、旧档缺员/缺字段一律按中性基准兜底。
// 3. 不改考课公式、升迁规则、弹劾触发条件；只影响在岗办事系数。

/**
 * 尚书令中枢统筹：吏治 + 声望驱动的「章奏流转 / 六部积压消解」系数。
 * 吏治 50、声望 50 为中性基准 1.0；高则流转提速、跨部阻滞减少，缺员按基准。
 * 返回 flowFactor（>1 流转更快）与 cooldownCut（部务指令冷却减免季数，0~1）。
 */
export function chancelleryCoordinationFactor(state: GameState): {
  flowFactor: number; cooldownCut: number; note: string;
} {
  const off = holder(state, 'shangshuling');
  if (!off || off.status !== 'active') {
    return { flowFactor: 1, cooldownCut: 0, note: '尚书令缺员，六部章奏无人总汇，流转如常' };
  }
  const s = effectiveStats(off);
  const flowFactor = clamp(1 + (s.admin - 50) * 0.003 + (s.prestige - 50) * 0.002, 0.9, 1.1);
  const cooldownCut = flowFactor >= 1.06 ? 1 : flowFactor >= 1.02 ? 0 : -1;
  const note = flowFactor >= 1.06
    ? `尚书令${off.name}总汇六部，章奏流转畅达、跨部推诿少`
    : flowFactor <= 0.94
      ? `尚书令${off.name}调度迟滞，六部章奏多所积压`
      : '尚书令总领如常';
  return { flowFactor, cooldownCut, note };
}

/**
 * 监察线查实准确度：御史中丞（+本道监察御史）吏治越高越能查实、不易诬告成案；
 * 贪腐越高越徇私、压下实据。返回送入 judgeImpeachment 的确定性分数修正，不掷骰。
 * 只影响「查得准不准」，不改 isImpeachmentWorthy 的弹劾触发门槛。
 */
export function censorVerificationBonus(state: GameState, daoId?: string): { bonus: number; note: string } {
  const yushi = holder(state, 'yushi_zhongcheng');
  if (!yushi || yushi.status !== 'active') return { bonus: 0, note: '' };
  const base = effectiveStats(yushi);
  let admin = base.admin;
  let corruption = base.corruption;
  let names = yushi.name;
  if (daoId) {
    const censorOid = state.daos[daoId as keyof GameState['daos']]?.censorOfficeId;
    const censorId = censorOid ? state.localOffices[censorOid]?.holderId : undefined;
    const censor = censorId ? state.officials[censorId] : undefined;
    if (censor && censor.status === 'active') {
      const cs = effectiveStats(censor);
      admin = (admin + cs.admin) / 2;
      corruption = (corruption + cs.corruption) / 2;
      names += `、${censor.name}`;
    }
  }
  const bonus = clamp((admin - 50) * 0.24 - (corruption - 50) * 0.24, -12, 12);
  const note = Math.abs(bonus) < 2 ? '' : bonus > 0
    ? `御史台${names}按验得力，实据易明`
    : `御史台${names}徇私，实据多被压下`;
  return { bonus, note };
}

/**
 * 内地观察使民情预警：吏治驱动的民情上报及时性、流民预警敏感度（与边境安抚使对称，
 * 安抚使管清丈追征，观察使管风闻民情；不侵入转运使的钱粮途耗脚价）。
 * 返回乘入「新增流民」的系数：吏治高→<1（预警先觉、增长被抚平）；吏治低→>1（风闻迟滞、酿成流民）。
 */
export function observerIntelFactor(state: GameState, daoId: string): { factor: number; note: string } {
  const dao = state.daos[daoId as keyof GameState['daos']];
  if (!dao || dao.isFrontier) return { factor: 1, note: '' }; // 边境道归安抚使，不重复
  const oid = dao.civilOfficeId;
  const hid = oid ? state.localOffices[oid]?.holderId : undefined;
  const off = hid ? state.officials[hid] : undefined;
  if (!off || off.status !== 'active') return { factor: 1, note: '' };
  const factor = clamp(1 - (effectiveStats(off).admin - 50) * 0.006, 0.85, 1.15);
  const note = factor <= 0.94 ? `${dao.name}观察使${off.name}民情上报及时、流民预警先觉`
    : factor >= 1.06 ? `${dao.name}观察使${off.name}风闻迟滞、民情壅于上闻` : '';
  return { factor, note };
}

/**
 * 侍中门下认可度：声望为主、吏治为辅，影响朝臣对制敕的认可度、无故抵制概率。
 * 与中书令草诏质量（文本）分工不同——此处是「朝臣认不认、抵不抵制」，不碰草诏文字，
 * 也不参与军事封驳（仍归枢密使）。返回抗旨额外概率的抵减量（>0 表示更不易抗旨）。
 */
export function menxiaEdictAcceptanceFactor(state: GameState): { relief: number; note: string } {
  const off = holder(state, 'shizhong');
  if (!off || off.status !== 'active') return { relief: 0, note: '' };
  const s = effectiveStats(off);
  const relief = clamp((s.prestige - 50) * 0.0012 + (s.admin - 50) * 0.0006, -0.04, 0.06);
  return { relief, note: '' };
}

/**
 * 入内内侍省都知中旨传递：吏治高则中旨传递顺畅、执行不走样；贪腐高则内廷采办虚耗、
 * 传递失真。返回乘入中旨执行系数的倍率（0.9~1.0，越接近 1 越不走样）。
 * 忠诚仍走「会不会泄密勾结外廷」的事件触发，不进此处日常产出。
 */
export function neishiEdictDistortionFactor(state: GameState): { factor: number; note: string } {
  const off = holder(state, 'bingbi_taijian');
  if (!off || off.status !== 'active') return { factor: 1, note: '' };
  const s = effectiveStats(off);
  const factor = clamp(1 + (s.admin - 50) * 0.002 - Math.max(0, s.corruption - 45) * 0.003, 0.9, 1);
  return { factor, note: '' };
}

/**
 * 军议方略：兵略为主、声望为辅，影响军械调拨成色与出师士气（经军议提出更有利方略）。
 * v2.2：佥书枢密院事为武官入枢正途、掌兵谋，军议方略优先读佥书；
 * 佥书空缺（旧档/未补）时回退枢密使，保证旧档数值口径不变。
 * 不碰主将战力 commanderFactor、不改调兵统兵分离——枢密使仍只掌调度文书/军议/封驳。
 * 返回乘入军械/士气系数的倍率（0.95~1.08）。
 */
export function shumishiStrategyFactor(state: GameState): { factor: number; note: string } {
  const qianshu = holder(state, 'shumi_qianshu');
  const off = qianshu && qianshu.status === 'active' ? qianshu : holder(state, 'shumishi');
  if (!off || off.status !== 'active') return { factor: 1, note: '' };
  const s = effectiveStats(off);
  const factor = clamp(1 + (s.military - 50) * 0.0022 + (s.prestige - 50) * 0.0008, 0.95, 1.08);
  return { factor, note: '' };
}

/**
 * v2.2 佥书枢密院事「兵籍稽核 / 军械采办虚冒」职权：
 * - 吏治（admin）高：兵籍勘核较严，边镇兵马虚实不易漏报，军械账目清；
 * - 操守（corruption）差：军械采办虚冒、成色下降、军费虚耗。
 * 本函数只返回军械成色的额外倍率（0.96~1.04），乘入 warfare 的 armoryFactor，
 * 不碰主将战力、不改调兵统兵分离；与勋贵坐大军械通道（制度性）为两个独立来源，可叠加。
 * 佥书空缺或旧档无此职时返回 1，不影响既有数值。
 */
export function qianshuArmoryAuditFactor(state: GameState): number {
  const off = holder(state, 'shumi_qianshu');
  if (!off || off.status !== 'active') return 1;
  const s = effectiveStats(off);
  return clamp(1 + (s.admin - 50) * 0.0008 - Math.max(0, s.corruption - 45) * 0.0012, 0.96, 1.04);
}
