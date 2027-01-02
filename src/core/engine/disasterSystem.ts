/**
 * 灾情三档 · 瞒报 · 勘灾 · 弹劾衔接
 *
 * 设计（用户确认）：
 * - 灾情落地按小/中/大三档，田赋、流民、民心、商业、持续季数按档计（DISASTER_SEVERITY）。
 * - 地方观察使/安抚使按贪腐、派系、性格掷定是否瞒报；奏报者发急递折，瞒报者只留风闻。
 * - 皇城司密报对瞒报灾给风闻级线索，对已奏报但处置迟缓给核验式密报；全部标急报。
 * - 连续两季未发现的瞒报灾，御史台出风闻折保底。
 * - 遣使勘灾：御史下季回报（可能被地方口径遮掩），中使当季得硬证据；回报折可付三法司。
 */
import {
  DaoId,
  DISASTER_SEVERITY,
  GameState,
  IntelLogEntry,
  Memorial,
} from '../types/game';
import { SeededRng } from './rng';
import { GRAIN_PER_SILVER_FREIGHT, canPayWithGrainFallback, payWithGrainFallback } from './economyScale';
import { createImpeachmentCase, buildImpeachmentMemorial } from './impeachmentSystem';
import { disasterCrimeForConcealment } from './offenseSystem';
import { noteJuannaEarmark } from './juannaEarmark';
import { noteDutyDeed } from './dutyDeeds';
import { namedOfficeSender } from './officeLabel';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** 该道现任观察使/安抚使 */
function daoGovernor(state: GameState, daoId: DaoId) {
  const officeId = state.daos[daoId]?.civilOfficeId;
  const holderId = officeId ? state.localOffices[officeId]?.holderId : undefined;
  return holderId ? state.officials[holderId] : undefined;
}

/** 归因档位：水患/疫病偏大，旱灾/蝗灾偏小 */
export function rollDisasterSeverity(rng: SeededRng, type: '旱灾' | '水患' | '蝗灾' | '疫病') {
  const r = rng.next();
  if (type === '水患' || type === '疫病') {
    if (r < 0.20) return 'large' as const;
    if (r < 0.55) return 'medium' as const;
    return 'small' as const;
  }
  if (r < 0.08) return 'large' as const;
  if (r < 0.38) return 'medium' as const;
  return 'small' as const;
}

/** 瞒报判定：基础概率按档，贪腐/派系/性格修正，封顶 85% */
export function rollConcealment(
  state: GameState,
  rng: SeededRng,
  severity: 'small' | 'medium' | 'large',
  daoId: DaoId
): { concealed: boolean; governorId?: string; governorName?: string } {
  const gov = daoGovernor(state, daoId);
  if (!gov) return { concealed: false };
  let chance = DISASTER_SEVERITY[severity].concealBase;
  if (gov.corruption >= 50) chance += 0.20;
  if (gov.faction === 'haoqiang' || gov.faction === 'shijia') chance += 0.15;
  if (gov.faction === 'qingliu') chance -= 0.15;
  if (gov.personality === 'upright') chance -= 0.15;
  if (gov.personality === 'weak') chance += 0.10;
  chance = clamp(chance, 0, 0.85);
  return { concealed: rng.chance(chance), governorId: gov.id, governorName: gov.name };
}

/** 断言某道灾情的档位配置（旧档无字段时按中灾兜底） */
export function severityOf(dao: { disasterSeverity?: 'small' | 'medium' | 'large' }) {
  return dao.disasterSeverity ?? 'medium';
}

/**
 * 赈济规格按灾级缩放（单一真相源）：小灾约全额 1/3、中灾约 2/3、大灾全额。
 * 成本与民心收益同源，杜绝「小灾赈济亏本、大灾才划算」的激励倒挂。
 * 旧档无档位字段时由 severityOf 兜底为中灾，金额不变。
 */
