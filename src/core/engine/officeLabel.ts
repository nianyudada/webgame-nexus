/**
 * 官职显示名统一口径（2026-12-09）
 *
 * 背景：旧档/异常路径可能把槽位内部 ID（如 `pf:pf_jingzhao:gov`、
 * `dao:qingan:civil`）写进 Official.officeLabel，导致玩家可见面
 * （列席百官、卷宗、铨政、荐举名单等）直接泄漏内部 ID。
 *
 * 本模块是「官职显示名」的唯一真相源：
 * - tuituiOfficeLabel(state, officeId)：槽位 ID → 中文官名。
 * - isSlotIdLabel(label)：判断一个字符串是否是槽位内部 ID。
 * - displayOfficialLabel(state, off)：渲染兜底，脏 officeLabel 自动译回中文。
 * - migrateOfficeLabels(state)：读档时批量清洗存量脏数据（不消费 rng、不升 schemaVersion）。
 */
import type { CentralOfficeId, FactionId, GameState, Official } from '../types/game';
import { CENTRAL_OFFICES } from '../data/staticData';

/** 槽位内部 ID 形如 `pf:xxx:gov` / `dao:xxx:civil` / `county:xxx` */
export function isSlotIdLabel(label: string | null | undefined): boolean {
  if (!label) return false;
  return /^(pf|dao|county):[^:]+:[A-Za-z]+$/.test(label) || /^county:[^:]+$/.test(label);
}

/** 内部官职标识：带前缀槽位 ID 与裸中央官 ID（如 shumi_fushi、hubu、chenghuangsi）均须译中文，不得外露。 */
export function isInternalOfficeId(label: string | null | undefined): boolean {
  if (!label) return false;
  return isSlotIdLabel(label) || label in CENTRAL_OFFICES || label === 'chenghuangsi';
}

/** 官职显示名（与 simulation.getOfficeMeta 口径一致） */
export function tuituiOfficeLabel(state: GameState, officeId: string): string {
  if (officeId in CENTRAL_OFFICES) return CENTRAL_OFFICES[officeId as keyof typeof CENTRAL_OFFICES].name;
  if (officeId === 'chenghuangsi') return '提举皇城司';
  const parts = officeId.split(':');
  if (parts[0] === 'dao') {
    const daoId = parts[1] as keyof typeof state.daos;
    const dao = state.daos[daoId];
    const name = dao?.name ?? '该道';
    if (parts[2] === 'defense') return `${name}防御使`;
    if (parts[2] === 'expedition') return `${name}经略使`;
    return `${name}${dao?.isFrontier ? '安抚使' : '观察使'}`;
  }
  if (parts[0] === 'pf') {
    const pfId = parts[1];
    const pf = state.prefectures[pfId];
    const name = pf?.name ?? '该州府';
    if (parts[2] === 'gov') return `${name}${pf?.type === '府' ? '知府' : pf?.type === '军' ? '知军' : '知州'}`;
    return `${name}${pf?.type === '军' ? '知军' : pf?.type === '府' ? '兵马钤辖' : '兵马都监'}`;
  }
  return state.officials[officeId]?.officeLabel ?? '某职';
}

/**
 * 渲染兜底：给定官员，返回玩家可见的中文官名。
 * - officeLabel 正常 → 原样返回（不干扰「致仕荣休」「削职为民」等状态标签）。
 * - officeLabel 是槽位 ID → 用 officeId 译回中文；officeId 也脏则用 label 自身再译。
 * - 两者都没有或槽位无法译出 → 中文泛指「某职」，绝不回吐内部 ID。
 */
export function displayOfficialLabel(state: GameState, off: Pick<Official, 'officeLabel' | 'officeId'> | null | undefined): string {
  if (!off) return '';
  const label = off.officeLabel ?? '';
  if (!isInternalOfficeId(label)) return label;
  const id = off.officeId && isInternalOfficeId(off.officeId) ? off.officeId : (off.officeId || label);
  return tuituiOfficeLabel(state, id);
}

