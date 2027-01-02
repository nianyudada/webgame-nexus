// 三法司会审：御史纠劾高官 → 刑部主持/御史台会签/大理寺复核 → 回报定罪
// 只负责建案、署名表态、回报判定与折子生成；定罪执行在 simulation.resolveImpeachmentCaseAction
import {
  FactionId, GameState, ImpeachmentCase, ImpeachmentDossierEntry, Memorial, Official,
} from '../types/game';
import { SeededRng } from './rng';
import { isIntelStale } from './dossierView';
import { resolveLevel } from './officialRelations';
import { memorialIntelLine } from './imperialIntelligence';
import { clampP2Modifier } from './p2Modifiers';
import { recommendationImpeachmentHeatSource, findRecommender } from './recommendationCredit';
import { nationalPolicyModifierSource } from './nationalPolicy';
import { stanceTrendModifierSource } from './factionStanceTrend';
import { qingliuImpeachmentHeatSource } from './factionEntrenchment';
import { evidenceScoreModifier, getDossierCorroborationLabelFor, refreshCaseIntegrityNote } from './evidenceIntegrity';
import { buildMentorLinks, applyMentorLinkFavor, mentorLinkSentence } from './mentorNetwork';
import { censorVerificationBonus } from './officeDutySystem';
import { isRoyalBloodOfficial } from './royalPeerageSystem';
import { buildOffenseEvidence, crimeForOffense } from './offenseSystem';
import { SENTENCE_LABEL, recommendSentence, sentenceChoiceHint } from './punishmentSystem';
import { namedOfficeSender } from './officeLabel';

/**
 * 是否为「宗室世掌禁军」的殿前司都指挥使。
 * 祖制下宗室掌兵已属特例，开局即被弹劾查实会逼出「皇弟查实罢免、皇子未成年、太监掌兵」的链锁反应
 * 故自动弹劾评分与查实门槛对这类目标单独从宽（不影响玩家手动付法司的权力）。
 */
function isRoyalGuardCommander(o: Official | undefined): boolean {
  return Boolean(o && o.officeId === 'dianqiansi' && isRoyalBloodOfficial(o));
}

const CRIMES: ImpeachmentCase['crime'][] = ['贪墨', '结党', '失职', '酷虐', '枉法'];

type Stance = 'severe' | 'lenient' | 'neutral';

/** 罪名分档——罪名基础档 + 贪墨额 + 证据强度，不额外掷骰（保 RNG 隔离） */
const CRIME_SEVERITY_BASE: Record<ImpeachmentCase['crime'], 0 | 1 | 2> = {
  失职: 0, 结党: 1, 枉法: 1, 贪墨: 1, 酷虐: 2, 欺罔: 2,
};
export function deriveImpeachmentSeverity(
  crime: ImpeachmentCase['crime'],
  corruption: number,
  evidence: string,
  transferredCount = 0,
): ImpeachmentCase['severity'] {
  let score = CRIME_SEVERITY_BASE[crime];
  if (corruption >= 70) score += 2;
  else if (corruption >= 50) score += 1;
  if (evidence.includes('密折') || evidence.includes('旧案卷')) score += 1;
  if (transferredCount >= 3) score += 1;
  return score >= 3 ? '重' : score >= 1 ? '中' : '轻';
}

/**
 * 可弹劾对象：中央、道、府州、县级在任官（非宦官、非先帝老臣、非监察御史自身）。
 * 监察御史自身有问题时由中丞发起（走中央官口径），不在此自动池内。
 */
export function impeachableOfficials(state: GameState): Official[] {
  return Object.values(state.officials).filter((o) => {
    if (o.status !== 'active' || !o.officeId || o.faction === 'eunuch') return false;
    if (o.id === 'off_predecessor_elder') return false;
    // 监察御史自身不入普通自动弹劾池：其纠劾权由上官（中丞）或皇城司密档处理
    if (String(o.officeId).endsWith(':censor')) return false;
    const { level } = resolveLevel(o, state);
    return level === 'central' || level === 'dao' || level === 'prefecture' || level === 'county';
  });
}

/**
 * 自动弹劾门槛（避免乱弹、信息过载）：
 * - 贪墨 ≥70：无条件触发（忠诚再高也纠劾）
 * - 否则须 贪墨 ≥55 且 忠诚 ≤40 双条件同时成立
 * 其他劣迹（卷宗密档）不再单独触发，只作为已触发者的影响因子。
 */
export function isImpeachmentWorthy(o: Official): boolean {
  if (o.corruption >= 70) return true;
  return o.corruption >= 55 && (o.loyalty ?? 60) <= 40;
}

