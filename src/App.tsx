import React, { useCallback, useEffect, useState } from 'react';
import { formatYear } from './utils/chrono';
import { HALL_META } from './data/staticData';
import { ActionContext, buildActionFeedback } from './engine/feedbackDiff';
import { createInitialGameState, NewDynastyConfig } from './engine/initGame';
import { AUTO_SLOT_ID, loadFromLocalSlot, saveToLocalSlot } from './engine/saveSystem';
import {
  advanceSeason,
  appointDaizhi,
  appointToOffice,
  askGrandCourtAction,
  bribeOfficial,
  chooseRoyalNameAction,
  closeWarCouncilAction,
  confrontAuditExchangeAction,
  conveneActiveDebateAction,
  decideWarCouncilAction,
  declareWarOnFaction,
  dispatchCountyInvestigation,
  dispatchDisasterInquiryAction,
  dispatchReinforcementAction,
  drillGuardAction,
  ensureAccessionMemorials,
  FinanceActionType,
  grantRemissionAction,
  guardRallyAction,
  intelligenceCommand,
  makePeaceWithFaction,
  markYuqinRulesSeen,
  openFrontierMarketAction,
  openRebellionCrisisAction,
  openRecoverWarCouncilAction,
  openWarCouncilAction,
  orderAudienceAction2,
  orderGreatWallSegmentAction,
  performCultureAction,
  performFinanceAction,
  performRoyalAction,
  performSacrificeAction,
  proposeSanshiPromotionAction,
  publishAuditExchangeAction,
  publishSummonExchangeAction,
  punishOfficial,
  PunishmentType,
  questionAuditAction,
  questionDebateOfficialAction,
  RecruitOptions,
  remitTaxAction,
  requestTransportAction,
  requestTuntianDeployAction,
  resolveCourtDebateAction,
  resolveGrandCourtAction,
  resolveHaremEventAction,
  resolveImpeachmentVerdict,
  resolveInvestigation,
  resolveMemorial,
  resolveNationalPolicyAction,
  RoyalActionType,
  sowDiscordAction,
  startImpeachmentAction,
  summonOfficial,
  transferGuardTroopsAction,
  upgradeIntelligence,
  WarScaleChoice,
  withdrawWarCouncilAction,
} from './engine/simulation';
import { getHallBadges, getPendingCount } from './engine/pendingTodos';
import { buildSeasonChecklist, CHECKLIST_IDS, isChecklistMandatory } from './engine/seasonChecklist';
import { longVacancyCount } from './engine/vacancyOverview';
import { tuituiOfficeLabel } from './engine/courtNominationSystem';
import { referMemorialToCouncil } from './engine/councilSystem';
import { SummonDialogueModal, SeasonSettlementModal } from './components/CeremonyModals';
import { DaoId, FactionId, GameState, HallId } from './types/game';
import { formatGrain, formatSilver } from './engine/economyScale';
import { playSound } from './utils/sound';
import { EndgameModal } from './components/EndgameModal';
import { AnnalsModal } from './components/AnnalsModal';
import { EventOutcomeModal, ToastStack } from './components/FeedbackOverlay';
import { recordAnnals } from './engine/annals';
import { OfficialDrawer } from './components/OfficialDrawer';
import { PersonageDrawer } from './components/PersonageDrawer';
import { CountyOfficialDrawer } from './components/CountyOfficialDrawer';
import { EmperorDrawer } from './components/EmperorDrawer';
import { SettingsModal, SettingsTab } from './components/SettingsModal';
import { TitleScreen } from './components/TitleScreen';
import { TutorialScenarioModal } from './components/TutorialScenarioModal';
import { SCENARIO_SEASONS } from './data/tutorialScenario';
import { TopBar } from './components/TopBar';
import { TodoPanel } from './components/TodoPanel';
import { NamingPopup } from './components/NamingPopup';
import { DasinongHall } from './components/halls/DasinongHall';
import { ShumiHall } from './components/halls/ShumiHall';
import { WenhuaHall } from './components/halls/WenhuaHall';
import { TutorialFlow, LegacyLetterModal, TourGuideBar, TourHallDialogue } from './components/TutorialFlow';
import { LETTER_SECTIONS, TOUR_HALL_ORDER } from './data/tutorialText';
import { XuanzhengHall } from './components/halls/XuanzhengHall';
import { YuqinHall } from './components/halls/YuqinHall';
import { ZichenHall } from './components/halls/ZichenHall';
import { ZongzhengHall } from './components/halls/ZongzhengHall';
import { HomeScreen } from './components/halls/HomeScreen';
import { ZongmiaoHall } from './components/halls/ZongmiaoHall';
import { ChengwenHall } from './components/halls/ChengwenHall';
import { HuangchengsiHall } from './components/halls/HuangchengsiHall';
import { issueMinistryOrderAction } from './engine/ministrySystem';
import {
  countMemos,
  deleteMemoEntry,
  makeMemoKey,
  MemoTarget,
  setMemoEntry,
} from './engine/memoNotes';
import { MemoBookModal } from './components/MemoBookModal';
import { MemoNoteEditor } from './components/MemoNoteEditor';
import { useFeedbackQueue } from './hooks/useFeedbackQueue';
import { useAutoSave } from './hooks/useAutoSave';
import { useScenarioDirector } from './hooks/useScenarioDirector';

const HALL_ORDER: HallId[] = [
  'home',
  'xuanzheng',
  'zichen',
  'shumi',
  'dasinong',
  'chengwen',
  'huangchengsi',
  'zongzheng',
  'wenhua',
  'yuqin',
  'zongmiao',
];

type SummonDialogPayload = {
  title: string;
  subtitle?: string;
  portrait?: string;
  dialogue: NonNullable<NonNullable<GameState['summons']>[string]['lastDialogue']>;
  extraLine?: string;
};

type XuanzhengFocusView = 'grandCourt' | 'debate' | 'impeachments' | 'vacancies' | null;

const MUTED_PREF_KEY = 'yuheng_muted_pref';

function readStoredMutedPref(): boolean {
  try {
    return window.localStorage.getItem(MUTED_PREF_KEY) === '1';
  } catch {
    return false;
  }
}