export const RELIEF_COST: Record<'small' | 'medium' | 'large', { silver: number; grain: number; morale: number }> = {
  small:  { silver: 8000,  grain: 80000,  morale: 4 },
  medium: { silver: 16000, grain: 160000, morale: 7 },
  large:  { silver: 24000, grain: 240000, morale: 10 },
};

/** 取某档赈济规格；fraction 用于大朝会「酌量减赈」等按比例缩放的入口 */
export function reliefCostFor(severity: 'small' | 'medium' | 'large', fraction = 1) {
  const base = RELIEF_COST[severity];
  return {
    silver: Math.round(base.silver * fraction),
    grain: Math.round(base.grain * fraction),
    morale: Math.max(2, Math.round(base.morale * fraction)),
  };
}

/** 灾情落地即入年度台账：供大朝会户部汇报与历代总录按年统计 */
export function recordDisasterOccurrence(
  state: GameState,
  daoId: DaoId,
  type: '旱灾' | '水患' | '蝗灾' | '疫病',
  severity: 'small' | 'medium' | 'large',
  concealed: boolean
): void {
  if (!state.disasterYearLog) state.disasterYearLog = [];
  const occurrenceId = `dis_${state.year}_${state.turn}_${daoId}`;
  if (state.daos[daoId]) state.daos[daoId].disasterOccurrenceId = occurrenceId;
  state.disasterYearLog.push({
    occurrenceId,
    year: state.year,
    turn: state.turn,
    daoId,
    daoName: state.daos[daoId]?.name ?? '该道',
    type,
    severity,
    concealed,
    reported: !concealed,
  });
}

/** 回填指定灾次的查实/赈济状态。 */
export function updateDisasterYearEntry(
  state: GameState,
  daoId: DaoId,
  patch: { verified?: boolean; relieved?: boolean }
): void {
  const log = state.disasterYearLog;
  if (!log?.length) return;
  const occurrenceId = state.daos[daoId]?.disasterOccurrenceId;
  if (occurrenceId) {
    const exact = log.find((e) => e.occurrenceId === occurrenceId);
    if (exact) { Object.assign(exact, patch); patchAnnualArchiveDisaster(state, exact); return; }
  }
  for (let i = log.length - 1; i >= 0; i--) {
    if (log[i].daoId === daoId) {
      Object.assign(log[i], patch);
      patchAnnualArchiveDisaster(state, log[i]);
      return;
    }
  }
}

/**
 * 归档后回填：年度总录是冬季末的快照，冬季灾的查实/赈济多在次年
 * 此处把最新状态同步回已归档年份，避免总录与实时台账口径不一致。
 */
function patchAnnualArchiveDisaster(state: GameState, entry: import('../types/game').DisasterYearEntry): void {
  const rec = (state.annualArchive ?? []).find((r) => r.year === entry.year);
  if (!rec?.disasters) return;
  const detailIndex = rec.disasters.details.findIndex((d) => d.startsWith(`${entry.daoName}${entry.type}（`));
  const summary = `${entry.daoName}${entry.type}（${DISASTER_SEVERITY[entry.severity].label}）·${entry.concealed ? '初报隐瞒' : '据实奏闻'}` +
    `${entry.verified ? '，已勘实' : ''}${entry.relieved ? '，已赈济' : '，未赈'}`;
  if (detailIndex >= 0) rec.disasters.details[detailIndex] = summary;
  else rec.disasters.details.push(summary);
  rec.disasters.verified = rec.disasters.details.filter((d) => d.includes('，已勘实')).length;
  rec.disasters.relieved = rec.disasters.details.filter((d) => d.includes('，已赈济')).length;
}

