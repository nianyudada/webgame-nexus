import React, { useEffect, useRef } from 'react';
import { TopBar3DController } from './topbar3dScene';

export interface TopBar3DProps {
  title: string;
  showPlaque: boolean;
  onWebGLFailed: () => void;
}

/**
 * 顶栏 3D 宫殿飞檐斗拱与竖向悬匾画布封装：
 * - WebGL 节点独立挂载并设为 pointer-events-none，零干扰 HUD 与页面点击交互
 * - 画布向下微伸 56px（飞檐望板止于顶栏下沿，垂匾余白区全透明），自然呈现宫殿竖匾垂出额枋之势
 * - 阿里妈妈东方大楷字体就绪后自动重绘匾心竖排泥金楷书贴图
 */
export const TopBar3D: React.FC<TopBar3DProps> = ({
  title,
  showPlaque,
  onWebGLFailed,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<TopBar3DController | null>(null);
  const initialRef = useRef({ title, showPlaque });
  const failedRef = useRef(onWebGLFailed);
  failedRef.current = onWebGLFailed;

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const controller = new TopBar3DController(
      mount,
      {
        title: initialRef.current.title,
        showPlaque: initialRef.current.showPlaque,
      },
      {
        onWebGLFailed: () => failedRef.current(),
      },
    );
    controllerRef.current = controller;

    let alive = true;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (alive) controllerRef.current?.refreshFonts();
      });
    }

    const onMouseMove = (e: MouseEvent) => {
      if (e.clientY > 220) {
        controllerRef.current?.setPointerParallax(0, 0);
        return;
      }
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = -(e.clientY / 220) * 2 + 1;
      controllerRef.current?.setPointerParallax(nx, ny);
    };
    const onMouseLeave = () => {
      controllerRef.current?.setPointerParallax(0, 0);
    };
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    document.addEventListener('mouseleave', onMouseLeave);

    return () => {
      alive = false;
      window.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseleave', onMouseLeave);
      controller.dispose();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    controllerRef.current?.updateOptions(title, showPlaque);
  }, [title, showPlaque]);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-x-0 top-0 h-[calc(100%+56px)] z-0 overflow-hidden"
    />
  );
};
