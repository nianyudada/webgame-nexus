import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { formatYear } from './core/utils/chrono';
import { HALL_META } from './core/data/staticData';
import { ActionContext, buildActionFeedback } from './core/engine/feedbackDiff';
import { calculateAllFactionPowers, createInitialGameState, NewDynastyConfig } from './core/engine/initGame';
import { promoteConfidant } from './core/engine/confidantSystem';
import { AUTO_SLOT_ID, loadFromLocalSlot, saveToLocalSlot } from './core/engine/saveSystem';
import { rectifyLegacyYinMemorials } from './core/engine/yinSystem';
import { normalizeCountyMarshalOfficeIds } from './core/engine/countyMarshalEntity';
import {
  addChronicle,
  advanceSeason,
  appointCountyOfficialAction,
  appointDaizhi,
  appointKinToDirectOffice,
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
  parseCountySeatOfficeId,
  openFrontierMarketAction,
  openRebellionCrisisAction,
  openRecoverWarCouncilAction,
  openWarCouncilAction,
  orderAudienceAction2,
  orderGreatWallSegmentAction,
  performCultureAction,
  performWukejuAction,
  performFinanceAction,
  performRoyalAction,
  performSacrificeAction,
  proposeSangongPromotionAction,
  proposeHonoraryPromotionAction,
  restoreHonoraryRankAction,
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
} from './core/engine/simulation';
import { getHallBadges, getPendingCount } from './core/engine/pendingTodos';
import { buildSeasonChecklist, CHECKLIST_IDS, hasPendingAppraisalMemorials, isChecklistMandatory } from './core/engine/seasonChecklist';
import { longVacancyCount } from './core/engine/vacancyOverview';
import { tuituiOfficeLabel } from './core/engine/courtNominationSystem';
import { referMemorialToCouncil } from './core/engine/councilSystem';
import {
  ensureGreatWallState,
  GREAT_WALL_SEGMENT_ORDER,
  insertGreatWallPass,
} from './core/engine/greatWallSystem';
import { SummonDialogueModal, SeasonSettlementModal } from './components/CeremonyModals';
import { DaoId, FactionId, GameState, HallId } from './core/types/game';
import { playSound, setSoundMuted, SoundKind } from './core/utils/sound';
import { BgmSceneId, setBgmScene } from './core/utils/bgm';
import { EndgameModal } from './components/EndgameModal';
import { AnnalsModal } from './components/AnnalsModal';
import { EventOutcomeModal, ToastStack } from './components/FeedbackOverlay';
import { SeasonTransitionModal } from './components/SeasonTransitionModal';
import { recordAnnals } from './core/engine/annals';
import { OfficialDrawer } from './components/OfficialDrawer';
import { PersonageDrawer } from './components/PersonageDrawer';
import { CountyOfficialDrawer } from './components/CountyOfficialDrawer';
import { LocalLedgerDrawer } from './components/LocalLedgerDrawer';
import { EmperorDrawer } from './components/EmperorDrawer';
import { CandidateDossierDrawer } from './components/CandidateDossierDrawer';
import { SettingsModal, SettingsTab, UiVisualMode } from './components/SettingsModal';
import { TitleScreen } from './components/TitleScreen';
import { TutorialScenarioModal } from './components/TutorialScenarioModal';
import { SCENARIO_SEASONS } from './core/data/tutorialScenario';
import { TopBar } from './components/TopBar';
import { BottomDock } from './components/BottomDock';
import { HallSubNav } from './components/HallSubNav';
import { HallBackdrop } from './components/HallBackdrop';
import { HALL_VIEWS, HallViewFocus } from './components/hallViews';
import { MapJumpFocus, MapViewMode } from './components/StrategicMap';
import { StrategicMapOverlay } from './components/StrategicMapOverlay';
import { TodoPanel } from './components/TodoPanel';
import { NamingPopup } from './components/NamingPopup';
import { DasinongHall } from './components/halls/DasinongHall';
import { ShumiHall } from './components/halls/ShumiHall';
import { ShumiWarCouncilModal } from './components/halls/shumi/ShumiWarCouncilModal';
import { WenhuaHall } from './components/halls/WenhuaHall';
import { TutorialFlow, LegacyEdictNotice, LegacyLetterModal, TourGuideBar, TourHallDialogue } from './components/TutorialFlow';
import { LETTER_SECTIONS, TOUR_HALL_ORDER } from './core/data/tutorialText';
import { XuanzhengHall } from './components/halls/XuanzhengHall';
import { YuqinHall } from './components/halls/YuqinHall';
import { ZichenHall } from './components/halls/ZichenHall';
import { ZongzhengHall } from './components/halls/ZongzhengHall';
import { HomeScreen } from './components/halls/HomeScreen';
import { ZongmiaoHall } from './components/halls/ZongmiaoHall';
import { ChengwenHall } from './components/halls/ChengwenHall';
import { HuangchengsiHall } from './components/halls/HuangchengsiHall';
import {
  assignMinistryEnvoyAction,
  confirmMinistryAgendaAction,
  overseeMinistryAgendaAction,
} from './core/engine/ministryAgendaSystem';
import { setSinongOutlineAction } from './core/engine/sinongOutlineSystem';
import {
  countMemos,
  deleteMemoEntry,
  makeMemoKey,
  MemoTarget,
  setMemoEntry,
} from './core/engine/memoNotes';
import { MemoBookModal } from './components/MemoBookModal';
import { MemoNoteEditor } from './components/MemoNoteEditor';
import { useFeedbackQueue } from './hooks/useFeedbackQueue';
import { useAutoSave } from './hooks/useAutoSave';
import { useScenarioDirector } from './hooks/useScenarioDirector';

type SummonDialogPayload = {
  title: string;
  subtitle?: string;
  portrait?: string;
  dialogue: NonNullable<NonNullable<GameState['summons']>[string]['lastDialogue']>;
  extraLine?: string;
};

type XuanzhengFocusView =
  | 'memorials' | 'debate' | 'offices' | 'ministries' | 'vacancies'
  | 'archive' | 'grandCourt' | 'activeConvening' | 'impeachments' | null;