/** 生成地方急递·灾异请赈折（奏报者） */
export function buildDisasterUrgentMemorial(
  state: GameState,
  daoId: DaoId,
  severity: 'small' | 'medium' | 'large'
): Memorial {
  const dao = state.daos[daoId];
  const gov = daoGovernor(state, daoId);
  const cfg = DISASTER_SEVERITY[severity];
  const relief = reliefCostFor(severity);
  return {
    id: `mem_disaster_urgent_${state.turn}_${daoId}`,
    turn: state.turn,
    kind: 'disaster_urgent',
    title: `地方急递 · ${dao.name}${dao.disaster}请赈折`,
    senderName: gov?.name ?? `${dao.name}观察使`,
    senderOffice: gov?.officeLabel ?? '观察使司',
    senderFaction: gov?.faction ?? 'qingliu',
    senderId: gov?.id,
    body:
      `臣${gov?.name ?? '某'}谨奏：本道${dao.name}今岁遭${dao.disaster}，灾势${{ small: '尚浅', medium: '颇剧', large: '甚重' }[severity]}。` +
      `田禾损伤，乡间已有流民离乡，民心惶惧。伏乞朝廷速发粮银赈济，并免本道今岁田赋若干，` +
      `使民得安生，不至于啸聚为乱。臣已开常平仓先行抚恤，然仓储备少，恐难持久。`,
    resolved: false,
    urgent: true,
    daoId,
    choices: [
      { id: 'relieve_now', label: '即刻开仓赈济', hint: `拨银${relief.silver.toLocaleString()}两+粮${relief.grain.toLocaleString()}石，即行止流民`, style: 'primary' },
      { id: 'send_inquiry', label: '遣使勘灾核实', hint: '先查虚实再定赈济，恐误赈期', style: 'secondary' },
      { id: 'shelve_relief', label: '留中徐议', hint: '下有司议处，地方照常输赋', style: 'danger' },
    ],
  };
}

/** 将灾情密档写入皇城司 surveillanceLog（供急报置顶与勘灾链使用） */
export function pushDisasterIntel(
  state: GameState,
  opts: {
    daoId: DaoId;
    text: string;
    core: string;
    reporterName: string;
    urgent?: boolean;
  }
): void {
  if (!state.intelligence) return;
  const level = state.intelligence.level as 1 | 2 | 3;
  const log: IntelLogEntry = {
    turn: state.turn,
    target: state.daos[opts.daoId]?.name ?? '某道',
    text: opts.text,
    core: opts.core,
    reporterName: opts.reporterName,
    category: 'disaster',
    refKeys: [`dao:${opts.daoId}`],
    urgent: opts.urgent ?? true,
    intelLevel: level || 1,
  };
  state.intelligence.surveillanceLog = [...(state.intelligence.surveillanceLog ?? []), log].slice(-60);
}

/**
 * 季末推进灾情：按档造成流民/民心/商业损失，递减持续季数；到期清除。
 * 由 advanceSeason STEP G 调用（此时本季税收已计算完毕，故首季只落地不扣税）。
 */
export function applySeasonalDisasterEffects(state: GameState, _rng: SeededRng, diffRefugee = 1): void {
  Object.values(state.daos).forEach((dao) => {
    if (!dao.disaster) return;
    const cfg = DISASTER_SEVERITY[severityOf(dao)];
    if (!dao.disasterRelieved) {
      const waterMitigated = dao.disaster === '水患' && (dao.waterWorksUntilTurn ?? 0) >= state.turn;
      const refugee = Math.round(cfg.refugeePerCounty * diffRefugee * (waterMitigated ? 0.45 : 1));
      Object.values(state.counties).forEach((c) => {
        if (c.daoId !== dao.id) return;
        c.morale = clamp(c.morale - cfg.moraleLoss, 5, 100);
        c.refugees += refugee;
        c.commerce = clamp(Math.round((c.commerce ?? 30) - cfg.commerceLoss), 0, 100);
      });
      state.legacy.famineCount += 1;
      state.rebellionPressure = clamp(state.rebellionPressure + (severityOf(dao) === 'large' ? 8 : 4), 0, 100);
    }
    dao.disasterTurnsLeft = (dao.disasterTurnsLeft ?? cfg.seasons) - 1;
    if (dao.disasterTurnsLeft <= 0 || dao.disasterRelieved) {
      dao.disaster = null;
      dao.disasterRelieved = false;
      dao.disasterSeverity = undefined;
      dao.disasterTurnsLeft = 0;
      dao.disasterConcealed = false;
      dao.disasterConcealerId = undefined;
      dao.disasterReported = false;
      dao.disasterVerified = false;
      dao.disasterHiddenTurns = 0;
      dao.disasterOccurrenceId = undefined;
    }
  });
}

