/**
 * 殿阁二级视图注册表（页面层 UI 元数据，不入 GameState、不消费 RNG）。
 *
 * 作为左侧居中悬浮二级菜单（HallSubNav）的唯一真相源：
 * - id 与各殿组件内部子视图 state 的取值一致（宣政 subView / 紫宸 subTab /
 *   枢密 activeTab / 崇文 subView / 宗正 registryTab）；
 * - icon 与各殿页签图标保持一致；
 * - App 左侧二级悬浮菜单点击视图时更新 activeHallSubViews 并下发 focusView/focusToken，
 *   殿组件 useEffect 收到后切换子视图（零存档风险）。
 *
 * 司农寺的「道选择」是内容筛选器而非导航视图，不列入本表，仍留在殿内就地切换。
 */
import {
  Archive,
  BookOpen,
  Building2,
  Crown,
  Eye,
  FileText,
  Gavel,
  GitBranch,
  GraduationCap,
  Handshake,
  Landmark,
  Library,
  Megaphone,
  MessageSquare,
  Scroll,
  ScrollText,
  Search,
  Send,
  Shield,
  Swords,
  UserCheck,
  UserPlus,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { HallId } from '../core/types/game';

export interface HallViewDef {
  id: string;
  label: string;
  icon: LucideIcon;
}

/** 有导航级二级视图的殿。未列出的殿（home/chengwen/huangchengsi/yuqin/zongmiao/dasinong）不显示左侧二级悬浮菜单。 */
export const HALL_VIEWS: Partial<Record<HallId, HallViewDef[]>> = {
  xuanzheng: [
    { id: 'memorials', label: '面议军国', icon: ScrollText },
    { id: 'debate', label: '常朝廷议', icon: MessageSquare },
    { id: 'activeConvening', label: '诏开廷议', icon: Megaphone },
    { id: 'grandCourt', label: '大朝会·岁计', icon: Landmark },
    { id: 'offices', label: '朝班诸司', icon: Users },
    { id: 'ministries', label: '部寺岁务', icon: Building2 },
    { id: 'impeachments', label: '刑狱·会审', icon: Gavel },
    { id: 'vacancies', label: '铨政·缺阙台', icon: UserPlus },
    { id: 'archive', label: '已批卷宗', icon: Archive },
  ],
  zichen: [
    { id: 'memorials', label: '内廷批折', icon: ScrollText },
    { id: 'cases', label: '核查事务', icon: Search },
    { id: 'winds', label: '派系风闻', icon: Eye },
    { id: 'summon', label: '单独召见', icon: UserCheck },
    { id: 'confidants', label: '心腹近臣', icon: Crown },
    { id: 'audience', label: '宣召面圣', icon: Send },
    { id: 'letter', label: '先帝遗诏', icon: FileText },
    { id: 'eunuchs', label: '内廷宦官', icon: Shield },
  ],
  shumi: [
    { id: 'war', label: '作战·调度', icon: Swords },
    { id: 'affairs', label: '军务·禁军', icon: Shield },
    { id: 'diplomacy', label: '邦交·盟约', icon: Handshake },
  ],
  wenhua: [
    { id: 'rites', label: '科举取士', icon: GraduationCap },
    { id: 'chronicle', label: '起居注', icon: ScrollText },
    { id: 'hanlin', label: '翰林院官员名录', icon: Users },
    { id: 'wenjiao', label: '刊书修史兴学', icon: BookOpen },
    { id: 'ritual', label: '礼乐典仪', icon: Landmark },
    { id: 'starchives', label: '辅臣录', icon: Scroll },
    { id: 'shame', label: '佞臣录', icon: Library },
    { id: 'sanshi', label: '三公优礼', icon: Crown },
    { id: 'honorary', label: '散官荣养录', icon: Crown },
    { id: 'daizhi', label: '待制录', icon: UserRound },
  ],
  zongzheng: [
    { id: 'tree', label: '宗室谱牒', icon: GitBranch },
    { id: 'branch', label: '宗支另册', icon: Users },
    { id: 'deceased', label: '已故皇嗣', icon: ScrollText },
    { id: 'external', label: '外戚另册', icon: Users },
  ],
};

/** 左侧二级悬浮菜单点击视图的跳转载荷；token 保证重复点同一视图也能触发 useEffect。 */
export interface HallViewFocus {
  hall: HallId;
  view: string;
  token: number;
}
