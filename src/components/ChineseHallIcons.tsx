import React from 'react';
import { HallId } from '../core/types/game';

export interface ChineseEmblemProps {
  className?: string;
}

/**
 * 九州舆图 · 手卷山河舆图（卷轴木轴 + 宋画三叠山川 + 曲水方印）
 */
export const MapEmblem: React.FC<ChineseEmblemProps> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    {/* 左右玉轴与轴头 */}
    <rect x="2.5" y="6.5" width="3" height="19" rx="1" fill="currentColor" fillOpacity="0.18" />
    <path d="M4 4.5 V6.5 M4 25.5 V27.5" strokeWidth="1.4" />
    <rect x="26.5" y="6.5" width="3" height="19" rx="1" fill="currentColor" fillOpacity="0.18" />
    <path d="M28 4.5 V6.5 M28 25.5 V27.5" strokeWidth="1.4" />
    {/* 展卷画心与双线装裱 */}
    <rect x="5.5" y="7.5" width="21" height="17" fill="currentColor" fillOpacity="0.08" />
    <path d="M5.5 9.8 H26.5 M5.5 22.2 H26.5" strokeWidth="0.75" strokeOpacity="0.65" />
    {/* 宋画青绿三叠峰峦 */}
    <path
      d="M7.5 19.5 L11.5 13.5 L14.8 17.5 L18.5 11.8 L22.5 17.8 L24.5 15.8"
      fill="currentColor"
      fillOpacity="0.14"
    />
    {/* 曲水江河 */}
    <path d="M8 20.6 Q13 18.8 16.5 20.4 T24.5 19.8" strokeWidth="0.9" />
    {/* 左上角云气与方印 */}
    <path d="M8 12.2 C9.2 11.2 10.8 11.5 11.6 12.2" strokeWidth="0.8" />
    <rect x="21.5" y="11" width="3" height="3" strokeWidth="0.85" fill="currentColor" fillOpacity="0.22" />
  </svg>
);

/**
 * 大内宫城 · 重檐歇山宫阙（鸱吻脊饰 + 飞檐翘角 + 斗拱朱门 + 三层须弥石阶）
 */
export const HomeEmblem: React.FC<ChineseEmblemProps> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    {/* 正脊与两端鸱吻 */}
    <path d="M11 6 H21 M11 6 L10 4.5 M21 6 L22 4.5 M16 4.2 V6" strokeWidth="1.15" />
    {/* 上层重檐飞檐 */}
    <path
      d="M6.5 11.5 C10 10.5 12 8.2 13 6 H19 C20 8.2 22 10.5 25.5 11.5 Z"
      fill="currentColor"
      fillOpacity="0.18"
    />
    {/* 殿额与上檐柱 */}
    <path d="M10.5 11.5 V14.5 M21.5 11.5 V14.5 M14 12.2 H18" strokeWidth="1" />
    {/* 下层大飞檐 */}
    <path
      d="M3.5 17.5 C7.5 16.6 9.5 15.2 10.5 14.5 H21.5 C22.5 15.2 24.5 16.6 28.5 17.5 Z"
      fill="currentColor"
      fillOpacity="0.16"
    />
    {/* 殿身四柱与中央拱门 */}
    <path d="M7.5 17.5 V24.5 M11.5 17.5 V24.5 M20.5 17.5 V24.5 M24.5 17.5 V24.5" />
    <path d="M14 24.5 V20.5 A2 2 0 0 1 18 20.5 V24.5" fill="currentColor" fillOpacity="0.22" />
    {/* 须弥座台基石阶 */}
    <path d="M4.5 24.5 H27.5 M3 27 H29 M13.5 24.5 V27 M18.5 24.5 V27" />
  </svg>
);

/**
 * 宣政殿 · 御屏朝笏正衙（重檐华盖 + 九曲御屏 + 双朝笏圭璋）
 */