/** 对已奏报但处置迟缓的灾，皇城司出核验式密报；对瞒报灾给风闻级线索。全部标急报。 */
export function reportDisasterIntel(state: GameState, rng: SeededRng): void {
  if (!state.intelligence || state.intelligence.level === 0) return;
  const level = state.intelligence.level;
  Object.values(state.daos).forEach((dao) => {
    if (!dao.disaster || dao.disasterRelieved) return;
    const reporter = pickDisasterReporter(state, rng);
    const sev = severityOf(dao);
    // 瞒报季数的累计改由 simulation 的保底循环独立执行
    // 本函数在皇城司未设（情报等级 0）时整体早退，累加放这里会让保底折永不触发。
    if (dao.disasterVerified) {
      // 已勘实：据实复核，不再遮掩
      pushDisasterIntel(state, {
        daoId: dao.id,
        text: `皇城司急报：${dao.name}灾情已勘实，地方奏报与仓粮出库互核无异，然流民犹未安辑。`,
        core: `${dao.name}灾情勘实，赈济尚未见效。`,
        reporterName: reporter,
      });
      return;
    }
    if (dao.disasterReported) {
      // 已奏报：核验仓粮与流民是否相符
      pushDisasterIntel(state, {
        daoId: dao.id,
        text: level >= 2
          ? `皇城司急报：${dao.name}虽奏称已赈，然仓粮出库与奏报不符，流民未见稍减，恐有虚报。`
          : `皇城司急报：${dao.name}奏报已赈，然民间嗟怨未息，虚实未明。`,
        core: `${dao.name}奏称已赈，然仓粮出库与奏报不符。`,
        reporterName: reporter,
      });
    } else if (dao.disasterConcealed) {
      // 瞒报：只给风闻级线索，不点灾种（L1/2/3 信息量不同）
      const core = `乡间传言${dao.name}田禾尽损，官府禁人言灾。`;
      pushDisasterIntel(state, {
        daoId: dao.id,
        text: level >= 3
          ? `皇城司急报：${dao.name}乡间传言田禾尽损、流民塞道，而官府出示"地方安堵"之文，前后抵牾，疑有隐瞒。`
          : level === 2
          ? `皇城司急报：${dao.name}乡间传言田禾尽损，官府禁人言灾，所奏"安堵"恐未可尽信。`
          : `皇城司急报：风闻${dao.name}乡间传言田禾尽损，官府禁人言灾，未可尽信。`,
        core,
        reporterName: reporter,
      });
    }
  });
}

function pickDisasterReporter(state: GameState, rng: SeededRng): string {
  const officers = state.intelligence?.gouDangOfficers ?? [];
  if (officers.length) return `勾当皇城司公事${rng.pick(officers).name}`;
  return state.tutorial?.eunuchName ?? '王谨';
}

/** 连续两季未发现的瞒报灾：御史台风闻折保底，避免信息盲导致亡国 */
export function buildConcealmentRumor(state: GameState, daoId: DaoId): Memorial {
  const dao = state.daos[daoId];
  const gov = daoGovernor(state, daoId);
  return {
    id: `mem_disaster_conceal_${state.turn}_${daoId}`,
    turn: state.turn,
    kind: 'disaster_concealment',
    title: `御史台风闻 · ${dao.name}奏报不实折`,
    ...namedOfficeSender(state, 'yushi_zhongcheng', {
      senderName: '御史中丞', senderOffice: '御史台', senderFaction: 'qingliu',
    }),
    body:
      `臣闻${dao.name}乡间流民渐众，田禾多损，而本道奏报犹称"地方安堵"，前后抵牾。` +
      `若地方官隐匿灾情、妄报丰稔，则朝廷赈济失时，民怨所积，恐生大患。` +
      `伏请遣使按验，若果有欺罔，付三法司按问，以儆效尤。`,
    resolved: false,
    urgent: true,
    daoId,
    choices: [
      { id: 'inquiry_yushi', label: '遣御史按验', hint: '下季回报，或为地方口径所蒙', style: 'primary' },
      { id: 'inquiry_zhongshi', label: '遣中使密查', hint: '当季得实据，然宦官势长', style: 'secondary' },
      { id: 'shelve_rumor', label: '留中不问', hint: '风闻未有实据，暂不处置', style: 'danger' },
    ],
  };
}

