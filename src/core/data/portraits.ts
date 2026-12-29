/**
 * 《御衡》人物立绘映射配置
 * 设计原则：官职一致、换人不换立绘——立绘绑定官职(CentralOfficeId)
 * 无论谁出任该官职，均显示对应的固定立绘。皇帝立绘固定，大臣立绘按官职区分。
 *
 * 素材来源：残祚项目立绘（绢本古画风格，AI生成）。
 * 已有8张大臣立绘按历史人物原型气质映射到8个核心中枢官职
 * 其余官职待补立绘（见 PENDING_OFFICES），在补齐前以占位/通用图显示。
 */

/**
 * 皇帝立绘：按圣寿分段
 * 20-44 青年 / 45-59 中年 / 60-70 老年。开局固定 20 岁，故登基过场恒为青年。
 */
export const EMPEROR_PORTRAIT = '/portraits/emperor.webp';
export const EMPEROR_PORTRAITS = {
  young: EMPEROR_PORTRAIT,
  middle: '/portraits/emperor_middle.webp',
  old: '/portraits/emperor_old.webp',
} as const;

/** 按圣寿取御容：跨阈值自动换图，无需额外状态 */
export function getEmperorPortrait(age: number): string {
  if (age >= 60) return EMPEROR_PORTRAITS.old;
  if (age >= 45) return EMPEROR_PORTRAITS.middle;
  return EMPEROR_PORTRAITS.young;
}

/**
 * 后妃 / 宗室立绘池
 * 同一身份多张候选，开新局时随机取其一、存档后固定
 * 素材为成年人容貌，故女性满14岁、男性满16岁方才示人。
 */
// 注意：路径须写成完整字面量，单文件打包脚本按字符串匹配内联；模板拼接会导致漏图。
export const CONSORT_PORTRAITS: Record<string, string[]> = {
  皇后: [
    '/portraits/consort_empress_01.webp', '/portraits/consort_empress_02.webp',
    '/portraits/consort_empress_03.webp', '/portraits/consort_empress_04.webp',
  ],
  贵妃: [
    '/portraits/consort_guifei_01.webp', '/portraits/consort_guifei_02.webp',
    '/portraits/consort_guifei_03.webp', '/portraits/consort_guifei_04.webp',
  ],
  淑妃: [
    '/portraits/consort_shufei_01.webp', '/portraits/consort_shufei_02.webp',
    '/portraits/consort_shufei_03.webp', '/portraits/consort_shufei_04.webp',
  ],
  德妃: [
    '/portraits/consort_defei_01.webp', '/portraits/consort_defei_02.webp',
    '/portraits/consort_defei_03.webp', '/portraits/consort_defei_04.webp',
  ],
  贤妃: [
    '/portraits/consort_xianfei_01.webp', '/portraits/consort_xianfei_02.webp',
    '/portraits/consort_xianfei_03.webp', '/portraits/consort_xianfei_04.webp',
  ],
};

export const ROYAL_PORTRAITS: Record<string, string[]> = {
  皇弟: [
    '/portraits/royal_brother_01.webp', '/portraits/royal_brother_02.webp',
    '/portraits/royal_brother_03.webp', '/portraits/royal_brother_04.webp',
  ],
  皇妹: [
    '/portraits/royal_sister_01.webp', '/portraits/royal_sister_02.webp',
    '/portraits/royal_sister_03.webp', '/portraits/royal_sister_04.webp',
  ],
  皇子: [
    '/portraits/royal_prince_01.webp', '/portraits/royal_prince_02.webp',
    '/portraits/royal_prince_03.webp', '/portraits/royal_prince_04.webp',
    '/portraits/royal_prince_05.webp', '/portraits/royal_prince_06.webp',
  ],
  皇女: [
    '/portraits/royal_princess_01.webp', '/portraits/royal_princess_02.webp',
    '/portraits/royal_princess_03.webp', '/portraits/royal_princess_04.webp',
    '/portraits/royal_princess_05.webp', '/portraits/royal_princess_06.webp',
  ],
  太子: [
    '/portraits/royal_heir_01.webp', '/portraits/royal_heir_02.webp',
    '/portraits/royal_heir_03.webp', '/portraits/royal_heir_04.webp',
  ],
};