/**
 * 玩家可见「任地标签」：地缘档 + 具体地名，如「京畿·京兆府」「边境·朔方道」「内地·清禾县」。
 * 供卷宗、优叙折、轮转折解释「同秩迁重」——品级照旧、任地由轻移重。
 * - 地缘档取自所属道的 id/isFrontier（京畿道→京畿，边道→边境，其余→内地）；
 * - 道级官取本道、府州军取所属道、县取所属道；中央官/内廷/观风/皇城司/三师无地方任地，返回空串。
 * 纯只读派生：不消费 rng、不写存档字段、不暴露内部 ID 或数字权重。
 */
function regionOfDao(state: GameState, daoId: string | undefined): string {
  if (!daoId) return '内地';
  const dao = state.daos[daoId as keyof typeof state.daos];
  if (!dao) return '内地';
  if (dao.id === 'jingji') return '京畿';
  return dao.isFrontier ? '边境' : '内地';
}

/**
 * v2.7 第17批：治所同城标注（纯派生、零 RNG、零新增字段）。
 * 道治所读 dao.seatPfId/originalSeatPfId（失守迁移时随之变化）；府附郭首县取所属府中
 * 第一个 type==='县' 的县（生成期县 id 为 ct_<pfId>_<序号>，首县即附郭，京兆府治永安县）。
 * 用于任地标签形成「京兆府（道治）→永安县（附郭）」的三级同城叙事；不改 officeId 绑定。
 */
function isSeatPrefecture(state: GameState, pfId: string): boolean {
  const pf = state.prefectures[pfId];
  if (!pf) return false;
  const dao = state.daos[pf.daoId as keyof typeof state.daos];
  return (dao?.seatPfId ?? dao?.originalSeatPfId) === pfId;
}

function isSeatCounty(state: GameState, countyId: string): boolean {
  const c = state.counties[countyId];
  if (!c || c.type !== '县') return false;
  const seat = Object.values(state.counties).find(
    (x) => x.prefectureId === c.prefectureId && x.type === '县',
  );
  return seat?.id === countyId;
}

export function getPostLocationLabel(state: GameState, officeId: string | null | undefined): string {
  if (!officeId) return '';
  const parts = officeId.split(':');
  if (parts[0] === 'dao' && parts[1]) {
    const dao = state.daos[parts[1] as keyof typeof state.daos];
    return `${regionOfDao(state, parts[1])}·${dao?.name ?? '该道'}`;
  }
  if (parts[0] === 'pf' && parts[1]) {
    const pf = state.prefectures[parts[1]];
    return pf ? `${regionOfDao(state, pf.daoId)}·${pf.name}${isSeatPrefecture(state, parts[1]) ? '（道治）' : ''}` : '';
  }
  if (parts[0] === 'county' && parts[1]) {
    const c = state.counties[parts[1]];
    return c ? `${regionOfDao(state, c.daoId)}·${c.name}${isSeatCounty(state, parts[1]) ? '（附郭）' : ''}` : '';
  }
  return '';
}

/**
 * 字符串形态的官职显示名兜底（2026-12-10）。
 * 用于 `senderOffice` 等已取成字符串的字段：槽位 ID 译回中文，
 * 其余（正常官名、"致仕荣休"等状态标签、常量"吏部/御史台"）原样保留。
 */
export function displayOfficeText(state: GameState, label: string | null | undefined, fallback = ''): string {
  const l = label ?? '';
  if (!l) return fallback;
  // 中央槽位内部 ID（如 shumi_fushi）与带前缀槽位 ID 均须译中文，避免拟补之阙等处泄露拼音 ID。
  if (isInternalOfficeId(l)) {
    return tuituiOfficeLabel(state, l);
  }
  return l;
}