/**
 * 遣使勘灾：御史（0银，下季回报，可能被地方一致口径遮掩）／中使（内帑 12,000两，当季回报硬证据但抬宦官势力）。
 * 精力系统已移除，改以银两与宦官好感为代价。
 */
export function dispatchDisasterInquiry(
  prevState: GameState,
  daoId: DaoId,
  method: 'yushi' | 'zhongshi'
): GameState {
  const state: GameState = structuredClone(prevState);
  const dao = state.daos[daoId];
  if (!dao?.disaster) {
    state.toastMessage = `${dao?.name ?? '该道'}当前无灾可勘。`;
    return state;
  }
  // 同一道同一季已有在办勘验则不再重复差遣（避免多封回报折与中使重复扣银）。
  const alreadyOrdered = (state.disasterInquiries ?? []).some(
    (q) => q.daoId === daoId && q.status === 'in_progress' && q.orderedTurn === state.turn
  );
  if (alreadyOrdered) {
    state.toastMessage = `${dao.name}灾情本季已遣使勘验，待回报后再行处置。`;
    return state;
  }
  if (method === 'zhongshi') {
    // 中使差遣动用内帑（皇帝私财），金额下调至 12,000 两；内帑不足则只提示不阻断。
    if (!state.imperialPurser) {
      state.imperialPurser = { balance: 0, lastIncome: [], lastUpkeep: 0, totalBribes: 0 };
    }
    if (state.imperialPurser.balance < 12000) {
      state.toastMessage = '内帑不足：遣中使密查需 12,000 两，折子照常呈上，暂未扣款。';
    } else {
      state.imperialPurser.balance -= 12000;
      state.imperialPurser.lastUpkeep = (state.imperialPurser.lastUpkeep ?? 0) + 12000;
    }
    state.factions.eunuch.favor = clamp(state.factions.eunuch.favor + 3, 0, 100);
    state.factions.eunuch.eventModifier = (state.factions.eunuch.eventModifier ?? 0) + 2;
  }
  state.disasterInquiries = state.disasterInquiries ?? [];
  const reporterName = method === 'zhongshi'
    ? `内侍省中使（${state.tutorial?.eunuchName ?? '王谨'}遣）`
    : '巡按御史';
  state.disasterInquiries.push({
    id: `dis_inq_${state.turn}_${daoId}_${method}`,
    daoId,
    method,
    orderedTurn: state.turn,
    dueTurn: method === 'zhongshi' ? state.turn : state.turn + 1,
    status: 'in_progress',
    reporterName,
  });
  state.toastMessage = `已遣${method === 'zhongshi' ? '中使' : '御史'}勘验${dao.name}灾情，` +
    (method === 'zhongshi' ? '当季即得实据。' : '下季回报。');
  return state;
}