/**
 * 宗室远支 / 外戚男性立绘池
 * 参照皇子立绘风格，华贵度按「宗室远支 > 外戚」且整体低于皇子：
 * - 宗室远支：绛紫暗花袍＋黑梁冠银饰＋银带，无团龙纹
 * - 外戚：绯／青素袍＋软脚幞头，无补子无龙纹。
 * 女性远支宗室与外戚不任官、无实际作用，不制作立绘（一律不示人像）。
 * 路径须写成完整字面量，单文件打包脚本按字符串匹配内联。
 */
export const CLAN_KIN_PORTRAITS: string[] = [
  '/portraits/m_clan_kin_01.webp',
  '/portraits/m_clan_kin_02.webp',
  '/portraits/m_clan_kin_03.webp',
];
export const CONSORT_KIN_PORTRAITS: string[] = [
  '/portraits/m_consort_kin_01.webp',
  '/portraits/m_consort_kin_02.webp',
  '/portraits/m_consort_kin_03.webp',
];

/** 从立绘池随机取一帧（独立于游戏 rng，不影响数值可复现性） */
export function pickPortrait(pool: string[] | undefined): string | undefined {
  if (!pool || pool.length === 0) return undefined;
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * 同组去重抽取：避开本局同身份已用过的立绘（如两名皇妹不得撞脸）。
 * 独立于游戏 rng；池耗尽时退回全池随机（已无可选，维持可用）。
 */
export function pickPortraitDistinct(pool: string[] | undefined, used: string[] = []): string | undefined {
  if (!pool || pool.length === 0) return undefined;
  const available = pool.filter((p) => !used.includes(p));
  const source = available.length > 0 ? available : pool;
  return source[Math.floor(Math.random() * source.length)];
}

/** 老存档兜底：按 id 稳定取一帧，避开同组他人已用的立绘，避免每次渲染跳图 */
export function fallbackPortrait(
  pool: string[] | undefined,
  id: string,
  used: string[] = []
): string | undefined {
  if (!pool || pool.length === 0) return undefined;
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  for (let i = 0; i < pool.length; i++) {
    const candidate = pool[(h + i) % pool.length];
    if (!used.includes(candidate)) return candidate;
  }
  return pool[h % pool.length];
}

/** 是否达到可用成年人立绘的年龄 */
export function hasAdultPortrait(gender: '男' | '女', age: number): boolean {
  return gender === '女' ? age >= 14 : age >= 16;
}

/**
 * 统一取像：未成年返回 undefined（UI 不显示立绘）
 * 已有 stored 用存档值（当局固定），老存档按 id 稳定兜底。
 */
export function resolvePersonagePortrait(
  gender: '男' | '女',
  age: number,
  stored: string | undefined,
  pool: string[] | undefined,
  id: string,
  usedPortraits: string[] = []
): string | undefined {
  if (!hasAdultPortrait(gender, age)) return undefined;
  return stored ?? fallbackPortrait(pool, id, usedPortraits);
}

/** 宗室远支／外戚取像池：仅男性有立绘；女性不任官、无实际作用，返回 undefined 不示人像。 */
export function getKinPortraitPool(relation: string, gender: '男' | '女'): string[] | undefined {
  if (relation === '远支宗室') return gender === '男' ? CLAN_KIN_PORTRAITS : undefined;
  if (relation === '外戚') return gender === '男' ? CONSORT_KIN_PORTRAITS : undefined;
  return undefined;
}

/**
 * 人物（后妃／宗室／外戚）统一取像：
 * - 远支宗室、外戚女性一律不显示立绘（无实际作用，不制作女性像）
 * - 远支宗室、外戚男性分别走宗室远支池／外戚池
 * - 其余皇室血亲（太子／皇子／皇弟／皇女／皇妹）沿用 ROYAL_PORTRAITS。
 * 纯展示函数、旧档无感（old stored 仍优先）。
 */
export function resolveKinPortrait(
  r: { id: string; relation: string; gender: '男' | '女'; age: number; portrait?: string; isCrownPrince?: boolean },
  usedPortraits: string[] = []
): string | undefined {
  // 远支宗室／外戚：走专属池，女性不任官、无实际作用，一律不示人像
  if (r.relation === '远支宗室' || r.relation === '外戚') {
    const pool = getKinPortraitPool(r.relation, r.gender);
    if (!pool) return undefined;
    return resolvePersonagePortrait(r.gender, r.age, r.portrait, pool, r.id, usedPortraits);
  }
  const pool = ROYAL_PORTRAITS[r.isCrownPrince ? '太子' : r.relation]
    ?? (r.gender === '女' ? ROYAL_PORTRAITS['皇女'] : ROYAL_PORTRAITS['皇子']);
  return resolvePersonagePortrait(r.gender, r.age, r.portrait, pool, r.id, usedPortraits);
}

/**
 * 判断某玉牒宗室是否为现任宗正寺卿（宽松结构、纯展示、零 RNG）。
 * 现任宗正寺卿当用宗正寺卿官职立绘（白发紫袍老臣），不用宗室远支立绘，以别职分。
 */
export function isCurrentZongzhengQingRoyal(
  state: {
    centralOffices?: Record<string, { holderId?: string | null } | undefined>;
    officials?: Record<string, { royalMemberId?: string } | undefined>;
  },
  royalId: string,
): boolean {
  const holderId = state.centralOffices?.zongzheng_qing?.holderId;
  const off = holderId ? state.officials?.[holderId] : undefined;
  return Boolean(off && off.royalMemberId === royalId);
}


/** 过场与十殿氛围背景（全量统一置入 public/portraits/bg_*.webp，路径写成完整字面量以兼容单文件打包） */
export const BACKGROUNDS = {
  palace: '/portraits/bg_palace.webp',
  frontier: '/portraits/bg_frontier.webp',
  /** 宫城全景俯瞰图，主页八殿分布用 */
  palaceMap: '/portraits/bg_palace_map.webp',
  hallZichen: '/portraits/bg_hall_zichen.webp',
  hallDasinong: '/portraits/bg_hall_dasinong.webp',
  hallWenhua: '/portraits/bg_hall_wenhua.webp',
  hallHuangchengsi: '/portraits/bg_hall_huangchengsi.webp',
  hallYuqin: '/portraits/bg_hall_yuqin.webp',
  hallZongmiao: '/portraits/bg_hall_zongmiao.webp',
  hallZongzheng: '/portraits/bg_hall_zongzheng.webp',
  hallChengwen: '/portraits/bg_hall_chengwen.webp',
};

/** 皇城司主官立绘（宋代皇城司内廷缉察风格） */
export const CHENGHUANGSI_PORTRAIT = '/portraits/m_chenghuangsi.webp';

/** 三公立绘（太尉武将铠甲 / 司徒文臣民政 / 司空文臣水土），荣养虚衔，官职一致换人不换图 */
export const SANGONG_PORTRAITS: Record<string, string> = {
  太尉: '/portraits/m_taiyi.webp',
  司徒: '/portraits/m_situ.webp',
  司空: '/portraits/m_sikong.webp',
};

export function getSangongPortrait(title: string): string {
  return SANGONG_PORTRAITS[title] ?? '/portraits/m_situ.webp';
}

/**
 * 地方述职官立绘（用户确认 7 张细分方案）
 * 沿用"官职一致、换人不换图"原则：按官职名称绑定，不按具体道/府/县拆分。
 * 文官：观察使/安抚使/知府/知州/知县；武职：寨主/堡监押（勋贵任，与文官气质不同）。
 */
export const LOCAL_OFFICE_PORTRAITS: Record<string, string> = {
  guanchashi: '/portraits/m_guanchashi.webp',  // 观察使：内地道级民政主官，L4青碧二梁梁冠
  anfushi: '/portraits/m_anfushi.webp',        // 安抚使：边疆道级主官，L4青碧二梁梁冠
  jinglueshi: '/portraits/m_jinglueshi.webp',  // 经略使：边境道征伐统帅，L4青碧衬袍黑漆札甲凤翅兜鍪
  fangyushi: '/portraits/m_fangyushi.webp',    // 防御使：道级守备武官，L4青碧衬袍黑漆札甲简约兜鍪
  transportshi: '/portraits/m_zhuanyunshi.webp', // 转运使：户部差遣、驻道专司钱粮转运，青绿袍持算筹账册
  censor: '/portraits/m_jiancha_yushi.webp',   // 监察御史：御史台派驻本道言官，四级石青袍獬豸冠持笏
  pfCensor: '/portraits/m_ancha_yushi.webp',   // 按察御史：州府军级监察官、监察御史下级，正五品墨绿素袍无补子单梁冠持笏（等级低于监察御史与御史中丞）
  guanfushi: '/portraits/m_zhifu.webp',        // 知府：府级行政长官，L5墨绿单梁梁冠
  guanzhou: '/portraits/m_zhizhou.webp',       // 知州：州级行政长官，L5墨绿单梁梁冠
  zhijun: '/portraits/m_zhijun.webp',          // 知军：军级驻军长官，L5墨绿简易皮盔皮革甲
  guanxian: '/portraits/m_zhixian.webp',       // 知县：县级正印官，L6石青素展脚幞头
  xianwei: '/portraits/m_xianwei.webp',        // 县尉：县级武官，石青袍皮甲持弓刀，与主簿同为县佐
  zhaizhu: '/portraits/m_zhaimaster.webp',     // 寨主：边寨峒寨头领，L6石青单层皮兜（武职·勋贵）
  baojianya: '/portraits/m_baojianya.webp',    // 堡监押：边堡镇守武官，L6石青铜钉皮兜（武职·勋贵）
};

/**
 * 京畿道道级文武二官立绘（常驻京中上朝，不回京述职）。
 * 按用户要求：京畿观察使用 L4 观察使规格、京畿防御使用 L4 防御使规格，与其他道同衔共用立绘。
 */
const JINGJI_PORTRAITS: { civil: string | null; military: string | null } = {
  civil: '/portraits/m_guanchashi.webp',   // 京畿观察使：L4 观察使规格
  military: '/portraits/m_fangyushi.webp', // 京畿防御使：L4 防御使规格
};

export function getJingjiPortrait(role: 'civil' | 'military'): string {
  return JINGJI_PORTRAITS[role]
    ?? (role === 'civil' ? LOCAL_OFFICE_PORTRAITS.guanchashi : OFFICE_PORTRAITS.shumishi);
}

/**
 * 依述职官员的官职类型取立绘：从 officeLabel 的尾衔判断。
 * 兵马钤辖/兵马都监为府州武职，与知军同属军职序列，复用知军武将像，避免落到知县文臣像。
 */
export function getLocalOfficePortrait(officeLabel: string, countyType?: string): string {
  if (officeLabel.endsWith('兵马钤辖') || officeLabel.endsWith('钤辖') || officeLabel.endsWith('兵马都监') || officeLabel.endsWith('都监')) {
    return LOCAL_OFFICE_PORTRAITS.zhijun;
  }
  // 监察御史、按察御史、转运使均有专属立绘，优先匹配
  if (officeLabel.endsWith('监察御史')) return LOCAL_OFFICE_PORTRAITS.censor;
  if (officeLabel.endsWith('按察御史')) return LOCAL_OFFICE_PORTRAITS.pfCensor;
  if (officeLabel.endsWith('转运使')) return LOCAL_OFFICE_PORTRAITS.transportshi;
  if (officeLabel.endsWith('观察使')) return LOCAL_OFFICE_PORTRAITS.guanchashi;
  if (officeLabel.endsWith('安抚使')) return LOCAL_OFFICE_PORTRAITS.anfushi;
  if (officeLabel.endsWith('经略使')) return LOCAL_OFFICE_PORTRAITS.jinglueshi;
  if (officeLabel.endsWith('防御使')) return LOCAL_OFFICE_PORTRAITS.fangyushi;
  if (officeLabel.endsWith('知府')) return LOCAL_OFFICE_PORTRAITS.guanfushi;
  if (officeLabel.endsWith('知州')) return LOCAL_OFFICE_PORTRAITS.guanzhou;
  if (officeLabel.endsWith('知军')) return LOCAL_OFFICE_PORTRAITS.zhijun;
  if (officeLabel.endsWith('县尉')) return LOCAL_OFFICE_PORTRAITS.xianwei;
  if (officeLabel.endsWith('知县')) return LOCAL_OFFICE_PORTRAITS.guanxian;
  if (officeLabel.endsWith('寨主') || countyType === '寨') return LOCAL_OFFICE_PORTRAITS.zhaizhu;
  if (officeLabel.endsWith('堡监押') || countyType === '堡') return LOCAL_OFFICE_PORTRAITS.baojianya;
  // 兜底：县级述职 officeLabel 可能只是"XX县知县"，按县类型细分
  if (countyType === '寨') return LOCAL_OFFICE_PORTRAITS.zhaizhu;
  if (countyType === '堡') return LOCAL_OFFICE_PORTRAITS.baojianya;
  return LOCAL_OFFICE_PORTRAITS.guanxian;
}

/**
 * 官职 → 立绘路径映射（官职一致、换人不换图）。
 * 全部20个中央官职均已有专属立绘。
 * 前8张源自残祚项目素材（按历史人物原型气质映射），后12张按同风格生成补齐。
 */
export const OFFICE_PORTRAITS: Record<string, string> = {
  // — 残祚素材（8张）——
  shangshuling: '/portraits/m_li_deyu.webp',       // 尚书令：李德裕，紫袍仙鹤宰辅
  zhongshuling: '/portraits/m_pei_du.webp',        // 中书令：裴度，白须老宰辅
  xingbu: '/portraits/m_lu_qi.webp',               // 刑部尚书：陆贽，清瘦阴鸷紫袍
  hubu: '/portraits/m_cui_jue.webp',               // 户部尚书：崔珏，绿袍圆脸财臣
  libu_rites: '/portraits/m_wang_ya.webp',         // 礼部尚书：王涯，绯袍持笏
  yushi_zhongcheng: '/portraits/m_han_shan.webp',  // 御史中丞：正三品，绯袍金边展脚幞头、蓝底獬豸补子，与六部尚书同制而别以御史补服
  // 大理寺卿：绯袍文臣持律卷，清癯肃穆、持法公允；同品级刑名官，参考刑部尚书立绘风格生成
  dali_qing: '/portraits/m_dali_qing.webp',
  shumishi: '/portraits/m_gao_pian.webp',          // 枢密使：高骈，黑漆札甲团龙护心、龙纹凤翅兜鍪、绛紫内衬佩剑
  shumi_fushi: '/portraits/m_shumi_fushi.webp',    // 同知枢密院事：青袍文臣持笏，制衡枢密使
  // 佥书枢密院事（三品武职副贰）——仿枢密使立绘风格，去龙纹（上位规格）、改绯袍、持军籍文书，规格低于枢密使
  shumi_qianshu: '/portraits/m_shumi_qianshu.webp',
  hanlin_xueshi: '/portraits/m_zheng_zhu.webp',    // 翰林学士：郑注，青袍年轻文士
  // — 同风格生成补齐（12张）——
  shizhong: '/portraits/m_shizhong.webp',          // 侍中：绿袍圆脸文臣持笏
  libu_personnel: '/portraits/m_libu_personnel.webp', // 吏部尚书：绯袍威严文臣持文书
  bingbu: '/portraits/m_bingbu.webp',              // 兵部尚书：绿袍刚毅文臣
  gongbu: '/portraits/m_gongbu.webp',              // 工部尚书：青绿袍朴实文臣
  zongzheng_qing: '/portraits/m_zongzheng_qing.webp', // 宗正寺卿：白发紫袍老臣
  dasinong_qing: '/portraits/m_dasinong_qing.webp', // 司农寺卿：赭袍持粮册钱谷老臣，仿户部尚书立绘风格
  dianqiansi: '/portraits/m_dianqiansi.webp',      // 殿前司都指挥使：明光铠禁军将领
  bingbi_taijian: '/portraits/m_bingbi_taijian.webp', // 内侍都知：青灰袍文书宦官
  jianjun_dugong: '/portraits/m_jianjun_dugong.webp', // 监军督公：暗红袍佩剑宦官
  suwei_taijian: '/portraits/m_suwei_taijian.webp', // 宿卫太监：青袍年轻宦官
  guanfeng_1: '/portraits/m_guanfeng_1.webp',      // 观风参议（一）：暗青袍富态乡绅
  guanfeng_2: '/portraits/m_guanfeng_2.webp',      // 观风参议（二）：褐色袍清瘦老乡绅
  guanfeng_3: '/portraits/m_guanfeng_3.webp',      // 观风参议（三）：墨绿袍壮年乡绅
  chenghuangsi: '/portraits/m_chenghuangsi.webp',  // 提举皇城司：皇帝爪牙，不属朝班内廷
  // 巡察中使：外朝巡察宦官，暂复用监军督公像（同为外出办事的近侍）。
  // 独立成 key 是为将来换专属立绘时只改这一行，不影响其他官职。
  xuncha_zhongshi: '/portraits/m_jianjun_dugong.webp',
};

/** 取某官职的立绘路径（有专属则用专属，否则按类型/派系取通用占位） */
export function getOfficePortrait(officeId: string): string {
  if (officeId.startsWith('dao:') && officeId.endsWith(':transport')) return LOCAL_OFFICE_PORTRAITS.transportshi;
  if (officeId.startsWith('dao:') && officeId.endsWith(':censor')) return LOCAL_OFFICE_PORTRAITS.censor;
  if (officeId.startsWith('pf:') && officeId.endsWith(':censor')) return LOCAL_OFFICE_PORTRAITS.pfCensor;
  return OFFICE_PORTRAITS[officeId] ?? '/portraits/m_zheng_zhu.webp';
}

/** 该官职是否已有专属立绘 */
export function hasDedicatedPortrait(officeId: string): boolean {
  return officeId in OFFICE_PORTRAITS;
}

/**
 * 统一"官员卷宗"取像：修复地方官/三公卷宗 fallback 到郑注占位的问题。
 * - 三公（officeId 为空、honoraryTitle 为太尉/司徒/司空）：按荣誉虚衔取三公立绘
 * - 中央官（含皇城司/内侍）：按 officeId 取专属立绘
 * - 京畿道道级文武：走京畿口径（观察使/防御使规格）
 * - 地方官（dao:/pf: 前缀）：按 officeLabel 尾衔取地方官立绘
 * 入参用宽松结构，避免 portraits 层依赖 GameState/Official 类型。
 */
export function getOfficialDossierPortrait(opts: {
  officeId?: string | null;
  officeLabel?: string | null;
  honoraryTitle?: string | null;
  countyType?: '县' | '寨' | '堡';
}): string {
  // 三公荣养虚衔：officeId 已清空，按 honoraryTitle 取像
  if (!opts.officeId && opts.honoraryTitle && opts.honoraryTitle in SANGONG_PORTRAITS) {
    return SANGONG_PORTRAITS[opts.honoraryTitle];
  }
  if (!opts.officeId) return getOfficePortrait('');
  if (opts.officeId === 'chenghuangsi') return CHENGHUANGSI_PORTRAIT;
  if (opts.officeId in OFFICE_PORTRAITS) return OFFICE_PORTRAITS[opts.officeId];
  // 转运使驻道办事、直属户部；监察御史直属中丞：即便在京畿道也用专属像，不随观察/防御使规格
  if (opts.officeId.startsWith('dao:') && opts.officeId.endsWith(':transport')) return LOCAL_OFFICE_PORTRAITS.transportshi;
  if (opts.officeId.startsWith('dao:') && opts.officeId.endsWith(':censor')) return LOCAL_OFFICE_PORTRAITS.censor;
  // 按察御史：州府军级监察官，专属像，不随本府州文武主官规格
  if (opts.officeId.startsWith('pf:') && opts.officeId.endsWith(':censor')) return LOCAL_OFFICE_PORTRAITS.pfCensor;
  // 京畿道道级文武（常驻京中，不走述职）
  if (opts.officeId.startsWith('dao:jingji:')) {
    const isMil = /防御|钤辖|武|经略/.test(opts.officeLabel ?? '');
    return getJingjiPortrait(isMil ? 'military' : 'civil');
  }
  // 其余地方官（道/府/州/军/县）
  if (opts.officeId.startsWith('dao:') || opts.officeId.startsWith('pf:') || opts.officeId.startsWith('county:')) {
    return getLocalOfficePortrait(opts.officeLabel ?? '', opts.countyType);
  }
  return getOfficePortrait(opts.officeId);
}

/**
 * 无实任人物通用立绘：只分文武、不着官袍。
 * 用于候选池、荐举折、翰林院与武英院名录；有实任低阶官仍保留现任官职像。
 * 路径须为完整字面量，单文件打包脚本按字符串匹配内联。
 */
export const GENERIC_SCHOLAR_PORTRAIT = '/portraits/m_candidate_scholar.webp';
export const GENERIC_WARRIOR_PORTRAIT = '/portraits/m_candidate_warrior.webp';

/**
 * 有官身而无实任的状态立绘：只分文武，路径须为完整字面量供单文件内联。
 * 散官退居华服像：华贵便服、无官帽无补子，用于优礼荣养、夺实权而存恩礼的散官。
 * 待制去冠官服像：官服有补子、无官帽，用于以原官身份候缺的待制，与在任官（有官帽）区分。
 */
export const HONORARY_SCHOLAR_PORTRAIT = '/portraits/m_honorary_scholar.webp';
export const HONORARY_WARRIOR_PORTRAIT = '/portraits/m_honorary_warrior.webp';
export const DAIZHI_SCHOLAR_PORTRAIT = '/portraits/m_daizhi_scholar.webp';
export const DAIZHI_WARRIOR_PORTRAIT = '/portraits/m_daizhi_warrior.webp';

/** 散官退居华服像：按文武系取，衣饰华贵但无官阶标识。 */
export function getHonoraryPortrait(line: 'civil' | 'military'): string {
  return line === 'military' ? HONORARY_WARRIOR_PORTRAIT : HONORARY_SCHOLAR_PORTRAIT;
}

/** 待制去冠官服像：按原任官职文武取，官服有补子但无官帽。 */
export function getDaizhiPortrait(officeId?: string | null, officeLabel?: string | null): string {
  return isMartialOfficeHint(officeId, officeLabel) ? DAIZHI_WARRIOR_PORTRAIT : DAIZHI_SCHOLAR_PORTRAIT;
}

/**
 * 粗判目标职位文武，仅用于挑通用像；不参与任免、品级或任何玩法判定。
 */
export function isMartialOfficeHint(officeId?: string | null, officeLabel?: string | null): boolean {
  const id = officeId ?? '';
  if (/^(shumishi|shumi_fushi|shumi_qianshu|dianqiansi)$/.test(id)) return true;
  if (/^dao:[^:]+:(defense|expedition)$/.test(id)) return true;
  if (/^pf:[^:]+:mil$/.test(id)) return true;
  if (/^county:.+:marshal$/.test(id)) return true;
  const label = officeLabel ?? '';
  return /枢密|殿前司|都指挥使|钤辖|都监|寨主|堡监押|县尉|防御使|经略使|武英院|禁军|统制|亲从|武将/.test(label);
}

/** 宽松人物结构：避免 portraits 层依赖 GameState/Official 类型 */
export interface UnassignedOfficialHint {
  id?: string;
  officeId?: string | null;
  officeLabel?: string | null;
  status?: string;
  honoraryTitle?: string | null;
  wukeTier?: string;
  wukeWaiting?: boolean;
  meritTier?: string;
  warMerit?: boolean;
  clerkTrack?: '文' | '武';
  militaryReserve?: boolean;
  military?: number;
}

/**
 * 无实任人物取像：
 * - 在任（status 非候补/冗员/削职/身故且占着 officeId）：按官职取像，换人不换图
 * - 三公虚衔：按荣誉虚衔取三公像
 * - 丁忧、停职、削职、候补及候选池无实任者：按目标职位文武、出身与军功线索取素服文士/武士像。
 *   丁忧、停职均已解任清缺、officeId 为空，不再按官职取像。
 * 纯展示函数，零字段。
 */
export function getUnassignedPortrait(
  off?: UnassignedOfficialHint | null,
  targetOfficeId?: string | null,
  targetOfficeLabel?: string | null,
  fallbackKind: 'civil' | 'military' = 'civil',
  countyType?: '县' | '寨' | '堡',
): string {
  const hasRealPost = Boolean(off?.officeId)
    && !['reserve', 'sinecure', 'dismissed', 'dead'].includes(off?.status ?? '');
  if (hasRealPost && off) return getOfficialDossierPortrait({ ...off, countyType });
  if (!off?.officeId && off?.honoraryTitle && off.honoraryTitle in SANGONG_PORTRAITS) {
    return getSangongPortrait(off.honoraryTitle);
  }
  const martial = isMartialOfficeHint(targetOfficeId, targetOfficeLabel)
    || Boolean(off?.wukeTier || off?.wukeWaiting || off?.meritTier || off?.warMerit || off?.militaryReserve || off?.clerkTrack === '武')
    || (!targetOfficeId && !targetOfficeLabel && (off?.military ?? 0) >= 55)
    || fallbackKind === 'military';
  return martial ? GENERIC_WARRIOR_PORTRAIT : GENERIC_SCHOLAR_PORTRAIT;
}

/**
 * 列表与卷宗统一的展示取像入口：
 * 有实任者按官职取像（与卷宗取像等价），无实任者按文武线索取素服文士/武士像
 * 并合并人才库中仅存于名册条目的武备/吏员分轨标记，保证同一人物在名录与卷宗恒为同一张立绘。
 * 纯展示函数，零字段。
 */
export function getOfficialDisplayPortrait(
  state: { talentPool?: { id: string; militaryReserve?: boolean; clerkTrack?: '文' | '武'; source?: string }[] } | undefined,
  off?: UnassignedOfficialHint | null,
  targetOfficeId?: string | null,
  targetOfficeLabel?: string | null,
  countyType?: '县' | '寨' | '堡',
): string {
  const poolEntry = off?.id ? state?.talentPool?.find((t) => t.id === off.id) : undefined;
  const merged: UnassignedOfficialHint | null = off && poolEntry
    ? {
        ...off,
        militaryReserve: off.militaryReserve || poolEntry.militaryReserve,
        clerkTrack: off.clerkTrack ?? poolEntry.clerkTrack,
      }
    : off ?? null;
  return getUnassignedPortrait(merged, targetOfficeId, targetOfficeLabel, 'civil', countyType);
}

/** 廷议席位取像的宽松结构（后妃/宗室/三公按人物身份，不按官职） */
interface DebatePortraitState {
  consorts?: { id: string; rank: string; age: number; portrait?: string }[];
  royals?: { id: string; title: string; gender: '男' | '女'; age: number; portrait?: string; relation?: string; isCrownPrince?: boolean }[];
  sangong?: { officialId: string; title: string; restoredTurn?: number }[];
}

/**
 * 廷议表态取像：三公、皇后、太子、亲王、宗室不再落到郑注占位。
 * 优先沿用人物已定立的后妃/宗室立绘；未成年按统一规则不示人。
 */
export function getDebateOpinionPortrait(state: DebatePortraitState, op: {
  officialId: string;
  officeId?: string;
  officeLabel?: string;
  seat?: string;
}): string | undefined {
  const sangong = (state.sangong ?? []).find((r) => r.officialId === op.officialId && !r.restoredTurn);
  if (sangong) return getSangongPortrait(sangong.title);
  if (op.officeId === 'shangshuling' && /^(太尉|司徒|司空)$/.test(op.officeLabel ?? '')) {
    return getSangongPortrait(op.officeLabel as string);
  }
  if (op.officialId.startsWith('consort_')) {
    const c = (state.consorts ?? []).find((x) => x.id === op.officialId.slice('consort_'.length));
    if (c) {
      const pool = CONSORT_PORTRAITS[c.rank] ?? CONSORT_PORTRAITS['贵妃'];
      return resolvePersonagePortrait('女', c.age, c.portrait, pool, c.id);
    }
  }
  if (op.officialId.startsWith('royal_')) {
    const r = (state.royals ?? []).find((x) => x.id === op.officialId.slice('royal_'.length));
    if (r) {
      return resolveKinPortrait({
        id: r.id,
        relation: r.relation ?? r.title,
        gender: r.gender,
        age: r.age,
        portrait: r.portrait,
        isCrownPrince: r.isCrownPrince,
      });
    }
  }
  return getOfficePortrait(op.officeId ?? '');
}

/**
 * 玉牒／外戚册展示取像：
 * 该成员若已任实职（按 royalMemberId 关联官员实体），优选官职相，与官员名录、卷宗同源
 * 否则回落人物专属立绘池（远支宗室池／外戚池／皇室池）。
 * 纯展示函数。
 */
export function getKinDisplayPortrait(
  state: {
    officials?: Record<string, UnassignedOfficialHint & { id?: string; royalMemberId?: string }>;
    talentPool?: { id: string; militaryReserve?: boolean; clerkTrack?: '文' | '武'; source?: string }[];
  } | undefined,
  r: { id: string; relation: string; gender: '男' | '女'; age: number; portrait?: string; isCrownPrince?: boolean },
  usedPortraits: string[] = [],
): string | undefined {
  const off = Object.values(state?.officials ?? {}).find(
    (o) => o.royalMemberId === r.id && o.officeId && o.status !== 'dead' && o.status !== 'reserve',
  );
  if (off) {
    return getOfficialDisplayPortrait(state, off, off.officeId, off.officeLabel);
  }
  return resolveKinPortrait(r, usedPortraits);
}