export const XuanzhengEmblem: React.FC<ChineseEmblemProps> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    {/* 殿顶华盖飞檐与如意宝顶 */}
    <path d="M16 3.5 L17.4 5.5 H14.6 Z" fill="currentColor" fillOpacity="0.3" />
    <path d="M5 10.2 C9.5 9.2 12.5 7.2 16 5.5 C19.5 7.2 22.5 9.2 27 10.2" strokeWidth="1.35" />
    <path d="M7.5 10.2 H24.5" strokeWidth="0.9" />
    {/* 中央五扇九曲御屏 */}
    <path
      d="M9.5 24.5 V13.5 L12.5 12.2 V24.5 M12.5 12.2 L16 11.2 L19.5 12.2 V24.5 M19.5 12.2 L22.5 13.5 V24.5"
      fill="currentColor"
      fillOpacity="0.12"
    />
    {/* 屏心日轮云纹 */}
    <circle cx="16" cy="16.2" r="2.1" strokeWidth="0.95" fill="currentColor" fillOpacity="0.22" />
    <path d="M13.8 20.5 C14.8 19.6 17.2 19.6 18.2 20.5" strokeWidth="0.85" />
    {/* 左右臣僚象牙朝笏 */}
    <path d="M5.5 24.5 L6.3 14.5 L7.7 13.5 L8.3 24.5" strokeWidth="1" fill="currentColor" fillOpacity="0.16" />
    <path d="M26.5 24.5 L25.7 14.5 L24.3 13.5 L23.7 24.5" strokeWidth="1" fill="currentColor" fillOpacity="0.16" />
    {/* 丹墀底座 */}
    <path d="M4 24.8 H28 M6 27.2 H26" />
  </svg>
);

/**
 * 紫宸殿 · 折本奏疏与朱笔玉玺（折本奏折 + 斜置狼毫御笔 + 方钮玉玺）
 */
export const ZichenEmblem: React.FC<ChineseEmblemProps> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    {/* 展开的四折奏折 */}
    <path
      d="M4.5 9 L9.5 7 V24.5 L4.5 26.5 Z M9.5 7 L15 9 V26.5 L9.5 24.5 Z M15 9 L20.5 7 V24.5 L15 26.5 Z"
      fill="currentColor"
      fillOpacity="0.12"
    />
    {/* 竖行奏折朱丝栏字迹 */}
    <path d="M7 11 V22 M12.2 10.5 V21.5 M17.8 10.5 V18.5" strokeWidth="0.85" strokeOpacity="0.8" />
    {/* 折头云纹装帧 */}
    <path d="M11 10 H13.5 M6 11 H8" strokeWidth="0.75" />
    {/* 右侧斜置御笔（竹杆与笔锋） */}
    <path d="M27.5 6.5 L21.2 17.5" strokeWidth="1.6" />
    <path d="M21.2 17.5 L19.6 20.6 L22.2 18.6 Z" fill="currentColor" fillOpacity="0.45" strokeWidth="0.9" />
    <path d="M26.2 8.8 L27.6 9.6" strokeWidth="0.9" />
    {/* 右下方钮玉玺 */}
    <rect x="22" y="21.5" width="6" height="5" fill="currentColor" fillOpacity="0.22" />
    <path d="M23.6 21.5 C23.6 19.6 26.4 19.6 26.4 21.5" strokeWidth="1.05" />
    <path d="M23.5 24 H26.5" strokeWidth="0.8" />
  </svg>
);

/**
 * 枢密院 · 双画戟与虎符兵盾（交叉方天画戟 + 红缨流苏 + 云纹虎符盾）
 */
export const ShumiEmblem: React.FC<ChineseEmblemProps> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    {/* 交叉双画戟长杆与戟尖 */}
    <path d="M6.5 27.5 L24 5.5 M25.5 27.5 L8 5.5" strokeWidth="1.25" />
    <path d="M24 5.5 L25.8 3.6 L24.6 7.4" strokeWidth="1.1" />
    <path d="M8 5.5 L6.2 3.6 L7.4 7.4" strokeWidth="1.1" />
    {/* 画戟月牙小枝与流苏 */}
    <path d="M21.5 8.5 C24.8 8.2 26.5 10.2 25.2 12.6" strokeWidth="1.1" />
    <path d="M10.5 8.5 C7.2 8.2 5.5 10.2 6.8 12.6" strokeWidth="1.1" />
    {/* 中央古中式云头六角兵符盾 */}
    <path
      d="M16 9.2 L22 12 V19 C22 22.8 19.2 25.4 16 26.8 C12.8 25.4 10 22.8 10 19 V12 Z"
      fill="currentColor"
      fillOpacity="0.2"
    />
    {/* 盾面内框与中式虎纹/回纹芯 */}
    <path d="M16 11.4 L19.8 13.2 V18.6 C19.8 21.1 18 23 16 24.1 C14 23 12.2 21.1 12.2 18.6 V13.2 Z" strokeWidth="0.85" />
    <path d="M14 15.2 H18 M16 14 V21.2 M14.2 18.2 H17.8" strokeWidth="1.05" />
  </svg>
);

/**
 * 司农寺 · 方孔古钱与嘉禾稻穗（外圆内方铜钱 + 两侧弧形嘉禾 + 盘长结）
 */
