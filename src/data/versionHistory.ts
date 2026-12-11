export type VersionCategory = 'feature' | 'ui' | 'balance';

export interface VersionEntry {
  version: string;
  date: string;
  category: VersionCategory;
  categoryLabel: string;
  title: string;
  summary: string;
  changes: string[];
}

export const CURRENT_VERSION = 'v1.4';

export const VERSION_CATEGORY_TABS: Array<{ id: 'all' | VersionCategory; label: string }> = [
  { id: 'all', label: '全部记录' },
  { id: 'feature', label: '玩法机制' },
  { id: 'ui', label: '界面与架构' },
  { id: 'balance', label: '平衡与修复' },
];

/**
 * 《御衡》版本演进记录（按时间倒序排列）
 */
export const VERSION_HISTORY: VersionEntry[] = [
  {
    version: 'v1.4',
    date: '2026-12-11',
    category: 'ui',
    categoryLabel: '界面与架构',
    title: '统一设置中心与核心页面重构',
    summary: '收拢顶栏杂项功能至统一设置入口，并完成宣政、紫宸、枢密等主要殿阁的页面逻辑重构。',
    changes: [
      '新增「设置」统一入口，将音效开关与试听、理政偏好、存档管理与版本历史集中收纳。',
      '标题页与游戏内均可直接打开设置中心、切换音效偏好及查阅历次版本更新记录。',
      '统一宣政殿与紫宸殿的奏折审批桌与文书分类口径，修复折叠奏折标记裸露问题。',
      '拆分枢密院军议、长城、外交与军政模块，收拢主入口自动存档、提示队列与演练导演逻辑。',
      '修复国库赤字时误禁用零银两奏折选项、空缺官职卷宗空白、双官员抽屉叠层与切档残留旧浮层等问题。',
    ],
  },
  {
    version: 'v1.3',
    date: '2026-12-11',
    category: 'feature',
    categoryLabel: '玩法机制',
    title: '玄朔关长城工程与东宫习政演练',
    summary: '新增北境长城分段修筑体系与十季储君新手演练剧本，完善前朝理政引导。',
    changes: [
      '新增北境玄朔关长城分段工程，可在枢密院统筹分段动工并稳固边防。',
      '新增「东宫习政」十季独立演练剧本，随先帝逐季演练各殿职司，支持随时跳过进入正式新朝。',
      '新增季末「都知条陈」必看清单，前三年换季前集中提示财政、边情与民情要点。',
      '实装文武分轨铨选机制、禁军直属天子体系与全国人丁尺度统一调整。',
    ],
  },
  {
    version: 'v1.2',
    date: '2026-12-09',
    category: 'feature',
    categoryLabel: '玩法机制',
    title: '澄闻殿述职深化与南疆悉平',
    summary: '大幅丰富述职与召见问对的信息层次，完善地方县级官实名体系与荒政折支。',
    changes: [
      '深化澄闻殿外官述职与紫宸殿召见问对，新增独家披露线索、疑点当面质询与互证对质。',
      '实装县令与县尉实体化官员档案，统一各殿与奏折内的官职显示口径。',
      '新增中央官部务实绩台账、全国官职缺阙总览，以及国库银尽时的「以粮代银」荒政折支。',
      '新增南疆四峒悉平终局判词与战事推进缓冲机制，优化边防拉锯体验。',
    ],
  },
  {
    version: 'v1.1',
    date: '2026-12-05',
    category: 'balance',
    categoryLabel: '平衡与修复',
    title: '情报互证、御览备忘与谥法平衡',
    summary: '引入手账备忘与情报可信度互证机制，并全面校准终局七维谥法评分曲线。',
    changes: [
      '新增「御览备忘」手账功能，可为官员、宗室、州县与派系随手批注并一键跳转卷宗。',
      '新增皇城司情报可信度与多源互证判定，官员暗藏反侦察特质以增加查案博弈。',
      '校准七维谥法终局评分、鬻爵封顶规则与失地扣分上限，杜绝「苟活高分」失衡现象。',
      '优化藩王县级钦点就藩、宗室选妃海选与后妃合法位号校验。',
    ],
  },
  {
    version: 'v1.0',
    date: '2026-12-03',
    category: 'feature',
    categoryLabel: '玩法机制',
    title: '宫城十殿格局与古风拟声初成',
    summary: '确立《御衡》宫城十殿核心架构、官员性格谱系、古风宫廷拟声与跨设备存档体系。',
    changes: [
      '构建宫城十殿「一殿一事」核心玩法，涵盖宣政朝会、紫宸批折、司农钱粮、枢密兵事与崇元庙三档祭祀。',
      '实装六种官员性格特质、家族宗谱、举荐信用与宗室新生赐名仪式。',
      '上线古风宫廷拟声音效引擎（宣纸翻页、玉玺落印、堂鼓、玉磬与惊堂警锣）。',
      '支持浏览器多槽本地存档、JSON 存档文件导入导出与文本存档码跨设备迁移。',
    ],
  },
];