/** 自动弹劾：按新门槛挑目标；每季至多一件 */
export function pickAutoImpeachmentTarget(state: GameState, rng: SeededRng): Official | null {
  if (state.memorials.some((m) => !m.resolved && m.kind === 'official_impeachment')) return null;
  if (state.impeachments.some((c) => c.status !== 'closed' && state.turn - c.startTurn < 3)) return null;
  const pool = impeachableOfficials(state).filter((o) => isImpeachmentWorthy(o) && o.status === 'active');
  if (!pool.length) return null;
  const scored = pool.map((o) => ({
    o,
    // 宗室掌禁军自动弹劾评分从宽——密档权重减半、野心项不计
    // 但 rng.next 仍在原位原序调用（零漂移），只调分数不调抽取。
    // 举主信用低者更"显眼"，与后续派系倾向/国策源一并送统一出口整体钳位
    score: o.corruption * 0.5
      + (o.hiddenSecrets?.length ?? 0) * (isRoyalGuardCommander(o) ? 6 : 12)
      + (isRoyalGuardCommander(o) ? 0 : (o.ambition ?? 0) * 0.15)
      + rng.next() * 30
      + clampP2Modifier(
        'impeachmentHeat',
        recommendationImpeachmentHeatSource(findRecommender(state, o)),
        nationalPolicyModifierSource(state, 'impeachmentHeat'),
        qingliuImpeachmentHeatSource(state),
        stanceTrendModifierSource(state, 'impeachmentHeat'),
      ),
  })).sort((a, b) => b.score - a.score);
  return scored[0]?.o ?? null;
}

/** 弹劾人（御史中丞在任者） */
function findYushi(state: GameState): { name: string; id?: string } {
  const y = Object.values(state.officials).find((o) => o.officeId === 'yushi_zhongcheng' && o.status === 'active');
  return y ? { name: y.name, id: y.id } : { name: '御史台' };
}

/**
 * 判定弹劾目标的所属道、所属府州军与署名档位。
 * - 中央官（level=central）：signerTier=central，仅御史中丞单署
 * - 道级文武主官（level=dao）：signerTier=dao，本道监察御史＋御史中丞联名
 * - 州府军及下属县寨堡官（level=prefecture/county）：signerTier=prefecture，对应按察御史＋所属本道监察御史联名
 * 目标所属道与府州军：优先取 resolveLevel 给出的 daoId/prefId，旧档按 officeId 前缀与 prefecture/county 反查兜底。
 */
function targetJurisdiction(state: GameState, target: Official): {
  jurisdiction: 'central' | 'local';
  tier: 'central' | 'dao' | 'prefecture';
  daoId?: string;
  censor?: { name: string; id?: string };
  pfCensor?: { name: string; id?: string };
} {
  const { level, daoId: levelDaoId, prefId: levelPrefId } = resolveLevel(target, state);
  if (level !== 'dao' && level !== 'prefecture' && level !== 'county') {
    return { jurisdiction: 'central', tier: 'central' };
  }
  const tier = level === 'dao' ? 'dao' : 'prefecture';
  const oid = String(target.officeId ?? '');
  let daoId = levelDaoId;
  if (!daoId) {
    const m = oid.match(/^dao:([^:]+):/);
    if (m) daoId = m[1];
  }
  if (!daoId) {
    const pref = Object.values(state.prefectures).find((p) =>
      p.governorOfficeId === oid || p.militaryOfficeId === oid || p.censorOfficeId === oid);
    daoId = pref?.daoId;
  }
  if (!daoId) {
    const county = Object.values(state.counties).find((c) =>
      c.magistrateOfficialId === target.id || c.magistrateId === target.id ||
      c.marshalOfficialId === target.id || c.marshalId === target.id);
    daoId = county?.daoId;
  }
  const dao = daoId ? state.daos[daoId as keyof typeof state.daos] : undefined;
  const censorId = dao?.censorOfficeId ? state.localOffices[dao.censorOfficeId]?.holderId : undefined;
  const censorOff = censorId ? state.officials[censorId] : undefined;
  let pfCensor: { name: string; id?: string } | undefined;
  if (tier === 'prefecture') {
    let prefId = levelPrefId;
    if (!prefId) {
      const pm = oid.match(/^pf:([^:]+):/);
      if (pm) prefId = pm[1];
    }
    if (!prefId) {
      const pref = Object.values(state.prefectures).find((p) =>
        p.governorOfficeId === oid || p.militaryOfficeId === oid);
      prefId = pref?.id;
    }
    if (!prefId) {
      const county = Object.values(state.counties).find((c) =>
        c.magistrateOfficialId === target.id || c.magistrateId === target.id ||
        c.marshalOfficialId === target.id || c.marshalId === target.id);
      prefId = county?.prefectureId;
    }
    const pfCensorOid = prefId
      ? (state.prefectures[prefId]?.censorOfficeId ?? `pf:${prefId}:censor`)
      : undefined;
    const pfCensorId = pfCensorOid ? state.localOffices[pfCensorOid]?.holderId : undefined;
    const pfCensorOff = pfCensorId ? state.officials[pfCensorId] : undefined;
    if (pfCensorOff) pfCensor = { name: pfCensorOff.name, id: pfCensorOff.id };
  }
  return {
    jurisdiction: 'local',
    tier,
    daoId,
    censor: censorOff ? { name: censorOff.name, id: censorOff.id } : undefined,
    pfCensor,
  };
}

/** 弹劾署名档位（旧档缺省按 jurisdiction 推导，保持历史案卷署名口径不变） */
export function impeachmentSignerTier(
  c: Pick<ImpeachmentCase, 'signerTier' | 'jurisdiction'>,
): 'central' | 'dao' | 'prefecture' {
  if (c.signerTier) return c.signerTier;
  return c.jurisdiction === 'local' ? 'dao' : 'central';
}

