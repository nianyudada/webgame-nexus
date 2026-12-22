import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BACKGROUNDS } from '../core/data/portraits';
import { HallId } from '../core/types/game';
import hallZichenBg from '../assets/images/hall_zichen_1797927802950.jpg';
import hallDasinongBg from '../assets/images/hall_dasinong_1797927831891.jpg';
import hallWenhuaBg from '../assets/images/hall_wenhua_1797927805089.jpg';
import hallHuangchengsiBg from '../assets/images/hall_huangchengsi_1797927806680.jpg';
import hallYuqinBg from '../assets/images/hall_yuqin_1797927805623.jpg';
import hallZongmiaoBg from '../assets/images/hall_zongmiao_1797927806593.jpg';
import hallZongzhengBg from '../assets/images/hall_zongzheng_1797929031559.jpg';
import hallChengwenBg from '../assets/images/hall_chengwen_1797929034136.jpg';

interface HallBackdropProps {
  activeHall: HallId;
}

interface HallSceneConfig {
  image: string;
  /** 底图在宣纸层上的透显度（亮绢画略高，夜色暗画略低以保正文清晰） */
  imageOpacity: string;
  /** 贴合该殿气韵的宣纸柔光遮罩：四周透出画境，中轴柔和托底 */
  veilStyle: React.CSSProperties;
  /** 殿顶微弱气韵光晕 */
  auraStyle: React.CSSProperties;
}

