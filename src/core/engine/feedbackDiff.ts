import { formatYear, formatEraYear } from '../utils/chrono';
import { FACTION_META, getQualitativeRoyalTalent } from '../data/staticData';
import { isTreasuryDeficit, treasuryDeficitAmount } from './economyScale';
import { cleanResolutionNote } from './officeLabel';
import { DaoId, FactionId, GameState } from '../types/game';

export type DeltaTone = 'positive' | 'negative' | 'neutral' | 'warning';
export type DeltaCategory = '国计财政' | '朝堂派系' | '地方边防' | '圣体人物';
export type FeedbackDisplayMode = 'toast' | 'modal';
export type FeedbackSeverity = 'info' | 'success' | 'warning' | 'danger';

export interface MetricDelta {
  category: DeltaCategory;
  label: string;
  deltaText: string;
  tone: DeltaTone;
  magnitude: number;
}

export interface ActionContext {
  kind:
    | 'memorial'
    | 'investigation'
    | 'summon'
    | 'royal'
    | 'campaign'
    | 'culture'
    | 'finance'
    | 'dispatch_investigation'
    | 'appoint'
    | 'punish'
    | 'advance_season';
  actionKey?: string;
  targetLabel?: string;
  memorialId?: string;
  choiceId?: string;
  daoId?: DaoId;
  forceViolation?: boolean;
}

export interface ActionFeedback {
  id: string;
  mode: FeedbackDisplayMode;
  severity: FeedbackSeverity;
  stamp: string;
  title: string;
  summary: string;
  highlights: string[];
  deltas: MetricDelta[];
}

function signed(n: number, suffix = ''): string {
  const absStr = Math.abs(n).toLocaleString();
  return `${n > 0 ? '+' : '-'}${absStr}${suffix}`;
}

/** 影响类指标只给定性描述，不暴露后台数值；三组程度词依次为 大/中/小 */
function qualitative(
  n: number,
  pos: [string, string, string] = ['大幅提升', '有所提升', '略有提升'],
  neg: [string, string, string] = ['大幅下降', '有所下降', '略有下降'],
  big = 10,
  mid = 4
): string {
  const a = Math.abs(n);
  const tier = a >= big ? 0 : a >= mid ? 1 : 2;
  return n > 0 ? pos[tier] : neg[tier];
}

const ACTION_TITLES: Record<string, string> = {
  // 刑罚与人事
  dock_salary: '罚俸留任',
  idle_title: '明升暗降',
  demote: '贬谪外放',
  dismiss: '削职为民',
  suspend: '停职待勘',
  imprison: '下狱会审',
  exile: '流放远恶',
  confiscate: '抄没家产',
  execute: '敕旨赐死',
  implicate: '株连大狱',
  // 财政与民政
  land_survey: '清丈隐田',
  water_works: '兴修水利屯田',
  fortify_border: '修筑边城马场',
  relieve_disaster: '开仓赈济灾道',
  settle_refugees: '招抚流民归农',
  extra_levy: '加征杂税救急',
  // 宗室与御寝
  rest_emperor: '御寝静养圣体',
  visit_consort: '临幸后宫',
  designate_heir: '册立皇太子',
  educate_child: '择师教养皇嗣',
  marry_princess: '皇女赐婚联姻',
  // 崇文殿
  predecessor_shiyi: '崇文殿追改先帝谥号',
  expand_keju: '崇文殿特开恩科',
  publish_classics: '崇文殿刊经史颁学',
  found_school: '崇文殿兴州县学',
  compile_history: '崇文殿修国史实录',
  ritual_policy: '崇文殿更定礼乐典仪',
  // 岁务钦定
  ministry_agenda_confirm: '钦定部寺岁务',
  ministry_agenda_oversee: '督责部寺岁务',
  ministry_envoy_assign: '差遣重臣佐理岁务',
  ministry_envoy_clear: '撤回岁务差遣使',
  sinong_outline_set: '订立司农岁计',
  // 核查结案
  approve: '核查准奏授官',
  monitor_approve: '准任并派耳目监视',
  reject: '驳回举荐另择',
  arrest_and_blame: '拿问涉贪并究举主',
  dismiss_incumbent: '查实渎职罢免知县',
  confiscate_incumbent: '查实贪腐罢免抄家',
  close_case: '查无实据销案了结',
  // 皇城司
  upgrade_intel: '皇城司升级规模',
};

/**
 * 对比操作前后的完整 GameState 快照，提取所有发生变动的数值指标，
 * 并根据事件等级与变动幅度自动区分“悬浮 Toast”或“朝政弹窗”。
 */
