/**
 * 紫宸殿召见对话系统（2026-11-21 改版）
 * - 不再直接显示官员真实四维，改为玩家提问、朝臣按职权与派系回答。
 * - 提问：问职掌 / 问施政建议 / 问其同僚（一次答上官、同级、下属，缺层级则跳过）。
 * - 边境武官倾向谈异族动向与备战；文臣倾向谈民生税赋田亩；宦官谈内廷侦伺。
 * - 说人必带官职；同派说好话，异派重点说不足（措辞委婉）。
 * - 掌握度：召见次数越多，四维显示的区间越精准（不显示精确值）。
 */
import {
  DaoId,
  FactionId,
  GameState,
  Official,
  SummonDialogueExchange,
  SummonQuestionId,
} from '../types/game';
import { FACTION_META, getAgeStage } from '../data/staticData';
import { SeededRng } from './rng';
import { PERSONALITY_META } from '../types/game';
import { recordConduct } from './personalitySystem';
import { RelationKind, RelationTarget, resolveLevel, resolveRelationTargets } from './officialRelations';
import { computeLocalBrief, getLocalBriefTrend, LOCAL_TIER_TEXT } from './localBrief';
import { formatGrain, formatSilver } from './economyScale';
import { daoGrainSurplus, localGrainNeed, localGrainBurden } from './supplyTransfer';
import { borderSubsidySavings } from './officeDutySystem';
import { daoGentryPatternSummary } from './gentryPattern';
import { countyReportBias } from './countyAttachment';
import { clerkReliabilityOf } from './clerkReliability';
import { getOfficialQuestionDoubts, getCountyQuestionDoubts } from './dossierView';

/**
 * 澄闻殿宣付门径：只有答话里出现可查的弊端、疑点或不靖之象，才允许宣付外朝。
 * 纯读推导，不消费 RNG；文案只作中文定性匹配，不涉及内部数值字段。
 */
const PUBLIC_ISSUE_PATTERN = /贪|不靖|积欠|流民|盗|隐田|可议|所议|互异|尚薄|疑点|覆诘|有亏|弊端|拖欠|空额|空虚|见绌|案牍积压|不谨|悬缺/;

export function exchangeHasPublicIssue(
  ex: Pick<SummonDialogueExchange, 'answer' | 'intel' | 'confrontation'>,
): boolean {
  if (ex.confrontation?.verdict === 'disputed') return true;
  const text = `${ex.intel?.text ?? ''} ${ex.answer ?? ''}`;
  return PUBLIC_ISSUE_PATTERN.test(text);
}

/**
 * 六性格对口答方式的修饰：只改官员自称的发语，不附加旁白式性格判断。
 * 性格仍可从其言辞与言行实录自行推断，但不由系统直接点破。
 */
function flavorAnswer(off: Official, answer: string): string {
  const p = off.personality;
  if (p === 'strong') return answer.replace(/谨对[：:]/, '直奏：');
  if (p === 'upright') return answer.replace(/谨对[：:]/, '正色对曰：');
  return answer;
}