export default function App() {
  /** 启动时自动续上上次进度：页面被后台回收重载后不再退回标题页 */
  const [state, setState] = useState<GameState | null>(() => loadFromLocalSlot(AUTO_SLOT_ID)?.state ?? null);
  /** 标题页与跨局共享的静音偏好 */
  const [globalMuted, setGlobalMuted] = useState<boolean>(() => readStoredMutedPref());

  const [settingsModalTab, setSettingsModalTab] = useState<SettingsTab | null>(null);
  const [showTodos, setShowTodos] = useState(false);
  const [showAnnals, setShowAnnals] = useState(false);
  const [showLetter, setShowLetter] = useState(false);
  /** 御览备忘：纯 UI 辅助层，不入任何引擎判定 */
  const [showMemoBook, setShowMemoBook] = useState(false);
  const [memoTarget, setMemoTarget] = useState<MemoTarget | null>(null);
  /** 巡殿引导：当前殿都知禀报弹窗是否开启（只读演示，不入殿） */
  const [tourDialogOpen, setTourDialogOpen] = useState(false);

  /** 卷宗抽屉状态（官职/官员互斥，避免双抽屉叠层） */
  const [inspectingOfficeId, setInspectingOfficeId] = useState<string | null>(null);
  const [inspectingOfficialId, setInspectingOfficialId] = useState<string | null>(null);
  const [inspectingCountyId, setInspectingCountyId] = useState<string | null>(null);
  const [inspectingPersonageId, setInspectingPersonageId] = useState<string | null>(null);
  const [showEmperorArchive, setShowEmperorArchive] = useState(false);

  /** 召见/述职奏对弹窗（上问—回奏逐条展示） */
  const [summonDialog, setSummonDialog] = useState<SummonDialogPayload | null>(null);
  /** 跳转宣政殿对应子视图 */
  const [xuanzhengFocus, setXuanzhengFocus] = useState<{ view: XuanzhengFocusView; token: number }>({
    view: null,
    token: 0,
  });
  /** 换季结算确认框：保存"已算出但未提交"的下一状态，取消则直接丢弃 */
  const [pendingSeason, setPendingSeason] = useState<GameState | null>(null);
  /** 是否由大朝会内发起廷议：裁决后需返回大朝会 */
  const [debateFromGrandCourt, setDebateFromGrandCourt] = useState(false);

  const {
    toasts,
    activeModal,
    setActiveModal,
    pushToast,
    dismissToast,
    clearAllFeedback,
  } = useFeedbackQueue();

  const { stateRef, persistAuto } = useAutoSave(state, pushToast);

  /** 互斥打开官职或官员卷宗，防止两个 OfficialDrawer 同时堆叠 */
  const openOfficeDrawer = useCallback((oid: string) => {
    setInspectingOfficialId(null);
    setInspectingOfficeId(oid);
  }, []);

  const openOfficialDrawer = useCallback((offId: string) => {
    setInspectingOfficeId(null);
    setInspectingOfficialId(offId);
  }, []);

  const closeOfficialDrawers = useCallback(() => {
    setInspectingOfficeId(null);
    setInspectingOfficialId(null);
  }, []);

  /** 切档/新开/回标题时统一清空所有浮层与卷宗抽屉，防止残留旧档 ID */
  const closeAllOverlays = useCallback(() => {
    setInspectingOfficeId(null);
    setInspectingOfficialId(null);
    setInspectingCountyId(null);
    setInspectingPersonageId(null);
    setShowEmperorArchive(false);
    setSummonDialog(null);
    setShowTodos(false);
    setShowAnnals(false);
    setShowLetter(false);
    setShowMemoBook(false);
    setMemoTarget(null);
    setTourDialogOpen(false);
  }, []);

  const navigateToHall = useCallback((hall: HallId) => {
    setState((prev) => (prev ? { ...prev, activeHall: hall } : prev));
  }, []);

  const startFreshGame = useCallback(
    (config: NewDynastyConfig, scenarioDoneFlag: boolean) => {
      const fresh = createInitialGameState(config);
      fresh.settings = {
        ...fresh.settings,
        muted: globalMuted,
      };
      fresh.tutorial = {
        ...(fresh.tutorial ?? {
          stage: 'entry',
          eunuchName: '王谨',
          letterReadIds: [],
          letterArchived: false,
          letterSkipped: false,
        }),
        scenarioDone: scenarioDoneFlag,
        scenarioActive: false,
      };
      persistAuto(fresh, true);
      playSound('chime', fresh.settings.muted);
      setState(fresh);
    },
    [persistAuto, globalMuted]
  );

  const effectiveMuted = state ? state.settings.muted : globalMuted;

  const handleToggleMute = useCallback(() => {
    const nextMuted = !effectiveMuted;
    setGlobalMuted(nextMuted);
    try {
      window.localStorage.setItem(MUTED_PREF_KEY, nextMuted ? '1' : '0');
    } catch {
      /* 隐私模式忽略 */
    }
    if (!nextMuted) {
      playSound('chime', false);
    }
    setState((prev) =>
      prev ? { ...prev, settings: { ...prev.settings, muted: nextMuted } } : prev
    );
  }, [effectiveMuted]);

  const handleToggleHideNoDoubt = useCallback((value: boolean) => {
    setState((prev) =>
      prev ? { ...prev, settings: { ...prev.settings, hideNoDoubtSummon: value } } : prev
    );
  }, []);

  const {
    isScenarioActive,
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
  } = useScenarioDirector({
    state,
    setState,
    onStartFreshGame: startFreshGame,
  });

  /** 御览备忘：点条目角标打开速记浮笺 */
  const openMemo = useCallback((target: MemoTarget) => {
    setShowMemoBook(false);
    setMemoTarget(target);
  }, []);

  /**
   * 御览备忘写入：只改 GameState.memo 这一棵孤立手账。
   * 刻意不经过 applyTransition / resolveMemorial，故不会触发反馈层的"政令未行"误报，
   * 也不改任何压力值、结局评分或季次推进；setState 变化由既有 300ms 防抖自动落盘。
   */
  const saveMemo = useCallback((key: string, text: string, label: string) => {
    setState((prev) => (prev ? setMemoEntry(prev, key, text, label) : prev));
  }, []);

  const removeMemo = useCallback((key: string) => {
    setState((prev) => (prev ? deleteMemoEntry(prev, key) : prev));
  }, []);

  const openNewMiscMemo = useCallback(() => {
    setShowMemoBook(false);
    setMemoTarget({ key: makeMemoKey('misc', `note_${Date.now()}`), label: '', category: 'misc' });
  }, []);

  /** 备忘册「前往」：只开卷宗/切殿，不改游戏状态 */
  const jumpToMemo = useCallback(
    (target: MemoTarget) => {
      const id = target.key.slice(target.key.indexOf(':') + 1);
      setShowMemoBook(false);
      switch (target.category) {
        case 'official':
          openOfficialDrawer(id);
          break;
        case 'personage':
          setInspectingPersonageId(id);
          break;
        case 'emperor':
          setShowEmperorArchive(true);
          break;
        case 'county':
          setInspectingCountyId(id);
          break;
        case 'faction':
          navigateToHall('zichen');
          break;
        default:
          break;
      }
    },
    [openOfficialDrawer, navigateToHall]
  );

  const handleStartNew = (config: NewDynastyConfig, withScenario: boolean) => {
    clearAllFeedback();
    closeAllOverlays();
    setPendingSeason(null);
    setDebateFromGrandCourt(false);
    if (withScenario) {
      startScenario(config);
      return;
    }
    resetScenario();
    startFreshGame(config, false);
  };

  /** 更新新手引导进度并存档 */
  const updateTutorial = (patch: Partial<NonNullable<GameState['tutorial']>>) => {
    setState((prev) => {
      if (!prev) return prev;
      const next: GameState = {
        ...prev,
        tutorial: {
          stage: 'done',
          eunuchName: '王谨',
          letterReadIds: [],
          letterArchived: false,
          letterSkipped: false,
          ...(prev.tutorial ?? {}),
          ...patch,
        },
      };
      saveToLocalSlot(AUTO_SLOT_ID, next);
      return next;
    });
  };

  /** 返回标题页：当前进度已自动落盘，可从标题页续档或另启新朝 */
  const handleReturnToTitle = () => {
    persistAuto(stateRef.current, true);
    clearAllFeedback();
    closeAllOverlays();
    resetScenario();
    setPendingSeason(null);
    setDebateFromGrandCourt(false);
    setState(null);
  };

  const handleLoadState = (loaded: GameState) => {
    clearAllFeedback();
    closeAllOverlays();
    resetScenario();
    setPendingSeason(null);
    setDebateFromGrandCourt(false);
    playSound('page', loaded.settings.muted);
    setState({ ...loaded, toastMessage: null });
    pushToast({
      id: `fb_load_${Date.now()}`,
      mode: 'toast',
      severity: 'info',
      stamp: '档册载入',
      title: '已载入历史存档',
      summary: `${loaded.emperor.dynastyName} · ${loaded.emperor.eraName}${formatYear(loaded.year)}${loaded.season}（第${loaded.turn}季）`,
      highlights: [],
      deltas: [],
    });
  };

  const applyTransition = (
    prev: GameState,
    next: GameState,
    context: ActionContext,
    sound: 'seal' | 'page' | 'drum' | 'chime' | 'alert' = 'seal',
    autoSave = false
  ) => {
    const feedback = buildActionFeedback(prev, next, context);
    const cleanNext: GameState = { ...next, toastMessage: null };

    const effectiveSound =
      feedback?.mode === 'modal' && feedback.severity === 'danger'
        ? 'alert'
        : feedback?.mode === 'modal' && feedback.severity === 'success'
        ? 'chime'
        : sound;
    playSound(effectiveSound, cleanNext.settings.muted);

    if (autoSave) {
      persistAuto(cleanNext, true);
    }
    setState(cleanNext);

    if (cleanNext.phase === 'ENDGAME') {
      clearAllFeedback();
      return;
    }

    if (feedback) {
      if (feedback.mode === 'modal') {
        setActiveModal(feedback);
      } else {
        pushToast(feedback);
      }
    }
  };

  /** 展示召见奏对弹窗（紫宸殿与官员卷宗共用） */
  const openSummonDialogue = (nextState: GameState, officialId: string) => {
    const off = nextState.officials[officialId];
    const rec = nextState.summons?.[officialId];
    if (off && rec?.lastDialogue?.length) {
      setSummonDialog({
        title: off.name,
        subtitle: `${off.officeLabel} · 第${nextState.turn}季召见`,
        dialogue: rec.lastDialogue,
        extraLine: `掌握度：已召${rec.count}次 · 吏治/兵略/声望/野心以区间示人，不露确数。`,
      });
    }
  };

  /** 展示承文殿述职问对弹窗 */
  const openAuditDialogue = (nextState: GameState, auditId: string) => {
    const audit = nextState.currentAudits?.find((a) => a.id === auditId);
    if (audit?.dialogue?.length) {
      setSummonDialog({
        title: audit.officialName,
        subtitle: `${audit.officeLabel} · ${audit.daoName} · 第${nextState.turn}季述职问对`,
        dialogue: audit.dialogue,
      });
    }
  };

  // 登基首朝三事：引导结束后预置到宣政殿待批（幂等，由 handled 标记保证只生成一次）
  useEffect(() => {
    if (!state || state.phase !== 'PLAYING') return;
    if (state.tutorial?.scenarioActive) return;
    if (state.accessionFirstCourtHandled) return;
    if ((state.tutorial?.stage ?? 'done') !== 'done') return;
    const next = ensureAccessionMemorials(state);
    if (next !== state) {
      saveToLocalSlot(AUTO_SLOT_ID, next);
      setState({ ...next, toastMessage: null });
    }
  }, [state?.accessionFirstCourtHandled, state?.tutorial?.stage, state?.phase]);

  // 皇城司急报已读：进殿即把当前所有急报中最高的 turn 作为已读线
  useEffect(() => {
    if (!state || state.activeHall !== 'huangchengsi') return;
    if (state.tutorial?.scenarioActive) return;
    const urgentTurns = (state.intelligence?.surveillanceLog ?? [])
      .filter((l) => l.urgent)
      .map((l) => l.turn);
    if (urgentTurns.length === 0) return;
    const maxUrgentTurn = Math.max(...urgentTurns);
    if ((state.intelligence?.lastReadUrgentTurn ?? -1) >= maxUrgentTurn) return;
    const next = {
      ...state,
      intelligence: { ...state.intelligence!, lastReadUrgentTurn: maxUrgentTurn },
    };
    saveToLocalSlot(AUTO_SLOT_ID, next);
    setState({ ...next, toastMessage: state.toastMessage });
  }, [state?.activeHall, state?.turn, state?.intelligence?.surveillanceLog?.length]);

  if (!state) {
    return (
      <>
        <TitleScreen
          onStartNew={handleStartNew}
          onLoadState={handleLoadState}
          onOpenSettings={(tab = 'general') => setSettingsModalTab(tab)}
        />
        {settingsModalTab && (
          <SettingsModal
            currentState={null}
            initialTab={settingsModalTab}
            muted={effectiveMuted}
            onToggleMute={handleToggleMute}
            onLoadState={handleLoadState}
            onClose={() => setSettingsModalTab(null)}
          />
        )}
      </>
    );
  }

  // 演练态：真实游戏画面已由 state 渲染，此处叠加导演层浮条/弹窗
  const scenarioModal = isScenarioActive ? (
    <TutorialScenarioModal
      seasonIdx={scenarioSeasonIdx}
      phase={scenarioPhase}
      done={scenarioDone}
      onAdvancePhase={advanceScenarioPhase}
      onWaitAdvance={waitScenarioAdvance}
      onReportDone={reportScenarioDone}
      onGoHall={(hall) => navigateToHall(hall as HallId)}
      checklistNote={
        SCENARIO_SEASONS[scenarioSeasonIdx]?.goal.kind === 'readChecklist'
          ? buildSeasonChecklist(state).map((it) => ({
              label: it.label,
              tone: it.tone,
              current: it.current,
              forecast: it.forecast,
            }))
          : undefined
      }
      onFinish={finishScenario}
    />
  ) : null;

  if (state.phase === 'ENDGAME') {
    return (
      <EndgameModal
        state={{ ...state, autoRecordAnnals: state.autoRecordAnnals }}
        onRecordAnnals={(shouldRecord) => {
          if (shouldRecord) recordAnnals(state);
        }}
        onRestart={() => {
          clearAllFeedback();
          closeAllOverlays();
          setState(null);
        }}
      />
    );
  }

  const hallBadges = getHallBadges(state);
  const pendingCount = getPendingCount(state);
  const longVacancies = longVacancyCount(state);
  const activeDisasterCount = Object.values(state.daos).filter((d) => d.disaster && !d.disasterRelieved).length;

  const getHallCountText = (id: HallId): string => {
    const badge = hallBadges[id];
    if (badge) return `（${badge}）`;
    if (id === 'dasinong' && activeDisasterCount > 0) return `（灾${activeDisasterCount}）`;
    return '';
  };

  /** 统一召见处理（紫宸殿 & 官员卷宗共用） */
  const handleSummonOfficial = (
    offId: string,
    questions?: Parameters<typeof summonOfficial>[2]
  ) => {
    const next = summonOfficial(state, offId, questions);
    openSummonDialogue(next, offId);
    applyTransition(state, next, { kind: 'summon' }, 'page');
  };

  /** 统一弹劾处理（官员卷宗用） */
  const handleImpeachOfficial = (offId: string) => {
    const next = startImpeachmentAction(state, offId, 'manual');
    applyTransition(state, next, { kind: 'royal', actionKey: 'impeach_official' }, 'drum');
    setXuanzhengFocus({ view: 'impeachments', token: Date.now() });
    navigateToHall('xuanzheng');
  };

  /** 点"进入下一季"只预演结算，不直接提交；统一结算框确认后才换季 */
  const handleAdvance = () => {
    if (isScenarioActive) return;
    const next = advanceSeason(state);
    setPendingSeason(next);
  };

  const confirmSeason = () => {
    if (!pendingSeason) return;
    // 都知条陈双保险：前三年且未习政者须逐项读毕方可换季
    if (isChecklistMandatory(state)) {
      const cur = state.tutorial?.seasonChecklist;
      const readIds = cur?.turn === state.turn ? cur!.readIds : [];
      if (!CHECKLIST_IDS.every((id) => readIds.includes(id))) return;
    }
    const next = pendingSeason;
    setPendingSeason(null);
    applyTransition(
      state,
      next,
      { kind: 'advance_season' },
      next.phase === 'ENDGAME' ? 'chime' : 'drum',
      true
    );
    if (
      next.season === '春' &&
      next.grandCourt &&
      !next.grandCourt.resolved &&
      (next.tutorial?.stage ?? 'done') === 'done'
    ) {
      setXuanzhengFocus({ view: 'grandCourt', token: Date.now() });
      navigateToHall('xuanzheng');
    }
  };

  /** 荐举折内「发起廷推商议」：带该折开 act_02，并切到宣政殿廷议视图 */
  const conveneTuituiFromMemorial = (memorialId: string) => {
    const mem = state.memorials.find((m) => m.id === memorialId);
    if (!mem?.targetOfficeId) return;
    const next = conveneActiveDebateAction(state, 'act_02', {
      officeId: mem.targetOfficeId,
      officeLabel: tuituiOfficeLabel(state, mem.targetOfficeId),
      memorialId: mem.id,
      recommendedNames: mem.nominees?.map((n) => n.candidateName).join('、') || mem.candidate?.name || '',
    });
    applyTransition(state, next, { kind: 'royal', actionKey: 'convene_active_debate' }, 'drum');
    navigateToHall('xuanzheng');
    setXuanzhengFocus({ view: 'debate', token: Date.now() });
  };

  /** 巡殿步进（底部浮条与当前殿禀报弹窗共用） */
  const advanceTourStep = () => {
    setTourDialogOpen(false);
    const idx = state.tutorial?.tourIndex ?? 0;
    if (idx >= TOUR_HALL_ORDER.length - 1) {
      updateTutorial({ stage: 'finale', tourIndex: TOUR_HALL_ORDER.length });
    } else {
      updateTutorial({ tourIndex: idx + 1 });
    }
  };

  const hasOfficialDrawer =
    Boolean(inspectingOfficeId) ||
    Boolean(inspectingOfficialId && state.officials[inspectingOfficialId]);

  return (
    <div className="min-h-screen paper-texture flex flex-col">
      <TopBar
        state={state}
        pendingCount={pendingCount}
        onAdvanceSeason={handleAdvance}
        onOpenSettings={() => setSettingsModalTab('general')}
        onOpenTodos={() => setShowTodos(true)}
        onOpenMemoBook={() => setShowMemoBook(true)}
        memoCount={countMemos(state)}
      />

      {/* Mobile compact telemetry strip */}
      <div className="md:hidden px-3 py-1.5 bg-[var(--color-paper-muted)] border-b border-[rgba(31,28,24,0.1)] text-[11px] font-mono tabular-nums text-[var(--color-ink-soft)] flex flex-wrap gap-x-3 gap-y-0.5">
        <span>第{state.turn}季</span>
        <span>国库 {formatSilver(state.treasury)}</span>
        <span>仓廪 {formatGrain(state.grain)}</span>
      </div>

      {/* Ten Palace Halls Navigation Strip */}
      <nav
        aria-label="宫城十殿"
        className="bg-[var(--color-paper-muted)]/75 border-b border-[rgba(31,28,24,0.12)] px-4 lg:px-6 overflow-x-auto"
      >
        <div className="max-w-7xl mx-auto flex items-center gap-1">
          {HALL_ORDER.map((hid) => {
            const active = state.activeHall === hid;
            return (
              <button
                key={hid}
                type="button"
                className={`relative px-4 py-3 text-sm font-serif font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[var(--color-cinnabar)] text-[var(--color-cinnabar)] bg-[var(--color-paper-bright)]/60'
                    : 'border-transparent text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]'
                }`}
                onClick={() => {
                  // 巡殿引导期间不实际入殿：任何导航都回到宫城，提示先听都知禀报
                  if (state.tutorial?.stage === 'tour') {
                    setState((prev) =>
                      prev
                        ? {
                            ...prev,
                            activeHall: 'home',
                            toastMessage: '都知躬身：「陛下，巡殿未毕，请随臣看宫城图中高亮之殿。」',
                          }
                        : prev
                    );
                    return;
                  }
                  if (!scenarioHallGuard(hid)) return;
                  playSound('page', state.settings.muted);
                  navigateToHall(hid);
                }}
              >
                {HALL_META[hid].name}
                <span className="text-xs font-sans font-normal text-[var(--color-cinnabar)]">
                  {getHallCountText(hid)}
                </span>
                {/* 铨政久缺红点：≥6季空缺时于宣政殿角标常亮，点击直达「铨政·缺阙台」 */}
                {hid === 'xuanzheng' && longVacancies > 0 && (
                  <span
                    role="button"
                    tabIndex={0}
                    title={`${longVacancies} 个官位悬缺逾六季，点击查铨政缺阙台`}
                    onClick={(e) => {
                      e.stopPropagation();
                      playSound('page', state.settings.muted);
                      setXuanzhengFocus({ view: 'vacancies', token: Date.now() });
                      navigateToHall('xuanzheng');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.stopPropagation();
                        setXuanzhengFocus({ view: 'vacancies', token: Date.now() });
                        navigateToHall('xuanzheng');
                      }
                    }}
                    className="absolute top-1 right-1 min-w-[16px] h-4 px-1 flex items-center justify-center text-[10px] font-bold text-white bg-[var(--color-cinnabar)] rounded-full hover:brightness-110 cursor-pointer"
                  >
                    {longVacancies}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Main Hall Viewport */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 lg:px-6 py-6">
        {state.activeHall === 'home' && (
          <HomeScreen
            state={state}
            tourTarget={
              state.tutorial?.stage === 'tour'
                ? (TOUR_HALL_ORDER[state.tutorial?.tourIndex ?? 0] as HallId)
                : null
            }
            onTourHallClick={(hall) => {
              if (state.tutorial?.stage !== 'tour') return;
              if (hall !== TOUR_HALL_ORDER[state.tutorial?.tourIndex ?? 0]) {
                setState((prev) =>
                  prev
                    ? {
                        ...prev,
                        toastMessage: `都知躬身：「陛下，先随臣看${
                          HALL_META[TOUR_HALL_ORDER[prev.tutorial?.tourIndex ?? 0] as HallId]?.name ?? '此殿'
                        }。」`,
                      }
                    : prev
                );
                return;
              }
              playSound('page', state.settings.muted);
              setTourDialogOpen(true);
            }}
            onGoHall={(hall) => {
              if (!scenarioHallGuard(hall)) return;
              playSound('page', state.settings.muted);
              navigateToHall(hall);
            }}
          />
        )}

        {state.activeHall === 'zongmiao' && (
          <ZongmiaoHall
            state={state}
            onSacrifice={(tier) =>
              applyTransition(
                state,
                performSacrificeAction(state, tier),
                { kind: 'royal', actionKey: `temple_sacrifice_${tier ?? '中祭'}` },
                'chime'
              )
            }
            onOpenFullAnnals={() => setShowAnnals(true)}
          />
        )}

        {state.activeHall === 'xuanzheng' && (
          <XuanzhengHall
            state={state}
            onResolveMemorial={(memId, choiceId, amount) =>
              applyTransition(
                state,
                resolveMemorial(state, memId, choiceId, amount),
                { kind: 'memorial', memorialId: memId, choiceId },
                'seal'
              )
            }
            onInspectOffice={openOfficeDrawer}
            onInspectOfficial={openOfficialDrawer}
            onInspectPersonage={(pid) => setInspectingPersonageId(pid)}
            onInspectCounty={(cid) => setInspectingCountyId(cid)}
            onInspectEmperor={() => setShowEmperorArchive(true)}
            onIssueMinistryOrder={(mid) =>
              applyTransition(
                state,
                issueMinistryOrderAction(state, mid),
                { kind: 'royal', actionKey: 'ministry_order' },
                'drum'
              )
            }
            onRemitTax={(taxId) =>
              applyTransition(state, remitTaxAction(state, taxId), { kind: 'memorial', actionKey: 'remit_tax' }, 'seal')
            }
            onGrantRemission={(daoId, seasons, reason) =>
              applyTransition(
                state,
                grantRemissionAction(state, daoId, seasons, reason),
                { kind: 'finance', daoId, actionKey: 'remission' },
                'seal'
              )
            }
            onQuestionDebate={(officialId) => {
              setState(questionDebateOfficialAction(state, officialId));
            }}
            onConveneActiveDebate={(eventId, target, plan) => {
              const next = conveneActiveDebateAction(state, eventId, target, plan);
              applyTransition(state, next, { kind: 'royal', actionKey: 'convene_active_debate' }, 'drum');
            }}
            onConveneTuituiFromMemorial={conveneTuituiFromMemorial}
            onResolveDebate={(choiceId) => {
              const next = resolveCourtDebateAction(state, choiceId as 'approve_full' | 'approve_reduced' | 'reject');
              applyTransition(state, next, { kind: 'royal', actionKey: 'resolve_debate' }, 'seal');
              if (debateFromGrandCourt && next.grandCourt) {
                setDebateFromGrandCourt(false);
                setXuanzhengFocus({ view: 'grandCourt', token: Date.now() });
              }
            }}
            onAskGrandCourt={(key, questionId) => setState(askGrandCourtAction(state, key, questionId))}
            onReturnToGrandCourt={() => {
              setDebateFromGrandCourt(false);
              setXuanzhengFocus({ view: 'grandCourt', token: Date.now() });
            }}
            onResolveGrandCourt={(choiceId) => {
              const next = resolveGrandCourtAction(state, choiceId);
              applyTransition(state, next, { kind: 'royal', actionKey: `court_${choiceId}` }, 'drum', true);
              if (choiceId === 'debate_it' && next.courtDebate && !next.courtDebate.resolved) {
                setDebateFromGrandCourt(true);
                setXuanzhengFocus({ view: 'debate', token: Date.now() });
              }
            }}
            onResolveNationalPolicy={(choice) => {
              const next = resolveNationalPolicyAction(state, choice);
              applyTransition(state, next, { kind: 'royal', actionKey: 'national_policy' }, 'drum', true);
            }}
            onResolveImpeachmentVerdict={(caseId, choiceId) => {
              const next = resolveImpeachmentVerdict(state, caseId, choiceId);
              applyTransition(state, next, { kind: 'memorial', actionKey: `impeach_${choiceId}` }, 'seal');
            }}
            focusSubView={xuanzhengFocus.view}
            focusToken={xuanzhengFocus.token}
          />
        )}

        {state.activeHall === 'chengwen' && (
          <ChengwenHall
            state={state}
            onQuestionAudit={(auditId, questions) => {
              const next = questionAuditAction(state, auditId, questions);
              openAuditDialogue(next, auditId);
              applyTransition(state, next, { kind: 'summon', actionKey: 'audit_question' }, 'page');
            }}
            onInspectCounty={(cid) => setInspectingCountyId(cid)}
            onInspectOfficial={openOfficialDrawer}
            onInspectPersonage={(pid) => setInspectingPersonageId(pid)}
            onPublishExchange={(auditId, index) => {
              const next = publishAuditExchangeAction(state, auditId, index);
              applyTransition(state, next, { kind: 'summon', actionKey: 'audit_publish' }, 'seal');
              openAuditDialogue(next, auditId);
            }}
            onConfrontExchange={(auditId, index, targetName) => {
              const next = confrontAuditExchangeAction(state, auditId, index, targetName);
              applyTransition(state, next, { kind: 'summon', actionKey: 'audit_confront' }, 'page');
              openAuditDialogue(next, auditId);
            }}
            onInvestigateCounty={(countyId, method) => {
              const county = state.counties[countyId];
              applyTransition(
                state,
                dispatchCountyInvestigation(state, countyId, method),
                { kind: 'dispatch_investigation', actionKey: method, daoId: county?.daoId as DaoId | undefined },
                'page'
              );
            }}
          />
        )}

        {state.activeHall === 'huangchengsi' && (
          <HuangchengsiHall
            state={state}
            onDisasterInquiry={(daoId, method) =>
              applyTransition(
                state,
                dispatchDisasterInquiryAction(state, daoId, method),
                { kind: 'dispatch_investigation', actionKey: `disaster_inquiry_${method}`, daoId },
                'page',
                true
              )
            }
            onUpgradeIntel={() =>
              applyTransition(state, upgradeIntelligence(state), { kind: 'finance', actionKey: 'upgrade_intel' }, 'chime', true)
            }
            onIntelCommand={(cmd, targetId) =>
              applyTransition(
                state,
                intelligenceCommand(state, cmd, targetId),
                { kind: 'dispatch_investigation', actionKey: cmd },
                'page',
                true
              )
            }
            onBribeOfficial={(offId) =>
              applyTransition(state, bribeOfficial(state, offId), { kind: 'royal', actionKey: 'bribe_official' }, 'chime', true)
            }
            onInspectOffice={openOfficeDrawer}
            onInspectOfficial={openOfficialDrawer}
          />
        )}

        {state.activeHall === 'zichen' && (
          <ZichenHall
            state={state}
            onResolveInvestigation={(caseId, action) =>
              applyTransition(
                state,
                resolveInvestigation(state, caseId, action),
                { kind: 'investigation', actionKey: action },
                'seal'
              )
            }
            onSummonOfficial={handleSummonOfficial}
            onReferCouncil={(memId) =>
              applyTransition(state, referMemorialToCouncil(state, memId), { kind: 'memorial' }, 'seal')
            }
            onConveneTuitui={conveneTuituiFromMemorial}
            onOrderAudience={(payload) =>
              applyTransition(state, orderAudienceAction2(state, payload), { kind: 'royal' }, 'seal', true)
            }
            onInspectOffice={openOfficeDrawer}
            onInspectOfficial={openOfficialDrawer}
            onInspectPersonage={(pid) => setInspectingPersonageId(pid)}
            onInspectCounty={(cid) => setInspectingCountyId(cid)}
            onInspectEmperor={() => setShowEmperorArchive(true)}
            onOpenMemo={openMemo}
            onToggleHideNoDoubt={handleToggleHideNoDoubt}
            onPublishSummonExchange={(officialId, index) => {
              const next = publishSummonExchangeAction(state, officialId, index);
              applyTransition(state, next, { kind: 'summon', actionKey: 'zichen_publish' }, 'seal');
              openSummonDialogue(next, officialId);
            }}
            onResolveMemorial={(memId, choiceId, amount) =>
              applyTransition(
                state,
                resolveMemorial(state, memId, choiceId, amount),
                { kind: 'memorial', memorialId: memId, choiceId },
                'seal'
              )
            }
          />
        )}

        {state.activeHall === 'zongzheng' && (
          <ZongzhengHall
            state={state}
            onRoyalAction={(action: RoyalActionType, targetId?: string, extraFaction?: FactionId) =>
              applyTransition(
                state,
                performRoyalAction(state, action, targetId, extraFaction),
                { kind: 'royal', actionKey: action },
                'chime'
              )
            }
            onInspectOffice={openOfficeDrawer}
            onInspectPersonage={(pid) => setInspectingPersonageId(pid)}
            onInspectEmperor={() => setShowEmperorArchive(true)}
          />
        )}

        {state.activeHall === 'shumi' && (
          <ShumiHall
            state={state}
            onInspectOffice={openOfficeDrawer}
            onInspectOfficial={openOfficialDrawer}
            onOpenMemo={openMemo}
            onOpenWarCouncil={(zoneId, sourceDaoId, armySource, purpose) =>
              applyTransition(
                state,
                openWarCouncilAction(state, zoneId, sourceDaoId, armySource, purpose),
                { kind: 'royal' },
                'chime'
              )
            }
            onDeclareWar={(factionId) =>
              applyTransition(state, declareWarOnFaction(state, factionId), { kind: 'royal' }, 'chime')
            }
            onMakePeace={(factionId) =>
              applyTransition(state, makePeaceWithFaction(state, factionId), { kind: 'royal' }, 'chime')
            }
            onRecruit={(daoId, source, count) =>
              applyTransition(
                state,
                performFinanceAction(state, 'recruit', daoId, { source, count }),
                { kind: 'finance', actionKey: 'recruit', daoId },
                'seal'
              )
            }
            onOpenRecoverCouncil={(pfId, sourceDaoId) =>
              applyTransition(
                state,
                openRecoverWarCouncilAction(state, pfId, sourceDaoId),
                { kind: 'royal' },
                'chime'
              )
            }
            onDrillGuard={() =>
              applyTransition(state, drillGuardAction(state), { kind: 'campaign' }, 'drum')
            }
            onTransferGuard={(toGuard) =>
              applyTransition(state, transferGuardTroopsAction(state, toGuard), { kind: 'campaign' }, 'drum')
            }
            onRequestTuntianDeploy={(fromDaoId, toDaoId, troops, seasons) =>
              applyTransition(
                state,
                requestTuntianDeployAction(state, fromDaoId, toDaoId, troops, seasons),
                { kind: 'royal' },
                'chime'
              )
            }
            onDispatchReinforcement={(siegeId, fromDaoId) =>
              applyTransition(
                state,
                dispatchReinforcementAction(state, siegeId, fromDaoId),
                { kind: 'campaign' },
                'drum'
              )
            }
            onOrderGreatWallSegment={(segmentId) =>
              applyTransition(
                state,
                orderGreatWallSegmentAction(state, segmentId),
                { kind: 'royal' },
                'chime'
              )
            }
            onOpenRebellionCrisis={() =>
              applyTransition(state, openRebellionCrisisAction(state), { kind: 'royal' }, 'chime')
            }
            onGuardRally={(pfId) =>
              applyTransition(state, guardRallyAction(state, pfId), { kind: 'campaign' }, 'drum')
            }
            onDecideWar={(scaleId, customTroops, useEdict, includeSupervisor, siegeStrategy) =>
              applyTransition(
                state,
                decideWarCouncilAction(
                  state,
                  scaleId as WarScaleChoice,
                  customTroops,
                  useEdict,
                  includeSupervisor,
                  siegeStrategy
                ),
                { kind: 'campaign', daoId: state.warCouncil?.sourceDaoId },
                'drum'
              )
            }
            onWithdrawWar={() =>
              applyTransition(state, withdrawWarCouncilAction(state), { kind: 'royal' }, 'chime')
            }
            onCloseWarCouncil={() => {
              setState(closeWarCouncilAction(state));
            }}
            onOpenMarket={(fid) =>
              applyTransition(
                state,
                openFrontierMarketAction(state, fid),
                { kind: 'finance', actionKey: 'open_market' },
                'chime'
              )
            }
            onSowDiscord={(spend) =>
              applyTransition(
                state,
                sowDiscordAction(state, spend),
                { kind: 'finance', actionKey: 'sow_discord' },
                'chime'
              )
            }
            onGoHall={navigateToHall}
          />
        )}

        {state.activeHall === 'wenhua' && (
          <WenhuaHall
            state={state}
            onGoHall={navigateToHall}
            onCultureAction={(action, charChoice, promoteOfficialId, policyPatch) =>
              applyTransition(
                state,
                performCultureAction(state, action, charChoice, promoteOfficialId, policyPatch),
                { kind: 'culture', actionKey: action },
                'chime'
              )
            }
            onInspectOffice={openOfficeDrawer}
            onInspectOfficial={openOfficialDrawer}
            onAppointDaizhi={(offId, oid) =>
              applyTransition(
                state,
                appointDaizhi(state, offId, oid),
                { kind: 'culture', actionKey: 'daizhi' },
                'chime'
              )
            }
          />
        )}

        {state.activeHall === 'dasinong' && (
          <DasinongHall
            state={state}
            onDisasterInquiry={(daoId, method) =>
              applyTransition(
                state,
                dispatchDisasterInquiryAction(state, daoId, method),
                { kind: 'dispatch_investigation', actionKey: `disaster_inquiry_${method}`, daoId },
                'page',
                true
              )
            }
            onFinanceAction={(action: FinanceActionType, daoId?: DaoId, recruitOptions?: RecruitOptions) =>
              applyTransition(
                state,
                performFinanceAction(state, action, daoId, recruitOptions),
                { kind: 'finance', actionKey: action, daoId },
                'seal'
              )
            }
            onRequestTransport={(daoId) =>
              applyTransition(
                state,
                requestTransportAction(state, daoId),
                { kind: 'memorial', actionKey: 'request_transport', daoId },
                'page'
              )
            }
            onInvestigateCounty={(countyId, method) => {
              const county = state.counties[countyId];
              applyTransition(
                state,
                dispatchCountyInvestigation(state, countyId, method),
                {
                  kind: 'dispatch_investigation',
                  actionKey: method,
                  daoId: county?.daoId as DaoId | undefined,
                },
                'page'
              );
            }}
            onInspectOffice={openOfficeDrawer}
          />
        )}

        {state.activeHall === 'yuqin' && (
          <YuqinHall
            state={state}
            onRoyalAction={(action, targetId) =>
              applyTransition(
                state,
                performRoyalAction(state, action, targetId),
                { kind: 'royal', actionKey: action },
                'page'
              )
            }
            onResolveHaremEvent={(eventId, choiceId) =>
              applyTransition(
                state,
                resolveHaremEventAction(state, eventId, choiceId),
                { kind: 'royal', actionKey: 'harem_event' },
                'seal',
                true
              )
            }
            onMarkRulesSeen={() => {
              const next = markYuqinRulesSeen(state);
              saveToLocalSlot(AUTO_SLOT_ID, next);
              setState(next);
            }}
            onInspectPersonage={(pid) => setInspectingPersonageId(pid)}
            onOpenEmperorArchive={() => setShowEmperorArchive(true)}
          />
        )}
      </main>

      {/* 统一官员/官职卷宗抽屉（互斥渲染，避免双抽屉叠层） */}
      {hasOfficialDrawer && (
        <OfficialDrawer
          state={state}
          officeId={inspectingOfficeId}
          officialId={inspectingOfficialId}
          onOpenMemo={openMemo}
          onClose={closeOfficialDrawers}
          onAppoint={(oid, candId, forceViolation) =>
            applyTransition(
              state,
              appointToOffice(state, oid, candId, forceViolation),
              { kind: 'appoint', forceViolation },
              'seal'
            )
          }
          onPunish={(offId, action: PunishmentType) =>
            applyTransition(
              state,
              punishOfficial(state, offId, action),
              { kind: 'punish', actionKey: action },
              'alert'
            )
          }
          onImpeach={handleImpeachOfficial}
          onSummon={(offId) => handleSummonOfficial(offId)}
          onProposeSanshi={(offId) =>
            applyTransition(
              state,
              proposeSanshiPromotionAction(state, offId),
              { kind: 'memorial' },
              'seal'
            )
          }
          onInspectOfficial={openOfficialDrawer}
        />
      )}

      {/* 县级官卷宗（知县/寨主/堡监押） */}
      {inspectingCountyId && state.counties[inspectingCountyId] && (
        <CountyOfficialDrawer
          state={state}
          countyId={inspectingCountyId}
          onOpenMemo={openMemo}
          onClose={() => setInspectingCountyId(null)}
          onInspectOfficial={openOfficialDrawer}
        />
      )}

      {/* 后妃/宗室个人档案卷宗 */}
      {inspectingPersonageId && (
        <PersonageDrawer
          state={state}
          personId={inspectingPersonageId}
          onOpenMemo={openMemo}
          onClose={() => setInspectingPersonageId(null)}
          onInspectOfficial={openOfficialDrawer}
          onInspectPersonage={(pid) => setInspectingPersonageId(pid)}
        />
      )}

      {/* 皇帝本纪卷宗 */}
      {showEmperorArchive && (
        <EmperorDrawer
          state={state}
          onOpenMemo={openMemo}
          onClose={() => setShowEmperorArchive(false)}
        />
      )}

      {/* 统一系统设置弹窗（音效与偏好 / 存档管理 / 版本历史） */}
      {settingsModalTab && (
        <SettingsModal
          currentState={state}
          initialTab={settingsModalTab}
          muted={effectiveMuted}
          onToggleMute={handleToggleMute}
          onToggleHideNoDoubt={handleToggleHideNoDoubt}
          onSaveAutoNow={() => persistAuto(state, true)}
          onOpenAnnals={() => setShowAnnals(true)}
          onLoadState={handleLoadState}
          onReturnToTitle={handleReturnToTitle}
          onClose={() => setSettingsModalTab(null)}
        />
      )}

      {/* 待办清单：顶栏铃铛入口 */}
      {showTodos && (
        <TodoPanel
          state={state}
          onClose={() => setShowTodos(false)}
          onGoHall={navigateToHall}
        />
      )}

      {/* 御览备忘：总册与速记浮笺，纯本地手记，不参与任何模拟判定 */}
      {showMemoBook && (
        <MemoBookModal
          state={state}
          onClose={() => setShowMemoBook(false)}
          onOpenMemo={openMemo}
          onNewMisc={openNewMiscMemo}
          onJump={jumpToMemo}
        />
      )}
      {memoTarget && (
        <MemoNoteEditor
          key={memoTarget.key}
          state={state}
          target={memoTarget}
          onSave={saveMemo}
          onDelete={removeMemo}
          onClose={() => setMemoTarget(null)}
        />
      )}

      {/* 太监报喜赐名：新生皇嗣诞生后弹出，钦定三名之一（引导阶段不弹） */}
      {!pendingSeason &&
        state.pendingRoyalNaming &&
        state.pendingRoyalNaming.length > 0 &&
        state.phase === 'PLAYING' &&
        (state.tutorial?.stage ?? 'done') === 'done' && (
          <NamingPopup
            state={state}
            entry={state.pendingRoyalNaming[0]}
            onChoose={(royalId, name) => {
              const next = chooseRoyalNameAction(state, royalId, name);
              applyTransition(state, next, { kind: 'royal', actionKey: `naming_${royalId}` }, 'chime', false);
            }}
          />
        )}

      {/* 季末统一结算框：确认后才真正换季（大朝会催请已并入本框，无独立弹窗） */}
      {pendingSeason && (
        <SeasonSettlementModal
          state={state}
          next={pendingSeason}
          onConfirm={confirmSeason}
          onCancel={() => setPendingSeason(null)}
          onNameRoyal={(royalId, name) => {
            setPendingSeason((prev) => (prev ? chooseRoyalNameAction(prev, royalId, name) : prev));
          }}
          nextGrandCourt={Boolean(
            pendingSeason.season === '春' &&
              pendingSeason.grandCourt &&
              !pendingSeason.grandCourt.resolved &&
              (pendingSeason.tutorial?.stage ?? 'done') === 'done'
          )}
          checklistMandatory={isChecklistMandatory(state)}
          checklistReadIds={
            state.tutorial?.seasonChecklist?.turn === state.turn ? state.tutorial!.seasonChecklist!.readIds : []
          }
          onToggleChecklist={(id) => {
            const cur = state.tutorial?.seasonChecklist;
            const readIds = cur?.turn === state.turn ? cur!.readIds : [];
            if (readIds.includes(id)) return;
            const nextState: GameState = {
              ...state,
              tutorial: {
                ...(state.tutorial ?? {
                  stage: 'done',
                  eunuchName: '王谨',
                  letterReadIds: [],
                  letterArchived: false,
                  letterSkipped: false,
                }),
                seasonChecklist: { turn: state.turn, readIds: [...readIds, id] },
              },
            };
            saveToLocalSlot(AUTO_SLOT_ID, nextState);
            setState(nextState);
          }}
          onGoHall={(hall) => {
            setPendingSeason(null);
            navigateToHall(hall);
          }}
        />
      )}

      {/* 召见/述职奏对弹窗 */}
      {summonDialog && (
        <SummonDialogueModal
          title={summonDialog.title}
          subtitle={summonDialog.subtitle}
          dialogue={summonDialog.dialogue}
          extraLine={summonDialog.extraLine}
          onClose={() => setSummonDialog(null)}
        />
      )}

      {/* 悬浮朱批轻提示（常规/小型数值变动） */}
      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      {/* 重大政事与季末朝报弹窗（重大/高影响数值变动） */}
      {activeModal && (
        <EventOutcomeModal feedback={activeModal} onClose={() => setActiveModal(null)} />
      )}

      {showAnnals && <AnnalsModal onClose={() => setShowAnnals(false)} />}

      {/* V1.2 新手引导：登基过场 → 入场问候 → 先帝遗命指路 → 归朝 */}
      {state.phase === 'PLAYING' && (state.tutorial?.stage ?? 'done') !== 'done' && (
        <TutorialFlow
          state={state}
          onUpdateTutorial={updateTutorial}
          onFinish={() => setShowLetter(false)}
          onGoHall={navigateToHall}
        />
      )}

      {/* 先帝遗命指路浮标（letter 阶段常驻，居中放大以便显眼；不锁死其他操作） */}
      {state.tutorial?.stage === 'letter' && !showLetter && (
        <button
          type="button"
          title="先帝遗命，御案待阅"
          onClick={() => setShowLetter(true)}
          className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-40 font-serif text-xl md:text-2xl font-bold px-8 py-5 border-2 border-[var(--color-cinnabar)] text-[var(--color-cinnabar)] bg-[var(--color-paper-bright)] shadow-2xl hover:bg-[var(--color-cinnabar)] hover:text-white transition-colors animate-pulse tracking-widest"
        >
          📜 先帝遗命 · 御案待阅
        </button>
      )}

      {/* 巡殿引导：宫城底部浮条 + 当前殿都知禀报；点击不实际入殿 */}
      {state.tutorial?.stage === 'tour' && !tourDialogOpen && (
        <TourGuideBar
          state={state}
          onNext={advanceTourStep}
          onSkip={() => {
            setTourDialogOpen(false);
            updateTutorial({ stage: 'done', tourSkipped: true, tourIndex: TOUR_HALL_ORDER.length });
            setShowLetter(false);
          }}
        />
      )}
      {state.tutorial?.stage === 'tour' && tourDialogOpen && (
        <TourHallDialogue
          hallId={TOUR_HALL_ORDER[state.tutorial?.tourIndex ?? 0] as HallId}
          state={state}
          onNext={advanceTourStep}
        />
      )}

      {showLetter && (
        <LegacyLetterModal
          state={state}
          eunuchName={state.tutorial?.eunuchName ?? '王谨'}
          onReadSection={(sectionId) => {
            const read = state.tutorial?.letterReadIds ?? [];
            if (!read.includes(sectionId)) {
              updateTutorial({ letterReadIds: [...read, sectionId] });
            }
          }}
          onSkipAll={() =>
            updateTutorial({ letterReadIds: LETTER_SECTIONS.map((s) => s.id), letterSkipped: true })
          }
          onArchive={() => {
            updateTutorial({ letterArchived: true, stage: 'return' });
            setShowLetter(false);
          }}
          onClose={() => {
            setShowLetter(false);
            const read = state.tutorial?.letterReadIds ?? [];
            if (read.length >= LETTER_SECTIONS.length) updateTutorial({ stage: 'return' });
          }}
        />
      )}

      {scenarioModal}
    </div>
  );
}