/** 季末结算勘灾差遣，生成回报折 */
export function settleDisasterInquiries(state: GameState, rng: SeededRng): void {
  const pending = (state.disasterInquiries ?? []).filter((q) => q.status === 'in_progress' && q.dueTurn <= state.turn);
  for (const q of pending) {
    const dao = state.daos[q.daoId];
    if (!dao) { q.status = 'reported'; continue; }
    const gov = daoGovernor(state, q.daoId);
    // 御史可能被地方一致口径遮掩：贪腐高/豪强/世家时遮掩概率大；中使必得实
    const shielded = q.method === 'yushi' && !dao.disasterVerified &&
      rng.chance(clamp(0.25 + (gov?.corruption ?? 30) / 200 + (gov?.faction === 'haoqiang' || gov?.faction === 'shijia' ? 0.2 : 0), 0.2, 0.7));
    const sev = severityOf(dao);
    let text: string;
    if (!dao.disaster) {
      text = `臣${q.reporterName}谨覆：${dao.name}前报灾情已息，地方称安堵，未敢臆断。`;
    } else if (shielded) {
      text = `臣${q.reporterName}谨覆：至${dao.name}遍询吏民，皆称岁事如常、地方安堵。风闻流民之说，或系讹传，臣未敢遽信。`;
    } else {
      dao.disasterVerified = true;
      updateDisasterYearEntry(state, q.daoId, { verified: true });
      const crimeNote = dao.disasterConcealed && gov
        ? `本道${gov.name}先匿灾不报，及臣按验，始称灾歉，显有欺罔之嫌。`
        : `本道已具实奏报，然赈济稽迟，流民未减。`;
      text = `臣${q.reporterName}谨覆：${dao.name}实遭${dao.disaster}，灾势${{ small: '尚浅', medium: '颇剧', large: '甚重' }[sev]}，` +
        `田禾损伤、流民在道。${crimeNote}臣谨具灾状并仓粮出库簿册以闻。`;
    }
    q.status = 'reported';
    q.resultText = text;
    const mem: Memorial = {
      id: `mem_dis_inq_${state.turn}_${q.daoId}`,
      turn: state.turn,
      kind: 'disaster_investigation',
      title: `勘灾回报 · ${dao.name}${dao.disaster ?? '灾情'}`,
      senderName: q.reporterName,
      senderOffice: q.method === 'zhongshi' ? '内侍省' : '御史台',
      senderFaction: q.method === 'zhongshi' ? 'eunuch' : 'qingliu',
      body: text,
      resolved: false,
      urgent: true,
      daoId: q.daoId,
      choices: [
        { id: 'relieve', label: '就地赈济', hint: `银${reliefCostFor(sev).silver.toLocaleString()}两+粮${reliefCostFor(sev).grain.toLocaleString()}石，安辑流民`, style: 'primary' },
        { id: 'impeach_governor', label: '付三法司按问', hint: '查实瞒报者以欺罔/失职论', style: 'danger' },
        { id: 'shelve_inquiry', label: '留中', hint: '存档备查，暂不处置', style: 'secondary' },
      ],
    };
    state.memorials.unshift(mem);
  }
}

/**
 * 统一赈济结算：所有赈济入口（急递折/勘灾折/司农寺卿/大朝会）共走此函数。
 * 返回是否成功；已赈济的灾不再重复扣费。
 */
export function relieveDisaster(
  state: GameState,
  daoId: DaoId,
  opts?: { silver?: number; grain?: number; morale?: number }
): boolean {
  const dao = state.daos[daoId];
  if (!dao?.disaster || dao.disasterRelieved) return false;
  const cost = reliefCostFor(severityOf(dao));
  const silver = opts?.silver ?? cost.silver;
  const grain = opts?.grain ?? cost.grain;
  // 赈济银不足时允许以常平仓粮折付（3石=1两，单季额度共享）。
  // 实物赈粮与折银粮同出常平仓，须合计校验库存，避免同批粮被支出两次致库存穿底。
  const silverShort = Math.max(0, silver - state.treasury);
  const neededGrain = grain + silverShort * GRAIN_PER_SILVER_FREIGHT;
  if (state.grain < neededGrain || !canPayWithGrainFallback(state, silver)) return false;
  const reliefGrain = payWithGrainFallback(state, silver);
  if (reliefGrain < 0) return false;
  state.grain -= grain;
  dao.disasterRelieved = true;
  state.legacy.disastersRelieved += 1;
  updateDisasterYearEntry(state, daoId, { relieved: true });
  // 中央官部务实绩——赈济到账记户部尚书一笔
  noteDutyDeed(state, 'hubu', {
    turn: state.turn,
    kind: 'relief',
    detail: `赈济${state.daos[daoId]?.name ?? '该道'}到账（银${silver.toLocaleString()}两、粮${grain.toLocaleString()}石）`,
    weight: 4,
  });
  Object.values(state.counties).forEach((c) => {
    if (c.daoId === daoId) {
      c.morale = clamp(c.morale + (opts?.morale ?? cost.morale), 0, 100);
      c.refugees = Math.max(0, Math.round(c.refugees * 0.5));
    }
  });
  // 第7项③：赈济成功且当季在征「灾荒赈济」捐纳 → 记一笔定向用途（不改国库实收）
  noteJuannaEarmark(state, 'relief');
  return true;
}

