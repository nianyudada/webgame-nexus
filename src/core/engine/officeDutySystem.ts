/**
 * 官职实职与属性挂钩（2026-11-25）
 *
 * 目的：让"谁坐这个位置"真正影响钱粮与情报，并在卷宗里写明本朝实际职掌。
 * 只提供纯计算/查询函数，不写状态、不产生文案事件；状态写入交由调用方（simulation/taxSystem/supplyTransfer/imperialIntelligence）。
 * 全部字段按旧档缺省兼容：缺员一律按"废弛"处理，不抛错。
 */
import { CountyData, GameState, Official } from '../types/game';
import { PREFECTURE_STATIONED_TROOPS } from '../data/prefectureTroops';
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
  shangshuling: '统摄六部、汇总章奏；三省议处政务，人事之议由吏部会同尚书令主裁。',
  zhongshuling: '掌起草制诏；财赋、礼制相关行政议题会同户部参议；中书缺员或草诏受阻时，径下行政中旨易招朝议非议。',
  shizhong: '掌门下封驳；行政诏令得失由侍中主议，违制行政中旨得以封还；兵事廷议、出师之令不由门下审核。',
  libu_personnel: '掌铨选考课；铨政成效系于派系与吏治，决定寒门登用、世家向背，缺员则铨选滞缓。',
  hubu: '掌田赋、商税、转运经费；财赋成效视派系、吏治、操守而定，缺员则税课亏减。',
  dasinong_qing: '掌常平仓储、赈恤流民、土地编审与地方账籍；仓储清丈成效取决于吏治操守，缺员则钱粮事务弛废。',
  libu_rites: '掌贡举、谥议、郊庙、藩朝仪事；派系、声望、吏治影响科场风纪，缺员则贡举失监。',
  bingbu: '掌兵籍军政；审核军功；军械、兵籍虚实、边军士气受制于派系、兵略、操守，缺员则军籍失核。',
  xingbu: '总领刑狱；三法司会审量刑，视其派系、吏治、操守而定，缺员则狱讼壅积。',
  gongbu: '掌河工、城防、营缮诸事；成效系于吏治，可主持修浚城渠，缺员则边防工事颓坏。',
  yushi_zhongcheng: '领御史台纠劾、巡按核查；刑狱相关议题会同刑部参议。',
  dali_qing: '掌天下刑狱覆审、录囚勘狱、平反冤滞；三法司会审专司详核案情，驳正失当之狱。',
  hanlin_xueshi: '典领文翰、国子讲习，草拟部分制诰，为东宫侍讲之臣，参议谥议得失。',
  zongzheng_qing: '掌宗室谱牒、宗禄支给；在任可核查裁抑虚冒宗禄，易招宗室怨怼；缺员则宗禄糜耗。',
  shumishi: '枢密院长官，主持兵议；廷议拟定出师之令，枢密使得封驳军事命令。',
  shumi_fushi: '佐枢密使参议戎务，掌兵籍勘核、军费稽核；吏治清明则虚冒稍止、兵额核实，操守败坏则军籍耗损；平时无封驳之权，枢密使阙则权领府议。',
  shumi_qianshu: '掌军议方略、军械稽核、汇总边报军情；无统兵、封驳之权；吏治佳则军械精良、采办清核，操守劣则采办虚耗；为经略使、防御使迁枢要之阶。',
  dianqiansi: '总领殿前司禁军，参与枢密军议，主禁军校阅调度；禁军出征则统本部兵马。',
  guanfeng_1: '三年一任，地方耆族之代表；朝会得陈乡土利弊，察访地方田册民情；无行政署事之权。',
  guanfeng_2: '三年一任，地方耆族之代表；朝会得陈乡土利弊，察访地方田册民情；无行政署事之权。',
  guanfeng_3: '三年一任，地方耆族之代表；朝会得陈乡土利弊，察访地方田册民情；无行政署事之权。',
  bingbi_taijian: '掌内廷奏报、中旨宣达；非外朝朝官，不预铨选大政。',
  jianjun_dugong: '监临镇戍军旅；其人操守决定侦报真伪，清则报实、掣肘有限，贪则边报虚谬、镇将生怨。',
  suwei_taijian: '掌宫禁门禁值守稽查，佐内廷侦事；访察详略系于操守。',
  xuncha_zhongshi: '奉旨分行诸路密察；为临时差遣，刺探实情优劣取决于操守。',
  chenghuangsi: '提举皇城司，直属宸断，专掌密察奏劾；不隶内侍派系，亦不干预外朝政务。',
};