/**
 * 弹劾折与回报折的御史台联名文案（全中文，不含内部标识）：
 * - prefecture：对应按察御史＋所属本道监察御史
 * - dao：本道监察御史＋御史中丞
 * - central：御史中丞单署
 */
export function impeachmentSignerNames(
  c: ImpeachmentCase,
  yushiName = c.accuserName,
): string {
  const tier = impeachmentSignerTier(c);
  const censor = c.censorName ? `${c.censorName}（本道监察御史）` : '本道监察御史';
  const pfCensor = c.pfCensorName ? `${c.pfCensorName}（按察御史）` : '按察御史';
  if (tier === 'prefecture') return `${pfCensor}、${censor}`;
  if (tier === 'dao') return `御史中丞${yushiName}、${censor}`;
  return `御史中丞${yushiName}`;
}

/** 编年与裁决说明所用的简短联名（不带职衔括注） */
export function impeachmentSignerShort(
  c: ImpeachmentCase,
  yushiName = c.accuserName,
): string {
  const tier = impeachmentSignerTier(c);
  if (tier === 'prefecture') return `${c.pfCensorName ?? '按察御史'}、${c.censorName ?? '本道监察御史'}`;
  if (tier === 'dao') return `御史中丞${yushiName}、${c.censorName ?? '本道监察御史'}`;
  return `御史中丞${yushiName}`;
}

/**
 * 三法司第三司——大理寺复核。
 * 大理寺卿已实体化为可任免官缺（dali_qing）。
 * 复核票由在任大理寺卿本人署名；该官缺空缺或被劾/弹劾人回避时第三票缺位
 * （"无人覆核"本身即缺员代价），不再临时抓京朝文官署名。
 */
function findDali(state: GameState, excludeIds: string[]): { name: string; stance: Stance; note: string } {
  const holderId = state.centralOffices.dali_qing?.holderId;
  const off = holderId ? state.officials[holderId] : undefined;
  if (!off || off.status !== 'active' || excludeIds.includes(off.id)) {
    return { name: '大理寺卿（缺员）', stance: 'neutral', note: '大理寺无人视事，刑名覆核暂缺。' };
  }
  const s = stanceOf(off, '大理寺卿');
  return { name: off.name, stance: s.stance, note: s.note };
}

/**
 * 在审案卷按现任大理寺卿实时补署（立案快照为「缺员」时才补）。
 * 仅对尚未回报（in_progress）的案卷生效，排除被劾人与劾者回避
 * 已回报、已结案的历史案卷保留立案原署名，以存史笔。
 * 纯读取、不改存档结构。
 */
export function liveDaliSignerForCase(
  state: GameState,
  c: Pick<ImpeachmentCase, 'status' | 'daliName' | 'targetOfficialId' | 'accuserId'>,
): { name: string; stance: Stance; note: string } | null {
  if (c.status !== 'in_progress') return null;
  if (!c.daliName?.includes('缺员')) return null;
  const holderId = state.centralOffices.dali_qing?.holderId;
  const off = holderId ? state.officials[holderId] : undefined;
  if (!off || off.status !== 'active') return null;
  if (off.id === c.targetOfficialId || off.id === c.accuserId) return null;
  const s = stanceOf(off, '大理寺卿');
  return { name: s.name, stance: s.stance, note: s.note };
}

/** 署名表态：依刑部尚书/御史中丞的派系与性格推演 */
function stanceOf(off: Official | undefined, fallbackName: string): { name: string; stance: Stance; note: string } {
  if (!off) return { name: fallbackName, stance: 'neutral', note: '据律平议，不偏不倚。' };
  const p = off.personality;
  if (off.faction === 'qingliu' || p === 'strong') {
    return { name: off.name, stance: 'severe', note: '臣掌刑名，赃证若实，当依律重论，以肃朝纲。' };
  }
  if (off.faction === 'shijia' || off.faction === 'haoqiang' || p === 'steady') {
    return { name: off.name, stance: 'lenient', note: '人臣躻舛，宜先训诫观后效；遽加重典，恐伤国体。' };
  }
  return { name: off.name, stance: 'neutral', note: '臣唯据律断，情罪相符然后定谳。' };
}

/**
 * 外朝证据来源：折子只写外朝可得之据——巡察中使密折是钦差正式文书
 * 可入法司；皇城司密档属御前私藏，不写入御史折，须经函询/主动移文另附公文（见 transferredDossiers）。
 */
export function evidenceOf(state: GameState, target: Official, _rng: SeededRng): string {
  if (state.investigations.some((i) => i.targetOfficialId === target.id && i.resultType === 'corrupt')) {
    return '巡察中使按验密折在案，与风闻互证';
  }
  if (target.dossierNotes?.length) {
    return `旧案卷及法司旧牍数事（${target.dossierNotes.length} 条），与风闻相参`;
  }
  return '御史台风闻数事，尚待法司按验';
}