/** 勘灾回报折裁决：就地赈济 / 付三法司 / 留中 */
export function resolveDisasterInquiryMemorial(
  prevState: GameState,
  memId: string,
  choiceId: string
): GameState {
  const state: GameState = structuredClone(prevState);
  const mem = state.memorials.find((m) => m.id === memId);
  if (!mem || mem.kind !== 'disaster_investigation') return state;
  const daoId = mem.daoId as DaoId;
  const dao = state.daos[daoId];
  mem.resolved = true;
  if (choiceId === 'relieve' && dao?.disaster) {
    if (relieveDisaster(state, daoId)) {
      mem.resolutionNote = '朱批：即发银米赈济，安辑流民。';
      state.toastMessage = `已赈济${dao.name}灾民。`;
    } else {
      mem.resolutionNote = dao.disasterRelieved ? '该道已赈济，毋庸重复拨发。' : '库银或仓粮不足，赈济未行。';
      state.toastMessage = dao.disasterRelieved ? `${dao.name}已赈济，无需重复。` : '库银或仓粮不足，无法赈济。';
    }
  } else if (choiceId === 'impeach_governor') {
    const daoIdToUse = daoId;
    const govId = dao?.disasterConcealerId ??
      (() => { const off = state.localOffices[state.daos[daoIdToUse].civilOfficeId]?.holderId; return off; })();
    const crime = disasterCrimeForConcealment(severityOf(dao ?? {}) === 'large', Boolean(dao?.disasterConcealed));
    const intelLevel = state.intelligence?.level ?? 0;
    const evidence = dao?.disasterVerified
      ? `${intelLevel > 0 ? '皇城司密档＋' : ''}勘灾折：${dao.name}${dao?.disaster ?? '灾情'}，奏报不实，仓粮出库与灾状互证`
      : '御史台风闻与流民骤增之象，尚待法司按验';
    const rng = new SeededRng(state.rngSeed);
    const c = govId ? createImpeachmentCase(state, govId, 'manual', rng, { crime, evidence }) : null;
    state.rngSeed = rng.seed;
    if (c) {
      const imem = buildImpeachmentMemorial(state, c);
      state.memorials.unshift(imem);
      resolveDisasterInquiryAccusation(state, imem, 'refer_trial');
      mem.resolutionNote = `朱批：付三法司按问${c.targetName}${crime}。`;
      state.toastMessage = `已付三法司按问${c.targetName}。`;
    } else {
      mem.resolutionNote = '该道长官已不在任，无从纠劾。';
      state.toastMessage = '该道长官已离任，弹劾未成。';
    }
  } else {
    mem.resolutionNote = '朱批：留中。灾状存档，暂不处置。';
    state.toastMessage = '勘灾折已留中。';
  }
  return state;
}

/** 内联：直接付三法司，避免与 simulation 中的 resolveImpeachmentAccusation 循环依赖 */
function resolveDisasterInquiryAccusation(state: GameState, mem: Memorial, choiceId: string): void {
  if (choiceId !== 'refer_trial') return;
  mem.resolved = true;
  mem.resolutionNote = '径付三法司按验，一至二季回报。';
  const c = state.impeachments?.find((x) => x.id === mem.impeachmentCaseId);
  if (c) c.status = 'in_progress';
}