/** 上奏人官衔兜底：从 Official 取 officeLabel，脏 ID 自动译中文。 */
export function displaySenderOffice(
  state: GameState,
  off: Pick<Official, 'officeLabel'> | null | undefined,
  fallback = '',
): string {
  return displayOfficeText(state, off?.officeLabel, fallback);
}

/**
 * 上奏人姓名字段是否只是官名的重复兜底（2026-12-15）。
 * 旧档在主管官缺额时把官名本身写进 senderName，渲染时「官衔 + 人名」会两次显示同一串
 * （如「礼部尚书 礼部尚书」）。此处识别这类无实人的兜底名字；真实在册（有 senderId）
 * 或已改为「某堂官（署理）」的称呼均不命中，界面据此隐去重复的人名部分。
 */
const GENERIC_SENDER_OFFICE_NAMES: ReadonlySet<string> = new Set([
  '礼部尚书', '吏部尚书', '户部尚书', '兵部尚书', '刑部尚书', '工部尚书',
  '宗正寺卿', '御史中丞', '翰林学士', '侍中', '尚书令', '枢密使', '知枢密院事',
  '大理寺卿', '司农寺卿',
]);

export function isRedundantSenderName(
  state: GameState,
  senderName: string | null | undefined,
  senderOffice: string | null | undefined,
  senderId?: string,
): boolean {
  if (senderId) return false; // 有真实官员，人名有效
  const name = (senderName ?? '').trim();
  if (!name) return true;
  // 人名与官衔同串，或命中通用官名兜底集合 → 判定为重复官名
  const office = displayOfficeText(state, senderOffice).trim();
  return name === office || GENERIC_SENDER_OFFICE_NAMES.has(name);
}

/**
 * 官署级具奏折改实名上奏（2026-12-23）：按中央槽位取在任官员，补 senderId 及真实姓名/官名/派系，
 * 使奏折卡片关联到具体人物卷宗；槽位空缺或该官不在任时回退到传入的官署级兜底。
 * 纯读表、零 RNG、不改主流程与旧档；派系随在任官员，令卡片与好感结算口径一致。
 */
export function namedOfficeSender(
  state: GameState,
  officeId: CentralOfficeId,
  fallback: { senderName: string; senderOffice: string; senderFaction: FactionId },
  keepFaction?: boolean,
): { senderName: string; senderOffice: string; senderFaction: FactionId; senderId?: string } {
  const holderId = state.centralOffices?.[officeId]?.holderId;
  const off = holderId ? state.officials?.[holderId] : undefined;
  if (off && off.status === 'active') {
    return {
      senderName: off.name,
      senderId: off.id,
      senderOffice: displaySenderOffice(state, off) || fallback.senderOffice,
      senderFaction: keepFaction ? fallback.senderFaction : off.faction,
    };
  }
  return fallback;
}

/**
 * 玩家可见裁决说明清洗（2026-12-26）：
 * 旧档轮转折的 resolutionNote 可能残留「⟦FOLD:逐员调动明细⟧…⟦/FOLD⟧」折叠块
 * 与「整组未成／迁转未成／任命未落地／未成N次」等内部回退明细；反馈弹窗原文渲染
 * 本字段，故统一剥离，只留定性摘要。纯字符串清理、零 rng、幂等。
 */
export function cleanResolutionNote(text: string | null | undefined): string | undefined {
  if (!text) return undefined;
  let out = text;
  // 成对折叠块（含逐员调动明细与整组未成等内部行）整体剥离
  out = out.replace(/⟦FOLD:[^⟧]*⟧[\s\S]*?⟦\/FOLD⟧/g, '');
  out = out.replace(/\[\[FOLD:[^\]]*\]\][\s\S]*?\[\[\/FOLD\]\]/g, '');
  // 结尾孤立的闭合标记
  out = out.replace(/⟦\/FOLD⟧|\[\[\/FOLD\]\]/g, '');
  // 摘要中的失败计数
  out = out.replace(/[、，,]未成\s*\d+\s*次/g, '');
  // 兜底：仍残留的内部失败明细行（不含在折叠块内的极端旧档）
  const internalLine = /整组未成|迁转未成|任命未落地|目标任所本季已改授|原任已变|本组本届免调|本组未能全数落实|逐员调动明细/;
  out = out.split('\n').filter((line) => !internalLine.test(line)).join('\n');
  return out.replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * 存量清洗：读档时把官员字典里脏的 officeLabel 就地改为中文官名。
 * 纯字段值整理，不消费 rng、不升 schemaVersion，重复调用幂等。
 * 返回被修正的条数，供迁移日志/诊断核对。
 */