export const DasinongEmblem: React.FC<ChineseEmblemProps> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    {/* 中央外圆内方开元通宝古钱 */}
    <circle cx="16" cy="14" r="6.8" fill="currentColor" fillOpacity="0.14" />
    <circle cx="16" cy="14" r="5.1" strokeWidth="0.75" strokeOpacity="0.7" />
    <rect x="13.8" y="11.8" width="4.4" height="4.4" fill="currentColor" fillOpacity="0.16" />
    {/* 钱面四向星点铭文 */}
    <path d="M16 9.6 V10.6 M16 17.4 V18.4 M11.6 14 H12.6 M19.4 14 H20.4" strokeWidth="1" />
    {/* 左侧环抱嘉禾稻穗 */}
    <path d="M14.5 26.5 C8.5 24.5 5 19.5 5.2 12.5 C5.3 9.5 6.8 7 8.5 5.5" strokeWidth="1.1" />
    <path d="M6.4 18 L4 16.5 M5.5 14.2 L3.4 12.6 M6.2 10.6 L4.6 8.8 M7.4 16 L9.4 15 M7 12.2 L9 11.4" strokeWidth="0.95" />
    {/* 右侧环抱嘉禾稻穗 */}
    <path d="M17.5 26.5 C23.5 24.5 27 19.5 26.8 12.5 C26.7 9.5 25.2 7 23.5 5.5" strokeWidth="1.1" />
    <path d="M25.6 18 L28 16.5 M26.5 14.2 L28.6 12.6 M25.8 10.6 L27.4 8.8 M24.6 16 L22.6 15 M25 12.2 L23 11.4" strokeWidth="0.95" />
    {/* 底部交叉穗结 */}
    <path d="M13 27.5 L16 24.8 L19 27.5" strokeWidth="1.1" />
    <circle cx="16" cy="24.8" r="1.1" fill="currentColor" />
  </svg>
);

/**
 * 澄闻殿 · 八瓣菱花青铜明镜（宋式菱花铜镜 + 莲瓣铭带 + 权衡镜座）
 */
export const ChengwenEmblem: React.FC<ChineseEmblemProps> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.15"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    {/* 八瓣菱花镜缘（呼应参考纹饰八角团花） */}
    <path
      d="M16 4.2 C18 4.2 19.2 5.4 20.2 6.8 C21.8 6.4 23.4 7.4 23.6 9.2 C25.2 10 26.2 11.4 25.8 13.2 C26.8 14.8 26.2 16.8 24.8 17.8 C25 19.6 23.8 21.2 22 21.4 C21.2 22.8 19.6 23.6 17.8 23.2 C16.8 24.2 15.2 24.2 14.2 23.2 C12.4 23.6 10.8 22.8 10 21.4 C8.2 21.2 7 19.6 7.2 17.8 C5.8 16.8 5.2 14.8 6.2 13.2 C5.8 11.4 6.8 10 8.4 9.2 C8.6 7.4 10.2 6.4 11.8 6.8 C12.8 5.4 14 4.2 16 4.2 Z"
      fill="currentColor"
      fillOpacity="0.14"
    />
    {/* 镜面同心圆与四向明镜星纹 */}
    <circle cx="16" cy="14" r="6.2" strokeWidth="0.9" />
    <circle cx="16" cy="14" r="2.3" fill="currentColor" fillOpacity="0.28" />
    <path d="M16 8.8 V10.6 M16 17.4 V19.2 M10.8 14 H12.6 M19.4 14 H21.2" strokeWidth="0.9" />
    {/* 镜台托架与古权衡底座 */}
    <path d="M11.5 23.6 L9.5 27.5 H22.5 L20.5 23.6" strokeWidth="1.2" />
    <path d="M7.5 27.5 H24.5" strokeWidth="1.3" />
    <path d="M16 23.5 V27.5" strokeWidth="0.95" />
  </svg>
);

/**
 * 皇城司 · 云头御赐腰牌与六角宫灯（如意云头令牌 + 宫灯暗纹 + 盘长流苏）
 */