/** 按官职名（地方官为动态 officeLabel）匹配职掌 */
const LABEL_DUTY: [string, string][] = [
  ['转运使', '隶户部，驻道掌钱粮转运、灾缺调拨；吏治良则耗损少，贪弊则运费虚糜。'],
  ['安抚使', '掌一道民政、逋赋督征、灾情奏报；吏治良则清丈追征见效，贪瞒则灾情隐匿。'],
  ['观察使', '掌一道民政、逋赋督征、灾情奏报；转运使阙则暂领转运；吏治良则清丈追征见效，贪瞒则灾情隐匿。'],
  ['监察御史', '掌一道纠劾，按验官吏贪枉；吏治良则弹劾得实，操守劣则诬告成风。'],
  ['经略使', '边镇主将；野战战力系于武略；缺员则边备弛废。'],
  ['防御使', '掌本道防务；京畿防御使居京，得参枢密军议。'],
  ['知府', '掌一府民政钱粮；督属县核税、安辑流民；吏治良则财赋清、流民归业，贪惰则耗弊滋生、民不安居。'],
  ['知州', '掌一州民政钱粮；督属县核税、安辑流民；吏治良则财赋清、流民归业，贪惰则耗弊滋生、民不安居。'],
  ['兵马钤辖', '掌本府驻军守备、军纪整肃；武略优则城守坚、军容肃，贪惰则军纪废弛；兵籍统归本道，不得擅征。'],
  ['兵马都监', '掌本州驻军守备、军纪整肃；武略优则城守坚、军容肃，贪惰则军纪废弛；兵籍统归本道，不得擅征。'],
  ['知军', '掌边地军级行政区民政与守备、军纪整肃；武略优则城守坚、军容肃，贪惰则军纪废弛；兵籍统归本道，不得擅征。'],
  ['知县', '掌一县赋税、地方治安；贪腐则税源流失，吏治攸关民生，不入朝班。'],
  ['县尉', '掌县内捕盗治安、弓手教习巡防；武略定缉捕成效，贪腐则侵吞弓手廪粮。'],
  ['寨主', '边地寨戍武官，隶于军，主寨防戍守；守御增益视武略、操守而定，缺员则寨防无辅。'],
  ['堡监押', '边地堡戍武官，隶于军，主堡防戍守；守御增益视武略、操守而定，缺员则堡防无辅。'],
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

/**
 * 地方官简介（卷宗单行展示，按 officeLabel 匹配；道→府/州/军同级→县/寨/堡）。
 * 纯展示文案，零字段、零 RNG。
 */
const LABEL_SUMMARY: [string, string][] = [
  ['转运使', '道级财赋专官，隶户部，主一路钱粮转运调度。'],
  ['安抚使', '一道民政长官，掌民事、赋欠与灾异奏报。'],
  ['观察使', '一道民政长官，掌民事、赋欠与灾异奏报；转运使缺位时可暂领转运事务。'],
  ['监察御史', '一道监察长官，直属御史中丞，纠劾本道百官，不预民政军务。'],
  ['经略使', '边镇主将，掌边地野战攻防，为沿边武帅。'],
  ['防御使', '掌本道防务，京畿防御使居京，得参枢密军议。'],
  ['知府', '府之主官，道治所在，与州、军同级，总领府内民政赋税。'],
  ['知州', '州之主官，内地普通行政区，与府、军同级，总领州内民政赋税。'],
  ['兵马钤辖', '府级驻军武官，掌府城营伍守备、军纪整肃。'],
  ['兵马都监', '州级驻军武官，掌州城营伍守备、军纪整肃。'],
  ['知军', '军之主官，沿边军事行政区，与府、州同级，掌军内民政戍务。'],
  ['知县', '县之主官，隶于府、州、军，掌县政赋税，不入朝班。'],
  ['县尉', '县中武职，专司捕盗、弓手巡防教习。'],
  ['寨主', '沿边寨官，隶于军，为军下戍守单位，专领寨防。'],
  ['堡监押', '沿边堡官，隶于军，为军下戍守单位，专领堡防。'],
];

/** 内廷特职简介（皇城司提举等，不属 CENTRAL_OFFICES，单独挂载，不改铨选逻辑）。 */
const INNER_OFFICE_SUMMARY: Record<string, string> = {
  chenghuangsi: '皇城司主官，直属天子，专司侦缉密奏，独立于内外朝。',
};

/**
 * 取官职简介：中央官由调用方读 CENTRAL_OFFICES.summary，此处只补内廷特职与动态地方官。
 * 纯展示函数，零字段、零 RNG、旧档无感。
 */
export function officeSummaryNote(officeId?: string | null, label?: string): string | undefined {
  if (officeId && INNER_OFFICE_SUMMARY[officeId]) return INNER_OFFICE_SUMMARY[officeId];
  if (officeId) {
    const tail = officeId.split(':').pop() ?? '';
    const byTail = LABEL_SUMMARY.find(([key]) => key === tail || tail.includes(key));
    if (byTail) return byTail[1];
  }
  if (label) {
    const byLabel = LABEL_SUMMARY.find(([key]) => label.includes(key));
    if (byLabel) return byLabel[1];
  }
  return undefined;
}

// ==================== 典制警示（卷宗展示，祖制句式） ====================

/** 内廷特职典制警示（皇城司提举等，不属 CENTRAL_OFFICES）。纯展示，零字段、零 RNG。 */
const INNER_OFFICE_RISK: Record<string, string> = {
  chenghuangsi: '祖制：皇城司直奏御前，所奏不关有司；非奉旨不得擅捕朝官。',
};

/** 地方官典制警示（按 officeLabel 匹配；道→府/州/军同级→县/寨/堡）。纯展示，零字段、零 RNG。 */
const LABEL_RISK: [string, string][] = [
  ['转运使', '祖制：转运使岁终具账奏销，籴粜依时价；与同城民政长官（边道安抚使、内地观察使）不得互署钱粮。'],
  ['安抚使', '祖制：灾伤须州县勘验、安抚使覆奏，方得蠲免；匿灾者降黜。'],
  ['观察使', '祖制：灾伤须州县勘验、观察使覆奏，方得蠲免；匿灾者降黜；暂领转运者不兼理刑狱。'],
  ['监察御史', '祖制：监察御史得风闻奏事，所劾须按验得实，不得侵有司决事、不预民政军务。'],
  ['经略使', '祖制：经略使统边兵，出塞须枢密调符；不得擅和议、不得私留蕃骑。'],
  ['防御使', '祖制：防御使专守本道，不得出境邀功；居京者不带本道兵马。'],
  ['知府', '祖制：知府总一府之政，刑狱须谳于三法司，钱粮须隶转运使，不得自专。'],
  ['知州', '祖制：知州不兼领军职，州兵别置都监；钱粮岁终上转运使核销。'],
  ['兵马钤辖', '祖制：钤辖止掌府城守备，调发须枢密符，边道并禀本道经略使；私役军士者坐赃。'],
  ['兵马都监', '祖制：都监受本道防御使节制，边道并禀经略使，兵马不得越州调用；与知州异议者具状奏裁。'],
  ['知军', '祖制：知军兼理军民，战守禀经略使；寨堡守御之责，与寨主同坐。'],
  ['知县', '祖制：知县亲民之官，赋税依则例征收，不得额外科敛；匿灾者黜。'],
  ['县尉', '祖制：县尉捕盗不得擅伤人命；弓手粮饷须具册报县核销。'],
  ['寨主', '祖制：寨主守本寨，不得越界邀功；边情逐月申报知军。'],
  ['堡监押', '祖制：堡监押掌堡防，兼察烽燧；失烽燧者与寨主同罚。'],
];

/**
 * 取典制警示：中央官由调用方读 CENTRAL_OFFICES.riskNote，此处只补内廷特职与动态地方官。
 * 纯展示函数，零字段、零 RNG、旧档无感。
 */
export function officeRiskNote(officeId?: string | null, label?: string): string | undefined {
  if (officeId && INNER_OFFICE_RISK[officeId]) return INNER_OFFICE_RISK[officeId];
  if (officeId) {
    const tail = officeId.split(':').pop() ?? '';
    const byTail = LABEL_RISK.find(([key]) => key === tail || tail.includes(key));
    if (byTail) return byTail[1];
  }
  if (label) {
    const byLabel = LABEL_RISK.find(([key]) => label.includes(key));
    if (byLabel) return byLabel[1];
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
  // 吏治 50、贪腐 ≤45 为定额基准：不增不减；能吏省耗，贪吏增耗，缺员另加 3%。
  // v2.7：才具影响适度放大（仍封顶），使换用能吏/贪吏在转运折报价上可感知；缺员兜底不变。
  const lossDelta = clamp(
    -(off.admin - 50) * 0.0018 + Math.max(0, off.corruption - 45) * 0.0018,
    -0.045, 0.07,
  );
  const freightFactor = clamp(1 + (off.corruption - 40) * 0.0045, 0.94, 1.15);
  const note = lossDelta < 0
    ? '转运使稽核得力，途耗稍减'
    : lossDelta > 0.025 ? '转运使贪惰，途耗与脚价俱增' : '转运如常';
  return { lossDelta, freightFactor, note };
}

/**
 * v2.7 方案C：边道转运使督运有方，朝廷所担边军银饷「暗补」可稍省。
 * 只对边军道生效；取本道在任转运使治才（admin），50 为基准不省不增，
 * 每高 1 点省 0.15%、贪腐高于 45 者抵消部分节省，封顶省 8%；缺员则不省。
 * 纯读、零 RNG；省钱结果体现在国库军费支出（simulation 季末 addMilitary）。
 */
export function borderSubsidySavings(state: GameState, daoId: string): number {
  const dao = state.daos[daoId as keyof GameState['daos']];
  if (!dao || dao.armyType !== '边军') return 0;
  const oid = dao.transportOfficeId;
  const hid = oid ? state.localOffices[oid]?.holderId : undefined;
  const off = hid ? state.officials[hid] : undefined;
  if (!off || off.status !== 'active') return 0;
  return clamp(
    Math.max(0, off.admin - 50) * 0.0015 - Math.max(0, off.corruption - 45) * 0.001,
    0, 0.08,
  );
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
 * 观风参议访察力度（2026-12-10，v2.3 第 6 批扩面）：席位不变，各席吏治决定访察县数与隐田下调成效。
 * 吏治 50 → 权重 1.0（与旧口径一致）；25 → 0.7；75 → 1.3；封顶 1.5。
 * 访察县数上限由 3 抬到 5；随机掷取仍最多 3 次（不漂移主 RNG），超出部分按隐田排序确定性补足。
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
  return { seats, weight, targetCount: Math.min(5, Math.max(0, Math.round(seats * weight))) };
}

/** 观风参议单县隐田下调幅度：v2.3 基幅由 0.01 抬到 0.015，仍按吏治权重缩放，隐田硬上限 0.55 不变。 */
export function guanfengHiddenLandDelta(state: GameState): number {
  return 0.015 * guanfengSurveyStrength(state).weight;
}

export interface GuanfengSurveyScope {
  /** 本席本籍：只受保护，不下调 */
  protectedDaoIds: string[];
  /** 本季可访察的道（含被同籍两席指向的政敌本籍道） */
  targetDaoIds: string[];
  /** 两席同籍时优先查访的少数席本籍道 */
  focusDaoIds: string[];
  /** 风闻折开头：明写哪几席、何人主访，不写隐田数值 */
  rumorLead: string;
  conflict: boolean;
}

function daoNameOf(state: GameState, daoId?: string): string {
  if (!daoId) return '本道';
  return Object.values(state.daos).find((d) => d.id === daoId)?.name ?? '本道';
}

function guanfengSeatLabel(officeId?: string | null): string {
  if (officeId === 'guanfeng_1') return '观风左参议';
  if (officeId === 'guanfeng_2') return '观风中参议';
  if (officeId === 'guanfeng_3') return '观风右参议';
  return '观风参议';
}

/**
 * v2.3 访察分道真相源：本籍只受保护不下调；三席分属三道时合查另外四道。
 * 两席同籍时保护多数席本籍，少数席的本籍道纳入并优先查访（政敌相攻）；全席同籍则只护该道。
 * 旧档无 hometownDaoId 时不臆造籍贯，按旧例全国访察。
 */
export function guanfengSurveyScope(state: GameState): GuanfengSurveyScope {
  const allDaoIds = Object.values(state.daos).map((d) => d.id as string);
  const seats = GUANFENG_IDS
    .map((id) => ({ id, off: holder(state, id) }))
    .filter((s): s is { id: typeof GUANFENG_IDS[number]; off: Official } => Boolean(s.off && s.off.status === 'active'));
  if (!seats.length) {
    return { protectedDaoIds: [], targetDaoIds: allDaoIds, focusDaoIds: [], rumorLead: '观风参议分访州县', conflict: false };
  }

  const homeIds = seats
    .map((s) => s.off.hometownDaoId)
    .filter((id): id is string => Boolean(id && allDaoIds.includes(id)));
  const counts = new Map<string, number>();
  homeIds.forEach((id) => counts.set(id, (counts.get(id) ?? 0) + 1));
  const majorityIds = [...counts.entries()].filter(([, n]) => n >= 2).map(([id]) => id);
  const focusIds = majorityIds.length
    ? [...counts.entries()].filter(([id, n]) => n === 1 && !majorityIds.includes(id)).map(([id]) => id)
    : [];
  const protectedIds = majorityIds.length ? majorityIds : homeIds;
  const targetIds = allDaoIds.filter((id) => !protectedIds.includes(id));

  const seatText = seats.map((s) => {
    const home = s.off.hometownDaoId && allDaoIds.includes(s.off.hometownDaoId)
      ? daoNameOf(state, s.off.hometownDaoId)
      : '';
    return home ? `${guanfengSeatLabel(s.id)}（${home}人）` : guanfengSeatLabel(s.id);
  }).join('、');
  const rumorLead = focusIds.length
    ? `${seatText}中同籍两席先向${focusIds.map((id) => daoNameOf(state, id)).join('、')}本籍发难`
    : protectedIds.length
      ? `${seatText}合访外道`
      : `${seatText}分访州县`;

  return {
    protectedDaoIds: protectedIds,
    targetDaoIds: targetIds,
    focusDaoIds: focusIds,
    rumorLead,
    conflict: focusIds.length > 0,
  };
}

/**
 * 观风参议本季可访察的县：按来源道过滤，本籍受保护；两席同籍时政敌本籍优先。
 * v2.3：军寨也是军管田亩，纳入访察；主 RNG 掷取仍最多 3 次，超出按优先级与田册情形确定性补足。
 */
export function guanfengSurveyTargets(state: GameState, pick: <T>(arr: T[]) => T): CountyData[] {
  const { targetCount } = guanfengSurveyStrength(state);
  if (targetCount <= 0) return [];
  const scope = guanfengSurveyScope(state);
  const focusRank = new Map(scope.focusDaoIds.map((id, idx) => [id, idx]));
  const pool = Object.values(state.counties)
    .filter((c) => scope.targetDaoIds.includes(c.daoId as string))
    .filter((c) => (c.hiddenLandRate ?? 0.12) > 0.03)
    .sort((a, b) => {
      const rankA = focusRank.get(a.daoId as string);
      const rankB = focusRank.get(b.daoId as string);
      if (rankA !== undefined || rankB !== undefined) {
        if (rankA === undefined) return 1;
        if (rankB === undefined) return -1;
        if (rankA !== rankB) return rankA - rankB;
      }
      return (b.hiddenLandRate ?? 0) - (a.hiddenLandRate ?? 0);
    });
  if (!pool.length) return [];
  const chosen: CountyData[] = [];
  // v2.3：随机掷取次数保持旧版上限 3（主 RNG 零漂移）；超出部分按优先级确定性补足。
  const randomCount = Math.min(3, targetCount);
  for (let i = 0; i < randomCount && pool.length; i++) {
    // 在优先级最高者中取一人，避免每次都是同一县
    const top = pool.slice(0, Math.min(4, pool.length));
    const c = pick(top);
    chosen.push(c);
    pool.splice(pool.indexOf(c), 1);
  }
  for (let i = chosen.length; i < targetCount && pool.length; i++) {
    const c = pool[0];
    chosen.push(c);
    pool.splice(0, 1);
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

/**
 * v2.5 巡察中使外派密查的履职画像（用户确认口径）：
 * - 缺员/非在任则不可差遣，引擎层给中文定性提示，不扣内帑、不掷 RNG。
 * - 清廉则密折更详、豪强好感多压；贪鄙则密折降为风闻、宦官势力增幅减半；
 *   忠诚低则借案邀功、势力额外 +1；吏治高则按验详明。
 * 纯函数、零 RNG、不暴露概率/公式/内部 ID，玩家侧只见中文定性。
 */
export interface ZhongshiFieldworkProfile {
  available: boolean;
  dossierTail: string;
  favorDelta: number;
  powerFactor: number;
  extraPower: number;
  toastTail: string;
  notice: string;
}

export function zhongshiFieldworkProfile(state: GameState): ZhongshiFieldworkProfile {
  const off = holder(state, 'xuncha_zhongshi');
  if (!off || off.status !== 'active') {
    return {
      available: false, dossierTail: '', favorDelta: 0, powerFactor: 1,
      extraPower: 0, toastTail: '', notice: '巡察中使缺员，密查无从差遣，可于紫宸殿补授。',
    };
  }
  const s = effectiveStats(off);
  const greedy = s.corruption >= 60;
  const clean = s.corruption < 45;
  const disloyal = off.loyalty < 55;
  const able = s.admin >= 65;
  return {
    available: true,
    dossierTail: greedy
      ? '中使操守有亏，所奏语焉不详，未可尽信。'
      : able
        ? '中使按验详明，文契印证无遗。'
        : '',
    favorDelta: clean ? -2 : 0,
    powerFactor: greedy ? 0.5 : 1,
    extraPower: disloyal ? 1 : 0,
    toastTail: greedy ? '所奏语焉不详' : able ? '按验详明' : clean ? '操守清正' : disloyal ? '借案邀功' : '',
    notice: '',
  };
}

/** 宗正寺卿对宗室禄米的核减与宗室怨望：核减得力则省银而招怨，缺员/贪腐则虚耗而见好。 */
export function royalStipendEffect(state: GameState): { factor: number; favorDelta: number; note: string } {
  const off = holder(state, 'zongzheng_qing');
  if (!off || off.status !== 'active' || off.corruption >= 55) {
    return { factor: 1.06, favorDelta: 1, note: '' };
  }
  return {
    factor: clamp(1.06 - off.admin * 0.002, 0.88, 1.04),
    favorDelta: -1,
    note: off.admin >= 70 ? '宗正寺卿核减虚冒禄米有方，宗室稍怨' : '宗正寺卿核减虚冒禄米，宗室怨望',
  };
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
 * 安抚使管清丈追征，观察使管民事民情；不侵入转运使的钱粮途耗脚价，纠劾属监察御史）。
 * 返回乘入「新增流民」的系数：吏治高→<1（预警先觉、增长被抚平）；吏治低→>1（民情迟滞、酿成流民）。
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
    : factor >= 1.06 ? `${dao.name}观察使${off.name}民情迟滞、壅于上闻` : '';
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
  const note = s.corruption >= 60
    ? '内廷采办虚耗，中旨传递走样'
    : s.admin >= 65 && s.corruption < 40
      ? '内廷传旨明晰，中旨如圣断'
      : '传旨循常，略有损益';
  return { factor, note };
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

// ==================== E2：同知枢密院事与三公坐议（v2.3 第 4–5 批）====================
// 约定（用户 2026-12-16 拍板「做实官职、不减官职」第 4–7 批）：
// 1. 同知管兵籍核销与军费稽核（佥书管军械采办，两者分工不重叠）；三公只影响朝议风向，不预行政任免。
// 2. 全部确定性纯函数、零 RNG、零状态写入；不新增 GameState 字段，旧档只读现有槽位。
// 3. 玩家侧只返回中文定性 note，不暴露概率、公式与内部 officeId。

export interface ShumiFushiAuditEffect {
  /** 议事三档实际出兵的核销系数（0.97~1.03）；玩家亲定人数不折 */
  troopRoll: number;
  /** 并入口径的每季军费核销减免（0~1） */
  supplyRelief: number;
  note: string;
}

/**
 * 同知枢密院事：兵籍核销与军费稽核。吏治高则虚冒稍清、实到兵额稍足；
 * 操守差则兵籍虚耗、实到稍减。缺员按中性返回，旧档零漂移。
 */
export function shumiFushiAuditFactor(state: GameState): ShumiFushiAuditEffect {
  const off = holder(state, 'shumi_fushi');
  if (!off || off.status !== 'active') return { troopRoll: 1, supplyRelief: 0, note: '' };
  const s = effectiveStats(off);
  const troopRoll = clamp(
    1 + (s.admin - 50) * 0.0012 - Math.max(0, s.corruption - 45) * 0.0012, 0.97, 1.03,
  );
  const supplyRelief = s.admin >= 65 && s.corruption < 55 ? 1 : 0;
  const note = troopRoll > 1.005
    ? `同知枢密院事${off.name}核销兵籍、军费稍清，虚冒渐少`
    : troopRoll < 0.995
      ? `同知枢密院事${off.name}稽核不力，兵籍军费多所虚耗`
      : '';
  return { troopRoll, supplyRelief, note };
}

export interface SanshiCounselEffect {
  /** 季末朝议观望衰减修正（-1 迟滞 / 0 如常 / +1 回稳更快） */
  stabilizeDelta: number;
  note: string;
}

/**
 * 三公坐议：在册未起复者按声望与忠诚给季末朝议观望衰减修正。
 * 高声望忠诚者坐镇议风、观望速释；贪鄙低声望者迟滞。只影响朝议风向，
 * 不改廷议席权重与属性立场、不碰荣养/起复损益、不新增奏折。
 */
export function sanshiCounselEffect(state: GameState): SanshiCounselEffect {
  const records = (state.sanshi ?? []).filter((r) => !r.restoredTurn);
  if (!records.length) return { stabilizeDelta: 0, note: '' };
  let sum = 0;
  let count = 0;
  let virtuous = 0;
  let flawed = 0;
  for (const rec of records) {
    const off = state.officials[rec.officialId];
    if (!off) continue;
    const prestige = effectiveStats(off).prestige;
    const loyalty = off.loyalty ?? 50;
    const corruption = off.corruption ?? 0;
    const delta = prestige >= 68 && loyalty >= 60 && corruption < 50 ? 1
      : corruption >= 60 || prestige < 40 || loyalty < 40 ? -1 : 0;
    sum += delta;
    count += 1;
    if (delta > 0) virtuous += 1;
    if (delta < 0) flawed += 1;
  }
  if (!count) return { stabilizeDelta: 0, note: '' };
  const stabilizeDelta = clamp(Math.round(sum / count), -1, 1);
  const note = stabilizeDelta > 0 ? `${virtuous}位三公坐议持重，朝议观望渐释`
    : stabilizeDelta < 0 ? `${flawed}位三公声望不孚，朝议观望难平` : '';
  return { stabilizeDelta, note };
}

/** 某官员是否在册三公且未起复：供卷宗判定是否显示坐议说明。 */
export function isSanshiIncumbent(state: GameState, officialId?: string | null): boolean {
  if (!officialId) return false;
  return (state.sanshi ?? []).some((r) => r.officialId === officialId && !r.restoredTurn);
}

// ==================== F：府州与寨堡守御实职（v2.3）====================
// 约定（用户 2026-12-16 拍板「做实官职、不减官职」第 1–3 批）：
// 1. 只补「府州统筹 / 府州守备 / 边寨守御」这一层，不覆盖知县税课、县尉巡辑、
//    道级经略/防御与长城可达的既有口径；兵籍仍归道，府州武职不另征兵。
// 2. 全部确定性纯函数、零 RNG、零状态写入；不新增 GameState 字段，旧档只读现有槽位。
// 3. 玩家侧只返回中文定性 note，不暴露概率、公式与内部 officeId。

/** 取地方槽位在任者：与中央 holder 分开查 localOffices，且要求 active。 */
function localHolder(state: GameState, officeId?: string | null) {
  if (!officeId) return undefined;
  const hid = state.localOffices[officeId]?.holderId;
  const off = hid ? state.officials[hid] : undefined;
  return off && off.status === 'active' ? off : undefined;
}

export interface PrefectureCivilEffect {
  /** 辖县田赋与商税统筹系数（0.94~1.06） */
  taxFactor: number;
  /** 辖县流民抚辑：+1 良吏多消化，-1 贪惰多流亡，0 如常 */
  refugeeRelief: number;
  note: string;
}

/**
 * 知府 / 知州：统筹辖县钱粮稽核与流民抚辑。
 * 边地「军」不设文官（governorOfficeId 为 null），按制度中性返回 1，不误判为缺员。
 */
export function prefectureCivilEffect(state: GameState, pfId: string): PrefectureCivilEffect {
  const pf = state.prefectures[pfId];
  if (!pf || !pf.governorOfficeId) return { taxFactor: 1, refugeeRelief: 0, note: '' };
  const off = localHolder(state, pf.governorOfficeId);
  if (!off) {
    return { taxFactor: 0.97, refugeeRelief: -1, note: `${pf.name}知府缺员，属县钱粮失于稽核、流民抚辑无人` };
  }
  const s = effectiveStats(off);
  const taxFactor = clamp(1 + (s.admin - 50) * 0.0024 - Math.max(0, s.corruption - 45) * 0.0012, 0.94, 1.06);
  const refugeeRelief = s.admin >= 65 && s.corruption < 55 ? 1
    : s.corruption >= 65 || s.admin < 35 ? -1 : 0;
  const note = refugeeRelief > 0
    ? `${pf.name}知府${off.name}督率得力，属县钱粮清、流民渐归`
    : refugeeRelief < 0
      ? `${pf.name}知府${off.name}贪惰，属县钱粮耗、流民失抚`
      : '';
  return { taxFactor, refugeeRelief, note };
}

export interface PrefectureMilitaryEffect {
  /** 本府州守备系数（0.94~1.06） */
  defenseFactor: number;
  /** 军纪对本道士气的季末修正（-1/0/+1） */
  moraleDelta: number;
  note: string;
}

/** 钤辖 / 都监 / 知军：本府州守备与军纪；缺员按废弛处理。 */
export function prefectureMilitaryEffect(state: GameState, pfId: string): PrefectureMilitaryEffect {
  const pf = state.prefectures[pfId];
  if (!pf || !pf.militaryOfficeId) return { defenseFactor: 1, moraleDelta: 0, note: '' };
  const off = localHolder(state, pf.militaryOfficeId);
  if (!off) {
    return { defenseFactor: 0.97, moraleDelta: -1, note: `${pf.name}武职缺员，城守无人、军纪渐弛` };
  }
  const s = effectiveStats(off);
  const defenseFactor = clamp(1 + (s.military - 50) * 0.0022 - Math.max(0, s.corruption - 45) * 0.0012, 0.94, 1.06);
  const moraleDelta = s.military >= 65 && s.corruption < 55 ? 1
    : s.corruption >= 65 || s.military < 35 ? -1 : 0;
  const note = moraleDelta > 0
    ? `${pf.name}${off.name}训练有方，城守坚、军纪肃`
    : moraleDelta < 0 ? `${pf.name}${off.name}贪惰废弛，城守薄、军纪坏` : '';
  return { defenseFactor, moraleDelta, note };
}

/** 道级府州武职汇总：按各府分防兵额加权，只在外层乘一次，不逐府叠加。 */
export function prefectureMilitaryDaoFactor(state: GameState, daoId: string): {
  factor: number; moraleDelta: number; note: string;
} {
  const pfs = Object.values(state.prefectures).filter((pf) => pf.daoId === daoId && pf.militaryOfficeId);
  if (!pfs.length) return { factor: 1, moraleDelta: 0, note: '' };
  let weightSum = 0;
  let factorSum = 0;
  let moraleSum = 0;
  let weakCount = 0;
  for (const pf of pfs) {
    const weight = Math.max(1, PREFECTURE_STATIONED_TROOPS[pf.id] ?? pf.stationedTroops ?? 1);
    const fx = prefectureMilitaryEffect(state, pf.id);
    weightSum += weight;
    factorSum += fx.defenseFactor * weight;
    moraleSum += fx.moraleDelta * weight;
    if (fx.moraleDelta < 0) weakCount += 1;
  }
  const factor = clamp(factorSum / weightSum, 0.94, 1.06);
  const moraleDelta = clamp(Math.round(moraleSum / weightSum), -1, 1);
  const note = moraleDelta > 0 ? '本道府州武职训练有方，守备增色'
    : moraleDelta < 0 ? `本道${weakCount}处府州武职废弛，军心稍懈` : '';
  return { factor, moraleDelta, note };
}

/**
 * 寨主 / 堡监押：本道边寨堡在任者武略与操守的守御加成（−2～+3）。
 * 县级主官不在 officials 字典时按平铺字段算；在任实体缺失者不计加成，也不额外惩罚。
 */
export function fortWardenDaoBonus(state: GameState, daoId: string): number {
  const forts = Object.values(state.counties).filter(
    (c) => c.isFrontierFort && c.daoId === daoId && c.magistrateName,
  );
  if (!forts.length) return 0;
  let sum = 0;
  let count = 0;
  for (const c of forts) {
    const oid = c.magistrateOfficialId ?? c.magistrateId;
    const off = oid ? state.officials[oid] : undefined;
    if (!off || off.status !== 'active') continue;
    const s = effectiveStats(off);
    sum += clamp((s.military - 50) * 0.06 - Math.max(0, s.corruption - 55) * 0.04, -2, 3);
    count += 1;
  }
  return count ? clamp(sum / count, -2, 3) : 0;
}