/** 取卷宗中针对某官的密档条目（御前所有，尚未必移交法司） */
export function dossiersForOfficial(state: GameState, officialId: string): ImpeachmentDossierEntry[] {
  return (state.intelligence?.surveillanceLog ?? []).filter((l) =>
    l.refKeys?.some((k) => k === `official:${officialId}`) && !isIntelStale(state, l)
  ).map((l) => ({
    turn: l.turn,
    target: l.target,
    text: l.text,
    reporterName: l.reporterName,
    category: l.category,
  }));
}

/**
 * 函询移交：三法司（经皇帝朱批付勘）向皇城司发函，皇城司把卷宗中针对该员的密档
 * 以公文形式移交，写入案件台账，此后才可作为按验之据。未设司则无档可移。
 */
export function transferDossiersToCase(
  state: GameState, c: ImpeachmentCase, kind: 'inquiry' | 'proactive',
): number {
  if (!state.intelligence || state.intelligence.level < 1) return 0;
  const entries = dossiersForOfficial(state, c.targetOfficialId);
  if (!entries.length) return 0;
  c.transferredDossiers = [...(c.transferredDossiers ?? []), ...entries];
  c.transferKind = kind;
  refreshCaseIntegrityNote(state, c);
  return entries.length;
}

/** 皇城司主动移文折：密档罪证积累，请以公文付三法司按验（皇帝朱批） */
export function buildHuangchengsiTransferMemorial(
  state: GameState, targetId: string, dossiers: ImpeachmentDossierEntry[],
): Memorial {
  const target = state.officials[targetId];
  const name = target?.name ?? '某官';
  // 皇城司移文罪名走统一映射；仍按贪腐分“受贿贪墨/一般失职”两途，不改掷骰。
  const crime: ImpeachmentCase['crime'] = crimeForOffense((target?.corruption ?? 0) >= 55 ? 'bribery' : 'county_incompetent');
  const eunuch = state.tutorial?.eunuchName ?? '王谨';
  const lines = dossiers.slice(-5).map((d) => {
    const label = getDossierCorroborationLabelFor(state, d);
    return `　第${d.turn}季·${d.target}：${memorialIntelLine(d.text)}${d.reporterName ? `（勾当皇城司公事${d.reporterName}）` : ''}${label ? `［${label}］` : ''}`;
  }).join('\n');
  return {
    id: `mem_hctransfer_${state.turn}_${targetId.slice(-8)}`,
    turn: state.turn,
    kind: 'huangchengsi_transfer',
    title: `皇城司移文：请付法司按验${name}`,
    senderName: eunuch,
    senderOffice: '皇城司',
    senderFaction: 'imperial',
    targetOfficialId: targetId,
    transferTargetOfficialId: targetId,
    transferDossiers: dossiers,
    body:
      `臣${eunuch}谨奏：臣司平日广布耳目，于${target?.officeLabel ?? '在任官'}${name}积有密档 ${dossiers.length} 条。\n` +
      `摘其要者如左：\n${lines}\n` +
      `前项皆臣司私家之记，未经外朝；今罪证积多，不敢自专，谨具公文移送三法司，请付刑部主持、御史台会签按验虚实。` +
      `若陛下以为未可，臣即封存原档，不复擅达。`,
    resolved: false,
    urgent: true,
    choices: [
      { id: 'refer_trial', label: '朱批付法司', hint: '准移文，密档入案卷，付三法司按验', style: 'primary' as const },
      { id: 'shelve', label: '封存原档', hint: '不许移送，密档留御前，该官暂不按验', style: 'secondary' as const },
    ],
  };
}

/**
 * 季末扫描：皇城司主动移文。某在任官密档累计 ≥3 条、无在审案、三季内未移文
 * 则生成一份移文折请皇帝朱批（每季至多一件，取罪证最多者）。未设司或拖欠经费不触发。
 */
export function scanHuangchengsiTransfers(state: GameState): void {
  const intel = state.intelligence;
  if (!intel || intel.level < 1 || (intel.upkeepSeasons ?? 0) > 0) return;
  if ((state.impeachments ?? []).some((c) => c.status !== 'closed' && state.turn - c.startTurn < 3)) return;
  if (state.memorials.some((m) => !m.resolved && m.kind === 'huangchengsi_transfer')) return;
  const cooldown = intel.proactiveTransferTurns ?? {};
  // 三法司会审针对中央/道级高官，与御史弹劾口径一致（一次算好，避免循环内重复过滤）
  const eligible = new Set(impeachableOfficials(state).map((o) => o.id));
  const candidates = new Map<string, ImpeachmentDossierEntry[]>();
  (intel.surveillanceLog ?? []).forEach((l) => {
    (l.refKeys ?? []).forEach((k) => {
      if (!k.startsWith('official:')) return;
      const id = k.slice('official:'.length);
      if (!eligible.has(id)) return;
      if (state.turn - (cooldown[id] ?? -99) < 3) return;
      if (isIntelStale(state, l)) return;
      const list = candidates.get(id) ?? [];
      if (!list.some((e) => e.turn === l.turn && e.text === l.text)) {
        list.push({ turn: l.turn, target: l.target, text: l.text, reporterName: l.reporterName, category: l.category });
      }
      candidates.set(id, list);
    });
  });
  const best = [...candidates.entries()]
    .filter(([, list]) => list.length >= 3)
    .sort((a, b) => b[1].length - a[1].length)[0];
  if (!best) return;
  intel.proactiveTransferTurns = { ...cooldown, [best[0]]: state.turn };
  state.memorials.unshift(buildHuangchengsiTransferMemorial(state, best[0], best[1]));
}