export const HuangchengsiEmblem: React.FC<ChineseEmblemProps> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    {/* 顶部提环与如意云头牌首 */}
    <circle cx="16" cy="4.2" r="1.4" strokeWidth="1.1" />
    <path
      d="M11.5 8 C11.5 6.4 13.5 5.6 16 5.6 C18.5 5.6 20.5 6.4 20.5 8 L22.5 9.6 V21.8 C22.5 23.4 20.8 24.4 16 25 C11.2 24.4 9.5 23.4 9.5 21.8 V9.6 Z"
      fill="currentColor"
      fillOpacity="0.16"
    />
    {/* 牌面内回纹双廓 */}
    <path d="M11.6 10.6 H20.4 V21.2 C20.4 22.1 18.8 22.7 16 23.1 C13.2 22.7 11.6 22.1 11.6 21.2 Z" strokeWidth="0.85" />
    {/* 牌心明察之目与六角夜灯纹 */}
    <path d="M13 16 C14.3 14.3 17.7 14.3 19 16 C17.7 17.7 14.3 17.7 13 16 Z" fill="currentColor" fillOpacity="0.22" strokeWidth="0.95" />
    <circle cx="16" cy="16" r="1.1" fill="currentColor" />
    <path d="M16 12.2 V13.6 M16 18.4 V20.4" strokeWidth="0.85" />
    {/* 牌底盘长丝穗流苏 */}
    <path d="M16 25 V28.5 M14.2 26.2 L13.4 28.2 M17.8 26.2 L18.6 28.2" strokeWidth="1" />
  </svg>
);

/**
 * 宗正寺 · 宝相玉璧与宗室绶带（镂空玉璧 + 四方如意云瓣 + 垂缨绶带）
 */
export const ZongzhengEmblem: React.FC<ChineseEmblemProps> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.15"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    {/* 顶部如意云首挂耳 */}
    <path d="M12.5 7.2 C13.2 4.8 14.6 4 16 4 C17.4 4 18.8 4.8 19.5 7.2" strokeWidth="1.2" />
    <circle cx="16" cy="6.2" r="1" fill="currentColor" fillOpacity="0.4" />
    {/* 中央谷纹大玉璧 */}
    <circle cx="16" cy="15" r="7.8" fill="currentColor" fillOpacity="0.15" />
    <circle cx="16" cy="15" r="3.2" fill="none" strokeWidth="1.2" />
    {/* 璧面四向宝相卷云纹（参考团寿纹饰） */}
    <path d="M16 8.4 V10.6 M16 19.4 V21.6 M9.4 15 H11.6 M20.4 15 H22.6" strokeWidth="0.95" />
    <path d="M11.6 10.6 L13 12 M20.4 10.6 L19 12 M11.6 19.4 L13 18 M20.4 19.4 L19 18" strokeWidth="0.85" />
    {/* 左右盘云翼耳 */}
    <path d="M8.2 12.5 C5.6 12.5 5 15 6.8 16.5 C5.4 17.5 6.4 19.5 8.6 18.8" strokeWidth="1" />
    <path d="M23.8 12.5 C26.4 12.5 27 15 25.2 16.5 C26.6 17.5 25.6 19.5 23.4 18.8" strokeWidth="1" />
    {/* 底部双飘绶带与玉佩坠 */}
    <path d="M13.5 22.5 L10.8 27.6 M18.5 22.5 L21.2 27.6 M16 22.8 V28.2" strokeWidth="1.1" />
    <path d="M14.5 25.2 H17.5" strokeWidth="0.9" />
  </svg>
);

/**
 * 崇文殿 · 四眼线装典籍与文房青莲（线装古籍 + 缠枝莲瓣 + 书卷立轴）
 */
export const WenhuaEmblem: React.FC<ChineseEmblemProps> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    {/* 古籍厚册与线装书脊 */}
    <rect x="6.5" y="5.5" width="16.5" height="21" fill="currentColor" fillOpacity="0.14" />
    {/* 左侧四眼包背装订线 */}
    <path d="M10.2 5.5 V26.5" strokeWidth="0.95" />
    <path d="M6.5 9.5 H10.2 M6.5 13.8 H10.2 M6.5 18.2 H10.2 M6.5 22.5 H10.2" strokeWidth="0.95" />
    {/* 封面右上方题签 */}
    <rect x="17.2" y="8.2" width="3.6" height="9.2" fill="currentColor" fillOpacity="0.18" strokeWidth="0.85" />
    <path d="M19 10.2 V15.4" strokeWidth="0.8" />
    {/* 右下角书卷页边与缠枝文莲花苞 */}
    <path d="M23 8.2 H25.2 V24.5 H23" strokeWidth="0.95" />
    <path
      d="M14 23.2 C13.2 20.8 14.8 19.2 16 17.8 C17.2 19.2 18.8 20.8 18 23.2 Z"
      fill="currentColor"
      fillOpacity="0.24"
      strokeWidth="0.9"
    />
    <path d="M16 17.8 C14.2 19.6 12.2 20.4 11.8 22.4 M16 17.8 C17.8 19.6 19.8 20.4 20.2 22.4" strokeWidth="0.85" />
  </svg>
);