const MUTED_PREF_KEY = 'yuheng_muted_pref';
const UI_MODE_PREF_KEY = 'yuheng_ui_mode_pref_v1';

function readStoredMutedPref(): boolean {
  try {
    return window.localStorage.getItem(MUTED_PREF_KEY) === '1';
  } catch {
    return false;
  }
}

function readStoredUiModePref(): UiVisualMode {
  try {
    return window.localStorage.getItem(UI_MODE_PREF_KEY) === '3d' ? '3d' : '2d';
  } catch {
    return '2d';
  }
}

export default function App() {
  /** 启动时自动续上上次进度：页面被后台回收重载后不再退回标题页 */
  const [state, setState] = useState<GameState | null>(() => {
    const loaded = loadFromLocalSlot(AUTO_SLOT_ID)?.state;
    if (loaded) {
      rectifyLegacyYinMemorials(loaded);
      normalizeCountyMarshalOfficeIds(loaded);
    }
    return loaded ?? null;
  });
  /** 标题页与跨局共享的静音偏好 */
  const [globalMuted, setGlobalMuted] = useState<boolean>(() => readStoredMutedPref());
  /** 全站 2D / 3D 界面显示偏好（纯 UI 偏好，默认 2D） */
  const [uiMode, setUiMode] = useState<UiVisualMode>(() => readStoredUiModePref());

  const [settingsModalTab, setSettingsModalTab] = useState<SettingsTab | null>(null);
  const [showTodos, setShowTodos] = useState(false);
  const [showMapOverlay, setShowMapOverlay] = useState(false);
  /** 殿内「于舆图查看」携带的定位目标：打开全局舆图时预置视图与选中项，纯 UI 不入存档 */
  const [mapOverlayFocus, setMapOverlayFocus] = useState<MapJumpFocus | null>(null);
  const [mapOverlayViewMode, setMapOverlayViewMode] = useState<MapViewMode>('overview');
  const [showAnnals, setShowAnnals] = useState(false);
  const [showLetter, setShowLetter] = useState(false);
  /** 御览备忘：纯 UI 辅助层，不入任何引擎判定 */
  const [showMemoBook, setShowMemoBook] = useState(false);
  const [memoTarget, setMemoTarget] = useState<MemoTarget | null>(null);
  /** 巡殿引导：当前殿都知禀报弹窗是否开启（只读演示，不入殿） */
  const [tourDialogOpen, setTourDialogOpen] = useState(false);

  /**
   * 卷宗下钻栈（纯 UI，不入 GameState）：栈顶即当前显示的卷宗弹窗。
   * 从人物/官员/官职逐级点开时压栈，关闭或按 Esc 逐层出栈。
   * 下列 inspecting* 变量由栈顶派生，渲染层与既有回调零改动。
   */
  const [dossierTrail, setDossierTrail] = useState<
    Array<{ kind: 'office' | 'official' | 'county' | 'prefecture' | 'dao' | 'personage' | 'emperor' | 'candidate'; id: string }>
  >([]);
  const dossierTop = dossierTrail[dossierTrail.length - 1] ?? null;
  const inspectingOfficeId = dossierTop?.kind === 'office' ? dossierTop.id : null;
  const inspectingOfficialId = dossierTop?.kind === 'official' ? dossierTop.id : null;
  const inspectingCountyId = dossierTop?.kind === 'county' ? dossierTop.id : null;
  const inspectingPrefectureId = dossierTop?.kind === 'prefecture' ? dossierTop.id : null;
  const inspectingDaoId = dossierTop?.kind === 'dao' ? dossierTop.id : null;
  const inspectingPersonageId = dossierTop?.kind === 'personage' ? dossierTop.id : null;
  const showEmperorArchive = dossierTop?.kind === 'emperor';
  const inspectingCandidateMemorialId = dossierTop?.kind === 'candidate' ? dossierTop.id : null;

  /** 召见/述职奏对弹窗（上问—回奏逐条展示） */
  const [summonDialog, setSummonDialog] = useState<SummonDialogPayload | null>(null);
  /** 跳转宣政殿对应子视图 */
  const [xuanzhengFocus, setXuanzhengFocus] = useState<{ view: XuanzhengFocusView; token: number }>({
    view: null,
    token: 0,
  });
  /** 左侧二级悬浮菜单点击视图：以 focus token 驱动对应殿切换子视图（纯 UI，不改 GameState/存档） */
  const [hallViewFocus, setHallViewFocus] = useState<HallViewFocus | null>(null);
  /** 大地图「前往枢密院统筹战守」携带的选中目标：落地后由枢密院舆图同步选中（纯 UI，不改存档） */
  const [shumiMapFocus, setShumiMapFocus] = useState<MapJumpFocus | null>(null);
  /** 当前各殿激活的二级视图 ID（纯 UI，供左侧悬浮 HallSubNav 高亮同步） */
  const [activeHallSubViews, setActiveHallSubViews] = useState<Partial<Record<HallId, string>>>({});
  /** 换季结算确认框：保存"已算出但未提交"的下一状态，取消则直接丢弃 */
  const [pendingSeason, setPendingSeason] = useState<GameState | null>(null);
  /** 是否由大朝会内发起廷议：裁决后需返回大朝会 */
  const [debateFromGrandCourt, setDebateFromGrandCourt] = useState(false);

  const {
    toasts,
    activeModal,
    setActiveModal,
    seasonTransition,
    setSeasonTransition,
    pushToast,
    dismissToast,
    clearAllFeedback,
  } = useFeedbackQueue();

  const { stateRef, persistAuto } = useAutoSave(state, pushToast);

  /** 打开/下钻卷宗：压入栈顶；回到同类型同一实体时不重复堆叠 */
  const pushDossier = useCallback(
    (kind: 'office' | 'official' | 'county' | 'prefecture' | 'dao' | 'personage' | 'emperor' | 'candidate', id: string) => {
      setDossierTrail((prev) => {
        const top = prev[prev.length - 1];
        if (top && top.kind === kind && top.id === id) return prev;
        playSound('page');
        return [...prev, { kind, id }];
      });
    },
    []
  );

  /** 逐层返回一层 */
  const popDossier = useCallback(() => {
    setDossierTrail((prev) => prev.slice(0, -1));
  }, []);

  const clearDossier = useCallback(() => setDossierTrail([]), []);

  /** 互斥打开官职或官员卷宗，防止两个 OfficialDrawer 同时堆叠（现由栈顶派生，天然互斥） */
  const openOfficeDrawer = useCallback((oid: string) => pushDossier('office', oid), [pushDossier]);

  const openOfficialDrawer = useCallback((offId: string) => pushDossier('official', offId), [pushDossier]);

  /** 卷宗内亲属跳转：替换栈顶而非续压，避免层层叠页；关闭即回到殿，不逐层出栈 */
  const jumpOfficialDrawer = useCallback((offId: string) => {
    setDossierTrail((prev) => {
      const top = prev[prev.length - 1];
      if (top && top.kind === 'official' && top.id === offId) return prev;
      playSound('page');
      const entry = { kind: 'official' as const, id: offId };
      return prev.length > 0 ? [...prev.slice(0, -1), entry] : [entry];
    });
  }, []);

  const closeOfficialDrawers = useCallback(() => popDossier(), [popDossier]);

  /** 切档/新开/回标题时统一清空所有浮层与卷宗抽屉，防止残留旧档 ID */
  const closeAllOverlays = useCallback(() => {
    clearDossier();
    setSummonDialog(null);
    setShowTodos(false);
    setShowMapOverlay(false);
    setMapOverlayFocus(null);
    setMapOverlayViewMode('overview');
    setShowAnnals(false);
    setShowLetter(false);
    setShowMemoBook(false);
    setMemoTarget(null);
    setTourDialogOpen(false);
    setHallViewFocus(null);
    setXuanzhengFocus({ view: null, token: 0 });
    setActiveHallSubViews({});
  }, [clearDossier]);

  const navigateToHall = useCallback((hall: HallId) => {
    setState((prev) => {
      if (!prev) return prev;
      if (prev.activeHall !== hall) playSound('page', prev.settings.muted);
      return { ...prev, activeHall: hall };
    });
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

  useEffect(() => {
    setSoundMuted(effectiveMuted);
  }, [effectiveMuted]);

  const handleToggleMute = useCallback(() => {
    const nextMuted = !effectiveMuted;
    setGlobalMuted(nextMuted);
    setSoundMuted(nextMuted);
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

  const handleChangeUiMode = useCallback(
    (nextMode: UiVisualMode) => {
      setUiMode(nextMode);
      try {
        window.localStorage.setItem(UI_MODE_PREF_KEY, nextMode);
      } catch {
        /* 隐私模式忽略 */
      }
      playSound('wood', effectiveMuted);
    },
    [effectiveMuted]
  );

  const handleToggleHideNoDoubt = useCallback((value: boolean) => {
    setState((prev) =>
      prev ? { ...prev, settings: { ...prev.settings, hideNoDoubtSummon: value } } : prev
    );
  }, []);

  const handleToggleDetailAppraisalReview = useCallback((value: boolean) => {
    setState((prev) => (prev ? { ...prev, detailAppraisalReview: value } : prev));
  }, []);

  /** 调试模式：一键竣工北境四段长城与玄朔关（全线完固，关隘归我） */
  const handleDebugCompleteGreatWall = useCallback(() => {
    playSound('seal', effectiveMuted);
    setState((prev) => {
      if (!prev) return prev;
      const next = structuredClone(prev);
      const wall = ensureGreatWallState(next);
      for (const segId of GREAT_WALL_SEGMENT_ORDER) {
        wall.segments[segId] = {
          ...wall.segments[segId],
          status: 'built',
          dueTurn: undefined,
          lastRaidTurn: undefined,
          extraSilverDue: undefined,
        };
      }
      insertGreatWallPass(next);
      if (next.frontierZones.bd_wall_pass) {
        next.frontierZones.bd_wall_pass.status = 'pacified';
        next.frontierZones.bd_wall_pass.passDefended = true;
        next.frontierZones.bd_wall_pass.passLostTurn = undefined;
      }
      wall.passLostTurn = undefined;
      if (wall.completedTurn === undefined) wall.completedTurn = next.turn;
      return next;
    });
    pushToast({
      id: `fb_dbg_wall_${Date.now()}`,
      mode: 'toast',
      severity: 'info',
      stamp: '调试生效',
      title: '长城与玄朔关已竣工',
      summary: '北境东、中、西三段长城与玄朔关城均已置为完固，北疆屏蔽防线即刻生效。',
      highlights: [],
      deltas: [],
    });
  }, [effectiveMuted, pushToast]);

  /** 调试模式：国库现银增加 100 万两 */
  const handleDebugAddSilver = useCallback(() => {
    playSound('seal', effectiveMuted);
    setState((prev) => (prev ? { ...prev, treasury: prev.treasury + 1_000_000 } : prev));
    pushToast({
      id: `fb_dbg_silver_${Date.now()}`,
      mode: 'toast',
      severity: 'info',
      stamp: '调试生效',
      title: '国库现银 +100.0 万两',
      summary: '已向国库直接拨入 100 万两现银。',
      highlights: [],
      deltas: [],
    });
  }, [effectiveMuted, pushToast]);

  /** 调试模式：国家仓廪增加 100 万石粮食 */
  const handleDebugAddGrain = useCallback(() => {
    playSound('seal', effectiveMuted);
    setState((prev) => (prev ? { ...prev, grain: prev.grain + 1_000_000 } : prev));
    pushToast({
      id: `fb_dbg_grain_${Date.now()}`,
      mode: 'toast',
      severity: 'info',
      stamp: '调试生效',
      title: '国家仓廪 +100.0 万石',
      summary: '已向国家仓廪直接拨入 100 万石粮食。',
      highlights: [],
      deltas: [],
    });
  }, [effectiveMuted, pushToast]);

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
    playSound('wood');
    setShowMemoBook(false);
    setMemoTarget(target);
  }, []);

  /**
   * 御览备忘写入：只改 GameState.memo 这一棵孤立手账。
   * 刻意不经过 applyTransition / resolveMemorial，故不会触发反馈层的"政令未行"误报
   * 也不改任何压力值、结局评分或季次推进；setState 变化由既有 300ms 防抖自动落盘。
   */
  const saveMemo = useCallback((key: string, text: string, label: string) => {
    playSound('brush');
    setState((prev) => (prev ? setMemoEntry(prev, key, text, label) : prev));
  }, []);

  const removeMemo = useCallback((key: string) => {
    playSound('wood');
    setState((prev) => (prev ? deleteMemoEntry(prev, key) : prev));
  }, []);

  const openNewMiscMemo = useCallback(() => {
    playSound('wood');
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
          pushDossier('personage', id);
          break;
        case 'emperor':
          pushDossier('emperor', 'emperor');
          break;
        case 'county':
          pushDossier('county', id);
          break;
        case 'faction':
          navigateToHall('zichen');
          break;
        default:
          break;
      }
    },
    [openOfficialDrawer, pushDossier, navigateToHall]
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

  /** 返回标题页：先确认当前进度已真正落盘，未存住则留在原局并提示，避免误以为已保存 */
  const handleReturnToTitle = () => {
    const saved = persistAuto(stateRef.current, true);
    if (!saved.ok) {
      // 自动存档失败的提示已由自动存档回调弹出，此处只阻断离开
      return;
    }
    playSound('page');
    clearAllFeedback();
    closeAllOverlays();
    resetScenario();
    setPendingSeason(null);
    setDebateFromGrandCourt(false);
    setState(null);
  };

  const handleLoadState = (loaded: GameState) => {
    rectifyLegacyYinMemorials(loaded);
    normalizeCountyMarshalOfficeIds(loaded);
    clearAllFeedback();
    closeAllOverlays();
    resetScenario();
    setPendingSeason(null);
    setDebateFromGrandCourt(false);
    setSoundMuted(loaded.settings.muted);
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
    sound: SoundKind = 'seal',
    autoSave = false
  ) => {
    const feedback = buildActionFeedback(prev, next, context);
    const cleanNext: GameState = { ...next, toastMessage: null };

    const effectiveSound: SoundKind =
      context.kind === 'advance_season'
        ? sound
        : feedback?.mode === 'modal' && feedback.severity === 'danger'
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
      if (context.kind === 'advance_season') {
        const hasGrandCourt = Boolean(
          cleanNext.season === '春' &&
            cleanNext.grandCourt &&
            !cleanNext.grandCourt.resolved &&
            (cleanNext.tutorial?.stage ?? 'done') === 'done'
        );
        setSeasonTransition({ prev, next: cleanNext, feedback, hasGrandCourt });
      } else if (feedback.mode === 'modal') {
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
        extraLine: `掌握度：已召${rec.count}次。`,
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

  // 多场景古风背景音乐路由（纯表现层，不入存档、不消费 RNG）
  const currentXuanzhengSubView =
    activeHallSubViews.xuanzheng ?? HALL_VIEWS.xuanzheng?.[0]?.id ?? 'memorials';
  const bgmScene: BgmSceneId = (() => {
    if (!state || state.phase === 'ENDGAME' || state.tutorial?.stage === 'entry') {
      return 'title';
    }
    if (
      state.warCouncil ||
      (showMapOverlay && mapOverlayViewMode === 'war') ||
      state.activeHall === 'shumi'
    ) {
      return 'war';
    }
    if (
      state.activeHall === 'xuanzheng' &&
      (currentXuanzhengSubView === 'debate' ||
        currentXuanzhengSubView === 'activeConvening' ||
        currentXuanzhengSubView === 'grandCourt' ||
        currentXuanzhengSubView === 'impeachments')
    ) {
      return 'debate';
    }
    if (
      state.activeHall === 'yuqin' ||
      state.activeHall === 'zongzheng' ||
      state.activeHall === 'zongmiao'
    ) {
      return 'inner';
    }
    return 'court';
  })();

  useEffect(() => {
    setBgmScene(bgmScene);
  }, [bgmScene]);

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
            uiMode={uiMode}
            onChangeUiMode={handleChangeUiMode}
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
          if (!shouldRecord) return { ok: true };
          return recordAnnals(state);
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

  /** 底部一级 Dock 导航切换处理（保留巡殿引导与演练拦截）
   *  focusView：可选的子视图跳转载荷（如大地图跳转枢密院作战页），传入时不被清空 */
  const handleSelectHall = (hid: HallId, focusView?: string) => {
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
    setShowMapOverlay(false);
    if (focusView) {
      setHallViewFocus({ hall: hid, view: focusView, token: Date.now() });
      setActiveHallSubViews((prev) => ({ ...prev, [hid]: focusView }));
    } else {
      setHallViewFocus(null); // 换殿时清空子视图跳转载荷，避免残留到别的殿
      const defaultSub = HALL_VIEWS[hid]?.[0]?.id;
      if (defaultSub) {
        setActiveHallSubViews((prev) => ({ ...prev, [hid]: defaultSub }));
      }
    }
    setXuanzhengFocus({ view: null, token: 0 });
    navigateToHall(hid);
  };

  /** 供殿组件的 focus props（仅当 focus 属于该殿） */
  const focusFor = (hid: HallId) => (hallViewFocus?.hall === hid ? hallViewFocus : null);

  /** 殿内「于舆图查看」：打开全局舆图并携选中目标（纯 UI，不改 GameState） */
  const openMapWithFocus = (focus?: MapJumpFocus) => {
    setMapOverlayFocus(focus ?? null);
    setMapOverlayViewMode(focus ? 'war' : 'overview');
    setShowMapOverlay(true);
  };

  /** 程序跳转宣政殿指定子视图 */
  const focusXuanzhengView = (view: NonNullable<XuanzhengFocusView>) => {
    const token = Date.now();
    setXuanzhengFocus({ view, token });
    setActiveHallSubViews((prev) => ({ ...prev, xuanzheng: view }));
  };

  /** 左侧居中悬浮二级菜单点击切换 */
  const handleSelectSubView = (hall: HallId, viewId: string) => {
    playSound('page', state.settings.muted);
    setActiveHallSubViews((prev) => ({ ...prev, [hall]: viewId }));
    if (hall === 'xuanzheng') {
      setXuanzhengFocus({ view: viewId as NonNullable<XuanzhengFocusView>, token: Date.now() });
    } else {
      setHallViewFocus({ hall, view: viewId, token: Date.now() });
    }
  };

  const handleOpenVacanciesFromNav = () => {
    playSound('page', state.settings.muted);
    setShowMapOverlay(false);
    focusXuanzhengView('vacancies');
    navigateToHall('xuanzheng');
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
    applyTransition(state, next, { kind: 'royal', actionKey: 'impeach_official' }, 'alert');
    focusXuanzhengView('impeachments');
    navigateToHall('xuanzheng');
  };

  /** 点"进入下一季"只预演结算，不直接提交；统一结算框确认后才换季 */
  const handleAdvance = () => {
    if (isScenarioActive) return;
    // 考课与轮转折（含同分争阙钦定折）未批，不允许换季；暂停持续至本季考课折全部批复
    if (hasPendingAppraisalMemorials(state)) {
      setState({ ...state, toastMessage: '考课与更调折尚未批完，须先逐折钦定，方可进入下一季。' });
      return;
    }
    playSound('page', state.settings.muted);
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
      focusXuanzhengView('grandCourt');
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
    focusXuanzhengView('debate');
  };

  /** 巡殿步进（底部浮条与当前殿禀报弹窗共用） */
  const advanceTourStep = () => {
    playSound('page', state.settings.muted);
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

  const hasSubNav =
    state.tutorial?.stage !== 'tour' && Boolean(HALL_VIEWS[state.activeHall]?.length);
  const currentSubView =
    activeHallSubViews[state.activeHall] ?? HALL_VIEWS[state.activeHall]?.[0]?.id ?? '';
  const currentSubViewLabel =
    hasSubNav
      ? HALL_VIEWS[state.activeHall]?.find((v) => v.id === currentSubView)?.label
      : undefined;

  return (
    <div data-hall={state.activeHall} className="relative min-h-screen paper-texture flex flex-col">
      <HallBackdrop activeHall={state.activeHall} />
      <TopBar
        state={state}
        activeHall={state.activeHall}
        activeSubViewLabel={currentSubViewLabel}
        pendingCount={pendingCount}
        onInspectEmperor={() => pushDossier('emperor', 'emperor')}
        onOpenTodos={() => {
          playSound('wood', state.settings.muted);
          setShowTodos(true);
        }}
        onOpenSettings={() => {
          playSound('wood', state.settings.muted);
          setSettingsModalTab('general');
        }}
        onOpenMemoBook={() => {
          playSound('page', state.settings.muted);
          setShowMemoBook(true);
        }}
        memoCount={countMemos(state)}
        enable3D={uiMode === '3d'}
      />

      {/* Main Hall Viewport：宽屏下保证主内容与无侧栏殿阁同宽（max-w-7xl），左侧二级菜单置于最大内容宽度之外；窄屏自动左右并排收缩 */}
      <main className={`relative z-10 flex-1 min-w-0 px-4 lg:px-8 pb-14 ${state.activeHall === 'home' ? 'pt-4' : 'pt-6'}`}>
        <div
          className={
            hasSubNav
              ? 'mx-auto w-full flex items-start justify-center gap-5 lg:gap-6'
              : 'max-w-7xl mx-auto'
          }
        >
          {hasSubNav && (
            <HallSubNav
              state={state}
              activeHall={state.activeHall}
              activeView={currentSubView}
              onSelectView={handleSelectSubView}
            />
          )}
          <div className={hasSubNav ? 'w-full max-w-7xl flex-1 min-w-0' : 'min-w-0'}>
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
              setHallViewFocus(null);
              setXuanzhengFocus({ view: null, token: 0 });
              const defaultSub = HALL_VIEWS[hall]?.[0]?.id;
              if (defaultSub) {
                setActiveHallSubViews((prev) => ({ ...prev, [hall]: defaultSub }));
              }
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
            onOpenFullAnnals={() => {
              playSound('page', state.settings.muted);
              setShowAnnals(true);
            }}
          />
        )}

        {state.activeHall === 'xuanzheng' && (
          <XuanzhengHall
            state={state}
            onResolveMemorial={(memId, choiceId, amount) => {
              const next = resolveMemorial(state, memId, choiceId, amount);
              applyTransition(
                state,
                next,
                { kind: 'memorial', memorialId: memId, choiceId },
                'seal'
              );
              // 中枢阙奏请廷推折点「开朝班廷推」后，切至宣政殿廷议视图
              if (choiceId.startsWith('central_tuitui:') && next.courtDebate && !next.courtDebate.resolved) {
                focusXuanzhengView('debate');
              }
            }}
            onInspectOffice={openOfficeDrawer}
            onInspectOfficial={openOfficialDrawer}
            onInspectPersonage={(pid) => pushDossier('personage', pid)}
            onInspectCounty={(cid) => pushDossier('county', cid)}
            onInspectEmperor={() => pushDossier('emperor', 'emperor')}
            onInspectCandidate={(mid) => pushDossier('candidate', mid)}
            onConfirmMinistryAgenda={(picked) =>
              applyTransition(
                state,
                confirmMinistryAgendaAction(state, picked),
                { kind: 'royal', actionKey: 'ministry_agenda_confirm' },
                'drum'
              )
            }
            onAssignMinistryEnvoy={(mid, officialId) =>
              applyTransition(
                state,
                assignMinistryEnvoyAction(state, mid, officialId),
                { kind: 'royal', actionKey: officialId ? 'ministry_envoy_assign' : 'ministry_envoy_clear' },
                'drum'
              )
            }
            onOverseeMinistryAgenda={(mid) =>
              applyTransition(
                state,
                overseeMinistryAgendaAction(state, mid),
                { kind: 'royal', actionKey: 'ministry_agenda_oversee' },
                'wood'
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
              playSound('wood', state.settings.muted);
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
                focusXuanzhengView('grandCourt');
              }
            }}
            onAskGrandCourt={(key, questionId) => {
              playSound('wood', state.settings.muted);
              setState(askGrandCourtAction(state, key, questionId));
            }}
            onReturnToGrandCourt={() => {
              playSound('page', state.settings.muted);
              setDebateFromGrandCourt(false);
              focusXuanzhengView('grandCourt');
            }}
            onResolveGrandCourt={(choiceId) => {
              const next = resolveGrandCourtAction(state, choiceId);
              applyTransition(state, next, { kind: 'royal', actionKey: `court_${choiceId}` }, 'drum', true);
              if (choiceId === 'debate_it' && next.courtDebate && !next.courtDebate.resolved) {
                setDebateFromGrandCourt(true);
                focusXuanzhengView('debate');
              }
            }}
            onResolveNationalPolicy={(choice) => {
              const next = resolveNationalPolicyAction(state, choice);
              applyTransition(state, next, { kind: 'royal', actionKey: 'national_policy' }, 'drum', true);
            }}
            onResolveImpeachmentVerdict={(caseId, choiceId) => {
              const next = resolveImpeachmentVerdict(state, caseId, choiceId);
              const isSevere =
                choiceId === 'special_execute' ||
                choiceId === 'special_implicate';
              applyTransition(
                state,
                next,
                { kind: 'memorial', actionKey: `impeach_${choiceId}` },
                isSevere ? 'alert' : 'seal'
              );
            }}
            focusSubView={xuanzhengFocus.view}
            focusToken={xuanzhengFocus.token}
            onSubViewChange={(v) => setActiveHallSubViews((prev) => ({ ...prev, xuanzheng: v }))}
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
            onInspectCounty={(cid) => pushDossier('county', cid)}
            onInspectPrefecture={(pid) => pushDossier('prefecture', pid)}
            onInspectDao={(did) => pushDossier('dao', did)}
            onInspectOfficial={openOfficialDrawer}
            onInspectPersonage={(pid) => pushDossier('personage', pid)}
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
            onResolveInvestigation={(caseId, action) => {
              const isSevere =
                action === 'arrest_and_blame' ||
                action === 'dismiss_incumbent' ||
                action === 'confiscate_incumbent';
              applyTransition(
                state,
                resolveInvestigation(state, caseId, action),
                { kind: 'investigation', actionKey: action },
                isSevere ? 'alert' : 'seal'
              );
            }}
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
            onInspectPersonage={(pid) => pushDossier('personage', pid)}
            onInspectCounty={(cid) => pushDossier('county', cid)}
            onInspectEmperor={() => pushDossier('emperor', 'emperor')}
            onInspectCandidate={(mid) => pushDossier('candidate', mid)}
            onOpenMemo={openMemo}
            onOpenLegacyLetter={() => {
              playSound('page', state.settings.muted);
              setShowLetter(true);
            }}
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
            focusView={focusFor('zichen')?.view ?? null}
            focusToken={focusFor('zichen')?.token ?? 0}
            onSubViewChange={(v) => setActiveHallSubViews((prev) => ({ ...prev, zichen: v }))}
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
            onInspectPersonage={(pid) => pushDossier('personage', pid)}
            onInspectEmperor={() => pushDossier('emperor', 'emperor')}
            focusView={focusFor('zongzheng')?.view ?? null}
            focusToken={focusFor('zongzheng')?.token ?? 0}
            onSubViewChange={(v) => setActiveHallSubViews((prev) => ({ ...prev, zongzheng: v }))}
          />
        )}

        {state.activeHall === 'shumi' && (
          <ShumiHall
            state={state}
            onInspectOffice={openOfficeDrawer}
            onInspectOfficial={openOfficialDrawer}
            onWukeAction={(action, officialId) =>
              applyTransition(
                state,
                performWukejuAction(state, action, officialId),
                { kind: 'culture', actionKey: action },
                'chime'
              )
            }
            onAppointDaizhi={(offId, oid) =>
              applyTransition(
                state,
                appointDaizhi(state, offId, oid),
                { kind: 'culture', actionKey: 'daizhi' },
                'chime'
              )
            }
            onOpenMemo={openMemo}
            onOpenWarCouncil={(zoneId, sourceDaoId, armySource, purpose) =>
              applyTransition(
                state,
                openWarCouncilAction(state, zoneId, sourceDaoId, armySource, purpose),
                { kind: 'royal' },
                'drum'
              )
            }
            onDeclareWar={(factionId) =>
              applyTransition(state, declareWarOnFaction(state, factionId), { kind: 'royal' }, 'drum')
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
                'drum'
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
                'drum'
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
                'seal'
              )
            }
            onOpenRebellionCrisis={() =>
              applyTransition(state, openRebellionCrisisAction(state), { kind: 'royal' }, 'alert')
            }
            onGuardRally={(pfId) =>
              applyTransition(state, guardRallyAction(state, pfId), { kind: 'campaign' }, 'drum')
            }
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
                'brush'
              )
            }
            onGoHall={navigateToHall}
            onOpenMap={openMapWithFocus}
            focusView={focusFor('shumi')?.view ?? null}
            focusToken={focusFor('shumi')?.token ?? 0}
            mapFocus={shumiMapFocus}
            onSubViewChange={(v) => setActiveHallSubViews((prev) => ({ ...prev, shumi: v }))}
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
            onRestoreHonorary={(offId, oid) =>
              applyTransition(
                state,
                restoreHonoraryRankAction(state, offId, oid),
                { kind: 'culture', actionKey: 'honorary_restore' },
                'chime'
              )
            }
            focusView={focusFor('wenhua')?.view ?? null}
            focusToken={focusFor('wenhua')?.token ?? 0}
            onSubViewChange={(v) => setActiveHallSubViews((prev) => ({ ...prev, wenhua: v }))}
          />
        )}

        {state.activeHall === 'dasinong' && (
          <DasinongHall
            state={state}
            onSetSinongOutline={(mainId, supportId) =>
              applyTransition(
                state,
                setSinongOutlineAction(state, mainId, supportId),
                { kind: 'finance', actionKey: 'sinong_outline_set' },
                'brush'
              )
            }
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
              playSound('brush', state.settings.muted);
              const next = markYuqinRulesSeen(state);
              saveToLocalSlot(AUTO_SLOT_ID, next);
              setState(next);
            }}
            onInspectPersonage={(pid) => pushDossier('personage', pid)}
            onOpenEmperorArchive={() => pushDossier('emperor', 'emperor')}
          />
        )}
          </div>
          {hasSubNav && (
            <div className="hidden min-[1760px]:block w-[180px] shrink-0" aria-hidden="true" />
          )}
        </div>
      </main>

      {/* 统一官员/官职卷宗弹窗（互斥渲染，避免双弹窗叠层） */}
      {hasOfficialDrawer && (
        <OfficialDrawer
          state={state}
          officeId={inspectingOfficeId}
          officialId={inspectingOfficialId}
          onOpenMemo={openMemo}
          onClose={closeOfficialDrawers}
          onJumpOfficial={jumpOfficialDrawer}
          onAppoint={(oid, candId, forceViolation, specialPromotion) => {
            const countySeat = parseCountySeatOfficeId(oid);
            const next = countySeat
              ? appointCountyOfficialAction(state, countySeat.countyId, candId, countySeat.seat, forceViolation)
              // 县级以上亲授属破格拔擢——非上等考课者由核心层加「权」字，日后复奏去权
              // 第7参传特旨破格，放行遴选界面「破格拔擢」档（出身天花板候选）。
              : appointToOffice(state, oid, candId, forceViolation, false, true, specialPromotion, 'player_unrated');
            applyTransition(state, next, { kind: 'appoint', forceViolation }, 'seal');
          }}
          onAppointKin={(oid, royalMemberId) => {
            const next = appointKinToDirectOffice(state, oid, royalMemberId);
            applyTransition(state, next, { kind: 'appoint' }, 'seal');
          }}
          onPunish={(offId, action: PunishmentType) =>
            applyTransition(
              state,
              punishOfficial(state, offId, action, false, 'edict'),
              { kind: 'punish', actionKey: action },
              'alert'
            )
          }
          onImpeach={handleImpeachOfficial}
          onSummon={(offId) => handleSummonOfficial(offId)}
          onProposeSangong={(offId) =>
            applyTransition(
              state,
              proposeSangongPromotionAction(state, offId),
              { kind: 'memorial' },
              'seal'
            )
          }
          onProposeHonorary={(offId) =>
            applyTransition(
              state,
              proposeHonoraryPromotionAction(state, offId),
              { kind: 'memorial' },
              'seal'
            )
          }
          onInspectOfficial={openOfficialDrawer}
          onPromoteConfidant={(offId) => {
            const next = structuredClone(state);
            const res = promoteConfidant(next, offId);
            if (!res.ok) {
              pushToast({
                id: `fb_confidant_${Date.now()}`,
                mode: 'toast',
                severity: 'warning',
                stamp: '紫宸圣裁',
                title: '未擢心腹近臣',
                summary: res.note,
                highlights: [],
                deltas: [],
              });
              return;
            }
            addChronicle(next, '人事', `帝亲擢${next.officials[offId].name}列心腹近臣，以破格亲擢见知，拱卫圣意。`, true);
            calculateAllFactionPowers(next);
            applyTransition(state, next, { kind: 'royal', actionKey: 'promote_confidant' }, 'seal', true);
          }}
        />
      )}

      {/* 县级官卷宗（知县/寨主/堡监押） */}
      {inspectingCountyId && state.counties[inspectingCountyId] && (
        <CountyOfficialDrawer
          state={state}
          countyId={inspectingCountyId}
          onOpenMemo={openMemo}
          onClose={popDossier}
          onInspectOfficial={openOfficialDrawer}
        />
      )}

      {/* 地方台账：府州军台账与道台账（汇总县寨堡县况） */}
      {(inspectingPrefectureId || inspectingDaoId) && (
        <LocalLedgerDrawer
          state={state}
          scope={inspectingPrefectureId ? 'prefecture' : 'dao'}
          id={(inspectingPrefectureId ?? inspectingDaoId)!}
          onClose={popDossier}
          onInspectCounty={(cid) => pushDossier('county', cid)}
          onInspectPrefecture={(pid) => pushDossier('prefecture', pid)}
        />
      )}

      {/* 后妃/宗室个人档案卷宗 */}
      {inspectingPersonageId && (
        <PersonageDrawer
          state={state}
          personId={inspectingPersonageId}
          onOpenMemo={openMemo}
          onClose={popDossier}
          onInspectOfficial={openOfficialDrawer}
          onInspectPersonage={(pid) => pushDossier('personage', pid)}
        />
      )}

      {/* 皇帝本纪卷宗 */}
      {showEmperorArchive && (
        <EmperorDrawer
          state={state}
          onOpenMemo={openMemo}
          onClose={popDossier}
        />
      )}

      {/* 候补候选卷宗（受限展示家世乡评与核查后底细，不露未核查隐案） */}
      {inspectingCandidateMemorialId && (
        <CandidateDossierDrawer
          state={state}
          memorialId={inspectingCandidateMemorialId}
          onClose={popDossier}
        />
      )}

      {/* 统一系统设置弹窗（音效与偏好 / 存档管理 / 版本历史） */}
      {settingsModalTab && (
        <SettingsModal
          currentState={state}
          initialTab={settingsModalTab}
          muted={effectiveMuted}
          onToggleMute={handleToggleMute}
          uiMode={uiMode}
          onChangeUiMode={handleChangeUiMode}
          onToggleHideNoDoubt={handleToggleHideNoDoubt}
          onToggleDetailAppraisalReview={handleToggleDetailAppraisalReview}
          onLoadState={handleLoadState}
          onReturnToTitle={handleReturnToTitle}
          onDebugCompleteGreatWall={handleDebugCompleteGreatWall}
          onDebugAddSilver={handleDebugAddSilver}
          onDebugAddGrain={handleDebugAddGrain}
          onClose={() => setSettingsModalTab(null)}
        />
      )}

      {/* 待办清单：顶栏铃铛入口 */}
      {showTodos && (
        <TodoPanel
          state={state}
          onClose={() => setShowTodos(false)}
          onGoHall={(hall, subView) => {
            if (hall === 'xuanzheng' && subView) {
              focusXuanzhengView(subView as NonNullable<XuanzhengFocusView>);
            }
            navigateToHall(hall);
          }}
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
            playSound('chime', state.settings.muted);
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
            playSound('brush', state.settings.muted);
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

      {/* 重大政事弹窗（重大/高影响数值变动） */}
      {activeModal && (
        <EventOutcomeModal feedback={activeModal} onClose={() => setActiveModal(null)} />
      )}

      {/* 换季专属结卷过场（2秒）与全项数值变动朝报弹窗 */}
      {seasonTransition && (
        <SeasonTransitionModal
          payload={seasonTransition}
          onClose={() => setSeasonTransition(null)}
        />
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

      {/* 先帝遗诏特殊提醒弹窗（紫檀龙凤祥云锦匣形制，可启匣展诏或暂置御案） */}
      {state.tutorial?.stage === 'letter' && !showLetter && (
        <LegacyEdictNotice
          eunuchName={state.tutorial?.eunuchName ?? '王谨'}
          dynastyName={state.emperor.dynastyName}
          eraName={state.emperor.eraName}
          readCount={state.tutorial?.letterReadIds?.length ?? 0}
          onOpenEdict={() => {
            playSound('page', state.settings.muted);
            setShowLetter(true);
          }}
        />
      )}

      {/* 巡殿引导：宫城底部浮条 + 当前殿都知禀报；点击不实际入殿 */}
      {state.tutorial?.stage === 'tour' && !tourDialogOpen && (
        <TourGuideBar
          state={state}
          onNext={advanceTourStep}
          onSkip={() => {
            playSound('wood', state.settings.muted);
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
          onSkipAll={() => {
            playSound('brush', state.settings.muted);
            updateTutorial({ letterReadIds: LETTER_SECTIONS.map((s) => s.id), letterSkipped: true });
          }}
          onArchive={() => {
            playSound('seal', state.settings.muted);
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

      {/* 全局九州舆图浮层（底部 Dock 左侧独立入口唤起，左上角关闭） */}
      {showMapOverlay && (
        <StrategicMapOverlay
          state={state}
          initialFocus={mapOverlayFocus}
          enable3D={uiMode === '3d'}
          onViewModeChange={setMapOverlayViewMode}
          onClose={() => setShowMapOverlay(false)}
          onGoShumi={(focus) => {
            setShowMapOverlay(false);
            setShumiMapFocus(focus ?? null);
            handleSelectHall('shumi', 'war');
          }}
          onGoDasinong={() => {
            setShowMapOverlay(false);
            handleSelectHall('dasinong');
          }}
          onInspectOffice={openOfficeDrawer}
          onInspectOfficial={openOfficialDrawer}
          onOpenMemo={openMemo}
          onRecruit={(daoId, source, count) =>
            applyTransition(
              state,
              performFinanceAction(state, 'recruit', daoId, { source, count }),
              { kind: 'finance', actionKey: 'recruit', daoId },
              'seal'
            )
          }
          onRequestTuntianDeploy={(fromDaoId, toDaoId, troops, seasons) =>
            applyTransition(
              state,
              requestTuntianDeployAction(state, fromDaoId, toDaoId, troops, seasons),
              { kind: 'royal' },
              'drum'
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
          onDrillGuard={() =>
            applyTransition(state, drillGuardAction(state), { kind: 'campaign' }, 'drum')
          }
          onTransferGuard={(toGuard) =>
            applyTransition(state, transferGuardTroopsAction(state, toGuard), { kind: 'campaign' }, 'drum')
          }
          onOrderGreatWallSegment={(segmentId) =>
            applyTransition(
              state,
              orderGreatWallSegmentAction(state, segmentId),
              { kind: 'royal' },
              'seal'
            )
          }
          onOpenWarCouncil={(zoneId, sourceDaoId, armySource, purpose) =>
            applyTransition(
              state,
              openWarCouncilAction(state, zoneId, sourceDaoId, armySource, purpose),
              { kind: 'royal' },
              'drum'
            )
          }
          onOpenRecoverCouncil={(pfId, sourceDaoId) =>
            applyTransition(
              state,
              openRecoverWarCouncilAction(state, pfId, sourceDaoId),
              { kind: 'royal' },
              'drum'
            )
          }
        />
      )}

      {/* 作战议事弹窗提升到全局（z-50 在舆图浮层 z-40 之上）：枢密院与战守舆图均可就地开议，不重复挂载 */}
      {state.warCouncil && (
        <ShumiWarCouncilModal
          key={`${state.warCouncil.zoneId}_${state.warCouncil.sourceDaoId}_${state.warCouncil.purpose ?? ''}`}
          state={state}
          warCouncil={state.warCouncil}
          inspectors={{ onInspectOfficial: openOfficialDrawer }}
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
            applyTransition(state, withdrawWarCouncilAction(state), { kind: 'royal' }, 'seal')
          }
          onCloseWarCouncil={() => {
            playSound('wood', state.settings.muted);
            setState(closeWarCouncilAction(state));
          }}
        />
      )}

      {/* 底部居中一体化直角悬浮 Dock：左独立舆图 + 中宫城十殿 + 右合并政况与「结束本季」 */}
      {state.tutorial?.stage !== 'tour' && (
        <BottomDock
          state={state}
          activeHall={state.activeHall}
          mapOpen={showMapOverlay}
          hallBadges={hallBadges}
          activeDisasterCount={activeDisasterCount}
          longVacancies={longVacancies}
          pendingCount={pendingCount}
          advanceDisabled={isScenarioActive || hasPendingAppraisalMemorials(state)}
          advanceDisabledReason={
            isScenarioActive
              ? '东宫习政演练中，须依指引完成本阶段'
              : hasPendingAppraisalMemorials(state)
                ? '考课与更调折尚未批完，须先逐折钦定'
                : undefined
          }
          onOpenMap={() => {
            playSound('page', state.settings.muted);
            setMapOverlayFocus(null); // 底部入口仍按总览舆图打开；殿内定位走 onOpenMap(focus)
            setMapOverlayViewMode('overview');
            setShowMapOverlay((v) => !v);
          }}
          onSelectHall={handleSelectHall}
          onOpenVacancies={handleOpenVacanciesFromNav}
          onAdvanceSeason={handleAdvance}
          enable3D={uiMode === '3d'}
        />
      )}

      {scenarioModal}
    </div>
  );
}