/** 建立弹劾案并入台账 */
export function createImpeachmentCase(
  state: GameState,
  targetId: string,
  source: 'auto' | 'manual' | 'intel_transfer',
  rng: SeededRng,
  override?: { crime?: ImpeachmentCase['crime']; evidence?: string },
): ImpeachmentCase | null {
  const target = state.officials[targetId];
  if (!target || target.status !== 'active') return null;
  const accuser = findYushi(state);
  // 弹劾署名按三档：中央官仅中丞；道级文武主官由本道监察御史＋中丞；州府军及辖区由对应按察御史＋所属本道监察御史。
  const { jurisdiction, tier, censor, pfCensor } = targetJurisdiction(state, target);
  const xingbu = stanceOf(Object.values(state.officials).find((o) => o.officeId === 'xingbu' && o.status === 'active'), '刑部尚书');
  const yushi = stanceOf(
    accuser.id ? state.officials[accuser.id] : undefined,
    '御史中丞',
  );
  const dali = findDali(state, [accuser.id ?? '', targetId]);
  // 第3项：师门/同年联动至多两条；排除弹劾人，避免弹劾人自保其门生
  const mentorLinks = buildMentorLinks(state, targetId, accuser.id ? [accuser.id] : []);
  const crime = override?.crime ?? rng.pick(CRIMES);
  // 所有入口统一经证据真源；此处不额外消费 rng，只把已附卷密档计入分档权重。
  const evidenceBundle = buildOffenseEvidence(state, targetId, override?.evidence ?? evidenceOf(state, target, rng));
  const evidence = evidenceBundle.text;
  const c: ImpeachmentCase = {
    id: `impeach_${state.turn}_${targetId.slice(-8)}`,
    targetOfficialId: targetId,
    targetName: target.name,
    targetLabel: target.officeLabel || '在任官',
    accuserName: accuser.name,
    accuserId: accuser.id,
    crime,
    severity: deriveImpeachmentSeverity(crime, target.corruption, evidence, evidenceBundle.transferredCount),
    evidence,
    source,
    startTurn: state.turn,
    dueTurn: state.turn + rng.int(1, 2),
    status: 'in_progress',
    xingbuName: xingbu.name,
    xingbuStance: xingbu.stance,
    xingbuNote: xingbu.note,
    yushiName: yushi.name,
    yushiStance: yushi.stance,
    yushiNote: yushi.note,
    daliName: dali.name,
    daliStance: dali.stance,
    daliNote: dali.note,
    jurisdiction,
    signerTier: tier,
    censorName: censor?.name,
    censorId: censor?.id,
    pfCensorName: pfCensor?.name,
    pfCensorId: pfCensor?.id,
    mentorLinks,
  };
  applyMentorLinkFavor(state, mentorLinks);
  state.impeachments = state.impeachments ?? [];
  state.impeachments.push(c);
  return c;
}

/** 弹劾折：三选项（付三法司 / 先停职待勘 / 留中）；按署名档位联署 */
export function buildImpeachmentMemorial(state: GameState, c: ImpeachmentCase): Memorial {
  const tier = impeachmentSignerTier(c);
  const signers = impeachmentSignerNames(c);
  const senderOffice = tier === 'prefecture' ? '御史台·按察监察'
    : tier === 'dao' ? '御史台·本道监察' : '御史台';
  const cosign = tier === 'prefecture'
    ? (c.pfCensorName || c.censorName ? `并${[c.pfCensorName && `${c.pfCensorName}（按察御史）`, c.censorName && `${c.censorName}（本道监察御史）`].filter(Boolean).join('、')}` : '')
    : tier === 'dao' && c.censorName ? `并本道监察御史${c.censorName}` : '';
  return {
    id: `mem_impeach_${c.id}`,
    turn: state.turn,
    kind: 'official_impeachment',
    title: `御史纠劾${c.targetName}折`,
    senderName: signers,
    senderOffice,
    senderFaction: 'qingliu',
    targetOfficialId: c.targetOfficialId,
    impeachmentCaseId: c.id,
    impeachmentTargetLabel: c.targetLabel,
    impeachmentCrime: `${c.crime}：${c.evidence}`,
    body:
      `${signers}谨按：${c.targetLabel}${c.targetName}，近有${c.crime}之嫌。\n` +
      `风闻所据：${c.evidence}。臣等愚以为，事涉朝纲，不可不明其是非。\n` +
      `伏请陛下下付三法司，令刑部主持、御史台${cosign}会签，按验虚实，然后论罪；` +
      `若遽加诛罚而事或无据，恐伤朝廷公信。抑或先行停职待勘，以安众议。` +
      `${mentorLinkSentence(c.mentorLinks) ? `\n${mentorLinkSentence(c.mentorLinks)}` : ''}`,
    resolved: false,
    urgent: true,
    choices: [
      { id: 'refer_trial', label: '付三法司会审', hint: '刑部主持、御史台会签，一至二季回报', style: 'primary' as const },
      { id: 'suspend_first', label: '先停职待勘', hint: '即日解任，同时付法司按验', style: 'secondary' as const },
      { id: 'shelve', label: '留中不问', hint: '压下弹章，清流颇怨，朝议或谓庇护', style: 'secondary' as const },
    ],
  };
}