/**
 * 清宁殿 · 海棠花窗与宝相宫莲（中式海棠窗格 + 对称盛放宝相莲花）
 */
export const YuqinEmblem: React.FC<ChineseEmblemProps> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.15"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    {/* 四瓣海棠宫廷花窗外框 */}
    <path
      d="M16 4.5 C20.5 4.5 23 6.2 23 9 C25.8 9 27.5 11.5 27.5 16 C27.5 20.5 25.8 23 23 23 C23 25.8 20.5 27.5 16 27.5 C11.5 27.5 9 25.8 9 23 C6.2 23 4.5 20.5 4.5 16 C4.5 11.5 6.2 9 9 9 C9 6.2 11.5 4.5 16 4.5 Z"
      fill="currentColor"
      fillOpacity="0.1"
    />
    {/* 中央对称盛放宝相莲花（直接呼应青花缠枝莲纹参考） */}
    <path
      d="M16 9.5 C18 12.5 18.6 15.8 16 19.5 C13.4 15.8 14 12.5 16 9.5 Z"
      fill="currentColor"
      fillOpacity="0.28"
    />
    <path
      d="M15.6 19.2 C12.4 18.6 10.2 16 10.4 12.5 C12.8 13.4 14.5 15.6 15.6 19.2 Z"
      fill="currentColor"
      fillOpacity="0.18"
    />
    <path
      d="M16.4 19.2 C19.6 18.6 21.8 16 21.6 12.5 C19.2 13.4 17.5 15.6 16.4 19.2 Z"
      fill="currentColor"
      fillOpacity="0.18"
    />
    {/* 外层舒展莲瓣与缠枝卷叶底座 */}
    <path d="M13.2 20.2 C10.4 20.4 8.6 19.2 8.2 17.2 M18.8 20.2 C21.6 20.4 23.4 19.2 23.8 17.2" strokeWidth="1" />
    <path d="M12.5 22.5 C14.5 21.2 17.5 21.2 19.5 22.5 M16 20.2 V23.8" strokeWidth="1" />
  </svg>
);

/**
 * 崇元庙 · 双耳青铜三足礼鼎（双立耳 + 饕餮回纹鼎腹 + 三足 + 篆香祥烟）
 */
export const ZongmiaoEmblem: React.FC<ChineseEmblemProps> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    {/* 三缕对称升腾的篆香云烟 */}
    <path d="M16 9.8 C15 8 17 6.5 16 4.2" strokeWidth="1.05" />
    <path d="M12.2 10.4 C11.4 8.8 13 7.8 12.2 6.2" strokeWidth="0.9" strokeOpacity="0.85" />
    <path d="M19.8 10.4 C20.6 8.8 19 7.8 19.8 6.2" strokeWidth="0.9" strokeOpacity="0.85" />
    {/* 青铜礼鼎双立耳 */}
    <path d="M8.5 13 V9.6 C8.5 8.5 10.8 8.5 10.8 9.6 V13" strokeWidth="1.15" />
    <path d="M21.2 13 V9.6 C21.2 8.5 23.5 8.5 23.5 9.6 V13" strokeWidth="1.15" />
    {/* 鼎口沿与饱满鼎腹 */}
    <path d="M6.8 13 H25.2" strokeWidth="1.35" />
    <path
      d="M8 13 H24 V17.2 C24 20.8 20.6 23 16 23 C11.4 23 8 20.8 8 17.2 Z"
      fill="currentColor"
      fillOpacity="0.18"
    />
    {/* 鼎腹回纹与云雷纹饰带 */}
    <path d="M8.4 16 H23.6 M8.8 19 H23.2" strokeWidth="0.85" />
    <path d="M12 16 V19 M16 16 V19 M20 16 V19" strokeWidth="0.85" />
    {/* 稳重三足（左右兽蹄足 + 中立足） */}
    <path d="M10.4 22 L9 27.6 H11.2 M21.6 22 L23 27.6 H20.8 M16 23 V27.4" strokeWidth="1.25" />
  </svg>
);

export const CHINESE_HALL_ICONS: Record<HallId, React.ComponentType<ChineseEmblemProps>> = {
  home: HomeEmblem,
  xuanzheng: XuanzhengEmblem,
  zichen: ZichenEmblem,
  shumi: ShumiEmblem,
  dasinong: DasinongEmblem,
  chengwen: ChengwenEmblem,
  huangchengsi: HuangchengsiEmblem,
  zongzheng: ZongzhengEmblem,
  wenhua: WenhuaEmblem,
  yuqin: YuqinEmblem,
  zongmiao: ZongmiaoEmblem,
};
