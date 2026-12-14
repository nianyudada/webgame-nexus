/**
 * 殿阁视图注册表（页面层 UI 元数据，不入 GameState、不消费 RNG）。
 *
 * 作为侧栏「职能域 › 殿 › 视图」三级树的第三层唯一真相源：
 * - id 与各殿组件内部子视图 state 的取值一致（宣政 subView / 紫宸 subTab /
 *   枢密 activeTab / 崇文 subView / 宗正 registryTab）；
 * - App 侧栏点击视图时发 { hall, view, token }，转成对应殿的 focusView/focusToken props，
 *   殿组件 useEffect 收到后切换子视图（复用既有 xuanzhengFocus 模式，零存档风险）。
 *
 * 司农寺的「道选择」是内容筛选器而非导航视图，不列入本表，仍留在殿内就地切换。
 */
import type { HallId } from '../core/types/game';

export interface HallViewDef {
  id: string;
  label: string;
}

/** 有导航级子视图的殿。未列出的殿（home/chengwen/huangchengsi/yuqin/zongmiao/dasinong）侧栏不展开第三层。 */
export const HALL_VIEWS: Partial<Record<HallId, HallViewDef[]>> = {
  xuanzheng: [
    { id: 'memorials', label: '面议军国' },
    { id: 'debate', label: '常朝廷议' },
    { id: 'activeConvening', label: '诏开廷议' },
    { id: 'grandCourt', label: '大朝会·岁计' },
    { id: 'impeachments', label: '刑狱·三法司' },
    { id: 'offices', label: '三省六部' },
    { id: 'ministries', label: '六部堂上' },
    { id: 'vacancies', label: '铨政·缺阙台' },
    { id: 'archive', label: '已批卷宗' },
  ],
  zichen: [
    { id: 'memorials', label: '内廷批折' },
    { id: 'cases', label: '核查事务' },
    { id: 'winds', label: '派系风闻' },
    { id: 'summon', label: '单独召见' },
    { id: 'audience', label: '宣召面圣' },
    { id: 'letter', label: '先帝遗诏' },
    { id: 'eunuchs', label: '内廷宦官' },
  ],
  shumi: [
    { id: 'war', label: '作战·舆图' },
    { id: 'affairs', label: '军务·禁军' },
    { id: 'diplomacy', label: '邦交·盟约' },
  ],
  wenhua: [
    { id: 'rites', label: '科举与起居注' },
    { id: 'wenjiao', label: '刊书修史兴学' },
    { id: 'ritual', label: '礼乐典仪' },
    { id: 'starchives', label: '辅臣录' },
    { id: 'shame', label: '佞臣录' },
    { id: 'sanshi', label: '三公优礼' },
    { id: 'daizhi', label: '待制录' },
  ],
  zongzheng: [
    { id: 'tree', label: '宗室谱牒' },
    { id: 'deceased', label: '已故皇嗣' },
    { id: 'external', label: '外戚另册' },
  ],
};

/** 侧栏点视图的跳转载荷；token 保证重复点同一视图也能触发 useEffect。 */
export interface HallViewFocus {
  hall: HallId;
  view: string;
  token: number;
}