/** 会审结论判定：贪腐/劣迹为底，证据强弱与法司立场为权重 */
export function judgeImpeachment(state: GameState, c: ImpeachmentCase, rng: SeededRng): 'substantiated' | 'false_charge' | 'insufficient' {
  const target = state.officials[c.targetOfficialId];
  const corruption = target?.corruption ?? 30;
  // 密档数据只有经公文移交法司后才作证据；未移交的御前密档不左右判决。
  // 旧闻不可定罪：即便当年已移交，逾期也不再计入证据优势。
  const transferred = (c.transferredDossiers ?? []).filter((d) => !isIntelStale(state, d));
  // 御前私藏改读 secretNotes；dossierNotes 现为外朝旧案卷，归 evidenceBoost 一侧
  const secretBoost = transferred.length > 0
    ? (target?.hiddenSecrets?.length ?? 0) * 8 + (target?.secretNotes?.length ?? 0) * 4
    : 0;
  // 移交密档按条数加成（3 条封顶 18）；外朝证据（中使密折/旧案卷）权重自 11 提至 14
  const dossierBoost = Math.min(18, transferred.length * 6);
  const evidenceBoost = (c.evidence.includes('密折') || c.evidence.includes('旧案卷') ? 14 : 0) + dossierBoost;
  // 立场权重（刑部±12/御史±8/大理±6，合计±26）。
  // 大理寺卿实体化后复核票略加重，体现"此缺有人则覆核有分量"；缺员时 stance 恒 neutral、本票自然归零。
  const stanceBoost = c.xingbuStance === 'severe' ? 12 : c.xingbuStance === 'lenient' ? -12 : 0;
  const yushiBoost = c.yushiStance === 'severe' ? 8 : c.yushiStance === 'lenient' ? -8 : 0;
  // 大理寺复核票（略轻于刑部，重过御史台之外的新增分量，体现独立复核定位）
  const daliBoost = c.daliStance === 'severe' ? 6 : c.daliStance === 'lenient' ? -6 : 0;
  // 欺罔（大灾瞒报）证据来自勘灾硬据，事实分独立于官员贪腐，仍可被法司立场左右
  const fraudBoost = c.crime === '欺罔' ? 20 : 0;
  const integrity = evidenceScoreModifier(state, c);
  // 监察线查实准确度：中丞/本道监察御史治才高则实据更易采信、贪腐高则徇私压案。
  // 纯确定性加分，不改弹劾触发条件、不消费 rng（rng.int 仍在原位原序），只改判决分。
  const localDaoId = impeachmentSignerTier(c) !== 'central' ? targetJurisdiction(state, target).daoId : undefined;
  const verify = censorVerificationBonus(state, localDaoId);
  // 贪墨事实分 0.55→0.60（用户拍板退档），证据/密档两项权重不动，防止放大证据操纵。
  // rng.int(-14,14) 仍在原位原序调用，零漂移。
  let score =
    corruption * 0.60 + secretBoost * 0.55 + evidenceBoost * 0.55 + fraudBoost
    + stanceBoost + yushiBoost + daliBoost + integrity.bonus + verify.bonus + rng.int(-14, 14)
    + qingliuImpeachmentHeatSource(state);
  // 孤证封顶只压证据分，不替换 45/18 硬阈值。
  // 贪墨 ≥75 的巨贪豁免封顶——事实本身已足，不再被「仅一条密档」数学上卡死
  // 豁免后仍受法司立场与 rng 影响，从宽三票照样压到证据不足，不动摇「风闻不可单凭定罪」。
  if (typeof integrity.cap === 'number' && corruption < 75) score = Math.min(score, integrity.cap);
  // 宗室世掌禁军者查实门槛提高 +12（须 score≥57），避免开局即被查实而逼出
  // 「皇弟罢免→皇子未成年→太监掌兵」链锁；纯确定性、不消费 rng，玩家手动付法司不受此限。
  const substantiateThreshold = isRoyalGuardCommander(target) ? 57 : 45;
  if (score >= substantiateThreshold) return 'substantiated';
  if (score <= 18) return 'false_charge';
  return 'insufficient';
}

function resultLabel(r: ImpeachmentCase['result'], source?: ImpeachmentCase['source']): string {
  // 玩家从卷宗御旨付勘的案子，若按验无实，是“所劾无实”，不是御史坐诬告。
  if (r === 'false_charge' && source === 'manual') return '所劾无实';
  return r === 'substantiated' ? '查实' : r === 'false_charge' ? '诬告' : '证据不足';
}

/**
 * 证据不足时按案件实际缺口提示补证路径。
 * 纯读案件字段、不改存档结构；只写玩家可知的外朝证据与公文移文。
 */