const HALL_SCENES: Record<HallId, HallSceneConfig> = {
  home: {
    image: BACKGROUNDS.palace,
    imageOpacity: 'opacity-[0.14]',
    veilStyle: {
      background:
        'radial-gradient(ellipse 80% 72% at 50% 45%, rgba(244,239,227,0.72) 0%, rgba(244,239,227,0.34) 72%, rgba(232,222,202,0.52) 100%)',
    },
    auraStyle: {
      background:
        'radial-gradient(ellipse 90% 40% at 50% 0%, rgba(200,162,90,0.12) 0%, transparent 70%)',
    },
  },
  xuanzheng: {
    image: BACKGROUNDS.palace,
    imageOpacity: 'opacity-[0.34]',
    veilStyle: {
      background:
        'radial-gradient(ellipse 72% 70% at 50% 48%, rgba(244,239,227,0.62) 0%, rgba(244,239,227,0.22) 68%, rgba(235,225,204,0.36) 100%)',
    },
    auraStyle: {
      background:
        'radial-gradient(ellipse 85% 42% at 50% 0%, rgba(161,42,43,0.11) 0%, transparent 72%)',
    },
  },
  zichen: {
    image: hallZichenBg,
    imageOpacity: 'opacity-[0.34]',
    veilStyle: {
      background:
        'radial-gradient(ellipse 70% 70% at 50% 48%, rgba(244,239,227,0.64) 0%, rgba(244,239,227,0.22) 70%, rgba(232,220,198,0.34) 100%)',
    },
    auraStyle: {
      background:
        'radial-gradient(ellipse 85% 44% at 50% 0%, rgba(182,122,46,0.13) 0%, transparent 72%)',
    },
  },
  shumi: {
    image: BACKGROUNDS.frontier,
    imageOpacity: 'opacity-[0.33]',
    veilStyle: {
      background:
        'radial-gradient(ellipse 72% 70% at 50% 48%, rgba(241,237,228,0.65) 0%, rgba(241,237,228,0.24) 68%, rgba(226,219,205,0.38) 100%)',
    },
    auraStyle: {
      background:
        'radial-gradient(ellipse 85% 42% at 50% 0%, rgba(44,62,85,0.13) 0%, transparent 72%)',
    },
  },
  dasinong: {
    image: hallDasinongBg,
    imageOpacity: 'opacity-[0.42]',
    veilStyle: {
      background:
        'radial-gradient(ellipse 70% 68% at 50% 48%, rgba(245,240,228,0.60) 0%, rgba(245,240,228,0.18) 68%, rgba(235,225,202,0.30) 100%)',
    },
    auraStyle: {
      background:
        'radial-gradient(ellipse 85% 42% at 50% 0%, rgba(154,99,36,0.12) 0%, transparent 72%)',
    },
  },
  wenhua: {
    image: hallWenhuaBg,
    imageOpacity: 'opacity-[0.42]',
    veilStyle: {
      background:
        'radial-gradient(ellipse 70% 68% at 50% 48%, rgba(244,240,230,0.60) 0%, rgba(244,240,230,0.18) 68%, rgba(232,226,210,0.30) 100%)',
    },
    auraStyle: {
      background:
        'radial-gradient(ellipse 85% 42% at 50% 0%, rgba(42,91,78,0.11) 0%, transparent 72%)',
    },
  },
  huangchengsi: {
    image: hallHuangchengsiBg,
    imageOpacity: 'opacity-[0.28]',
    veilStyle: {
      background:
        'radial-gradient(ellipse 72% 72% at 50% 48%, rgba(241,237,229,0.68) 0%, rgba(241,237,229,0.28) 68%, rgba(224,218,208,0.42) 100%)',
    },
    auraStyle: {
      background:
        'radial-gradient(ellipse 85% 42% at 50% 0%, rgba(36,46,64,0.15) 0%, transparent 72%)',
    },
  },
  yuqin: {
    image: hallYuqinBg,
    imageOpacity: 'opacity-[0.42]',
    veilStyle: {
      background:
        'radial-gradient(ellipse 70% 68% at 50% 48%, rgba(246,241,233,0.60) 0%, rgba(246,241,233,0.18) 68%, rgba(236,225,212,0.30) 100%)',
    },
    auraStyle: {
      background:
        'radial-gradient(ellipse 85% 42% at 50% 0%, rgba(168,88,82,0.10) 0%, transparent 72%)',
    },
  },
  zongmiao: {
    image: hallZongmiaoBg,
    imageOpacity: 'opacity-[0.40]',
    veilStyle: {
      background:
        'radial-gradient(ellipse 70% 68% at 50% 48%, rgba(244,238,226,0.62) 0%, rgba(244,238,226,0.20) 68%, rgba(230,218,196,0.32) 100%)',
    },
    auraStyle: {
      background:
        'radial-gradient(ellipse 85% 42% at 50% 0%, rgba(142,102,48,0.14) 0%, transparent 72%)',
    },
  },
  chengwen: {
    image: hallChengwenBg,
    imageOpacity: 'opacity-[0.42]',
    veilStyle: {
      background:
        'radial-gradient(ellipse 70% 68% at 50% 48%, rgba(244,239,227,0.60) 0%, rgba(244,239,227,0.18) 68%, rgba(232,224,209,0.30) 100%)',
    },
    auraStyle: {
      background:
        'radial-gradient(ellipse 85% 42% at 50% 0%, rgba(56,74,88,0.11) 0%, transparent 72%)',
    },
  },
  zongzheng: {
    image: hallZongzhengBg,
    imageOpacity: 'opacity-[0.42]',
    veilStyle: {
      background:
        'radial-gradient(ellipse 70% 68% at 50% 48%, rgba(245,239,227,0.60) 0%, rgba(245,239,227,0.18) 68%, rgba(236,224,202,0.30) 100%)',
    },
    auraStyle: {
      background:
        'radial-gradient(ellipse 85% 42% at 50% 0%, rgba(161,42,43,0.10) 0%, transparent 72%)',
    },
  },
};

/**
 * 宫城十殿专属场景氛围底图层：
 * - 固定铺于视口底层（z-0），不拦指针事件；切换殿阁时平滑交叉淡入
 * - 每个殿阁拥有独立宋韵工笔界画底图与宣纸柔光遮罩，四周展露建筑山水氛围，中轴保证正文字迹清晰
 */
export const HallBackdrop: React.FC<HallBackdropProps> = ({ activeHall }) => {
  const scene = HALL_SCENES[activeHall] ?? HALL_SCENES.home;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden"
    >
      <AnimatePresence mode="sync">
        <motion.div
          key={activeHall}
          initial={{ opacity: 0, scale: 1.025 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="absolute inset-0"
        >
          <img
            src={scene.image}
            alt=""
            referrerPolicy="no-referrer"
            className={`w-full h-full object-cover object-center ${scene.imageOpacity}`}
          />

          {/* 宣纸柔光托底遮罩：保留四周画境层次，柔和托起中央卷册 */}
          <div className="absolute inset-0" style={scene.veilStyle} />
          {/* 殿阁顶部气韵微光 */}
          <div className="absolute inset-0" style={scene.auraStyle} />
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