/** 兼容旧档：剥掉旧版答语末尾的旁白式性格括号，使已有存档也不再显示这类判断 */
export function stripPersonalityAside(text: string): string {
  return text.replace(/（(?:此臣俯首而言，辞气卑柔和缓，多随众论。|其言审慎，句句有据。|措辞圆转，不肯把话说尽。|言辞之间，屡以利弊财赋为念。)）/g, '').trim();
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** 判断官员类型：frontier 边境武 / military 武 / eunuch 宦官 / civil 文臣 */
function officialKind(off: Official, state: GameState): 'frontier' | 'military' | 'eunuch' | 'civil' {
  const oid = off.officeId ?? '';
  if (oid === 'bingbi_taijian' || oid === 'suwei_taijian' || oid === 'jianjun_dugong' || oid === 'xuncha_zhongshi') return 'eunuch';
  if (off.faction === 'eunuch') return 'eunuch';
  if (oid.includes(':') && oid.includes('shuofang') || oid.includes('hanning')) return 'frontier';
  if (oid.includes('nanman')) return 'frontier';
  const dao = Object.values(state.daos).find((d) => oid.includes(d.id));
  if (dao?.isFrontier && (oid.includes('military') || oid.includes('expedition') || oid.includes('defen'))) return 'frontier';
  if (off.military >= 65 && (oid.includes('military') || oid.includes('expedition') || oid.includes('dianqiansi') || oid.includes('shumishi'))) return 'military';
  return 'civil';
}

/** 地方近事：真实字段→定性档位→因果、属吏、趋势；不出示精确数值 */
function answerLocalAffairs(off: Official, daoId: DaoId, state: GameState, rng: SeededRng): string {
  const dao = state.daos[daoId];
  const current = computeLocalBrief(state, daoId);
  const trend = getLocalBriefTrend(current, state.localBriefSnapshots?.[daoId]);
  const T = LOCAL_TIER_TEXT;

  const domains = [
    { level: current.refugees, text: `流民${T.refugees[current.refugees]}` },
    { level: current.tax, text: `田赋${T.tax[current.tax]}` },
    { level: current.security, text: `治安${T.security[current.security]}` },
    { level: current.defense, text: `城防${T.defense[current.defense]}` },
    { level: current.commerce, text: `商旅${T.commerce[current.commerce]}` },
  ].sort((a, b) => b.level - a.level).slice(0, 3).map((d) => d.text);

  const factionLine = off.faction === 'qingliu'
    ? '当先恤民隐、清案牍。'
    : off.faction === 'shijia'
      ? '宜重乡评，勿轻扰世家佃户。'
      : off.faction === 'haoqiang'
        ? '宜轻徭薄赋，与民休息。'
        : off.faction === 'xungui' || off.military >= 65
          ? '当先固城防、足粮饷。'
          : rng.pick(['臣愿朝廷责成有司，分缓急施行。', '惟望陛下饬所司切实举行，勿徒文具。']);

  let text = `${dao?.name ?? '本道'}大抵民心${T.morale[current.morale]}，${trend}。${domains.join('，')}。`;
  // P2-②：地方官顺口提一句本道宗族形势，作为叙事补充，不暴露内部数值
  const gentry = daoGentryPatternSummary(state, daoId);
  if (gentry) text += ` 至于乡里，${gentry}。`;
  if (current.disaster !== '时和年丰') text += ` ${current.disaster}。`;
  if (current.goodOfficial) text += ` 属县中${current.goodOfficial}催科抚民最有法，臣以为可加旌擢。`;
  if (current.badOfficial) text += ` 唯${current.badOfficial}治下案牍积压、闾阎不靖，臣已行文切责。`;
  // 2026-12-09 P2：上报口径带偏差时，留一条可与县面板真值交叉验证的线索，
  // 玩家拿答语与州县实情一对照，即可推理官员回护（高依附）或夸大（低依附）。
  const reportCounties = Object.values(state.counties).filter((c) => c.daoId === daoId);
  const biased = reportCounties.find((c) => countyReportBias(c) !== 0);
  if (biased) {
    const bias = countyReportBias(biased);
    const clue = bias < 0
      ? `据${biased.name}申报民情安堵，然该县积案与灾歉请赈之牍可相参核，恐有回护`
      : `据${biased.name}申报乱象频仍，然其考课与仓储册可相参核，或涉张大`;
    text += ` ${clue}。`;
  }
  text += ` 臣窃以为${current.mainIssue}，${factionLine}`;
  if (off.personality === 'weak' || off.personality === 'adaptable') text += '（臣所见或只一隅，愿陛下兼听。）';
  else if (off.personality === 'strong' || off.personality === 'upright') text += '（臣敢直陈，不避怨谤。）';
  else if (off.personality === 'greedy') text += '（若稍宽财力，赋源尚可再拓。）';
  return text;
}

/** 生成"问职掌"的回答（按职权取真实数据，详尽铺陈其职责范围内发生了哪些事） */
function answerDuty(off: Official, kind: ReturnType<typeof officialKind>, state: GameState, rng: SeededRng): string {
  const name = off.name;
  const oid = off.officeId ?? '';
  const dao = Object.values(state.daos).find((d) => oid.includes(d.id));
  const vacantLocal = Object.values(state.localOffices).filter((s) => !s.holderId).length;

  // —— 六部堂官：依职权报真实账目 ——
  if (oid === 'hubu') {
    const worstArrears = Object.values(state.counties).reduce((s, c) => s + (c.taxArrears ?? 0), 0);
    const balWord = state.treasury < 80000 ? '库银偏紧' : state.treasury < 240000 ? '银钱仅敷支应' : '府库尚裕';
    const grainWord = state.grain < 400000 ? '仓廪未丰' : state.grain < 1200000 ? '储积差可支应' : '仓廪充实';
    const arrearsWord = worstArrears < 10000 ? '积欠无多' : worstArrears < 50000 ? '稍有拖欠' : '积欠相仍';
    return `臣${name}谨对：臣掌户部，钱粮出入皆经由臣手。${balWord}，${grainWord}。` +
      `夏税征银、秋税征粮各有成法，${arrearsWord}，臣已行文催征。` +
      (state.treasury < 80000 ? '军饷宗俸俱要支应，臣日夜焦灼，唯望陛下撙节。' : '臣当继续清丈田亩、编审人丁，以广税源。');
  }
  if (oid === 'libu_personnel') {
    const factionNote = off.faction === 'shijia'
      ? '铨政当重门第德行，臣谨守祖宗成法。'
      : '臣用以才为先，考课黜陟一秉至公。';
    const vacantWord = vacantLocal > 12 ? '各处缺员颇多' : vacantLocal > 4 ? '尚有若干员阙' : '员阙不多';
    return `臣${name}谨对：臣掌吏部铨选。今在任文武颇众，${vacantWord}，臣已按资历与才具开列补授名单。` +
      `近有若干员考课当升、贪墨者当黜，俱在臣部案牍。${factionNote}`;
  }
  if (oid === 'bingbu' || oid === 'shumishi' || oid === 'shumi_fushi' || oid === 'shumi_qianshu') {
    const sharp = Object.entries(state.frontiers).sort((a, b) => b[1].threatLevel - a[1].threatLevel)[0];
    const fname = sharp?.[0] === 'beidi' ? '北狄' : sharp?.[0] === 'xirong' ? '西戎' : '南蛮';
    const sharpWord = sharp ? sharp[1].threatLabels[sharp[1].threatLevel - 1] : '边情未明';
    const roleLine = oid === 'shumi_fushi'
      ? '臣为同知枢密院事，专司纠核枢密院兵籍粮饷，不敢使兵权偏于一隅。'
      : oid === 'shumi_qianshu'
        ? '臣为佥书枢密院事，佐军议、核兵籍军械、汇边情军报；调兵统兵分离，臣不敢越枢密使之权。'
        : '若陛下有意进兵，请备足三季之储，臣当督率将士。';
    return `臣${name}谨对：臣掌军政。三军在籍不薄——边军善战而难制，禁军归殿前司统辖、可奉诏出征，镇军最众却易空饷。` +
      `目下${fname}之势最急，边报称「${sharpWord}」，边军粮饷臣已催户部按期拨发。` + roleLine;
  }
  if (oid === 'libu_rites') {
    return `臣${name}谨对：臣掌礼部。今岁崇元庙四时祭祀、先帝谥议、宗室赐名册封，皆由臣部稽古定仪。` +
      `皇子公主玉牒续修无误，各处该行典礼臣已排定。礼者国之体统，臣不敢以简慢从事。`;
  }
  if (oid === 'xingbu') {
    return `臣${name}谨对：臣掌刑部。今岁州县刑狱以速审为主，重案解送到部者臣皆亲阅。` +
      (off.faction === 'qingliu' ? '臣愿陛下慎刑恤狱，勿使一人含冤。' : '臣以为乱世宜用重典，奸宄贪墨必惩，方儆效尤。') +
      ` 各处狱囚名册与断案卷宗俱在臣部。`;
  }
  if (oid === 'gongbu') {
    return `臣${name}谨对：臣掌工部。今岁河渠疏浚、城防缮治、水利屯田诸役，皆由臣部计工料、核经费。` +
      `诸道中守备森严者已有数处，余道城垣尚须续修。工费例由户部支给，臣按季奏销。`;
  }
  if (oid === 'yushi_zhongcheng') {
    const crisis = state.factions && Object.values(state.factions).some((f: { crisisStage?: number }) => (f.crisisStage ?? 0) >= 1);
    return `臣${name}谨对：臣掌御史台，纠劾百官、封驳章奏乃臣之职。近观朝中` +
      (crisis ? '有派系势焰过盛，臣已具疏论列，然而言者难，陛下圣鉴宜自察。' : '诸司大体安分，然贪墨怠政者亦时有风闻，臣在访察。') +
      ` 凡御史风闻奏事，臣皆核实而后上，不敢以流言惑圣听。`;
  }
  if (oid === 'zongzheng_qing') {
    return `臣${name}谨对：臣掌宗正寺。宗室在世日蕃，玉牒岁修，赐名、封爵、婚配皆由臣寺办理。` +
      `支属既众，俸禄所费亦巨，臣屡与户部会商节制之方。储君之事，臣寺谨依祖制奏请。`;
  }
  if (oid === 'dasinong_qing') {
    return `臣${name}谨对：臣掌司农寺，常平仓、赈济招抚与清丈编审皆由臣寺承办。` +
      `榷课商税由户部主议，河工城防由工部主议、臣寺拨款；各道转运使隶户部，钱粮出入臣得咨会核查。` +
      `工程按道里远近定期，近畿速成、远道迟告，臣不敢虚报告成之期。`;
  }

  // —— 转运使：户部差遣，驻道专司钱粮转运，不预地方治权 ——
  if (oid.startsWith('dao:') && oid.endsWith(':transport')) {
    const tDao = Object.values(state.daos).find((d) => `dao:${d.id}:transport` === oid);
    if (!tDao) return `臣${name}谨对：臣奉户部之命掌转运，钱粮出入不敢稍怠。`;
    const need = localGrainNeed(tDao);
    const burden = localGrainBurden(tDao);
    const gap = Math.max(0, burden - tDao.grainStock);
    const surplus = daoGrainSurplus(state, tDao.id);
    const recent = (state.transportLedger ?? []).filter((e) => e.toDaoId === tDao.id).slice(-2);
    const ledgerText = recent.length
      ? `近${recent.length}笔转运：${recent.map((e) => `自${e.fromName}发粮${formatGrain(e.sent)}、实到${formatGrain(e.received)}、脚价${formatSilver(e.freight)}`).join('；')}。`
      : '本季尚无跨道转运成行。';
    // v2.7 方案C：边道转运使治才高者，问对里补一句中文定性（不报具体省银数）
    const dutyWord = tDao.armyType === '边军'
      ? (borderSubsidySavings(state, tDao.id) > 0
        ? '（名义应筹' + formatGrain(need) + '，半饷库银暗补；臣督运有方，朝廷暗补稍省）'
        : `（名义应筹${formatGrain(need)}，半饷库银暗补）`)
      : '';
    return `臣${name}谨对：臣乃户部差遣、驻${tDao.name}专司钱粮转运，刑狱民事仍归本道安抚、观察使，臣不预地方治权。`
      + `本道仓储${formatGrain(tDao.grainStock)}，每季实筹军粮${formatGrain(burden)}${dutyWord}，${gap > 0 ? `尚缺${formatGrain(gap)}，臣已具折请拨。` : '足敷一季支应。'}`
      + `可协济邻道之余粮${formatGrain(surplus)}，须各留两季军粮方得外调。${ledgerText}唯陛下裁之。`;
  }

  // —— 边境武官 ——
  if (kind === 'frontier') {
    const f = state.frontiers[dao?.id === 'shuofang' ? 'beidi' : dao?.id === 'hanning' ? 'xirong' : 'nanman'] ?? state.frontiers.nanman;
    const level = f?.threatLevel ?? 2;
    const line = level >= 4 ? '近闻其部蠢蠢欲动，臣已严饬烽火、增哨探。' : level >= 3 ? '对方时有小股袭扰，臣严阵以待。' : '目前边地安堵，互市亦通。';
    const troopWord = (dao?.troops ?? 0) < 18000 ? '本道兵额尚薄' : '本道兵额足支守望';
    return `臣${name}谨对：臣所镇${dao?.name ?? '边镇'}，${line}` +
      ` ${troopWord}，边军粮饷朝廷与本道对半，军事甲仗臣按季查验。` +
      ` 若陛下有意进兵，臣请先备足三季之粮，勿使仓促启衅。`;
  }
  // —— 其他武官 ——
  if (kind === 'military') {
    return `臣${name}谨对：臣掌${off.officeLabel}。三军之中，边军善战而难制，禁军归殿前司、可奉诏出征，镇军人数最众却易空饷。` +
      ` 臣所部训练、粮饷、器械，臣不敢稍懈；各处军籍空额，臣已留心稽核。`;
  }
  // —— 宦官 ——
  if (kind === 'eunuch') {
    const rumors = state.rumors.slice(0, 2).map((r: { text?: string }) => r.text).filter(Boolean);
    const rumorText = rumors.length ? rumors.join('；') : '宫禁安谧，并无异闻。';
    return `奴婢${name}谨对：奴婢掌内廷${off.officeLabel}，但凡宫闱动静、百官私语，稍有风闻便禀报陛下。` +
      ` 近日所闻：${rumorText}。内帑出入、宦官名籍亦在奴婢掌握，陛下有所驱策，奴婢无不奉命。`;
  }
  // —— 地方官（观察使/知府/知县，述职或宣召）——
  const countyId = oid.startsWith('county:') ? oid.slice(7) : undefined;
  const county = countyId ? state.counties[countyId] : undefined;
  const localDao = dao
    ?? (county ? state.daos[county.daoId as DaoId] : undefined)
    ?? Object.values(state.daos).find((d) => oid.includes(d.id));
  if (localDao) {
    return `臣${name}谨对：臣职在${off.officeLabel}。${answerLocalAffairs(off, localDao.id, state, rng)}`;
  }
  return `臣${name}谨对：臣职在${off.officeLabel}。境内钱粮、刑狱、赈济臣皆用心，不敢徒事催科。`;
}

/**
 * 生成"问施政建议"的回答（2026-12-09 P1：按辖区真实局势给具体建议，派系只决定措辞）。
 * 旧版仅从派系口号池随机抽一句，与当下局势无关；新版先据实诊断最急之务，
 * 再用派系口吻包装——同一派系在不同局势下会给出不同建议，避免"套话轮播"。
 */
function answerAdvice(off: Official, daoId: DaoId | undefined, state: GameState, rng: SeededRng): string {
  const name = off.name;
  const f = off.faction;
  const kind = officialKind(off, state);

  // 1) 据实诊断当下最急之务（地方官用本道 brief，中央官用全局数据）
  let issue = '';
  if (daoId) {
    const brief = computeLocalBrief(state, daoId);
    const dao = state.daos[daoId];
    const hot = Object.entries(state.frontiers).sort((a, b) => b[1].threatLevel - a[1].threatLevel)[0];
    if (hot && hot[1].threatLevel >= 4) issue = `${dao?.name ?? '本道'}邻边告警，宜先足粮饷、饬烽火`;
    else if (brief.disaster && brief.disaster !== '时和年丰' && !brief.disaster.includes('已赈')) issue = `${dao?.name ?? '本道'}${brief.disaster}，宜先请赈、缓征`;
    else if (brief.refugees >= 3) issue = `${dao?.name ?? '本道'}流民散亡，宜先安辑给复`;
    else if (brief.tax >= 3) issue = `${dao?.name ?? '本道'}赋额多悬，宜清丈隐田、均徭役`;
    else if (brief.security >= 3) issue = `${dao?.name ?? '本道'}盗匪滋蔓，宜清案牍、严保甲`;
    else if (brief.defense >= 3) issue = `${dao?.name ?? '本道'}城防倾颓，宜先缮治`;
    else issue = `${dao?.name ?? '本道'}庶务可支，宜乘时劝农桑、修水利`;
  } else if (kind === 'eunuch') {
    const hot = Object.entries(state.frontiers).sort((a, b) => b[1].threatLevel - a[1].threatLevel)[0];
    issue = hot && hot[1].threatLevel >= 3
      ? '边情未靖，奴婢请广布耳目、密察边将虚实'
      : '宫禁安谧，奴婢请密察百官交接、防患未然';
  } else {
    const treasury = state.treasury ?? 0;
    const hot = Object.entries(state.frontiers).sort((a, b) => b[1].threatLevel - a[1].threatLevel)[0];
    const vacant = Object.values(state.localOffices).filter((s) => !s.holderId).length;
    if (treasury < 80000) issue = '府库见绌，宜核隐田、清耗蠹、缓不急之役';
    else if (hot && hot[1].threatLevel >= 4) issue = '边患孔急，宜预筹三季之储、慎择将帅';
    else if (vacant > 8) issue = `各处员阙近${vacant}，宜及时铨补、勿使庶政久悬`;
    else issue = '中外粗安，宜修明法度、劝课农桑，以固邦本';
  }

  // 2) 派系/性格只决定措辞口吻，不再凭空另起一套无关建议
  const tone: Record<FactionId, string> = {
    qingliu: '臣愿陛下参以公议，黜陟一秉至公。',
    shijia: '臣愿陛下斟酌情法，勿轻扰乡里。',
    xungui: '臣愿陛下先固武备，再议其余。',
    haoqiang: '臣愿陛下轻徭薄赋，与民休息。',
    eunuch: '奴婢愿陛下广布耳目，以防未形。',
    imperial: '臣愿陛下总揽大纲，责成所司举行。',
  };
  const soft = off.personality === 'weak' || off.personality === 'adaptable'
    ? '（臣识见有限，愿陛下兼听群议。）' : '';
  // 保一次 rng 消费以维持后续问对的 RNG 序列口径
  const emphasis = rng.pick(['', '此臣愚见，敢竭愚诚。', '臣敢据实直陈。']);
  return `臣${name}谨对：${issue}。${tone[f] ?? tone.imperial}${emphasis}${soft}`;
}

/**
 * 澄闻殿四道地方专题问（2026-12-03）：钱粮 / 盗贼 / 民情 / 边情。
 * 全部依据 localBrief 与 frontier 的真实字段生成定性答语，不出示精确数值；
 * 同时附带可查考情报（refKeys 供后续奏折"相关密档"匹配）。
 */
function answerTopic(
  q: 'grain' | 'bandits' | 'people' | 'border',
  off: Official,
  daoId: DaoId | undefined,
  state: GameState,
  rng: SeededRng
): { answer: string; intel: NonNullable<SummonDialogueExchange['intel']> } {
  const name = off.name;
  const dao = daoId ? state.daos[daoId] : undefined;
  const T = LOCAL_TIER_TEXT;
  const brief = daoId ? computeLocalBrief(state, daoId) : undefined;
  const dName = dao?.name ?? '本道';
  const daoKey = daoId ? `dao:${daoId}` : '';
  const reliability = clerkReliabilityOf(state, off);
  const intelReliability = reliability === 'reliable' ? '确凿' as const : reliability === 'unreliable' ? '风闻' as const : '未确' as const;
  let answer = '';
  let intelText = '';

  if (q === 'grain') {
    const arrears = Object.values(state.counties)
      .filter((c) => !daoId || c.daoId === daoId)
      .reduce((s, c) => s + (c.taxArrears ?? 0), 0);
    const arrearsWord = brief ? T.tax[brief.tax] : arrears > 100000 ? '赋额多悬' : arrears > 30000 ? '积欠相仍' : '稍见拖欠';
    // 2026-12-09 P2：可靠承办官吐真值并点破隐田；不可靠者只复述上报口径，隐田被抹平。
    const hiddenWord = reliability === 'reliable'
      ? (brief && brief.tax >= 2 ? '臣查得隐田漏赋之弊未除，册籍不足凭据，宜清丈' : '田亩册籍臣已逐项核对，尚无大隐')
      : reliability === 'unreliable'
        ? (brief && brief.tax >= 2 ? '田赋稍有拖欠，余事臣照册奏报' : '田亩册籍大致可凭')
        : (brief && brief.tax >= 2 ? '间有隐田漏赋，臣已屡请清丈' : '田亩册籍大致可凭');
    const relief = arrears > 80000
      ? '愿陛下酌量蠲免或被灾州县，稍纾民力，则输将自复。'
      : '臣当严催积欠、按季奏报，不敢以虚数塞责。';
    answer = `臣${name}谨对：${dName}田赋${arrearsWord}，${hiddenWord}。${relief}`;
    const hiddenClue = reliability === 'reliable' && brief && brief.tax >= 2 ? '，隐田漏赋之弊未除' : '';
    intelText = `${dName}田赋${arrearsWord}${hiddenClue}；${brief?.mainIssue ?? '庶务可支'}。`;
  } else if (q === 'bandits') {
    const sec = brief ? T.security[brief.security] : '尚安';
    const police = brief && brief.security >= 2
      ? '盗匪滋蔓，臣已严饬巡检、增募弓手'
      : '地方安静，保甲守望如常';
    const bad = brief?.badOfficial ? `唯${brief.badOfficial}治下案牍积压、闾阎不靖，臣已行文切责。` : '';
    answer = `臣${name}谨对：${dName}治安${sec}，${police}。${bad}臣以为弭盗之本，在清案牍、恤流民，非徒严刑。`;
    intelText = `${dName}治安${sec}${brief?.badOfficial ? `，${brief.badOfficial}治下不靖` : ''}。`;
  } else if (q === 'people') {
    const m = brief ? T.morale[brief.morale] : '粗安';
    const ref = brief ? T.refugees[brief.refugees] : '零星';
    const dis = brief && brief.disaster !== '时和年丰' ? `${brief.disaster}，臣已请赈恤。` : '年谷顺成，民无菜色。';
    const gentry = daoId ? daoGentryPatternSummary(state, daoId) : undefined;
    answer = `臣${name}谨对：${dName}民心${m}，流民${ref}。${dis}${brief?.goodOfficial ? `属县${brief.goodOfficial}抚民最有法，可加旌擢。` : ''}${gentry ? ` 至于乡里，${gentry}。` : ''}`;
    intelText = `${dName}民心${m}，流民${ref}${brief && brief.disaster !== '时和年丰' ? `，${brief.disaster}` : ''}${gentry ? `，乡里${gentry}` : ''}。`;
  } else {
    const fKey = daoId === 'shuofang' ? 'beidi' : daoId === 'hanning' ? 'xirong' : daoId === 'taining' ? 'nanman' : undefined;
    const f = fKey ? state.frontiers[fKey] : undefined;
    const level = f?.threatLevel ?? 2;
    const label = f?.threatLabels[level - 1] ?? '边情未明';
    const line = level >= 4 ? '彼部蠢蠢欲动，臣已严饬烽火、增哨探，请朝廷早为之备。'
      : level >= 3 ? '时有小股袭扰，臣严阵以待，互市亦未敢轻废。'
      : level === 2 ? '边地间有微小动静，臣已饬哨探留意，互市如常。'
      : '边境安堵，互市如常，哨探不绝。';
    const troopWord = (dao?.troops ?? 0) < 18000 ? '本道兵额尚薄，臣已具折请益。' : '本道兵额足支守望。';
    answer = `臣${name}谨对：${dName}边情「${label}」。${line}${troopWord}`;
    intelText = `${dName}边情「${label}」${(dao?.troops ?? 0) < 18000 ? '，兵额尚薄' : ''}。`;
  }
  return {
    answer,
    intel: {
      text: intelText,
      category: q === 'border' ? 'border' : q === 'grain' ? 'civil' : 'local_official',
      // 2026-12-09 P3：补 official/county refKey，使问对凝练的情报可被卷宗疑点归集（doubt 题据此动态成题）
      refKeys: [
        daoKey,
        `official:${off.id}`,
        off.officeId?.startsWith('county:') ? `county:${off.officeId.slice(7)}` : '',
        `${name}`,
      ].filter(Boolean),
      reliability: intelReliability,
    },
  };
}

/**
 * 2026-12-03 紫宸殿中央官专题问：财用 / 边备 / 吏治 / 刑狱。
 * 中央官职能不在某一道，故按国库、边镇、铨政、刑狱的真实全局数据作答；
 * 边备复用 border 题号，地方述职官问边情仍走 answerTopic。
 * 同样产出可查考情报（refKeys 供卷宗匹配），不出示精确数值。
 */
function answerCentralTopic(
  q: 'treasury' | 'border' | 'personnel' | 'justice',
  off: Official,
  state: GameState,
  rng: SeededRng
): { answer: string; intel: NonNullable<SummonDialogueExchange['intel']> } {
  const name = off.name;
  const kind = officialKind(off, state);
  let answer = '';
  let intelText = '';
  let category: NonNullable<SummonDialogueExchange['intel']>['category'] = 'capital_official';

  if (q === 'treasury') {
    const treasury = state.treasury ?? 0;
    const grainStore = (state.grain ?? 0) + Object.values(state.daos).reduce((s, d) => s + (d.grainStock ?? 0), 0);
    const deficit = treasury < 0;
    const word = deficit ? '府库见绌，出入不敷' : treasury < 80000 ? '府库稍薄，宜量入为出' : '府库尚充，足支常度';
    const grainWord = grainStore > 0 ? `各道仓储${formatGrain(grainStore)}，转运尚可按季` : '仓储空虚，转运为难';
    const proposal = kind === 'eunuch'
      ? '若陛下欲裕内帑，奴婢可请以罚赎、互市抽分佐之，然须防怨言。'
      : deficit
        ? '臣愿陛下核隐田、清耗蠹，缓不急之役，则财用自纾。'
        : '臣请岁终会计、按季奏报，勿使积欠复生。';
    answer = `臣${name}谨对：${word}。${grainWord}。${proposal}`;
    intelText = `朝议财用：${word}；${grainWord}。`;
    category = 'civil';
  } else if (q === 'border') {
    const fronts = [
      { key: 'beidi' as const, name: '北狄', f: state.frontiers.beidi },
      { key: 'xirong' as const, name: '西戎', f: state.frontiers.xirong },
      { key: 'nanman' as const, name: '南蛮', f: state.frontiers.nanman },
    ];
    const hot = fronts
      .map((x) => ({ name: x.name, level: x.f?.threatLevel ?? 1, label: x.f?.threatLabels[(x.f?.threatLevel ?? 1) - 1] ?? '未明' }))
      .filter((x) => x.level >= 3);
    const line = hot.length
      ? `${hot.map((x) => `${x.name}「${x.label}」`).join('、')}，臣已饬沿边烽火、预筹粮饷。`
      : '三边俱安，互市如常，哨探不绝。';
    const advice = kind === 'military' || kind === 'frontier'
      ? '边军空额宜亟清核，战马甲仗不可久阙。'
      : '边备之要在粮饷与将帅得人，愿陛下勿轻启衅。';
    answer = `臣${name}谨对：${line}${advice}`;
    intelText = `朝议边备：${line}`;
    category = 'border';
  } else if (q === 'personnel') {
    const activeOffs = Object.values(state.officials).filter((o) => o.status === 'active');
    const lowClean = activeOffs.filter((o) => o.corruption >= 55).length;
    const vacantDaos = Object.values(state.daos).filter((d) => !d.civilOfficeId || !state.localOffices[d.civilOfficeId]?.holderId).length;
    const word = lowClean >= 5 ? '吏治颇有不谨者，黜陟不可不严' : '铨政大体清平，然考课宜密';
    const vac = vacantDaos > 0 ? `诸道主官尚有${vacantDaos}处悬缺，宜及时除授。` : '各道主官齐备，銮政有序。';
    answer = `臣${name}谨对：${word}。${vac}臣请循考等黜陟，毋使侥幸者久居其位。`;
    intelText = `朝议铨政：${word}；${vac}`;
    category = 'capital_official';
  } else {
    const pendingCases = (state.investigations ?? []).filter((i) => i.status !== 'closed').length;
    const impeachOpen = (state.impeachments ?? []).filter((c) => c.status === 'in_progress' || c.status === 'reported').length;
    const word = pendingCases + impeachOpen > 0
      ? `今有核查${pendingCases}案、弹劾${impeachOpen}案未结，狱讼不宜久悬。`
      : '刑狱案牍大致清结，囹圄无系囚之滞。';
    const advice = kind === 'eunuch'
      ? '奴婢闻法司按验，每为势家所挠，陛下宜遣密使监视。'
      : '臣请三法司循律按验，勿以风闻定案，亦勿使冤狱久淹。';
    answer = `臣${name}谨对：${word}${advice}`;
    intelText = `朝议刑狱：${word}`;
    category = 'capital_official';
  }
  rng.next();
  return {
    answer,
    intel: { text: intelText, category, refKeys: [`official:${off.id}`, off.officeId ?? ''].filter(Boolean) },
  };
}

/**
 * 生成"问其同僚"中某一层人物的回答片段。
 * - 说人必带官职（RelationTarget.label），如"上官户部尚书王某"。
 * - 2026-12-03 据实改造：若能查到对方真实档案（官员四维/县级官治绩操守），
 *   先据实给出一句可查考的评语，再按派系与提问官性格决定褒贬措辞力度；
 *   查不到档案时才退回旧版套话。派系只影响语气，不凭空编造优缺点。
 * - 只返回片段，由 generateSummonDialogue 合并成一段"臣某谨对"。
 */
function answerPerson(off: Official, target: RelationTarget | undefined, relation: '上官' | '同僚' | '下属', rng: SeededRng, state: GameState): string {
  if (!target) return '';
  // label 已是官职名（如"兵马都监"或"某某县知县"），与姓名连读即得"官职+人名"。
  const who = `${target.label}${target.name}`;
  const he = '其人';
  const sameFaction = !!target.faction && off.faction === target.faction;
  const p = off.personality;

  // —— 据实一句：优先取真实档案，给出可查考的定性，不出示精确数值 ——
  let factLine = '';
  const realOff = target.officialId ? state.officials[target.officialId] : undefined;
  if (realOff) {
    const adminWord = realOff.admin >= 75 ? '长于治事' : realOff.admin >= 55 ? '治事称职' : realOff.admin >= 40 ? '治事平平' : '庶政多滞';
    const militWord = realOff.military >= 75 ? '颇知兵略' : realOff.military >= 55 ? '武备可倚' : realOff.military >= 40 ? '武略平常' : '不习军旅';
    const cleanWord = realOff.corruption >= 60 ? '操守颇为人所议' : realOff.corruption >= 40 ? '操守尚有可议' : '操守端谨';
    const conduct = realOff.conductLog?.slice(-1)[0]?.text;
    factLine = `${he}${adminWord}，${militWord}，${cleanWord}` + (conduct ? `，近有案可稽：${conduct}` : '');
  } else {
    // 县级官：按县卷宗真实治绩/操守
    const county = Object.values(state.counties).find((c) => c.magistrateName === target.name)
      ?? (target.officialId ? Object.values(state.counties).find((c) => c.magistrateId === target.officialId) : undefined);
    if (county) {
      const admin = county.magistrateAdmin ?? 50;
      const corrupt = county.magistrateCorruption ?? 30;
      const adminWord = admin >= 75 ? '催科抚民有法' : admin >= 55 ? '治县尚称' : admin >= 40 ? '治县平平' : '案牍积压';
      const cleanWord = corrupt >= 60 ? '贪墨之名颇著' : corrupt >= 40 ? '操守尚有可议' : '操守清谨';
      const trouble = (county.refugees ?? 0) >= 30 ? '流民离散' : (county.security ?? 60) < 45 ? '盗案频仍' : (county.taxArrears ?? 0) > 1200 ? '积欠相仍' : '';
      factLine = `${he}${adminWord}，${cleanWord}` + (trouble ? `，治下${trouble}` : '');
    }
  }

  // 2026-12-09 P1：褒贬改为"差异驱动"——以被评者真实操守/治绩/隐秘特质为准，
  // 同派贪墨也得直说短处，异派贤能也肯据实称许；派系只影响措辞直曲，不决定褒贬方向。
  const realCorrupt = realOff?.corruption ?? 40;
  const realAdmin = realOff?.admin ?? 50;
  const realMilitary = realOff?.military ?? 50;
  const secret = realOff?.hiddenTrait;
  const isBad = realCorrupt >= 55 || (secret === '贪墨') || realAdmin < 40;
  const isGood = realCorrupt < 35 && realAdmin >= 65 && realMilitary >= 50 && secret !== '贪墨';
  // 措辞直曲：刚直/强硬/贪鄙者直陈，软弱/机变者委婉；同派再添一层回护语气
  const blunt = p === 'greedy' || p === 'strong' || p === 'upright';
  let verdictLine: string;
  if (isBad) {
    const criticize = blunt
      ? `${he}操守或治事有亏，臣不敢以同袍之谊曲护，愿陛下覆按。`
      : `若论其短，操守治事尚有可议，虚实之间愿陛下兼听覆核。`;
    verdictLine = criticize;
  } else if (isGood) {
    const praise = blunt
      ? `${he}才守俱优，臣据实称许，此番考绩宜列上等。`
      : `${he}办事勤勉、识见明达，陛下可放心委任。`;
    verdictLine = praise;
  } else {
    const neutral = rng.pick([
      `${he}才具如上，短长相参，愿陛下兼听。`,
      `${he}循分供职，未有过人之处，亦未见大失。`,
      `若论其短，虚实之间尚须覆按，臣言止于所见。`,
    ]);
    verdictLine = neutral;
  }
  const prefix = sameFaction && !blunt ? '论及' : `${relation}`;
  // 2026-12-15 甲案：压缩为「一句据实定性 + 一句褒贬」，删去套话「臣素知其人」与
  // 逐人性格旁白（性格在 generateSummonDialogue 末尾 flavorAnswer 处统一体现，不丢失）。
  // 不改动 rng.pick 调用，主种子零漂移。
  return `${prefix}${who}：${factLine ? `${factLine}。` : ''}${verdictLine}`;
}

/**
 * 2026-12-09 P0：按召见次数递进披露的"独家信息"片段（只有问了才知道）。
 * - 第 1 问：空（只给定性，维持黑箱）；
 * - 第 2 问：带出一条外朝旧案 dossierNotes；
 * - 第 3 问起：带出一条御前密谈 hiddenSecrets。
 * 措辞可靠度按来源操守/承办可靠度决定：可信者用"据实/可稽"，可疑者用"风闻/未敢遽信"。
 * 纯读、不掷骰、不改状态。
 */
export function exclusiveDisclosure(source: Official | undefined, count: number, self: Official): string {
  if (!source || count < 2) return '';
  let secret: string | undefined;
  let deep = false;
  if (count >= 3 && source.hiddenSecrets?.length) {
    secret = source.hiddenSecrets[0];
    deep = true;
  } else if (source.dossierNotes?.length) {
    secret = source.dossierNotes.slice(-1)[0];
  }
  if (!secret) return '';
  const trustworthy = self.clerkReliability === 'reliable' || (self.corruption ?? 40) < 30;
  const lead = deep
    ? (trustworthy ? '臣有一事得于密听，敢以实告：' : '臣风闻一事，未敢遽信，姑妄陈之：')
    : (trustworthy ? '卷案可稽：' : '据外朝旧牍所载：');
  return `${lead}${secret}`;
}

/** 生成一次召见的完整对话（2~3 问一答） */
export function generateSummonDialogue(
  state: GameState,
  official: Official,
  questions: SummonQuestionId[],
  rng: SeededRng,
  /** 披露递进次数：缺省从召见记录推导（本次为第 N 次问对），调用方可覆盖 */
  disclosureCount?: number
): SummonDialogueExchange[] {
  const kind = officialKind(official, state);
  const discloseCount = disclosureCount ?? ((state.summons?.[official.id]?.count ?? 0) + 1);
  const labelMap: Record<SummonQuestionId, string> = {
    duty: '问职掌近况',
    advice: '问施政建议',
    // 旧存档中可能仍保留 superior/subordinate 的提问记录，保留标签仅用于显示兼容
    superior: '问上官',
    peer: '问其同僚',
    subordinate: '问下属',
    grain: '问钱粮积欠',
    bandits: '问盗贼治安',
    people: '问民情流徙',
    border: '问边情备战',
    treasury: '问财用出纳',
    personnel: '问铨政吏治',
    justice: '问刑狱讼事',
    doubt: '问本季疑点',
  };
  const result: SummonDialogueExchange[] = [];
  // 述职官所属道：从 officeId（dao:xxx / county:xxx）或当前述职条目反查
  const topicDaoId: DaoId | undefined = (() => {
    const oid = official.officeId ?? '';
    const m = oid.match(/^dao:([^:]+)/);
    if (m && m[1] in state.daos) return m[1] as DaoId;
    const audit = (state.currentAudits ?? []).find((a) => a.officialId === official.id || a.officialName === official.name);
    return audit?.daoId;
  })();
  for (const q of questions) {
    let answer = '';
    let intel: SummonDialogueExchange['intel'];
    const targetNames: string[] = [];
    /** 2026-12-03：被评者 id，供澄闻殿互证对质定位本季述职官 */
    const targetIds: string[] = [];
    /** 2026-12-09 P0：本轮问对带出的独家披露文本（供 intel 与可靠度展示） */
    let exclusiveText = '';
    if (q === 'doubt') {
      // 2026-12-09 P3：问本季疑点——把卷宗已凝练的问对疑点当面质问，答语引疑点文本并请覆核。
      // 县级官不在 officials 字典，按 county:xxx 归集；其余按 official:xxx。
      const countyId = official.officeId?.startsWith('county:') ? official.officeId.slice(7) : undefined;
      const doubts = countyId ? getCountyQuestionDoubts(state, countyId) : getOfficialQuestionDoubts(state, official.id);
      const top = doubts.slice(0, 2);
      if (top.length) {
        const lines = top.map((d) => `「${d.text}」`).join('、');
        answer = `臣${official.name}谨对：陛下所诘${lines}，${top[0].tier === '互证疑点' ? '此已两造对质、言人人殊' : '此系前番问对所凝线索'}。臣愿陛下遣使按验，曲直自见，不敢饰辞。`;
        intel = {
          text: `澄闻殿就本官卷宗疑点当面覆诘：${lines}。`,
          category: 'capital_official',
          refKeys: [`official:${official.id}`, ...(countyId ? [`county:${countyId}`] : [])],
          reliability: '未确',
        };
      } else {
        answer = `臣${official.name}谨对：本季臣下卷宗并无未决疑点，诸事已随问答据实陈明，无可覆诘。`;
      }
    }
    else if (q === 'duty') answer = answerDuty(official, kind, state, rng);
    else if (q === 'advice') answer = answerAdvice(official, topicDaoId, state, rng);
    else if (q === 'grain' || q === 'bandits' || q === 'people') {
      const topic = answerTopic(q, official, topicDaoId, state, rng);
      answer = topic.answer;
      intel = topic.intel;
    } else if (q === 'treasury' || q === 'personnel' || q === 'justice' || q === 'border') {
      // 中央官按全局答边备；地方述职官问 border 仍按本道答（answerTopic）
      const isCentral = resolveLevel(official, state).level === 'central';
      if (q === 'border' && !isCentral) {
        const topic = answerTopic('border', official, topicDaoId, state, rng);
        answer = topic.answer;
        intel = topic.intel;
      } else {
        const topic = answerCentralTopic(q, official, state, rng);
        answer = topic.answer;
        intel = topic.intel;
      }
    }
    else {
      // 问其同僚：按上官→同级→下属三层各举一人；某层无人则在任者照答、该层跳过。
      const layers: { kind: RelationKind; relation: '上官' | '同僚' | '下属' }[] = q === 'peer'
        ? [{ kind: 'superior', relation: '上官' }, { kind: 'peer', relation: '同僚' }, { kind: 'subordinate', relation: '下属' }]
        : [{ kind: q as RelationKind, relation: q === 'superior' ? '上官' : '下属' }];
      const parts: string[] = [];
      // P0：逐次问对只带出一条独家披露（第2问旧案、第3问起密谈），避免三层各刷一条
      let disclosed = false;
      // 2026-12-15 甲案：跨层去重 + 道级同僚限 2 人。
      // 同一人被上官/同僚/下属多层同时命中时只评一次，归属首次出现的层级（去重键优先官方 id，
      // 无 id 者用「官职+姓名」）；道级同僚层最多展示 2 人，解决「同一人汇报两次 + 文案过长」。
      // 主 RNG 零漂移：先照常对每个 target 走完 answerPerson（消耗与改前完全一致），
      // 去重与限流只在展示/留痕层生效，不改变 rngSeed 的推进节奏。
      const seenTargets = new Set<string>();
      let peerShown = 0;
      // 道级文武述职召对，同僚一层须把本道转运使一并带上（同为道级副手、非上下级）
      const isDaoOfficer = resolveLevel(official, state).level === 'dao';
      for (const layer of layers) {
        const targets = resolveRelationTargets(official, state, layer.kind);
        if (!targets.length) continue;
        const picked = layer.kind === 'peer' && isDaoOfficer ? targets : [rng.pick(targets)];
        for (const target of picked) {
          let part = answerPerson(official, target, layer.relation, rng, state);
          if (!part) continue;
          const dedupKey = target.officialId ?? `${target.label}${target.name}`;
          if (seenTargets.has(dedupKey)) continue;
          if (layer.kind === 'peer' && isDaoOfficer && peerShown >= 2) continue;
          seenTargets.add(dedupKey);
          if (layer.kind === 'peer' && isDaoOfficer) peerShown++;
          // P0 独家披露：反复问同一人，逐步揭开被评者卷宗里的旧案/密谈
          if (!disclosed && target.officialId) {
            const peer = state.officials[target.officialId];
            const extra = exclusiveDisclosure(peer, discloseCount, official);
            if (extra) {
              part += extra;
              exclusiveText = `${target.name}：${extra}`;
              disclosed = true;
            }
          }
          parts.push(part);
          targetNames.push(`${target.label}${target.name}`);
          if (target.officialId) targetIds.push(target.officialId);
          // 被评价者卷宗留痕：玩家日后可查此段评价作为决策依据
          if (target.officialId) {
            recordConduct(state, target.officialId, '其他', `${official.name}于召对中论及${target.label}${target.name}（${layer.relation}）：${part}`);
          }
        }
      }
      answer = parts.length
        ? `臣${official.name}谨对：${parts.join('')}`
        : `臣${official.name}谨对：臣任内上官、同僚与下属，一时无人可举，不敢妄议。`;
    }
    // 六性格修饰召见答对方式（县级官单独召见亦可发言，性格照常体现）
    answer = flavorAnswer(official, answer);
    // 问同僚据实短评亦是情报资产：被评者入卷宗，供日后弹劾/铨选查考
    if (q === 'peer' && targetNames.length) {
      intel = {
        text: exclusiveText
          ? `${official.name}论及${targetNames.join('、')}，其中${exclusiveText}`
          : `${official.name}于澄闻殿/召见论及${targetNames.join('、')}，据实短评详见述职卷宗。`,
        category: 'capital_official',
        refKeys: [...targetNames, ...targetIds.map((id) => `official:${id}`)],
        // P3：把披露可靠度显式供给 UI 展示（确凿/风闻）
        reliability: exclusiveText
          ? ((official.clerkReliability === 'reliable' || (official.corruption ?? 40) < 30) ? '确凿' : '风闻')
          : undefined,
      };
    }
    result.push({
      questionId: q,
      questionLabel: labelMap[q],
      targetName: targetNames.length ? targetNames.join('、') : undefined,
      answer,
      intel,
      /** 缺省留中；UI 可改为宣付外朝 */
      disposition: 'retained',
    });
  }
  // 召见言行记入客观档案（不写性格标签）
  const qSummary = questions.map((q) => labelMap[q]).join('、');
  recordConduct(state, official.id, '述职', `帝于紫宸殿召见，问以${qSummary}，${official.name}据实以对。`);
  return result;
}

/**
 * 2026-12-03 互证对质：被评者当殿自陈，与提问官此前评价比对。
 * 结论只按可查考的客观档案（吏治/操守/治下情势）裁定，不凭派系或性格臆断；
 * 性格只影响自陈措辞（直认 / 辩解），不影响 verdict。
 */
export function buildConfrontation(
  state: GameState,
  challengerName: string,
  subjectName: string,
  claim: string,
  subjectOfficialId?: string,
  countyId?: string
): import('../types/game').DialogueConfrontation {
  // 客观档案：优先 officials 字典，其次县级卷宗
  const real = subjectOfficialId ? state.officials[subjectOfficialId] : undefined;
  const county = countyId ? state.counties[countyId]
    : Object.values(state.counties).find((c) => c.magistrateName === subjectName);
  const admin = real?.admin ?? county?.magistrateAdmin ?? 50;
  const corrupt = real?.corruption ?? county?.magistrateCorruption ?? 30;
  const objective = [
    admin >= 75 ? '长于治事' : admin >= 55 ? '治事称职' : admin >= 40 ? '治事平平' : '庶政多滞',
    corrupt >= 60 ? '操守颇为人所议' : corrupt >= 40 ? '操守尚有可议' : '操守端谨',
  ];
  // 评价中若出现与客观档位相反的断言，判为互异；否则视为吻合
  const claimNegative = /操守.{0,4}(可议|所议|贪|不谨)|案牍积压|治事平平|庶政多滞|不靖|滋蔓|频仍/.test(claim);
  const objectiveNegative = corrupt >= 40 || admin < 55 || (county && ((county.security ?? 60) < 45 || (county.refugees ?? 0) >= 30));
  const verified = claimNegative === !!objectiveNegative;
  const verdict: 'confirmed' | 'disputed' = verified ? 'confirmed' : 'disputed';

  const p = real?.personality;
  const selfLine = p === 'upright' || p === 'strong'
    ? `臣${subjectName}谨对：${challengerName}所言，臣不敢讳。${objective.join('，')}，臣愿陛下覆按。`
    : `臣${subjectName}谨对：${challengerName}所言或有偏，臣治下实情，愿陛下遣使覆核，不敢虚辞。`;
  const summary = verdict === 'confirmed'
    ? `互证对质：${challengerName}之评与${subjectName}自陈及卷宗相合（${objective.join('，')}），可据以参核。`
    : `互证对质：${challengerName}之评与${subjectName}自陈互异（卷宗所见：${objective.join('，')}），宜遣使覆按，未可遽信。`;
  return { targetName: subjectName, challengerAnswer: selfLine, verdict, summary };
}

/** 四维定性感知：召见次数越多判断越明确；只给定性词，不出精确数值 */
export function getStatRange(trueValue: number, summonCount: number): string {
  const tier = trueValue >= 80 ? '卓异' : trueValue >= 65 ? '优长' : trueValue >= 50 ? '称职' : trueValue >= 35 ? '平平' : '庸下';
  if (summonCount <= 1) return `${tier}·未深察`;
  if (summonCount === 2) return `${tier}·略有所知`;
  if (summonCount === 3) return `${tier}·颇为知悉`;
  return `${tier}·已洞悉`;
}

/**
 * 派系倾向的模糊描述（2026-12-09 P1：拆掉伪黑箱）。
 * 旧版把固定的 off.faction 连 push 三次进 stanceHistory，必然"三度一致"，是假证据。
 * 新版改读真实 stanceSignals——每次问对的政策倾向由 recordStanceSignal 落库，
 * 连观三次同向才由 v12Systems 解锁 dossierUnlocked；解锁后带出最近一次的问答 context
 * （独家信息：他上一次到底就何事表态），措辞才从"渐明"转为明确倾向。
 */
export function getFactionHint(off: Official, summonCount: number, stanceHistory?: string[]): string {
  const signals = off.stanceSignals ?? [];
  if (signals.length === 0) {
    // 旧档尚无真实立场记录：退回按次数的模糊口径，但不再给出"三度一致"的假结论
    if (summonCount < 2) return '立场未明';
    if (summonCount < 3) return '立场渐明，尚须覆验';
    return '立场反复，未可遽定';
  }
  const last3 = signals.slice(-3);
  const dirs = new Set(last3.map((s) => s.direction));
  // 三次表态方向不一：明确提示反复，不能因为"信号数≥2"就笼统说"渐明"
  if (last3.length >= 3 && dirs.size > 1) return '立场反复，未可遽定';
  if (!off.dossierUnlocked || last3.length < 3 || dirs.size !== 1) {
    return signals.length >= 2 ? '立场渐明，尚须覆验' : '立场未明';
  }
  const dir = [...dirs][0];
  const label = dir === 'neutral' ? '无派系' : (FACTION_META[dir]?.name ?? '该派');
  const lastContext = last3[last3.length - 1]?.context;
  return `${label}倾向（三度一致）${lastContext ? `，近于「${lastContext}」` : ''}`;
}