function insufficientEvidenceHint(c: ImpeachmentCase): string {
  const hasExternal = c.evidence.includes('密折') || c.evidence.includes('旧案卷');
  const transferred = c.transferredDossiers?.length ?? 0;
  if (!hasExternal && transferred === 0) {
    return '宜令巡察中使按验取密折入卷，或朱批函询令皇城司移送密档，勿恃风闻。';
  }
  if (transferred === 0) {
    return '外朝已有旧牍，然皇城司密档尚未付法司，可朱批函询移送相参。';
  }
  if (transferred <= 1) {
    return '密档已入卷，然旁证未足，宜续访外朝证据，勿以孤证定谳。';
  }
  return '密档虽多而未得旁证相合，宜再勘验，勿遽定谳。';
}

/** 回报折：按结论给不同处置；查实才开放依律极刑，特旨始终可选 */
export function buildImpeachmentReportMemorial(
  state: GameState,
  c: ImpeachmentCase,
  liveDali?: { name: string; note: string } | null,
): Memorial {
  const result = c.result ?? 'insufficient';
  const report = c.reportText ?? '';
  // 御史台一票按署名档位联署：州府军及辖区由按察御史＋本道监察御史；道级由监察御史＋中丞；中央官仅中丞。
  const yushiSigner = impeachmentSignerNames(c, c.yushiName);
  // 回报折按现任大理寺卿实时补署（与在审案卷展示同口径），不改案卷立案快照
  const daliSigner = liveDali
    ? `大理寺卿${liveDali.name}：${liveDali.note}`
    : c.daliName?.includes('缺员')
    ? `大理寺卿：缺员未视事，刑名覆核暂缺。`
    : `大理寺卿${c.daliName ?? '大理寺卿'}：${c.daliNote ?? '据律覆核。'}`;
  const stances =
    `刑部尚书${c.xingbuName}：${c.xingbuNote}\n` +
    `${yushiSigner}：${c.yushiNote}\n` +
    daliSigner;
  // 查实回报折统一量刑：三法司先给建议，玩家可免罚/减等/依律/加等，特旨越法另列。
  const target = state.officials[c.targetOfficialId];
  const manualUnfounded = c.source === 'manual' && result === 'false_charge';
  const reportLabel = resultLabel(result, c.source);
  const recommended = recommendSentence(c, target, state);
  const specialExecute = { id: 'special_execute', label: '越法特旨赐死', hint: '越过法司议罪，仍须在案凭据；冤狱计数、朝局动荡', style: 'danger' as const };
  const specialImplicate = { id: 'special_implicate', label: '越法特旨诛杀', hint: '越过法司议罪，仍须在案凭据；大狱兴、人人自危', style: 'danger' as const };
  const substantiatedOrder = [
    { id: 'sentence_exempt', label: '免罚申诫', hint: sentenceChoiceHint(c, 'sentence_exempt', target, state), style: 'secondary' as const },
    { id: 'sentence_reduce', label: '减等发落', hint: sentenceChoiceHint(c, 'sentence_reduce', target, state), style: 'secondary' as const },
    { id: 'sentence_recommended', label: `依律：${SENTENCE_LABEL[recommended]}`, hint: '三法司按罪状、赃证与覆核意见所拟；依法论罪不按擅杀冤狱记', style: 'primary' as const },
    { id: 'sentence_aggravate', label: '加等发落', hint: sentenceChoiceHint(c, 'sentence_aggravate', target, state), style: 'secondary' as const },
    specialExecute,
    specialImplicate,
  ];
  const choices = result === 'substantiated'
    ? substantiatedOrder
    : result === 'false_charge' && manualUnfounded
    ? [
        { id: 'close_case', label: '寝议结案', hint: '前议无实，案结不问；朝议或谓君上过听风闻', style: 'secondary' as const },
        { id: 'reassure_target', label: '慰谕被劾官', hint: '稍释前嫌，被劾官忠诚略复，士林谓圣断不偏', style: 'primary' as const },
        { id: 'monitor', label: '留案续访', hint: '不罪其人，但密留后查；隐患仍在，日后可再成大案', style: 'secondary' as const },
        specialExecute,
        specialImplicate,
      ]
    : result === 'false_charge'
    ? [
        { id: 'rebuke_accuser', label: '斥责御史', hint: '涉案派系满意、言路受挫', style: 'secondary' as const },
        { id: 'warn_both', label: '告诫双方', hint: '各方平淡，案结事宁', style: 'secondary' as const },
        { id: 'uphold_accuser', label: '维护御史续查', hint: '清流满意，涉案官员忠诚暴跌', style: 'primary' as const },
        { id: 'special_execute', label: '特旨赐死', hint: '法司已辨诬，仍凭在案弹劾强杀；冤狱重、天下侧目', style: 'danger' as const },
        { id: 'special_implicate', label: '特旨诛杀', hint: '法司已辨诬，仍凭在案弹劾兴狱；冤狱双倍、人人自危', style: 'danger' as const },
      ]
    : [
        { id: 'transfer', label: '明升暗降调离', hint: '风险暂移，党羽仍在', style: 'secondary' as const },
        { id: 'monitor', label: '留任长期监视', hint: '密派耳目，留待后查', style: 'primary' as const },
        { id: 'close_case', label: '结案不问', hint: '隐患留存，日后或成大案', style: 'secondary' as const },
        { id: 'special_execute', label: '特旨赐死', hint: '证据不足仍凭在案弹劾强杀；冤狱计数、朝局动荡', style: 'danger' as const },
        { id: 'special_implicate', label: '特旨诛杀', hint: '证据不足仍凭在案弹劾兴狱；冤狱双倍、朝野侧目', style: 'danger' as const },
      ];
  return {
    id: `mem_impeach_report_${c.id}`,
    turn: state.turn,
    kind: 'official_impeachment',
    title: `三法司回报：${c.targetName}（${reportLabel}）`,
    ...namedOfficeSender(state, 'xingbu', {
      senderName: '刑部尚书', senderOffice: '三法司', senderFaction: 'qingliu',
    }),
    targetOfficialId: c.targetOfficialId,
    impeachmentCaseId: c.id,
    body:
      `臣等奉旨按验${c.targetLabel}${c.targetName}一案，今据实上报：\n${report}\n\n${stances}\n\n` +
      `${mentorLinkSentence(c.mentorLinks) ? `${mentorLinkSentence(c.mentorLinks)}\n\n` : ''}` +
      `${result === 'substantiated' ? `法司议罪：${SENTENCE_LABEL[recommended]}。依法论罪不按擅杀冤狱记；若行株连，亲族同党之狱仍以大狱书之。\n` : ''}` +
      `罪疑惟轻，国有常刑，伏候圣裁。`,
    resolved: false,
    urgent: result === 'substantiated',
    choices,
  };
}

