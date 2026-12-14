import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScenarioPhase } from '../components/TutorialScenarioModal';
import { SCENARIO_SEASONS } from '../core/data/tutorialScenario';
import { NewDynastyConfig } from '../core/engine/initGame';
import { createScenarioDemoState, ensureScenarioGrandCourt } from '../core/engine/scenarioDemo';
import { advanceSeason } from '../core/engine/simulation';
import { GameState, HallId } from '../core/types/game';

interface ScenarioBaseline {
  resolved: number;
  qa: number;
  personnelQa: number;
  audits: number;
  resolvedCourt: boolean;
}

const TOUR_HALL_SET: HallId[] = ['zongzheng', 'wenhua', 'yuqin', 'zongmiao', 'huangchengsi'];

/** 问铨政的朝班问答键：新档为「人员键:personnel」，旧档回退为裸题号。 */
function isPersonnelQaKey(key: string): boolean {
  return key === 'personnel' || key.endsWith(':personnel');
}

/** 演练操作进度快照：用引擎里真正随操作变化的计数判定「玩家真的操作了」 */
function snapshotScenarioProgress(s: GameState | null): ScenarioBaseline {
  const askedIds = s?.grandCourt?.askedIds ?? [];
  return {
    resolved: s ? s.memorials.filter((m) => m.resolved).length : 0,
    // courtQa 是大朝会开局预生成的全量答案库，恒定不变；真正记录玩家发问的是 askedIds。
    qa: askedIds.length,
    personnelQa: askedIds.filter(isPersonnelQaKey).length,
    audits: s ? s.investigations.length + Object.keys(s.summons ?? {}).length : 0,
    resolvedCourt: s?.grandCourt?.resolved === true,
  };
}

interface UseScenarioDirectorParams {
  state: GameState | null;
  setState: React.Dispatch<React.SetStateAction<GameState | null>>;
  onStartFreshGame: (config: NewDynastyConfig, scenarioDoneFlag: boolean) => void;
}

/**
 * 东宫习政演练导演层 Hook：
 * 集中管理演练档生命周期、阶段机（prologue→edict→operate→result→commentary→epilogue）、
 * 真实操作基线检测以及强引导宫殿门禁。
 */