export function buildActionFeedback(
  prev: GameState,
  next: GameState,
  context: ActionContext
): ActionFeedback | null {
  if (next.phase === 'ENDGAME') return null;

  const id = `fb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const deltas: MetricDelta[] = [];
  const highlights: string[] = [];
  let forceModal = false;
  let dangerFlag = false;
  let positiveMajorFlag = false;

  // 1. 提取本操作新增的国史纪事（按顺序还原）
  const newChronicleCount = Math.max(0, next.chronicle.length - prev.chronicle.length);
  const prevTopChronicle = prev.chronicle[0]?.summary;
  const newlyAddedChronicles: GameState['chronicle'] = [];
  if (newChronicleCount > 0) {
    for (let i = 0; i < Math.min(12, next.chronicle.length); i++) {
      const item = next.chronicle[i];
      if (item.summary === prevTopChronicle && i >= newChronicleCount) break;
      if (i < newChronicleCount) {
        newlyAddedChronicles.push(item);
      }
    }
  } else if (next.chronicle[0] && prevTopChronicle && next.chronicle[0].summary !== prevTopChronicle) {
    // 纪事满 180 条被截断时，向下扫描直到命中旧首条
    for (let i = 0; i < Math.min(10, next.chronicle.length); i++) {
      if (next.chronicle[i].summary === prevTopChronicle) break;
      newlyAddedChronicles.push(next.chronicle[i]);
    }
  }

  // 2. 国库与仓廪变动
  const dTreasury = next.treasury - prev.treasury;
  if (dTreasury !== 0) {
    deltas.push({
      category: '国计财政',
      label: '国库银两',
      deltaText: signed(dTreasury, '两'),
      tone: dTreasury > 0 ? 'positive' : 'negative',
      magnitude: Math.abs(dTreasury) >= 8000 ? 3 : Math.abs(dTreasury) >= 3500 ? 2 : 1,
    });
    if (context.kind !== 'advance_season' && Math.abs(dTreasury) >= 8000) {
      forceModal = true;
    }
  }

  const dGrain = next.grain - prev.grain;
  if (dGrain !== 0) {
    deltas.push({
      category: '国计财政',
      label: '国家仓廪',
      deltaText: signed(dGrain, '石'),
      tone: dGrain > 0 ? 'positive' : 'negative',
      magnitude: Math.abs(dGrain) >= 10000 ? 2 : 1,
    });
  }

  if (context.kind === 'advance_season' && isTreasuryDeficit(next)) {
    forceModal = true;
    dangerFlag = true;
    highlights.push(`国库亏空 ${treasuryDeficitAmount(next).toLocaleString()} 两，三军士气与民变态势承压。`);
  }

  // 3. 民心、流民、民变压力
  const dMorale = next.nationalMorale - prev.nationalMorale;
  if (dMorale !== 0) {
    deltas.push({
      category: '国计财政',
      label: '全国民心',
      deltaText: qualitative(dMorale, ['大悦', '渐安', '稍慰'], ['大怨', '扰动', '微怨']),
      tone: dMorale > 0 ? 'positive' : 'negative',
      magnitude: Math.abs(dMorale) >= 4 ? 2 : 1,
    });
  }

  const dRefugees = next.totalRefugees - prev.totalRefugees;
  if (dRefugees !== 0) {
    deltas.push({
      category: '国计财政',
      label: '全国流民',
      deltaText: signed(dRefugees, '人'),
      tone: dRefugees < 0 ? 'positive' : 'negative',
      magnitude: Math.abs(dRefugees) >= 800 ? 2 : 1,
    });
  }

  const dRebellion = next.rebellionPressure - prev.rebellionPressure;
  if (dRebellion !== 0) {
    deltas.push({
      category: '国计财政',
      label: '民变压力',
      deltaText: qualitative(dRebellion, ['骤炽', '渐长', '微炽'], ['顿消', '稍纾', '微缓'], 8, 3),
      tone: dRebellion < 0 ? 'positive' : 'negative',
      magnitude: Math.abs(dRebellion) >= 8 ? 2 : 1,
    });
    if (dRebellion >= 8) dangerFlag = true;
  }

  // 4. 百县汇总变动（隐田率、田赋税基、新增府县/羁縻州、峒民怨恨）
  const prevCountyList = Object.values(prev.counties);
  const nextCountyList = Object.values(next.counties);
  const addedCounties = nextCountyList.filter((c) => !prev.counties[c.id]);
  if (addedCounties.length > 0) {
    forceModal = true;
    positiveMajorFlag = true;
    deltas.push({
      category: '地方边防',
      label: '新增流官县',
      deltaText: `+${addedCounties.length}（${addedCounties.map((c) => c.name).join('、')}）`,
      tone: 'positive',
      magnitude: 3,
    });
  }

  const addedPrefectures = Object.values(next.prefectures).filter((p) => !prev.prefectures[p.id]);
  if (addedPrefectures.length > 0) {
    forceModal = true;
    positiveMajorFlag = true;
    deltas.push({
      category: '地方边防',
      label: '新设府州',
      deltaText: `+${addedPrefectures.length}（${addedPrefectures.map((p) => p.name).join('、')}）`,
      tone: 'positive',
      magnitude: 3,
    });
  }

  // 田赋税基与峒民变动（隐田率为后台暗数，不对外展示）
  let taxBaseDiff = 0;
  let manUnrestDiff = 0;
  prevCountyList.forEach((pc) => {
    const nc = next.counties[pc.id];
    if (!nc) return;
    if (!pc.isFrontierFort) {
      taxBaseDiff += nc.taxBase - pc.taxBase;
    }
    if ((pc.manUnrest ?? 0) !== (nc.manUnrest ?? 0)) {
      manUnrestDiff += (nc.manUnrest ?? 0) - (pc.manUnrest ?? 0);
    }
  });
  if (Math.abs(taxBaseDiff) >= 15) {
    deltas.push({
      category: '国计财政',
      label: '田赋税基',
      deltaText: signed(taxBaseDiff, '两/季'),
      tone: taxBaseDiff > 0 ? 'positive' : 'negative',
      magnitude: Math.abs(taxBaseDiff) >= 150 ? 2 : 1,
    });
  }
  if (context.kind !== 'advance_season' && manUnrestDiff !== 0) {
    deltas.push({
      category: '地方边防',
      label: '新县峒民怨恨',
      deltaText: qualitative(manUnrestDiff, ['怨声四起', '怨望渐生', '略有怨言'], ['怨气渐消', '稍安', '微和']),
      tone: manUnrestDiff < 0 ? 'positive' : 'negative',
      magnitude: 1,
    });
  }

  // 5. 六大派系变动（好感、势焰、越线危机）
  (['qingliu', 'xungui', 'shijia', 'haoqiang', 'eunuch', 'imperial'] as FactionId[]).forEach((fid) => {
    const pf = prev.factions[fid];
    const nf = next.factions[fid];
    const dFavor = nf.favor - pf.favor;
    const dMod = nf.eventModifier - pf.eventModifier;

    if (dFavor !== 0) {
      const favorWord = Math.abs(dFavor) >= 12 ? (dFavor > 0 ? '大涨' : '大损')
        : Math.abs(dFavor) >= 6 ? (dFavor > 0 ? '增长' : '回落') : (dFavor > 0 ? '微升' : '微降');
      deltas.push({
        category: '朝堂派系',
        label: `${nf.name}好感`,
        deltaText: favorWord,
        tone: dFavor > 0 ? 'positive' : 'negative',
        magnitude: Math.abs(dFavor) >= 12 ? 3 : Math.abs(dFavor) >= 6 ? 2 : 1,
      });
      if (context.kind !== 'advance_season' && Math.abs(dFavor) >= 12) {
        forceModal = true;
        if (dFavor <= -12) dangerFlag = true;
      }
    }

    // 非换季自然衰减(-1/+1)时报告势焰/势力变动
    const isNaturalDecay = context.kind === 'advance_season' && Math.abs(dMod) === 1;
    if (dMod !== 0 && !isNaturalDecay) {
      const modWord = Math.abs(dMod) >= 10 ? (dMod > 0 ? '大盛' : '大衰') : (dMod > 0 ? '渐涨' : '稍敛');
      deltas.push({
        category: '朝堂派系',
        label: `${nf.name}势焰`,
        deltaText: modWord,
        tone: fid === 'eunuch' && dMod > 0 ? 'warning' : 'neutral',
        magnitude: Math.abs(dMod) >= 10 ? 2 : 1,
      });
    }

    if (pf.crisisStage < 2 && nf.crisisStage === 2) {
      forceModal = true;
      dangerFlag = true;
      deltas.push({
        category: '朝堂派系',
        label: `${nf.name}警戒`,
        deltaText: '越过红线',
        tone: 'negative',
        magnitude: 3,
      });
      highlights.push(`【派系越线】${nf.name}势力突破警戒红线（${FACTION_META[fid].crisisName}），急警已递送宣政殿！`);
    }
  });

  // 6. 违制与史笔记录变动
  if (next.emperor.bypassedShizhongCount > prev.emperor.bypassedShizhongCount) {
    forceModal = true;
    dangerFlag = true;
    deltas.push({
      category: '朝堂派系',
      label: '中旨失当',
      deltaText: `累计 ${next.emperor.bypassedShizhongCount} 次`,
      tone: 'warning',
      magnitude: 3,
    });
  }
  if (next.emperor.frontierRuleViolations > prev.emperor.frontierRuleViolations) {
    forceModal = true;
    dangerFlag = true;
    deltas.push({
      category: '朝堂派系',
      label: '边将违制史笔',
      deltaText: `累计 ${next.emperor.frontierRuleViolations} 次`,
      tone: 'negative',
      magnitude: 3,
    });
  }
  const dUnjust = next.emperor.unjustExecutions - prev.emperor.unjustExecutions;
  if (dUnjust > 0) {
    dangerFlag = true;
    deltas.push({
      category: '朝堂派系',
      label: '苛刑史笔',
      deltaText: `新增 ${dUnjust} 笔`,
      tone: 'negative',
      magnitude: 2,
    });
  }
  if (next.emperor.excessiveTaxCount > prev.emperor.excessiveTaxCount) {
    forceModal = true;
    dangerFlag = true;
    deltas.push({
      category: '国计财政',
      label: '滥征杂税史笔',
      deltaText: `累计 ${next.emperor.excessiveTaxCount} 次`,
      tone: 'negative',
      magnitude: 3,
    });
  }
  if (
    next.emperor.appraisalInterveneStreak > prev.emperor.appraisalInterveneStreak &&
    next.emperor.appraisalInterveneStreak >= 3
  ) {
    forceModal = true;
    dangerFlag = true;
    deltas.push({
      category: '朝堂派系',
      label: '连续干预考课',
      deltaText: `连干 ${next.emperor.appraisalInterveneStreak} 次`,
      tone: 'negative',
      magnitude: 3,
    });
  }

  // 7. 七道军防、士气、道仓、灾异变动
  const moraleBulk: Array<{ name: string; diff: number }> = [];
  (Object.keys(next.daos) as DaoId[]).forEach((did) => {
    const pd = prev.daos[did];
    const nd = next.daos[did];

    const dTroops = nd.troops - pd.troops;
    if (dTroops !== 0) {
      deltas.push({
        category: '地方边防',
        label: `${nd.name}驻军`,
        deltaText: signed(dTroops, '人'),
        tone: dTroops > 0 ? 'positive' : 'negative',
        magnitude: Math.abs(dTroops) >= 3000 ? 3 : 2,
      });
    }

    const dArmyMorale = nd.armyMorale - pd.armyMorale;
    if (dArmyMorale !== 0) {
      moraleBulk.push({ name: nd.name, diff: dArmyMorale });
    }

    const dFort = nd.fortification - pd.fortification;
    if (dFort !== 0) {
      deltas.push({
        category: '地方边防',
        label: `${nd.name}城防`,
        deltaText: qualitative(dFort, ['大为巩固', '有所加固', '略加修葺'], ['严重损毁', '有所削弱', '略见废弛'], 8, 3),
        tone: dFort > 0 ? 'positive' : 'negative',
        magnitude: Math.abs(dFort) >= 8 ? 2 : 1,
      });
    }

    const dDaoGrain = nd.grainStock - pd.grainStock;
    if (context.kind !== 'advance_season' && Math.abs(dDaoGrain) >= 500) {
      deltas.push({
        category: '地方边防',
        label: `${nd.name}道仓`,
        deltaText: signed(dDaoGrain, '石'),
        tone: dDaoGrain > 0 ? 'positive' : 'negative',
        magnitude: 1,
      });
    }

    if (nd.stallSeasons > pd.stallSeasons) {
      deltas.push({
        category: '地方边防',
        label: `${nd.name}政务`,
        deltaText: '因震恐停摆',
        tone: 'warning',
        magnitude: 2,
      });
    }

    if (!pd.disaster && nd.disaster) {
      forceModal = true;
      dangerFlag = true;
      deltas.push({
        category: '地方边防',
        label: `${nd.name}灾异`,
        deltaText: `突发${nd.disaster}`,
        tone: 'negative',
        magnitude: 3,
      });
      highlights.push(`【突发灾异】${nd.name}遭遇${nd.disaster}，请速至司农寺拨银开仓赈济！`);
    }

    if (!pd.disasterRelieved && nd.disasterRelieved && nd.disaster) {
      forceModal = true;
      positiveMajorFlag = true;
      deltas.push({
        category: '地方边防',
        label: `${nd.name}赈灾`,
        deltaText: `${nd.disaster}已开仓赈济`,
        tone: 'positive',
        magnitude: 3,
      });
    }
  });

  // 合并全军一致的士气变动（如赤字致七道全跌 -5）
  if (moraleBulk.length >= 4 && moraleBulk.every((m) => m.diff === moraleBulk[0].diff)) {
    const diff = moraleBulk[0].diff;
    deltas.push({
      category: '地方边防',
      label: '七道诸军士气',
      deltaText: qualitative(diff, ['大振', '振奋', '稍振'], ['大跌', '低落', '稍懈']),
      tone: diff > 0 ? 'positive' : 'negative',
      magnitude: 2,
    });
  } else {
    moraleBulk.forEach((m) => {
      deltas.push({
        category: '地方边防',
        label: `${m.name}士气`,
        deltaText: qualitative(m.diff, ['大振', '振奋', '稍振'], ['大跌', '低落', '稍懈']),
        tone: m.diff > 0 ? 'positive' : 'negative',
        magnitude: Math.abs(m.diff) >= 10 ? 2 : 1,
      });
    });
  }

  // 8. 三方异族威胁与边患压力
  (['beidi', 'xirong', 'nanman'] as const).forEach((fid) => {
    const pf = prev.frontiers[fid];
    const nf = next.frontiers[fid];
    if (nf.threatLevel !== pf.threatLevel) {
      forceModal = true;
      const rose = nf.threatLevel > pf.threatLevel;
      if (rose) dangerFlag = true;
      else positiveMajorFlag = true;
      deltas.push({
        category: '地方边防',
        label: `${nf.name}威胁`,
        deltaText: `${rose ? '升至' : '降至'}【${nf.threatLabels[nf.threatLevel - 1]}】`,
        tone: rose ? 'negative' : 'positive',
        magnitude: 3,
      });
      if (rose) {
        highlights.push(`【边患升级】${nf.name}动向剧变，已升至【${nf.threatLabels[nf.threatLevel - 1]}】！`);
      }
    }
    const dPress = nf.pressure - pf.pressure;
    const minPressDiff = context.kind === 'advance_season' ? 14 : 6;
    if (Math.abs(dPress) >= minPressDiff && nf.threatLevel === pf.threatLevel) {
      deltas.push({
        category: '地方边防',
        label: `${nf.name}边患压力`,
        deltaText: qualitative(dPress, ['骤增', '渐长', '微增'], ['大减', '稍纾', '微缓'], 18, 6),
        tone: dPress < 0 ? 'positive' : 'negative',
        magnitude: Math.abs(dPress) >= 18 ? 2 : 1,
      });
    }
  });

  const dHealth = next.emperor.health - prev.emperor.health;
  if (dHealth !== 0) {
    deltas.push({
      category: '圣体人物',
      label: '圣体康健',
      deltaText: qualitative(dHealth, ['大见康泰', '渐有起色', '略见安适'], ['大损', '见损', '微有劳损'], 5, 2),
      tone: dHealth > 0 ? 'positive' : 'negative',
      magnitude: Math.abs(dHealth) >= 5 ? 2 : 1,
    });
  }

  // 10. 官员个体数值变动（自动折叠群体连坐/普跌）
  // 按任职状态区分：实授有职者（如县官补任）与入候补名录待缺者分别措辞，避免实授被误标"入候补名录"
  const addedOfficials = Object.keys(next.officials).filter((oid) => !prev.officials[oid]);
  if (addedOfficials.length > 0) {
    const appointed = addedOfficials.filter((oid) => {
      const o = next.officials[oid];
      return o && o.status === 'active' && o.officeId;
    });
    const reserved = addedOfficials.length - appointed.length;
    if (appointed.length > 0) {
      deltas.push({
        category: '圣体人物',
        label: '实授新官',
        deltaText: `+${appointed.length}名`,
        tone: 'positive',
        magnitude: appointed.length >= 4 ? 2 : 1,
      });
    }
    if (reserved > 0) {
      deltas.push({
        category: '圣体人物',
        label: '新入候补名录官员',
        deltaText: `+${reserved}名`,
        tone: 'positive',
        magnitude: reserved >= 4 ? 2 : 1,
      });
    }
  }

  const loyaltyChanges: Array<{ name: string; diff: number }> = [];
  const prestigeChanges: Array<{ name: string; diff: number }> = [];
  const ambitionChanges: Array<{ name: string; diff: number }> = [];
  const statusEvents: string[] = [];

  Object.keys(prev.officials).forEach((oid) => {
    const po = prev.officials[oid];
    const no = next.officials[oid];
    if (!no) return;
    const dLoy = no.loyalty - po.loyalty;
    const dPre = no.prestige - po.prestige;
    const dAmb = no.ambition - po.ambition;
    if (dLoy !== 0) loyaltyChanges.push({ name: no.name, diff: dLoy });
    if (dPre !== 0) prestigeChanges.push({ name: no.name, diff: dPre });
    if (dAmb !== 0) ambitionChanges.push({ name: no.name, diff: dAmb });
    if (po.status !== no.status) {
      if (no.status === 'dead') {
        statusEvents.push(`${no.name}（${no.officeLabel}）`);
        if (context.kind === 'advance_season' && po.officeId && !po.officeId.startsWith('pf:')) {
          forceModal = true;
          highlights.push(`【大臣身故】原${po.officeLabel}${no.name}已故（享年${no.age}岁），请速补缺。`);
        }
      } else if (no.status === 'imprisoned' || no.status === 'exiled') {
        statusEvents.push(`${no.name}（${no.officeLabel}）`);
      }
    }
  });

  if (loyaltyChanges.length >= 4) {
    const avg = Math.round(loyaltyChanges.reduce((a, b) => a + b.diff, 0) / loyaltyChanges.length);
    deltas.push({
      category: '圣体人物',
      label: `朝臣忠诚变动（${loyaltyChanges.length}人）`,
      deltaText: `普遍${qualitative(avg, ['愈笃', '渐孚', '微升'], ['离心', '生怨', '微降'])}`,
      tone: avg > 0 ? 'positive' : 'negative',
      magnitude: 2,
    });
  } else {
    loyaltyChanges.forEach((c) => {
      deltas.push({
        category: '圣体人物',
        label: `${c.name}忠诚`,
        deltaText: qualitative(c.diff, ['忠忱愈笃', '愈发倾心', '略增亲信'], ['心生怨望', '忠诚动摇', '微有芥蒂'], 12, 5),
        tone: c.diff > 0 ? 'positive' : 'negative',
        magnitude: Math.abs(c.diff) >= 12 ? 2 : 1,
      });
    });
  }

  prestigeChanges.slice(0, 3).forEach((c) => {
    deltas.push({
      category: '圣体人物',
      label: `${c.name}声望`,
      deltaText: qualitative(c.diff, ['声名大振', '清望渐隆', '略增时誉'], ['声名受损', '清望稍减', '微有贬议'], 12, 5),
      tone: c.diff > 0 ? 'positive' : 'negative',
      magnitude: Math.abs(c.diff) >= 12 ? 2 : 1,
    });
  });

  ambitionChanges.slice(0, 2).forEach((c) => {
    // 换季久任自然+3仅在显著变动时提示
    if (context.kind === 'advance_season' && Math.abs(c.diff) <= 3) return;
    deltas.push({
      category: '圣体人物',
      label: `${c.name}野心`,
      deltaText: qualitative(c.diff, ['野心大炽', '渐露觊觎', '略有进取'], ['野心收敛', '稍知敛迹', '微见安分'], 15, 6),
      tone: c.diff > 0 ? 'warning' : 'positive',
      magnitude: Math.abs(c.diff) >= 15 ? 2 : 1,
    });
  });

  if (statusEvents.length > 0 && context.kind === 'punish') {
    deltas.push({
      category: '圣体人物',
      label: '涉案人员处置',
      deltaText: statusEvents.length > 2 ? `共 ${statusEvents.length} 人革职/伏诛` : statusEvents.join('、'),
      tone: 'warning',
      magnitude: statusEvents.length >= 2 ? 3 : 2,
    });
  }

  // 11. 后宫与宗室变动
  prev.consorts.forEach((pc) => {
    const nc = next.consorts.find((c) => c.id === pc.id);
    if (!nc) return;
    if (nc.favor !== pc.favor) {
      deltas.push({
        category: '圣体人物',
        label: `${nc.name}恩宠`,
        deltaText: qualitative(nc.favor - pc.favor, ['宠眷大隆', '恩礼渐厚', '略蒙眷顾'], ['恩宠大衰', '渐见疏远', '微有冷落'], 12, 5),
        tone: nc.favor > pc.favor ? 'positive' : 'negative',
        magnitude: 1,
      });
    }
    if (nc.health !== pc.health) {
      deltas.push({
        category: '圣体人物',
        label: `${nc.name}体康`,
        deltaText: qualitative(nc.health - pc.health, ['康健大有起色', '体魄渐佳', '略见安适'], ['病势转沉', '体有不适', '微感违和'], 12, 5),
        tone: nc.health > pc.health ? 'positive' : 'negative',
        magnitude: Math.abs(nc.health - pc.health) >= 12 ? 2 : 1,
      });
    }
    if (!pc.pregnantSeasons && nc.pregnantSeasons) {
      forceModal = true;
      positiveMajorFlag = true;
      deltas.push({
        category: '圣体人物',
        label: `${nc.name}`,
        deltaText: '太医诊得喜脉',
        tone: 'positive',
        magnitude: 3,
      });
    }
    if (pc.alive && !nc.alive) {
      forceModal = true;
      dangerFlag = nc.deathCause !== '巫蛊废黜';
      if (nc.deathCause === '巫蛊废黜') {
        highlights.push(`【后宫生变】${nc.name}巫蛊事发被废，外戚连坐。`);
      } else {
        highlights.push(`【后宫哀恸】${nc.name}${nc.deathCause === '难产薨逝' ? '因难产薨逝' : nc.deathCause === '病逝' ? '染病薨逝' : '薨逝'}，合宫举哀。`);
      }
    }
  });

  // 新增皇子皇女 / 皇嗣成长 / 册立 / 赐婚 / 夭折
  const addedRoyals = next.royals.filter((nr) => !prev.royals.some((pr) => pr.id === nr.id));
  addedRoyals.forEach((child) => {
    forceModal = true;
    positiveMajorFlag = true;
    deltas.push({
      category: '圣体人物',
      label: `诞育${child.relation}`,
      deltaText: `${child.name}（资质${getQualitativeRoyalTalent(child.talent ?? 0)}）`,
      tone: 'positive',
      magnitude: 3,
    });
    highlights.push(`【皇室添丁】后宫喜诞${child.relation}“${child.name}”！`);
  });

  prev.royals.forEach((pr) => {
    const nr = next.royals.find((r) => r.id === pr.id);
    if (!nr) return;
    if (nr.talent !== pr.talent) {
      deltas.push({
        category: '圣体人物',
        label: `${nr.name}资质`,
        deltaText: qualitative(nr.talent - pr.talent, ['才赋大进', '学业渐长', '略有所成'], ['天资见损', '学业稍有退步', '进步微缓'], 10, 4),
        tone: 'positive',
        magnitude: 1,
      });
    }
    if (!pr.isCrownPrince && nr.isCrownPrince) {
      forceModal = true;
      positiveMajorFlag = true;
      deltas.push({
        category: '圣体人物',
        label: '国本储君',
        deltaText: `册立${nr.name}为皇太子`,
        tone: 'positive',
        magnitude: 3,
      });
    }
    if (!pr.marriedFaction && nr.marriedFaction) {
      forceModal = true;
      positiveMajorFlag = true;
      deltas.push({
        category: '圣体人物',
        label: '宗室赐婚',
        deltaText: `${nr.name}联姻${FACTION_META[nr.marriedFaction].name}`,
        tone: 'positive',
        magnitude: 3,
      });
    }
    if (pr.age < 16 && nr.age >= 16 && nr.relation === '皇子') {
      forceModal = true;
      positiveMajorFlag = true;
      highlights.push(`【皇子成年】皇子${nr.name}年满十六成年封王，可参政、立储。`);
    }
    if (pr.alive && !nr.alive) {
      forceModal = true;
      dangerFlag = true;
      highlights.push(`【宗室哀讯】${nr.relation}${nr.name}不幸${nr.deathCause ?? '身故'}。`);
    }
  });

  // 12. 换季特殊大事件检测（战事完结/主帅阵亡/违例监军/饥荒/科举/皇弟交权）
  if (context.kind === 'advance_season') {
    // 2026-12-07：主帅阵亡专项提示——旧检测只对非 pf: 职位生效，武官主帅多为府州/道级，
    // 常漏报。这里按"上季在任→本季 status=dead 且衔为阵亡殉国"逐人检出，强弹并明列死因。
    const fallenGenerals = Object.values(next.officials).filter((no) => {
      const po = prev.officials[no.id];
      return no.status === 'dead' && no.officeLabel === '阵亡殉国' && po && po.status !== 'dead';
    });
    if (fallenGenerals.length > 0) {
      forceModal = true;
      dangerFlag = true;
      const already = highlights.some((h) => h.includes('【主帅阵亡】'));
      if (!already) {
        const names = fallenGenerals.map((g) => g.name).join('、');
        const cause = next.campaigns.find((c) => c.commanderDeathCause)?.commanderDeathCause
          ?? next.chronicle.find((c) => c.summary.includes('阵亡') && c.summary.includes(names.split('、')[0]))?.summary
          ?? '战阵失利';
        highlights.push(`【主帅阵亡】${names}于前线力战殉国（${cause}），遗缺已登记，请速补主将！`);
      }
    }
    if (next.legacy.battlesWon > prev.legacy.battlesWon) {
      forceModal = true;
      positiveMajorFlag = true;
      highlights.push('【前线大捷】跨季出征大军凯旋，战后区划裁定奏报已呈宣政殿！');
    }
    if (next.legacy.battlesLost > prev.legacy.battlesLost) {
      forceModal = true;
      dangerFlag = true;
      highlights.push('【战事失利】前线远征受挫或补给崩溃溃退，损兵折将！');
    }
    if (next.legacy.famineCount > prev.legacy.famineCount) {
      forceModal = true;
      dangerFlag = true;
      highlights.push('【灾道成饥】上季灾情未获及时赈济，地方民心重挫、流民激增！');
    }
    if (next.lastKejuTurn > prev.lastKejuTurn) {
      forceModal = true;
      positiveMajorFlag = true;
      highlights.push('【三年大比】崇文殿开科取士放榜，新录进士已入候补名录。');
    }
    if ((next.lastWukejuTurn ?? -1) > (prev.lastWukejuTurn ?? -1)) {
      forceModal = true;
      positiveMajorFlag = true;
      highlights.push('【武科大比】枢密院武英院三年一科放榜，新录武进士已入武英院官员名录。');
    }
    if (!prev.brotherHandoverTriggered && next.brotherHandoverTriggered) {
      forceModal = true;
      highlights.push('【禁军交权】皇子既长，靖安亲王上表请交还殿前司皇城禁军虎符，请速赴宣政殿圣裁！');
    }
    // 检查本季新增的重大国史纪事
    newlyAddedChronicles
      .filter((c) => c.notable)
      .forEach((c) => {
        forceModal = true;
        if (!highlights.some((h) => h.includes(c.summary.slice(0, 12)))) {
          highlights.push(c.summary);
        }
      });
  }

  // 检查是否因本次操作新触发了重要紧急奏章（如联名抗议、边将乏人）
  const newUrgentMemorials = next.memorials.filter(
    (nm) => nm.urgent && !nm.resolved && !prev.memorials.some((pm) => pm.id === nm.id)
  );
  if (context.kind !== 'advance_season' && newUrgentMemorials.length > 0) {
    forceModal = true;
    dangerFlag = true;
    newUrgentMemorials.forEach((m) => {
      highlights.push(`【突发急折】${m.title}（已呈递宣政殿）`);
    });
  }

  // 13. 判断操作是否被条件拦截（无任何实质状态与数值变化）
  const resolvedMemorialNow =
    context.memorialId &&
    !prev.memorials.find((m) => m.id === context.memorialId)?.resolved &&
    next.memorials.find((m) => m.id === context.memorialId)?.resolved;
  const closedInvestigationNow =
    prev.investigations.filter((i) => i.status !== 'closed').length !==
    next.investigations.filter((i) => i.status !== 'closed').length;
  const addedInvestigationNow = next.investigations.length > prev.investigations.length;
  const addedCampaignNow = next.campaigns.length > prev.campaigns.length;
  // 已入队、待下季生效的政令同样属于"已施行"，只是效果延后，不能判为"政令未行"。
  // 典型：降旨宣召地方官（summonedAudiences，下季抵京）、中使差遣密查（pendingCommands，季末出密档）。
  const addedAudienceNow =
    (next.summonedAudiences?.length ?? 0) > (prev.summonedAudiences?.length ?? 0);
  const addedPendingCommandNow =
    (next.intelligence?.pendingCommands?.length ?? 0) > (prev.intelligence?.pendingCommands?.length ?? 0);
  // 枢密院开作战议事：仅生成 warCouncil 供议事，尚无即时数值变化。
  const openedWarCouncilNow = !prev.warCouncil && !!next.warCouncil;
  // 澄闻殿/紫宸殿问对：产生一条密报（rumor），即便数值未变也是已施行。
  const addedRumorNow = (next.rumors?.length ?? 0) > (prev.rumors?.length ?? 0);
  // 御史勘灾：零银两、下季回报，当季只有 disasterInquiries 入队，与宣召/密查同类。
  const addedDisasterInquiryNow =
    (next.disasterInquiries?.length ?? 0) > (prev.disasterInquiries?.length ?? 0);
  // 结构性防御：跨季工程入队即视为已施行，避免将来零成本/免费工程重演"政令未行"误判。
  const addedPendingProjectNow =
    (next.pendingProjects?.length ?? 0) > (prev.pendingProjects?.length ?? 0);

  // 2026-12-05：当季"只上折/入队、下季才出结果"的命令同样属于已施行。
  // 这类操作当季零数值变化（只把待批折子 unshift 到御案或打一个跨季标记），
  // 若不计入，会被 isNoOp 误判为"政令未行"。用 id 差集判定新增折子，避免批复既有折子时误算。
  const addedMemorialNow = next.memorials.some(
    (nm) => !prev.memorials.some((pm) => pm.id === nm.id)
  );
  // 赐婚/选妃海选：当季只 push 一条 marriageSearches（status in_progress），下季才出名册折。
  const addedMarriageSearchNow =
    (next.marriageSearches?.length ?? 0) > (prev.marriageSearches?.length ?? 0);
  // 廷议开议、大朝会生成：只在 state 上挂一个对象，当季无数值变化。
  // 从折子发起廷推时可能替换掉既有未决廷议，故按议题 id/proposal 变化判定，避免误报"政令未行"。
  const openedCourtDebateNow =
    !!next.courtDebate &&
    (!prev.courtDebate ||
      prev.courtDebate.id !== next.courtDebate.id ||
      prev.courtDebate.proposal !== next.courtDebate.proposal);
  const openedGrandCourtNow = !prev.grandCourt && !!next.grandCourt;
  // 荐举入队：高层空缺推举折生成时只把 vacancy 挂进队列。
  const addedPendingVacancyNow =
    (next.pendingVacancies?.length ?? 0) > (prev.pendingVacancies?.length ?? 0);
  // 弹劾立案：当季只 push 一条 impeachment 案卷（三法司回报在下季）。
  const addedImpeachmentNow =
    (next.impeachments?.length ?? 0) > (prev.impeachments?.length ?? 0);
  // 皇城司升级：只改内帑余额与情报等级，无即时数值/折子/队列变化。
  // level 单调上升且只由升级动作产生（余额来源太多，不宜作信号），漏计即被 isNoOp 误判为"政令未行"。
  const upgradedIntelligenceNow =
    (next.intelligence?.level ?? 0) > (prev.intelligence?.level ?? 0);
  const predecessorChanged =
    prev.emperor.predecessorPosthumous !== next.emperor.predecessorPosthumous ||
    prev.predecessorTutorialDone !== next.predecessorTutorialDone;

  const isNoOp =
    context.kind !== 'advance_season' &&
    deltas.length === 0 &&
    !resolvedMemorialNow &&
    !closedInvestigationNow &&
    !addedInvestigationNow &&
    !addedCampaignNow &&
    !addedAudienceNow &&
    !addedPendingCommandNow &&
    !openedWarCouncilNow &&
    !addedRumorNow &&
    !addedDisasterInquiryNow &&
    !addedPendingProjectNow &&
    !addedMemorialNow &&
    !addedMarriageSearchNow &&
    !openedCourtDebateNow &&
    !openedGrandCourtNow &&
    !addedPendingVacancyNow &&
    !addedImpeachmentNow &&
    !upgradedIntelligenceNow &&
    !predecessorChanged &&
    newlyAddedChronicles.length === 0;

  if (isNoOp) {
    return {
      id,
      mode: 'toast',
      severity: 'warning',
      stamp: '未予施行',
      title: '政令未行',
      summary: next.toastMessage || '当前条件不足，未能施行该项政令。',
      highlights: [],
      deltas: [],
    };
  }

  // 14. 按事件类别判定大小事件分级（Modal vs Toast）
  const actionKey = context.actionKey ?? context.choiceId ?? '';
  if (context.kind === 'punish' && ['imprison', 'exile', 'confiscate', 'execute', 'implicate'].includes(actionKey)) {
    forceModal = true;
    dangerFlag = true;
  }
  if (context.kind === 'campaign') {
    forceModal = true;
  }
  if (context.kind === 'finance' && (actionKey === 'relieve_disaster' || actionKey === 'extra_levy')) {
    forceModal = true;
  }
  if (context.kind === 'royal' && (actionKey === 'designate_heir' || actionKey === 'marry_princess')) {
    forceModal = true;
  }
  if (context.kind === 'investigation' && (actionKey === 'arrest_and_blame' || actionKey === 'confiscate_incumbent')) {
    forceModal = true;
  }
  if (context.kind === 'memorial' && context.memorialId) {
    const resolvedMem = next.memorials.find((m) => m.id === context.memorialId);
    if (resolvedMem) {
      if (
        resolvedMem.kind === 'campaign_settlement' ||
        resolvedMem.kind === 'crisis_event' ||
        resolvedMem.kind === 'mutual_impeachment' ||
        (resolvedMem.kind === 'mourning_notice' && actionKey === 'duoqing')
      ) {
        forceModal = true;
      } else if (resolvedMem.kind === 'court_event') {
        const note = resolvedMem.resolutionNote ?? '';
        if (note.startsWith('【上佳】')) {
          positiveMajorFlag = true;
          if (newlyAddedChronicles.some((c) => c.notable) || Math.abs(dTreasury) >= 6000) {
            forceModal = true;
          }
        } else if (note.startsWith('【受挫】')) {
          dangerFlag = true;
          if (dRebellion >= 6 || Math.abs(dTreasury) >= 6000) {
            forceModal = true;
          }
        }
      }
    }
  }

  // 15. 生成标题、摘要、印章与色调
  let title = context.targetLabel || ACTION_TITLES[actionKey] || '政令已行';
  let summary = next.toastMessage || '';

  if (context.kind === 'memorial' && context.memorialId) {
    const resolvedMem = next.memorials.find((m) => m.id === context.memorialId);
    if (resolvedMem) {
      title = `朱批 · ${resolvedMem.title}`;
      // 2026-12-26：轮转折旧档可能残留折叠块与内部回退明细，反馈弹窗原文渲染，兜底剥离。
      const note = resolvedMem.kind === 'rotation_report'
        ? cleanResolutionNote(resolvedMem.resolutionNote)
        : resolvedMem.resolutionNote;
      summary = note || next.toastMessage || '奏章已批复归档。';
    }
  } else if (context.kind === 'advance_season') {
    const settledSeason = prev.season;
    const isTaxSeason = settledSeason === '夏' || settledSeason === '秋';
    title = `已入${next.emperor.eraName}${formatYear(next.year)}${next.season} · 第${next.turn}季`;
    const net = next.lastSeasonRevenue - next.lastSeasonExpense;
    summary = `上一季（${settledSeason}）${isTaxSeason ? '夏秋两税' : '商税杂课'}：岁入 ${next.lastSeasonRevenue.toLocaleString()} 两，岁出 ${next.lastSeasonExpense.toLocaleString()} 两，净结余 ${signed(net, '两')}。`;
  } else if (context.kind === 'appoint') {
    title = context.forceViolation ? '违制敕命边将' : '敕命任官';
  } else if (addedAudienceNow) {
    title = '降旨宣召面圣';
  } else if (context.kind === 'summon') {
    title = context.actionKey === 'audit_question' ? '澄闻殿述职问对' : '紫宸殿单独召见';
  } else if (context.kind === 'campaign') {
    title = '枢密院发兵出征';
  } else if (context.kind === 'dispatch_investigation') {
    title = actionKey === 'zhongshi' ? '遣巡察中使密查' : '遣巡按御史核查';
  } else if (context.kind === 'investigation') {
    title = ACTION_TITLES[actionKey] || '紫宸殿核查结案';
    if (newlyAddedChronicles[0]) {
      summary = newlyAddedChronicles[0].summary;
    }
  }

  // 补充摘要回退
  if (!summary && newlyAddedChronicles[0]) {
    summary = newlyAddedChronicles[0].summary;
  }

  // 排序：高幅度变动优先展示
  deltas.sort((a, b) => b.magnitude - a.magnitude);

  // 换季一律走 toast：季末结算已有专属确认框，若再因赤字/皇嗣/灾异等弹朝报 modal，
  // 会同结算框、大朝会催请叠成多层弹窗。结算框内已列收支/奏折/灾异要点，信息不丢失。
  const mode: FeedbackDisplayMode = context.kind === 'advance_season' ? 'toast' : forceModal ? 'modal' : 'toast';
  const severity: FeedbackSeverity = dangerFlag
    ? 'danger'
    : positiveMajorFlag
    ? 'success'
    : deltas.some((d) => d.tone === 'warning')
    ? 'warning'
    : 'info';

  const stamp =
    context.kind === 'advance_season'
      ? mode === 'modal'
        ? '季末朝报'
        : '换季结算'
      : mode === 'modal'
      ? severity === 'danger'
        ? '朝堂震动'
        : context.kind === 'campaign'
        ? '军国大事'
        : context.kind === 'royal'
        ? '宗室大典'
        : '御览要闻'
      : '朱批已行';

  return {
    id,
    mode,
    severity,
    stamp,
    title,
    summary,
    highlights: highlights.slice(0, 6),
    deltas,
  };
}