export function migrateOfficeLabels(state: GameState): number {
  let fixed = 0;
  Object.values(state.officials ?? {}).forEach((off) => {
    const label = off.officeLabel ?? '';
    if (!isInternalOfficeId(label)) return;
    const id = off.officeId && isInternalOfficeId(off.officeId) ? off.officeId : (off.officeId || label);
    off.officeLabel = tuituiOfficeLabel(state, id);
    fixed++;
    // 2026-12-26：历任履历的官名不入上例，而卷宗「历任履历」直接渲染，须一并译中文。
    off.careerHistory?.forEach((rec) => {
      const v = isInternalOfficeId(rec.officeLabel)
        ? tuituiOfficeLabel(state, rec.officeId || rec.officeLabel) : rec.officeLabel;
      if (v !== rec.officeLabel) { rec.officeLabel = v; fixed++; }
    });
  });
  // 已持久化的派生字段（旧档里可能是清洗前生成的）：label 本身就是内部 ID，直接就地翻译。
  const cleanDerived = (label: string): string => isInternalOfficeId(label) ? tuituiOfficeLabel(state, label) : label;
  const gc = state.grandCourt;
  if (gc) {
    gc.reports?.forEach((r) => { const v = cleanDerived(r.officeLabel); if (v !== r.officeLabel) { r.officeLabel = v; fixed++; } });
    gc.attendees?.forEach((a) => { const v = cleanDerived(a.officeLabel); if (v !== a.officeLabel) { a.officeLabel = v; fixed++; } });
    gc.regionalReports?.forEach((r) => { const v = cleanDerived(r.officeLabel); if (v !== r.officeLabel) { r.officeLabel = v; fixed++; } });
    // 大朝会「待定夺事」的上奏人官衔同样会被渲染，一并清洗。
    if (gc.decision?.proposerOffice) {
      const v = cleanDerived(gc.decision.proposerOffice);
      if (v !== gc.decision.proposerOffice) { gc.decision.proposerOffice = v; fixed++; }
    }
  }
  state.currentAudits?.forEach((a) => { const v = cleanDerived(a.officeLabel); if (v !== a.officeLabel) { a.officeLabel = v; fixed++; } });

  // 2026-12-12：廷议上奏人官衔的内部 ID（如 hubu / shumi_fushi / dao:xxx:civil）译回中文。
  const cleanProposerOffice = (label: string | null | undefined): string | null | undefined => {
    if (!label) return label;
    if (isInternalOfficeId(label)) {
      const v = tuituiOfficeLabel(state, label);
      return v || label;
    }
    return label;
  };
  const cleanDebate = (d: { proposerOffice?: string } | null | undefined) => {
    if (!d) return;
    const v = cleanProposerOffice(d.proposerOffice);
    if (typeof v === 'string' && v !== d.proposerOffice) { d.proposerOffice = v; fixed++; }
  };
  cleanDebate(state.courtDebate);
  state.pendingDebates?.forEach((d) => cleanDebate(d));

  // 2026-12-10：文本固化类泄漏——ID 已被拼进 senderOffice / 正文 / 报告文本。
  // 用正则把文本中任何形如 pf:xxx:gov / dao:xxx:civil 的槽位 ID 就地译成中文；幂等、零 rng。
  const SLOT_ID_IN_TEXT = /(?:pf|dao):[^:：\s，。；、（）()]+:[A-Za-z]+/g;
  // 2026-12-26：中央槽位内部 ID（如 shumi_fushi）也会随「拟补某职之阙」固化为正文，一并译中文。
  const CENTRAL_ID_IN_TEXT = /\b[a-z][a-z0-9_]*\b/g;
  const cleanText = (text: string | undefined): string | undefined => {
    if (!text) return text;
    let out = text;
    if (SLOT_ID_IN_TEXT.test(out)) {
      SLOT_ID_IN_TEXT.lastIndex = 0;
      out = out.replace(SLOT_ID_IN_TEXT, (token) => {
        if (!isSlotIdLabel(token)) return token;
        const translated = tuituiOfficeLabel(state, token);
        return translated && translated !== token ? translated : token;
      });
    }
    CENTRAL_ID_IN_TEXT.lastIndex = 0;
    return out.replace(CENTRAL_ID_IN_TEXT, (token) => {
      if (!(token in CENTRAL_OFFICES) && token !== 'chenghuangsi') return token;
      const translated = tuituiOfficeLabel(state, token);
      return translated && translated !== token ? translated : token;
    });
  };
  state.memorials?.forEach((m) => {
    const so = cleanText(m.senderOffice);
    if (so !== undefined && so !== m.senderOffice) { m.senderOffice = so; fixed++; }
    const body = cleanText(m.body);
    if (body !== undefined && body !== m.body) { m.body = body; fixed++; }
    const stripped = m.kind === 'rotation_report' ? cleanResolutionNote(m.resolutionNote) : m.resolutionNote;
    const note = cleanText(stripped);
    if (note !== undefined && note !== m.resolutionNote) { m.resolutionNote = note; fixed++; }
  });
  state.investigations?.forEach((inv) => {
    const rt = cleanText(inv.reportText);
    if (rt !== undefined && rt !== inv.reportText) { inv.reportText = rt; fixed++; }
  });
  state.marriageSearches?.forEach((s) => {
    s.candidates?.forEach((c) => {
      const v = cleanDerived(c.officeLabel);
      if (v !== c.officeLabel) { c.officeLabel = v; fixed++; }
    });
  });

  // 2026-12-19：登基折/选妃折旧缺员兜底「某堂官（署理）」改与大朝会同例的副职代署。
  // 仅改无真实上奏人的存量折，不动在任官姓名与真实官衔；纯字符串替换、幂等、零 rng。
  const ACTING_SENDER_FALLBACK: Record<string, { name: string; office: string; legacyOffice: string }> = {
    '礼部堂官（署理）': { name: '礼部侍郎（代署）', office: '礼部侍郎（代署）', legacyOffice: '礼部尚书' },
    '吏部堂官（署理）': { name: '吏部侍郎（代署）', office: '吏部侍郎（代署）', legacyOffice: '吏部尚书' },
    '宗正寺堂官（署理）': { name: '宗正寺少卿（代署）', office: '宗正寺少卿（代署）', legacyOffice: '宗正寺卿' },
  };
  state.memorials?.forEach((m) => {
    if (m.senderId) return;
    const oldName = (m.senderName ?? '').trim();
    const fallback = ACTING_SENDER_FALLBACK[oldName];
    if (!fallback) return;
    m.senderName = fallback.name;
    m.senderOffice = fallback.office;
    const replaceBoth = (text: string | undefined): string | undefined => {
      if (!text) return text;
      return text.split(oldName).join(fallback.name).split(fallback.legacyOffice).join(fallback.office);
    };
    const title = replaceBoth(m.title);
    if (title !== undefined && title !== m.title) m.title = title;
    const body = replaceBoth(m.body);
    if (body !== undefined && body !== m.body) m.body = body;
    const note = replaceBoth(m.resolutionNote);
    if (note !== undefined && note !== m.resolutionNote) m.resolutionNote = note;
    fixed++;
  });

  return fixed;
}