export function useScenarioDirector({
  state,
  setState,
  onStartFreshGame,
}: UseScenarioDirectorParams) {
  const [scenarioConfig, setScenarioConfig] = useState<NewDynastyConfig | null>(null);
  const [scenarioSeasonIdx, setScenarioSeasonIdx] = useState(0);
  const [scenarioPhase, setScenarioPhase] = useState<ScenarioPhase>('prologue');
  const [scenarioDone, setScenarioDone] = useState(false);
  const scenarioBaselineRef = useRef<ScenarioBaseline | null>(null);

  const resetScenario = useCallback(() => {
    setScenarioConfig(null);
    setScenarioSeasonIdx(0);
    setScenarioPhase('prologue');
    setScenarioDone(false);
    scenarioBaselineRef.current = null;
  }, []);

  /** 启动演练档（演练态由 saveSystem 的 scenarioActive 总闸保证不落盘） */
  const startScenario = useCallback(
    (config: NewDynastyConfig) => {
      const demo = createScenarioDemoState(config);
      setScenarioConfig(config);
      setScenarioSeasonIdx(0);
      setScenarioPhase('prologue');
      setScenarioDone(false);
      scenarioBaselineRef.current = null;
      setState(demo);
    },
    [setState]
  );

  /** 剧本结束（完成或跳过）：销毁演练档，重建正式档（全新 rngSeed），完成则写已习政标记 */
  const finishScenario = useCallback(
    (skipped: boolean) => {
      const config = scenarioConfig;
      setScenarioConfig(null);
      scenarioBaselineRef.current = null;
      setState(null);
      if (config) onStartFreshGame(config, !skipped);
    },
    [scenarioConfig, setState, onStartFreshGame]
  );

  /** 静待型：真实推进一季演练档，观果取真实结果 */
  const waitScenarioAdvance = useCallback(() => {
    if (!state) return;
    const next = advanceSeason(state);
    // 春→夏会清空大朝会；第 5/10 季仍要公问裁决，演练档即时补回（派生种子，零 RNG 漂移）
    ensureScenarioGrandCourt(next);
    setState({ ...next, toastMessage: null });
    setScenarioDone(true);
    setScenarioPhase('result');
  }, [state, setState]);

  /** 导演层阶段推进：edict→operate（记基线）→result→commentary→下一季 edict→…→epilogue */
  const advanceScenarioPhase = useCallback(() => {
    if (scenarioPhase === 'prologue') {
      setScenarioPhase('edict');
      return;
    }
    if (scenarioPhase === 'edict') {
      scenarioBaselineRef.current = snapshotScenarioProgress(state);
      setScenarioDone(false);
      setScenarioPhase('operate');
      return;
    }
    if (scenarioPhase === 'operate') {
      setScenarioPhase('result');
      return;
    }
    if (scenarioPhase === 'result') {
      setScenarioPhase('commentary');
      return;
    }
    if (scenarioPhase === 'commentary') {
      if (scenarioSeasonIdx < SCENARIO_SEASONS.length - 1) {
        setScenarioSeasonIdx((i) => i + 1);
        setScenarioPhase('edict');
      } else {
        setScenarioPhase('epilogue');
      }
    }
  }, [scenarioPhase, scenarioSeasonIdx, state]);

  /** 浏览型「复命」即回禀：同时推进到观果，避免 done=true 却卡在操作阶段 */
  const reportScenarioDone = useCallback(() => {
    setScenarioDone(true);
    setScenarioPhase('result');
  }, []);

  /** 演练强引导门禁：越界则给都知提示并拦截，返回是否放行 */
  const scenarioHallGuard = useCallback(
    (hall: HallId): boolean => {
      if (!scenarioConfig || scenarioPhase !== 'operate') return true;
      const season = SCENARIO_SEASONS[scenarioSeasonIdx];
      if (!season) return true;
      const allowed =
        season.goal.kind === 'tourHalls'
          ? hall === 'home' || TOUR_HALL_SET.includes(hall)
          : hall === season.goal.hall;
      if (allowed) return true;
      setState((prev) =>
        prev
          ? {
              ...prev,
              toastMessage: `都知躬身：「陛下，本季课业在${season.goal.hallName ?? '此殿'}，容臣引驾前往。」`,
            }
          : prev
      );
      return false;
    },
    [scenarioConfig, scenarioPhase, scenarioSeasonIdx, setState]
  );

  // 演练态操作阶段，检测真实引擎回调是否完成本季目标
  useEffect(() => {
    if (!scenarioConfig || scenarioPhase !== 'operate' || scenarioDone || !state) return;
    const season = SCENARIO_SEASONS[scenarioSeasonIdx];
    const base = scenarioBaselineRef.current;
    if (!season || !base) return;

    const now = snapshotScenarioProgress(state);
    let completed = false;
    switch (season.goal.kind) {
      case 'resolveMemorial':
        completed = now.resolved > base.resolved;
        break;
      case 'askAudit':
        completed = now.audits > base.audits;
        break;
      case 'courtQuestion':
        // 第 5 季指定「问铨政」：必须真的问过 personnel 题，任意发问不算。
        completed = now.personnelQa > base.personnelQa;
        break;
      case 'courtDecision':
        completed = now.resolvedCourt && now.qa > base.qa;
        break;
      default:
        completed = false;
    }
    if (completed) setScenarioDone(true);
  }, [state, scenarioConfig, scenarioPhase, scenarioDone, scenarioSeasonIdx]);

  return {
    scenarioConfig,
    isScenarioActive: Boolean(scenarioConfig),
    scenarioSeasonIdx,
    scenarioPhase,
    scenarioDone,
    startScenario,
    finishScenario,
    resetScenario,
    waitScenarioAdvance,
    advanceScenarioPhase,
    reportScenarioDone,
    scenarioHallGuard,
  };
}