/** 每季推进在审案：到期回报并生成定罪折 */
export function reportImpeachments(state: GameState, rng: SeededRng): void {
  state.impeachments = state.impeachments ?? [];
  state.impeachments.forEach((c) => {
    if (c.status !== 'in_progress' || c.dueTurn > state.turn) return;
    const result = judgeImpeachment(state, c, rng);
    // 回报折按现任大理寺卿实时补署（若立案时缺员而回报时已补人），在改状态前取、判定之后取，不影响判定
    const liveDali = liveDaliSignerForCase(state, c);
    c.result = result;
    c.status = 'reported';
    const target = state.officials[c.targetOfficialId];
    const manualUnfounded = c.source === 'manual' && result === 'false_charge';
    const reportLabel = resultLabel(result, c.source);
    const transferLine = (c.transferredDossiers?.length ?? 0) > 0
      ? `据皇城司移文密档 ${c.transferredDossiers!.length} 条（${c.transferKind === 'proactive' ? '该司主动移送' : '奉旨函询移送'}），已附卷参验。`
      : '';
    const reportMap: Record<string, string> = {
      substantiated:
        `按验得实：${c.targetName}${c.crime}罪名成立。${c.evidence}，赃证俱在，人证可质。${transferLine}依律当论其罪。`,
      false_charge: manualUnfounded
        ? `按验无实：${c.targetName}并无${c.crime}实据，前此纠劾多出风闻，未得实据，难坐其罪。${transferLine}请圣上裁度。`
        : `按验无实：${c.targetName}并无${c.crime}实据，原劾多出风闻揣测，系御史误听流言。${transferLine}请雪其诬。`,
      insufficient:
        `按验未竟：${c.targetName}一案线索零碎，有嫌疑而无铁证。${c.evidence}，${transferLine}未足定谳。${insufficientEvidenceHint(c)}请圣上裁度。`,
    };
    c.reportText = reportMap[result];
    const mem = buildImpeachmentReportMemorial(state, c, liveDali);
    state.memorials.unshift(mem);
    state.rumors.unshift({
      id: `rumor_impeach_${state.turn}_${c.id}`,
      turn: state.turn,
      source: '御史风闻',
      text: `三法司回报${target?.name ?? c.targetName}案：${reportLabel}，折在宣政殿候裁。`,
    } as never);
  });
}

/** 弹劾案关闭时登记台账（由 simulation 定罪后调用） */
export function closeImpeachment(state: GameState, caseId: string, disposition: string): void {
  const c = state.impeachments?.find((x) => x.id === caseId);
  if (!c) return;
  c.status = 'closed';
  c.disposition = disposition;
  c.closedTurn = state.turn;
  const target = state.officials[c.targetOfficialId];
  if (target) {
    target.dossierNotes = target.dossierNotes ?? [];
    target.dossierNotes.push(`三法司会审：${c.crime}案，${resultLabel(c.result, c.source)}，处置：${disposition}。`);
  }
  state.chronicle.unshift({
    turn: state.turn, year: state.year, season: state.season,
    category: '人事',
    summary: `三法司结案：${c.targetName}${c.crime}案，${resultLabel(c.result, c.source)}，${disposition}。`,
    notable: c.result === 'substantiated',
  } as never);
  if (state.chronicle.length > 180) state.chronicle.length = 180;
}

/** 派系标签用于卷宗展示（占位导出，供 UI 引用） */
export const IMPEACHMENT_FACTION_LABEL: Record<FactionId, string> = {
  qingliu: '清流', xungui: '勋贵', shijia: '世家', haoqiang: '豪强', eunuch: '宦官', imperial: '宗室',
};
