import { formatYear, formatEraYear } from '../utils/chrono';
import { CONSORT_PORTRAITS, isMartialOfficeHint, pickPortrait, ROYAL_PORTRAITS } from '../data/portraits';
import {
  CENTRAL_OFFICES,
  FACTION_META,
  GIVEN_NAMES,
  getAgeStage,
  getQualitativeStat,
  getQualitativeFavorDelta,
  getPulseDiagnosis,
  POSTHUMOUS_TABLE,
  RAW_GEO_TABLE,
  SEASONS,
} from '../data/staticData';
import {
  ActiveCampaign,
  AuditVisit,
  CentralOfficeId,
  Consort,
  ConsortCandidate,
  CourtQuestionId,
  CountyData,
  DaoId,
  DISASTER_SEVERITY,
  EndingTrigger,
  FactionId,
  FrontierFactionId,
  GameState,
  HistoricalRecord,
  InvestigationCase,
  InvestigationResultType,
  Memorial,
  MemorialChoice,
  RotationPlanGroup,
  Official,
  RoyalMember,
  RumorItem,
} from '../types/game';
import { generateSeasonalCourtEvents, generateGroupChainMemorials, generateJianjunPeriodicReport, resolveCourtEventMemorial } from './courtEvents';
import { maybeGenerateRebellionCrisis, REBELLION_CRISIS_ID } from './rebellionResponse';
import { gaituguiliuZone, isNanmanPacified, maybeGenerateNanmanCrisis } from './nanmanResponse';
import { recordPersonageEvent } from './personageArchive';
import { applySeasonalGroupPressure } from './groupAttitude';
import { attachToPatronFamily, applyClanReaction, designateConsortFather, isConsortClanMember } from './clanSystem';
import { isConsortBarredFromOffice } from './appointmentRedlines';
import {
  orderMarriageSearch, reportMarriageSearches, solemnizeMarriage,
  rechooseMarriage, closeMarriageSearch,
} from './marriageSystem';
import { solemnizePrinceWedding, advanceLineageBirths, generateWeddingRequests } from './lineage';
import { advanceOfficialBirths } from './officialBirthSystem';
import {
  EXAM_POOL_MULTIPLIER, OFFSPRING_POOL_CAP_RATIO, ExamCandidate,
  examScoreFor, selectExamWinners, selectWukeWinners, pickExamOffspring,
  attachBirthFamily, takeAdultOffspringOf, examDerivedRng, offspringFaction,
} from './kejuOffspringSystem';
import { evaluateEndgame } from './endgame';
import { getDifficultyConfig } from './difficulty';
import {
  advanceOccupation,
  attemptRecoverPrefecture,
  assessRecoverPrefecture,
  capitalHasFallen,
  CAPITAL_SIEGE_TURNS_REQUIRED,
  isCountyInOccupiedPrefecture,
  isFrontlineFor,
  resolveCapitalSiegeChoice,
  attemptGuardRally,
  ensureRecoveryZone,
  recoverPrefecture,
  garrisonDefenseScore,
  resolveSiegeChoice,
  dispatchReinforcement,
  isXirongPassHeld,
  isXirongPassGateOpen,
  collapseSiegesForPassRecovery,
  resolvePassDefenseChoice,
  loseXirongPass,
  onXirongPassRecovered,
  loseBeidiWallPass,
  resolveWallDefenseChoice,
  onBeidiWallPassRecovered,
} from './occupationSystem';
import {
  GREAT_WALL_SEGMENTS,
  GREAT_WALL_SEGMENT_ORDER,
  applyGreatWallRaidDelays,
  ensureGreatWallState,
  finishGreatWallSegment,
  getGreatWallState,
  isGreatWallPassHeld,
  isGreatWallStructurallyComplete,
} from './greatWallSystem';
import {
  ensureImperialGuard,
  drillImperialGuard,
  transferToGuard,
  transferFromGuard,
  GUARD_TRANSFER_BATCH,
  GUARD_MAX_TROOPS,
  computePalaceSecurity,
  refreshPalaceSecurity,
  guardDutyConflict,
} from './imperialGuardSystem';
import {
  noteBarrackDrill, advanceBarrackMood, barrackMoodLabel,
} from './barrackMood';
import { projectPlan, recordFinanceDeed, sinongQingFactor } from './sinongSystem';
import { getArmyTrait } from './armyTypeSystem';
import { isZoneReachable, zoneReachabilityNote } from '../data/zoneAdjacency';
import {
  applyPopulationLoss, breedFrontierPopulation, snapshotYearlyPopulation,
} from './frontierPopulationSystem';
import {
  reclaimWarFallow, warFallowReclaimFactor, warFallowTaxFactor,
} from './warFallowSystem';
import {
  applyTerritoryNaming,
  buildNewTerritoryOfficialMemorial,
  buildTerritoryNamingMemorial,
  generateTerritoryNameCandidates,
} from './territoryNamingSystem';
import {
  applyNewTerritoryGrace,
  buildNewTerritoryGraceMemorial,
  isNewTerritoryCounty,
  isNewTerritoryInGrace,
  newTerritoryGraceEndNote,
  newTerritoryGraceUpkeep,
  resolveAnnexDaoId,
} from './newTerritorySystem';
import {
  adjustScholarMood, cultureProjectPlan, getRitualPolicy, recordCultureDeed,
  ritualMoodDelta, scholarMoodCommonerBias, scholarMoodLoyaltyDrift, scholarMoodLabel, wenhuaOfficeFactor,
} from './cultureSystem';
import { calculateAllFactionPowers, createOfficial } from './initGame';
import { lockedFactionOfOffice } from './factionOfficeLock';
import {
  advanceEntrenchmentStreak, applyEntrenchmentCulmination,
  applyEntrenchmentSeasonalPressure, entrenchmentCrisisContent,
  entrenchmentLevel, haoqiangUnrestSource, shijiaClearLandResistanceSource,
  stripFactionPowerSeats, xunguiSupplyCostFactor,
} from './factionEntrenchment';
import {
  applyPeerageDecision,
  buildPeerageMemorial,
  guardCommanderRestrictions,
  GUARD_COMMANDER_OFFICE_ID,
  isClanKinOfficial,
  isConsortKinOfficial,
  isForbiddenHeirAppointment,
  isGuardBloodExemptFromDismissal,
  applyDynasticKinStats,
  royalPowerScore,
  royalStipendUnits,
} from './royalPeerageSystem';
import { directAppointKinPool, ensureZongzhengReserve, runDynasticKinExam } from './dynasticKinExamSystem';
import { syncKinDeathOnOfficialDeath } from './kinDeathSync';
import { eligibleGuardPrinces, installGuardCommander } from './guardCommanderRules';
import {
  applyResidenceDecision,
} from './royalResidence';
import {
  buildCoupWarningMemorial,
  applyCoupWarningDecision,
  coupReadiness,
  effectiveCoupChance,
  isCoupWindowExpired,
} from './royalCoupSystem';
import {
  buildResidencePlanMemorial,
  applyResidencePlanDecision,
  generateResidencePlanMemorials,
  arrangeResidence,
  clearFallenCrownPrince,
  maybeGenerateHeirSuccessionMemorial,
  maybeGenerateRoyalRecallMemorial,
  applyRoyalRecallDecision,
  maybeGenerateGuardReplacementMemorial,
  applyGuardReplacementDecision,
  maybeGenerateZongzhengReplacementMemorial,
  applyZongzhengReplacementDecision,
  recallPrinceFromFief,
} from './royalLifecycle';
import { SeededRng } from './rng';
import {
  advanceDiplomacy,
  maybeGenerateDiplomaticEvent,
  resolveDiplomaticEvent,
  tagDiplomacyBehavior,
  settleFrontierMarkets,
  openFrontierMarket,
  resolveFactionRivalry,
  ensureFactionRelations,
  getDiscordRecommendation,
  sowDiscord,
} from './diplomacy';
import {
  resolveSeasonBattle,
  recoverTroops,
  resurgentRemnants,
  applyPostWarSettlement,
  resolveVictorySpoils,
  CAMPAIGN_VICTORY_SCORE,
  collectCampaignSubordinateIds,
  campaignSubordinates,
  subordinateDeathChance,
} from './warfare';
import { rankKejuAdmitted } from './kejuRanking';
import {
  officialOrigin, teachingRequiredFor, hasCompletedTeaching, originAppointmentCheck, isMilitaryTrackOffice, clerkTrackOf, yinTrackOf, isMeritOrigin, candidatePinGrade, isShizhongShijiaActingExempt,
} from './officialOrigin';
import { isFrontierCommandOffice } from './appointmentRedlines';
import { commanderDeathRisk, deathCauseNote } from './commanderDeath';
import {
  advanceHarem,
  decayProbeMarks,
  maybeGenerateHaremEvent,
  resolveHaremEvent,
  resolveCorruptionChain,
  closeCorruptionChain,
  recordStanceSignal,
} from './v12Systems';
import {
  settleTaxSystem,
  levyTax,
  remitTax,
  grantTaxRemission,
  recordTaxArrears,
  ADDITIONAL_TAX_DEFS,
  assessTaxResistance,
  canLevyTax,
  AdditionalTaxDef,
  isDaoRemitted,
  getAusterityPenalty,
} from './taxSystem';
import { AdditionalTaxId, CourtDebate, TuituiTarget } from '../types/game';
// ==== 玩家主动廷议 ====
import { conveneActiveDebate, resolveActiveDebate } from './activeDebateSystem';
import { getActiveDebateEvent } from '../data/activeDebateEventsData';
import {
  bandOfDebate, choiceBehaviorTags, debateFavorDelta, initializeDebateMeta, resolveNominationCeremonialVeto,
  resolveStrongPushVeto, topicBehaviorTags, tryReshapeSeat,
} from './debateStanceResolver';
import { parseNominationChoice, tuituiOfficeLabel } from './courtNominationSystem';
import { gradeOfOffice, hasGradeCredential, isDeputyShumishiTransferForbidden, isNextCareerStepOffice, postWeight } from './promotionRules';
import { isSameOfficeKindForTenure } from './careerRoutes';
import { progressivePromotionCheck } from './vacancyEligibility';
import {
  hasPendingAppraisalMemorials,
  hasPendingFirstBatchAppraisalMemorials,
  hasTurnRotationMemorials,
} from './seasonChecklist';
// ==== 三法司会审（御史弹劾 → 刑部主持 → 定罪） ====
import {
  buildImpeachmentMemorial, createImpeachmentCase, pickAutoImpeachmentTarget,
  reportImpeachments, closeImpeachment, transferDossiersToCase, scanHuangchengsiTransfers,
  impeachmentSignerShort,
} from './impeachmentSystem';
import { countyCrimeForCause, evidenceTextIsHard } from './offenseSystem';
import { getDossierStatus, isIntelStale } from './dossierView';
import {
  SENTENCE_LABEL, isSentenceChoice, sentencePunishment, sentenceTierForChoice,
} from './punishmentSystem';
// ==== 改版新引擎 ====
import { buildSacrificeReminder, performSacrifice, canPerformSacrifice } from './templeSystem';
import {
  buildAccessionMemorials,
  buildConsortReplacementMemorial,
  buildHaremExpansionMemorial,
  buildHeirPrimaryMemorial,
  createConsortClan,
  createConsortFromCandidate,
  recordPredecessorAnnalsFromShiyi,
  generatePredecessorEnding,
} from './accessionEvents';
import { generateQuarterlyAudits, buildAuditReminder } from './auditSystem';
import {
  accumulateAnnualLedger, archiveAnnualLedger, archiveAnnualRecord, buildGrandCourt, buildStandingDebate, buildStandingDebates,
  processAudienceArrivals, orderAudienceAction,
} from './courtCeremony';
import { generateSummonDialogue, getStatRange, getFactionHint, buildConfrontation, exchangeHasPublicIssue } from './summonDialogue';
import {
  getDebateEvent, resolveEventTargetDaos, applyDebateEventEffect,
  applyStanceFavor, recordDebateChronicle, buildEventDebate,
} from './debateEvents';
import { recordLocalBriefSnapshots, computeLocalBrief } from './localBrief';
import { delegatePendingMemorials, buildCouncilReport } from './councilSystem';
import {
  openCareer,
  closeCareer,
  registerVacancy,
  generateCentralNominationRequest,
  maybeGenerateDeferredEmergencies,
  generateHighOfficeRecommendation,
  generateHighOfficeRecommendations,
  generatePrefectureRecommendation,
  generateLongVacancyRecommendation,
  generateActingReview,
  nominationActingDecision,
  tickCareerSeasons,
  actingLabel,
  dropActingLabel,
  eligibleCandidatesForOffice,
} from './nominationSystem';
import { planVacancyBackfillChain } from './vacancyBackfill';
import { upgradeIntelligence, intelligenceCommand, bribeOfficial, processIntelligenceSeason, chargeZhongshiEunuchPower, noteZhongshiDossier, noteRecommendationIntel, approveIntelEstablishment, pushSeasonNotice, demoteReporterReliability, IntelCommand } from './imperialIntelligence';
import { refreshCaseIntegrityNote } from './evidenceIntegrity';
import {
  rollDisasterSeverity, rollConcealment, severityOf, applySeasonalDisasterEffects,
  reportDisasterIntel, buildDisasterUrgentMemorial, buildConcealmentRumor, recordDisasterOccurrence, updateDisasterYearEntry,
  settleDisasterInquiries, dispatchDisasterInquiry, resolveDisasterInquiryMemorial, relieveDisaster, reliefCostFor,
} from './disasterSystem';
import { buildMinisterDossier, buildMinisterShiyiMemorial, recordMinisterShiyi, hasHighGradeService, hasCleanRecord, highestOfficeLabel, wasVerifiedConviction } from './ministerShiyi';
import { namedOfficeSender } from './officeLabel';
import { isSangongEligible, eligibleSangongTitle, vacantSangongTitle, vacantSangongTitles, buildSangongMemorial, promoteToSangong, restoreSangong, sangongRestoreOptions, returnElderToSangong, settleSangongSalaries, isNationalCrisis, SANGONG_QUARTERLY_SALARY } from './sangongSystem';
import {
  HONORARY_RANK_BY_NAME, HONORARY_RANKS, eligibleHonoraryRank, buildHonoraryPromotionMemorial,
  promoteToHonoraryRank, releaseHonoraryRank, settleHonorarySalaries, honoraryRestoreVacancies,
  honoraryRestoreCost, nextHonoraryRestoreTimes,
} from './honoraryRankSystem';
import { evaluateRetirement, buildRetirementMemorial, isStationInWar } from './retirementRules';
import { calculateOfficialSalaries, calculateRetirementPensions, calculateReserveStipends, freezeRetirementHalfSalary } from './salarySystem';
import { resolveRotation, collectRotationDue, buildRotationPlans, rotationReportBody, rotationLine, type RotationDueEntry, type RotationAppointProbe } from './rotationSystem';
import {
  planAppraisalCycle, applyAppraisalDecisions, applyForcedPromotions,
  applyContestedSlotChoice, type AppraisalCyclePlan,
} from './appraisalCyclePlanner';
import {
  isDaizhi, daizhiList, markDaizhi, markDemotedDaizhi, clearDaizhi,
  DAIZHI_WAIT_SEASONS, daizhiEffectiveGrade,
  daizhiGradeEligible, daizhiTitleForOffice,
} from './daizhiSystem';
import { vacancyEligibility } from './vacancyEligibility';
import { DIRECT_APPOINT_OFFICE_IDS } from './directAppointmentOffices';
import { settleConfidants, confidantOriginLabel } from './confidantSystem';
import { generateGuanfengRotation, generateGuanfengVacancyRecommendation, appointGuanfeng } from './guanfengSystem';
import { generatePrinceNameCandidates, generatePrincessNameCandidates, applyRoyalName } from './royalNaming';
import {
  maybeTriggerDisobedience,
  inferDecreeImpact,
  persuasionSuccessRate,
  recordConduct,
} from './personalitySystem';
import {
  generateYinPetition,
  refreshYinLedger,
  resetYinAnnualQuota,
  recruitMeritSoldier,
  settleYinEntrant,
  yinAcademyForStats,
  generateNanyinPetition,
  registerNanyinForFallen,
  rectifyLegacyYinMemorials,
} from './yinSystem';
import { supplementClerkReserve } from './clerkReserveSupplement';
import { generateEunuchSupplementMemorial, approveEunuchSupplement } from './eunuchReserveFallback';
import {
  WUKE_ZHENG_QUOTA, WUKE_EN_QUOTA, isWukejuDue, wukejuFactionPlan, rankWukeAdmitted,
  wukejuTeachingRequired, hasCompletedWukejuTeaching, wukejuTeacherBonus, wukejuTeacherName, wukejuRng,
} from './wukejuSystem';
import { settleSinecureAssignees, generateSinecureRecallMemorial, sinecureAvailability } from './sinecureSystem';
import {
  buildWarCouncil,
  buildImperialGuardCouncil,
  getShumiChief,
  shumishiWillVeto,
  buildShumishiVetoReason,
  tuntianDeployVetoAssessment,
  applyTuntianDelta,
  issueWarEdict,
  settleWarEdictOutcome,
  buildCourtDebate,
  DebateTopic,
  warEdictExecutionFactor,
} from './powerSystem';
import {
  snapshotAuthorityMetrics, judgeAuthorityOutcome, applyAuthorityOutcome, authorityOutcomeNote,
} from './imperialForceSystem';
import { shumiFactionCollusion } from './shumiFactionCollusion';
import { adjustFavor } from './favorSystem';
import { noteDutyDeed, noteShumiDuty } from './dutyDeeds';
import {
  isTurnActionUsed, markTurnAction, settleTurnScopedActions, turnActionKey,
} from './turnScope';
import {
  accrueRefugeeCurrents, recordRefugeeCurrent,
} from './refugeeCurrents';

/** 工程竣工记功用的简短名目 */
const PROJECT_TYPE_LABEL: Record<string, string> = {
  land_survey: '清丈', register_population: '编审', water_works: '水利', fortify_border: '城防',
  publish_classics: '刊经史', found_school: '兴学', compile_history: '修史',
};

/** 玩家主动操作使用的稳定散列：派生独立 RNG，不直接用主种子裸掷骰。 */
function stableHash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 枢密使封驳后玩家收回成命的目标锁（编码 turn:zoneId），按季自动失效。 */
function warVetoTargetKey(turn: number, zoneId: string): string {
  return `${turn}:${zoneId}`;
}

function isWarVetoTargetLocked(state: GameState, zoneId: string): boolean {
  return (state.warVetoLockedTargets ?? []).includes(warVetoTargetKey(state.turn, zoneId));
}

function lockWarVetoTarget(state: GameState, zoneId: string): void {
  const key = warVetoTargetKey(state.turn, zoneId);
  if (!(state.warVetoLockedTargets ?? []).includes(key)) {
    state.warVetoLockedTargets = [...(state.warVetoLockedTargets ?? []), key];
  }
}

/** 宣战状态读取。旧档无 warState 者按"已在战争"豁免，保护老进度。 */
export function isFactionAtWar(state: GameState, factionId: FrontierFactionId): boolean {
  return state.diplomacy?.[factionId]?.warState !== 'peace';
}

/** 对方是否已挑衅（背盟/记仇深/威胁高四阶）——是则皇帝可径下诏宣战，否则须廷议授权 */
export function isFactionProvocative(state: GameState, factionId: FrontierFactionId): boolean {
  const rel = state.diplomacy?.[factionId];
  if (!rel) return false;
  const threat = state.frontiers?.[factionId]?.threatLevel ?? 0;
  return (rel.breachCount ?? 0) >= 1 || (rel.grudge ?? 0) >= 40 || threat >= 4;
}

/** 宣战：设 warState='war' 并记录起始季。主动启衅须廷议授权；对方挑衅可径下诏。 */
export function declareWarOnFaction(prevState: GameState, factionId: FrontierFactionId): GameState {
  const state = cloneState(prevState);
  const rel = state.diplomacy?.[factionId];
  if (!rel) { state.toastMessage = '无此外交对象。'; return state; }
  if (rel.warState === 'war') { state.toastMessage = '已与此族交战。'; return state; }
  // 主动启衅需廷议"和战之议"授权；对方挑衅（背盟/深仇/高威胁）皇帝可径下诏
  if (!isFactionProvocative(state, factionId) && !(state.warDebateAuthorization ?? []).includes(factionId)) {
    state.toastMessage = `与${state.frontiers[factionId]?.name ?? '该族'}并无挑衅，主动启衅须先经廷议"和战之议"授权。`;
    return state;
  }
  rel.warState = 'war';
  rel.warStartTurn = state.turn;
  // 宣战即废互市、盟约归零、和亲失效
  rel.covenant = 0;
  rel.market = undefined;
  rel.marriageAlliance = undefined;
  addChronicle(state, '军务', `朝廷下诏宣讨${state.frontiers[factionId]?.name ?? '该族'}，互市断绝、盟约作废。`, true);
  state.toastMessage = `已下诏宣讨${state.frontiers[factionId]?.name ?? '该族'}；宣战期间方可羁縻、占领其地。`;
  return state;
}

/** 廷议"和战之议"通过：授权主动启衅宣战（由廷议裁决折调用）。 */
export function authorizeWarDebate(prevState: GameState, factionId: FrontierFactionId): GameState {
  const state = cloneState(prevState);
  const list = state.warDebateAuthorization ?? [];
  if (!list.includes(factionId)) state.warDebateAuthorization = [...list, factionId];
  addChronicle(state, '政事', `廷议和战之议既定，授权朝廷可主动启衅讨${state.frontiers[factionId]?.name ?? '该族'}。`, true);
  return state;
}

/** 议和：结束战争状态，恢复和平（羁縻/占领不因此自动放弃）。 */
export function makePeaceWithFaction(prevState: GameState, factionId: FrontierFactionId): GameState {
  const state = cloneState(prevState);
  const rel = state.diplomacy?.[factionId];
  // 旧档 warState 缺省视作"已在战争"，故 undefined 与 'war' 均可议和
  if (!rel || (rel.warState !== 'war' && rel.warState !== undefined)) { state.toastMessage = '当前并未与此族交战。'; return state; }
  rel.warState = 'peace';
  addChronicle(state, '军务', `朝廷下诏与${state.frontiers[factionId]?.name ?? '该族'}议和，边地战事告一段落。`, true);
  state.toastMessage = `已与${state.frontiers[factionId]?.name ?? '该族'}议和；此后出兵只能惩创，不得占地。`;
  return state;
}

/** 跨季时清掉旧季目标锁与通用动作节流台账，避免台账无限增长。 */
function settleTurnScopedLocks(state: GameState): void {
  const turnPrefix = `${state.turn}:`;
  state.warVetoLockedTargets = (state.warVetoLockedTargets ?? []).filter((k) => k.startsWith(turnPrefix));
  state.tuntianDeployVetoLockedKeys = (state.tuntianDeployVetoLockedKeys ?? []).filter((k) => k.startsWith(turnPrefix));
  settleTurnScopedActions(state);
}
import {
  noteFactionGrudge, settleFactionGrudge, factionMemorySentence,
  appeaseFavorMultiplier, suppressFavorMultiplier,
} from './factionMemory';
import {
  noteEunuchSuppression, noteEunuchAppeasement, settleEunuchSuppression,
} from './eunuchSuppression';
import { clerkClearLandSource } from './clerkReliability';
import {
  adjustRecommendationCredit, recommendationCreditLabel, decayRecommendationCredits,
  recommendationDoubtSource, recommendationImpeachmentHeatSource, findRecommender,
} from './recommendationCredit';
import { clampP2Modifier, P2_FLAGS } from './p2Modifiers';
import { runSeasonValidation } from './stateValidation';
import { applyNationalPolicyChoice, nationalPolicyModifierSource } from './nationalPolicy';
import {
  noteCrisisStanceTrend, noteHeavyMinisterStanceTrend, settleFactionStanceTrend,
  factionStanceTrendSentence,
} from './factionStanceTrend';
import {
  notePrincelyHouse, settlePrincelyHouse,
} from './princelyHouse';
import type { NationalPolicyId } from '../types/game';
import {
  advanceGentryPatterns, forceGentryPatternRefresh,
  gentryClearLandResistanceSource, gentryLocalUnrestSource,
  shouldGentrySecurityWobble, gentryHiddenLandGrowth,
} from './gentryPattern';
import {
  advanceCountyAttachments, countyAttachmentUnrestSource, consumeCountyTransferShocks,
  onCountyMagistrateAppointment, onCountyMagistrateVacated,
} from './countyAttachment';
import {
  advanceLocalCaseBacklogs, localCaseBacklogUnrestSource, maybeFlareCountyCases,
} from './localCaseBacklog';
import { addTaggedChronicle, tagRecentChronicle } from './eventTag';
import { applyAppraisalConsequence, dismissAppraisalOfficial } from './appraisalConsequence';
import { findDemotionVacancy } from './demotionPlacement';
import { isHeavyPunishment, checkHeavyPunishmentEvidence } from './heavyPunishmentEvidence';
import {
  runAnnualAppraisal, appraisalRank, isAppraisalTenureEligible,
} from './governanceAppraisal';
import { ensureCountyOfficial } from './countyOfficialEntity';
import { ensureCountyMarshal, normalizeCountyMarshalOfficeIds } from './countyMarshalEntity';
import { vacateCountySeat, fillCountySeat, syncCountyOfficialSnapshot } from './countySeatSync';
import { effectiveStats } from './officialCapacity';
import { noteJuannaEarmark } from './juannaEarmark';
import { ECONOMY_SCALE, financeCost, isTreasuryDeficit, treasuryDeficitAmount, chargeTreasury } from './economyScale';
import {
  buildTransportQuotes, executeTransport, localGrainNeed, localGrainBurden, transportGap,
  BORDER_LOCAL_COLLECT_RATIO, TRANSPORT_BUFFER_SEASONS,
  TransportQuote, describeTransportRules,
} from './supplyTransfer';
import {
  SIX_MINISTRIES,
  hubuFactionFactor,
  examFraudFactor,
  edictBypassPenaltyFactor,
  accumulateCourtEdictCaution,
  applyMinistryVacancyPenalties,
  applyBingbuMoraleTier,
} from './ministrySystem';
import {
  prepareMinistryAgenda,
  settleMinistryAgendaReport,
  settleMinistryAgendaStage,
} from './ministryAgendaSystem';
import {
  prepareSinongOutlineYear,
  settleSinongOutlineReport,
  sinongOutlineActionFactor,
  sinongOutlineGreenSproutAdjustment,
  sinongOutlineRefugeeBonus,
  sinongOutlineReliefAdjustment,
} from './sinongOutlineSystem';
import {
  magistrateTaxFactor, anfuAdminFactor, marshalPatrolFactor, marshalCorruptionLeak,
  guanfengSurveyTargets, guanfengSurveyScope, guanfengHiddenLandDelta, royalStipendEffect,
  observerIntelFactor, prefectureCivilEffect, prefectureMilitaryDaoFactor,
  shumiFushiAuditFactor, sangongCounselEffect,
  zhongshiFieldworkProfile, neishiEdictDistortionFactor, borderSubsidySavings,
} from './officeDutySystem';
import {
  supervisorProfile, fieldSupervisorBenefits, chastenedSupplyRelief,
} from './supervisorEffect';

/**
 * 皇帝亲生子女在世人数上限（不含远支宗室与外戚）。
 * 配合一后五妃扩容，由 12 提至 16。
 * 改为按 alive 计数——夭折/病故的皇子皇女即时释放名额
 * 避免连续丧子后生育名额被永久占用而致绝嗣；总数另由后妃胎次上限约束。
 * 此为内部设定，不对玩家展示具体数字，以免破坏代入感。
 */
const MAX_IMPERIAL_CHILDREN = 16;

function cloneState(state: GameState): GameState {
  return structuredClone(state);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * 嫡庶储位压力结算。
 * - 有嫡子成年且太子非嫡（或储位空悬）：每四季五派各 -2
 * - 已立庶子而嫡子仍在：视为「立庶弃嫡」，立即五派各 -4（仅一次）
 * - 嫡长已正位：+1 一次性安抚（仅首次转正）
 * 返回本季应施加到每派 favor 的增量。
 */
function settleHeirPressure(state: GameState): number {
  const adultEligible = state.royals.filter(
    (r) => r.alive && r.relation === '皇子' && r.age >= 16 && r.isLegitimate === true
  );
  if (adultEligible.length === 0) return 0;
  const crown = state.royals.find((r) => r.isCrownPrince && r.alive);
  if (crown && adultEligible.some((r) => r.id === crown.id)) return 0; // 已立嫡，无压力

  const last = state.emperor.lastHeirPressureTurn ?? 0;
  if (crown && crown.isLegitimate !== true && last !== state.turn) {
    // 立庶弃嫡：立即重罚一次
    state.emperor.lastHeirPressureTurn = state.turn;
    return -4;
  }
  if (state.turn - last < 4) return 0;
  state.emperor.lastHeirPressureTurn = state.turn;
  return -2;
}

/**
 * 战败减丁：按道或按府削减去世在册人丁（田亩不因此减少），并记入编年。
 * 只作用于尚在朝廷版图的县；失守县另行在 fallPrefecture 内处理。
 */
export function applyDefeatPopulationLoss(
  state: GameState,
  opts: { daoId?: DaoId; prefectureId?: string; rate: number; reason: string }
): number {
  const { daoId, prefectureId, rate, reason } = opts;
  let total = 0;
  Object.values(state.counties).forEach((c) => {
    if (c.isFrontierFort) return;
    if (daoId && c.daoId !== daoId) return;
    if (prefectureId && c.prefectureId !== prefectureId) return;
    if (isCountyInOccupiedPrefecture(state, c.id)) return;
    const pop = c.registeredPop ?? Math.round(c.taxBase * 12);
    const cut = Math.max(1, Math.round(pop * rate));
    c.registeredPop = Math.max(0, pop - cut);
    total += cut;
  });
  if (total > 0) {
    addChronicle(state, '军务', `${reason}，在册丁口折损约 ${total.toLocaleString()} 口。`, true);
  }
  return total;
}

/**
 * 道所对应的异族战事压力（0-100），用于人口增长抑制。
 * 仅按异族入侵入口道取压力：朔方←北狄、瀚宁←西戎、泰宁/承平/宣和←南蛮（白夷峒在泰州）。
 * 京畿/青澜为腹地，无异族入口，不因战事压力抑制人口增长
 * （敌人真打进来时的减丁由州府失守逻辑处理）。
 */
function warPressureForDao(state: GameState, daoId: DaoId): number {
  const f = state.frontiers;
  if (!f) return 0;
  let base = 0;
  switch (daoId) {
    case 'shuofang': base = f.beidi?.pressure ?? 0; break;
    case 'hanning': base = f.xirong?.pressure ?? 0; break;
    case 'taining': base = f.nanman?.pressure ?? 0; break;
    case 'chengping': base = f.nanman?.pressure ?? 0; break;
    case 'xuanhe': base = f.nanman?.pressure ?? 0; break; // 白夷峒所在宣和道
    default: break;
  }
  // 围城本身也是战事压力——丁损进入动态基数后
  // 被围期间人口年增被压至近零；解围后压力回落，照常缓慢恢复。
  const siegePressure = (state.sieges ?? [])
    .filter((s) => s.daoId === daoId && !state.prefectures[s.prefId]?.occupiedBy)
    .reduce((max, s) => {
      const tierBonus = s.lastTier === '猛攻' ? 15 : s.lastTier === '相持' ? 5 : 0;
      return Math.max(max, 40 + s.elapsedSeasons * 8 + tierBonus);
    }, 0);
  // 京兆旧制无 FrontierSiege 对象，用 doomTurns 推同样口径的压力。
  const capitalPressure = daoId === 'jingji' && (state.doomTurns ?? 0) > 0
    ? Math.min(100, 40 + (state.doomTurns ?? 0) * 8 + 10)
    : 0;
  return clamp(Math.max(base, siegePressure, capitalPressure), 0, 100);
}

/**
 * 战后军报知会折。出兵/耗银/耗粮/战死/逐季战况皆玩家侧已发生成本，公开不违黑箱
 * 不含我敌战力比、胜率等内部值。单「御览存档」选项，resolved:false 占一次圣听后归档。
 */
function pushWarReportMemorial(
  state: GameState,
  cmp: ActiveCampaign,
  outcome: '大捷' | '克捷' | '失利' | '溃退',
  resultLine: string
): void {
  const led = cmp.warLedger;
  if (!led) return; // 旧档/无台账战役不发军报，避免空表
  const seasonLines = led.seasons
    .map((s) => `第${s.turn}季·${s.tier ?? '战事'}：阵亡约${s.deaths.toLocaleString()}人——${s.note}`)
    .join('\n');
  // 主帅阵亡单列明载死因，不再让玩家到编年/辅臣录里"事后发现"
  const fallenLine = cmp.commanderKilled
    ? `主帅：${cmp.commanderName}力战殉国——${cmp.commanderDeathCause ?? '战阵失利'}；恤谥另折奏闻。\n`
    : '';
  const warSeasons = Math.max(1, led.seasons.length);
  const perTroopGrain = led.committedTroops > 0
    ? (led.grainSpent / led.committedTroops).toFixed(1)
    : '—';
  // 战后打扫战场、核验军功可知明细；旧档无这些字段则不显示，避免凭空杜撰。
  const lootSilver = Math.max(0, Math.round(led.lootSilver ?? 0));
  const lootGrain = Math.max(0, Math.round(led.lootGrain ?? 0));
  const hasSpoils = led.enemyKills != null || led.lootSilver != null || led.lootGrain != null;
  const spoilsLine = hasSpoils
    ? `斩获：约${(led.enemyKills ?? 0).toLocaleString()}人（打扫战场、核验军功）；\n` +
      `缴获：折银${lootSilver.toLocaleString()}两、粮${lootGrain.toLocaleString()}石（仅补军资之一部，不充赢利）；\n` +
      `净耗：银${Math.max(0, Math.round(led.silverSpent) - lootSilver).toLocaleString()}两、粮${Math.max(0, Math.round(led.grainSpent) - lootGrain).toLocaleString()}石；\n`
    : '';
  const body =
    `臣谨奏：征讨${cmp.zoneName}之役已毕，谨将兵籍钱粮出入如实奏闻：\n` +
    `出兵：${led.committedTroops.toLocaleString()}人（${cmp.commanderName}统率，${cmp.armyType}）；\n` +
    fallenLine +
    `耗银：${Math.round(led.silverSpent).toLocaleString()}两（开拔、逐季补给等，${warSeasons}季累计）；\n` +
    `耗粮：${Math.round(led.grainSpent).toLocaleString()}石（行军粮饷并逐季军粮，${warSeasons}季累计，折合每兵约${perTroopGrain}石）；\n` +
    `战死：约${led.deaths.toLocaleString()}人；\n` +
    spoilsLine +
    `战果：${outcome}——${resultLine}。\n` +
    `历季战况：\n${seasonLines || '（无逐季记录）'}\n` +
    `以上为整场战役累计，非单季之数。伏乞陛下御览存档。`;
  state.memorials.unshift({
    id: `mem_war_report_${state.turn}_${cmp.id}`,
    turn: state.turn,
    kind: 'war_report',
    title: `${outcome}·${cmp.zoneName}战役军报`,
    senderName: cmp.commanderName,
    senderOffice: `${cmp.zoneName}前线`,
    senderFaction: 'xungui',
    zoneId: cmp.zoneId,
    urgent: false,
    body,
    resolved: false,
    choices: [{ id: 'ack', label: '御览存档', costEnergy: 0, hint: '知会军报，朱批归档', style: 'secondary' }],
  });
}

/**
 * 主帅阵亡清槽。中央官（殿前司/枢密等）与地方职一律清 holderId
 * 并登记死亡空缺，避免"死人占职"。抽成导出函数供专项诊断覆盖中央官分支。
 */
export function clearFallenCommanderSlot(state: GameState, off: Official): void {
  const oid = off.officeId;
  if (!oid) return;
  if (oid in state.centralOffices) {
    state.centralOffices[oid as CentralOfficeId].holderId = null;
    registerVacancy(state, oid, 'battle_death');
  } else if (state.localOffices[oid]) {
    state.localOffices[oid].holderId = null;
    registerVacancy(state, oid, 'battle_death');
  }
}

/**
 * 随军武官阵亡清槽。府州军武职（pf:*:mil）在 localOffices
 * 县尉/寨堡在 county 平铺字段；按容器分别清，登记战死空缺，幂等。
 */
function clearFallenSubordinateSlot(state: GameState, off: Official): void {
  const oid = off.officeId;
  if (oid && /^pf:[^:]+:mil$/.test(oid) && state.localOffices[oid]) {
    state.localOffices[oid].holderId = null;
    registerVacancy(state, oid, 'battle_death');
  } else {
    vacateCountySeat(state, off, 'battle_death');
  }
}

export function addChronicle(
  state: GameState,
  category: HistoricalRecord['category'],
  summary: string,
  notable = false
): void {
  state.chronicle.unshift({
    turn: state.turn,
    year: state.year,
    season: state.season,
    category,
    summary,
    notable,
  });
  if (state.chronicle.length > 180) {
    state.chronicle.length = 180;
  }
}

function addRumor(
  state: GameState,
  source: RumorItem['source'],
  text: string,
  relatedFaction?: FactionId
): void {
  let seq = state.rumors.length + 1;
  let id = `rm_${state.turn}_${seq}`;
  while (state.rumors.some((r) => r.id === id)) {
    seq += 1;
    id = `rm_${state.turn}_${seq}`;
  }
  state.rumors.unshift({
    id,
    turn: state.turn,
    source,
    text,
    relatedFaction,
  });
  if (state.rumors.length > 40) {
    state.rumors.length = 40;
  }
}

/**
 * V1.2：粮银折兑——古代商品经济不发达，粮食是硬通货，可当银两使用（以物易物）。
 * 比价 3 石 = 1 两；单季折粮总额不得超过当季初始支出的 100%（原 40% 不足以支撑秋冬两季，V1.5 放宽）
 * 银两不可替代粮食。返回实际折粮数；调用方在扣银前调用，银不足部分自动由粮仓补足。
 */
const GRAIN_PER_SILVER = 3;
const GRAIN_SUBSTITUTE_CAP_RATE = 1.0;

/** 当季可用的折粮额度（石）——按当季财政支出规模计算，每季刷新 */
function grainSubstituteBudget(state: GameState): number {
  const baseExpense = Math.max(160000, state.lastSeasonExpense || 320000);
  return Math.round(baseExpense * GRAIN_SUBSTITUTE_CAP_RATE);
}

/** 从国库粮中折兑银两；返回 { silverFromGrain, grainSpent } */
function substituteSilverWithGrain(state: GameState, neededSilver: number): { silverFromGrain: number; grainSpent: number } {
  if (neededSilver <= 0 || state.treasury >= neededSilver) return { silverFromGrain: 0, grainSpent: 0 };
  const shortfall = neededSilver - Math.max(0, state.treasury);
  const capSilver = Math.floor(grainSubstituteBudget(state) / GRAIN_PER_SILVER);
  const substitutable = Math.min(shortfall, capSilver, Math.floor(state.grain / GRAIN_PER_SILVER));
  if (substitutable <= 0) return { silverFromGrain: 0, grainSpent: 0 };
  const grainSpent = substitutable * GRAIN_PER_SILVER;
  state.grain -= grainSpent;
  state.treasury += substitutable;
  state.grainUsedForSilver = (state.grainUsedForSilver ?? 0) + grainSpent;
  return { silverFromGrain: substitutable, grainSpent };
}

/** 统一扣银入口：银不足时按比价折粮补足；返回是否付得起 */
function paySilver(state: GameState, amount: number, label = '此项开销'): boolean {
  if (amount <= 0) return true;
  if (state.treasury >= amount) {
    state.treasury -= amount;
    return true;
  }
  // 原子预判：折粮前先确认缺口在单季额度与常平仓实粮内，避免折粮后才发现不足留下半扣状态
  const shortfall = amount - state.treasury;
  const capSilver = Math.floor(grainSubstituteBudget(state) / GRAIN_PER_SILVER);
  if (shortfall > capSilver || shortfall * GRAIN_PER_SILVER > state.grain) {
    state.toastMessage = `国库银两与可折粮皆不足（需 ${amount.toLocaleString()} 两，每 3 石折 1 两且单季折粮有限）。`;
    return false;
  }
  const { silverFromGrain, grainSpent } = substituteSilverWithGrain(state, amount);
  // substituteSilverWithGrain 已将折得银计入 state.treasury，此处仅扣本次开销；切勿再叠加 silverFromGrain 造成重复入账
  state.treasury -= amount;
  if (grainSpent > 0) {
    addChronicle(state, '政事', `以常平仓粮 ${grainSpent.toLocaleString()} 石折银 ${silverFromGrain.toLocaleString()} 两，充${label}。`, false);
  }
  return true;
}

function collectUsedNames(state: GameState): Set<string> {
  const s = new Set<string>([`${state.emperor.surname}${state.emperor.emperorName}`]);
  Object.values(state.officials).forEach((o) => s.add(o.name));
  Object.values(state.counties).forEach((c) => {
    if (c.magistrateName) s.add(c.magistrateName);
  });
  state.royals.forEach((r) => s.add(r.name));
  return s;
}

/** 县官席位 ID：知县=county:<id>，县尉=county:<id>:marshal */
export function parseCountySeatOfficeId(officeId: string): { countyId: string; seat: 'magistrate' | 'marshal' } | null {
  const m = /^county:([^:]+)(?::(marshal))?$/.exec(officeId);
  if (!m) return null;
  return { countyId: m[1], seat: m[2] === 'marshal' ? 'marshal' : 'magistrate' };
}

export function isCountySeatOfficeId(officeId: string): boolean {
  return parseCountySeatOfficeId(officeId) !== null;
}

/** 鼎甲／军功首功直授选项是否仍可施行：候缺者仍在册且未授他职，县阙仍空且未陷敌。 */
function isTopRankDirectChoiceOpen(
  state: GameState,
  p: { officeId: string; candidateId: string } | undefined,
): boolean {
  if (!p) return false;
  const cand = state.officials[p.candidateId];
  const seat = parseCountySeatOfficeId(p.officeId);
  if (!cand || !seat) return false;
  if (!['reserve', 'retired', 'demoted'].includes(cand.status)) return false;
  if ((state.appointedOfficesThisTurn ?? []).includes(p.officeId)) return false;
  const county = state.counties[seat.countyId];
  if (!county) return false;
  if (state.prefectures[county.prefectureId]?.occupiedBy) return false;
  if (seat.seat === 'marshal' && county.type !== '县') return false;
  const filled = seat.seat === 'marshal' ? Boolean(county.marshalId) : Boolean(county.magistrateId);
  return !filled;
}

export function countySeatOfficeId(countyId: string, seat: 'magistrate' | 'marshal' = 'magistrate'): string {
  return seat === 'marshal' ? `county:${countyId}:marshal` : `county:${countyId}`;
}

export function getOfficeMeta(officeId: string, state: GameState): {
  label: string;
  preferredFactions: FactionId[];
  lockedFaction?: FactionId;
  isFrontierMilitary: boolean;
  isCentral: boolean;
  cannotPromoteToShumishi?: boolean;
  forbiddenHeir?: boolean;
} {
  // 提举皇城司：皇帝爪牙，不属常规中央官署、不上朝、不属内廷，仅皇城司可见。
  // 单独识别，避免落入下方地方武职分支拼出「undefined兵马都监」。
  if (officeId === 'chenghuangsi') {
    return {
      label: '提举皇城司',
      preferredFactions: ['imperial'],
      lockedFaction: lockedFactionOfOffice(officeId, state),
      isFrontierMilitary: false,
      isCentral: true,
    };
  }
  const countySeat = parseCountySeatOfficeId(officeId);
  if (countySeat) {
    const county = state.counties[countySeat.countyId];
    const countyDao = county ? state.daos[county.daoId as DaoId] : undefined;
    const countyFrontier = Boolean(countyDao?.isFrontier);
    if (countySeat.seat === 'marshal') {
      return {
        label: county ? `${county.name}县尉` : '县尉',
        preferredFactions: countyFrontier ? ['xungui'] : ['xungui', 'shijia', 'haoqiang'],
        lockedFaction: lockedFactionOfOffice(officeId, state),
        isFrontierMilitary: countyFrontier,
        isCentral: false,
      };
    }
    const title = county ? (county.type === '寨' ? '寨主' : county.type === '堡' ? '堡监押' : '知县') : '知县';
    // 仅边寨主/堡监押属边境武职锁勋贵；边境道常规知县为文职，不限派系、非兵权
    const frontier = countyFrontier && Boolean(county?.isFrontierFort);
    return {
      label: county ? `${county.name}${title}` : title,
      preferredFactions: frontier ? ['xungui'] : ['qingliu', 'shijia', 'haoqiang'],
      lockedFaction: lockedFactionOfOffice(officeId, state),
      isFrontierMilitary: frontier,
      isCentral: false,
    };
  }
  if (officeId in CENTRAL_OFFICES) {
    const def = CENTRAL_OFFICES[officeId as CentralOfficeId];
    return {
      label: def.name,
      preferredFactions: def.preferredFactions,
      lockedFaction: def.lockedFaction,
      isFrontierMilitary: false,
      isCentral: true,
      cannotPromoteToShumishi: def.cannotPromoteToShumishi,
      forbiddenHeir: def.forbiddenHeir,
    };
  }
  // Local office format: dao:<daoId>:<role> or pf:<pfId>:<role>
  const parts = officeId.split(':');
  if (parts[0] === 'dao') {
    const daoId = parts[1] as DaoId;
    const role = parts[2];
    const dao = state.daos[daoId];
    const daoName = dao?.name ?? '该道';
    if (role === 'civil') {
      return {
        label: `${daoName}${dao?.isFrontier ? '安抚使' : '观察使'}`,
        preferredFactions: ['qingliu', 'shijia'],
        isFrontierMilitary: false,
        isCentral: false,
      };
    }
    if (role === 'expedition') {
      return {
        label: `${daoName}经略使`,
        preferredFactions: ['xungui'],
        lockedFaction: lockedFactionOfOffice(officeId, state),
        isFrontierMilitary: true,
        isCentral: false,
      };
    }
    if (role === 'defense') {
      return {
        label: `${daoName}防御使`,
        preferredFactions: dao?.isFrontier ? ['xungui'] : ['imperial', 'xungui'],
        lockedFaction: lockedFactionOfOffice(officeId, state),
        isFrontierMilitary: Boolean(dao?.isFrontier),
        isCentral: false,
      };
    }
    if (role === 'transport') {
      // 转运使：户部属官驻道办事，官序视观察/安抚使稍杀半级，专司粮草转运与缺粮划拨。
      return {
        label: `${daoName}转运使`,
        preferredFactions: ['qingliu', 'shijia'],
        isFrontierMilitary: false,
        isCentral: false,
      };
    }
    if (role === 'censor') {
      return {
        label: `${daoName}监察御史`,
        preferredFactions: ['qingliu'],
        isFrontierMilitary: false,
        isCentral: false,
      };
    }
    // 未知道级槽兜底：归并到本道观察/安抚使元信息，避免任免界面出现幽灵官职。
    return {
      label: `${daoName}${dao?.isFrontier ? '安抚使' : '观察使'}`,
      preferredFactions: ['qingliu', 'shijia'],
      isFrontierMilitary: false,
      isCentral: false,
    };
  }
  if (parts[0] === 'ladder') {
    return {
      label: tuituiOfficeLabel(state, officeId),
      preferredFactions: ['qingliu', 'shijia'],
      isFrontierMilitary: false,
      isCentral: false,
    };
  }
  const pfId = parts[1];
  const role = parts[2];
  const pf = state.prefectures[pfId];
  const dao = pf ? state.daos[pf.daoId as DaoId] : undefined;
  if (role === 'gov') {
    return {
      label: `${pf?.name ?? '该州府'}${pf?.type === '府' ? '知府' : '知州'}`,
      preferredFactions: ['qingliu', 'shijia'],
      isFrontierMilitary: false,
      isCentral: false,
    };
  }
  if (role === 'censor') {
    // 按察御史：州府军级监察官，正五品，清流清望之臣
    return {
      label: `${pf?.name ?? '该州府'}按察御史`,
      preferredFactions: ['qingliu'],
      isFrontierMilitary: false,
      isCentral: false,
    };
  }
  const isFrontMil = Boolean(dao?.isFrontier);
  const title = pf?.type === '军' ? '知军' : pf?.type === '府' ? '兵马钤辖' : '兵马都监';
  return {
    label: `${pf?.name ?? '该州府'}${title}`,
    preferredFactions: isFrontMil ? ['xungui'] : ['imperial', 'xungui'],
    lockedFaction: lockedFactionOfOffice(officeId, state),
    isFrontierMilitary: isFrontMil,
    isCentral: false,
  };
}

/**
 * 违议判定（用户设定，温和档·连续3次）：
 * - 听从 = 从荐举折择人、或选了反对者另荐者（在 acceptedCandidateIds 内）→ 连续计数清零
 * - 违议 = 职位存在未决荐举折，玩家却从卷宗自择了完全不在名单内的人 → 连续计数+1
 * - 连续第3次：被违主荐派系 favor-12、该派系在朝官 loyalty-8、记一次 notableFault，计数归零重新起算。
 * - 任命权仍在玩家，前2次不扣任何数值，仅软提示。
 */
/** 返回 true 表示已写入专属 toast，调用方不应再覆盖。 */
function registerNominationDefiance(state: GameState, officeId: string, candidateId: string, viaRecommendation: boolean): boolean {
  const pending = state.memorials.find(
    (m) => !m.resolved && m.targetOfficeId === officeId &&
      (m.kind === 'high_office_recommendation' || m.kind === 'prefecture_recommendation' || m.kind === 'long_vacancy_recommendation')
  );
  const watched = state.nominationWatch?.[officeId];
  if (!pending && !watched) return false; // 无对应荐举意见：无意见可违，不影响计数
  const accepted = pending?.acceptedCandidateIds ?? pending?.nominees?.map((n) => n.candidateId) ?? watched?.acceptedCandidateIds ?? [];
  const senderName = pending?.senderName ?? watched?.senderName ?? '主荐官';
  // 听从（名单内/依荐任命）→ 清零并清除留中存档
  if (viaRecommendation || accepted.includes(candidateId)) {
    state.nominationDefianceStreak = 0;
    if (state.nominationWatch) delete state.nominationWatch[officeId];
    return false;
  }
  const streak = (state.nominationDefianceStreak ?? 0) + 1;
  state.nominationDefianceStreak = streak;
  const name = state.officials[candidateId]?.name ?? '他人';
  const label = getOfficeMeta(officeId, state).label;
  addChronicle(state, '人事', `帝不采${senderName}所荐，另择${name}补${label}（连续第${streak}次不纳廷荐）。`);
  if (state.nominationWatch) delete state.nominationWatch[officeId];
  if (streak < 3) {
    state.toastMessage = `已另择人选，未采荐举意见（连续第${streak}次；满3次朝议将有反响）。`;
    return true;
  }
  const facId = pending?.defiedFaction ?? watched?.defiedFaction ?? pending?.senderFaction ?? 'qingliu';
  const fac = state.factions[facId];
  if (fac) fac.favor = clamp(fac.favor - 12, 0, 100);
  Object.values(state.officials).forEach((o) => {
    if (o.status === 'active' && o.faction === facId) o.loyalty = clamp(o.loyalty - 8, 0, 100);
  });
  state.nominationDefiancePunished = (state.nominationDefiancePunished ?? 0) + 1;
  state.legacy.notableFaults.push(`${state.emperor.eraName}${formatYear(state.year)}连三次不纳荐举，${FACTION_META[facId].name}怨望`);
  state.nominationDefianceStreak = 0;
  state.toastMessage = `连续三次不采荐举：${FACTION_META[facId].name}深怀怨望，在朝官员心生动摇。`;
  addChronicle(state, '人事', `帝连三次不纳廷荐，${FACTION_META[facId].name}诸臣怨望，好感与忠诚俱损。`, true);
  return true;
}

// 1. 任免中央或道府官职
export function appointToOffice(
  prevState: GameState,
  officeId: string,
  candidateId: string,
  forceViolation = false,
  viaRecommendation = false,
  /** 破格拔擢入口显式置 true——非上等考课者官职加「权」，日后复奏去权。 */
  meritActing = false,
  /** 特旨破格（两考上上/立有战功）才允许越过荫补出身天花板。 */
  specialPromotion = false,
  /** 顶替前任入两院待制录的缘由；仅三类无过腾阙可入录，缺省不入录转普通候补。 */
  daizhiCause?: 'player_unrated' | 'top_appraisal' | 'sangong_restore'
): GameState {
  const state = cloneState(prevState);
  // 敌占州府不授县职（含考课/考功/廷推/自择等所有经此主函数落位的路径）
  const guardSeat = parseCountySeatOfficeId(officeId);
  const guardCounty = guardSeat ? state.counties[guardSeat.countyId] : undefined;
  if (guardCounty && state.prefectures[guardCounty.prefectureId]?.occupiedBy) {
    state.toastMessage = `${guardCounty.name}已陷于敌手，土地未复，无从授任。`;
    return state;
  }

  const meta = getOfficeMeta(officeId, state);
  const candidate = state.officials[candidateId];
  if (!candidate || (candidate.status !== 'reserve' && candidate.status !== 'active' && candidate.status !== 'retired' && candidate.status !== 'demoted')) {
    state.toastMessage = '该员当前无法出任官职。';
    return state;
  }
  // 出身硬门槛与权字判定统一出口；特旨折可越天花板，其余路径一律不得绕过。
  const originCheck = originAppointmentCheck(candidate, officeId, state, { specialPromotion });
  if (!originCheck.allowed) {
    state.toastMessage = originCheck.reason ?? '该员出身不合此职铨选之制。';
    return state;
  }
  // 逐级升迁总闸门，与择阙四道关、廷推、荐举及卷宗自择同口径，杜绝任何路径越级授官。
  const progressBlock = progressivePromotionCheck(state, candidate, officeId);
  if (progressBlock) {
    state.toastMessage = progressBlock;
    return state;
  }
  // 祖制红线：在册皇太子不得任实兵权职，破格亦不得绕开（含中旨/卷宗亲授）
  if (isForbiddenHeirAppointment(state, officeId, candidate)) {
    state.toastMessage = '祖制所格，不得授此职。';
    return state;
  }
  // 禁军祖制——殿前司只由皇室血亲掌（宿卫太监暂署例外），血亲不得改授他职。
  const guardRestriction = guardCommanderRestrictions(state, officeId, candidate);
  if (guardRestriction) {
    addChronicle(state, '人事', `帝欲以${candidate.name}任${meta.label}，为祖制所格：${guardRestriction}`, false);
    state.toastMessage = guardRestriction;
    return state;
  }
  // 宦官暂署是空缺兜底路径，不走卷宗亲授，避免"名分已定"的正式任命。
  if (officeId === GUARD_COMMANDER_OFFICE_ID && candidate.faction === 'eunuch' && !forceViolation) {
    state.toastMessage = '祖制：宿卫太监仅在皇室血亲无人可用时暂署殿前司，不得径行亲授。';
    return state;
  }
  // 外戚典兵红线统一真相源——后妃之父同族不得掌任何军职/兵权岗位
  // （核心三军职 + 边镇经略使/防御使等），与荐举候选池共用，避免「举荐折列出、任命时打回」。
  // 判定仍收紧为「后妃之父及其家族」，不按派系/泛同姓误伤（见 clanSystem.isConsortClanMember）。
  if (isConsortBarredFromOffice(state, officeId, isConsortClanMember(state, candidate))) {
    state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 4, 0, 100);
    addChronicle(state, '人事', `帝欲以${candidate.name}（后族）掌${meta.label}，清流交章论列外戚典兵之祸，事遂寝。`, true);
    state.toastMessage = `祖制：后族不得掌${meta.label}。清流交章抗议，此命已止。`;
    return state;
  }

  // 祖制：同一官职一季只下一道敕命——本季已授任过此官，须待来季方可再换人。
  if ((state.appointedOfficesThisTurn ?? []).includes(officeId)) {
    state.toastMessage = `${meta.label}本季已下过敕命，同一官职须待来季方可再行授任。`;
    return state;
  }

  // 内部规则（不向玩家展示规则术语）：同知枢密院事系文臣佐枢，只可转文资，禁转一切武职。
  // 例外：三公为荣誉虚衔，另走 sangongSystem 流程，不经此任官函数。
  if (isDeputyShumishiTransferForbidden(candidate, officeId, state)) {
    state.toastMessage = '吏部奏：同知枢密院事系文臣佐枢之职，旧制不授边镇兵柄。若改文资，容臣铨拟。';
    return state;
  }

  // 全官职统一：加「权」与否按出身资序与考课确认，取消三省六季高级资历门槛；侍中世家唯一权署例外仍循旧制保留。
  let actingAppointment = originCheck.acting;
  let actingReason = originCheck.reason;
  // 荐举折裁决统一走 nominationActingDecision 真相源：升官须最近一次考课上上（上中补高阙一律权署）、
  // 迁重按正常迁重考课要求（上中可实授）、待制原任同品实授／低一级权署、世家任侍中例外。
  // 普通候补起复/正常调任不置此标志，不受影响；玩家手动自择不经此判定。
  if (meritActing && !officeId.startsWith('county:') && nominationActingDecision(candidate, officeId, state)) {
    actingAppointment = true;
    actingReason = '考等或资序未及升官正格，暂加「权」字署理，俟后考或合例人出现时复奏去权。';
  }
  // 唯一权署例外：世家出任侍中纵资序或考等未足亦实授、不加「权」字；与荐举折标注共用真相源。
  if (isShizhongShijiaActingExempt(candidate, officeId)) {
    actingAppointment = false;
    actingReason = undefined;
  }

  // Hard rule check: Frontier military requires xungui unless forced (违制)；远支宗室与三军战功出身视同勋贵放行
  if (meta.isFrontierMilitary && candidate.faction !== 'xungui' && !isClanKinOfficial(candidate) && !isMeritOrigin(candidate)) {
    if (!forceViolation) {
      state.toastMessage = '朔方、瀚宁边境武职按制须由勋贵出身充任。';
      return state;
    }
    state.emperor.frontierRuleViolations += 1;
    state.factions.xungui.favor = clamp(state.factions.xungui.favor - 18, 0, 100);
    state.daos.shuofang.armyMorale = clamp(state.daos.shuofang.armyMorale - 15, 10, 100);
    state.daos.hanning.armyMorale = clamp(state.daos.hanning.armyMorale - 15, 10, 100);
    addChronicle(state, '人事', `帝破例以非勋贵出身的${candidate.name}出任${meta.label}，违背边军旧制，勋贵哗然，边军士气骤跌。`, true);
    tagRecentChronicle(state, 'indiscretion', '违背边军旧制');
    state.legacy.notableFaults.push(`${state.emperor.eraName}${formatYear(state.year)}违制以非勋贵任${meta.label}`);
  } else if (meta.lockedFaction && candidate.faction !== meta.lockedFaction
    && !((isClanKinOfficial(candidate) || isMeritOrigin(candidate)) && meta.lockedFaction === 'xungui')) {
    state.toastMessage = `该专属官职按制仅限${FACTION_META[meta.lockedFaction].name}出任。`;
    return state;
  }
  // 祖制「一管门、一管兵」：殿前司、宿卫太监、提举皇城司不得合于一人
  const dutyConflict = guardDutyConflict(state, officeId, candidateId);
  if (dutyConflict) {
    state.toastMessage = dutyConflict;
    return state;
  }

  // 全员轮转：升官或同秩迁重须解除「本道已平调一次」的约束
  const previousOfficeId = candidate.officeId;
  // Clear candidate's previous slot if moving from another active office
  if (candidate.officeId) {
    const prevOid = candidate.officeId;
    if (prevOid === 'chenghuangsi') {
      if (state.intelligence) state.intelligence.chiefId = undefined;
    } else if (prevOid in state.centralOffices) {
      state.centralOffices[prevOid as CentralOfficeId].holderId = null;
      registerVacancy(state, prevOid, 'transfer');
    } else if (state.localOffices[prevOid]) {
      state.localOffices[prevOid].holderId = null;
      registerVacancy(state, prevOid, 'transfer');
    } else if (prevOid.startsWith('county:')) {
      // 县级官旧席清平铺字段（调任不计出缺），避免县署平铺字段残留幽灵在任
      vacateCountySeat(state, candidate, 'transfer');
    }
    closeCareer(candidate, state.turn);
  }

  // Handle displaced incumbent
  // 提举皇城司不列入 centralOffices：用 intelligence.chiefId 作为虚拟槽
  // 县级席位不建槽：由 county 平铺字段承载，与 vacateCountySeat／fillCountySeat 成对清写
  const isChenghuangsi = officeId === 'chenghuangsi';
  const targetCountySeat = isChenghuangsi ? null : parseCountySeatOfficeId(officeId);
  const targetCounty = targetCountySeat ? state.counties[targetCountySeat.countyId] : undefined;
  const slot = isChenghuangsi
    ? null
    : meta.isCentral
    ? state.centralOffices[officeId as CentralOfficeId]
    : state.localOffices[officeId];
  const prevHolderId = isChenghuangsi
    ? state.intelligence?.chiefId ?? null
    : targetCountySeat && targetCounty
    ? targetCountySeat.seat === 'marshal'
      ? targetCounty.marshalOfficialId ?? targetCounty.marshalId ?? null
      : targetCounty.magistrateOfficialId ?? targetCounty.magistrateId ?? null
    : slot?.holderId ?? null;
  if (prevHolderId && prevHolderId !== candidateId) {
    const prevHolder = state.officials[prevHolderId];
    if (prevHolder) {
      closeCareer(prevHolder, state.turn);
      // 目标县席原任：清 county 平铺字段（调任不计出缺），防止旧官幽灵占位
      if (targetCountySeat) vacateCountySeat(state, prevHolder, 'transfer');
      prevHolder.officeId = null;
      prevHolder.status = 'reserve';
      prevHolder.loyalty = clamp(prevHolder.loyalty - 5, 0, 100); // 无过被顶替，罚不宜重
      // 两院待制（无过腾阙）：仅三类入录——① 未考课（本届成绩未出）即被玩家主动任免顶替、
      // ② 被上上腾阙且无合例实阙、③ 三公起复占任；且原任至少从四品、非宦官、非皇权直授近臣腾阙。
      // 其余被顶替者转普通待缺候补，不入录。入录回补忠诚 3。
      const isImperialKin = Boolean(prevHolder.kinClass || prevHolder.royalMemberId || prevHolder.id === 'off_royal_brother');
      const kinDirectAppointmentVacated = isImperialKin && DIRECT_APPOINT_OFFICE_IDS.has(officeId);
      const vacatedGrade = gradeOfOffice(officeId, state);
      const unratedByPlayer = daizhiCause === 'player_unrated' && !isAppraisalTenureEligible(prevHolder);
      const allowedCause = unratedByPlayer || daizhiCause === 'top_appraisal' || daizhiCause === 'sangong_restore';
      if (prevHolder.faction !== 'eunuch' && !kinDirectAppointmentVacated
          && daizhiGradeEligible(vacatedGrade) && allowedCause) {
        markDaizhi(prevHolder, officeId, state.turn, vacatedGrade);
        prevHolder.loyalty = clamp(prevHolder.loyalty + 3, 0, 100);
      } else {
        prevHolder.officeLabel = '待缺候补';
      }
      // 任免权本属天子，按荐举或自择皆不因此减损派系忠诚
      if (officeId === 'dianqiansi' && prevHolderId === 'off_royal_brother') {
        const rb = state.royals.find((r) => r.id === 'royal_brother');
        if (rb) rb.commandsGuards = false;
      }
    }
  }

  // Assign new holder
  if (isChenghuangsi) {
    if (!state.intelligence) state.intelligence = { level: 0, surveillanceLog: [], upkeepSeasons: 0 };
    state.intelligence.chiefId = candidateId;
  } else if (targetCountySeat && targetCounty) {
    // 县级席位：同步回写 county 平铺字段与 countyRole，与 vacateCountySeat 成对
    fillCountySeat(state, candidate, officeId);
  } else if (slot) {
    slot.holderId = candidateId;
    slot.vacantSeasons = 0;
    slot.acting = actingAppointment || undefined;
  } else if (officeId.startsWith('pf:') || officeId.startsWith('dao:')) {
    // 空阙尚未建槽（旧档或新出缺）：补建后再落 holder，否则官员已改任但槽位仍空
    state.localOffices[officeId] = {
      officeId,
      holderId: candidateId,
      vacantSeasons: 0,
      acting: actingAppointment || undefined,
    };
  }
  // 手动任官即销空阙账：否则廷推名单仍列出已授官的槽位
  if ((state.pendingVacancies ?? []).some((v) => v.officeId === officeId)) {
    state.pendingVacancies = (state.pendingVacancies ?? []).filter((v) => v.officeId !== officeId);
  }
  const wasRetired = candidate.status === 'retired';
  candidate.status = 'active';
  // 待擢官一经实授即销记名，避免同一考等反复优先占阙
  candidate.appraisalPending = undefined;
  // 待制经通用授职链起补实职时清录待制虚衔，避免实任身上残留待制虚衔误显三公荣养卷宗
  clearDaizhi(candidate);
  candidate.officeId = officeId;
  candidate.officeLabel = actingAppointment ? actingLabel(meta.label) : meta.label;
  candidate.tenureSeasons = 0;
  // 本任考课届数按官职计：同官职换任地（如按察御史甲府调乙府）续算不清零，离任该官职才清零
  if (!isSameOfficeKindForTenure(previousOfficeId, officeId, state)) {
    candidate.tenureAppraisalCount = 0;
  }
  // 心腹近臣门槛：本朝经实授非权署实职次数（仅本朝授职链累加，开局造人不走此链）
  if (!actingAppointment) {
    candidate.courtAppointCount = (candidate.courtAppointCount ?? 0) + 1;
  }
  if (previousOfficeId) {
    const prevGrade = gradeOfOffice(previousOfficeId, state);
    const nextGrade = gradeOfOffice(officeId, state);
    const prevPostWeight = postWeight(previousOfficeId, state);
    const nextPostWeight = postWeight(officeId, state);
    if (nextGrade < prevGrade || (nextGrade === prevGrade && nextPostWeight > prevPostWeight)) {
      candidate.rotationDaoLateralStreak = 0;
    }
  }
  candidate.prestige = clamp(candidate.prestige + 6, 0, 100);
  candidate.loyalty = clamp(candidate.loyalty + 8, 0, 100);
  candidate.intelLevel = Math.max(candidate.intelLevel, 1) as 0 | 1 | 2;
  openCareer(candidate, officeId, meta.label, state.turn, actingAppointment);

  // Faction reaction on non-preferred breakthrough appointment
  // 从荐举名单择人或自择皆不减派系忠诚；仅“破格任命非官职倾向派系”才降
  const isPreferred = meta.preferredFactions.includes(candidate.faction);
  if (!isPreferred && !meta.isFrontierMilitary && !viaRecommendation) {
    meta.preferredFactions.forEach((pf) => {
      state.factions[pf].favor = clamp(state.factions[pf].favor - 7, 0, 100);
    });
    state.factions[candidate.faction].favor = clamp(state.factions[candidate.faction].favor + 8, 0, 100);
    state.factions[candidate.faction].eventModifier += 5;

    // Trigger protest memorial if breaking major central norms (e.g. xungui as Shangshuling/Yushi, qingliu as Shumishi)
    if (
      (officeId === 'shangshuling' && candidate.faction === 'xungui') ||
      (officeId === 'yushi_zhongcheng' && candidate.faction === 'xungui') ||
      (officeId === 'shumishi' && candidate.faction === 'qingliu')
    ) {
      const offendedFaction: FactionId = officeId === 'shumishi' ? 'xungui' : 'qingliu';
      state.memorials.unshift({
        id: `mem_prot_${state.turn}_${officeId}`,
        turn: state.turn,
        kind: 'faction_protest',
        title: `联名抗议破格授任${meta.label}疏`,
        senderName: `${FACTION_META[offendedFaction].name}诸臣`,
        senderOffice: offendedFaction === 'xungui' ? '边镇将领联名' : '外朝言官联名',
        senderFaction: offendedFaction,
        body: `陛下破格以${FACTION_META[candidate.faction].name}出身的${candidate.name}充任${meta.label}，与祖宗成法与文武分途之制相悖，朝堂议论沸腾，臣等伏乞收回成命！`,
        resolved: false,
        urgent: true,
        choices: [
          { id: 'insist', label: '乾纲独断，驳回抗议', costEnergy: 1, hint: `${FACTION_META[offendedFaction].name}怨望加深，${candidate.name}死忠于陛下`, style: 'primary' },
          { id: 'appease', label: '下诏温言安抚诸臣', costEnergy: 1, costSilver: 40000, hint: '破费赏赐安抚朝堂，缓和派系对立', style: 'secondary' },
        ],
      });
    }
  } else if (!viaRecommendation) {
    state.factions[candidate.faction].favor = clamp(state.factions[candidate.faction].favor + 3, 0, 100);
  }

  // 家族联动：授任荣显，同族在朝者所属派系好感小幅上涨（叠加在派系反应之上）
  const clanNote = applyClanReaction(state, candidate, true, candidate.faction);
  if (clanNote) {
    addChronicle(state, '人事', `${candidate.name}授任${meta.label}，${clanNote}与有荣焉，同派好感微涨。`, false);
  }

  // 枢密院同派软警告 · 佥书甲：与军议惩罚/UI 警告条共用 shumiFactionCollusion 单一真相源。
  // 口径：同知（监督者）与武官集团（枢密使/佥书）同派才算坐大；武官内部同派或同知权署不算。
  // 本处已在新 holder 落位之后（上方 slot.holderId = candidateId），真相源可读到刚任命者。
  if (officeId === 'shumishi' || officeId === 'shumi_fushi' || officeId === 'shumi_qianshu') {
    const collusion = shumiFactionCollusion(state);
    if (collusion.colluded && collusion.faction) {
      const facName = FACTION_META[collusion.faction].name;
      addChronicle(state, '人事', `同知${collusion.supervisorName}与枢密院武臣${collusion.colluderName}同出${facName}，监督失效，与皇权集权之策相悖，宜以异派牵制。`, false);
      state.toastMessage = `提示：同知${collusion.supervisorName}与枢密院武臣同属${facName}，监督失效，于皇权有碍（软警告，任免仍由圣裁）。`;
    }
  }

  // 祖制落档：本季该官职已下敕命，来季方可再任他人
  if (!state.appointedOfficesThisTurn) state.appointedOfficesThisTurn = [];
  if (!state.appointedOfficesThisTurn.includes(officeId)) state.appointedOfficesThisTurn.push(officeId);

  const labelText = actingAppointment ? `权${meta.label}` : meta.label;
  addChronicle(
    state,
    '人事',
    `${wasRetired ? '起复致仕老臣' : '敕命'}${candidate.name}（${FACTION_META[candidate.faction].name}）${actingAppointment ? '权署' : '出任'}${meta.label}。${actingAppointment ? `${actingReason ?? '铨选条件未足，暂加“权”字'}，俟有合例之人再奏。` : ''}`
  );
  // 白名单埋点：中央重臣得势，该派多有躁进之论；不碰好感与势力
  if (meta.isCentral) noteHeavyMinisterStanceTrend(state, candidate.faction, 'gain');
  // 违议判定：卷宗自择名单外之人累加连续违议，从荐举折择人则清零
  const defianceToast = registerNominationDefiance(state, officeId, candidateId, viaRecommendation);
  calculateAllFactionPowers(state);
  if (officeId === 'dianqiansi' || officeId === 'suwei_taijian' || officeId === 'jianjun_dugong' || officeId === 'chenghuangsi') {
    refreshPalaceSecurity(state); // 宿卫三职与缉察任免即刻重算宫城安全
  }
  if (!defianceToast && !state.toastMessage?.includes('软警告')) state.toastMessage = `已任命${candidate.name}为${labelText}。`;
  return state;
}

/**
 * 玉牒宗支直任：宗正寺卿（限成年远支）与提举皇城司（限成年远支/外戚）
 * 系皇帝直授、不参与选拔，可于未任官宗支中免品级/出身门槛径行钦点。
 * 先以派生 RNG 将玉牒成员物化为官员实体，再走 appointToOffice 统一授职写回。
 */
export function appointKinToDirectOffice(
  prevState: GameState,
  officeId: 'zongzheng_qing' | 'chenghuangsi',
  royalMemberId: string,
): GameState {
  const pool = directAppointKinPool(prevState, officeId);
  const member = pool.find((r) => r.id === royalMemberId);
  if (!member || !member.alive) return prevState;
  const state = cloneState(prevState);
  const kinClass: 'clan' | 'consort' = member.relation === '外戚' ? 'consort' : 'clan';
  const derive = new SeededRng((state.rngSeed + state.turn * 7919 + 440083) | 0);
  const id = `off_kin_${officeId}_${member.id}`;
  // 固定编号上已有实体（尤其已故者）时拒绝覆盖重建，防止死人经直任同名复活；
  // 同时复核是否存在任何其他绑定该宗支的已故实体，一并挡下。
  if (state.officials[id]) return prevState;
  if (Object.values(state.officials).some((o) => o.royalMemberId === member.id)) return prevState;
  const off = createOfficial(derive, id, 'imperial', collectUsedNames(state), state.emperor.surname, {
    entryPath: '宗室授爵',
    age: member.age,
    overrideName: member.name,
    royalMemberId: member.id,
  });
  off.kinClass = kinClass;
  applyDynasticKinStats(off);
  state.officials[id] = off;
  return appointToOffice(state, officeId, id);
}

/**
 * 县席违议轻档：同席有未决县荐折而皇帝自择名单外之人时累加
 * 择用折上人、或折已自然结案则不计数并清零。连三次：主荐派系好感 -8、该派在任官忠诚 -5、
 * 记一次 notableFault（轻于高层档 -12/-8），计数归零重新起算。不挡任命。
 * 返回专属 toast 后缀；无意见可违时返回空串。
 */
function registerCountyNominationDefiance(state: GameState, pending: Memorial | undefined, candidateId: string): string {
  if (!pending) {
    state.countyNominationDefianceStreak = 0;
    return '';
  }
  const recommendedId = pending.candidate?.sourceOfficialId ?? pending.candidate?.id;
  if (!recommendedId || recommendedId === candidateId) {
    state.countyNominationDefianceStreak = 0;
    return '';
  }
  const streak = (state.countyNominationDefianceStreak ?? 0) + 1;
  state.countyNominationDefianceStreak = streak;
  const chosenName = state.officials[candidateId]?.name ?? '他人';
  const countyName = pending.countyName ?? '该县';
  addChronicle(state, '人事', `帝不采州府所荐，另择${chosenName}补${countyName}缺（连次不纳县荐）。`);
  if (streak < 3) return `（连次不纳州府荐举，已达${streak}次；满三次朝议将有反响。）`;
  const facId = pending.senderFaction ?? pending.candidate?.faction ?? 'qingliu';
  const fac = state.factions[facId];
  if (fac) fac.favor = clamp(fac.favor - 8, 0, 100);
  Object.values(state.officials).forEach((o) => {
    if (o.status === 'active' && o.faction === facId) o.loyalty = clamp(o.loyalty - 5, 0, 100);
  });
  state.legacy.notableFaults.push(`${state.emperor.eraName}${formatYear(state.year)}连三次不纳州县荐举，${FACTION_META[facId].name}怨望`);
  state.countyNominationDefianceStreak = 0;
  addChronicle(state, '人事', `帝连三次不纳州县荐举，${FACTION_META[facId].name}怨望，好感与忠诚俱损。`, true);
  return `（连三次不纳荐举：${FACTION_META[facId].name}怨望。）`;
}

/**
 * 皇帝自择县官：自候补/起复/贬后复起名单钦点知县（寨主/堡监押）或县尉。
 * 与既有 county_recommendation 折并行：折上朱批仍走原写回；此路径不改存档结构。
 * 县官平铺字段与 officials 实体同步写回，避免卷宗/述职/县况三处口径打架。
 */
export function appointCountyOfficialAction(
  prevState: GameState,
  countyId: string,
  candidateId: string,
  seat: 'magistrate' | 'marshal' = 'magistrate',
  forceViolation = false,
): GameState {
  const state = cloneState(prevState);
  const county = state.counties[countyId];
  const candidate = state.officials[candidateId];
  const officeId = countySeatOfficeId(countyId, seat);
  const meta = getOfficeMeta(officeId, state);

  if (!county) {
    state.toastMessage = '该县不存在，无法授任。';
    return state;
  }
  if (state.prefectures[county.prefectureId]?.occupiedBy) {
    state.toastMessage = `${county.name}已陷于敌手，土地未复，无从授任。`;
    return state;
  }
  if (seat === 'marshal' && county.type !== '县') {
    state.toastMessage = '寨、堡以寨主/堡监押统领，不另设县尉。';
    return state;
  }
  if (!candidate || !['reserve', 'retired', 'demoted'].includes(candidate.status)) {
    state.toastMessage = '该员非候补、致仕或贬后复起之身，不能简授县职。';
    return state;
  }
  // 皇权势力：远支（视同勋贵）与外戚（按正常选拔）可任县职；血亲与旧档 imperial 亲信仍不任外县亲民之职
  if (candidate.faction === 'eunuch'
    || (candidate.faction === 'imperial' && !isClanKinOfficial(candidate) && !isConsortKinOfficial(candidate))) {
    state.toastMessage = '内廷与宗室不任外县亲民之职。';
    return state;
  }
  if (isForbiddenHeirAppointment(state, officeId, candidate)) {
    state.toastMessage = '祖制所格，不得授此职。';
    return state;
  }
  const filled = seat === 'marshal' ? Boolean(county.marshalId) : Boolean(county.magistrateId);
  if (filled) {
    state.toastMessage = `${meta.label}已有现任，须先出缺方可简授。`;
    return state;
  }
  if ((state.appointedOfficesThisTurn ?? []).includes(officeId)) {
    state.toastMessage = `${meta.label}本季已下过敕命，须待来季方可再行授任。`;
    return state;
  }

  const isMartialSeat = seat === 'marshal' || county.type !== '县';
  const countyDao = state.daos[county.daoId as DaoId];
  const needXungui = isMartialSeat && Boolean(countyDao?.isFrontier);
  const candidateIsMilitary = (candidate.military ?? 0) >= 55;
  // 武略达标是武职席位前提；文县不取武人。边境道武官另须勋贵（远支宗室、军功出身视同勋贵放行）。
  if (isMartialSeat && !candidateIsMilitary) {
    state.toastMessage = '县尉、寨主及堡监押须武略达标者充任。';
    return state;
  }
  if (!isMartialSeat && candidateIsMilitary) {
    state.toastMessage = '知县为亲民文职，不宜以武人简授；县尉、寨堡另走武职通道。';
    return state;
  }
  if (needXungui && candidate.faction !== 'xungui' && !isClanKinOfficial(candidate) && !isMeritOrigin(candidate) && !forceViolation) {
    state.toastMessage = '边境道武官按旧制须勋贵充任；若强行破例，须明示违制。';
    return state;
  }
  if (forceViolation && needXungui && candidate.faction !== 'xungui' && !isClanKinOfficial(candidate) && !isMeritOrigin(candidate)) {
    state.factions.xungui.favor = clamp(state.factions.xungui.favor - 12, 0, 100);
    state.legacy.notableFaults.push(`${state.emperor.eraName}${formatYear(state.year)}违制以非勋贵任${meta.label}`);
    addChronicle(state, '人事', `帝破例以${candidate.name}出任${meta.label}，勋贵哗然。`, true);
  }
  // 县席出身硬门槛。吏员非正途，仅可权署；待诏/教习未满者不补文县。
  const countyOrigin = originAppointmentCheck(candidate, officeId, state, { isCountySeat: true });
  if (!countyOrigin.allowed) {
    state.toastMessage = countyOrigin.reason ?? '该员出身不合县职铨选之制。';
    return state;
  }

  // 同席未决荐举折：皇帝既已自择，原荐留中，不留下双候选的悬案
  const pending = state.memorials.find((m) => !m.resolved && m.kind === 'county_recommendation'
    && m.countyId === countyId && (m.countySeat ?? 'magistrate') === seat);
  const defianceNote = registerCountyNominationDefiance(state, pending, candidate.id);
  if (pending) {
    pending.resolved = true;
    pending.resolutionNote = `帝自择${candidate.name}补授，原荐留中。`;
  }

  const wasRetired = candidate.status === 'retired';
  closeCareer(candidate, state.turn);
  candidate.status = 'active';
  candidate.officeId = officeId;
  candidate.officeLabel = countyOrigin.acting ? actingLabel(meta.label) : meta.label;
  candidate.tenureSeasons = 0;
  candidate.tenureAppraisalCount = 0;
  candidate.countyRole = seat;
  candidate.prestige = clamp(candidate.prestige + 4, 0, 100);
  candidate.loyalty = clamp(candidate.loyalty + 6, 0, 100);
  candidate.hometownDaoId = county.daoId;
  if (seat === 'marshal') {
    county.marshalId = candidateId;
    county.marshalOfficialId = candidateId;
    county.marshalName = candidate.name;
    county.marshalFaction = candidate.faction;
    county.marshalMilitary = candidate.military;
    county.marshalCorruption = candidate.corruption;
    county.marshalTenure = 0;
    county.marshalPersonality = candidate.personality;
    ensureCountyMarshal(state, county);
  } else {
    const previousHolder = county.magistrateOfficialId ?? county.magistrateId;
    county.magistrateId = candidateId;
    county.magistrateOfficialId = candidateId;
    county.magistrateName = candidate.name;
    county.magistrateFaction = candidate.faction;
    county.magistrateAdmin = candidate.admin;
    county.magistrateCorruption = candidate.corruption;
    county.magistrateTenure = 0;
    county.magistratePersonality = candidate.personality;
    county.vacantSeasons = 0;
    county.underInvestigation = false;
    onCountyMagistrateAppointment(state, county, previousHolder);
  }
  openCareer(candidate, officeId, meta.label, state.turn, countyOrigin.acting);

  if (!state.appointedOfficesThisTurn) state.appointedOfficesThisTurn = [];
  if (!state.appointedOfficesThisTurn.includes(officeId)) state.appointedOfficesThisTurn.push(officeId);
  addChronicle(state, '人事', `${wasRetired ? '起复' : '敕命'}${candidate.name}（${FACTION_META[candidate.faction].name}）${countyOrigin.acting ? '权署' : '简授'}${meta.label}。${countyOrigin.acting ? countyOrigin.reason ?? '出身次序未足，暂加“权”字。' : ''}`);
  calculateAllFactionPowers(state);
  state.toastMessage = `已${countyOrigin.acting ? '权署' : '简授'}${candidate.name}为${meta.label}。${defianceNote}`;
  return state;
}

/**
 * 鼎甲／军功首功有阙直授折（#1592）：放榜时查本季新造的文/武一甲与军功首功，
 * 若对应县级实阙存在且过择阙四道关，则上折奏请玩家钦定直授；一人可对应多阙，玩家指定担任哪个官职。
 * 纯读判定 + cloneState 试跑县席简授把关（零主 RNG 漂移），旧档已放榜者不追溯，新档起生效。
 */
export function maybeGenerateTopRankDirectAppointMemorial(state: GameState): void {
  const turn = state.turn;
  // 本季新放榜且尚未授官的一甲／首功（按 id 前缀+turn 精确限定，旧档不追溯）
  const topCandidates: { off: Official; track: '文' | '武' }[] = [];
  for (const o of Object.values(state.officials)) {
    if (o.status !== 'reserve' || o.officeId) continue;
    if (o.kejuTier === '一甲'
        && (o.id.startsWith(`off_kj_${turn}_`) || o.id.startsWith(`off_keju_en_${turn}_`))) {
      topCandidates.push({ off: o, track: '文' });
    } else if (o.wukeTier === '一甲'
        && (o.id.startsWith(`off_wk_${turn}_`) || o.id.startsWith(`off_wke_${turn}_`))) {
      topCandidates.push({ off: o, track: '武' });
    } else if (o.meritTier === '首功' && o.id === `off_merit_${turn}`) {
      topCandidates.push({ off: o, track: '武' });
    }
  }
  if (topCandidates.length === 0) return;
  // 去重：已有未决同折则不再生成，避免一榜多折
  if (state.memorials.some((m) => !m.resolved && m.kind === 'top_rank_direct_appoint')) return;

  // 枚举县级实阙；文一甲查知县席，武一甲与军功首功查县级武官席（县尉与寨主/堡监押）
  const civilSeats: { countyId: string; seat: 'magistrate' }[] = [];
  const martialSeats: { countyId: string; seat: 'magistrate' | 'marshal' }[] = [];
  for (const county of Object.values(state.counties)) {
    if (state.prefectures[county.prefectureId]?.occupiedBy) continue;
    if (county.type === '县') {
      if (!county.magistrateId) civilSeats.push({ countyId: county.id, seat: 'magistrate' });
      if (!county.marshalId) martialSeats.push({ countyId: county.id, seat: 'marshal' });
    } else if (!county.magistrateId) {
      martialSeats.push({ countyId: county.id, seat: 'magistrate' });
    }
  }
  // 按州府顺序排定，保证确定性、不掷骰
  const order = Object.keys(state.counties);
  civilSeats.sort((a, b) => order.indexOf(a.countyId) - order.indexOf(b.countyId));
  martialSeats.sort((a, b) => order.indexOf(a.countyId) - order.indexOf(b.countyId));

  const choices: MemorialChoice[] = [];
  const choiceMap: NonNullable<Memorial['topRankDirectChoices']> = {};
  const lines: string[] = [];
  for (const { off, track } of topCandidates) {
    const seats = track === '文' ? civilSeats : martialSeats;
    // 每人最多试前 6 个空阙、列前 3 个合例者，折面精简且零主 RNG 消费
    const picked: { officeId: string; label: string }[] = [];
    for (const s of seats.slice(0, 6)) {
      if (picked.length >= 3) break;
      const officeId = countySeatOfficeId(s.countyId, s.seat);
      const trial = appointCountyOfficialAction(cloneState(state), s.countyId, off.id, s.seat, false);
      const trialToast = trial.toastMessage ?? '';
      if (!trialToast.startsWith('已简授') && !trialToast.startsWith('已权署')) continue;
      const cid = `toprank_${off.id}__${officeId}`;
      const label = getOfficeMeta(officeId, state).label;
      choices.push({
        id: cid,
        label: `授${off.name}·${label}`,
        hint: `${track}科一甲／首功 · ${FACTION_META[off.faction].name} · 有阙直授`,
        style: 'primary',
      });
      choiceMap[cid] = { officeId, candidateId: off.id };
      picked.push({ officeId, label });
    }
    if (picked.length > 0) {
      lines.push(`${track === '文' ? '文一甲' : off.meritTier === '首功' ? '军功首功' : '武一甲'}${off.name}（${FACTION_META[off.faction].name}）：可授${picked.map((p) => p.label).join('、')}。`);
    }
  }
  if (choices.length === 0) return;
  choices.push({ id: 'self_appoint', label: '留中，朕自择补授', hint: '鼎甲／首功仍入翰林院、武英院候缺', style: 'secondary' });
  const hasMartial = topCandidates.some((c) => c.track === '武');
  const sender = hasMartial
    ? namedOfficeSender(state, 'shumishi', { senderName: '枢密使', senderOffice: '枢密院', senderFaction: 'xungui' })
    : namedOfficeSender(state, 'libu_personnel', { senderName: '吏部尚书', senderOffice: '吏部', senderFaction: 'qingliu' });
  state.memorials.unshift({
    id: `mem_top_rank_direct_${turn}`,
    turn,
    kind: 'top_rank_direct_appoint',
    title: '鼎甲／军功首功有阙直授折',
    ...sender,
    body: `臣谨奏：今科放榜，鼎甲及军功首功之中，有对应县级实阙可直授者，谨列名如左：\n${lines.join('\n')}\n一人而对应多阙者，伏请陛下钦定其所任之职；或尽留中，仍入翰林院、武英院候缺，容后铨补。`,
    resolved: false,
    urgent: false,
    choices,
    topRankDirectChoices: choiceMap,
  });
}

// ===== 翰林院／武英院待制：候缺满一年改授 + 手动起补 =====
/**
 * 为待制寻找改授空缺：不升品级（同级优先、其次降补），且须过择阙四道关。
 * 旧口径仅按中央 weight 取低于原职者，原任为地方官（无中央权重）时
 * 会从全部中央空缺取权重最高者（二品三省／枢密使），甚至文官入殿前司、武官入枢密使
 * 现以「被顶替前原职」的有效品级封顶，并统一复用四道关，杜绝越级与串轨。
 */
function findLowerVacancyForDaizhi(state: GameState, off: Official): string | null {
  const fromGrade = daizhiEffectiveGrade(off, state);
  const list: Array<{ id: string; grade: number; w: number }> = [];
  Object.entries(CENTRAL_OFFICES).forEach(([oid, def]) => {
    const slot = state.centralOffices[oid as CentralOfficeId];
    if (!slot || slot.holderId) return;
    const grade = gradeOfOffice(oid, state);
    // 品级数字越小越高：改授不得升品级
    if (fromGrade !== undefined && grade < fromGrade) return;
    if (vacancyEligibility(state, off, oid)) return;
    list.push({ id: oid, grade, w: def.weight });
  });
  if (list.length) {
    list.sort((a, b) => a.grade - b.grade || b.w - a.w); // 同级优先、同类最接近原职
    return list[0].id;
  }
  const dao = Object.values(state.daos).find((d) => {
    const oid = `dao:${d.id}:civil`;
    const slot = state.localOffices[oid];
    if (!slot || slot.holderId) return false;
    const grade = gradeOfOffice(oid, state);
    if (fromGrade !== undefined && grade < fromGrade) return false;
    return !vacancyEligibility(state, off, oid);
  });
  return dao ? `dao:${dao.id}:civil` : null;
}

/** 每季结算：待缺满 12 季按才具改授低一级职；无相当阙则转普通候补 */
function autoReassignDaizhi(state: GameState): void {
  const dueIds = daizhiList(state)
    .filter((o) => state.turn - (o.displacedTurn ?? state.turn) >= DAIZHI_WAIT_SEASONS)
    .map((o) => o.id);
  for (const id of dueIds) {
    const off = state.officials[id];
    if (!isDaizhi(off)) continue;
    const title = daizhiTitleForOffice(off.displacedFromOfficeId);
    const oid = findLowerVacancyForDaizhi(state, off);
    // 改走既有任命链（含出身／祖制／派系／履历与派系反应），不再直接写槽位
    // 任命链纯判定，失败则改归待缺候补，口径与手动起补一致。
    const result = oid ? appointToOffice(state, oid, id, false, false) : null;
    if (!result || result.officials[id]?.officeId !== oid) {
      clearDaizhi(off);
      off.officeLabel = '待缺候补';
      addChronicle(state, '人事', `${off.name}候缺逾年，无相当阙可补，改归待缺候补之列。`);
      continue;
    }
    Object.assign(state, result);
    addChronicle(state, '人事', `${state.officials[id].name}以${title}改授${getOfficeMeta(oid!, state).label}，仍归班视事。`);
  }
}

/** 两院待制手动起补：玩家指定待制与空缺，走既有任命链（含派系反应与履历） */
export function appointDaizhi(prevState: GameState, officialId: string, officeId: string): GameState {
  const candidate = prevState.officials[officialId];
  if (!isDaizhi(candidate) || vacancyEligibility(prevState, candidate, officeId)) return prevState;
  const title = daizhiTitleForOffice(candidate.displacedFromOfficeId);
  const state = appointToOffice(prevState, officeId, officialId, false, false);
  const cur = state.officials[officialId];
  if (cur?.officeId !== officeId) return state;
  clearDaizhi(cur);
  cur.officeLabel = getOfficeMeta(officeId, state).label;
  addChronicle(state, '人事', `帝起补${title}${cur.name}为${getOfficeMeta(officeId, state).label}。`);
  return state;
}

// 2. 贬官、明升暗降与九种去职刑处置（表3完整还原）
export type PunishmentType =
  | 'demote'
  | 'idle_title'
  | 'dock_salary'
  | 'dismiss'
  | 'suspend'
  | 'imprison'
  | 'exile'
  | 'confiscate'
  | 'execute'
  | 'implicate';

/** 处置性质。依法量刑降低政治连带，越法特旨与其他路径保留旧代价。 */
export type PunishmentLegitimacy = 'lawful' | 'edict' | 'other';

/** 谥折专用派生 RNG：只用于新增候选补位。 */
function shiyiDerivedRng(state: GameState, officialId: string, salt: string): SeededRng {
  let h = 2166136261;
  const key = `${officialId}:${state.turn}:${salt}`;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return new SeededRng((state.rngSeed + h) >>> 0);
}

/** 生成生平档案并入待议谥折：主帅、随军武官、善终重臣、查实刑死共用。 */
function appendShiyiMemorial(
  state: GameState,
  off: Official,
  label: string,
  cause: string,
  rng: SeededRng,
  extra?: { deathCampaignLabel?: string; finalGrade?: number; finalMartial?: boolean },
): void {
  const dossier = buildMinisterDossier(state, { ...off, officeLabel: label }, cause, rng, extra);
  if (!state.ministerDossiers) state.ministerDossiers = {};
  state.ministerDossiers[off.id] = dossier;
  const libu = Object.values(state.officials).find((o) => o.officeId === 'libu_shangshu' && o.status === 'active')?.name ?? '礼部尚书';
  const hanlin = Object.values(state.officials).find((o) => o.officeId === 'hanlin_xueshi' && o.status === 'active')?.name ?? '翰林学士';
  const menxia = state.officials[state.centralOffices.shizhong?.holderId ?? '']?.name ?? '侍中';
  state.memorials.push(buildMinisterShiyiMemorial(state, dossier, libu, hanlin, menxia));
}

/**
 * 赐死/株连伏诛后生成恶谥折：《佞臣录》触发链。
 * 仅弹劾查实（verified）者入录；特旨赐死、隐案未发与连坐亲属不生成谥折。
 */
function appendExecutionShiyi(
  state: GameState,
  off: Official,
  oldLabel: string,
  deathCause: string,
  rng: SeededRng,
  verified: boolean,
): void {
  if (off.faction === 'eunuch') return; // 宦官不入臣谥
  if (!verified) return; // 罪未被弹劾查实，史笔不立佞臣之传
  appendShiyiMemorial(state, off, oldLabel, deathCause, rng);
}

// 贬官择阙已抽到 demotionPlacement.ts，弹劾贬官与考课下下共用同一口径，勿在此重写。

export function punishOfficial(
  prevState: GameState,
  officialId: string,
  action: PunishmentType,
  /** 弹劾折依律定罪路径本身即三法司程序，跳过在案凭据门槛；卷宗特旨路径保留校验 */
  skipEvidenceCheck = false,
  /** lawful=法司量刑，edict=越法特旨，other=旧调用路径 */
  legitimacy: PunishmentLegitimacy = 'other'
): GameState {
  const state = cloneState(prevState);
  const lawful = legitimacy === 'lawful';

  const off = state.officials[officialId];
  if (!off || off.status === 'dead') {
    state.toastMessage = '无法处置该人物。';
    return state;
  }
  // 三公甲：重/极重处置须有在案凭据（弹劾在案或已移交法司密档），弹劾定罪路径豁免。
  if (!skipEvidenceCheck && isHeavyPunishment(action)) {
    const evidence = checkHeavyPunishmentEvidence(state, officialId);
    if (!evidence.ok) {
      state.toastMessage = `${evidence.source}，不得径行重刑。`;
      return state;
    }
  }
  const rng = new SeededRng(state.rngSeed);
  const punishedAsCentral = Boolean(off.officeId && off.officeId in CENTRAL_OFFICES);
  // 贬官起点按职事官品级取，不叠加中下「降等留任」的个人品级罚
  // 避免已被降等的官员再遭一次叠加惩罚。
  const originGrade = off.officeId ? gradeOfOffice(off.officeId, state) : 6;

  const clearSlot = () => {
    if (off.officeId) {
      if (off.officeId in state.centralOffices) {
        state.centralOffices[off.officeId as CentralOfficeId].holderId = null;
        registerVacancy(state, off.officeId, 'dismissal');
      } else if (state.localOffices[off.officeId]) {
        state.localOffices[off.officeId].holderId = null;
        registerVacancy(state, off.officeId, 'dismissal');
      }
      // 县级官实体离任须同步清 county 平铺字段，否则人去职而县里仍显示其在任
      vacateCountySeat(state, off, 'dismissal');
      closeCareer(off, state.turn);
      if (off.officeId === 'dianqiansi' && off.id === 'off_royal_brother') {
        const rb = state.royals.find((r) => r.id === 'royal_brother');
        if (rb) rb.commandsGuards = false;
      }
      off.officeId = null;
    }
  };

  const fac = state.factions[off.faction];

  switch (action) {
    case 'dock_salary':
      off.salaryDockSeasons = 2;
      // 依律罚俸属正常执法，个人怨望从轻；加重路径保留原怨望。
      off.loyalty = clamp(off.loyalty - (lawful ? 2 : 6), 0, 100);
      addChronicle(state, '人事', `以小过罚${off.name}俸禄两季，留任以观后效。`);
      state.toastMessage = `已罚${off.name}俸禄两季。`;
      break;
    case 'idle_title': {
      // 三公甲：废弃「假致仕 + 虚衔」路径（会让人凭空消失），改走正统三公册。
      // 资格收窄为二品（枢密使/三省长官），剔除同知；文武对应选衔（太尉限武、司徒司空限文）。
      if (!isSangongEligible(off)) {
        state.toastMessage = '此人不合三公资格（唯二品枢密使与三省长官可升），优礼作罢。';
        return state;
      }
      const title = eligibleSangongTitle(state, off);
      if (!title) {
        state.toastMessage = '对应三公之席已满，须先腾出，优礼作罢。';
        return state;
      }
      if (!promoteToSangong(state, officialId, title, false)) {
        state.toastMessage = '三公优礼未成（已在册或此衔有主）。';
        return state;
      }
      addChronicle(state, '人事', `晋${off.name}为${title}，优礼不加政柄，入三公册仍在朝可查。`, true);
      state.toastMessage = `已晋${off.name}为${title}，荣养在册、不预实政。`;
      break;
    }
    case 'demote': {
      const oldOfficeLabel = off.officeLabel;
      const oldOfficeIdForDaizhi = off.officeId;
      // 有低 1~2 级空阙时直接贬补该缺；否则清槽入候选池待复。
      const demoteTarget = findDemotionVacancy(state, off, originGrade);
      clearSlot();
      off.status = 'demoted';
      off.dismissedCooldown = 4;
      off.demotedFromGrade = originGrade;
      // 依律档：查实贬官属正常执法，个人怨望、声望与派系牵连皆不叠加；仅加重/越法路径才生震荡。
      off.loyalty = clamp(off.loyalty - (lawful ? 0 : 16), 0, 100);
      off.prestige = clamp(off.prestige - (lawful ? 0 : 12), 0, 100);
      fac.favor = clamp(fac.favor - (lawful ? 0 : 5), 0, 100);
      if (demoteTarget) {
        const dLabel = tuituiOfficeLabel(state, demoteTarget);
        off.officeId = demoteTarget;
        off.officeLabel = dLabel;
        off.status = 'active';
        if (demoteTarget in state.centralOffices) state.centralOffices[demoteTarget as CentralOfficeId].holderId = off.id;
        else if (state.localOffices[demoteTarget]) state.localOffices[demoteTarget].holderId = off.id;
        openCareer(off, demoteTarget, dLabel, state.turn);
        state.pendingVacancies = (state.pendingVacancies ?? []).filter((v) => v.officeId !== demoteTarget);
        addChronicle(state, '人事', `贬${off.name}自${oldOfficeLabel}降补${dLabel}，留官身以观后效。`);
        state.toastMessage = `已将${off.name}贬为${dLabel}。`;
      } else if (daizhiGradeEligible(originGrade) && off.faction !== 'eunuch' && oldOfficeIdForDaizhi) {
        // 议罪贬官无合例下位阙，原任至少从四品者降一等入对应院待制录；与考课下下同制。
        // clearSlot 已清空 officeId 并记原职；复用 demotedFromGrade（原品）与降等字段。
        markDemotedDaizhi(off, oldOfficeIdForDaizhi, originGrade, state.turn);
        addChronicle(state, '人事', `贬${off.name}自${oldOfficeLabel}降一等，无合例下位阙，入${daizhiTitleForOffice(oldOfficeIdForDaizhi)}候缺。`);
        state.toastMessage = `已将${off.name}降一等，入${daizhiTitleForOffice(oldOfficeIdForDaizhi)}候缺。`;
      } else {
        off.officeLabel = '外放贬谪待复';
        addChronicle(state, '人事', `贬谪${off.name}离京外放，无合例下位阙，暂入候选池待复。`);
        state.toastMessage = `已将${off.name}贬谪外放。`;
      }
      break;
    }
    case 'dismiss': {
      // 犯罪削职（弹劾查实、依法）留待入佞臣录标记，死后立恶谥折
      // 考课下下削职走 dismissAppraisalOfficial，不设此标记，故只收犯罪削职。
      const shameLabel = off.officeLabel;
      if (lawful && off.faction !== 'eunuch' && wasVerifiedConviction(state, off)) {
        off.pendingShame = {
          officeLabel: shameLabel,
          crime: '因罪削职',
          officeId: off.officeId,
          martial: isMartialOfficeHint(off.officeId, off.officeLabel),
          grade: off.officeId ? gradeOfOffice(off.officeId, state) : undefined,
        };
      }
      clearSlot();
      off.status = 'dismissed';
      off.dismissedCooldown = 12;
      off.officeLabel = '削职为民';
      // 削职为民留标注，卷宗原官经历取出，起复只能从县级重新起。
      off.wasCommoner = true;
      off.careerHistory = [];
      // 依律档：查实削职属正常执法，不叠加声望、好感与派系震荡；仅加重/越法路径才计。
      off.prestige = clamp(off.prestige - (lawful ? 0 : 20), 0, 100);
      fac.favor = clamp(fac.favor - (lawful ? 0 : 8), 0, 100);
      fac.eventModifier -= lawful ? 0 : 5;
      addChronicle(state, '人事', `夺${off.name}一切官身，削职为民、勒令回籍；昔日官阶尽去，起复须自县职始。`);
      state.toastMessage = `已将${off.name}削职为民。`;
      break;
    }
    case 'suspend':
      clearSlot();
      off.status = 'suspended';
      off.officeLabel = '停职待勘';
      off.intelLevel = 2;
      fac.favor = clamp(fac.favor - 6, 0, 100);
      addChronicle(state, '人事', `命${off.name}停职待勘，查明其真实四维与隐案底细。`);
      state.toastMessage = `${off.name}已停职待勘，其底细已查明。`;
      break;
    case 'imprison':
      clearSlot();
      off.status = 'imprisoned';
      off.officeLabel = '下狱待审';
      off.intelLevel = 2;
      fac.favor = clamp(fac.favor - 14, 0, 100);
      fac.eventModifier -= 10;
      if (off.scandalFlag || off.corruption >= 55) {
        state.legacy.corruptionCasesHandled += 1;
      } else {
        state.emperor.unjustExecutions += 0.5;
      }
      addChronicle(state, '人事', `将${off.name}下狱交三法司会审，${fac.name}一派震动。`, true);
      state.toastMessage = `已将${off.name}下狱会审，涉案派系震动。`;
      break;
    case 'exile':
      clearSlot();
      off.status = 'exiled';
      off.neverReuse = true;
      off.officeLabel = '流放远恶之地·永不复用';
      // 依律档：永不复用保留，派系震撼不叠加；仅加重/越法路径才计。
      fac.favor = clamp(fac.favor - (lawful ? 0 : 12), 0, 100);
      fac.eventModifier -= lawful ? 0 : 8;
      addChronicle(state, '人事', `流放${off.name}至远恶之地，永不复用，国史不再叙用。`);
      state.toastMessage = `已将${off.name}流放。`;
      break;
    case 'confiscate': {
      clearSlot();
      off.status = 'dismissed';
      off.neverReuse = true;
      off.officeLabel = '抄没家产·永不叙用';
      const seized = Math.round(4500 + off.corruption * 130 + off.prestige * 40);
      state.treasury += seized;
      fac.favor = clamp(fac.favor - 16, 0, 100);
      fac.eventModifier -= 12;
      Object.values(state.officials).forEach((o) => {
        if (o.status === 'active') o.loyalty = clamp(o.loyalty - 3, 0, 100);
      });
      if (off.corruption >= 52) {
        state.legacy.corruptionCasesHandled += 1;
      } else {
        state.emperor.unjustExecutions += 1;
      }
      addChronicle(state, '人事', `抄没${off.name}家产入官，得银 ${seized.toLocaleString()} 两充国库；${fac.name}好感${getQualitativeFavorDelta(-16)}（抄家寒心），百官侧目。`, true);
      state.toastMessage = `抄没${off.name}家产，国库增银 ${seized.toLocaleString()} 两；${fac.name}好感${getQualitativeFavorDelta(-16)}。`;
      break;
    }
    case 'execute': {
      const oldLabel = off.officeLabel;
      const wasSangong = (state.sangong ?? []).some((r) => r.officialId === off.id);
      // 依律极刑：已由三法司按验定罪者按「伏诛」记，不叠加好感、震荡与同派忠诚普跌；
      // 仅加等/越法路径才生政治代价。
      const deathLabel = lawful ? '依律伏诛' : '赐死';
      const favorLoss = lawful ? 0 : 24;
      const shock = lawful ? 0 : 18;
      const qingliuLoss = lawful ? 0 : 10;
      const loyalShock = lawful ? 0 : 15;
      clearSlot();
      off.status = 'dead';
      off.officeLabel = deathLabel;
      syncKinDeathOnOfficialDeath(state, off, deathLabel);
      if (off.sinecureCountyId) {
        const sinecureCounty = state.counties[off.sinecureCountyId];
        if (sinecureCounty?.sinecureAssignees) {
          sinecureCounty.sinecureAssignees = sinecureCounty.sinecureAssignees.filter((a) => a.id !== off.id);
        }
        delete off.sinecureCountyId;
      }
      // 三公被处死：销册腾衔
      if (wasSangong && state.sangong?.length) {
        state.sangong = state.sangong.filter((r) => r.officialId !== off.id);
      }
      appendExecutionShiyi(state, off, oldLabel, deathLabel, rng, legitimacy !== 'edict');
      fac.favor = clamp(fac.favor - favorLoss, 0, 100);
      fac.eventModifier -= shock;
      if (!lawful) {
        state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - qingliuLoss, 0, 100);
      }
      Object.values(state.officials).forEach((o) => {
        if (o.faction === off.faction && o.status === 'active') {
          o.loyalty = clamp(o.loyalty - loyalShock, 0, 100);
        }
      });
      if (!lawful && !off.scandalFlag && off.ambition < 75) {
        state.emperor.unjustExecutions += 1;
        state.legacy.notableFaults.push(`${state.emperor.eraName}${formatYear(state.year)}赐死重臣${off.name}，清流上疏论列`);
      } else {
        state.legacy.corruptionCasesHandled += 1;
      }
      addChronicle(state, '人事', lawful
        ? `${deathLabel}${off.name}；法司按验论罪，史笔直书不讳。`
        : `赐死${off.name}；${fac.name}好感${getQualitativeFavorDelta(-24)}、清流亦${getQualitativeFavorDelta(-10)}（诛臣结怨），同派系官员忠诚普跌，史笔直书不讳。`, true);
      state.toastMessage = lawful
        ? `${off.name}已依律伏诛，史笔直书。`
        : `已赐死${off.name}，朝堂震动；${fac.name}好感${getQualitativeFavorDelta(-24)}、清流${getQualitativeFavorDelta(-10)}。`;
      break;
    }
    case 'implicate': {
      const oldLabel = off.officeLabel;
      const wasSangong = (state.sangong ?? []).some((r) => r.officialId === off.id);
      // 依律株连：保留法定亲族同党连坐，但不叠加政治震荡、冤狱与失政恶名；
      // 仅加等/越法路径才按大狱记代价。
      const deathLabel = lawful ? '依律株连伏诛' : '株连伏诛';
      const favorLoss = lawful ? 0 : 35;
      const shock = lawful ? 0 : 35;
      const unjustCost = lawful ? 0 : 2;
      clearSlot();
      off.status = 'dead';
      off.officeLabel = deathLabel;
      syncKinDeathOnOfficialDeath(state, off, deathLabel);
      if (off.sinecureCountyId) {
        const sinecureCounty = state.counties[off.sinecureCountyId];
        if (sinecureCounty?.sinecureAssignees) {
          sinecureCounty.sinecureAssignees = sinecureCounty.sinecureAssignees.filter((a) => a.id !== off.id);
        }
        delete off.sinecureCountyId;
      }
      // 三公伏诛：销册腾衔
      if (wasSangong && state.sangong?.length) {
        state.sangong = state.sangong.filter((r) => r.officialId !== off.id);
      }
      // 恶谥折入《佞臣录》
      appendExecutionShiyi(state, off, oldLabel, deathLabel, rng, legitimacy !== 'edict');

      // ==== 按亲等连坐在朝亲属：子赐死 / 兄弟流放 / 父削爵致仕 ====
      // 只连坐 status=active 的非宦官亲属；与同党连坐去重；每档设人数上限，防一次屠戮过众。
      const handled = new Set<string>([off.id]);
      const kinDone: { relation: string; name: string; fate: string }[] = [];

      // 清退亲属官位（含三公销册、登记空阙），并写卷宗/族谱留痕
      const stripKinOffice = (k: Official) => {
        if (k.officeId) {
          if (k.officeId in state.centralOffices) {
            state.centralOffices[k.officeId as CentralOfficeId].holderId = null;
            registerVacancy(state, k.officeId, 'dismissal');
          } else if (state.localOffices[k.officeId]) {
            state.localOffices[k.officeId].holderId = null;
            registerVacancy(state, k.officeId, 'dismissal');
          }
          vacateCountySeat(state, k, 'dismissal');
          closeCareer(k, state.turn);
          k.officeId = null;
        }
        if (state.sangong && state.sangong.some((r) => r.officialId === k.id)) {
          state.sangong = state.sangong.filter((r) => r.officialId !== k.id);
        }
      };
      const markKin = (k: Official, relation: string, fate: string, deathCause?: string) => {
        handled.add(k.id);
        stripKinOffice(k);
        k.status = deathCause ? 'dead' : fate.includes('流放') ? 'exiled' : 'retired';
        if (k.status === 'dead') syncKinDeathOnOfficialDeath(state, k, fate);
        if (k.status === 'exiled') k.neverReuse = true; // v2.7：流放永不复用
        k.officeLabel = fate;
        // 族诛连坐者本人无弹劾查实之罪，不入《佞臣录》，只留旧案卷。
        if (!deathCause) {
          k.honoraryTitle = undefined; // 削爵：夺虚衔
        }
        if (!k.conductLog) k.conductLog = [];
        k.conductLog.push({
          turn: state.turn,
          year: state.year,
          type: '其他',
          text: `因${off.name}株连伏诛，以${relation}连坐，${fate}。`,
        });
        if (!k.dossierNotes) k.dossierNotes = [];
        k.dossierNotes.push(`族诛连坐：${relation}，${fate}。`);
        kinDone.push({ relation, name: k.name, fate });
      };

      // 子（直系血脉，亲等最近）：赐死，最多 2 人
      let sonCap = 2;
      (off.childrenIds ?? []).forEach((cid) => {
        if (sonCap <= 0) return;
        const child = state.officials[cid];
        if (!child || handled.has(child.id) || child.faction === 'eunuch' || child.status !== 'active') return;
        markKin(child, '子', '族诛连坐赐死', '族诛连坐赐死');
        sonCap -= 1;
      });
      // 兄弟（旁系平辈）：革职流放，最多 3 人
      let sibCap = 3;
      (off.siblingIds ?? []).forEach((sid) => {
        if (sibCap <= 0) return;
        const sib = state.officials[sid];
        if (!sib || handled.has(sib.id) || sib.faction === 'eunuch' || sib.status !== 'active') return;
        markKin(sib, '兄弟', '族诛连坐流放');
        sibCap -= 1;
      });
      // 父（尊长）：削爵致仕，免死
      if (off.fatherId) {
        const father = state.officials[off.fatherId];
        if (father && !handled.has(father.id) && father.faction !== 'eunuch' && father.status === 'active') {
          markKin(father, '父', '族诛削爵致仕');
        }
      }
      const kinCount = kinDone.length;

      // 同党连坐（政治清算）：跳过已处置的亲属，仍最多 4 人
      let factionVictims = 0;
      Object.values(state.officials).forEach((o) => {
        if (o.id !== off.id && !handled.has(o.id) && o.faction === off.faction && o.status === 'active' && factionVictims < 4) {
          if (o.officeId && o.officeId in state.centralOffices) {
            state.centralOffices[o.officeId as CentralOfficeId].holderId = null;
          } else if (o.officeId && state.localOffices[o.officeId]) {
            state.localOffices[o.officeId].holderId = null;
            registerVacancy(state, o.officeId, 'dismissal');
          }
          handled.add(o.id);
          o.officeId = null;
          o.status = 'exiled';
          o.neverReuse = true; // 流放永不复用
          o.officeLabel = '株连革职流放·永不复用';
          factionVictims += 1;
        }
      });

      const victims = 1 + kinCount + factionVictims;
      fac.favor = clamp(fac.favor - favorLoss, 0, 100);
      fac.eventModifier -= shock;
      state.emperor.unjustExecutions += unjustCost;
      if (lawful) state.legacy.corruptionCasesHandled += 1;
      const kinDetail = kinCount
        ? `，夷族连坐亲族${kinCount}人（${kinDone.map((x) => x.relation + x.name + '·' + x.fate).join('、')}）`
        : '';
      if (!lawful) {
        state.legacy.notableFaults.push(
          `${state.emperor.eraName}${formatYear(state.year)}兴大狱株连${off.name}同党${factionVictims}人${kinDetail}`
        );
      }
      addChronicle(
        state, '人事',
        lawful
          ? `依律株连${off.name}门生故吏${factionVictims}人${kinDetail}；法司按验论罪，史笔直书不讳。`
          : `以大逆株连${off.name}门生故吏${factionVictims}人${kinDetail}；${fac.name}好感${getQualitativeFavorDelta(-favorLoss)}（株连大狱），一派元气大伤，朝堂人人自危。`,
        true
      );
      if (!lawful) tagRecentChronicle(state, 'indiscretion', '以大逆株连');
      state.toastMessage = lawful
        ? `已依律株连，同党${factionVictims}人、亲族${kinCount}人依律受牵，史笔直书。`
        : `已行株连大狱，同党${factionVictims}人、亲族${kinCount}人受牵，${fac.name}好感${getQualitativeFavorDelta(-favorLoss)}、势力重挫。`;
      break;
    }
  }

  // ==== 性格与贬官/罢官联动（用户确认版）====
  const punitive = ['demote', 'dismiss', 'imprison', 'exile', 'confiscate', 'execute'].includes(action);
  // 白名单埋点：中央重臣贬谪坐罪且属加重/越法路径，该派士风转持重；依律属正常执法不触发，不碰好感与势力
  if (punitive && punishedAsCentral && !lawful) {
    noteHeavyMinisterStanceTrend(state, off.faction, 'loss');
  }
  if (punitive && off.personality) {
    const p = off.personality;
    // 强硬官员遭贬：仅非依法路径触发同派鸣冤；法司按验定罪者不再视为「以言获罪」。
    if (p === 'strong' && !lawful) {
      fac.eventModifier += 8;
      state.memorials.unshift({
        id: `mem_strong_cry_${state.turn}_${off.id}`,
        turn: state.turn, kind: 'faction_protest',
        title: `${FACTION_META[off.faction].name}诸臣为${off.name}鸣冤疏`,
        senderName: `${FACTION_META[off.faction].name}诸臣`,
        senderOffice: '外朝联名', senderFaction: off.faction,
        body: `臣等窃见${off.name}以骨鲠获罪，言虽切直，心实忠于社稷。今一旦远贬，恐言路自是壅塞。伏乞陛下稍霁天威，还其旧职，以全忠直之臣之名。`,
        resolved: false, urgent: false,
        choices: [
          { id: 'insist', label: '维持原贬，弹压同党', costEnergy: 1, hint: '皇权威严亦损，该派怨望更深', style: 'danger' },
          { id: 'appease', label: '下诏温慰，量移近地', costEnergy: 1, hint: '稍缓该派怨气', style: 'secondary' },
        ],
      });
      addChronicle(state, '人事', `强臣${off.name}遭贬，${fac.name}诸臣联名鸣冤，朝议纷然。`, true);
      recordConduct(state, off.id, '弹劾', `${off.name}以直言获贬，同派多人为之鸣冤。`);
    } else if (p === 'weak') {
      // 软弱官员遭贬：几乎无人为其发声（不追加任何奏章）
      addChronicle(state, '人事', `${off.name}遭贬，朝中竟无人为之申辩，其势单可知。`);
    } else if (p === 'upright' && (action === 'dismiss' || action === 'execute') && !lawful) {
      // 刚直官员被罢官/赐死：皇室声望下跌，清流普遍同情
      state.imperialAuthority = clamp((state.imperialAuthority ?? 50) - 3, 0, 100);
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 6, 0, 100);
      addChronicle(state, '人事', `刚直之臣${off.name}获罪罢黜，士林以其守正不阿而同情，皇室声望微损。`, true);
    }
    // 恩荫出身遭贬：仅加重/越法路径父祖所在派系鸣冤；依律属正常执法不生怨望
    if (off.entryPath === '荫补' && off.patronOfficialId && punitive && !lawful) {
      const patron = state.officials[off.patronOfficialId];
      if (patron) {
        state.factions[patron.faction].favor = clamp(state.factions[patron.faction].favor - 5, 0, 100);
        state.factions[patron.faction].eventModifier += 5;
        addChronicle(state, '人事', `${off.name}以恩荫入仕，今遭贬黜，其父祖${patron.name}所在${FACTION_META[patron.faction].name}一派鸣冤。`);
      }
    }
    // 举荐出身遭贬：仅加重/越法路径扣举主信用；依律定罪不追坐举主
    if (punitive && !lawful) {
      const recommender = findRecommender(state, off);
      if (recommender) {
        const severity = action === 'execute' || action === 'confiscate' ? 3
          : action === 'imprison' || action === 'exile' || action === 'dismiss' ? 2 : 1;
        adjustRecommendationCredit(state, recommender.id, -severity);
        addChronicle(state, '人事', `${off.name}由${recommender.name}所荐，今以罪黜，举主负失察之责（${recommendationCreditLabel(recommender)}）。`, false);
      }
    }
    // 家族联动：仅加重/越法路径牵动同族；依律不连累同族派系好感
    if (punitive && !lawful) {
      const clanNote = applyClanReaction(state, off, false, off.faction);
      if (clanNote) {
        addChronicle(state, '人事', `${off.name}获罪，${clanNote}同声叹惋，相关派系好感微损。`, false);
      }
    }
  }

  // Check if frontier military nobles depleted -> 【边将乏人】
  checkFrontierShortage(state);
  calculateAllFactionPowers(state);
  state.rngSeed = rng.seed;
  return state;
}

/** 特旨极刑的额外代价：越过法司议罪，仍须在案凭据；冤狱与朝局动荡并加 */
function applySpecialEdictCost(state: GameState, targetName: string, targetId?: string): void {
  state.emperor.unjustExecutions = (state.emperor.unjustExecutions ?? 0) + 1;
  state.imperialAuthority = clamp((state.imperialAuthority ?? 50) - 5, 0, 100);
  Object.values(state.officials).forEach((o) => {
    if (o.status === 'active') o.loyalty = clamp(o.loyalty - 3, 0, 100);
  });
  state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 6, 0, 100);
  state.behaviorTags.屡兴大狱 = (state.behaviorTags.屡兴大狱 ?? 0) + 1;
  addChronicle(state, '人事', `特旨诛${targetName}，越过三法司议罪，朝臣人人自危，史笔以冤狱记。`, true);
  addRumor(state, '御史风闻', `陛下特旨诛${targetName}，越过法司议罪，言官惴惴。`, 'qingliu');

  // 大理寺覆核：若清廉大理寺卿在任，刑已行而覆核仍可追雪——生成折子请圣裁追雪或维持。
  // 不回溯已执行之刑、不动上面既有代价；是否减冤狱由玩家另择。
  const daliHolderId = state.centralOffices.dali_qing?.holderId;
  const dali = daliHolderId ? state.officials[daliHolderId] : undefined;
  if (dali && dali.status === 'active' && (dali.corruption ?? 50) < 35 && targetId &&
      !state.memorials.some((m) => !m.resolved && m.kind === 'dali_review' && m.targetOfficialId === targetId)) {
    state.memorials.unshift({
      id: `mem_dali_review_${targetId}_${state.turn}`,
      turn: state.turn,
      kind: 'dali_review',
      title: `大理寺覆核：${targetName}之狱`,
      senderName: dali.name,
      senderOffice: '大理寺',
      senderFaction: dali.faction,
      targetOfficialId: targetId,
      body:
        `臣${dali.name}覆核${targetName}一案：此诛越过三法司议罪，遽行极刑。\n` +
        `臣掌刑名，不敢以成事不说。若其间果有冤滞，乞陛下下诏追雪，复其名籍、恤其遗孤，以塞异议；` +
        `若罪状昭然、情法相符，则请明谕中外，以安众心。伏候圣裁。`,
      resolved: false,
      choices: [
        { id: 'redress', label: '下诏追雪', hint: '减冤狱、安民心、清流称善', style: 'primary' },
        { id: 'uphold', label: '维持原判', hint: '明谕罪状、皇权稍张，然冤狱仍记', style: 'secondary' },
      ],
    });
  }
}

/**
 * 加等发落的额外代价：加等已按重刑原代价结算，此处再记用法稍峻的朝议震荡。
 * 不消费主随机数、不新增存档字段、不触发大理寺覆核折（后者专属于越法特旨）。
 */
function applyAggravatedCost(state: GameState, targetName: string): void {
  state.imperialAuthority = clamp((state.imperialAuthority ?? 50) - 2, 0, 100);
  state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 3, 0, 100);
  addChronicle(state, '人事', `加等发落${targetName}，超出三法司本拟，用法稍峻，清流颇有异辞，史笔直书。`, true);
  addRumor(state, '御史风闻', `陛下于${targetName}一案加等发落，非三法司本拟，言官惴惴。`, 'qingliu');
}

/** 卷宗主动纠劾 / 御史风闻自动弹劾：生成弹劾折入宣政殿 */
export function startImpeachmentAction(
  prevState: GameState,
  targetId: string,
  source: 'auto' | 'manual'
): GameState {
  const state = cloneState(prevState);
  const rng = new SeededRng(state.rngSeed);
  if (state.officials[targetId]?.status !== 'active') {
    state.toastMessage = '该官员不在任，无从纠劾。';
    return state;
  }
  if (state.memorials.some((m) => !m.resolved && m.kind === 'official_impeachment' && m.targetOfficialId === targetId)) {
    state.toastMessage = '已有该官弹劾折待批。';
    return state;
  }
  const c = createImpeachmentCase(state, targetId, source, rng);
  if (!c) {
    state.toastMessage = '弹劾未成。';
    return state;
  }
  const mem = buildImpeachmentMemorial(state, c);
  state.memorials.unshift(mem);
  if (source === 'manual') {
    // 卷宗主动纠劾：玩家已明确要按验，直接付法司，不再二次裁决弹章
    resolveImpeachmentAccusation(state, mem, 'refer_trial');
    mem.resolved = true;
    mem.resolutionNote = `帝从卷宗付御史台纠劾，径付三法司按验，第 ${c.dueTurn} 季回报。`;
    state.toastMessage = `已付三法司按验${c.targetName}，第 ${c.dueTurn} 季回报。`;
  } else {
    addChronicle(state, '人事', `${c.accuserName}纠劾${c.targetLabel}${c.targetName}${c.crime}，请付三法司按验。`, true);
    state.toastMessage = `${c.accuserName}上纠劾折，请至宣政殿裁决。`;
  }
  state.rngSeed = rng.seed;
  return state;
}

/** 弹劾折裁决：付三法司 / 停职待勘 / 留中 */
export function resolveImpeachmentAccusation(state: GameState, mem: Memorial, choiceId: string): void {
  const c = state.impeachments?.find((x) => x.id === mem.impeachmentCaseId);
  const target = c ? state.officials[c.targetOfficialId] : undefined;
  if (choiceId === 'shelve') {
    if (c) closeImpeachment(state, c.id, '留中不问');
    state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 5, 0, 100);
    addRumor(state, '御史风闻', `纠劾${c?.targetName ?? ''}之章留中，言官颇有微词。`, 'qingliu');
    mem.resolutionNote = '朱批“留中”：弹章压下，不予追查。';
    return;
  }
  if (!c) {
    mem.resolutionNote = '案卷不全，无从付勘。';
    return;
  }
  c.status = 'in_progress';
  c.dueTurn = state.turn + (choiceId === 'suspend_first' ? 1 : 2);
  // 付法司即由三法司函询皇城司，密档以公文移交入案（未设司/无档则不移）
  const moved = transferDossiersToCase(state, c, 'inquiry');
  if (moved > 0) {
    addChronicle(state, '密奏', `三法司函询皇城司，移送${c.targetName}密档 ${moved} 条入案。`);
  }
  if (choiceId === 'suspend_first' && target) {
    // 先停职：解任但保留官身，付法司加速按验
    const old = target.officeLabel;
    if (target.officeId && target.officeId in state.centralOffices) {
      state.centralOffices[target.officeId as CentralOfficeId].holderId = null;
      registerVacancy(state, target.officeId, 'dismissal');
    } else if (target.officeId && state.localOffices[target.officeId]) {
      state.localOffices[target.officeId].holderId = null;
      registerVacancy(state, target.officeId, 'dismissal');
    }
    target.officeId = null;
    target.status = 'suspended';
    target.officeLabel = `停职待勘（原${old}）`;
    addChronicle(state, '人事', `命${target.name}停职待勘，付三法司按验。`);
  }
  const yushiSigner = impeachmentSignerShort(c, c.yushiName);
  mem.resolutionNote = `付三法司：刑部尚书${c.xingbuName}主持、${yushiSigner}会签，第 ${c.dueTurn} 季回报。` +
    (moved > 0 ? ` 已函询皇城司，移文密档 ${moved} 条附卷。` : '');
  state.toastMessage = moved > 0
    ? `已付三法司按验${c.targetName}，皇城司移文 ${moved} 条入案。`
    : `已付三法司按验${c.targetName}。`;
}

/** 皇城司移文折裁决：朱批付法司则建案并入公文密档；封存则不立案 */
export function resolveHuangchengsiTransfer(state: GameState, mem: Memorial, choiceId: string): void {
  const targetId = mem.transferTargetOfficialId;
  const target = targetId ? state.officials[targetId] : undefined;
  if (!targetId || !target || target.status !== 'active') {
    mem.resolutionNote = '该官已不在任，移文作废。';
    return;
  }
  if (choiceId === 'shelve') {
    mem.resolutionNote = '朱批「封存原档」：密档仍留御前，不移三法司，该官暂不按验。';
    state.toastMessage = `已封存${target.name}密档，暂不付勘。`;
    return;
  }
  // 朱批付法司：建案（source=intel_transfer），密档作为公文移写入案
  const rng = new SeededRng(state.rngSeed);
  const c = createImpeachmentCase(state, targetId, 'intel_transfer', rng);
  if (!c) {
    mem.resolutionNote = '建案未成，移文暂存。';
    return;
  }
  state.rngSeed = rng.seed;
  const dossiers = mem.transferDossiers ?? [];
  c.transferredDossiers = dossiers;
  c.transferKind = 'proactive';
  refreshCaseIntegrityNote(state, c);
  c.status = 'in_progress';
  c.dueTurn = state.turn + 2;
  mem.resolutionNote = `朱批准移文：皇城司密档 ${dossiers.length} 条以公文入三法司卷宗，第 ${c.dueTurn} 季回报。`;
  state.toastMessage = `已准皇城司移文，${target.name}案付三法司按验。`;
  addChronicle(state, '密奏', `帝准皇城司移文，${target.name}密档 ${dossiers.length} 条移送三法司按验。`);
}

/** 定罪折裁决：依律处置 / 诬告反坐 / 证据不足 / 特旨 */
export function resolveImpeachmentVerdict(prevState: GameState, caseId: string, choiceId: string): GameState {
  const state = cloneState(prevState);
  const rng = new SeededRng(state.rngSeed);
  const c = state.impeachments?.find((x) => x.id === caseId);
  if (!c || c.status !== 'reported') return state;
  const target = state.officials[c.targetOfficialId];
  const manualUnfounded = c.source === 'manual' && c.result === 'false_charge';
  const isSpecial = choiceId === 'special_execute' || choiceId === 'special_implicate';
  const isAggravated = choiceId === 'sentence_aggravate';
  const sentenceChoice = isSentenceChoice(choiceId);
  const sentenceTier = sentenceChoice ? sentenceTierForChoice(c, choiceId, target, state) : null;
  const punishMap: Record<string, PunishmentType> = {
    special_execute: 'execute', special_implicate: 'implicate',
  };
  const action: PunishmentType | null = sentenceTier
    ? sentencePunishment(sentenceTier)
    : (punishMap[choiceId] ?? null);
  let disposition = sentenceTier ? SENTENCE_LABEL[sentenceTier] : '结案';

  // 三法司审出诬告，则在案的皇城司密档即时作废，并压低提举官声望与
  // 该目标可靠度缓存；chiefIntelAbility 读取声望，此后密档可靠度自然下降。
  if (c.result === 'false_charge' && !manualUnfounded) {
    const invalidKeys = new Set((c.transferredDossiers ?? []).map((d) => `${d.turn}|${d.text}`));
    const intel = state.intelligence;
    let invalidated = 0;
    if (intel) {
      const before = intel.surveillanceLog?.length ?? 0;
      // 记下被作废密档的署名勾当官，诬告成立后降档
      const invalidReporters = new Set<string>();
      (intel.surveillanceLog ?? []).forEach((l) => {
        const bad = (invalidKeys.size > 0 && invalidKeys.has(`${l.turn}|${l.text}`))
          || Boolean(l.refKeys?.includes(`official:${c.targetOfficialId}`));
        if (bad && l.reporterName) invalidReporters.add(l.reporterName);
      });
      intel.surveillanceLog = (intel.surveillanceLog ?? []).filter((l) => {
        if (invalidKeys.size > 0 && invalidKeys.has(`${l.turn}|${l.text}`)) return false;
        if (l.refKeys?.includes(`official:${c.targetOfficialId}`)) return false;
        return true;
      });
      invalidReporters.forEach((name) => demoteReporterReliability(state, name));
      invalidated = Math.max(0, before - intel.surveillanceLog.length);
      const relKey = `official:${c.targetOfficialId}`;
      if (intel.reliabilityByTarget && typeof intel.reliabilityByTarget[relKey] === 'number') {
        intel.reliabilityByTarget[relKey] = clamp(intel.reliabilityByTarget[relKey] - 20, 0, 100);
      }
    }
    const chiefId = intel?.chiefId;
    const chief = chiefId ? state.officials[chiefId] : undefined;
    if (chief) {
      chief.prestige = clamp(chief.prestige - 8, 0, 100);
      chief.loyalty = clamp(chief.loyalty - 4, 0, 100);
    }
    // 构陷密档坐实则清流好感小损，只留史笔，不新增弹劾折。
    const framed = Boolean(c.frameSuspected);
    if (framed) adjustFavor(state, 'qingliu', -2);
    addChronicle(state, '政事', framed
      ? `${c.targetName}案审为诬告，皇城司在案密档 ${invalidated} 条作废；朝议谓偏听内臣，几成冤狱，提举官声望受损。`
      : `${c.targetName}案审为诬告，皇城司在案密档 ${invalidated} 条作废，提举官声望受损。`, true);
  } else if (manualUnfounded) {
    // 御旨付勘失实只作“所劾无实”，不坐御史诬告，也不连坐作废皇城司密档。
    addChronicle(state, '政事', `${c.targetName}案按验无实，前议寝息；朝议谓君上过听风闻，言官无罪。`, true);
  }

  if ((action || sentenceTier === 'exempt') && target) {
    // 依律档（免罚/减等/依律）查实定罪：打劣迹标记，使既有赐死逻辑不计冤狱；
    // 加等发落与越法特旨不打，照计冤狱，令加重处罚承担政治代价。
    if (!isSpecial && !isAggravated && (action === 'execute' || action === 'implicate')) {
      target.scandalFlag = true;
    }
    // 弹劾折定罪（law_ / sentence_ 前缀）经三法司按验，本身即程序，跳过在案凭据门槛。
    const skipEvidenceCheck = choiceId.startsWith('law_') || sentenceChoice;
    // 依律档=lawful（只留刑罚本身、不生政治连带）；加等发落=other（按重刑原代价结算）；越法特旨=edict。
    const legitimacy: PunishmentLegitimacy = isSpecial ? 'edict' : isAggravated ? 'other' : 'lawful';
    let next = sentenceTier === 'exempt' ? state
      : punishOfficial(state, target.id, action!, skipEvidenceCheck, legitimacy);
    // 罪名分档——罚俸季数随 severity（轻1/中2/重3），默认中档与旧行为一致
    if (action === 'dock_salary') {
      const dockSeasons = c.severity === '轻' ? 1 : c.severity === '重' ? 3 : 2;
      const docking = next.officials[target.id];
      if (docking) docking.salaryDockSeasons = dockSeasons;
    }
    if (isSpecial) {
      applySpecialEdictCost(next, target.name, target.id);
      calculateAllFactionPowers(next);
    } else if (isAggravated) {
      applyAggravatedCost(next, target.name);
      calculateAllFactionPowers(next);
    }
    // punishOfficial 返回新 state，需把本函数后续操作作用于它
    const verdictState = next;
    const c2 = verdictState.impeachments.find((x) => x.id === caseId)!;
    closeImpeachment(verdictState, caseId, sentenceTier ? SENTENCE_LABEL[sentenceTier] : dispositionOf(choiceId));
    const report = verdictState.memorials.find((m) => m.id === `mem_impeach_report_${caseId}` && !m.resolved);
    if (report) {
      report.resolved = true;
      report.resolutionNote = `圣裁：${sentenceTier ? SENTENCE_LABEL[sentenceTier] : dispositionOf(choiceId)}。${isSpecial ? '此乃特旨，史笔另记。' : '依三法司按验论罪。'}`;
    }
    verdictState.rngSeed = rng.seed;
    return verdictState;
  }
  // 非惩戒处置
  if (choiceId === 'rebuke_accuser') {
    const acc = c.accuserId ? state.officials[c.accuserId] : undefined;
    if (acc) acc.loyalty = clamp(acc.loyalty - 12, 0, 100);
    state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 8, 0, 100);
    disposition = '斥责御史';
  } else if (choiceId === 'warn_both') {
    disposition = '告诫双方';
  } else if (choiceId === 'reassure_target' && target) {
    target.loyalty = clamp((target.loyalty ?? 60) + 6, 0, 100);
    target.prestige = clamp((target.prestige ?? 50) + 2, 0, 100);
    disposition = '慰谕被劾官';
  } else if (choiceId === 'uphold_accuser' && target) {
    target.loyalty = clamp(target.loyalty - 15, 0, 100);
    state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 5, 0, 100);
    disposition = '维护御史续查';
  } else if (choiceId === 'transfer' && target) {
    // 明升暗降改为真虚衔荣养——清实职、入散官册、加恩礼；不合例则退为旧外放贬谪，名实相符。
    const def = eligibleHonoraryRank(state, target);
    const promoted = def ? promoteToHonoraryRank(state, target.id, def.rank) : false;
    if (promoted && def) {
      disposition = `明升暗降·授${def.rank}荣养`;
      addChronicle(state, '人事', `帝从弹劾之议，升${target.name}为${def.rank}荣养虚衔，尊其位而夺其实权，恩礼不失。`);
    } else {
      if (target.officeId && target.officeId in state.centralOffices) {
        state.centralOffices[target.officeId as CentralOfficeId].holderId = null;
        registerVacancy(state, target.officeId, 'transfer');
      } else if (target.officeId && state.localOffices[target.officeId]) {
        state.localOffices[target.officeId].holderId = null;
        registerVacancy(state, target.officeId, 'transfer');
      }
      target.officeId = null;
      target.status = 'demoted';
      target.officeLabel = '外放贬谪待复';
      disposition = '外放贬谪待复（无合例散官虚衔）';
    }
  } else if (choiceId === 'monitor' && target) {
    // 留任长期监视做实——列入皇城司重点关注并当季起一条密报线（复用现有 intel 字段）
    disposition = '留任长期监视';
    markUnderLongTermWatch(state, target);
  } else if (choiceId === 'close_case') {
    disposition = manualUnfounded ? '寝议结案' : '结案不问';
  }
  closeImpeachment(state, caseId, disposition);
  const report = state.memorials.find((m) => m.id === `mem_impeach_report_${caseId}` && !m.resolved);
  if (report) {
    report.resolved = true;
    report.resolutionNote = `圣裁：${disposition}。`;
  }
  state.toastMessage = `${c.targetName}案结：${disposition}。`;
  state.rngSeed = rng.seed;
  return state;
}

function dispositionOf(choiceId: string): string {
  const map: Record<string, string> = {
    special_execute: '特旨赐死', special_implicate: '特旨诛杀',
  };
  return map[choiceId] ?? '结案';
}

/**
 * 留任长期监视做实：给目标官打密监标记、加深皇城司线人、当季起一条关注密档。
 * 密档署名勾当官按派生种子确定性择取；情报等级为 0 时只打标记不起密档。
 */
function markUnderLongTermWatch(state: GameState, target: Official): void {
  target.underLongTermWatchSince = state.turn;
  const intel = state.intelligence;
  if (!intel || intel.level === 0) return;
  const key = `official:${target.id}`;
  intel.informantDepth = { ...(intel.informantDepth ?? {}), [key]: Math.min(5, (intel.informantDepth?.[key] ?? 0) + 1) };
  const roster = intel.gouDangOfficers ?? [];
  const pick = new SeededRng(state.rngSeed ^ (state.turn * 41 + target.id.length * 17)).pick(roster);
  const reporterName = pick?.name;
  const core = `密档：奉旨留任${target.name}，著皇城司暗为监察，留意其交游与案牍动静，日后有异即时密奏。`;
  intel.surveillanceLog = [...(intel.surveillanceLog ?? []), {
    turn: state.turn,
    year: state.year,
    season: state.season,
    target: target.name,
    text: reporterName ? `${reporterName}谨密奏：${core}` : core,
    core,
    ...(reporterName ? { reporterName } : {}),
    category: 'capital_official' as const,
    refKeys: [key],
    intelLevel: Math.min(3, intel.level) as 1 | 2 | 3,
  }].slice(-60);
}

/**
 * 密监消费：密监中的县若知县贪迹渐显，由皇城司耳目主动密奏一条（加速查实）。
 * 每县每季至多一条、同季去重；成报与否用派生种子判定，绝不消费主 RNG。
 */
function emitMonitoredCountyIntel(state: GameState): void {
  const intel = state.intelligence;
  if (!intel || intel.level === 0) return;
  const stamp = `${state.year}-${state.season}`;
  for (const county of Object.values(state.counties)) {
    if (!county.monitoredByEunuch) continue;
    const corrupt = county.magistrateCorruption ?? 0;
    const hidden = county.hiddenLandRate ?? 0;
    // 贪迹或隐田超阈值才由耳目密奏；清白者密监只作威慑，不造情报
    if (corrupt < 50 && hidden < 0.22) continue;
    const claimKey = `watch:${county.id}:${stamp}`;
    if ((intel.surveillanceLog ?? []).some((l) => l.claimKey === claimKey)) continue;
    if (!new SeededRng(state.rngSeed ^ (state.turn * 53 + county.id.length * 29)).chance(0.7)) continue;
    const core = `密报：${county.name}知县${county.magistrateName ?? '某'}自奉旨密监以来，账册与乡评渐见不合，${corrupt >= 50 ? '民间颇有敛财之议' : '田册疑有隐漏'}，请旨按验。`;
    intel.surveillanceLog = [...(intel.surveillanceLog ?? []), {
      turn: state.turn,
      year: state.year,
      season: state.season,
      target: county.name,
      text: core,
      core,
      category: 'local_official' as const,
      refKeys: [`county:${county.id}`],
      claimKey,
      intelLevel: Math.min(3, intel.level) as 1 | 2 | 3,
    }].slice(-60);
    addRumor(state, "宦官密报", `${county.name}密监有异，密折已呈御览。`, "eunuch");
  }
}

function checkFrontierShortage(state: GameState): void {
  const availableNobles = Object.values(state.officials).filter(
    (o) => o.faction === 'xungui' && (o.status === 'reserve' || o.status === 'active')
  ).length;
  if (availableNobles < 11) {
    state.daos.shuofang.fortification = clamp(state.daos.shuofang.fortification - 6, 20, 100);
    state.daos.hanning.fortification = clamp(state.daos.hanning.fortification - 6, 20, 100);
    state.frontiers.beidi.pressure = clamp(state.frontiers.beidi.pressure + 12, 0, 100);
    state.frontiers.xirong.pressure = clamp(state.frontiers.xirong.pressure + 12, 0, 100);
    const alreadyExists = state.memorials.some((m) => !m.resolved && m.title.includes('边将乏人'));
    if (!alreadyExists) {
      state.memorials.unshift({
        id: `mem_shortage_${state.turn}`,
        turn: state.turn,
        kind: 'crisis_event',
        title: '【边将乏人】勋贵将才枯竭，边防自动下滑',
        senderName: '枢密院',
        senderOffice: '枢密院急递',
        senderFaction: 'xungui',
        body: '近岁清洗勋贵过狠，边境武职又按制须出勋贵一池，致合格边将严重短缺！朔方、瀚宁边防耐久下滑，北狄、西戎伺机而动。',
        resolved: false,
        urgent: true,
        choices: [
          { id: 'draft_nobles', label: '恩荫起复勋贵子弟补边', costEnergy: 1, costSilver: 60000, hint: '急补勋贵青年将领入池，但勋贵势力回潮', style: 'primary' },
          { id: 'endure', label: '暂由现有边将兼领', costEnergy: 0, hint: '不增勋贵势力，但边患压力持续上升', style: 'secondary' },
        ],
      });
    }
  }
}

// 3. 紫宸殿单独召见（为对话式：按提问生成回答，掌握度随次数加深）
import { SummonQuestionId, SummonDialogueExchange } from '../types/game';
export function summonOfficial(prevState: GameState, officialId: string, questions?: SummonQuestionId[]): GameState {
  const state = cloneState(prevState);
  const off = state.officials[officialId];
  if (!off) {
    return state;
  }
  const rng = new SeededRng(state.rngSeed);
  const qs = questions && questions.length ? questions : (['duty', 'advice'] as SummonQuestionId[]);
  const dialogue = generateSummonDialogue(state, off, qs, rng);

  // 累计召见次数 → 掌握度提升（1次=略知 2次=详明，不直接显示精确四维）
  const prev = state.summons?.[officialId];
  const count = (prev?.count ?? 0) + 1;
  const stanceHistory = [...(prev?.stanceHistory ?? []), off.faction];
  if (!state.summons) state.summons = {};
  state.summons[officialId] = { officialId, count, lastTurn: state.turn, lastDialogue: dialogue, stanceHistory };
  // 真实立场信号落库（三次同向才解锁派系标签，供 getFactionHint 读）
  const stance = stanceFromDialogue(off, dialogue);
  recordStanceSignal(state, officialId, stance.direction, stance.context);
  off.intelLevel = count >= 2 ? 2 : 1; // 两次以上才算"详明"
  off.loyalty = clamp(off.loyalty + 5, 0, 100);
  state.rngSeed = rng.seed;

  // 对齐澄闻殿回路：问答凝练的情报写入皇城司卷宗（带 refKeys 供决策界面匹配）。
  if (state.intelligence) {
    const log = state.intelligence.surveillanceLog ?? [];
    dialogue.forEach((d) => {
      if (!d.intel) return;
      log.push({
        turn: state.turn,
        target: d.targetName ?? off.name,
        text: d.intel!.text,
        category: d.intel!.category,
        refKeys: d.intel!.refKeys,
        intelLevel: 1,
      });
    });
    state.intelligence.surveillanceLog = log.slice(-60);
  }

  // 考课联动：据实评语写入官员档案，供三载考绩参酌（与澄闻殿同口径）。
  const centralTopics = new Set<SummonQuestionId>(['treasury', 'border', 'personnel', 'justice', 'grain', 'bandits', 'people']);
  const askedSet = new Set<SummonQuestionId>(qs);
  const hasTopic = [...askedSet].some((q) => centralTopics.has(q));
  const exposedIssue = dialogue.some((d) => d.intel && /积欠|不靖|盗|流民|隐田|兵额|府库见绌|见绌|悬缺|不谨|未结|宜严/.test(d.intel.text));
  off.auditNote = hasTopic && exposedIssue
    ? `紫宸殿召对面奏国事，据实无隐，应对详明，考等宜从优叙。`
    : hasTopic
      ? `紫宸殿召对面奏朝政，应答有据，考等照常。`
      : `紫宸殿应询职掌与同僚，应对如常，无殊绩可纪。`;
  recordConduct(state, off.id, '述职', off.auditNote);

  // 行动闭环：召对问出弊端则生成"紫宸殿召对密参折"供朱批（与澄闻殿陈情折内外呼应）。
  // 每名官员至多一份（以 eventTemplateId 去重），避免反复召见刷折。
  if (exposedIssue) {
    const followupId = `summon_followup_${officialId}`;
    if (!state.memorials.some((m) => (m.eventTemplateId ?? '').startsWith(followupId))) {
      const hit = dialogue.find((d) => d.intel && /积欠|不靖|盗|流民|隐田|兵额|府库见绌|见绌|悬缺|不谨|未结|宜严/.test(d.intel.text));
      const issue = hit?.intel?.text ?? off.auditNote;
      const tpl = hit?.questionId === 'treasury' ? 'treasury'
        : hit?.questionId === 'border' ? 'border'
        : hit?.questionId === 'personnel' ? 'personnel'
        : hit?.questionId === 'justice' ? 'justice' : 'general';
      state.memorials.unshift({
        id: `mem_summon_followup_${officialId}`,
        turn: state.turn,
        kind: 'court_event',
        eventTemplateId: `${followupId}:${tpl}`,
        title: `紫宸殿召对密参·${off.officeLabel}`,
        senderName: off.name,
        senderOffice: off.officeLabel,
        senderFaction: off.faction,
        body: `臣${off.name}今蒙紫宸殿召对，据实陈明：${issue}。此系内廷密参，未经外朝，愿陛下宸衷独断，或遣使覆按，或下旨催办。`,
        resolved: false,
        choices: [
          { id: 'investigate', label: '遣使覆核', hint: '付御史台按验或遣中使密查，卷宗在案', style: 'primary' },
          { id: 'urge', label: '下旨催办', hint: '责令有司限期办结，稍增民心压力', style: 'secondary' },
          { id: 'archive', label: '留中备案', hint: '卷宗存查，暂不处置', style: 'secondary' },
        ],
      });
    }
  }

  // 对答全文玩家已在召见面谈中读过，风闻只记摘要，避免同一段文字重复堆叠。
  addRumor(state, '宦官密报', `紫宸殿召见${off.name}（${off.officeLabel}）：问以${dialogue.map((d) => d.questionLabel).join('、')}，对答详见紫宸殿召见实录。`, off.faction);
  addChronicle(state, '密奏', `于紫宸殿召见${off.name}，问以${dialogue.map((d) => d.questionLabel).join('、')}，加意安抚。`);
  const rangeLine = `（已召${count}次 · 治才${getStatRange(off.admin, count)} 武略${getStatRange(off.military, count)} 声望${getStatRange(off.prestige, count)} 野心${getStatRange(off.ambition, count)} · ${getFactionHint(off, count, stanceHistory)}）`;
  state.toastMessage = `召见${off.name}完成。${rangeLine}\n对话已记入密折——可在紫宸殿「单独召见朝臣」页左侧查阅召回实录。`;
  return state;
}

// 4. 主动遣使查核现职知县（来自司农寺或紫宸殿）
export function dispatchCountyInvestigation(
  prevState: GameState,
  countyId: string,
  method: 'yushi' | 'zhongshi'
): GameState {
  const state = cloneState(prevState);
  const county = state.counties[countyId];
  if (!county) return state;
  // 引擎层幂等——该县已有在办核查则不再重复派遣（UI 已遮挡，此处防绕过）。
  if (county.underInvestigation) {
    state.toastMessage = `${county.name}已有御史/中使在办核查，须待回报后再议。`;
    return state;
  }
  // 中使查县吃在任者履职画像——缺员则不可差遣，零扣款。
  const fieldProfile = method === 'zhongshi' ? zhongshiFieldworkProfile(state) : null;
  if (method === 'zhongshi' && fieldProfile && !fieldProfile.available) {
    state.toastMessage = fieldProfile.notice;
    return state;
  }
  const silverCost = method === 'zhongshi' ? 1200 * ECONOMY_SCALE : 0;
  // 中使探查动用内帑（皇帝私财），不再扣国库；内帑不足只提示、不阻断。
  if (silverCost > 0) {
    if (!state.imperialPurser) state.imperialPurser = { balance: 0, lastIncome: [], lastUpkeep: 0, totalBribes: 0 };
    if (state.imperialPurser.balance < silverCost) {
      state.toastMessage = `内帑不足：遣巡察中使需 ${silverCost.toLocaleString()} 两，折子照常呈上，暂未扣款。`;
    } else {
      state.imperialPurser.balance -= silverCost;
      state.imperialPurser.lastUpkeep = (state.imperialPurser.lastUpkeep ?? 0) + silverCost;
    }
  }
  county.underInvestigation = true;
  const rng = new SeededRng(state.rngSeed);

  const resultType: InvestigationResultType =
    county.magistrateCorruption >= 52 || county.hiddenLandRate >= 0.22
      ? 'corrupt'
      : method === 'yushi' && rng.chance(0.35)
      ? 'obstructed'
      : county.magistrateFaction === 'haoqiang' && rng.chance(0.45)
      ? 'nepotism'
      : 'clean';

  const reportText = buildCountyIncumbentReport(county, method, resultType, fieldProfile?.dossierTail ?? '');

  const inv: InvestigationCase = {
    id: `inv_${state.turn}_${rng.int(1000, 9999)}`,
    type: method,
    targetKind: 'county_incumbent',
    title: `${method === 'zhongshi' ? '巡察中使密查' : '巡按御史核查'}·${county.name}`,
    daoId: county.daoId as DaoId,
    countyId: county.id,
    startedTurn: state.turn,
    dueTurn: method === 'zhongshi' ? state.turn : state.turn + 1,
    silverSpent: silverCost,
    status: method === 'zhongshi' ? 'reported' : 'in_progress',
    resultType: method === 'zhongshi' ? resultType : undefined,
    reportText: method === 'zhongshi' ? reportText : undefined,
  };
  state.investigations.unshift(inv);

  if (method === 'zhongshi') {
    // 中使查知县只影响被查县（county.underInvestigation 已于上方设置）
    // 不再令全道停摆——原 dao.stallSeasons 会让本道所有县钱粮同减，名实不符。
    // 派遣本身小幅抬升，查实劣迹才追加；同季多次递减，避免刷中使令宦官一夜越线
    chargeZhongshiEunuchPower(state, resultType === 'corrupt' || resultType === 'nepotism', fieldProfile ?? undefined);
    // 密查所得回灌皇城司卷宗，供后续奏折"相关密档"与弹劾强证引用真实在案条目
    noteZhongshiDossier(state, {
      target: county.name,
      text: reportText,
      refKeys: [`county:${county.id}`, county.magistrateId ? `official:${county.magistrateId}` : ''].filter(Boolean),
    });
    state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor - 4 + (fieldProfile?.favorDelta ?? 0), 0, 100);
    state.toastMessage = `巡察中使已当季密折回报${county.name}实情${fieldProfile?.toastTail ? `（${fieldProfile.toastTail}）` : ''}，请至紫宸殿审阅处置。`;
  } else {
    state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 2, 0, 100);
    state.toastMessage = `已遣巡按御史赴${county.name}明察，预计下季呈报紫宸殿。`;
  }

  state.rngSeed = rng.seed;
  calculateAllFactionPowers(state);
  return state;
}

function buildCountyIncumbentReport(
  county: CountyData,
  method: 'yushi' | 'zhongshi',
  resultType: InvestigationResultType,
  tail = ''
): string {
  const mag = county.magistrateName ?? '署理县丞';
  if (method === 'zhongshi') {
    if (resultType === 'corrupt') {
      return `【中使密折】查实${county.name}现任${mag}与当地豪强勾结，暗匿田亩、私吞夏秋羡余，账册造假证据确凿！${tail}`;
    }
    if (resultType === 'nepotism') {
      return `【中使密折】${county.name}${mag}本身尚无巨额贪墨，然其与本府长官系姻亲故旧，实为${county.magistrateFaction ? FACTION_META[county.magistrateFaction].name : '地方'}渗透基层之棋子。${tail}`;
    }
    return `【中使密折】详核${county.name}田亩文契与书信往来，${mag}操守尚可，田赋账目大体清楚，暂未见贪墨实据。${tail}`;
  } else {
    if (resultType === 'obstructed') {
      return `【御史巡按奏报】臣巡至${county.name}，地方官绅口径一致、所呈皆套话，实情难以深究。`;
    }
    if (resultType === 'corrupt') {
      return `【御史巡按奏报】据乡民举报，${county.name}${mag}催科过苛且账目亏空，疑有贪腐隐田情事，请旨拿问。`;
    }
    return `【御史巡按奏报】走访${county.name}乡评，${mag}履历清白，暂查无实据。`;
  }
}

/**
 * 全员轮转专用任命回调：
 * 道/府州槽位直接复用 appointToOffice；县级席位在其基础上补回 county 平铺快照
 * 否则只改 Official.officeId、县里仍挂旧知县/县尉，轮转会出现名实不符。
 * 调用方传入的 cur 不被就地修改：先克隆、再清旧席、最后试任命；失败即丢弃克隆。
 */
function appointRotationOffice(
  cur: GameState,
  officeId: string,
  candidateId: string,
): { state: GameState; ok: boolean } {
  const seat = parseCountySeatOfficeId(officeId);
  let prepared = cur;
  let previousHolderId: string | null = null;
  if (seat) {
    prepared = cloneState(cur);
    const candidate = prepared.officials[candidateId];
    if (!candidate) return { state: cur, ok: false };
    // 先把候选人在旧县的平铺席位清掉（transfer 不置出缺计数）。
    vacateCountySeat(prepared, candidate, 'transfer');
    const county = prepared.counties[seat.countyId];
    if (!county) return { state: cur, ok: false };
    if (seat.seat === 'marshal') {
      previousHolderId = county.marshalOfficialId ?? county.marshalId ?? null;
    } else {
      previousHolderId = county.magistrateOfficialId ?? county.magistrateId ?? null;
    }
    const previousHolder = previousHolderId ? prepared.officials[previousHolderId] : undefined;
    if (previousHolder) vacateCountySeat(prepared, previousHolder, 'transfer');
  }

  // 全员轮转是制度性铨选，不是皇帝驳回荐举；以 viaRecommendation=true 抑制违议计数。
  const nextState = appointToOffice(prepared, officeId, candidateId, false, true);
  const moved = nextState.officials[candidateId];
  if (moved?.officeId !== officeId) return { state: cur, ok: false };
  if (!seat) return { state: nextState, ok: true };

  const county = nextState.counties[seat.countyId];
  if (!county) return { state: nextState, ok: true };
  if (seat.seat === 'marshal') {
    county.marshalId = candidateId;
    county.marshalOfficialId = candidateId;
    county.marshalName = moved.name;
    county.marshalFaction = moved.faction;
    county.marshalMilitary = moved.military;
    county.marshalCorruption = moved.corruption;
    county.marshalTenure = 0;
    county.marshalPersonality = moved.personality;
    ensureCountyMarshal(nextState, county);
  } else {
    county.magistrateId = candidateId;
    county.magistrateOfficialId = candidateId;
    county.magistrateName = moved.name;
    county.magistrateFaction = moved.faction;
    county.magistrateAdmin = moved.admin;
    county.magistrateCorruption = moved.corruption;
    county.magistrateTenure = 0;
    county.magistratePersonality = moved.personality;
    county.vacantSeasons = 0;
    county.underInvestigation = false;
    onCountyMagistrateAppointment(nextState, county, previousHolderId, true);
  }
  return { state: nextState, ok: true };
}

/**
 * 第一批折子组装：文／武考课折＋近臣专门折。
 * - 考课等第由后台公式定值，折子只作结果告知与单一「依议施行」确认，不设留中／驳回。
 * - 县级下下／连续两考中下自动削职为民，不经朱批，生成即落位真实 state。
 * - 连续两考上上强制拔擢随本轨考课折落位；考课期不设玩家干预，同分者由系统依
 *   「分数→累计在任季数→年龄→稳定序号」直接定人，不再生成同分争阙钦定折。
 * - 第一批全部批复落位后，再基于真实存档即时生成第二批文／武轮转折。
 * 全程纯读推导＋派生落位，零主 RNG 消费。
 */
function buildFirstBatchAppraisalMemorials(
  state: GameState,
  result: ReturnType<typeof runAnnualAppraisal>,
  eraTitle: string,
): Memorial[] {
  const plan = planAppraisalCycle(state, result);
  // 记录本季第一批考课已处置官员名单，供第二批更调折入池时统一排除；
  // 含升迁／迁重／权署／留任最重阙／贬黜／削职／强制拔擢／腾阙／战事锁定者。
  state.appraisalHandledOfficialIdsThisTurn = Array.from(plan.appraisalHandledIds);
  // 不经朱批：地方正六品县级下下／连续两考中下自动削职为民，生成即落位
  for (const a of plan.autoDismissals) {
    const outcome = dismissAppraisalOfficial(state, a.officialId);
    addChronicle(state, '人事',
      `${a.grade === '中下' ? '连续两考中下依例视同下等' : '考课下下'}：${a.name}（${a.officeLabel}）不经朱批自动削职为民。${outcome.note}`);
  }

  const libu = namedOfficeSender(state, 'libu_personnel', { senderName: '吏部尚书', senderOffice: '尚书省吏部', senderFaction: 'qingliu' });
  const shangshu = namedOfficeSender(state, 'shangshuling', { senderName: '尚书令', senderOffice: '尚书省', senderFaction: 'qingliu' });
  const bingbu = namedOfficeSender(state, 'bingbu', { senderName: '兵部尚书', senderOffice: '尚书省兵部', senderFaction: 'xungui' });
  const shumi = namedOfficeSender(state, 'shumishi', { senderName: '枢密使', senderOffice: '枢密院', senderFaction: 'xungui' });
  const duzhi = namedOfficeSender(state, 'bingbi_taijian', { senderName: '入内内侍省都知', senderOffice: '入内内侍省', senderFaction: 'eunuch' });
  const civilCo = [libu.senderName, shangshu.senderName].filter(Boolean);
  const militaryCo = [bingbu.senderName, shumi.senderName].filter(Boolean);

  const forcedByTrack = (track: 'civil' | 'military') => plan.forcedPromotions.filter((f) =>
    (rotationLine(f.toOfficeId, state) === 'military' ? 'military' : 'civil') === track);

  const appraisalBody = (
    name: string,
    decisions: ReturnType<typeof planAppraisalCycle>['civilDecisions'],
    forced: ReturnType<typeof planAppraisalCycle>['forcedPromotions'],
  ): string => {
    const bonus = decisions.filter((d) => (d.salaryDelta ?? 0) > 0).length;
    const dock = decisions.filter((d) => (d.salaryDelta ?? 0) < 0).length;
    const promote = decisions.filter((d) => d.action === 'promote' || d.action === 'lateral_heavier' || d.action === 'provisional_heavier').length;
    const demote = decisions.filter((d) => d.action === 'demote' || d.action === 'dismiss').length;
    const lines = [
      `${name}奏：三载考绩既毕，谨按五等第高下定其升降俸禄，俸禄增减止于本届、下届重评。`,
      `本届议升迁及同秩迁重${promote}员、减俸申斥${dock}员、加俸${bonus}员、贬黜${demote}员；另下下县级依例不经朱批自动削职${plan.autoDismissals.length}员${forced.length ? `，连续两考上上依例强制拔擢${forced.length}员` : ''}。`,
      '考课等第由定例核算，只候陛下依议施行；人事迁徙另具更调折续奏。',
    ];
    return lines.join('\n');
  };

  const out: Memorial[] = [];
  // 文官考课折（监察官、同知枢密院事并入文官序列）
  const civilForced = forcedByTrack('civil');
  out.push({
    id: `mem_appraisal_civil_${state.turn}`,
    turn: state.turn,
    kind: 'appraisal_report',
    appraisalTrack: 'civil',
    coSigners: civilCo,
    title: `${eraTitle}文官考课折`,
    senderName: civilCo.join('、'),
    senderOffice: libu.senderOffice,
    senderFaction: libu.senderFaction,
    senderId: libu.senderId,
    appraisalEntries: [],
    appraisalDecisions: plan.civilDecisions,
    vacatedSlots: plan.vacatedByTrack.civil,
    forcedPromotions: civilForced,
    body: appraisalBody('吏部尚书、尚书令', plan.civilDecisions, civilForced),
    resolved: false,
    choices: [
      { id: 'follow_libu', label: '依议施行', costEnergy: 0, hint: '五等升降、同秩迁重、本届俸禄增减与下下贬黜按折上定例落位', style: 'primary' },
    ],
  });
  // 武官考课折
  const militaryForced = forcedByTrack('military');
  out.push({
    id: `mem_appraisal_military_${state.turn}`,
    turn: state.turn,
    kind: 'appraisal_report',
    appraisalTrack: 'military',
    coSigners: militaryCo,
    title: `${eraTitle}武官考课折`,
    senderName: militaryCo.join('、'),
    senderOffice: bingbu.senderOffice,
    senderFaction: bingbu.senderFaction,
    senderId: bingbu.senderId,
    appraisalEntries: [],
    appraisalDecisions: plan.militaryDecisions,
    vacatedSlots: plan.vacatedByTrack.military,
    forcedPromotions: militaryForced,
    body: appraisalBody('兵部尚书、枢密使', plan.militaryDecisions, militaryForced),
    resolved: false,
    choices: [
      { id: 'follow_libu', label: '依议施行', costEnergy: 0, hint: '五等升降、同秩迁重、本届俸禄增减与下下贬黜按折上定例落位', style: 'primary' },
    ],
  });

  // 2026-12-31 定稿：同分争阙钦定折撤销。同分者由系统依「分数→累计在任季数→年龄→稳定序号」
  // 直接定人、优者先取阙，不再另呈钦定折；旧档中残留的争阙折仍可经 resolveMemorialCore 批复办结。

  // 近臣专门折：入内内侍省都知署名，携分档处置快照
  out.push({
    id: `mem_app_courtier_${state.turn}`,
    turn: state.turn,
    kind: 'courtier_appraisal',
    coSigners: [duzhi.senderName],
    title: `${eraTitle}近臣考课折`,
    senderName: duzhi.senderName,
    senderOffice: duzhi.senderOffice,
    senderFaction: 'eunuch',
    senderId: duzhi.senderId,
    appraisalEntries: [],
    appraisalDecisions: plan.courtierDecisions,
    body: [
      '入内内侍省都知奏：内廷诸职与提举皇城司、殿前司、宗正寺卿等近臣考课等第谨具于折。',
      '内廷诸职及提举皇城司下下罢官出缺、由陛下另择补授；殿前司与宗正寺卿不自动罢黜，由陛下视储备定夺去留。',
      '考课等第由定例核算，只候陛下依议施行。',
    ].join('\n'),
    resolved: false,
    choices: [
      { id: 'follow_libu', label: '依议施行', costEnergy: 0, hint: '近臣下下分档处置按折上定例落位', style: 'primary' },
    ],
  });
  return out;
}

/**
 * 第二批折子：第一批考课折与同分争阙钦定折全部批复落位后，基于真实存档即时生成文／武轮转折。
 * 轮转入池与空阙池均取自已落位考课结果的真实 state，不再使用原始态席位基线；
 * 保留「全员轮转／只准含迁重对调／本届缓行」三选项，不再携带强制拔擢与争阙清单。
 * 全程纯读推导，零主 RNG 消费。
 */
function buildSecondBatchRotationMemorials(
  state: GameState,
  eraTitle: string,
): Memorial[] {
  const libu = namedOfficeSender(state, 'libu_personnel', { senderName: '吏部尚书', senderOffice: '尚书省吏部', senderFaction: 'qingliu' });
  const shangshu = namedOfficeSender(state, 'shangshuling', { senderName: '尚书令', senderOffice: '尚书省', senderFaction: 'qingliu' });
  const bingbu = namedOfficeSender(state, 'bingbu', { senderName: '兵部尚书', senderOffice: '尚书省兵部', senderFaction: 'xungui' });
  const shumi = namedOfficeSender(state, 'shumishi', { senderName: '枢密使', senderOffice: '枢密院', senderFaction: 'xungui' });
  const civilCo = [libu.senderName, shangshu.senderName].filter(Boolean);
  const militaryCo = [bingbu.senderName, shumi.senderName].filter(Boolean);

  // 任职校验按「人＋席位」复用结果：probe 为同一真实存档上的确定性纯判定，
  // 缓存后不再随候选组合尝试次数成倍触发整盘克隆，显著降低折子生成的复制开销。
  const probeCache = new Map<string, boolean>();
  const probe: RotationAppointProbe = (officeId, officialId) => {
    const key = `${officeId}\u0000${officialId}`;
    const cached = probeCache.get(key);
    if (cached !== undefined) return cached;
    const ok = appointRotationOffice(state, officeId, officialId).ok;
    probeCache.set(key, ok);
    return ok;
  };
  const rotationPool = collectRotationDue(state, state.appraisalHandledOfficialIdsThisTurn);
  const splitByTrack = (track: 'civil' | 'military') => rotationPool.filter((e) =>
    (rotationLine(e.officeId, state) === 'military' ? 'military' : 'civil') === track);

  const buildRotationTrack = (track: 'civil' | 'military', co: string[], lead: ReturnType<typeof namedOfficeSender>): Memorial => {
    const entries = splitByTrack(track);
    const planResult = buildRotationPlans(state, entries, probe);
    const plans: RotationPlanGroup[] = planResult.groups;
    // 参与 = 列入更调（实迁）+ 战事暂缓 + 暂留待阙，三项严格闭合；
    // 按钮与正文统一用「实迁」口径，不再出现「入池」与「实迁」两个打架的数字。
    const moved = new Set(plans.flatMap((g) => g.moves.map((m) => m.officialId))).size;
    const body = rotationReportBody(entries, plans, planResult.retainedIds, planResult.exemptIds);
    const choices: Memorial['choices'] = [
      { id: 'rotate_all', label: `依议全员更调（${moved}员实迁）`, costEnergy: 1, hint: '整折准行：链式更调与同秩迁重照办；战地暂缓与暂留待阙者本轮不动', style: 'primary' },
      { id: 'rotate_heavier_only', label: '只准含迁重的对调与短链', costEnergy: 1, hint: '纯平调组本届缓行；含同秩迁重的整组照准', style: 'secondary' },
      { id: 'hold_all', label: '本届缓行，尽留原任', costEnergy: 1, hint: '人事迁徙暂停，来届仍须更调；考课升降与俸禄已依议施行', style: 'danger' },
    ];
    return {
      id: `mem_rotation_${track}_${state.turn}`,
      turn: state.turn,
      kind: 'rotation_report',
      appraisalTrack: track,
      coSigners: co,
      title: `${eraTitle}${track === 'civil' ? '文官' : '武官'}更调折`,
      senderName: co.join('、'),
      senderOffice: lead.senderOffice,
      senderFaction: lead.senderFaction,
      senderId: lead.senderId,
      rotationEntries: entries.map((e) => ({
        officialId: e.officialId, name: e.name, officeId: e.officeId, officeLabel: e.officeLabel,
        line: e.line, tenureSeasons: e.tenureSeasons, postWeight: e.postWeight,
        warExempt: e.warExempt,
        ...(e.lastAppraisal ? { lastAppraisal: e.lastAppraisal } : {}),
      })),
      rotationPlans: plans,
      body,
      resolved: false,
      choices,
    };
  };
  return [buildRotationTrack('civil', civilCo, libu), buildRotationTrack('military', militaryCo, bingbu)];
}

/**
 * 轮转整组预清：同组官员先全部离任，再逐人赴新阙。
 * 两两对调若顺序落地，第一人会把第二人顶成候补；整组预清保证对调/短链原子成立。
 * 不在此登记 pendingVacancies——组后只对真正空下的源任登记 rotation 出缺。
 */
export function prepareRotationGroup(cur: GameState, officialIds: string[]): GameState {
  const state = cloneState(cur);
  for (const id of officialIds) {
    const off = state.officials[id];
    if (!off?.officeId) continue;
    const oid = off.officeId;
    vacateCountySeat(state, off, 'transfer');
    if (oid === 'chenghuangsi') {
      if (state.intelligence) state.intelligence.chiefId = undefined;
    } else if (oid in state.centralOffices) {
      (state.centralOffices as unknown as Record<string, { holderId: string | null }>)[oid].holderId = null;
    } else if (state.localOffices[oid]) {
      state.localOffices[oid].holderId = null;
    }
    closeCareer(off, state.turn);
    off.officeId = null;
    off.officeLabel = '待调';
  }
  return state;
}

/** 中枢阙奏请廷推折：某阙授任落地后，移除该阙的廷推/权署选项；诸阙皆补则结案 */
function pruneCentralNominationMemorial(state: GameState, officeId: string): void {
  const mem = state.memorials.find((m) => !m.resolved && m.kind === 'central_nomination_request');
  if (!mem || !mem.coveredOfficeIds?.includes(officeId)) return;
  mem.coveredOfficeIds = mem.coveredOfficeIds.filter((id) => id !== officeId);
  mem.choices = mem.choices.filter((c) => c.id !== `central_tuitui:${officeId}` && !c.id.startsWith(`central_acting:${officeId}:`));
  if (mem.centralChoices) {
    for (const k of Object.keys(mem.centralChoices)) {
      if (mem.centralChoices[k].officeId === officeId) delete mem.centralChoices[k];
    }
  }
  if (mem.centralNoEligible) delete mem.centralNoEligible[officeId];
  const remaining = mem.choices.filter((c) => c.id !== 'central_defer');
  if (remaining.length === 0) {
    mem.resolved = true;
    mem.resolutionNote = '中枢诸阙俱已补授，奏请廷推结案。';
  } else {
    mem.turn = state.turn;
    mem.resolutionNote = '已补一阙，余阙仍悬，折留待续办。';
  }
}

// 5. 宣政殿批阅奏章
/** 内部实现：外部统一走下方 resolveMemorial 包装，便于在成功办结处统一记部务实绩 */
function resolveMemorialCore(
  prevState: GameState,
  memorialId: string,
  choiceId: string,
  overrideAmount?: number,
  inline = false
): GameState {
  // inline 仅供诊断脚本季内批量裁决使用——跳过深拷贝，调用方须保证不再复用旧 state 引用。
  // 常规 UI/引擎调用一律走默认 cloneState，不可变契约与 RNG 消费完全不变。
  const state = inline ? prevState : cloneState(prevState);
  const mem = state.memorials.find((m) => m.id === memorialId);
  if (!mem || mem.resolved) return state;

  let choice = mem.choices.find((c) => c.id === choiceId);
  // 分组册立——set:idx:idx:idx 为动态组合选项，不在预生成 choices 中
  if (!choice && choiceId.startsWith('set:') && mem.consortSelectionGroups) {
    const parts = choiceId.slice(4).split(':');
    const labels = mem.consortSelectionGroups.map((g, i) => {
      const idx = Number(parts[i]);
      const c = g.candidates[idx];
      return c ? `${g.rank}${c.name}` : g.rank;
    });
    choice = { id: choiceId, label: `钦定：${labels.join('、')}` };
  }
  // 县级钦点就藩：折内下拉选出的县不在预生成 choices 中，动态补一个（否则被 !choice 吞掉）
  if (!choice && mem.kind === 'royal_residence' && choiceId.startsWith('residence_county_')) {
    const picked = state.counties[choiceId.slice('residence_county_'.length)];
    if (picked) choice = { id: choiceId, label: `钦定${picked.name}就藩` };
  }
  // 赐婚"指定在册官员"：下拉选中的官员可能不在预生成 choices 中，动态补一个
  if (!choice && mem.kind === 'marriage_shortlist' && choiceId.startsWith('marry_') && mem.marriagePrincessId) {
    const nominated = state.officials[choiceId.slice(6)];
    if (nominated) choice = { id: choiceId, label: `赐婚${nominated.name}` };
  }
  // 皇弟选妃：wed_<index> 从女眷名册索引取
  if (!choice && mem.kind === 'marriage_shortlist' && choiceId.startsWith('wed_') && mem.marriageLadyCandidates) {
    const idx = Number(choiceId.slice(4));
    const lady = mem.marriageLadyCandidates[idx];
    if (lady) choice = { id: choiceId, label: `纳${lady.name}为妃` };
  }
  if (!choice) return state;

  // 内帑不足时只提示不阻断；后续核查分支可能覆写 toast，故留一份短注随结论带回。
  let imperialShortageNote = '';
  const withShortageNote = (text: string) => imperialShortageNote ? `${text}（${imperialShortageNote}）` : text;

  // ==== 登科录折：知会性质，览而嘉之 ====
  if (mem.kind === 'keju_record') {
    mem.resolved = true;
    mem.resolutionNote = '御览登科录，留存崇文殿。';
    return state;
  }
  // 武科登科录折：知会性质，览而嘉之
  if (mem.kind === 'wukeju_record') {
    mem.resolved = true;
    mem.resolutionNote = '御览武科登科录，礼部存档，副录付枢密院武英院。';
    return state;
  }

  // 荫补特旨折——两考上上/立有战功方可越出身上限；准奏即破格实授。
  if (mem.kind === 'yin_special_promotion') {
    const offId = mem.targetOfficialId;
    const target = mem.targetOfficeId;
    const off = offId ? state.officials[offId] : undefined;
    if (!off || !target) return state;
    if (choiceId === 'approve') {
      // 旧档折子若残留越级拟授，裁决时亦须守逐级擢升，不落地越级授官。
      if (!isNextCareerStepOffice(off.officeId, target, state)) {
        state.toastMessage = '此阙非下一迁之职，须逐级擢升，特旨亦不越资序。';
        return state;
      }
      const next = appointToOffice(state, target, offId!, false, false, false, true);
      const placed = next.officials[offId!];
      if (placed?.officeId !== target) {
        state.toastMessage = next.toastMessage ?? '此阙已不合特旨授任，折子仍候圣裁。';
        return state;
      }
      placed.loyalty = clamp(placed.loyalty + 12, 0, 100);
      next.factions[placed.faction].favor = clamp(next.factions[placed.faction].favor + 5, 0, 100);
      placed.consecutiveTopAppraisals = 0;
      const title = getOfficeMeta(target, next).label;
      const nextMem = next.memorials.find((m) => m.id === mem.id)!;
      nextMem.resolved = true;
      nextMem.resolutionNote = `朱批“准”：特旨拔擢${placed.name}为${title}；本派好感升、本人忠诚大增。`;
      addChronicle(next, '人事', `帝特旨拔擢荫补出身的${placed.name}为${title}，署铨簿破格缘由，本派称恩。`, true);
      next.toastMessage = `已特旨拔擢${placed.name}为${title}。`;
      return next;
    }
    mem.resolved = true;
    mem.resolutionNote = `朱批“驳回”：${off.name}仍依出身成例候补，不得越限。`;
    state.toastMessage = mem.resolutionNote;
    return state;
  }

  // ==== 提举皇城司奏请置察微局募密探折：准奏拨银置局 / 暂缓四季度 ====
  if (mem.kind === 'intel_establishment') {
    if (choiceId === 'approve') {
      const before = state.intelligence?.level ?? 0;
      approveIntelEstablishment(state);
      if ((state.intelligence?.level ?? 0) > before) {
        mem.resolved = true;
        mem.resolutionNote = '朱批：准奏。拨内帑六万两，于皇城司置察微局、募密探，勾当公事四员轮值密奏，直达御前。';
        addChronicle(state, '政事', '帝准提举皇城司之请，拨内帑置察微局、广募密探，天子耳目始周。');
      } else {
        // 内帑在奏章待批期间被支用：置局未成，折子保留未决，不启动四季度冷却。
        mem.resolved = false;
        mem.resolutionNote = '内帑已不足六万两，置局之请暂格，待内帑稍充再准。';
        state.toastMessage = mem.resolutionNote;
        return state;
      }
    } else {
      mem.resolved = true;
      if (state.intelligence) state.intelligence.establishDeferTurn = state.turn;
      mem.resolutionNote = '朱批：时方多事，暂缓。四季度内不再奏请。';
    }
    state.toastMessage = mem.resolutionNote;
    return state;
  }

  // ==== 户部请拨内帑济国用折：如所请 / 御笔改额 / 驳回 ====
  if (mem.kind === 'purser_grant') {
    mem.resolved = true;
    const proposed = mem.proposedSilver ?? 0;
    const balance = state.imperialPurser?.balance ?? 0;
    const fac = mem.senderFaction;
    const cap = Math.min(balance, Math.round(proposed * 1.5));
    // 先定实际拨付额（受内帑余额与上限双重约束），文案与好感一律以实际数为准。
    let amount: number;
    if (choiceId === 'accept') amount = clamp(proposed, 0, balance);
    else if (choiceId === 'reduce') amount = clamp(Number.isFinite(overrideAmount) ? Math.max(0, Math.round(overrideAmount as number)) : proposed, 0, cap);
    else amount = 0;
    const ratio = proposed > 0 ? amount / proposed : 1;

    if (choiceId === 'accept') {
      if (amount >= proposed) {
        adjustFavor(state, fac, 2);
        mem.resolutionNote = `朱批：如所请，拨内帑银 ${amount.toLocaleString()} 两入国库，以济国用。`;
      } else {
        adjustFavor(state, fac, 0);
        mem.resolutionNote = `朱批：内帑仅余 ${balance.toLocaleString()} 两，未能如数所请，姑拨 ${amount.toLocaleString()} 两。卿等其谅之。`;
      }
    } else if (choiceId === 'reduce') {
      // 加拨（ratio>1）或照拨不扣分；只在实际削减时分档扣减。
      const penalty = ratio >= 1 ? 0 : ratio >= 0.8 ? -1 : ratio >= 0.5 ? -3 : -5;
      adjustFavor(state, fac, penalty);
      if (penalty === 0) {
        mem.resolutionNote = `朱批：御笔加拨内帑银 ${amount.toLocaleString()} 两（所请 ${proposed.toLocaleString()} 两）。上奏诸臣称颂陛下体国。`;
      } else {
        const mood = penalty === -1 ? '略觉失望' : penalty === -3 ? '颇有怨色' : '深以为憾';
        mem.resolutionNote = `朱批：御笔酌拨内帑银 ${amount.toLocaleString()} 两（所请 ${proposed.toLocaleString()} 两）。上奏诸臣${mood}。`;
      }
    } else {
      adjustFavor(state, fac, -6);
      mem.resolutionNote = '朱批：内帑自有所需，所请不允。户部诸臣退而无以应，国用仍阙。';
    }
    if (amount > 0 && state.imperialPurser) {
      state.imperialPurser.balance -= amount;
      state.treasury += amount;
      addChronicle(state, '政事', `拨内帑银 ${amount.toLocaleString()} 两入国库，以济国用。`);
    }
    state.toastMessage = mem.resolutionNote;
    return state;
  }

  // ==== 转运请拨折：中央调拨 / 邻道协济 / 不拨 ====
  if (mem.kind === 'transport_relief') {
    const daoId = mem.daoId as DaoId;
    const dao = state.daos[daoId];
    mem.resolved = true;
    if (choiceId === 'reject' || !dao) {
      if (dao) {
        dao.armyMorale = clamp(dao.armyMorale - 3, 10, 100);
        state.rebellionPressure = clamp(state.rebellionPressure + 2, 0, 100);
      }
      mem.resolutionNote = `朱批：各道自为计，所请不允。${mem.senderName ?? '转运使'}唯唯而退，本道军粮仍缺，军心难免摇动。`;
    } else {
      const quotes = (mem.transportQuotes ?? []) as TransportQuote[];
      const quote = quotes.find((q) => q.id === choiceId);
      if (!quote) {
        // 折上选项与存档报价不符（旧档/篡改）：视为不拨，但不重复扣粮
        dao.armyMorale = clamp(dao.armyMorale - 3, 10, 100);
        mem.resolutionNote = '朱批：所议无据，暂不拨付，本道仍自筹军粮。';
      } else {
        const result = executeTransport(state, quote, daoId);
        if (result.ok) {
          adjustFavor(state, mem.senderFaction, 1);
          dao.armyMorale = clamp(dao.armyMorale + 4, 10, 100);
          mem.resolutionNote = `朱批：${result.note} ${mem.senderName ?? '转运使'}督运有方，本道军心稍安。`;
          addChronicle(state, '政事', `${dao.name}转运：${result.note}`);
        } else {
          // 来源或脚价在批阅期间已不足：折子留中，不触发士气损失，待下季重议
          mem.resolved = false;
          mem.resolutionNote = result.note;
          state.toastMessage = result.note;
          return state;
        }
      }
    }
    state.toastMessage = mem.resolutionNote;
    return state;
  }

  // ==== 灾情链：灾异请赈折 / 勘灾回报折 / 瞒报风闻折 ====
  if (mem.kind === 'disaster_urgent') {
    const daoId = mem.daoId as DaoId;
    const dao = state.daos[daoId];
    mem.resolved = true;
    if (choiceId === 'relieve_now' && dao?.disaster) {
      if (relieveDisaster(state, daoId)) {
        mem.resolutionNote = `朱批：即刻发银米赈济${dao.name}，民得安辑。`;
      } else {
        mem.resolutionNote = dao.disasterRelieved ? `${dao.name}已赈济，毋庸重复。` : '库存银米不足，赈济未行，地方仍候粮银。';
      }
    } else if (choiceId === 'send_inquiry') {
      state.toastMessage = '可至紫宸殿或皇城司遣使勘灾。';
      mem.resolutionNote = '朱批：令御史台、内侍省具勘灾之议以闻。';
    } else {
      mem.resolutionNote = '朱批：留中徐议。地方照常输赋，流民恐未可止。';
      state.rebellionPressure = clamp(state.rebellionPressure + 2, 0, 100);
    }
    return state;
  }
  if (mem.kind === 'disaster_investigation') {
    return resolveDisasterInquiryMemorial(prevState, memorialId, choiceId);
  }
  if (mem.kind === 'disaster_concealment') {
    const daoId = mem.daoId as DaoId;
    mem.resolved = true;
    if (choiceId === 'inquiry_yushi' || choiceId === 'inquiry_zhongshi') {
      // 让对应勘灾动作在此执行（resolveMemorial 已在 clone 态，直接调用纯函数）
      const next = dispatchDisasterInquiry(state, daoId, choiceId === 'inquiry_yushi' ? 'yushi' : 'zhongshi');
      mem.resolutionNote = choiceId === 'inquiry_yushi'
        ? '朱批：遣御史按验，下季回报。' : '朱批：遣中使密查，当季得实。';
      // 将 clone 后的状态变更合回当前 state
      state.disasterInquiries = next.disasterInquiries;
      state.treasury = next.treasury;
      state.factions = next.factions;
    } else {
      mem.resolutionNote = '朱批：留中不问。风闻终无实据，地方得免按问。';
    }
    return state;
  }

  // ==== 道府怠于荐才风闻折 ====
  if (mem.kind === 'recommendation_neglect') {
    const daoId = mem.daoId as DaoId;
    const dao = state.daos[daoId];
    mem.resolved = true;
    if (choiceId === 'urge_recommend') {
      const target = Object.values(state.counties)
        .filter((c) => c.daoId === daoId && c.vacantSeasons > 4
          && !state.prefectures[c.prefectureId]?.occupiedBy
          && !state.memorials.some((m) => !m.resolved && m.countyId === c.id &&
            ['county_recommendation', 'county_impeachment'].includes(m.kind)))
        .sort((a, b) => b.vacantSeasons - a.vacantSeasons)[0];
      if (target) {
        const choiceRng = new SeededRng(state.rngSeed);
        emitCountyRecommendation(state, choiceRng, target, true);
        state.rngSeed = choiceRng.seed;
        mem.resolutionNote = `朱批切责${dao.name}道府，令即荐${target.name}正官；举荐折已呈，仍候圣裁。`;
      } else {
        mem.resolutionNote = `朱批切责${dao.name}道府，令速补久缺；本道已有折在案，毋得重复。`;
      }
      addChronicle(state, '人事', `帝切责${dao.name}道府怠于荐才，令补县缺。`, true);
    } else if (choiceId === 'censor_dao') {
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 2, 0, 100);
      mem.resolutionNote = '朱批付御史台按问本道怠政；清流称许，然道府震恐，政务再受稽延。';
      addChronicle(state, '人事', `御史台奉旨按问${dao.name}道府怠于荐才。`, true);
    } else {
      mem.resolutionNote = '朱批留中。风闻虽未遽按，县缺仍悬，地方失察之弊渐积。';
      state.rebellionPressure = clamp(state.rebellionPressure + 1, 0, 100);
    }
    return state;
  }

  // ==== 皇城司移文折：朱批付法司 / 封存原档 ====
  if (mem.kind === 'huangchengsi_transfer') {
    resolveHuangchengsiTransfer(state, mem, choiceId);
    mem.resolved = true;
    return state;
  }

  // ==== 三法司会审：弹劾折裁决 / 定罪折裁决 ====
  if (mem.kind === 'official_impeachment' && mem.impeachmentCaseId) {
    const c = state.impeachments?.find((x) => x.id === mem.impeachmentCaseId);
    if (c?.status === 'reported') {
      // 定罪折：交由独立裁决函数（自带 clone 与记账），返回其结果
      return resolveImpeachmentVerdict(prevState, c.id, choiceId);
    }
    // 弹劾折：付法司 / 停职 / 留中
    resolveImpeachmentAccusation(state, mem, choiceId);
    mem.resolved = true;
    return state;
  }

  const costSilver = choice.costSilver ?? 0;
  if (costSilver > 0) {
    if (choice.payFrom === 'imperial') {
      // 中使差遣动用内帑（皇帝私财），不足只提示、不阻断其他核查路径。
      if (!state.imperialPurser) {
        state.imperialPurser = { balance: 0, lastIncome: [], lastUpkeep: 0, totalBribes: 0 };
      }
      if (state.imperialPurser.balance < costSilver) {
        imperialShortageNote = `内帑不足：此项差遣需 ${costSilver.toLocaleString()} 两，今内帑仅 ${state.imperialPurser.balance.toLocaleString()} 两。折子照常呈上，暂未扣款。`;
        state.toastMessage = imperialShortageNote;
      } else {
        state.imperialPurser.balance -= costSilver;
        state.imperialPurser.lastUpkeep = (state.imperialPurser.lastUpkeep ?? 0) + costSilver;
      }
    } else if (!paySilver(state, costSilver, `《${mem.title}》`)) {
      return state;
    }
  }

  const rng = new SeededRng(state.rngSeed);

  if (choice.requiresEdictBypass) {
    // 中旨黑账改为结果导向——此处只记即时代价（好感/观望/宦官）
    // 违制黑账（bypassedShizhongCount）改在裁决结果判定为 bad 时才累加，见 court_event 分支。
    const draft = edictBypassPenaltyFactor(state);
    accumulateCourtEdictCaution(state);
    state.factions.shijia.favor = clamp(state.factions.shijia.favor - Math.round(3 * draft.factor), 0, 100);
    state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - Math.round(2 * draft.factor), 0, 100);
    state.factions.eunuch.eventModifier += 3;
    addChronicle(state, '政事', `帝绕过门下省侍中，经入内内侍省都知径发中旨处置《${mem.title}》。${draft.note}，朝野颇有违制之议。`);
  }

  // ==== 恕不奉诏：封驳先判、性格为次 ====
  // 只对"严重损害派系核心利益"的高压诏令判定；强硬高阶官员按强硬程度分档概率抗旨。
  // 生成的抗旨折 unshift 入队列，由玩家在"强令执行/收回成命"间裁决。
  const decreeImpact = inferDecreeImpact(mem.title, choice.label, choiceId);
  if (decreeImpact && !choice.requiresEdictBypass) {
    const disobedience = maybeTriggerDisobedience(state, decreeImpact.topic, decreeImpact.faction, mem.title, rng);
    if (disobedience) {
      state.memorials.unshift(disobedience);
      state.toastMessage = `强硬之臣封还诏书：《${disobedience.title}》已呈御前，请圣裁。`;
    }
  }

  // ==== 年二十未婚选妃奏请：准奏走海选，暂缓无罚 ====
  if (mem.kind === 'wedding_request') {
    if (choiceId === 'wedding_approve' && mem.marriagePrincessId) {
      orderMarriageSearch(state, mem.marriagePrincessId, rng);
      mem.resolved = true;
      mem.resolutionNote = state.toastMessage ?? '已命宗正寺海选。';
    } else if (choiceId === 'wedding_decline') {
      mem.resolved = true;
      mem.resolutionNote = '帝命暂缓，来年不再上奏。';
      addChronicle(state, '宗室', `帝命暂缓为${mem.marriagePrincessName ?? '宗室'}选妃。`);
      state.toastMessage = `已暂缓${mem.marriagePrincessName ?? '宗室'}选妃。`;
    }
    state.rngSeed = rng.seed;
    return state;
  }

  // ==== 赐婚海选：钦点其一 / 令再选 / 指定官员（均无负面） ====
  if (mem.kind === 'marriage_shortlist') {
    const princessId = mem.marriagePrincessId;
    if (choiceId === 'marriage_rechoose') {
      rechooseMarriage(state, mem.marriageSearchId);
      mem.resolved = true;
      mem.resolutionNote = '帝皆不惬意，命宗正寺下季再选，宗正寺卿与诸候选皆无罪。';
      state.rngSeed = rng.seed;
      return state;
    }
    if (choiceId === 'marriage_nomination') {
      // 仅提示 UI choices 需指定具体官员；真正指定走 marry_<id>（下拉按钮）
      mem.resolved = false;
      state.toastMessage = '请先从下拉中选定一名官员，再点其"赐婚"按钮。';
      state.rngSeed = rng.seed;
      return state;
    }
    // 皇弟选妃：纳女眷为王妃
    if (choiceId.startsWith('wed_') && mem.marriageSubjectType === 'prince' && mem.marriageLadyCandidates) {
      const lady = mem.marriageLadyCandidates[Number(choiceId.slice(4))];
      if (lady && solemnizePrinceWedding(state, princessId ?? '', lady)) {
        closeMarriageSearch(state, mem.marriageSearchId);
        mem.resolved = true;
        mem.resolutionNote = state.toastMessage ?? '选妃已成。';
      } else {
        state.toastMessage = '所择女眷不合资格（皇弟已娶或年岁不符），请另择。';
      }
      state.rngSeed = rng.seed;
      return state;
    }
    if (choiceId.startsWith('marry_') && princessId) {
      const groomId = choiceId.slice(6);
      const ok = solemnizeMarriage(state, princessId, groomId, rng);
      if (ok) {
        closeMarriageSearch(state, mem.marriageSearchId);
        mem.resolved = true;
        mem.resolutionNote = state.toastMessage ?? '赐婚已成。';
      } else {
        state.toastMessage = '所择官员不合资格（非适龄未婚或该皇女已嫁），请另择。';
      }
      state.rngSeed = rng.seed;
      return state;
    }
  }

  // ==== 登基首朝三事 ====
  if (mem.kind === 'accession_shiyi' && choiceId.startsWith('shiyi_') && mem.shiyiCandidates) {
    const char = choiceId.slice(6);
    const cand = mem.shiyiCandidates.find((c) => c.char === char) ?? mem.shiyiCandidates[0];
    const ending = mem.predecessorEnding ?? {
      triggerLabel: '寿终正寝',
      totalScore: 70,
      summary: mem.predecessorEndingSummary ?? '先帝一生勤政。',
      notableDeeds: [],
    };
    recordPredecessorAnnalsFromShiyi(state, ending, cand.char, cand.tier, cand.meaning);
    state.predecessorTutorialDone = true;
    mem.resolved = true;
    mem.resolutionNote = `钦定先帝谥号"${cand.char}"（${cand.meaning}），庙号${state.emperor.predecessorTemple}，已录入崇元庙。`;
    addChronicle(state, '谥议', `登基首朝，帝钦定先帝谥号"${cand.char}"、庙号${state.emperor.predecessorTemple}，先帝本纪入崇元庙。`, true);
    state.toastMessage = `先帝谥号已定："${state.emperor.dynastyName}${state.emperor.predecessorTemple}${cand.char}皇帝"，可在崇元庙查阅本纪。`;
    state.rngSeed = rng.seed;
    return state;
  }
  if (mem.kind === 'accession_guards') {
    const brother = state.royals.find((r) => r.id === 'royal_brother');
    if (choiceId === 'approve') {
      // 追认册封：皇弟开局已暂领殿前司，此处降旨正名，维持现状（幂等，兼容旧档可能尚未领职）
      if (brother) brother.commandsGuards = true;
      const bId = brother?.id;
      if (bId && state.officials[bId]) {
        const curHolder = state.centralOffices.dianqiansi?.holderId;
        // 若当前另有宦官暂署（旧档 / 曾被驳回），先将其改候缺
        if (curHolder && curHolder !== bId && state.officials[curHolder]) {
          state.officials[curHolder].officeId = null;
          state.officials[curHolder].officeLabel = '候缺';
          state.officials[curHolder].status = 'reserve';
        }
        state.officials[bId].officeId = 'dianqiansi';
        // 用玉牒封号（如「靖安亲王」），不再写「皇弟亲王」身份泛称
        state.officials[bId].officeLabel = `殿前司都指挥使（${brother?.title || '亲王'}）`;
        state.centralOffices.dianqiansi = { officeId: 'dianqiansi', holderId: bId, vacantSeasons: 0 };
      }
      state.factions.imperial.favor = clamp(state.factions.imperial.favor + 5, 0, 100);
      mem.resolved = true;
      mem.resolutionNote = '准奏：降旨追认册封靖安亲王领殿前司禁军，名分已正，待皇子成年交权。';
      addChronicle(state, '人事', `依吏部奏，帝降旨追认皇弟统殿前司禁军，名分正、宸居安。`, true);
      state.toastMessage = '已准奏：追认册封皇弟掌殿前司禁军。';
    } else {
      // 驳回追认：皇弟退出殿前司，改由宿卫太监暂署（宦官暂领的兜底情形之一）
      if (brother) brother.commandsGuards = false;
      const bId = brother?.id;
      if (bId && state.officials[bId]) {
        state.officials[bId].officeId = null;
        state.officials[bId].officeLabel = '靖安亲王（不领禁军）';
      }
      const used = collectUsedNames(state);
      const tempGuard = createOfficial(rng, 'off_c_dianqiansi_temp', 'eunuch', used, state.emperor.surname, {
        officeId: 'dianqiansi',
        officeLabel: CENTRAL_OFFICES.dianqiansi.name,
        intelLevel: 1,
        minAdmin: 48,
        minMilitary: 58,
      });
      state.officials[tempGuard.id] = tempGuard;
      state.centralOffices.dianqiansi = { officeId: 'dianqiansi', holderId: tempGuard.id, vacantSeasons: 0 };
      state.factions.imperial.favor = clamp(state.factions.imperial.favor - 4, 0, 100);
      state.factions.xungui.favor = clamp(state.factions.xungui.favor + 3, 0, 100);
      mem.resolved = true;
      mem.resolutionNote = '驳回：不予册封皇弟，殿前司改由宿卫太监暂署（宗室微词）。';
      addChronicle(state, '人事', '帝驳回吏部追认之奏，皇弟不领禁军，殿前司暂由宿卫太监署理，宗室略有微词。');
      state.toastMessage = '已驳回：殿前司改由宦官暂署。';
    }
    state.rngSeed = rng.seed;
    return state;
  }
  if (
    (mem.kind === 'accession_consorts' && (choiceId.startsWith('package_') || choiceId.startsWith('consort_') || choiceId.startsWith('set:'))) ||
    (mem.kind === 'harem_expansion' && choiceId.startsWith('set:'))
  ) {
    // 后族恩宠加成：皇后 favor+10/power+12，贵妃+5/+6，其余+3/+4。
    const empressRankBonus: Record<Consort['rank'], { favor: number; power: number }> = {
      '皇后': { favor: 10, power: 12 }, '贵妃': { favor: 5, power: 6 },
      '淑妃': { favor: 3, power: 4 }, '德妃': { favor: 3, power: 4 }, '贤妃': { favor: 3, power: 4 },
    };
    const newlyEnthroned: { name: string; rank: string; id: string }[] = [];
    const enthrone = (c: ConsortCandidate, forcedRank?: Consort['rank']) => {
      const rank = forcedRank ?? c.rank;
      // 同号顶替：若该位号已有在位者，先按旧档处理（ deprive 其位，标为已故候选人的替代）
      const created = createConsortFromCandidate({ ...c, rank });
      created.portrait = pickPortrait(CONSORT_PORTRAITS[rank]);
      state.consorts.push(created);
      const bonus = empressRankBonus[rank] ?? empressRankBonus['贤妃'];
      state.factions[c.familyFaction].favor = clamp(state.factions[c.familyFaction].favor + bonus.favor, 0, 100);
      state.factions[c.familyFaction].eventModifier += bonus.power;
      newlyEnthroned.push({ name: c.name, rank, id: created.id });
      addChronicle(state, '宗室', `帝册${c.name}为${rank}，${c.trait}。${FACTION_META[c.familyFaction].name}后族与有荣焉。`, rank === '皇后');
      recordPersonageEvent(state, created.id, `奉诏册为${rank}，${c.familyNote}。`, '册封');
    // 后族台账实体化：确定后妃之父（同姓在册官）作为禁任判定锚点
      if (!state.consortClans) state.consortClans = {};
      const clanRecord = createConsortClan(created).clan;
      clanRecord.fatherOfficialId = designateConsortFather(state, created.name, c.familyFaction);
      state.consortClans[created.id] = clanRecord;
    };

    if (choiceId.startsWith('set:') && mem.consortSelectionGroups) {
      // 分组册立：set:idx:idx:idx，依次对应各组候选序号
      const parts = choiceId.slice(4).split(':');
      const chosen: ConsortCandidate[] = [];
      mem.consortSelectionGroups.forEach((g, gi) => {
        const idx = Number(parts[gi]);
        const c = g.candidates[idx];
        if (c) { enthrone(c, g.rank); chosen.push(c); }
      });
      if (mem.kind === 'harem_expansion') state.emperor.haremExpanded = true;
      mem.resolutionNote = chosen.map((c) => `册${c.name}为${c.rank}（${FACTION_META[c.familyFaction].name}）`).join('；') + '。';
    } else if (mem.consortCandidates) {
      // 补选散装路径：同号顶替，直接按候选位号册立
      const cand = mem.consortCandidates.find((c) => `consort_${c.id}` === choiceId);
      if (cand) {
        enthrone(cand);
        mem.resolutionNote = `册${cand.name}为${cand.rank}（${cand.familyNote}）。`;
      }
    }

    if (newlyEnthroned.length > 0) {
      mem.resolved = true;
      const living = state.consorts.filter((c) => c.alive).length;
      state.toastMessage = `${newlyEnthroned.map((x) => `已册${x.name}为${x.rank}`).join('、')}。后宫现有${living}人${living < 5 ? '，可有缺位顶替' : '，已达祖制五人之数'}。`;
    }
    state.rngSeed = rng.seed;
    calculateAllFactionPowers(state);
    return state;
  }

  // 请立嫡长子折——准奏则正常立储，再观察则记录已奏请、转入季末持续压力
  if (mem.kind === 'heir_primary' && mem.targetRoyalId) {
    const prince = state.royals.find((r) => r.id === mem.targetRoyalId && r.alive);
    state.emperor.heirProposedIds = [...(state.emperor.heirProposedIds ?? []), mem.targetRoyalId];
    if (choiceId === 'approve' && prince) {
      // 复用既有立储副作用（易储、师承、强硬性格等）
      mem.resolved = true;
      mem.resolutionNote = `准奏，册${prince.name}为皇太子。`;
      return performRoyalAction(state, 'designate_heir', prince.id);
    }
    mem.resolved = true;
    mem.resolutionNote = `再观察，暂不立储。`;
    state.toastMessage = `帝命再观察，储位仍虚。嫡长未立，诸派渐有微词。`;
    state.rngSeed = rng.seed;
    return state;
  }

  // ==== 宗室赐名 / 辅臣谥议 / 三公荣养 ====
  if (mem.kind === 'royal_naming') {
    // 赐名奏章以候选名回查待命名队列（生成时未绑定 targetOfficialId）
    const naming = state.pendingRoyalNaming?.find((p) => p.candidates.join('|') === (mem.namingCandidates ?? []).join('|'));
    const royalId = naming?.id;
    if (royalId) {
      applyRoyalName(state, royalId, choiceId);
      const tierNote = mem.namingGenerationNote ?? '';
      mem.resolved = true;
      mem.resolutionNote = `钦定御名「${choiceId}」，录入玉牒，昭告崇元庙。${tierNote}`;
      addChronicle(state, '宗室', `帝为新生${mem.namingRelation === '皇子' ? '皇子' : '皇女'}赐名「${choiceId}」，宗正寺录入玉牒。`, true);
      state.toastMessage = `已赐名「${choiceId}」，玉牒录入。`;
    }
    state.rngSeed = rng.seed;
    return state;
  }

  // ==== 宗室封爵折：成年必封亲王，留京参政 / 出镇食邑（旧档暂缓选项兼容） ====
  if (mem.kind === 'royal_peerage') {
    const note = applyPeerageDecision(state, mem, choiceId);
    mem.resolved = true;
    mem.resolutionNote = note;
    state.toastMessage = note;
    // 十六岁只定爵位与居地，不再当场派生就藩折；二十岁统一上"就藩/留京/暂缓"折。
    if (choiceId === 'peerage_fief') {
      const royal = state.royals.find((r) => r.id === mem.targetRoyalId);
      if (royal && royal.peerage?.fiefCountyId) {
        pushSeasonNotice(state, `${royal.name}既封亲王、出镇食邑，年二十时宗正寺将奏请定其居地。`);
      }
    }
    state.rngSeed = rng.seed;
    calculateAllFactionPowers(state);
    return state;
  }

  // ==== 第6项②：藩王居地折（县级钦点，旧档三档兼容） ====
  if (mem.kind === 'royal_residence') {
    const note = applyResidenceDecision(state, mem, choiceId);
    mem.resolved = true;
    mem.resolutionNote = note;
    state.toastMessage = note;
    state.rngSeed = rng.seed;
    calculateAllFactionPowers(state);
    return state;
  }

  // ==== 宗藩异动折：一季处置窗口，有效处置化解、姑置保留隐患 ====
  if (mem.kind === 'royal_coup_warning') {
    const note = applyCoupWarningDecision(state, mem, choiceId, () => {
      // 整饬禁军优先择「非当事怨望宗室」的留京血亲，避免把掌军交给正被预警之人。
      const eligible = eligibleGuardPrinces(state).filter((r) => r.id !== mem.targetRoyalId);
      return installGuardCommander(state, rng, eligible[0]?.id);
    });
    mem.resolved = true;
    mem.resolutionNote = note;
    state.toastMessage = note;
    // 有效处置（优礼/削藩/整饬禁军）清预警，重新计时；姑置之保留预警，来季仍可触发。
    if (choiceId === 'coup_appease' || choiceId === 'coup_reduce' || choiceId === 'coup_guard') {
      delete state.royalCoupAlert;
    }
    state.rngSeed = rng.seed;
    calculateAllFactionPowers(state);
    return state;
  }

  // ==== 回京补阙折：留京亲王尽殁且储位或禁军有缺，调出镇食邑亲王还京参政 ====
  if (mem.kind === 'royal_recall') {
    const note = applyRoyalRecallDecision(state, mem, choiceId);
    mem.resolved = true;
    mem.resolutionNote = note;
    state.toastMessage = note;
    state.rngSeed = rng.seed;
    calculateAllFactionPowers(state);
    return state;
  }

  // ==== 禁军血亲替换折：掌禁军血亲考课下下且有合格血亲可换，替换走派生 RNG、零主漂移 ====
  if (mem.kind === 'guard_replacement') {
    const note = applyGuardReplacementDecision(state, choiceId);
    mem.resolved = true;
    mem.resolutionNote = note;
    state.toastMessage = note;
    state.rngSeed = rng.seed;
    calculateAllFactionPowers(state);
    return state;
  }

  // ==== 宗正寺卿替换折：宗正寺卿考课下下且有合格远支宗室可换，替换走派生 RNG、零主漂移 ====
  if (mem.kind === 'zongzheng_replacement') {
    const note = applyZongzhengReplacementDecision(state, choiceId);
    mem.resolved = true;
    mem.resolutionNote = note;
    state.toastMessage = note;
    state.rngSeed = rng.seed;
    calculateAllFactionPowers(state);
    return state;
  }

  // ==== 二十岁定就藩/留京/暂缓折 ====
  if (mem.kind === 'residence_plan') {
    const { note, residenceMem } = applyResidencePlanDecision(state, mem, choiceId);
    mem.resolved = true;
    mem.resolutionNote = note;
    state.toastMessage = note;
    if (residenceMem) {
      state.memorials.unshift(residenceMem);
      pushSeasonNotice(state, `${residenceMem.title}，请至奏章钦点封地。`);
    }
    state.rngSeed = rng.seed;
    calculateAllFactionPowers(state);
    return state;
  }

  // ==== 太子薨逝后继储折 ====
  if (mem.kind === 'heir_succession') {
    if (choiceId === 'succeed_defer') {
      mem.resolved = true;
      mem.resolutionNote = '帝命再议，储位暂悬。';
      state.successionProposedTurn = state.turn;
      state.toastMessage = '储位暂悬，宗正寺仍可续奏；国本久虚，中外微词。';
    } else if (choiceId.startsWith('succeed_')) {
      const targetId = choiceId.slice('succeed_'.length);
      const target = state.royals.find((r) => r.id === targetId && r.alive);
      if (target) {
        const recallNote = recallPrinceFromFief(state, target);
        mem.resolved = true;
        mem.resolutionNote = `钦定${target.name}为皇太子。${recallNote ? ` ${recallNote}` : ''}`;
        state.successionProposedTurn = undefined;
        state.lastHeirLossTurn = undefined;
        state.toastMessage = mem.resolutionNote;
        return performRoyalAction(state, 'designate_heir', target.id);
      }
      state.toastMessage = '所选皇子已不在玉牒，立储未施行。';
    }
    state.rngSeed = rng.seed;
    calculateAllFactionPowers(state);
    return state;
  }

  if (mem.kind === 'minister_shiyi' && mem.dossierOfficialId) {
    recordMinisterShiyi(state, mem.dossierOfficialId, choiceId);
    const d = state.ministerDossiers?.[mem.dossierOfficialId];
    const archiveName = d?.finalTier === '恶谥' ? '《佞臣录》' : '《辅臣录》';
    mem.resolved = true;
    mem.resolutionNote = `钦定谥号「${choiceId}」，${d?.finalMeaning ?? ''}。入${archiveName}。`;
    addChronicle(state, '谥议', `礼部议上故${d?.peakOfficeLabel ?? ''}${d?.name ?? ''}谥号「${choiceId}」，帝从之，入${archiveName}。`, true);
    state.toastMessage = `谥号「${choiceId}」已钦定，入${archiveName}。`;
    state.rngSeed = rng.seed;
    return state;
  }

  if (mem.kind === 'sangong_promotion' && mem.targetOfficialId && mem.sangongTitle) {
    const off = state.officials[mem.targetOfficialId];
    if (off) {
      const withReward = choiceId === 'reward';
      const promoted = choiceId === 'reject' ? false : promoteToSangong(state, mem.targetOfficialId, mem.sangongTitle, withReward);
      mem.resolved = true;
      mem.resolutionNote = choiceId === 'reject'
        ? `不准，${off.name}仍留原任。`
        : promoted
          ? `升${off.name}为${mem.sangongTitle}，优禄虚衔，军国实权归三省枢密。${withReward ? '内帑另加恩赏。' : ''}`
          : `${mem.sangongTitle}一衔已有人，此番荣养未果，${off.name}仍留原任。`;
      if (promoted) {
        addChronicle(state, '人事', `帝升${off.name}为${mem.sangongTitle}，位尊而无实权，朝局无扰。`, true);
      }
      state.toastMessage = mem.resolutionNote;
    }
    state.rngSeed = rng.seed;
    return state;
  }

  // 散官荣养：准奏则清实职、入册、加恩礼；满额则荣养未果，仍留原任。纯规则、不掷骰。
  if (mem.kind === 'honorary_promotion' && mem.targetOfficialId && mem.honoraryRank) {
    const off = state.officials[mem.targetOfficialId];
    if (off) {
      const rank = mem.honoraryRank;
      const promoted = choiceId === 'reject' ? false : promoteToHonoraryRank(state, mem.targetOfficialId, rank);
      mem.resolved = true;
      mem.resolutionNote = choiceId === 'reject'
        ? `不准，${off.name}仍留原任。`
        : promoted
          ? `升${off.name}为${rank}，位望愈尊而不预军国实政，所遗职事另择贤能。`
          : `${rank}一衔已满，此番荣养未果，${off.name}仍留原任。`;
      if (promoted) {
        addChronicle(state, '人事', `帝升${off.name}为${rank}荣养虚衔，尊其位而夺其权，恩礼不失、朝纲无扰。`, true);
      }
      state.toastMessage = mem.resolutionNote;
    }
    state.rngSeed = rng.seed;
    return state;
  }

  if (mem.kind === 'sangong_restore' && mem.targetOfficialId) {
    const targetId = mem.targetOfficialId;
    const elder = state.officials[targetId];
    const options = mem.restoreOfficeOptions ?? [];
    let note = '';
    if (choiceId.startsWith('restore:') && elder) {
      const officeId = choiceId.slice('restore:'.length);
      if (!options.some((o) => o.officeId === officeId)) {
        note = '所择官职不在吏部拟起复名单内，此议作罢。';
      } else if (elder.sangongRestoredOnce) {
        note = `${elder.name}此生已起复过一次，祖制不许再起。`;
      } else if (!isNationalCrisis(state)) {
        note = '国难已平，起复之议作罢，仍享虚禄。';
      } else {
        // 记录占任者（若有），起复成功后其入备选池
        const prevHolderId = officeId in state.centralOffices
          ? state.centralOffices[officeId as CentralOfficeId].holderId
          : state.localOffices[officeId]?.holderId;
        const prevHolderName = prevHolderId ? state.officials[prevHolderId]?.name : undefined;
        // 先走真实任命链（原任者自动改入备选池、原阙销账、履历齐备），授职成功后才扣起复资/清虚衔
        // 避免授职失败时留下「钱扣了、虚衔清了、实职没拿到」的中间态。
        const restored = appointToOffice(state, officeId, targetId, true, true, false, false, 'sangong_restore');
        Object.assign(state, restored);
        const ok = state.officials[targetId]?.officeId === officeId;
        if (!ok) {
          note = `起复${elder.name}未果：${state.toastMessage ?? '官职未就'}。`;
        } else {
          const marked = restoreSangong(state, targetId, officeId);
          if (!marked) {
            // 国难中途平息等极端情况：撤销授职，退回虚衔，不留下既成事实
            const rolled = returnElderToSangong(state, targetId);
            note = rolled
              ? '国难已平，起复未果，仍享虚禄。'
              : '起复未果，且回衔异常，须圣裁。';
          } else {
            note = `起复${elder.name}为${getOfficeMeta(officeId, state).label}，国库拨资12,000两；${prevHolderName ? `${prevHolderName}改入备选池；` : ''}忠好略损，一生只此一次。`;
            addChronicle(state, '人事', `国难起复：${elder.name}复出视事，朝野震动。`, true);
            if (prevHolderName) addChronicle(state, '人事', `${prevHolderName}所遗${getOfficeMeta(officeId, state).label}由${elder.name}接掌，本人改入备选池候补。`);
          }
        }
      }
    } else {
      note = '不许起复，仍享虚禄。';
    }
    const fresh = state.memorials.find((m) => m.id === memorialId);
    if (fresh) { fresh.resolved = true; fresh.resolutionNote = note; }
    state.toastMessage = note;
    state.rngSeed = rng.seed;
    return state;
  }

  if (mem.kind === 'elder_return' && mem.targetOfficialId) {
    const off = state.officials[mem.targetOfficialId];
    let note = '';
    if (choiceId === 'return' && off) {
      const vacatedOfficeId = off.officeId;
      const ok = returnElderToSangong(state, mem.targetOfficialId);
      let restoreNote = '';
      if (ok && vacatedOfficeId) {
        // 老臣归老腾出的实职，优先由当年被其顶替的两院待制复掌
        const successor = Object.values(state.officials).find(
          (o) => isDaizhi(o) && o.displacedFromOfficeId === vacatedOfficeId
        );
        if (successor) {
          const successorId = successor.id;
          const successorName = successor.name;
          const successorTitle = daizhiTitleForOffice(successor.displacedFromOfficeId);
          const next = appointToOffice(state, vacatedOfficeId, successorId, true, true);
          Object.assign(state, next);
          const restored = state.officials[successorId];
          if (restored?.officeId === vacatedOfficeId) {
            clearDaizhi(restored);
            restored.officeLabel = getOfficeMeta(vacatedOfficeId, state).label;
            const label = getOfficeMeta(vacatedOfficeId, state).label;
            restoreNote = `${successorName}以${successorTitle}复掌${label}；`;
            addChronicle(state, '人事', `老臣归第，${successorName}以${successorTitle}复掌${label}。`, true);
          }
        }
      }
      note = ok
        ? `准${off.name}归第荣养，复三公虚衔、腾出实职；${restoreNote}其一生已起复，归老后不复出。`
        : `${off.name}当前无法归养，此议暂缓。`;
      if (ok) addChronicle(state, '人事', `${off.name}国难既定，乞归荣养，帝许之，复居虚衔备顾问。`);
    } else {
      note = `慰留${off?.name ?? '老臣'}继续视事。`;
    }
    const fresh = state.memorials.find((m) => m.id === memorialId);
    if (fresh) { fresh.resolved = true; fresh.resolutionNote = note; }
    state.toastMessage = note;
    state.rngSeed = rng.seed;
    return state;
  }

  // ==== 监军争端：将领上奏 → 玩家裁决 → 将领按裁决反馈好恶 ====
  if (mem.kind === 'supervisor_dispute') {
    const genId = mem.reportingGeneralId;
    const general = genId ? state.officials[genId] : undefined;
    const severity = mem.supervisorSeverity ?? '中';
    const sevMod = severity === '重' ? 1.5 : severity === '中' ? 1 : 0.6;
    const supName = mem.supervisorName ?? '监军中使';
    // 将领忠诚反馈：支持监军=反感，其余按力度好感递增
    const loyaltyDeltaMap: Record<string, number> = {
      uphold: -10,
      reprimand: 4,
      replace: 8,
      punish: 13,
      execute: 18,
    };
    const loyaltyDelta = Math.round((loyaltyDeltaMap[choiceId] ?? 0) * sevMod);
    if (general) general.loyalty = clamp(general.loyalty + loyaltyDelta, 0, 100);

    let eunuchFavorDelta = 0;
    let xunguiFavorDelta = 0;
    let note = '';
    switch (choiceId) {
      case 'uphold':
        eunuchFavorDelta = 3;
        // 白名单反向埋点——复用监军，清零连续打压记录
        noteEunuchAppeasement(state, 'reuse');
        note = `帝谓监军所行得体，敕将帅遵奉。${general?.name ?? '主帅'}默然而退，心滋怨望。`;
        break;
      case 'reprimand':
        eunuchFavorDelta = -3;
        note = `帝申斥${supName}恪守本分、勿挠军权。将帅稍慰，中使敛迹，军需稽核复常（本战役补给损耗再减）。`;
        break;
      case 'replace':
        eunuchFavorDelta = -5;
        // 白名单：取消宦官差遣
        noteEunuchSuppression(state, 'revoke_dispatch');
        note = `帝命另派妥员替换${supName}。前线将帅感悦、将帅不复相挠，内廷微有不快。`;
        break;
      case 'punish':
        eunuchFavorDelta = -10;
        xunguiFavorDelta = 4;
        // 白名单：贬谪宦官
        noteEunuchSuppression(state, 'demote');
        note = `帝夺${supName}俸、降职惩处，以肃军纪。勋贵将帅大悦，宦官切齿。`;
        break;
      case 'execute':
        eunuchFavorDelta = -18;
        xunguiFavorDelta = 7;
        // 白名单：狱案坐罪宦官（重动作 +2）
        noteEunuchSuppression(state, 'case');
        // 监军过界系其自专，非皇帝授意；处死越权中使是整肃军纪，不损皇权、不记违制。
        state.imperialAuthority = clamp((state.imperialAuthority ?? 50) + 2, 0, 100);
        note = `帝以${supName}越权误军、罪状明白，命即军中处死以肃纪。将帅死心效命，宦官切齿。`;
        break;
    }
    adjustFavor(state, 'eunuch', eunuchFavorDelta);
    state.factions.xungui.favor = clamp(state.factions.xungui.favor + xunguiFavorDelta, 0, 100);
    if (choiceId === 'reprimand' || choiceId === 'replace' || choiceId === 'punish' || choiceId === 'execute') {
      // 裁决后果落地：申斥/换人后中使收敛（本战役补给损耗再减、进度部分回复）
      // 换人/严惩/处死则连将帅不和一并消解，让五选一有机制差异而非只动好感数字。
      const cmp = state.campaigns.find((c) => c.commanderId === genId && c.eunuchInterfered);
      if (cmp) {
        if (choiceId === 'reprimand' || choiceId === 'replace') cmp.supervisorChastened = true;
        if (choiceId === 'replace' || choiceId === 'punish' || choiceId === 'execute') cmp.commanderMismatch = false;
        cmp.progressScore = clamp(cmp.progressScore + 6, 0, 100);
      }
    }
    mem.resolved = true;
    mem.resolutionNote = note;
    state.toastMessage = note;
    if (severity === '重' || choiceId === 'execute') addChronicle(state, '军务', note, true);
    state.rngSeed = rng.seed;
    return state;
  }

  // Handle by memorial kind
  if (mem.kind === 'county_recommendation' && mem.countyId && mem.candidate) {
    const county = state.counties[mem.countyId];
    const recommender = mem.recommenderId ? state.officials[mem.recommenderId] : undefined;
    const cand = mem.candidate;

    if (choiceId === 'approve') {
      // 敌占州府不得补县官：土地未复，先结此荐，待收复后再入铨补
      if (county && state.prefectures[county.prefectureId]?.occupiedBy) {
        if (recommender) recommender.loyalty = clamp(recommender.loyalty - 4, 0, 100);
        mem.resolved = true;
        mem.resolutionNote = `朱批“准”：${mem.countyName ?? county.name}已陷于敌手，土地未复，无从授任；此荐作罢，待收复后再行铨补。`;
        state.toastMessage = mem.resolutionNote;
        addChronicle(state, '人事', `${mem.countyName ?? county.name}尚在敌手，${cand.name}补任之议作罢，待收复再议。`);
        return state;
      }
      // 批复总闸：候选为既存待铨官，若自出折至批复期间已身故或已在任他职，不得复用或覆盖在任实体
      const sourceOff = cand.sourceOfficialId ? state.officials[cand.sourceOfficialId] : undefined;
      if (sourceOff && (sourceOff.status === 'dead' || sourceOff.status === 'active' || sourceOff.officeId)) {
        if (recommender) {
          recommender.loyalty = clamp(recommender.loyalty - 4, 0, 100);
        }
        mem.resolved = true;
        mem.resolutionNote = `朱批“准”：${cand.name}已不在候补之列，此荐作罢，令另择贤能复举。`;
        state.toastMessage = `${cand.name}已不在候补之列，无法授任，可另择。`;
        addChronicle(state, '人事', `准${mem.senderName}所请时，${cand.name}已不在候补之列，此荐作罢。`);
        return state;
      }
      // 复用既存候补官前，先清其可能残留的旧县平铺席位（调任不计出缺）；此时 officeId 尚为空，按 id/姓名反查幂等清理
      if (sourceOff) vacateCountySeat(state, sourceOff, 'transfer');
      if (county) {
        const isMarshal = mem.countySeat === 'marshal';
        // 折上准奏仍须沿用出身权字口径；吏员权署知县、其余按候选时判定的条件。
        const seatOfficeId = countySeatOfficeId(county.id, isMarshal ? 'marshal' : 'magistrate');
        const seatSource = cand.sourceOfficialId ? state.officials[cand.sourceOfficialId] : undefined;
        const seatActing = seatSource
          ? originAppointmentCheck(seatSource, seatOfficeId, state, { isCountySeat: true }).acting
          : false;
        // 县尉席位走独立写回分支（补 mar_* 平铺 + 建 countyRole='marshal' 实体）
        if (isMarshal) {
          county.marshalId = cand.id;
          county.marshalOfficialId = cand.id;
          county.marshalName = cand.name;
          county.marshalFaction = cand.faction;
          county.marshalMilitary = cand.military;
          county.marshalCorruption = cand.corruption;
          county.marshalTenure = 0;
          const reusedMarshal = cand.sourceOfficialId ? state.officials[cand.sourceOfficialId] : undefined;
          const appointee = reusedMarshal ?? createOfficial(rng, cand.id, cand.faction, collectUsedNames(state), state.emperor.surname, {
            overrideName: cand.name,
            entryPath: cand.entryPath,
            age: cand.age,
            minAdmin: cand.admin,
            // 县尉为武职，若系吏员迁转出身则归武英院武吏。
            forcedClerkTrack: cand.entryPath === '吏员迁转' ? '武' : undefined,
          });
          // 县尉与知县分号（county:<id>:marshal），避免轮转分轨把县尉当文官、跨轨抢知县席位
          appointee.officeId = seatOfficeId;
          appointee.officeLabel = seatActing ? actingLabel(`${county.name}县尉`) : `${county.name}县尉`;
          appointee.status = 'active';
          appointee.military = cand.military;
          appointee.corruption = cand.corruption;
          appointee.hometownDaoId = county.daoId;
          appointee.countyRole = 'marshal';
          appointee.bio = `${cand.hometownNote}；${cand.reputationNote} 由${mem.senderName}举荐补任${county.name}县尉。`;
          // 复用在册官已 closeCareer 封旧履历，须无条件开本任新履历；新建官 careerHistory 为空亦需开首任
          if (reusedMarshal) { closeCareer(appointee, state.turn); appointee.appraisalPending = undefined; }
          openCareer(appointee, appointee.officeId!, appointee.officeLabel, state.turn, seatActing);
          appointee.patronId = mem.recommenderId ?? mem.senderId;
          state.officials[appointee.id] = appointee;
        } else {
        const previousHolder = county.magistrateOfficialId ?? county.magistrateId;
        county.magistrateId = cand.id;
        county.magistrateName = cand.name;
        county.magistrateFaction = cand.faction;
        county.magistrateAdmin = cand.admin;
        county.magistrateCorruption = cand.corruption;
        county.magistrateTenure = 0;
        county.vacantSeasons = 0;
        county.underInvestigation = false;
        // 县级官员纳入 officials 档案池，绑定六性格与卷宗
        // 述职可发言表态（人微言轻、主动概率低），单独召见仍可发言。
        const magTitle = county.type === '寨' ? '寨主' : county.type === '堡' ? '堡监押' : '知县';
        const reusedMagistrate = cand.sourceOfficialId ? state.officials[cand.sourceOfficialId] : undefined;
        const appointee = reusedMagistrate ?? createOfficial(rng, cand.id, cand.faction, collectUsedNames(state), state.emperor.surname, {
          overrideName: cand.name,
          entryPath: cand.entryPath,
          age: cand.age,
          minAdmin: cand.admin,
          // 知县为文职，若系吏员迁转出身则归县署文吏。
          forcedClerkTrack: cand.entryPath === '吏员迁转' ? '文' : undefined,
        });
        appointee.officeId = `county:${county.id}`;
        appointee.officeLabel = seatActing ? actingLabel(`${county.name}${magTitle}`) : `${county.name}${magTitle}`;
        appointee.status = 'active';
        appointee.corruption = cand.corruption;
        appointee.hometownDaoId = county.daoId;
        appointee.bio = `${cand.hometownNote}；${cand.reputationNote} 由${mem.senderName}举荐补任${county.name}${magTitle}。`;
        // 复用在册官已 closeCareer 封旧履历，须无条件开本任新履历；新建官 careerHistory 为空亦需开首任
        if (reusedMagistrate) { closeCareer(appointee, state.turn); appointee.appraisalPending = undefined; }
        openCareer(appointee, appointee.officeId!, appointee.officeLabel, state.turn, seatActing);
        // 凡经举荐折授官者一律绑定举主（用 patronId，荫补父祖链仍走 patronOfficialId）
        // 不按原本 entryPath 过滤——候选人原本科举/荫补出身，但举主仍须为其后考课/坐罪负信用之责。
        appointee.patronId = mem.recommenderId ?? mem.senderId;
        state.officials[appointee.id] = appointee;
        county.magistratePersonality = appointee.personality;
        county.magistrateOfficialId = appointee.id;
        onCountyMagistrateAppointment(state, county, previousHolder);
        if (cand.faction === 'haoqiang' || cand.faction === 'shijia') {
          county.hiddenLandRate = clamp(county.hiddenLandRate + 0.05, 0, 0.55);
        }
        } // end else (magistrate)
      }
      if (recommender) {
        recommender.loyalty = clamp(recommender.loyalty + 4, 0, 100);
        state.factions[recommender.faction].favor = clamp(state.factions[recommender.faction].favor + 2, 0, 100);
      }
      mem.resolved = true;
      mem.resolutionNote = `朱批“准”：授${cand.name}补任${mem.countyName}，当季生效。`;
      // 双向互斥闭环：奏折处已准奏实授，关联核查案一并结案，避免核查事务再准奏重复授任
      closeLinkedInvestigations(state, mem.id, '准奏授任（本折已批）');
      addChronicle(state, '人事', `准${mem.senderName}所请，授${cand.name}为${mem.countyName}${mem.countySeat === 'marshal' ? '县尉' : county?.isFrontierFort ? '守将' : '知县'}。`);
    } else if (choiceId === 'reject') {
      if (recommender) {
        recommender.loyalty = clamp(recommender.loyalty - 7, 0, 100);
        state.factions[recommender.faction].favor = clamp(state.factions[recommender.faction].favor - 3, 0, 100);
      }
      mem.resolved = true;
      mem.resolutionNote = `朱批“驳回”：令${mem.senderName}另择贤能复举，本季仍由属官暂署。`;
      closeLinkedInvestigations(state, mem.id, '驳回另举（本折已批）');
      addChronicle(state, '人事', `驳回${mem.senderName}关于${mem.countyName}之举荐名单，令其另举。`);
    } else if (choiceId === 'yushi_check' || choiceId === 'zhongshi_check' || choiceId === 'yushi_quick_check') {
      const isQuick = choiceId === 'yushi_quick_check';
      const method = choiceId === 'zhongshi_check' ? 'zhongshi' : 'yushi';
      if (county) county.underInvestigation = true;

      const resType: InvestigationResultType = isQuick
        ? 'public_only'
        : cand.hasHiddenCrime
        ? method === 'yushi' && rng.chance(0.4)
          ? 'obstructed'
          : 'corrupt'
        : cand.isNepotism
        ? method === 'zhongshi'
          ? 'nepotism'
          : 'clean'
        : 'clean';

      const report = isQuick
        ? `【御史当季快报】臣即赴${mem.countyName}访其乡评：${cand.name}${cand.hometownNote}，${cand.reputationNote}；出身${cand.entryPath}（${FACTION_META[cand.faction].name}）。以上皆公开家世乡评，隐案底细非一季可竟，须再由御史明察或中使密查方得实据。`
        : method === 'zhongshi'
          ? resType === 'corrupt'
            ? `【中使密折】查获${cand.name}私田账册与行贿书信，贪墨劣迹确凿，且由${mem.senderName}力保！`
            : resType === 'nepotism'
            ? `【中使密折】${cand.name}本身无大过，然查实其系${mem.senderName}同宗姻亲（${FACTION_META[cand.faction].name}脉络），属结党请托。`
            : `【中使密折】详查田产往来，${cand.name}出身${cand.entryPath}（${FACTION_META[cand.faction].name}），清白无隐案，治才堪任。`
          : resType === 'obstructed'
          ? `【御史奏报】地方官绅互相遮掩，所得皆套话，未能查实${cand.name}劣迹，但知其系${cand.hometownNote}。`
          : resType === 'corrupt'
          ? `【御史奏报】乡评指称${cand.name}素行不端、涉贪墨劣迹，请陛下驳回并究责。`
          : `【御史奏报】核其家世履历，${cand.hometownNote}，暂查无实据。`;

      state.investigations.unshift({
        id: `inv_mem_${state.turn}_${rng.int(1000, 9999)}`,
        type: method,
        targetKind: 'candidate',
        title: `${isQuick ? '御史当季快报' : method === 'zhongshi' ? '中使密查' : '御史核查'}·${mem.countyName}候选人${cand.name}`,
        daoId: mem.daoId,
        countyId: mem.countyId,
        memorialId: mem.id,
        recommenderId: mem.recommenderId,
        candidateSnapshot: cand,
        startedTurn: state.turn,
        dueTurn: method === 'zhongshi' || isQuick ? state.turn : state.turn + 1,
        silverSpent: costSilver,
        status: method === 'zhongshi' || isQuick ? 'reported' : 'in_progress',
        resultType: method === 'zhongshi' || isQuick ? resType : undefined,
        reportText: method === 'zhongshi' || isQuick ? report : undefined,
      });

      // 核查系正常履职，派遣本身不扣举荐人忠诚；是否扣减留待回报查实后按结果处置
      if (isQuick) {
        // 当季快线：只得公开乡评，不耗银、不抬宦官势力，清流稍喜
        state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 1, 0, 100);
        mem.resolutionNote = `已遣巡按御史当季访得${cand.name}公开乡评，隐案仍待深查。`;
        state.toastMessage = `御史当季回报${cand.name}家世乡评，请至紫宸殿阅览。`;
      } else if (method === 'zhongshi') {
        // 中使查县官候选只影响被查县（county.underInvestigation 已于上方设置），不令全道停摆。
        chargeZhongshiEunuchPower(state, resType === 'corrupt' || resType === 'nepotism');
        noteZhongshiDossier(state, {
          target: cand.name,
          text: report,
          refKeys: [`candidate:${cand.id}`, mem.countyId ? `county:${mem.countyId}` : ''].filter(Boolean),
        });
        mem.resolutionNote = withShortageNote(`已遣巡察中使当季详查（耗内帑 ${costSilver} 两），密折已达紫宸殿。`);
        state.toastMessage = withShortageNote(`巡察中使已回报${cand.name}底细，请至紫宸殿最终裁决。`);
      } else {
        state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 2, 0, 100);
        mem.resolutionNote = `已遣巡按御史明文核查，预计下季回报紫宸殿。`;
        state.toastMessage = `已遣巡按御史赴${mem.countyName}核查，下季回报。`;
      }
      mem.resolved = true;
    }
  } else if (mem.kind === 'county_impeachment' && mem.countyId) {
    // 弹劾折：遣御史/中使核查，接既有核查链；查实后由 resolveInvestigation 罢免出缺
    const county = state.counties[mem.countyId];
    if (choiceId === 'refer_trial') {
      // 县案付法司——沿用统一罪名/证据口径；派生种子仅给建案到期用，零主 RNG 漂移。
      const targetId = county?.magistrateOfficialId ?? county?.magistrateId;
      const target = targetId ? state.officials[targetId] : undefined;
      if (target && target.status === 'active') {
        const cause = mem.countyCause === 'incompetent' || mem.countyCause === 'hidden_land'
          ? mem.countyCause : 'corruption';
        const crime = countyCrimeForCause(cause);
        const trialRng = new SeededRng(state.rngSeed ^ (state.turn * 2654435761));
        const c = createImpeachmentCase(state, target.id, 'manual', trialRng, {
          crime,
          evidence: mem.impeachmentEvidence ?? `御史台风闻：${mem.countyName}知县${target.name}被劾${crime}`,
        });
        if (c) {
          transferDossiersToCase(state, c, 'inquiry');
          state.memorials.unshift(buildImpeachmentMemorial(state, c));
          mem.resolutionNote = `朱批付三法司：${target.name}以${crime}立案，依回报量刑。`;
          state.toastMessage = `已付三法司按验${target.name}。`;
        } else {
          mem.resolutionNote = '该知县已不在任，付法司未成。';
        }
      } else {
        mem.resolutionNote = '该知县无在任实体，付法司未成。';
      }
    } else if (choiceId === 'yushi_check' || choiceId === 'zhongshi_check') {
      const method = choiceId === 'zhongshi_check' ? 'zhongshi' : 'yushi';
      if (county) county.underInvestigation = true;
      // 复用 dispatchCountyInvestigation 的核查案生成，但此处直接构造核查案，避免入口重复扣费
      // 回报在下季 STEP C1 生成，处置走 resolveInvestigation。
      const invRng = new SeededRng(state.rngSeed + state.turn * 17 + 3);
      const silverCost = method === 'zhongshi' ? 1200 * ECONOMY_SCALE : 0;
      const resultType: InvestigationResultType =
        county && (county.magistrateCorruption >= 52 || (county.hiddenLandRate ?? 0) >= 0.22)
          ? 'corrupt'
          : method === 'yushi' && invRng.chance(0.35)
          ? 'obstructed'
          : county?.magistrateFaction === 'haoqiang' && invRng.chance(0.45)
          ? 'nepotism'
          : 'clean';
      const inv: InvestigationCase = {
        id: `inv_${state.turn}_${invRng.int(1000, 9999)}`,
        type: method,
        targetKind: 'county_incumbent',
        title: `${method === 'zhongshi' ? '巡察中使密查' : '巡按御史核查'}·${county?.name ?? ''}`,
        daoId: county?.daoId as DaoId,
        countyId: county?.id,
        startedTurn: state.turn,
        dueTurn: method === 'zhongshi' ? state.turn : state.turn + 1,
        silverSpent: silverCost,
        status: method === 'zhongshi' ? 'reported' : 'in_progress',
        // 中使当季即回报，文案须当场生成；此前写死空串导致「查实却无文案」。
        // 御史仍走下季 STEP C1 生成，与正常派使路径同源。
        reportText: method === 'zhongshi' && county ? buildCountyIncumbentReport(county, 'zhongshi', resultType) : '',
        resultType,
      } as InvestigationCase;
      state.investigations.push(inv);
      state.rngSeed = invRng.seed;
      mem.resolutionNote = withShortageNote(`已遣${method === 'zhongshi' ? '巡察中使' : '巡按御史'}按核${mem.countyName}知县，${method === 'zhongshi' ? '当季' : '下季'}回报。`);
      state.toastMessage = withShortageNote(`已遣使核查${mem.countyName}知县。`);
    } else {
      mem.resolutionNote = `朱批“留中”：弹劾${mem.countyName}知县之章暂压，不予追查。`;
      addRumor(state, '御史风闻', `弹劾${mem.countyName}知县之章留中，言官颇有微词。`, 'qingliu');
    }
    mem.resolved = true;
  } else if (mem.kind === 'mutual_impeachment') {
    const dao = mem.daoId ? state.daos[mem.daoId] : state.daos.shuofang;
    state.legacy.impeachmentsHandled += 1;
    if (choiceId === 'favor_civil') {
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 8, 0, 100);
      state.factions.xungui.favor = clamp(state.factions.xungui.favor - 12, 0, 100);
      dao.armyMorale = clamp(dao.armyMorale - 10, 15, 100);
      mem.resolutionNote = '朱批偏袒安抚使，饬令经略使整肃军纪，勋贵怨望。';
    } else if (choiceId === 'favor_military') {
      state.factions.xungui.favor = clamp(state.factions.xungui.favor + 8, 0, 100);
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 12, 0, 100);
      dao.armyMorale = clamp(dao.armyMorale + 8, 15, 100);
      mem.resolutionNote = '朱批严责安抚使筹饷不力，边军士气复振，清流哗然。';
    } else {
      // 朝廷增拨国库折中
      dao.grainStock += 6000;
      dao.armyMorale = clamp(dao.armyMorale + 5, 15, 100);
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 3, 0, 100);
      state.factions.xungui.favor = clamp(state.factions.xungui.favor + 3, 0, 100);
      mem.resolutionNote = `由国库增拨银 ${costSilver.toLocaleString()} 两补足边饷，两厢安抚。`;
    }
    mem.resolved = true;
    addChronicle(state, '政事', `裁决${dao.name}文武互劾案：${mem.resolutionNote}`);
  } else if (mem.kind === 'guanfeng_petition') {
    if (choiceId === 'soothe') {
      state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor + 8, 0, 100);
      state.factions.shijia.favor = clamp(state.factions.shijia.favor + 4, 0, 100);
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 5, 0, 100);
      mem.resolutionNote = '温旨安抚观风参议，暂缓清丈，地方暂稳。';
    } else if (choiceId === 'firm') {
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 7, 0, 100);
      state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor - 10, 0, 100);
      Object.values(state.counties).forEach((c) => {
        // 军寨也是军管田亩，清丈一并入册；普通税粮/商税仍按军管旧例不另征。
        c.hiddenLandRate = clamp(c.hiddenLandRate - 0.02, 0.02, 0.55);
      });
      state.legacy.landSurveySuccesses += 1;
      mem.resolutionNote = '坚持清丈国计，天下隐田稍敛，豪强怨望。';
    } else {
      state.factions.haoqiang.eventModifier -= 8;
      Object.values(state.counties).forEach((c) => {
        // 同上，中旨强推清丈亦覆盖军寨田册。
        c.hiddenLandRate = clamp(c.hiddenLandRate - 0.03, 0.02, 0.55);
      });
      state.legacy.landSurveySuccesses += 1;
      mem.resolutionNote = '以中旨严饬豪强，清丈强推，然留违制之柄。';
    }
    mem.resolved = true;
  } else if (mem.kind === 'retirement_request' && mem.targetOfficialId) {
    const off = state.officials[mem.targetOfficialId];
    if (off) {
      if (choiceId === 'allow_retire') {
        // 冻结致仕前原职名义季俸的一半，status='retired' 期间每季发放，死亡即停。
        freezeRetirementHalfSalary(state, off);
        if (off.officeId && off.officeId in state.centralOffices) {
          state.centralOffices[off.officeId as CentralOfficeId].holderId = null;
          registerVacancy(state, off.officeId, 'retirement');
        } else if (off.officeId && state.localOffices[off.officeId]) {
          state.localOffices[off.officeId].holderId = null;
          registerVacancy(state, off.officeId, 'retirement');
        }
        vacateCountySeat(state, off, 'retirement');
        closeCareer(off, state.turn);
        off.officeId = null;
        off.status = 'retired';
        off.officeLabel = '致仕荣休（半俸顾问）';
        // 三公致仕即销册，衔位腾出可再授；起复老臣致仕则彻底退休，不回册、不可再起复
        if (state.sangong?.length) {
          state.sangong = state.sangong.filter((r) => r.officialId !== off.id);
        }
        if (off.restoredFromSangongTurn !== undefined) {
          off.sangongRestoredOnce = true;
          off.honoraryTitle = undefined;
          off.officeLabel = '致仕荣休（不复位）';
        }
        state.factions[off.faction].favor = clamp(state.factions[off.faction].favor + 4, 0, 100);
        mem.resolutionNote = `准${off.name}致仕，赐半俸终老，朝野称贤。${off.restoredFromSangongTurn !== undefined ? '其已起复在册，今退休不复位。' : ''}`;
      } else if (choiceId.startsWith('promote_sangong:')) {
        // 二级官员：不准致仕，擢为三公备顾问（官名由玩家自选），延缓其致仕
        const title = choiceId.slice('promote_sangong:'.length) as import('../types/game').SangongTitle;
        const formerOfficeId = off.officeId;
        const promoted = promoteToSangong(state, off.id, title, false);
        if (promoted && formerOfficeId && formerOfficeId in state.centralOffices) {
          // 原实职出缺，走高层荐举链（promoteToSangong 已清空该槽 holderId）
          registerVacancy(state, formerOfficeId, 'transfer');
        }
        mem.resolutionNote = promoted
          ? `不准${off.name}致仕。擢为${title}，侍朕论道，赞襄国猷——实权归三省枢密，荣养终身。`
          : `${title}一衔已有人，${off.name}暂不荣养，仍留原任。`;
      } else {
        // 挽留封顶：最多延缓两年，retainedPastRetirement 封顶 2（对应九成/八成两档衰减）
        off.retainedPastRetirement = Math.min(2, (off.retainedPastRetirement ?? 0) + 1);
        off.loyalty = clamp(off.loyalty + 4, 0, 100);
        // 挽留即刻兑现才干衰减（县级官同步回写快照，中央官由各效率函数读实效）
        syncCountyOfficialSnapshot(state, off);
        mem.resolutionNote = `下诏挽留${off.name}留任。然年高体衰、才干渐减且阻塞后进，衙门效能暗中衰减。`;
      }
    }
    mem.resolved = true;
  } else if (mem.kind === 'mourning_notice' && mem.targetOfficialId) {
    const off = state.officials[mem.targetOfficialId];
    if (off) {
      if (choiceId === 'allow_mourning') {
        off.previousOfficeId = off.officeId;
        if (off.officeId && off.officeId in state.centralOffices) {
          state.centralOffices[off.officeId as CentralOfficeId].holderId = null;
          registerVacancy(state, off.officeId, 'mourning');
        } else if (off.officeId && state.localOffices[off.officeId]) {
          state.localOffices[off.officeId].holderId = null;
          registerVacancy(state, off.officeId, 'mourning');
        }
        vacateCountySeat(state, off, 'mourning');
        closeCareer(off, state.turn);
        off.officeId = null;
        off.status = 'mourning';
        off.mourningRemaining = 9; // 27个月=9回合
        off.officeLabel = '丁忧守制（九季）';
        mem.resolutionNote = `准${off.name}返乡丁忧二十七个月，原职暂缺待补。`;
      } else {
        // 夺情
        off.prestige = clamp(off.prestige - 14, 0, 100);
        state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 10, 0, 100);
        state.factions.shijia.favor = clamp(state.factions.shijia.favor - 6, 0, 100);
        mem.resolutionNote = `下诏夺情强留${off.name}在任，保住要职，然清流群起非议礼法有亏。`;
        addChronicle(state, '人事', `帝下诏夺情留任${off.name}，清流上疏以礼法争之。`);
      }
    }
    mem.resolved = true;
  } else if (mem.appraisalDecisions !== undefined && (mem.kind === 'appraisal_report' || mem.kind === 'courtier_appraisal')) {
    // 第一批文／武考课折与近臣折：考课等第由后台定例核算，单一「依议施行」，
    // 按折上冻结快照逐人落位，并随本轨落位连续两考上上强制拔擢。
    const decisions = mem.appraisalDecisions;
    // 按轨分派系：文官折加清流、武官折加勋贵、近臣折加皇权好感，不再一律加清流
    const favorTrack = mem.kind === 'courtier_appraisal' ? 'imperial'
      : mem.appraisalTrack === 'military' ? 'xungui' : 'qingliu';
    state.factions[favorTrack].favor = clamp(state.factions[favorTrack].favor + 3, 0, 100);
    const notes = applyAppraisalDecisions(state, decisions, mem.vacatedSlots);
    notes.push(...applyForcedPromotions(state, mem.forcedPromotions ?? []));
    mem.resolutionNote = notes.length
      ? `依议施行：${notes.join('；')}。`
      : '依议施行：本届五等升降、迁重与俸禄增减已按折上定例落位。';
    addChronicle(state, '人事',
      `三载考课（${mem.appraisalTrack === 'military' ? '武官' : mem.kind === 'courtier_appraisal' ? '近臣' : '文官'}）：${mem.resolutionNote}`);
    mem.resolved = true;
  } else if (mem.kind === 'contested_slot_choice') {
    // 旧档兼容：2026-12-31 定稿后新档不再生成同分争阙钦定折，但旧档中未批复的同号折仍须可办结，
    // 以免卡换季。逐折落位，暂缓则本阙不动。
    // 选项键为 contest:<officeId>:<officialId>，职位与官员编号均含冒号，
    // 故不靠正则拆字符串，直接按折上候选表的完整选项键精确匹配；只有 contest_defer 才主动暂缓。
    const slot = (mem.contestedSlots ?? [])[0];
    if (choiceId === 'contest_defer' || !slot) {
      mem.resolved = true;
      mem.resolutionNote = '奉旨此阙暂缓，留待下届铨选。';
      addChronicle(state, '人事', mem.resolutionNote);
    } else {
      const matched = slot.candidates.find(
        (cand) => `contest:${slot.officeId}:${cand.officialId}` === choiceId,
      );
      const line = matched ? applyContestedSlotChoice(state, slot, matched.officialId) : '';
      if (line) {
        mem.resolved = true;
        mem.resolutionNote = `奉旨${line}。`;
        addChronicle(state, '人事', mem.resolutionNote);
      } else {
        // 失效候选（已离任／身故／此阙已被他途占据）：不办结，说明原因并保留重选机会
        state.toastMessage = `${matched?.name ?? '所择官员'}已不便补此阙（或该阙已被占），请另择钦定或暂缓。`;
      }
    }
  } else if (mem.appraisalTrack !== undefined && mem.kind === 'rotation_report') {
    // 第二批文／武轮转折：基于第一批批复落位后的真实存档即时生成，按折上快照落位链式轮转整组；
    // 选「本届缓行」时仅暂停人事迁徙，考课升降与俸禄已依议施行。
    const entries = (mem.rotationEntries ?? []).map((e) => ({
      officialId: e.officialId, name: e.name, officeId: e.officeId, officeLabel: e.officeLabel,
      line: e.line, tenureSeasons: e.tenureSeasons, postWeight: e.postWeight,
      warExempt: e.warExempt,
      ...(e.lastAppraisal ? { lastAppraisal: e.lastAppraisal } : {}),
    })) as RotationDueEntry[];
    const holdAll = choiceId === 'hold_all';
    const outcome = resolveRotation(
      state,
      entries,
      mem.rotationPlans ?? [],
      // 原样透传玩家所选：rotate_heavier_only（只准含迁重）须生效，不再折叠为全员轮转
      holdAll ? 'hold_all' : (choiceId === 'rotate_heavier_only' ? 'rotate_heavier_only' : 'rotate_all'),
      appointRotationOffice,
      prepareRotationGroup,
    );
    const cur = outcome.state;
    const r = outcome.resolution;
    const rotatedMem = cur.memorials.find((m) => m.id === memorialId);
    if (rotatedMem) {
      rotatedMem.resolved = true;
      rotatedMem.resolutionNote = holdAll
        ? '奉旨本届缓行：人事迁徙暂停，来届仍须更调；考课升降与俸禄已依议施行。'
        : `奉旨${mem.appraisalTrack === 'military' ? '武官' : '文官'}更调：实迁${r.moved}员、暂留待阙${r.retained}员、战事暂缓${r.exempt}员。`;
    }
    addChronicle(cur, '人事',
      `${mem.appraisalTrack === 'military' ? '武官' : '文官'}全员更调：实迁${r.moved}员、暂留${r.retained}员、暂缓${r.exempt}员。`);
    return cur;
  } else if (mem.kind === 'rotation_report') {
    // 全员轮转：整折裁决对调/短链/空阙方案，落地复用任命链的全部祖制红线。
    const entries = (mem.rotationEntries ?? []).map((e) => ({
      officialId: e.officialId, name: e.name, officeId: e.officeId, officeLabel: e.officeLabel,
      line: e.line, tenureSeasons: e.tenureSeasons, postWeight: e.postWeight,
      warExempt: e.warExempt,
      ...(e.lastAppraisal ? { lastAppraisal: e.lastAppraisal } : {}),
    })) as RotationDueEntry[];
    const outcome = resolveRotation(
      state,
      entries,
      mem.rotationPlans ?? [],
      choiceId,
      appointRotationOffice,
      prepareRotationGroup,
    );
    const rotated = outcome.state;
    const rotatedMem = rotated.memorials.find((m) => m.id === memorialId);
    const r = outcome.resolution;
    if (rotatedMem) {
      rotatedMem.resolved = true;
      // 裁决说明只保留玩家可见摘要（实迁/暂留待阙/战事暂缓）。
      // 内部回退明细、逐员「自某职调某职」、失败计数与折叠标记一律不外露
      // 逐员调动由批阅台结构化方案区块呈现，不写进 resolutionNote。
      rotatedMem.resolutionNote = choiceId === 'hold_all'
        ? `奉旨本届秩满尽留：${r.retained}员未迁，久任之弊渐积。`
        : `奉旨秩满更调：实迁${r.moved}员、暂留待阙${r.retained}员、战事暂缓${r.exempt}员。`;
    }
    addChronicle(
      rotated,
      '人事',
      `地方官全员更调：实迁${r.moved}员、暂留${r.retained}员、暂缓${r.exempt}员。`,
    );
    return rotated;
  } else if (mem.kind === 'merit_displacement') {
    // 优等腾阙折：准奏后复用 appointToOffice 完成补入——
    // 任命链自带的「被顶替者转候补 + 入待制录、同级阙优先起补」即降调腾位的既有语义
    // 不在此另写一套清槽/安置逻辑。满 55 岁者另可先办提前致仕再补入。
    const entries = mem.displacementEntries ?? [];
    let cur = state;
    const notes: string[] = [];
    let filled = 0;
    let retired = 0;
    for (const e of entries) {
      const merit = cur.officials[e.meritOfficialId];
      const target = cur.officials[e.targetOfficialId];
      if (!merit || merit.status !== 'active' || !merit.officeId) continue;
      if (!target || target.status !== 'active' || target.officeId !== e.targetOfficeId) continue;
      if (choiceId === 'hold_displacement') {
        merit.appraisalPending = '上上';
        notes.push(`${merit.name}仍记名待擢，本届不腾同僚之位。`);
        continue;
      }
      if (choiceId === 'early_retire' && e.canRetireEarly && target.officeId) {
        const oid = target.officeId;
        // 优等腾阙折提前告老同属致仕，冻结半俸；死亡即停。
        freezeRetirementHalfSalary(cur, target);
        if (oid in cur.centralOffices) cur.centralOffices[oid as CentralOfficeId].holderId = null;
        else if (cur.localOffices[oid]) cur.localOffices[oid].holderId = null;
        vacateCountySeat(cur, target, 'retirement');
        closeCareer(target, cur.turn);
        target.officeId = null;
        target.status = 'retired';
        target.officeLabel = '致仕荣休（提前告老）';
        registerVacancy(cur, oid, 'retirement');
        retired += 1;
      }
      const next = appointToOffice(cur, e.targetOfficeId, e.meritOfficialId, false, false, false, false, 'top_appraisal');
      // 无论成败都同步 state 引用：任命失败时 appointToOffice 仍返回克隆态
      // 若丢弃它会导致本折的 resolved 标记写在旧对象上（折子永远挂着未决）。
      cur = next;
      if (cur.officials[e.meritOfficialId]?.officeId === e.targetOfficeId) {
        const placed = cur.officials[e.meritOfficialId];
        placed.appraisalPending = undefined;
        placed.consecutiveTopAppraisals = 0;
        filled += 1;
        // 优等腾阙补入同属举荐褒扬，举主信用 +1；无举主则自然跳过。
        adjustRecommendationCredit(cur, findRecommender(cur, placed)?.id, 1, '所荐优等腾阙补入');
        notes.push(`${placed.name}自${e.meritOfficeLabel}补入${e.targetOfficeLabel}`);
      } else {
        notes.push(`${e.meritName}补${e.targetOfficeLabel}未成，原阙仍候铨选。`);
      }
    }
    const finalMem = cur.memorials.find((m) => m.id === memorialId);
    if (finalMem) {
      finalMem.resolved = true;
      finalMem.resolutionNote = choiceId === 'hold_displacement'
        ? `奉旨本届不腾：优等仍记名待擢。${notes.join('；')}`
        : `奉旨优等腾阙：补入${filled}员、提前致仕${retired}员。${notes.join('；')}`;
    }
    if (filled > 0 || retired > 0) {
      addChronicle(cur, '人事',
        `三载考课优等腾阙：补入${filled}员、提前致仕${retired}员（余者仍候铨选）。`, true);
    }
    cur.rngSeed = state.rngSeed; // 本折不掷骰
    calculateAllFactionPowers(cur);
    return cur;
  } else if (mem.kind === 'appraisal_report' || mem.kind === 'appraisal_censure' || mem.kind === 'courtier_appraisal') {
    // 优叙/劾处/近臣三折共用裁决路径；旧档单人折（无 entries）亦兼容。
    const entries = mem.appraisalEntries?.length
      ? mem.appraisalEntries
      : (mem.targetOfficialId && state.officials[mem.targetOfficialId]?.lastAppraisal
        ? [{ officialId: mem.targetOfficialId, name: state.officials[mem.targetOfficialId].name,
             officeLabel: state.officials[mem.targetOfficialId].officeLabel,
             grade: state.officials[mem.targetOfficialId].lastAppraisal!, score: 0 }]
        : []);
    if (choiceId === 'override') {
      state.emperor.appraisalInterveneStreak += 1;
      const libuId = state.centralOffices.libu_personnel.holderId;
      if (state.emperor.appraisalInterveneStreak >= 3) {
        if (libuId && state.officials[libuId]) {
          state.officials[libuId].loyalty = clamp(state.officials[libuId].loyalty - 15, 0, 100);
        }
        state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 12, 0, 100);
        mem.resolutionNote = `连续第${state.emperor.appraisalInterveneStreak}次特旨干预考课！吏部尚书忠诚与清流好感同时下降。`;
      } else {
        // 留中不升降：只对上上头名略示恩眷，不再"凭空擢升心腹"。
        const top = entries.find((e) => e.grade === '上上');
        if (top && state.officials[top.officialId]) {
          state.officials[top.officialId].loyalty = clamp(state.officials[top.officialId].loyalty + 8, 0, 100);
          state.officials[top.officialId].prestige = clamp(state.officials[top.officialId].prestige + 5, 0, 100);
        }
        mem.resolutionNote = '特旨留中考课，一应升降暂停；获优等者稍示恩眷，朝中微有骤贵之讥。';
      }
    } else {
      // 玩家亲裁（follow_libu 照章 / dismiss_bad 削职腾阙）：均重置干预连击。
      state.emperor.appraisalInterveneStreak = 0;
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 3, 0, 100);
      const notes: string[] = [];
      let promotedCount = 0;
      let dismissedCount = 0;
      let exemptCount = 0;
      let guardExemptCount = 0;
      let reprimandedCount = 0;
      const badEntries = entries.filter((e) => e.grade === '下下');
      // 同届即时递补：优等若预判补本届下下官原职，先将下下官照章贬官（或亲择削职）腾位
      // 再把真阙提到队首供本折优等补入。只处理目标阙仍由本届下下官在任占据者，不误动旧阙。
      const plannedTargets = new Set(
        entries
          .filter((e) => (e.grade === '上上' || e.grade === '上中') && e.vacancyOfficeId)
          .map((e) => e.vacancyOfficeId as string),
      );
      let preSettledCount = 0;
      if (plannedTargets.size) {
        for (const target of plannedTargets) {
          const holder = Object.values(state.officials).find(
            (o) => o.status === 'active' && o.officeId === target && o.lastAppraisal === '下下',
          );
          if (!holder) continue;
          const warExempt = isStationInWar(state, holder);
          const guardExempt = isGuardBloodExemptFromDismissal(state, holder);
          const outcome = choiceId === 'dismiss_bad' && !warExempt && !guardExempt
            ? dismissAppraisalOfficial(state, holder.id)
            : applyAppraisalConsequence(state, holder.id, '下下');
          notes.push(outcome.note);
          if (outcome.kind === 'dismissed') dismissedCount += 1;
          if (outcome.kind === 'demoted') preSettledCount += 1;
          const vacated = outcome.officeId;
          if (vacated) {
            const queue = state.pendingVacancies ?? [];
            const idx = queue.findIndex((v) => v.officeId === vacated);
            const moved = idx > 0 ? queue[idx] : undefined;
            if (moved) state.pendingVacancies = [moved, ...queue.filter((v) => v !== moved)];
          }
        }
      }
      // 先罢：只在玩家明择「削职腾阙」时执行；战地、宗室血亲掌禁军者一律免议。
      if (choiceId === 'dismiss_bad') {
        for (const entry of badEntries) {
          const off = state.officials[entry.officialId];
          if (!off || off.status !== 'active') continue;
          const warExempt = entry.warExempt ?? isStationInWar(state, off);
          const guardExempt = entry.guardExempt ?? isGuardBloodExemptFromDismissal(state, off);
          if (guardExempt) {
            exemptCount += 1;
            guardExemptCount += 1;
            notes.push(`${off.name}以宗室血亲世掌皇城禁军，按祖制免削议、留任申饬。`);
            applyAppraisalConsequence(state, entry.officialId, '下下');
            continue;
          }
          if (warExempt) {
            exemptCount += 1;
            notes.push(`${off.name}现任战地，暂缓削议、留任申饬。`);
            applyAppraisalConsequence(state, entry.officialId, '下下');
            continue;
          }
          const outcome = dismissAppraisalOfficial(state, entry.officialId);
          notes.push(outcome.note);
          if (outcome.kind === 'dismissed') {
            dismissedCount += 1;
            // 刚腾出的实职提前入队，使同折优等可补其阙（先罢后擢、同城换血）。
            const vacated = outcome.officeId;
            const queue = state.pendingVacancies ?? [];
            if (vacated) {
              const idx = queue.findIndex((v) => v.officeId === vacated);
              const moved = idx > 0 ? queue[idx] : undefined;
              if (moved) state.pendingVacancies = [moved, ...queue.filter((v) => v !== moved)];
            }
          }
        }
      }
      // 后擢：优等仍只补真实空阙；中下照旧申饬。
      for (const entry of entries) {
        if (entry.grade === '下下') continue;
        const grade = state.officials[entry.officialId]?.lastAppraisal ?? entry.grade;
        // 本届已预判无阙的地方优等，照章施行时不再二次择阙（与后台静默口径一致
        // 也保证详审开关只改变呈报方式、不改变铨选与 RNG 轨迹）
        // 「先罢后擢」只在此处之外的 dismiss_bad 分支腾阙后补人，不受此限。
        const noVacancyThisRound = choiceId === 'follow_libu'
          && entry.stream !== 'courtier'
          && (grade === '上上' || grade === '上中')
          && !entry.vacancyOfficeId;
        const outcome = applyAppraisalConsequence(state, entry.officialId, grade, noVacancyThisRound);
        notes.push(outcome.note);
        if (outcome.kind === 'promoted') promotedCount += 1;
        if (outcome.kind === 'reprimanded') reprimandedCount += 1;
      }
      // 照章施行：下下只申饬留任，绝不自动削职；削职必须玩家另择。
      if (choiceId !== 'dismiss_bad') {
        for (const entry of badEntries) {
          const outcome = applyAppraisalConsequence(state, entry.officialId, '下下');
          notes.push(outcome.note);
          if (outcome.kind === 'reprimanded') reprimandedCount += 1;
        }
      }
      if (choiceId === 'dismiss_bad') {
        mem.resolutionNote = `奉旨先罢后擢：下下削职${dismissedCount}员（免议${exemptCount}员，其中宗室世掌禁军${guardExemptCount}员）、优等擢补${promotedCount}员。${notes.join(' ')}`;
        addChronicle(state, '人事', `三载考课：削职下下${dismissedCount}员、擢补优等${promotedCount}员。`, true);
      } else {
        mem.resolutionNote = notes.length
          ? `依吏部考课照章施行：擢${promotedCount}员、降补及入候选池${reprimandedCount + preSettledCount}员（下下未奉削职之旨，按例降一二级实职，无下位阙则入候选池待复）${preSettledCount ? `；其中${preSettledCount}员先贬腾阙，供优等本届即时递补` : ''}。${notes.join(' ')}`
          : '依吏部考课五等照章施行，铨选程序完整。';
        if (promotedCount > 0 || reprimandedCount > 0 || preSettledCount > 0) {
          addChronicle(state, '人事',
            `吏部考课：擢${promotedCount}员、降补及入候选池${reprimandedCount + preSettledCount}员${preSettledCount ? `（其中${preSettledCount}员同届腾阙）` : ''}。`, true);
        }
      }
    }
    mem.resolved = true;
  } else if (mem.kind === 'campaign_settlement' && mem.zoneId) {
    const zone = state.frontierZones[mem.zoneId];
    if (zone) {
      applyCampaignOutcome(state, zone, choiceId, rng, mem.newTerritoryStrategy, mem.populationLossFloor ?? 0);
    }
    mem.resolved = true;
    mem.resolutionNote = `已裁定${zone?.name ?? '边疆'}战后区划处置。`;
  } else if (mem.kind === 'prefecture_lost') {
    // 失守急折的明确处置——朱批知悉并敕沿边戒备；失守事实与收复路径不变。
    mem.resolved = true;
    mem.resolutionNote = '朱批知悉，敕沿边戒备、图谋收复；失守钱粮之册自此不入院司。';
    state.toastMessage = mem.resolutionNote;
  } else if (mem.kind === 'war_report') {
    // 军报知会折——御览存档，纯归档不改任何战果/数值
    mem.resolved = true;
    mem.resolutionNote = '御览军报，存档备查。';
    state.toastMessage = '军报已御览存档。';
  } else if (mem.kind === 'territory_naming_request' && mem.zoneId) {
    // 新附之地赐名：从候选中取钦定名，落实到府县建置并即下铨官折
    const zone = state.frontierZones[mem.zoneId];
    const idMatch = /^name_(\d+)$/.exec(choiceId);
    const idx = idMatch ? Number(idMatch[1]) : (mem.namingCandidates ?? []).indexOf(choiceId);
    const chosenName = (mem.namingCandidates ?? [])[idx] ?? '新附之地';
    const effects = mem.territoryNameEffects?.[idx];
    if (zone && idx >= 0) {
      const result = applyTerritoryNaming(state, zone, chosenName, rng, mem.newTerritoryStrategy);
      // 赐名取向的政治效果：新县民心、异族仇恨、朝臣派系好感
      if (result && effects) {
        const county = state.counties[result.countyId];
        if (county) county.morale = clamp(county.morale + effects.morale, 0, 100);
        const fd = state.frontiers[zone.factionId];
        if (fd) fd.pressure = clamp(fd.pressure + effects.grudge, 0, 100);
        if (effects.favor) {
          (Object.keys(effects.favor) as FactionId[]).forEach((f) => {
            state.factions[f].favor = clamp(state.factions[f].favor + (effects.favor?.[f] ?? 0), 0, 100);
          });
        }
      }
      mem.resolutionNote = result?.note ?? `钦定"${chosenName}"，新附之地入版图。`;
      const pfId = result?.pfId;
      if (pfId && zone.pendingNaming === false && !state.memorials.some((m) => m.kind === 'new_territory_officials' && m.zoneId === zone.id)) {
        const officialsMem = buildNewTerritoryOfficialMemorial(state, zone, pfId, chosenName, rng);
        if (officialsMem) state.memorials.unshift(officialsMem);
      }
      // 善后折由主帅续奏，玩家钦定休养 1/2/3 年；旧档已建县而未定年数也会补出。
      if (result && !state.memorials.some((m) => m.kind === 'new_territory_grace' && m.zoneId === zone.id)) {
        const county = state.counties[result.countyId];
        if (county && !county.newTerritoryGraceYears) {
          state.memorials.unshift(buildNewTerritoryGraceMemorial(
            state, zone, result.countyId, state.prefectures[result.pfId]?.name ?? chosenName
          ));
        }
      }
      state.toastMessage = `已钦定新附之地名"${chosenName}"，吏部铨官折与善后折已上。`;
    } else {
      mem.resolutionNote = '所拟之名与折上候选不符，未予施行。';
    }
    mem.resolved = true;
    state.rngSeed = rng.seed;
    calculateAllFactionPowers(state);
    return state;
  } else if (mem.kind === 'new_territory_officials' && mem.newPrefectureId) {
    // 新附州县首任铨官：钦点知府/知州，武官仍缺由常规铨选递补
    const pf = state.prefectures[mem.newPrefectureId];
    const idx = Number(choiceId.replace('off_', ''));
    const chosen = mem.choices[idx]?.id === choiceId ? idx : -1;
    if (pf && chosen >= 0) {
      const candidateId = `off_nt_${mem.zoneId}_${chosen}`;
      const candidate = state.officials[candidateId];
      if (candidate) {
        const slotKey = `pf:${pf.id}:gov`;
        const slot = state.localOffices[slotKey];
        if (slot) {
          slot.holderId = candidate.id;
          slot.vacantSeasons = 0;
          delete slot.vacancyReason;
          candidate.officeId = slotKey;
          const newLabel = `${pf.name}知${pf.type === '府' ? '府' : '州'}`;
          candidate.officeLabel = newLabel;
          openCareer(candidate, slotKey, newLabel, state.turn);
        }
        if (state.pendingVacancies) {
          state.pendingVacancies = state.pendingVacancies.filter((v) => v.officeId !== slotKey);
        }
        mem.resolutionNote = `钦点${candidate.name}为${pf.name}知${pf.type === '府' ? '府' : '州'}，新附之地始有文官镇抚。武官一缺仍由枢密院铨选。`;
        addChronicle(state, '政事', `帝除${candidate.name}知${pf.name}，新附之地建官置守。`);
        state.toastMessage = `已除${candidate.name}知${pf.name}。`;
      }
    }
    mem.resolved = true;
    calculateAllFactionPowers(state);
    return state;
  } else if (mem.kind === 'new_territory_grace' && mem.newCountyId) {
    // 新附善后：玩家钦定休养年数；期内免税不入考课，国库供军饷俸禄口粮。
    const years = /^grace_([123])$/.exec(choiceId)?.[1] as '1' | '2' | '3' | undefined;
    const county = state.counties[mem.newCountyId];
    if (years && county && isNewTerritoryCounty(state, county)) {
      const graceYears = Number(years) as 1 | 2 | 3;
      mem.resolutionNote = applyNewTerritoryGrace(state, mem.newCountyId, graceYears);
      addChronicle(state, '政事', mem.resolutionNote, true);
      state.toastMessage = `新附之地善后已定：休养生息${years}年。`;
    } else {
      mem.resolutionNote = '所奏善后之年数与折上候选不符，未予施行。';
      state.toastMessage = mem.resolutionNote;
    }
    mem.resolved = true;
    return state;
  } else if (mem.kind === 'court_event' && (mem.eventTemplateId ?? '').startsWith('keju_fraud_')) {
    // 科场舞弊风闻折：复用严查/复试/掩盖处置链
    mem.resolved = true;
    const libu = state.centralOffices.libu_rites.holderId ? state.officials[state.centralOffices.libu_rites.holderId] : undefined;
    if (choiceId === 'investigate') {
      const corrupt = libu && (libu.corruption >= 45 || libu.faction === 'shijia');
      if (corrupt) {
        state.factions.shijia.favor = clamp(state.factions.shijia.favor - 4, 0, 100);
        state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor - 3, 0, 100);
        state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 5, 0, 100);
        mem.resolutionNote = '朱批：严查科场，果有考官通关节，下法司按问。寒门称快，世家怨望。';
      } else {
        state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 3, 0, 100);
        mem.resolutionNote = '朱批：严查科场，按验无实，科场清白，士林安心。';
      }
    } else if (choiceId === 'reexam') {
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 4, 0, 100);
      state.factions.shijia.favor = clamp(state.factions.shijia.favor - 2, 0, 100);
      mem.resolutionNote = '朱批：命复试登第诸名，黜落关节者，寒门得进。';
    } else {
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 6, 0, 100);
      state.rebellionPressure = clamp(state.rebellionPressure + 2, 0, 100);
      mem.resolutionNote = '朱批：风闻无据，勒令有司不必滋扰。士林窃议，清流怨望。';
    }
  } else if (mem.kind === 'crisis_event') {
    // 异族跨季围城急折三途（费用已在上方通用扣除）
    if ((mem.eventTemplateId ?? '').startsWith('siege:')) {
      const siegeId = (mem.eventTemplateId ?? '').slice('siege:'.length);
      mem.resolutionNote = resolveSiegeChoice(state, siegeId, choiceId);
      mem.resolved = true;
      state.toastMessage = mem.resolutionNote;
      return state;
    }
    // 西戎夺隘急折三途（费用已在上方通用扣除）
    if (mem.eventTemplateId === 'pass_lost') {
      mem.resolutionNote = resolvePassDefenseChoice(state, choiceId);
      mem.resolved = true;
      state.toastMessage = mem.resolutionNote;
      return state;
    }
    // 玄朔关失守急折三途（费用已在上方通用扣除）
    if (mem.eventTemplateId === 'wall_pass_lost') {
      mem.resolutionNote = resolveWallDefenseChoice(state, choiceId);
      mem.resolved = true;
      state.toastMessage = mem.resolutionNote;
      return state;
    }
    // A2：京兆围城急折三途（费用已在上方通用扣除）
    if (mem.eventTemplateId === 'capital_siege') {
      const fid = (mem.zoneId as FrontierFactionId | undefined) ?? 'beidi';
      mem.resolutionNote = resolveCapitalSiegeChoice(state, choiceId, fid);
      mem.resolved = true;
      state.toastMessage = mem.resolutionNote;
      return state;
    }
    // V1.2：贪腐核查链裁决
    if ((mem.eventTemplateId ?? '').startsWith('corruption_chain:')) {
      const chainId = (mem.eventTemplateId ?? '').split(':')[1];
      const chain = state.corruptionChains.find((c) => c.id === chainId);
      if (chain) {
        const dispositionMap: Record<string, string> = {
          imprison: '下狱追赃', demote: '夺俸贬官', shelve: '搁置不办',
          rebuke: '斥责御史', warn: '告诫双方', uphold: '维护御史继续查',
          transfer: '明升暗降调离', monitor: '放置长期监视', close: '结案不问',
        };
        const disposition = dispositionMap[choiceId] ?? ' archived';
        const secondary = closeCorruptionChain(state, chain, disposition, rng);
        const targetOff = state.officials[chain.targetOfficialId];
        if (choiceId === 'imprison' && targetOff) {
          targetOff.status = 'imprisoned';
          state.treasury += rng.int(2000, 5000);
          state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 5, 0, 100);
        } else if (choiceId === 'demote' && targetOff) {
          targetOff.status = 'demoted';
          state.behaviorTags.屡兴大狱 += 1;
        } else if (choiceId === 'uphold' && targetOff) {
          targetOff.loyalty = clamp(targetOff.loyalty - 15, 0, 100);
          targetOff.ambition = clamp(targetOff.ambition + 8, 0, 100);
        } else if (choiceId === 'transfer' && targetOff) {
          // 贪腐案明升暗降接真虚衔荣养；不合例则只清原职、留候补待复，名实相符
          const def = eligibleHonoraryRank(state, targetOff);
          const promoted = def ? promoteToHonoraryRank(state, targetOff.id, def.rank) : false;
          if (promoted && def) {
            mem.resolutionNote = `本案结案：明升暗降·授${def.rank}荣养，尊位夺权、党羽仍在。`;
          } else {
            if (targetOff.officeId && targetOff.officeId in state.centralOffices) {
              state.centralOffices[targetOff.officeId as CentralOfficeId].holderId = null;
            } else if (targetOff.officeId && state.localOffices[targetOff.officeId]) {
              state.localOffices[targetOff.officeId].holderId = null;
            }
            targetOff.officeId = null;
            targetOff.status = 'demoted';
            targetOff.officeLabel = '外放贬谪待复（无合例散官虚衔）';
            mem.resolutionNote = '本案结案：明升暗降未果，无合例虚衔，暂外放贬谪待复。';
          }
        } else if (choiceId === 'monitor' && targetOff) {
          // 放置长期监视做实——列入皇城司重点关注并当季起一条关注密档
          markUnderLongTermWatch(state, targetOff);
          mem.resolutionNote = `本案结案：放置长期监视，皇城司已布耳目、留待后查。`;
        }
        mem.resolved = true;
        // transfer/monitor 两处已在本分支写定口径，不再套默认结案文案
        if (choiceId !== 'transfer' && choiceId !== 'monitor') {
          mem.resolutionNote = `本案结案：${disposition}。${secondary ?? ''}`;
        }
        state.toastMessage = mem.resolutionNote;
        return state;
      }
    }
    if (choiceId.startsWith('brother_handover_to_prince:')) {
      // 钦点留京皇子接掌禁军——皇弟交权、皇子建官员身份（仅限殿前司）。
      const royalId = choiceId.slice('brother_handover_to_prince:'.length);
      const prince = eligibleGuardPrinces(state).find((r) => r.id === royalId);
      if (!prince) {
        mem.resolved = true;
        mem.resolutionNote = '所择皇子已就藩、圈禁或不在玉牒，此议作罢。';
        state.toastMessage = mem.resolutionNote;
        return state;
      }
      const brother = state.royals.find((r) => r.id === 'royal_brother');
      if (brother) brother.commandsGuards = false;
      if (state.centralOffices.dianqiansi.holderId === 'off_royal_brother') {
        state.centralOffices.dianqiansi.holderId = null;
        registerVacancy(state, 'dianqiansi', 'retirement');
      }
      if (state.officials.off_royal_brother) {
        state.officials.off_royal_brother.officeId = null;
        state.officials.off_royal_brother.status = 'retired';
        state.officials.off_royal_brother.officeLabel = '闲散亲王';
      }
      const inst = installGuardCommander(state, rng, prince.id);
      refreshPalaceSecurity(state);
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 8, 0, 100);
      state.factions.imperial.favor = clamp(state.factions.imperial.favor + 3, 0, 100);
      mem.resolutionNote = `皇弟交还虎符、转居闲散。${inst.note}宗室世掌禁军，外臣不得与闻。`;
      addChronicle(state, '宗室', `靖安亲王依制交还禁军，帝命留京皇子${prince.name}接掌殿前司，宗室礼法大安。`, true);
      state.toastMessage = mem.resolutionNote;
    } else if (choiceId === 'brother_handover') {
      const brother = state.royals.find((r) => r.id === 'royal_brother');
      if (brother) brother.commandsGuards = false;
      if (state.centralOffices.dianqiansi.holderId === 'off_royal_brother') {
        state.centralOffices.dianqiansi.holderId = null;
        registerVacancy(state, 'dianqiansi', 'retirement');
      }
      if (state.officials.off_royal_brother) {
        state.officials.off_royal_brother.officeId = null;
        state.officials.off_royal_brother.status = 'retired';
        state.officials.off_royal_brother.officeLabel = '闲散亲王';
      }
      // 按祖制依序安置：留京皇子 → 起复皇弟 → 远支宗室权署 → 宿卫太监暂署
      const inst = installGuardCommander(state, rng);
      refreshPalaceSecurity(state);
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 8, 0, 100);
      mem.resolutionNote = `皇弟遵制交还皇城禁军兵权、转居闲散。${inst.note}`;
      addChronicle(state, '宗室', `首皇子既已成年，靖安亲王交还皇城禁军兵权。${inst.note}`, true);
      state.toastMessage = mem.resolutionNote;
    } else if (choiceId === 'brother_keep') {
      if (eligibleGuardPrinces(state).length === 0) {
        // 皇子皆就藩或无皇子：宗室血亲续掌于制无违，不罚。
        const inst = installGuardCommander(state, rng);
        refreshPalaceSecurity(state);
        mem.resolutionNote = `皇子皆已就藩或无皇子，依祖制由宗室血亲续掌禁军。${inst.note}`;
        addChronicle(state, '宗室', `帝依祖制留宗室血亲掌皇城禁军，宗室礼法无违。`, true);
      } else {
        // 有留京皇子可承而强留皇弟：违祖制，清流弹劾、宫变隐患上升。
        state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 16, 0, 100);
        state.legacy.guardsLostControl = true;
        if (state.officials.off_royal_brother) {
          state.officials.off_royal_brother.ambition = clamp(state.officials.off_royal_brother.ambition + 22, 0, 100);
        }
        // 宗室共用六性格：强硬亲王掌禁军，异动风险更高
        const brother = state.royals.find((r) => r.id === 'royal_brother');
        const strongPrince = brother?.personality === 'strong';
        if (strongPrince) {
          state.rebellionPressure = clamp(state.rebellionPressure + 8, 0, 100);
          state.legacy.royalStrifeOccurred = true;
        }
        mem.resolutionNote = strongPrince
          ? '有留京皇子可承，帝特批性情强硬之皇弟续掌禁军，违祖制，清流集体弹劾，宫变隐患陡升！'
          : '有留京皇子可承，帝特批皇弟续掌禁军，违祖制，清流集体弹劾，宫变隐患陡升！';
        addChronicle(state, '宗室', strongPrince
          ? '首皇子既长，帝特批性情强硬之靖安亲王不交禁军兵权，清流弹章如雪，宫闱暗流汹涌，异动之患尤烈。'
          : '首皇子既长，帝特批皇弟不交禁军兵权，清流弹章如雪，宫闱暗流汹涌。', true);
      }
      state.toastMessage = mem.resolutionNote;
    } else if (choiceId === 'draft_nobles') {
      const used = collectUsedNames(state);
      for (let i = 0; i < 4; i++) {
        const nid = `off_draft_xg_${state.turn}_${i}`;
        state.officials[nid] = createOfficial(rng, nid, 'xungui', used, state.emperor.surname, {
          age: rng.int(22, 34),
          entryPath: '荫补',
          minMilitary: 68,
        });
      }
      state.factions.xungui.eventModifier += 10;
      state.factions.xungui.favor = clamp(state.factions.xungui.favor + 8, 0, 100);
      mem.resolutionNote = '恩荫补录四名勋贵将才入候选池，边防稍安。';
    } else if (choiceId === 'strip_seat' && mem.crisisFaction) {
      // 断然削夺：只罢可竞争要职，锁派职位任谁都同派，不进入削夺名单。
      const fid = mem.crisisFaction;
      const level = entrenchmentLevel(state, fid);
      const result = stripFactionPowerSeats(state, fid, level >= 2 ? 2 : 1);
      noteFactionGrudge(state, fid, 'suppress');
      noteCrisisStanceTrend(state, fid, 'suppress');
      const memoryNote = factionMemorySentence(state, fid);
      mem.resolutionNote = `断然削夺${FACTION_META[fid].name}：${result.note}${memoryNote ? `${memoryNote}` : ''}`;
    } else if (mem.crisisFaction && (choiceId === 'entrench_crackdown' || choiceId === 'entrench_concede' || choiceId === 'entrench_gamble')) {
      // 第5季质变折：三选一即时结算，不自动亡国；结算后连续越线计数重起一轮。
      const fid = mem.crisisFaction;
      const note = applyEntrenchmentCulmination(state, fid, choiceId);
      if (choiceId === 'entrench_concede') {
        noteFactionGrudge(state, fid, 'appease');
        noteCrisisStanceTrend(state, fid, 'concede');
      } else {
        noteFactionGrudge(state, fid, 'suppress');
        noteCrisisStanceTrend(state, fid, 'suppress');
      }
      calculateAllFactionPowers(state);
      const memoryNote = factionMemorySentence(state, fid);
      mem.resolutionNote = `${note}${memoryNote ? `${memoryNote}` : ''}`;
    } else if (choiceId === 'suppress_crisis' && mem.crisisFaction) {
      const fid = mem.crisisFaction;
      // 第3项：反弹倍率按处置前的姑息惯性计算；积怨埋点只写本派长期记忆字段
      const rebound = suppressFavorMultiplier(state, fid);
      state.factions[fid].eventModifier -= 20;
      state.factions[fid].favor = clamp(state.factions[fid].favor - Math.round(12 * rebound), 0, 100);
      noteFactionGrudge(state, fid, 'suppress');
      // 打压使该派士风转持重；只写倾向配额，不碰 power / favor / eventModifier
      noteCrisisStanceTrend(state, fid, 'suppress');
      const memoryNote = factionMemorySentence(state, fid);
      mem.resolutionNote = `强力裁抑${FACTION_META[fid].name}势焰，暂缓越线危机。${memoryNote ? `${memoryNote}` : ''}`;
    } else if (choiceId === 'concede_crisis' && mem.crisisFaction) {
      const fid = mem.crisisFaction;
      // 第3项：安抚收益按处置前的积怨折算，满格时减半
      const gain = appeaseFavorMultiplier(state, fid);
      state.factions[fid].favor = clamp(state.factions[fid].favor + Math.round(8 * gain), 0, 100);
      state.factions[fid].eventModifier -= 8;
      noteFactionGrudge(state, fid, 'appease');
      // 安抚使该派多有躁进之论；只写倾向配额
      noteCrisisStanceTrend(state, fid, 'concede');
      const memoryNote = factionMemorySentence(state, fid);
      mem.resolutionNote = `暂予让步安抚${FACTION_META[fid].name}，危机暂熄，然皇权威信略损。${memoryNote ? `${memoryNote}` : ''}`;
    } else {
      mem.resolutionNote = '已阅并批复处置。';
    }
    mem.resolved = true;
  } else if (mem.kind === 'tuntian_report' && mem.daoId) {
    // V1.2：屯田奏准——比例由朝廷裁定，即刻生效，扩田亩增秋税而损该道战力。
    // 改为「已施加比例锚点」净额换算——税基/隐田/仓储一律按 applied→target 的净差调整
    //   清丈、水利、自然垦辟等非屯田增益得以保留；减半/驳回按同一系数对称回退；士气增减同为 ±26×Δ。
    const dao = state.daos[mem.daoId];
    const proposed = dao?.tuntianProposed ?? 0.3;
    let ratio = proposed;
    if (choiceId === 'reduce') ratio = proposed / 2;
    else if (choiceId === 'raise') ratio = Math.min(0.6, proposed + 0.1);
    else if (choiceId === 'reject') ratio = 0;
    if (dao) {
      // 屯田折与廷议事件共用同一净额真相源。
      const { nextRatio, deltaRatio } = applyTuntianDelta(state, dao, ratio);
      mem.resolutionNote = choiceId === 'reject'
        ? `驳回${dao.name}屯田之请，已垦田亩与仓储按净额复归，本道仍以战备为先。`
        : deltaRatio < 0
          ? `裁减${dao.name}屯田至 ${Math.round(nextRatio * 100)}%：田亩税基与仓储按净额回退，士气渐复。`
          : `奏准${dao.name}镇军屯田 ${Math.round(nextRatio * 100)}%：田亩税基已扩，本道战力与士气相应下降。`;
    } else {
      mem.resolutionNote = '该道已不存，屯田之议作罢。';
    }
    mem.resolved = true;
  } else if (mem.kind === 'tuntian_deploy') {
    // 镇军移屯实边——兵源道调兵、边道登记屯田兵，每季产粮、满期归还。
    const from = mem.deployFromDaoId ? state.daos[mem.deployFromDaoId] : undefined;
    const to = mem.deployToDaoId ? state.daos[mem.deployToDaoId] : undefined;
    mem.resolved = true;
    if (choiceId === 'reject' || !from || !to) {
      mem.resolutionNote = !from || !to
        ? '所议兵源或边道已不存，移屯作罢。'
        : '朱批：边境自为守御，暂不移屯。';
    } else {
      let troops = Math.max(0, mem.deployTroops ?? 0);
      if (choiceId === 'reduce') troops = Math.round(troops / 2);
      // 兵源须留足守备（至少 6000 人），且实际可调不超过其现额
      troops = clamp(troops, 0, Math.max(0, from.troops - 6000));
      if (troops <= 0) {
        mem.resolutionNote = `${from.name}镇军额不足守备，无可抽调，移屯作罢。`;
      } else {
        const seasons = clamp(mem.deploySeasons ?? 4, 1, 8);
        // 移屯兵口粮按边军实征口径补扣。
        // 屯田毛产仍按全额口粮的 0.6 估；移屯兵在边道实征口粮按 0.42 口径回扣
        // 台账只登记净入边仓之粮，避免"增产不如吃掉"的口径失真。
        const fullRation = Math.round(troops * 0.055 * ECONOMY_SCALE);
        const deployedRation = Math.round(fullRation * BORDER_LOCAL_COLLECT_RATIO);
        const grainPerSeason = Math.max(0, Math.round(troops * 0.055 * ECONOMY_SCALE * 0.6) - deployedRation);
        from.troops -= troops;
        from.armyMorale = clamp(from.armyMorale - 2, 12, 100);
        state.tuntianDeployments = [...(state.tuntianDeployments ?? []), {
          id: `deploy_${state.turn}_${from.id}_${to.id}`,
          fromDaoId: from.id,
          toDaoId: to.id,
          troops,
          startTurn: state.turn,
          endTurn: state.turn + seasons,
          seasons,
          grainPerSeason,
        }];
        addChronicle(state, '军务', `准${from.name}调镇军 ${troops.toLocaleString()} 人赴${to.name}屯田，${seasons}季后归还；边道每季可得净屯粮。`);
        mem.resolutionNote = `奏准${from.name}调镇军 ${troops.toLocaleString()} 人赴${to.name}屯田：本道可战之兵减少，${to.name}每季净增屯粮约 ${grainPerSeason.toLocaleString()} 石（已按边军实征口径扣除移屯兵口粮），${seasons}季后归还。`;
      }
    }
    state.toastMessage = mem.resolutionNote;
    return state;
  } else if (mem.kind === 'lazy_governance') {
    // 怠政弹劾的处置：引咎即断廷议（皇权稍复、清流满意）/ 下诏自辩（皇权不复）
    if (choiceId === 'accept') {
      state.imperialAuthority = clamp((state.imperialAuthority ?? 50) + 4, 0, 100);
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 4, 0, 100);
      state.debateNeglectTurns = 0;
      mem.resolutionNote = '帝引咎，即刻裁决积议，御史退，清流称是，皇威稍复。';
    } else {
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 5, 0, 100);
      mem.resolutionNote = '帝下诏自辩，言官沉默而心不服，皇威未复。';
    }
    mem.resolved = true;
    addChronicle(state, '政事', mem.resolutionNote, true);
    state.toastMessage = mem.resolutionNote;
  } else if (mem.kind === 'court_event' && (mem.eventTemplateId ?? '').startsWith('summon_followup_')) {
    // 紫宸殿召对密参折：遣使覆核 / 下旨催办 / 留中备案（内廷独断，不经外朝）
    const tpl = (mem.eventTemplateId ?? '').split(':')[1] ?? '';
    const speaker = mem.senderName;
    if (choiceId === 'investigate') {
      if (state.intelligence) {
        state.intelligence.surveillanceLog = state.intelligence.surveillanceLog ?? [];
        state.intelligence.surveillanceLog.push({
          turn: state.turn,
          target: speaker,
          text: `奉旨覆核紫宸殿召对密参（${tpl}）：${mem.body}`,
          category: 'capital_official',
          refKeys: [speaker].filter(Boolean),
          intelLevel: 2,
        });
        state.intelligence.surveillanceLog = state.intelligence.surveillanceLog.slice(-60);
      }
      addChronicle(state, '政事', `帝从紫宸殿密参，命御史台按验${speaker}所奏${tpl}事。`, false);
      mem.resolutionNote = `已命御史台按验此事，卷宗在案。`;
    } else if (choiceId === 'urge') {
      state.nationalMorale = clamp((state.nationalMorale ?? 60) - 2, 0, 100);
      state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor - 1, 0, 100);
      addChronicle(state, '政事', `帝下旨催办${speaker}所奏${tpl}事，有司限期办结，民间稍觉催科之急。`, false);
      mem.resolutionNote = `已下旨催办，责令有司限期奏报。`;
    } else {
      mem.resolutionNote = `密参留中备案，卷宗存查，暂不处置。`;
    }
    mem.resolved = true;
    state.toastMessage = mem.resolutionNote;
  } else if (mem.kind === 'court_event' && (mem.eventTemplateId ?? '').startsWith('audit_followup_')) {
    // 澄闻殿问对陈情折：遣使覆核 / 下旨催办 / 留中备案
    const tpl = (mem.eventTemplateId ?? '').split(':')[1] ?? '';
    const countyId = mem.countyId;
    const daoId = mem.daoId;
    if (choiceId === 'investigate') {
      if (tpl === 'personnel') {
        // 方案二：臧否同僚折按被评同僚立案核查（御史明察，下季回报）
        // 使选项文案、核查事务、好感结算三者一致，不立案、不加好感。
        const target = mem.peerTargetOfficialId ? state.officials[mem.peerTargetOfficialId] : undefined;
        if (target && target.status === 'active') {
          state.investigations.unshift({
            id: `inv_peer_${state.turn}_${target.id}`,
            type: 'yushi',
            targetKind: 'official',
            title: `澄闻殿问对覆核·${target.name}`,
            targetOfficialId: target.id,
            daoId: mem.daoId,
            startedTurn: state.turn,
            dueTurn: state.turn + 1,
            silverSpent: 0,
            status: 'in_progress',
          });
          mem.resolutionNote = `已命御史按验${target.name}，下季回报，卷宗在案。`;
        } else {
          mem.resolutionNote = `已命吏部将${mem.peerTargetName ?? '所评同僚'}记名考察，以俟黜陟。`;
        }
      } else if (countyId && state.counties[countyId]) {
        // 县官劣迹：直接立案（御史明察，下季回报），不调用会 clone 状态的 dispatchCountyInvestigation
        const c = state.counties[countyId];
        c.underInvestigation = true;
        state.investigations.unshift({
          id: `inv_audit_${state.turn}_${countyId}`,
          type: 'yushi',
          targetKind: 'county_incumbent',
          title: `澄闻殿问对覆核·${c.name}`,
          daoId: c.daoId as DaoId,
          countyId: c.id,
          startedTurn: state.turn,
          dueTurn: state.turn + 1,
          silverSpent: 0,
          status: 'in_progress',
        });
        mem.resolutionNote = `已遣巡按御史赴${c.name}覆核，下季回报。`;
      } else if (daoId && state.daos[daoId]) {
        // 道级（含边情）：立案御史台按验，下季据本道实况回报，使「按验」名副其实。
        // 一并留痕卷宗，供决策界面查考；不消费主 RNG、不改旧档结构。
        const dao = state.daos[daoId];
        state.investigations.unshift({
          id: `inv_audit_dao_${state.turn}_${daoId}`,
          type: 'yushi',
          targetKind: 'dao_border',
          title: `澄闻殿问对覆核·${dao.name}`,
          daoId,
          startedTurn: state.turn,
          dueTurn: state.turn + 1,
          silverSpent: 0,
          status: 'in_progress',
        });
        if (state.intelligence) {
          state.intelligence.surveillanceLog = state.intelligence.surveillanceLog ?? [];
          state.intelligence.surveillanceLog.push({
            turn: state.turn,
            target: mem.senderName,
            text: `御史台已奉旨立案按验${mem.title.replace(/^澄闻殿问对陈情·/, '')}：${mem.body}`,
            category: 'capital_official',
            refKeys: [daoId ? `dao:${daoId}` : '', mem.senderName].filter(Boolean),
            intelLevel: 2,
          });
        }
        mem.resolutionNote = `已命御史台立案按验${dao.name}所奏，下季回报边备虚实，卷宗在案。`;
      } else {
        mem.resolutionNote = '已命有司覆核此事。';
      }
      addChronicle(state, '政事', mem.resolutionNote, false);
    } else if (choiceId === 'urge') {
      if (countyId && state.counties[countyId]) {
        const c = state.counties[countyId];
        c.morale = clamp((c.morale ?? 60) - 3, 0, 100);
        if (tpl === 'arrears') c.taxArrears = Math.max(0, (c.taxArrears ?? 0) - 400);
        if (tpl === 'bandits') c.security = clamp((c.security ?? 60) + 4, 0, 100);
      } else if (daoId && state.daos[daoId]) {
        if (tpl === 'border') state.daos[daoId].armyMorale = clamp((state.daos[daoId].armyMorale ?? 60) + 4, 0, 100);
        else state.daos[daoId].fortification = clamp((state.daos[daoId].fortification ?? 60) + 2, 0, 100);
      }
      state.factions.xungui.favor = clamp(state.factions.xungui.favor + 1, 0, 100);
      mem.resolutionNote = '已下旨责令有司限期办结，民力稍扰而政务得催。';
    } else {
      mem.resolutionNote = '留中备案：所奏已入卷宗，暂不处置。';
    }
    mem.resolved = true;
    state.toastMessage = mem.resolutionNote;
    recomputeNationalStats(state);
  } else if (mem.kind === 'court_event') {
    // V1.2：外交事件走独立裁决管道
    const isDiplomacy =
      (mem.eventTemplateId ?? '').startsWith('diplomacy_') ||
      mem.title.includes('背盟') || mem.title.includes('朝贡') || mem.title.includes('请婚') ||
      mem.title.includes('内讧') || mem.title.includes('逃人') || mem.title.includes('城邦') ||
      mem.title.includes('单于继位');
    if (isDiplomacy) {
      const dipRes = resolveDiplomaticEvent(state, mem, choiceId, rng);
      tagDiplomacyBehavior(state, choiceId);
      mem.resolved = true;
      mem.resolutionNote = dipRes.note || '邦交事务已裁处。';
      if (dipRes.chronicle) {
        addChronicle(state, '外交', dipRes.chronicle, true);
        // 第7项① compelled：危急求和（背盟入侵时的 appease 选项）
        if (dipRes.chronicle.includes('求和')) tagRecentChronicle(state, 'compelled', '求和');
      }
      state.toastMessage = mem.resolutionNote;
    } else {
      const res = resolveCourtEventMemorial(state, mem, choiceId, rng);
      if (res) {
        // 中旨违制黑账按结果计——仅受挫（bad）记一次；成功/平妥不记
        // 但发令时的好感代价与朝中观望照旧保留，门下封驳的制度约束不因此落空。
        if (choice.requiresEdictBypass && res.tier === 'bad') {
          state.emperor.bypassedShizhongCount = (state.emperor.bypassedShizhongCount ?? 0) + 1;
          // 第7项①：中旨偾事留失策史笔（与违制黑账同源，同为叙事标签、不叠分）
          addTaggedChronicle(state, '政事', `中旨裁处《${mem.title}》失当，门下封驳之制果非虚设。`, 'indiscretion');
        }
        if (res.chronicle) {
          addChronicle(state, res.category, res.chronicle, Boolean(res.notable));
        }
        state.toastMessage = mem.resolutionNote ?? '已批复朝政议事折。';
      } else {
        mem.resolved = true;
        mem.resolutionNote = '朱批“知道了”，归档备查。';
      }
    }
    recomputeNationalStats(state);
  } else if (mem.kind === 'imperial_disobedience' && mem.defiantOfficialId) {
    // 恕不奉诏裁决：强令执行 vs 收回成命
    const off = state.officials[mem.defiantOfficialId];
    const fac = mem.senderFaction;
    if (choiceId === 'force_execute') {
      // 强令执行：该官声望/好感暴跌，同派好感下降，后续更易弹劾；累计强压达阈值提升致仕概率
      if (off) {
        off.prestige = clamp(off.prestige - 18, 0, 100);
        off.loyalty = clamp(off.loyalty - 28, 0, 100);
        recordConduct(state, off.id, '抗旨', `帝强令施行「${mem.defiedOrder ?? mem.title}」，${off.name}怼而奉诏，心实怨望。`);
      }
      state.factions[fac].favor = clamp(state.factions[fac].favor - 12, 0, 100);
      state.factions[fac].eventModifier += 8; // 日后更易发起弹劾
      if (!state.coercionPressure) state.coercionPressure = {};
      state.coercionPressure[mem.defiantOfficialId] = (state.coercionPressure[mem.defiantOfficialId] ?? 0) + 1;
      mem.resolved = true;
      mem.resolutionNote = `朱批"强令"：${off?.name ?? '抗旨之臣'}黾勉奉诏，然声望大损、心生怨望，${FACTION_META[fac].name}日后弹劾更频。`;
      addChronicle(state, '人事', `帝强压${off?.name ?? '强硬之臣'}奉诏，言官侧目，${FACTION_META[fac].name}怨望深矣。`, true);
      state.toastMessage = mem.resolutionNote;
    } else if (choiceId === 'withdraw_order') {
      // 收回成命：该官声望上升、同派小涨，君主威望小幅下降
      if (off) {
        off.prestige = clamp(off.prestige + 8, 0, 100);
        off.loyalty = clamp(off.loyalty + 4, 0, 100);
        recordConduct(state, off.id, '抗旨', `帝纳${off.name}之谏，收回「${mem.defiedOrder ?? mem.title}」成命。`);
      }
      state.factions[fac].favor = clamp(state.factions[fac].favor + 4, 0, 100);
      state.imperialAuthority = clamp((state.imperialAuthority ?? 50) - 3, 0, 100);
      mem.resolved = true;
      mem.resolutionNote = `朱批"收回成命"：${off?.name ?? '抗旨之臣'}声望稍起，${FACTION_META[fac].name}称颂圣德，然天子威望略损。`;
      addChronicle(state, '人事', `帝从强臣之谏，封还之诏卒不行，时论多称主圣臣直。`);
      state.toastMessage = mem.resolutionNote;
    } else {
      mem.resolved = true;
      mem.resolutionNote = '朱批"知道了"，抗旨疏留中。';
    }
  } else if (mem.kind === 'sinecure_recall') {
    // 鼎甲外放特旨起复：回候选池而非直接授官，一生一次；驳回即终老县佐
    const candidates = mem.sinecureRecallCandidates ?? [];
    if (choiceId.startsWith('recall:')) {
      const targetId = choiceId.slice('recall:'.length);
      const off = state.officials[targetId];
      if (!off || off.status !== 'sinecure' || off.kejuTier !== '一甲' || off.sinecureRecallUsed) {
        mem.resolved = true;
        mem.resolutionNote = '此员已不在外放名册，起复之议作罢。';
        state.toastMessage = mem.resolutionNote;
      } else if (!paySilver(state, 400 * ECONOMY_SCALE, '特旨起复鼎甲')) {
        return state;
      } else {
        off.status = 'reserve';
        off.sinecureRecallUsed = true;
        off.officeLabel = '候选待缺';
        off.hanlinWaiting = false;
        delete off.sinecureCountyId;
        Object.values(state.counties).forEach((c) => {
          if (c.sinecureAssignees) c.sinecureAssignees = c.sinecureAssignees.filter((a) => a.id !== targetId);
        });
        if (!state.talentPool) state.talentPool = [];
        state.talentPool.push({
          id: off.id, name: off.name, faction: off.faction, source: '科举进士',
          inHanlinWaiting: false, kejuTier: off.kejuTier, entryYear: state.year,
          personality: off.personality, familyNote: off.familyNote,
        });
        state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 3, 0, 100);
        mem.resolved = true;
        mem.resolutionNote = `朱批"准"：特旨起复${off.name}，发回候选池听铨，一生只此一次。`;
        addChronicle(state, '人事', `帝念鼎甲久沉，特旨起复${off.name}还朝候铨，清流称善。`);
        state.toastMessage = `已起复${off.name}回候选池，须另简实职。`;
      }
    } else if (choiceId === 'no') {
      candidates.forEach((p) => {
        const off = state.officials[p.id];
        if (off?.status === 'sinecure') off.sinecureRecallUsed = true;
      });
      mem.resolved = true;
      mem.resolutionNote = '朱批"仍留外县"：所议诸员终老县佐，此后不复起复。';
      addChronicle(state, '人事', `鼎甲起复之议作罢，外放诸员仍留县佐。`);
      state.toastMessage = mem.resolutionNote;
    }
  } else if (mem.kind === 'dali_review') {
    // 大理寺覆核：追雪已死之人，减冤狱计数、安民心；维持则皇权稍张而清流失望。
    const targetId = mem.targetOfficialId;
    const off = targetId ? state.officials[targetId] : undefined;
    const who = off?.name ?? '故臣';
    if (choiceId === 'redress') {
      state.emperor.unjustExecutions = Math.max(0, (state.emperor.unjustExecutions ?? 0) - 0.5);
      state.nationalMorale = clamp(state.nationalMorale + 2, 0, 100);
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 3, 0, 100);
      mem.resolved = true;
      mem.resolutionNote = `朱批"准"：下诏追雪${who}，复其名籍、恤其遗孤，冤狱之记稍减。`;
      addChronicle(state, '人事', `帝从大理寺覆核，诏雪${who}之冤，复其名籍，清流称善。`);
      state.toastMessage = `已追雪${who}，冤狱之记稍减。`;
    } else if (choiceId === 'uphold') {
      state.imperialAuthority = clamp((state.imperialAuthority ?? 50) + 1, 0, 100);
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 2, 0, 100);
      mem.resolved = true;
      mem.resolutionNote = `朱批"仍"：明谕${who}罪状昭然、情法相符，维持原判，史笔仍以冤狱记。`;
      addChronicle(state, '人事', `帝不从大理寺覆核，明谕${who}罪状以安众心，言官侧目。`);
      state.toastMessage = `维持原判，冤狱之记不改。`;
    }
  } else if (mem.kind === 'eunuch_supplement' && mem.eunuchCandidates) {
    // 内廷选补：朱批准奏后候选入内廷候补名录，派生 RNG 零主漂移
    if (choiceId === 'approve') {
      const created = approveEunuchSupplement(state, mem.eunuchCandidates);
      mem.resolved = true;
      mem.resolutionNote = `朱批"准"：${created.map((o) => o.name).join('、')}入内廷候补，听紫宸殿简授。`;
      addChronicle(state, '人事', `内廷候补不足，选补${created.length}人入侍，宫禁传旨有备。`);
      state.toastMessage = `已选补 ${created.length} 名内廷候补。`;
    } else {
      mem.resolved = true;
      mem.resolutionNote = '朱批"驳"：内廷选补暂缓，候补缺额仍待他日。';
      addChronicle(state, '人事', '帝驳内廷选补之请，宫禁缺人仍悬。');
      state.toastMessage = mem.resolutionNote;
    }
  } else if (mem.kind === 'nanyin_petition' && mem.yinCandidate && mem.yinPatronId) {
    // 难荫：为国事殉国或任上正三品以上病故者特旨荫一名成年未仕子弟，不受恩荫名额上限；
    // 造人走派生 RNG，零主 RNG 漂移。
    const patron = state.officials[mem.yinPatronId];
    const cand = mem.yinCandidate;
    if (choiceId === 'approve') {
      const nanyinRng = new SeededRng((state.rngSeed ^ 0x4e414e59 ^ state.turn) | 0);
      const id = cand.id;
      const yinOff = createOfficial(nanyinRng, id, cand.faction, collectUsedNames(state), state.emperor.surname, {
        overrideName: cand.name,
        entryPath: '荫补',
        age: cand.age,
        minAdmin: cand.admin,
        minMilitary: cand.military,
      });
      attachToPatronFamily(state, yinOff, mem.yinPatronId, mem.yinFamilyNote);
      if (cand.yinOffspringId) {
        const rec = (state.offspring ?? []).find((o) => o.id === cand.yinOffspringId);
        if (rec) rec.admittedOfficialId = yinOff.id;
      }
      const academy = mem.nanyinAcademy ?? yinAcademyForStats(cand.admin, cand.military);
      settleYinEntrant(state, yinOff, cand, '难荫', {
        patronOfficialId: mem.yinPatronId, familyNote: mem.yinFamilyNote,
      });
      state.factions[cand.faction].favor = clamp(state.factions[cand.faction].favor + 4, 0, 100);
      mem.resolved = true;
      mem.resolutionNote = `朱批"准"：特荫${cand.name}（${mem.nanyinFallenName ?? patron?.name ?? '故臣'}之后）入${academy}，视同科举三甲教习，不占恩荫名额。`;
      addChronicle(state, '人事', `难荫${mem.nanyinFallenName ?? patron?.name ?? '故臣'}子弟${cand.name}入仕，送入${academy}教习，履历记"难荫出身"。`);
      state.toastMessage = `已准难荫：${cand.name}入${academy}教习。`;
    } else if (choiceId === 'reject') {
      state.factions[patron?.faction ?? cand.faction].favor = clamp(state.factions[patron?.faction ?? cand.faction].favor - 4, 0, 100);
      mem.resolved = true;
      mem.resolutionNote = `朱批"驳"：难荫之请不准。`;
      addChronicle(state, '人事', `帝驳${mem.nanyinFallenName ?? patron?.name ?? '故臣'}子弟难荫之请，其家怨望。`);
      state.toastMessage = mem.resolutionNote;
    }
  } else if (mem.kind === 'yin_petition' && mem.yinCandidate && mem.yinPatronId) {
    const patron = state.officials[mem.yinPatronId];
    const cand = mem.yinCandidate;
    if (choiceId === 'approve') {
      // 准奏：登记名额消耗，子弟入仕（恩荫起家授府州属官/县尉），派系继承父祖
      const ledger = state.yinLedger?.find((r) => r.officialId === mem.yinPatronId);
      if (ledger) {
        ledger.usedThisYear += 1;
        ledger.lifetimeUsed += 1;
      }
      const id = cand.id;
      const yinOff = createOfficial(rng, id, cand.faction, collectUsedNames(state), state.emperor.surname, {
        overrideName: cand.name,
        entryPath: '荫补',
        age: cand.age,
        minAdmin: cand.admin,
        minMilitary: cand.military,
      });
      attachToPatronFamily(state, yinOff, mem.yinPatronId, mem.yinFamilyNote);
      // 恩荫折若为真实成年子嗣，结转名册 admittedOfficialId，避免其再以未仕身份应举/重复荫补
      if (cand.yinOffspringId) {
        const rec = (state.offspring ?? []).find((o) => o.id === cand.yinOffspringId);
        if (rec) rec.admittedOfficialId = yinOff.id;
      }
      const academy = yinAcademyForStats(cand.admin, cand.military);
      settleYinEntrant(state, yinOff, cand, '恩荫', {
        patronOfficialId: mem.yinPatronId, familyNote: mem.yinFamilyNote,
      });
      state.factions[patron?.faction ?? cand.faction].favor = clamp(state.factions[patron?.faction ?? cand.faction].favor + 4, 0, 100);
      // 荫子承袭父祖派系，不另生风波折。
      mem.resolved = true;
      mem.resolutionNote = `朱批"准"：${cand.name}以恩荫入仕，量才送入${academy}，视同科举三甲教习，散馆后候缺补授。${mem.yinQuotaNote ?? ''}`;
      addChronicle(state, '人事', `恩荫${patron?.name ?? '某臣'}子弟${cand.name}入仕，出${FACTION_META[cand.faction].name}之门，送入${academy}教习，履历记"恩荫出身"。`);
      state.toastMessage = `已准恩荫：${cand.name}入${academy}教习，归属${FACTION_META[cand.faction].name}。`;
    } else if (choiceId === 'reject') {
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 4, 0, 100);
      state.factions[patron?.faction ?? 'shijia'].favor = clamp(state.factions[patron?.faction ?? 'shijia'].favor - 6, 0, 100);
      mem.resolved = true;
      mem.resolutionNote = `朱批"驳"：所请不准。清议称快，${patron?.name ?? '请荫之臣'}及其同派记怨。`;
      addChronicle(state, '人事', `帝驳回${patron?.name ?? '某臣'}恩荫之请，清流称善，门第怨望。`);
      state.toastMessage = mem.resolutionNote;
    } else if (choiceId === 'yushi_check' || choiceId === 'zhongshi_check') {
      const isZhongshi = choiceId === 'zhongshi_check';
      mem.resolved = true;
      // 家风核查：若查出劣迹则改报查核结果折；否则直接回报清白
      const foundVice = cand.corruption >= 45 || rng.chance(0.28);
      // 贪腐/才具属信息黑箱，只给定性档，不露内部数值
      const graftNote = cand.corruption >= 70 ? '贪墨昭著' : cand.corruption >= 50 ? '颇有贪墨之嫌' : cand.corruption >= 35 ? '小有贪心' : '操守尚可';
      const yinReportText = foundVice
        ? `中使密查${cand.name}家风：坊间颇有宴饮无度、私取财货之议，${graftNote}。`
        : `中使密查${cand.name}家风：门风清谨，子弟${cand.reputationNote}，尚堪驱策。`;
      state.memorials.unshift({
        id: `mem_yin_inv_${state.turn}_${mem.yinPatronId}`,
        turn: state.turn,
        kind: 'yin_investigation',
        title: `${isZhongshi ? '中使密查' : '御史明查'}${cand.name}家风回报`,
        senderName: isZhongshi ? '巡察中使' : '巡按御史',
        senderOffice: isZhongshi ? '入内内侍省' : '御史台',
        senderFaction: isZhongshi ? 'eunuch' : 'qingliu',
        body: foundVice
          ? `臣奉旨查${patron?.name ?? '某臣'}所荫${cand.name}家风：得其${cand.reputationNote}，坊间颇有${rng.pick(['宴饮无度', '私取财货', '结交非人', '怠惰学业'])}之议，才具${getQualitativeStat(cand.admin, 2)}、${graftNote}。若授以官，恐贻后患。伏乞圣裁。`
          : `臣奉旨查${patron?.name ?? '某臣'}所荫${cand.name}家风：门风清谨，子弟${cand.reputationNote}，尚堪驱策。伏乞圣裁。`,
        resolved: false,
        choices: [
          { id: 'approve_after_check', label: '核查无误，准其入仕', costEnergy: 1, hint: foundVice ? '虽有劣迹仍强授，后患自担' : '名实相副，稳妥授官', style: foundVice ? 'danger' : 'primary' },
          { id: 'reject_after_check', label: '因其家风驳回', costEnergy: 1, hint: '杜渐防微，请荫之家怨望', style: 'secondary' },
        ],
        yinPatronId: mem.yinPatronId,
        yinCandidate: cand,
        yinFamilyNote: mem.yinFamilyNote,
        yinQuotaNote: mem.yinQuotaNote,
        yinStanceFaction: mem.yinStanceFaction,
        yinInvestigated: true,
      });
      if (isZhongshi) {
        chargeZhongshiEunuchPower(state, foundVice);
        noteZhongshiDossier(state, {
          target: cand.name,
          text: yinReportText,
          refKeys: [`candidate:${cand.id}`, `official:${mem.yinPatronId}`],
        });
      }
      mem.resolutionNote = withShortageNote(`已遣${isZhongshi ? '中使' : '御史'}查${cand.name}家风，回报另折呈上。`);
      state.toastMessage = mem.resolutionNote;
    }
  } else if (mem.kind === 'yin_investigation' && mem.yinCandidate && mem.yinPatronId) {
    // 恩荫家风核查后定准驳
    const patron = state.officials[mem.yinPatronId];
    const cand = mem.yinCandidate;
    if (choiceId === 'approve_after_check') {
      const ledger = state.yinLedger?.find((r) => r.officialId === mem.yinPatronId);
      if (ledger) { ledger.usedThisYear += 1; ledger.lifetimeUsed += 1; }
      const id = cand.id;
      const yinOff = createOfficial(rng, id, cand.faction, collectUsedNames(state), state.emperor.surname, {
        overrideName: cand.name, entryPath: '荫补', age: cand.age, minAdmin: cand.admin, minMilitary: cand.military,
      });
      attachToPatronFamily(state, yinOff, mem.yinPatronId, mem.yinFamilyNote);
      // 恩荫折若为真实成年子嗣，结转名册 admittedOfficialId，避免其再以未仕身份应举/重复荫补
      if (cand.yinOffspringId) {
        const rec = (state.offspring ?? []).find((o) => o.id === cand.yinOffspringId);
        if (rec) rec.admittedOfficialId = yinOff.id;
      }
      const academy = yinAcademyForStats(cand.admin, cand.military);
      settleYinEntrant(state, yinOff, cand, '恩荫', {
        patronOfficialId: mem.yinPatronId, familyNote: mem.yinFamilyNote,
      });
      mem.resolved = true;
      mem.resolutionNote = `朱批"准"：核查后仍授${cand.name}官，以恩荫入仕，送入${academy}教习，视同科举三甲。`;
      state.factions[patron?.faction ?? 'shijia'].favor = clamp(state.factions[patron?.faction ?? 'shijia'].favor + 3, 0, 100);
      addChronicle(state, '人事', `帝核${cand.name}家风后仍准恩荫入仕，送入${academy}教习，履历记"恩荫出身"。`);
      state.toastMessage = mem.resolutionNote;
    } else {
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 3, 0, 100);
      state.factions[patron?.faction ?? 'shijia'].favor = clamp(state.factions[patron?.faction ?? 'shijia'].favor - 5, 0, 100);
      mem.resolved = true;
      mem.resolutionNote = `朱批"驳"：${cand.name}家风有瑕疵，恩荫之请不准。`;
      state.toastMessage = mem.resolutionNote;
    }
  } else if (mem.kind === 'central_nomination_request') {
    // 中枢阙奏请廷推折（甲方案）：点折开朝班廷推（豁免额度、只出合例）／无合例先权署占任／暂缓下季再奏
    if (choiceId === 'central_defer') {
      mem.resolved = true;
      mem.resolutionNote = '朱批：暂缓，诸阙仍悬，下季合并再奏。';
      state.toastMessage = '中枢阙奏请暂缓：下季合并再奏，无冷却。';
    } else if (choiceId.startsWith('central_tuitui:')) {
      const officeId = choiceId.slice('central_tuitui:'.length);
      const label = getOfficeMeta(officeId, state).label;
      // 同一阙廷推已开且未决时不重复排入待议队列
      const debateOpen = [state.courtDebate, ...(state.pendingDebates ?? [])]
        .some((d) => d && !d.resolved && d.nomination?.officeId === officeId);
      if (debateOpen) {
        state.toastMessage = `${label}廷推已开，俟朝班议定夺。`;
      } else {
      const res = conveneActiveDebate(state, 'act_01', {
        officeId,
        officeLabel: label,
        reason: '官职出缺',
      }, undefined, { exemptQuota: true, strictEligibleOnly: true });
      state.toastMessage = res.note;
      if (res.ok) {
        addChronicle(state, '人事', `诏开廷推${label}补缺：${res.note}`, true);
      }
      }
    } else if (choiceId.startsWith('central_acting:') && mem.centralChoices?.[choiceId]) {
      const pick = mem.centralChoices[choiceId];
      const cand = state.officials[pick.candidateId];
      if (!cand) {
        state.toastMessage = '所拟权署之人已不在候补之列，此议作罢。';
      } else if (state.centralOffices[pick.officeId as CentralOfficeId]?.holderId) {
        state.toastMessage = '此阙已有人选，此议作罢。';
        pruneCentralNominationMemorial(state, pick.officeId);
      } else {
        const before = cloneState(state);
        const appointed = appointToOffice(before, pick.officeId, pick.candidateId, false, true, true, false);
        const landed = appointed.officials[pick.candidateId]?.officeId === pick.officeId;
        Object.assign(state, appointed);
        if (!landed) {
          state.toastMessage = appointed.toastMessage ?? '所拟之人未合此职铨选之制，可另择。';
        } else {
          const chain = planVacancyBackfillChain(before, pick.officeId, pick.candidateId);
          const chainNotes: string[] = [];
          for (const step of chain) {
            const r = appointToOffice(state, step.officeId, step.candidateId, false, false, false, false);
            Object.assign(state, r);
            if (state.officials[step.candidateId]?.officeId === step.officeId) {
              chainNotes.push(`${step.candidateName}补${getOfficeMeta(step.officeId, state).label}`);
            }
          }
          const label = getOfficeMeta(pick.officeId, state).label;
          const note = `朱批“依奏”：暂以${cand.name}权署${label}，俟有合例者改授。${chainNotes.length ? `循升迁次第补齐：${chainNotes.join('、')}。` : ''}`;
          state.toastMessage = note;
          addChronicle(state, '人事', note, true);
          pruneCentralNominationMemorial(state, pick.officeId);
        }
      }
    }
  } else if (mem.kind === 'shumi_emergency' && mem.shumiEmergency) {
    // 枢密院两使并缺军国急递：可逐职授任，补完一职后急递仍留待续裁
    if (choiceId === 'self_appoint') {
      mem.resolved = true;
      mem.resolutionNote = '朱批：朕自择人选，枢密院两印仍悬，军令暂由圣裁。';
      state.toastMessage = '枢密院急递留中：可赴宣政殿卷宗自行拣选补授。';
      addChronicle(state, '军务', mem.resolutionNote, true);
    } else if (choiceId.startsWith('appoint_shumi_') || choiceId.startsWith('appoint_fushi_')) {
      const isShu = choiceId.startsWith('appoint_shumi_');
      const prefix = isShu ? 'appoint_shumi_' : 'appoint_fushi_';
      const cid = choiceId.slice(prefix.length);
      const target: CentralOfficeId = isShu ? 'shumishi' : 'shumi_fushi';
      const label = isShu ? '枢密使' : '同知枢密院事';
      const cand = state.officials[cid];
      if (!cand) {
        state.toastMessage = '所荐之人已不在候补之列，此荐作罢。';
      } else if (state.centralOffices[target]?.holderId) {
        state.toastMessage = `${label}已有人选，此荐作罢。`;
      } else {
        const before = cloneState(state);
        // 与折面标注共用 nominationActingDecision：考课季后置急递只取权署人选，必加「权」字，
        // 绝无实授；非考课季按合例实授→权署兜底。零主 RNG 消费。
        const appointed = appointToOffice(before, target, cid, false, true, true, false);
        const landed = appointed.officials[cid]?.officeId === target;
        Object.assign(state, appointed);
        // 与卷宗自择／荐举折同口径：急补被红线拦下时不得删选项、办结或写假成功朱批，回显原因供另择
        if (!landed) {
          const rawReason = (appointed.toastMessage ?? '').trim();
          const reason = rawReason.replace(/[。；，]$/, '') || '所荐之人未合此职铨选之制';
          state.toastMessage = `${cand.name}未能授任：${reason}。可另择合例之人。`;
          addChronicle(state, '军务', `朱批依荐补${label}时，${cand.name}未能授任：${reason}，急递留待另择。`, true);
        } else {
        const chain = planVacancyBackfillChain(before, target, cid);
        const chainNotes: string[] = [];
        for (const step of chain) {
          const r = appointToOffice(state, step.officeId, step.candidateId, false, false, false, false);
          Object.assign(state, r);
          if (state.officials[step.candidateId]?.officeId === step.officeId) {
            chainNotes.push(`${step.candidateName}补${getOfficeMeta(step.officeId, state).label}`);
          }
        }
        const acting = state.officials[cid]?.officeLabel?.startsWith('权');
        const note = `朱批“依荐”：${acting ? '权署' : '授'}${cand.name}为${label}${acting ? '（权）' : ''}。${chainNotes.length ? `循升迁次第补齐：${chainNotes.join('、')}。` : ''}`;
        const fresh = state.memorials.find((m) => m.id === memorialId);
        if (fresh) {
          fresh.body += `\n${note}`;
          fresh.choices = fresh.choices.filter((c) => !c.id.startsWith(prefix));
          const bothFilled = !!state.centralOffices.shumishi?.holderId && !!state.centralOffices.shumi_fushi?.holderId;
          const anyLeft = fresh.choices.some((c) => c.id.startsWith('appoint_'));
          if (bothFilled || !anyLeft) {
            fresh.resolved = true;
            fresh.resolutionNote = '朱批“依荐”：枢密院两职补授完讫，军令复通。';
            fresh.urgent = false;
          } else {
            fresh.resolutionNote = `${note}另职仍悬，急递留待续裁。`;
          }
        }
        state.toastMessage = note;
        addChronicle(state, '军务', note, true);
        }
      }
    }
  } else if (mem.kind === 'paired_vacancy_emergency' && mem.pairedVacancyChoices) {
    // 文武并缺急折：逐职钦点，补完一职折仍留待续裁
    if (choiceId === 'self_appoint') {
      mem.resolved = true;
      mem.urgent = false;
      mem.resolutionNote = '朱批“留中”：两职仍悬，朕自择人补授。';
      state.toastMessage = '急折留中：可赴卷宗自行拣选补授。';
    } else {
      const pick = mem.pairedVacancyChoices[choiceId];
      const cand = pick ? state.officials[pick.candidateId] : undefined;
      if (!pick || !cand) {
        state.toastMessage = '所荐之人已不在候选之列，此荐作罢。';
      } else {
        const before = cloneState(state);
        // 与折面标注共用 nominationActingDecision：考课季后置急递只取权署人选，必加「权」字，
        // 绝无实授；非考课季按合例实授→权署兜底。零主 RNG 消费。
        const appointed = appointToOffice(before, pick.officeId, pick.candidateId, false, true, true, false);
        const landed = appointed.officials[pick.candidateId]?.officeId === pick.officeId;
        Object.assign(state, appointed);
        // 与枢密急补同口径：落位失败时不得删选项、办结或写假成功朱批，保留该职选项供另择
        if (!landed) {
          const rawReason = (appointed.toastMessage ?? '').trim();
          const reason = rawReason.replace(/[。；，]$/, '') || '所荐之人未合此职铨选之制';
          state.toastMessage = `${cand.name}未能授任：${reason}。可另择合例之人。`;
          addChronicle(state, '人事', `朱批依荐补${getOfficeMeta(pick.officeId, state).label}时，${cand.name}未能授任：${reason}，急折留待另择。`, true);
        } else {
        const chain = planVacancyBackfillChain(before, pick.officeId, pick.candidateId);
        const chainNotes: string[] = [];
        for (const step of chain) {
          const r = appointToOffice(state, step.officeId, step.candidateId, false, false, false, false);
          Object.assign(state, r);
          if (state.officials[step.candidateId]?.officeId === step.officeId) {
            chainNotes.push(`${step.candidateName}补${getOfficeMeta(step.officeId, state).label}`);
          }
        }
        const acting = state.officials[pick.candidateId]?.officeLabel?.startsWith('权');
        const note = `朱批“依荐”：${acting ? '权署' : '授'}${cand.name}为${getOfficeMeta(pick.officeId, state).label}${acting ? '（权）' : ''}。${chainNotes.length ? `循升迁次第补齐：${chainNotes.join('、')}。` : ''}`;
        const fresh = state.memorials.find((m) => m.id === memorialId);
        if (fresh) {
          fresh.body += `\n${note}`;
          fresh.choices = fresh.choices.filter((c) => c.id === 'self_appoint' || fresh.pairedVacancyChoices?.[c.id]?.officeId !== pick.officeId);
          const left = fresh.choices.some((c) => c.id !== 'self_appoint');
          if (!left) {
            fresh.resolved = true;
            fresh.urgent = false;
            fresh.resolutionNote = '朱批“依荐”：文武两职补授完讫，地方安堵。';
          } else {
            fresh.resolutionNote = `${note}另一职仍悬，急折留待续裁。`;
          }
          if (fresh !== mem) {
            mem.resolved = fresh.resolved;
            mem.urgent = fresh.urgent;
            mem.resolutionNote = fresh.resolutionNote;
            mem.choices = fresh.choices;
          }
        }
        state.toastMessage = note;
        addChronicle(state, '人事', note, true);
        }
      }
    }
  } else if (mem.kind === 'top_rank_direct_appoint' && mem.topRankDirectChoices) {
    // 鼎甲／军功首功有阙直授折：逐人逐阙钦定，一人对应多阙时玩家指定担任哪个官职
    const syncMem = () => {
      const freshM = state.memorials.find((m) => m.id === memorialId);
      if (freshM && freshM !== mem) {
        freshM.choices = mem.choices;
        freshM.resolved = mem.resolved;
        freshM.resolutionNote = mem.resolutionNote;
      }
    };
    // 即时清除已失效选项（人选已授他职、离册或县阙已满/陷敌），返回是否仍有可直授之阙
    const pruneInvalidChoices = (excludeId: string | null): boolean => {
      const keep = (c: { id: string }) =>
        c.id === 'self_appoint'
        || (c.id !== excludeId && isTopRankDirectChoiceOpen(state, mem.topRankDirectChoices?.[c.id]));
      mem.choices = mem.choices.filter(keep);
      return mem.choices.some((c) => c.id !== 'self_appoint');
    };
    if (choiceId === 'self_appoint') {
      mem.resolved = true;
      mem.resolutionNote = '朱批“留中”：鼎甲／首功仍入翰林院、武英院候缺，朕自择时补授。';
      state.toastMessage = mem.resolutionNote;
      syncMem();
    } else {
      const pick = mem.topRankDirectChoices[choiceId];
      const cand = pick ? state.officials[pick.candidateId] : undefined;
      const seat = pick ? parseCountySeatOfficeId(pick.officeId) : null;
      if (!pick || !cand || !seat || !isTopRankDirectChoiceOpen(state, pick)) {
        // 失效选项不再留在折面引玩家空点：撤去该选项并刷新余项
        const left = pruneInvalidChoices(choiceId);
        if (!left) {
          mem.resolved = true;
          mem.resolutionNote = '所拟人选或县阙已变，无可直授之阙，此折作罢。';
        }
        syncMem();
        state.toastMessage = '所拟人选或县阙已变，此选项作废。';
      } else {
        const before = cloneState(state);
        const appointed = appointCountyOfficialAction(before, seat.countyId, pick.candidateId, seat.seat, false);
        const appointedToast = appointed.toastMessage ?? '';
        const ok = appointedToast.startsWith('已简授') || appointedToast.startsWith('已权署');
        if (!ok) {
          const left = pruneInvalidChoices(choiceId);
          if (!left) {
            mem.resolved = true;
            mem.resolutionNote = '所拟人选或县阙已不合直授，此折作罢。';
          }
          syncMem();
          state.toastMessage = appointedToast || '该县阙已不合直授，此议作罢。';
        } else {
          Object.assign(state, appointed);
          const note = `朱批“准”：${cand.name}直授${getOfficeMeta(pick.officeId, state).label}。`;
          // 销去该人其余候选阙与该阙其余候选，并顺带清去其余已不满足条件的失效项
          const left = pruneInvalidChoices(null);
          mem.resolved = !left;
          mem.resolutionNote = left ? `${note}余阙仍候圣裁。` : `${note}本榜可直授之阙已尽。`;
          syncMem();
          state.toastMessage = note;
          addChronicle(state, '人事', note, true);
        }
      }
    }
  } else if (mem.kind === 'shumi_resign' && mem.resigningChiefId) {
    // 枢密使请辞：慰留（威望回补）/ 允准（解印归第，出缺走急递补授）
    const chief = state.officials[mem.resigningChiefId];
    if (!chief) {
      mem.resolved = true;
      mem.resolutionNote = '乞休者已不在册，此折作罢。';
    } else if (choiceId === 'retain_chief') {
      state.shumishiPrestige = clamp((state.shumishiPrestige ?? 55) + 8, 0, 100);
      state.shumishiVetoBias = clamp((state.shumishiVetoBias ?? 12) - 6, 0, 100);
      chief.loyalty = clamp(chief.loyalty + 5, 0, 100);
      mem.resolved = true;
      mem.resolutionNote = `朱批慰留：${chief.name}仍掌枢府，威望稍复。中旨偾事宜有节，勿使枢臣解体。`;
      addChronicle(state, '军务', mem.resolutionNote, true);
      state.toastMessage = `优诏慰留${chief.name}，枢密院威望回补。`;
    } else if (choiceId === 'accept_resign') {
      const oid = chief.officeId;
      // 枢密使乞休获准解印归第，按致仕冻结半俸；死亡即停。
      freezeRetirementHalfSalary(state, chief);
      if (oid && oid in state.centralOffices && state.centralOffices[oid as CentralOfficeId].holderId === chief.id) {
        state.centralOffices[oid as CentralOfficeId].holderId = null;
        registerVacancy(state, oid, 'retirement');
      }
      closeCareer(chief, state.turn);
      chief.officeId = null;
      chief.status = 'retired';
      chief.honoraryTitle = undefined;
      chief.officeLabel = '解印归第（枢府荣休）';
      state.shumishiPrestige = clamp(55, 0, 100);
      state.shumishiVetoBias = clamp((state.shumishiVetoBias ?? 12) + 4, 0, 100);
      state.factions[chief.faction].favor = clamp(state.factions[chief.faction].favor + 3, 0, 100);
      mem.resolved = true;
      mem.resolutionNote = `朱批允准：${chief.name}解印归第。枢府出缺，已下三省议补；新旧交替之际军令暂由圣裁。`;
      addChronicle(state, '军务', mem.resolutionNote, true);
      state.toastMessage = `准${chief.name}乞休，枢密院出缺待补。`;
    }
  } else if (mem.kind === 'guanfeng_recommendation' && mem.targetOfficeId) {
    // 观风参议荐举：本道举荐、皇帝钦点（三年换届/出缺），名单内不减派系好感
    if (choiceId.startsWith('nominate_') && mem.nominees) {
      const cid = choiceId.slice('nominate_'.length);
      const nominee = mem.nominees.find((n) => n.candidateId === cid);
      if (nominee && state.officials[cid] && mem.targetOfficeId) {
        appointGuanfeng(state, mem.targetOfficeId, cid, state.turn);
        mem.resolved = true;
        mem.resolutionNote = `钦点${nominee.candidateName}（${FACTION_META[nominee.candidateFaction].name}）为观风参议，三年一任，列席廷议而无实权。`;
        addChronicle(state, '人事', mem.resolutionNote);
        state.toastMessage = `钦点${nominee.candidateName}为观风参议。`;
      }
    } else {
      mem.resolved = true;
      mem.resolutionNote = '荐举留中，观风参议席位暂悬。';
    }
  } else if ((mem.kind === 'high_office_recommendation' || mem.kind === 'prefecture_recommendation' || mem.kind === 'long_vacancy_recommendation') && mem.targetOfficeId) {
  // 高层/四级荐举：从荐举名单择人，或留中自择（均不减派系忠诚）
    if (choiceId === 'self_appoint') {
      // 留中后折即 resolve，但名单外自择仍算违议：把主荐意见转存到 nominationWatch，待任命后判定
      if (!state.nominationWatch) state.nominationWatch = {};
      state.nominationWatch[mem.targetOfficeId] = {
        acceptedCandidateIds: mem.acceptedCandidateIds ?? mem.nominees?.map((n) => n.candidateId) ?? [],
        defiedFaction: mem.defiedFaction ?? mem.senderFaction,
        senderName: mem.senderName,
      };
      mem.resolved = true;
      mem.resolutionNote = `朱批“留中”：朕自择人选，令该衙门仍行暂署；任免本系天子之权，不因此减损诸臣忠诚。`;
      state.toastMessage = '荐举折留中：可赴宣政殿卷宗自行拣选补授。';
      addChronicle(state, '人事', `帝留中${mem.title}，命于卷宗中自择补授。`);
    } else if (choiceId.startsWith('nominate_') && mem.nominees) {
      const cid = choiceId.slice('nominate_'.length);
      const nominee = mem.nominees.find((n) => n.candidateId === cid);
      if (nominee && state.officials[cid]) {
        const before = cloneState(state);
        // 与折面标注共用 nominationActingDecision 真相源：升官须上上、上中补高阙权署、迁重上中实授、待制同品实授低一级权署。
        const meritActing = !mem.targetOfficeId.startsWith('county:');
        const appointed = appointToOffice(before, mem.targetOfficeId, cid, false, true, meritActing, false);
        const appointedOff = appointed.officials[cid];
        Object.assign(state, appointed);
        // 任命被红线拦下时，不得写"授X为…"的假成功朱批；折仍留未决，回显拒绝原因供另择。
        // 拒绝原因改用任命链回显的具体中文定性（出身未合、同季已授、禁军分权、后族典兵等）
        // 不再一律写"为祖制所格"（名实不符）；并把此人从折中 nominees/choices/acceptedCandidateIds 剔除
        // 避免"提示不合例、选项仍亮着可反复点"的矛盾。零新增字段。
        const appointmentLanded = appointedOff?.officeId === mem.targetOfficeId;
        const freshMem = state.memorials.find((m) => m.id === memorialId) ?? mem;
        if (!appointmentLanded) {
          freshMem.resolved = false;
          // 任命链早退给出的原因均为中文定性（不涉内部字段/概率），直接作为拒绝缘由，改准旧文案。
          const rawReason = (appointed.toastMessage ?? '').trim();
          const reason = rawReason.replace(/[。；，]$/, '') || '所荐之人未合此职铨选之制';
          freshMem.resolutionNote = `所荐${nominee.candidateName}未能授任：${reason}。朱批留中，已将其移出荐列，可于余人与卷宗中另择。`;
          state.toastMessage = `${nominee.candidateName}未能授任：${reason}。可另择合例之人。`;
          // 已判定不合例者不再留在折中——同时剔除候选卡与朱批按钮，避免重复点了又被拦。
          if (freshMem.nominees) freshMem.nominees = freshMem.nominees.filter((n) => n.candidateId !== cid);
          if (freshMem.choices) freshMem.choices = freshMem.choices.filter((ch) => ch.id !== `nominate_${cid}`);
          if (freshMem.acceptedCandidateIds) {
            freshMem.acceptedCandidateIds = freshMem.acceptedCandidateIds.filter((id) => id !== cid);
          }
          addChronicle(state, '人事', freshMem.resolutionNote, true);
        } else {
          // 上上待擢全链补齐：顶端属在岗抽调且为高级阙时，沿升迁路线逐级反查前驱补齐，
          // 末端由无现职候补补入即终止，避免一路链式出阙。纯读规划＋逐环确定性落位，零主 RNG 消费。
          const chain = planVacancyBackfillChain(before, mem.targetOfficeId, cid);
          const chainNotes: string[] = [];
          for (const step of chain) {
            const r = appointToOffice(state, step.officeId, step.candidateId, false, false, false, false);
            Object.assign(state, r);
            if (state.officials[step.candidateId]?.officeId === step.officeId) {
              chainNotes.push(`${step.candidateName}补${getOfficeMeta(step.officeId, state).label}`);
            }
          }
          const resolvedMem = state.memorials.find((m) => m.id === memorialId);
          const note = `朱批“依荐”：授${nominee.candidateName}（${FACTION_META[nominee.candidateFaction].name}）为${getOfficeMeta(mem.targetOfficeId, state).label}。圣上自择荐中之人，诸派忠诚无损。${chainNotes.length ? `循升迁次第补齐：${chainNotes.join('、')}。` : ''}`;
          if (resolvedMem) {
            resolvedMem.resolved = true;
            resolvedMem.resolutionNote = note;
          }
          state.toastMessage = `依${nominee.nominatorName}所荐，授${nominee.candidateName}。${appointedOff?.officeLabel?.startsWith('权') ? '资历未足，暂加权字。' : ''}${chainNotes.length ? `循次第补齐${chainNotes.length}阙。` : ''}`;
          mem.resolved = true;
          mem.resolutionNote = note;
          addChronicle(state, '人事', note);
        }
      } else {
        mem.resolved = true;
        mem.resolutionNote = '所荐之人已不在候补之列，此议作罢。';
      }
    } else {
      mem.resolved = true;
      mem.resolutionNote = '朱批“知道了”，荐举留中。';
    }
  } else if (mem.kind === 'acting_review' && mem.targetOfficeId) {
    // 权署复奏：改授合例者去权字，或留任权署者转正（支持中央与道/府州槽位）
    const slot = state.centralOffices[mem.targetOfficeId as CentralOfficeId] ?? state.localOffices[mem.targetOfficeId];
    const actingOffId = mem.actingHolderId;
    if (choiceId === 'keep_provisional' && actingOffId && state.officials[actingOffId]) {
      // #1591：本人未考上等，维持权署、不去权不转正，俟后考再议
      const off = state.officials[actingOffId];
      mem.resolved = true;
      mem.resolutionNote = `朱批“维持权署”：${off.name}仍权署${getOfficeMeta(mem.targetOfficeId, state).label}，俟后考再议。`;
      state.toastMessage = mem.resolutionNote;
    } else if (choiceId === 'keep_acting' && slot && actingOffId && state.officials[actingOffId]) {
      // 旧档未决折兼容：保留原「留任去权转正」语义
      slot.acting = false;
      const off = state.officials[actingOffId];
      off.officeLabel = dropActingLabel(off.officeLabel);
      // 吏员经权署复奏留任亦视作转正，此后按常格铨选（仍守出身天花板）。
      if (officialOrigin(off) === '吏员') off.convertedFromClerk = true;
      // 去权转正即销记名待擢，避免同一考等再次占阙
      off.appraisalPending = undefined;
      if (off.careerHistory) {
        const open = [...off.careerHistory].reverse().find((r) => r.endTurn === undefined);
        if (open) open.acting = false;
      }
      mem.resolved = true;
      mem.resolutionNote = `朱批“留任”：${off.name}去权字，正式授${getOfficeMeta(mem.targetOfficeId, state).label}。`;
      addChronicle(state, '人事', mem.resolutionNote);
      state.toastMessage = mem.resolutionNote;
    } else if (choiceId.startsWith('replace_') && mem.nominees) {
      const cid = choiceId.slice('replace_'.length);
      const nominee = mem.nominees.find((n) => n.candidateId === cid);
      if (nominee && state.officials[cid]) {
        const before = cloneState(state);
        const appointed = appointToOffice(before, mem.targetOfficeId, cid, false, true, false, false);
        const appointedOff = appointed.officials[cid];
        Object.assign(state, appointed);
        // 与荐举折同口径：改授被红线拦下时不得办结、更不得踢原权署官；折留未决，回显原因并移出该候选
        const appointmentLanded = appointedOff?.officeId === mem.targetOfficeId;
        const resolvedMem = state.memorials.find((m) => m.id === memorialId) ?? mem;
        if (!appointmentLanded) {
          const rawReason = (appointed.toastMessage ?? '').trim();
          const reason = rawReason.replace(/[。；，]$/, '') || '所举之人未合此职铨选之制';
          resolvedMem.resolved = false;
          resolvedMem.resolutionNote = `所举${nominee.candidateName}未能改授：${reason}。权署仍旧，可于余人与卷宗中另择。`;
          state.toastMessage = `${nominee.candidateName}未能改授：${reason}。可另择合例之人。`;
          if (resolvedMem.nominees) resolvedMem.nominees = resolvedMem.nominees.filter((n) => n.candidateId !== cid);
          if (resolvedMem.choices) resolvedMem.choices = resolvedMem.choices.filter((ch) => ch.id !== choiceId);
          addChronicle(state, '人事', resolvedMem.resolutionNote, true);
        } else {
          // 新任确已落位，方按旧口径处置原权署官
          if (actingOffId && state.officials[actingOffId]) {
            closeCareer(state.officials[actingOffId], state.turn);
            state.officials[actingOffId].officeId = null;
            state.officials[actingOffId].officeLabel = '待缺候补';
            state.officials[actingOffId].status = 'reserve';
          }
          const note = `朱批“改授”：以${nominee.candidateName}代权署者，合于铨选成例。`;
          resolvedMem.resolved = true;
          resolvedMem.resolutionNote = note;
          mem.resolved = true;
          mem.resolutionNote = note;
          addChronicle(state, '人事', note);
        }
      } else {
        mem.resolved = true;
        mem.resolutionNote = '所举之人已不可任，权署仍旧。';
      }
    } else {
      mem.resolved = true;
      mem.resolutionNote = '朱批“知道了”，权署仍旧。';
    }
  } else {
    // faction_protest or routine_ministry
    if (choiceId === 'insist') {
      state.factions[mem.senderFaction].favor = clamp(state.factions[mem.senderFaction].favor - 8, 0, 100);
      mem.resolutionNote = '乾纲独断，驳回联名抗议。';
    } else if (choiceId === 'appease') {
      state.factions[mem.senderFaction].favor = clamp(state.factions[mem.senderFaction].favor + 10, 0, 100);
      mem.resolutionNote = '下诏赏赐安抚，风波暂平。';
    } else if (mem.id === 'mem_gw_advice_y5_advice') {
      mem.resolutionNote = '朱批“知道了”，敕枢密院相度北疆形势，分段兴筑长城；工役钱粮由该院另具奏闻。';
    } else {
      mem.resolutionNote = '朱批“知道了”，归档备查。';
    }
    mem.resolved = true;
  }

  state.rngSeed = rng.seed;
  calculateAllFactionPowers(state);
  return state;
}

/**
 * 宣政殿批阅奏章统一出口：在折子由未决转为已决时，给对应的中央官记一笔部务实绩。
 * 只覆盖"六部例行奏报/军务/灾异请赈"这类真正有部务含义的折子，后宫、宗室、任免等不计。
 */
export function resolveMemorial(
  prevState: GameState,
  memorialId: string,
  choiceId: string,
  overrideAmount?: number,
  inline = false,
): GameState {
  // 用布尔快照而非对象引用——inline 模式下 core 会原地改同一对象
  // 若持有引用则 before.resolved 会被同步改写，导致 noteDutyDeed 漏记、与 clone 版语义分叉。
  const beforeEntry = prevState.memorials.find((m) => m.id === memorialId);
  const wasResolved = beforeEntry ? !!beforeEntry.resolved : null;
  const next = resolveMemorialCore(prevState, memorialId, choiceId, overrideAmount, inline);
  const after = next.memorials.find((m) => m.id === memorialId);
  if (wasResolved === false && after?.resolved) {
    const kind: string = after.kind;
    const dutyOffice: CentralOfficeId | null =
      kind === 'war_report' || kind === 'campaign_settlement' ? 'shumishi'
      : kind === 'routine_ministry' || kind === 'court_event' ? 'hubu'
      : null;
    if (dutyOffice) {
      const label = DUTY_KIND_LABEL[kind] ?? '奏章';
      noteDutyDeed(next, dutyOffice, {
        turn: next.turn,
        kind: 'memorial',
        detail: `办结《${after.title}》（${label}）`,
        weight: 1,
      });
    }
    // 两批上折分段门控：
    // 第一批（考课折、近臣折，及旧档可能残留的同分争阙钦定折）全部批复落位后，基于真实存档即时生成第二批文／武轮转折；
    // 两批全部批复后再触发两类后置急递（枢密两使并缺、道/州府文武并缺）。
    // 考课季一律只权署，零主 RNG 消费、不阻断换季。
    if (next.lastAppraisalTurn === next.turn
      && !hasPendingFirstBatchAppraisalMemorials(next)
      && !hasTurnRotationMemorials(next, next.turn)) {
      const secondBatch = buildSecondBatchRotationMemorials(next, `${next.emperor.eraName}${formatYear(next.year)}`);
      if (secondBatch.length) next.memorials.unshift(...secondBatch);
    }
    if (next.lastAppraisalTurn === next.turn && !hasPendingAppraisalMemorials(next)) {
      const deferred = maybeGenerateDeferredEmergencies(next);
      deferred.forEach((m) => next.memorials.unshift(m));
    }
  }
  return next;
}

const DUTY_KIND_LABEL: Record<string, string> = {
  war_report: '军报', campaign_settlement: '凯旋裁定',
  routine_ministry: '六部奏报', court_event: '朝政议事',
};

function applyCampaignOutcome(
  state: GameState,
  zone: GameState['frontierZones'][string],
  choiceId: string,
  rng: SeededRng,
  strategy?: '强攻' | '长围',
  populationLossFloor = 0
): void {
  const frontier = state.frontiers[zone.factionId];
  const dao = state.daos[resolveAnnexDaoId(zone)];
  const used = collectUsedNames(state);

  // 人口损耗：击溃削丁口、劫掠轻损；占领该部人口大减，王庭/盟城陷落另有全族斩首效应。
  // 军报斩获作为下限传入，保证「歼敌若干、丁口必减不少于此数」，杜绝虚报军功。
  let populationLoss = 0;
  if (choiceId === 'raid_only') populationLoss = applyPopulationLoss(state, zone, 'raid', 0, populationLossFloor);
  else if (choiceId === 'jimi' || choiceId === 'pacify') populationLoss = applyPopulationLoss(state, zone, 'crush', 0, populationLossFloor);
  else if (choiceId === 'annex_frontier' || choiceId === 'gaituguiliu') {
    populationLoss = applyPopulationLoss(state, zone, 'occupy', 0, populationLossFloor);
  }
  if (populationLoss > 0) {
    addChronicle(state, '军务', `${zone.name}一战斩获颇众，塞外生齿渐耗。`);
  }

  // V1.2：战后三选一细化——羁縻/占领/劫掠对异族记仇值与盟约的影响
  if (choiceId === 'jimi') {
    applyPostWarSettlement(state, zone.factionId, 'jimi');
  } else if (choiceId === 'annex_frontier' || choiceId === 'gaituguiliu') {
    applyPostWarSettlement(state, zone.factionId, 'occupy');
  } else if (choiceId === 'raid_only') {
    applyPostWarSettlement(state, zone.factionId, 'raid');
  }

  if (zone.factionId === 'nanman') {
    // 南蛮只有一条路：改土归流（或仅击溃招抚）
    if (choiceId === 'gaituguiliu') {
      // 与镇抚折编户共用同一函数；拓地计数在此处只记一次；已归流者不重复计数
      // 不再由 applyPostWarSettlement 重复累加（镇抚折路径不计拓地，沿用旧例）。
      if (zone.status !== 'annexed') {
        gaituguiliuZone(state, zone);
        state.legacy.territoriesExpanded += 1;
        state.legacy.territoriesAnnexed = (state.legacy.territoriesAnnexed ?? 0) + 1;
      }
    } else {
      zone.status = 'pacified';
      frontier.threatLevel = Math.max(1, frontier.threatLevel - 1) as 1 | 2 | 3 | 4 | 5;
      // 辎重折银已随胜利军报一次性入账，招抚不再另发固定银两。
      addChronicle(state, '军务', `大破${zone.name}，招抚下属中峒，令其纳贡归顺。`);
    }
    return;
  }

  // 北狄 / 西戎三种结局：击溃不占 / 占部羁縻 / 犁庭扫穴改设边道新府县
  if (choiceId === 'raid_only') {
    zone.status = 'raided';
    const drop = zone.tierLabel === '王庭' || zone.tierLabel === '盟城' ? 2 : 1;
    frontier.threatLevel = Math.max(1, frontier.threatLevel - drop) as 1 | 2 | 3 | 4 | 5;
    frontier.pressure = 10;
    // 缴获已按本役实耗比例封顶、随军报入账，不再固定 +13 万银 / +16 万粮。
    addChronicle(state, '军务', `大破${frontier.name}${zone.name}，辎重已录军报，威震塞外而不留兵占地。`, true);
  } else if (choiceId === 'jimi') {
    zone.status = 'jimi';
    const drop = zone.tierLabel === '王庭' || zone.tierLabel === '盟城' ? 2 : 1;
    frontier.threatLevel = Math.max(1, frontier.threatLevel - drop) as 1 | 2 | 3 | 4 | 5;
    frontier.pressure = 12;
    const jimiId = `pf_jimi_${zone.id}`;
    state.prefectures[jimiId] = {
      id: jimiId,
      name: `${zone.name.slice(0, 2)}羁縻州`,
      type: '羁縻州',
      daoId: zone.linkedDaoId,
      isMilitaryZone: false,
      isJimi: true,
      annualTribute: 64000,
      governorOfficeId: null,
      militaryOfficeId: dao.militaryOfficeId,
    };
    state.legacy.territoriesExpanded += 1;
    state.legacy.notableAchievements.push(`${state.emperor.eraName}${formatYear(state.year)}册封${zone.name}设羁縻州`);
    addChronicle(state, '军务', `占${zone.name}而行羁縻，册封其酋设${zone.name.slice(0, 2)}羁縻州，岁纳贡赋而不派流官。`, true);
  } else if (choiceId === 'annex_frontier') {
    // 犁庭扫穴：不即时命名建府。据点置为"新附待名"，由主帅续奏请赐名折。
    zone.status = 'annexed';
    zone.pendingNaming = true;
    const drop = zone.tierLabel === '王庭' || zone.tierLabel === '盟城' ? 2 : 1;
    frontier.threatLevel = Math.max(1, frontier.threatLevel - drop) as 1 | 2 | 3 | 4 | 5;
    frontier.pressure = 5;
    dao.troops += 4000; // 未赐名前先以征讨军留守
    // 裁定阶段只标 pendingNaming；拓地/实土计数移到赐名建置完成时记一次（见 applyTerritoryNaming）。
    state.legacy.notableAchievements.push(`${state.emperor.eraName}${formatYear(state.year)}犁庭扫穴破${zone.name}，地入版图，待陛下赐名`);
    addChronicle(state, '军务', `犁庭扫穴攻克${zone.name}，废其旧政。主帅奏请：新得一州之地，伏请陛下赐名以垂永久。`, true);

    // 同名折已存在则不重复生成（每据点仅一次）
    if (!state.memorials.some((m) => m.kind === 'territory_naming_request' && m.zoneId === zone.id)) {
      const candidates = generateTerritoryNameCandidates(state, zone, rng);
      const commanderName = state.officials[state.centralOffices.shumishi?.holderId ?? '']?.name
        ?? state.officials[dao.expeditionOfficeId ? state.localOffices[dao.expeditionOfficeId]?.holderId ?? '' : '']?.name
        ?? '征讨主帅';
      state.memorials.unshift(buildTerritoryNamingMemorial(state, zone, commanderName, candidates, strategy));
    }
  }

  // 三隘收复：击溃暂安 / 羁縻 / 犁庭皆可，只要隘口不在敌手，瀚宁围城即解。
  if (zone.id === 'xr_passes') {
    const notes = onXirongPassRecovered(state);
    notes.forEach((n) => addChronicle(state, '军务', n, n === notes[0]));
  }
  // 玄朔关收复：三寨复闭、朔方围城尽解；关城残破须另行复修。
  if (zone.id === 'bd_wall_pass') {
    const notes = onBeidiWallPassRecovered(state);
    notes.forEach((n) => addChronicle(state, '军务', n, n === notes[0]));
  }
}

// 6. 紫宸殿核查结果后续处置（架构书第八章第五节第5点）
/** 奏折处处置举荐折后，把关联的在办/已报核查案一并结案，杜绝核查事务重复准奏授任（双向互斥闭环，零 RNG） */
function closeLinkedInvestigations(state: GameState, memorialId: string, resolutionLabel: string): void {
  (state.investigations ?? []).forEach((inv) => {
    if (inv.memorialId === memorialId && inv.status !== 'closed') {
      inv.status = 'closed';
      inv.resolutionLabel = resolutionLabel;
    }
  });
}

export function resolveInvestigation(
  prevState: GameState,
  caseId: string,
  action: 'approve' | 'reject' | 'arrest_and_blame' | 'monitor_approve' | 'dismiss_incumbent' | 'confiscate_incumbent' | 'close_case'
): GameState {
  const state = cloneState(prevState);
  const inv = state.investigations.find((i) => i.id === caseId);
  if (!inv || inv.status !== 'reported') return state;

  const county = inv.countyId ? state.counties[inv.countyId] : undefined;
  const recommender = inv.recommenderId ? state.officials[inv.recommenderId] : undefined;

  if (inv.targetKind === 'candidate' && inv.candidateSnapshot && county) {
    const cand = inv.candidateSnapshot;
    if (action === 'approve' || action === 'monitor_approve') {
      // 反查原折席位，县尉折强授写 mar_* 并建县尉实体
      const sourceMem = inv.memorialId ? state.memorials.find((m) => m.id === inv.memorialId) : undefined;
      if (sourceMem?.countySeat === 'marshal') {
        const prevMarshalId = county.marshalOfficialId ?? county.marshalId;
        const prevMarshal = prevMarshalId ? state.officials[prevMarshalId] : undefined;
        if (prevMarshal && prevMarshalId !== cand.id) {
          vacateCountySeat(state, prevMarshal, 'transfer');
          closeCareer(prevMarshal, state.turn);
          prevMarshal.officeId = null;
          prevMarshal.status = 'reserve';
          prevMarshal.officeLabel = '待缺候补';
        }
        county.marshalId = cand.id;
        county.marshalOfficialId = cand.id;
        county.marshalName = cand.name;
        county.marshalFaction = cand.faction;
        county.marshalMilitary = cand.military;
        county.marshalCorruption = cand.corruption;
        county.marshalTenure = 0;
        ensureCountyMarshal(state, county);
      } else {
      const previousHolder = county.magistrateOfficialId ?? county.magistrateId;
      const prevOff = previousHolder ? state.officials[previousHolder] : undefined;
      if (prevOff && previousHolder !== cand.id) {
        vacateCountySeat(state, prevOff, 'transfer');
        closeCareer(prevOff, state.turn);
        prevOff.officeId = null;
        prevOff.status = 'reserve';
        prevOff.officeLabel = '待缺候补';
      }
      county.magistrateId = cand.id;
      county.magistrateName = cand.name;
      county.magistrateFaction = cand.faction;
      county.magistrateAdmin = cand.admin;
      county.magistrateCorruption = cand.corruption;
      county.magistrateTenure = 0;
      county.vacantSeasons = 0;
      county.underInvestigation = false;
      // 核查强授也补建县令实体，卷宗可查、升迁可续（无实体时按 county 字段确定性派生）
      ensureCountyOfficial(state, county);
      onCountyMagistrateAppointment(state, county, previousHolder);
      } // end seat branch
      if (action === 'monitor_approve') {
        county.monitoredByEunuch = true;
        state.factions.eunuch.eventModifier += 3;
      }
      // 查实劣迹仍强授者，不因举荐得赏；查无实据而准奏，方为举荐得当
      const foundFault = inv.resultType === 'corrupt' || inv.resultType === 'nepotism';
      if (recommender && !foundFault) {
        recommender.loyalty = clamp(recommender.loyalty + 4, 0, 100);
        adjustRecommendationCredit(state, recommender.id, 2);
      }
      addChronicle(state, '人事', `核查毕，${action === 'monitor_approve' ? '暂准其任并密派耳目监视' : '准奏授任'}${cand.name}出任${county.name}。`);
    } else if (action === 'reject') {
      county.underInvestigation = false;
      // 仅在查实贪腐/结党等劣迹时追究举荐人举非其人之责；查清白而驳回不扣
      const foundFault = inv.resultType === 'corrupt' || inv.resultType === 'nepotism';
      if (recommender && foundFault) {
        recommender.loyalty = clamp(recommender.loyalty - 10, 0, 100);
      }
      addChronicle(state, '人事', `据核查结果驳回${county.name}候选人${cand.name}，交上级另举。`);
    } else if (action === 'arrest_and_blame') {
      county.underInvestigation = false;
      state.legacy.corruptionCasesHandled += 1;
      if (recommender) {
        recommender.loyalty = clamp(recommender.loyalty - 18, 0, 100);
        recommender.prestige = clamp(recommender.prestige - 14, 0, 100);
        state.factions[recommender.faction].eventModifier -= 12;
        state.factions[recommender.faction].favor = clamp(state.factions[recommender.faction].favor - 10, 0, 100);
        adjustRecommendationCredit(state, recommender.id, -3);
      }
      addChronicle(state, '人事', `下旨拿问涉贪候选人${cand.name}，并追究举荐人${recommender?.name ?? '地方长官'}举非其人之责！`, true);
    }
  } else if (inv.targetKind === 'county_incumbent' && county) {
    county.underInvestigation = false;
    if (action === 'dismiss_incumbent' || action === 'confiscate_incumbent') {
      const oldName = county.magistrateName ?? '该县知县';
      const oldFac = county.magistrateFaction;
      county.magistrateName = null;
      county.magistrateId = null;
      county.magistrateFaction = null;
      county.magistrateOfficialId = undefined;
      county.vacantSeasons = 1;
      onCountyMagistrateVacated(county);
      county.hiddenLandRate = clamp(county.hiddenLandRate - 0.1, 0.03, 0.55);
      // 主官坐罪/抄家是强冲击，跳过滞回立即重算乡绅格局
      forceGentryPatternRefresh(state, county.id, 'magistrate_punished');
      state.legacy.corruptionCasesHandled += 1;
      if (oldFac) {
        state.factions[oldFac].favor = clamp(state.factions[oldFac].favor - 6, 0, 100);
        state.factions[oldFac].eventModifier -= 6;
      }
      if (action === 'confiscate_incumbent') {
        const seized = Math.round(2500 + county.magistrateCorruption * 65);
        state.treasury += seized;
        addChronicle(state, '人事', `查实${county.name}${oldName}贪腐隐田，径行罢免抄没得银 ${seized.toLocaleString()} 两，空缺依制交道府重新举荐。`, true);
      } else {
        addChronicle(state, '人事', `查实${county.name}${oldName}渎职，径行罢免，空缺交上级重新举荐。`);
      }
    } else if (action === 'monitor_approve') {
      county.monitoredByEunuch = true;
      state.factions.eunuch.eventModifier += 3;
    } else if (action === 'close_case') {
      // 查无实据/仅乡评时，允许销案了结——留任不动、不树耳目、不涨宦官权势
      // 也撤销既有监视（若此前已被密监），避免玩家为了"停查"而被迫罢免或养宦官。
      // obstructed（地方抗查/套话）亦可销案——查无确据，疑点留存卷宗。
      county.monitoredByEunuch = false;
      const closeReason = inv.resultType === 'obstructed' ? '查无确据、疑点存卷' : '查无实据';
      addChronicle(state, '人事', `核查${county.name}知县${county.magistrateName ?? ''}，${closeReason}，销案了结，留任如故。`);
    }
  } else if (inv.targetKind === 'official' && inv.targetOfficialId) {
    // 方案二：臧否同僚覆核结案——按被评官员处置，纯写字段、零主 RNG 漂移。
    const target = state.officials[inv.targetOfficialId];
    if (target) {
      if (action === 'dismiss_incumbent') {
        // 查实劣迹：夺俸贬秩、记名黜陟，仍在任（官员黜落另走考课/弹劾链，不在此越权罢免）
        target.prestige = clamp((target.prestige ?? 50) - 8, 0, 100);
        target.loyalty = clamp((target.loyalty ?? 60) - 6, 0, 100);
        addChronicle(state, '人事', `御史按验${target.name}才守有亏，帝命夺俸示惩、吏部记名以俟黜陟。`);
      } else if (action === 'monitor_approve') {
        target.loyalty = clamp((target.loyalty ?? 60) - 2, 0, 100);
        addChronicle(state, '人事', `御史按验${target.name}，帝命留任申饬、记名考察。`);
      } else {
        addChronicle(state, '人事', `御史按验${target.name}，查无实据，销案了结，留任如故。`);
      }
    }
  } else if (inv.targetKind === 'dao_border' && inv.daoId && state.daos[inv.daoId]) {
    // 道级边情覆核结案——按按验结果小幅影响本道军心／城防，纯写字段、零主 RNG 漂移。
    const dao = state.daos[inv.daoId];
    if (action === 'dismiss_incumbent') {
      // 查实边备有亏：申饬整备，城防与军心小幅提振
      dao.fortification = clamp((dao.fortification ?? 60) + 3, 0, 100);
      dao.armyMorale = clamp((dao.armyMorale ?? 60) + 2, 0, 100);
      addChronicle(state, '政事', `御史按验${dao.name}所奏边备有亏，帝命申饬整备、修固城防，军心稍振。`);
    } else if (action === 'monitor_approve') {
      dao.armyMorale = clamp((dao.armyMorale ?? 60) + 1, 0, 100);
      addChronicle(state, '政事', `御史按验${dao.name}，帝命留案申饬、留意边备。`);
    } else {
      addChronicle(state, '政事', `御史按验${dao.name}，所奏与实况相合，销案了结。`);
    }
  }

  // 记录最终处置结果，供「已结核查卷宗」展示（旧档无此字段则不显示）
  const resolutionLabel = inv.targetKind === 'dao_border'
    ? (action === 'dismiss_incumbent' ? '边备有亏，申饬整备'
      : action === 'monitor_approve' ? '留案申饬、留意边备'
      : '与实况相合，销案了结')
    : inv.targetKind === 'official'
    ? (action === 'dismiss_incumbent' ? '查实有亏，夺俸记名'
      : action === 'monitor_approve' ? '留任申饬、记名考察'
      : (inv.resultType === 'obstructed' ? '查无确据，暂予销案' : '查无实据，销案了结'))
    : action === 'approve' ? '准奏授任'
    : action === 'reject' ? '驳回另举'
    : action === 'monitor_approve' ? (inv.targetKind === 'candidate' ? '暂准其任并派耳目监视' : '留任密监')
    : action === 'arrest_and_blame' ? '拿问候补并追究举荐人'
    : action === 'dismiss_incumbent' ? '径行罢免'
    : action === 'confiscate_incumbent' ? '罢免并抄没补国库'
    : (inv.resultType === 'obstructed' ? '查无确据，暂予销案' : '查无实据，销案了结');
  inv.resolutionLabel = resolutionLabel;
  inv.status = 'closed';
  // 两入口互斥闭环：核查面板已就地处置，则其关联的举荐折一并结案
  // 避免玩家再到奏折台对同一案选另一种处置（或在已处置折上继续操作）。
  if (inv.memorialId) {
    const linked = state.memorials.find((m) => m.id === inv.memorialId && !m.resolved);
    if (linked) {
      linked.resolved = true;
      linked.resolutionNote = `核查已结：${resolutionLabel}。本折随案结，毋庸再批。`;
    }
  }
  calculateAllFactionPowers(state);
  state.toastMessage = action === 'close_case'
    ? (inv.resultType === 'obstructed' ? '查无确据，暂予销案，疑点存卷，该官留任如故。' : '查无实据，销案了结，该官留任如故。')
    : '该核查案已结案处置。';
  return state;
}

// 6b. V1.4 收复失地：从接壤的我方州府出兵夺回失守州府
export function recoverPrefectureAction(prevState: GameState, pfId: string): GameState {
  const state = cloneState(prevState);
  const pf = state.prefectures[pfId];
  if (!pf || !pf.occupiedBy) {
    state.toastMessage = '该州府并未失守。';
    return state;
  }
  const costSilver = 2500 * ECONOMY_SCALE;
  if (!paySilver(state, costSilver, `收复${pf.name}`)) {
    state.toastMessage = '国库银两不足，无法凑足此次出兵之资。';
    return state;
  }
  const rng = new SeededRng(state.rngSeed);
  const result = attemptRecoverPrefecture(state, pfId, rng);
  state.rngSeed = rng.seed;
  state.toastMessage = result.note;
  addChronicle(state, '军务', `议收复${pf.name}：${result.note}`);
  return state;
}

// 6c. 殿前司禁军：校阅、与京畿互调、远征失地

/** 校阅禁军：银3000×尺度，士气+8并少量补员 */
export function drillGuardAction(prevState: GameState): GameState {
  const state = cloneState(prevState);
  const guard = ensureImperialGuard(state);
  // 士气与兵额皆满时校阅无任何效果，不再扣银假报"整肃"
  if (guard.morale >= 100 && guard.troops >= GUARD_MAX_TROOPS) {
    state.toastMessage = '禁军士马已臻满额，无庸再阅，赏犒未发。';
    return state;
  }
  if (!paySilver(state, 3000 * ECONOMY_SCALE, '校阅禁军')) {
    state.toastMessage = '国库银两不足，赏犒无着，校阅作罢。';
    return state;
  }
  noteBarrackDrill(state); // 第5项②：校阅向"重军纪"缓慢漂移
  drillImperialGuard(guard, state);
  refreshPalaceSecurity(state); // 兵额士气变动即刻反映到宫城防务
  state.toastMessage = `殿前司校阅既毕，禁军士马整肃（${barrackMoodLabel(guard.barrackMood)}），在籍 ${guard.troops.toLocaleString()} 人。`;
  addChronicle(state, '军务', state.toastMessage);
  return state;
}

/** 京畿道与殿前司互调兵额：每次定额，保持京畿守备下限 */
export function transferGuardTroopsAction(prevState: GameState, toGuard: boolean): GameState {
  const state = cloneState(prevState);
  const guard = ensureImperialGuard(state);
  const ok = toGuard ? transferToGuard(state, GUARD_TRANSFER_BATCH) : transferFromGuard(state, GUARD_TRANSFER_BATCH);
  if (!ok) {
    state.toastMessage = toGuard
      ? '京畿守备不可再抽，或禁军已满额，调拨作罢。'
      : '禁军不可低于六千额，或京畿已足，归建作罢。';
    return state;
  }
  refreshPalaceSecurity(state); // 调兵即刻影响宫城防务，不等季末
  state.toastMessage = toGuard
    ? `京畿拨 ${GUARD_TRANSFER_BATCH.toLocaleString()} 人入殿前司禁军，在籍 ${guard.troops.toLocaleString()} 人。`
    : `殿前司放 ${GUARD_TRANSFER_BATCH.toLocaleString()} 人归京畿，在籍 ${guard.troops.toLocaleString()} 人。`;
  addChronicle(state, '军务', state.toastMessage);
  return state;
}

/** 禁军远征：京兆未失时越邻接直取任一失地，代价高于逐府收复 */
export function guardRallyAction(prevState: GameState, pfId: string): GameState {
  const state = cloneState(prevState);
  const pf = state.prefectures[pfId];
  if (!pf || !pf.occupiedBy) {
    state.toastMessage = '该州府并未失守。';
    return state;
  }
  if (!paySilver(state, 8000 * ECONOMY_SCALE, `禁军远征${pf.name}`)) {
    state.toastMessage = '国库银两不足，远征粮饷无着。';
    return state;
  }
  const rng = new SeededRng(state.rngSeed);
  const result = attemptGuardRally(state, pfId, rng);
  state.rngSeed = rng.seed;
  state.toastMessage = result.note;
  addChronicle(state, '军务', `殿前司禁军远征${pf.name}：${result.note}`);
  return state;
}

// 7. 枢密院跨季出征
/**
 * 出征前置校验（纯读、零副作用）：战场、接壤、是否已在征、同源是否另有大军、枢密封发与主帅在任。
 * 发兵入口与作战议事扣款前共用同一口径，避免「扣了银粮却未能发兵」。
 */
export function campaignLaunchBlockReason(
  state: GameState,
  zoneId: string,
  sourceDaoId: DaoId,
  armySource: 'dao' | 'guard' = 'dao',
): string | null {
  const zone = state.frontierZones[zoneId];
  const dao = state.daos[sourceDaoId];
  if (!zone || !dao) return '所择战场或兵源道不存在，无法发兵。';
  // 收复失地的代理战场按州府邻接判定（已由 openRecoverWarCouncilAction 校验），不走域外据点接壤表
  const isRecovery = zoneId.startsWith('recover_');
  // 接壤校验：须自已通之邻地进兵，不得越境直捣王庭（含中旨绕开枢密院之途）
  if (!isRecovery && !isZoneReachable(state, zoneId)) return zoneReachabilityNote(state, zoneId);
  if (zone.status === 'annexed') return `${zone.name}已入版图，无再征之理。`;
  if (state.campaigns.some((c) => c.zoneId === zoneId)) return '已有大军正在征讨该目标，无需重复发兵。';
  // 同一兵源同时只许一路外征：道兵按道去重，禁军按殿前司去重，避免同批兵员被重复投入多场战役
  if (armySource === 'dao' && state.campaigns.some((c) => c.armySource === 'dao' && c.daoId === sourceDaoId)) {
    return `${dao.name}已有大军在外征讨，本道兵力不可同时分兵另征。`;
  }
  if (armySource === 'guard' && state.campaigns.some((c) => c.armySource === 'guard')) {
    return '殿前司禁军已有一军在征，京师宿卫不可同时分兵远征。';
  }
  // 禁军为皇帝直属、殿前司都指挥使统兵，不受枢密院管辖；道兵仍须枢密院签发。
  if (armySource !== 'guard' && !getShumiChief(state)) {
    return '枢密院两使并缺，无人签发调兵文书！宣政殿已下军国急递，请速补授。';
  }
  // 禁军由殿前司都指挥使统率；道兵仍用经略使/防御使
  const cmdHolderId: string | undefined = armySource === 'guard'
    ? (state.centralOffices.dianqiansi?.holderId ?? undefined)
    : (state.localOffices[dao.expeditionOfficeId ?? dao.militaryOfficeId]?.holderId ?? undefined);
  if (!cmdHolderId || !state.officials[cmdHolderId]) {
    return armySource === 'guard' ? '殿前司都指挥使空缺，禁军无人统率，无法出征！' : `${dao.name}主帅空缺，无法发兵出征！`;
  }
  return null;
}

export function launchCampaign(
  prevState: GameState,
  zoneId: string,
  sourceDaoId: DaoId,
  includeEunuchSupervisor: boolean,
  prepaid = false,
  armySource: 'dao' | 'guard' = 'dao',
  purpose: 'punitive' | 'conquest' = 'conquest',
  siegeStrategy?: '强攻' | '长围'
): GameState {
  const state = cloneState(prevState);
  const blockReason = campaignLaunchBlockReason(state, zoneId, sourceDaoId, armySource);
  if (blockReason) {
    state.toastMessage = blockReason;
    return state;
  }
  const zone = state.frontierZones[zoneId];
  const dao = state.daos[sourceDaoId];
  const guard = armySource === 'guard' ? ensureImperialGuard(state) : undefined;

  const isRecovery = zoneId.startsWith('recover_');
  // 禁军由殿前司都指挥使统率；道兵仍用经略使/防御使
  const cmdHolderId = armySource === 'guard'
    ? (state.centralOffices.dianqiansi?.holderId ?? undefined)
    : (state.localOffices[dao.expeditionOfficeId ?? dao.militaryOfficeId]?.holderId ?? undefined);
  const commander = state.officials[cmdHolderId!];

  const isCrossDao = sourceDaoId !== zone.linkedDaoId;
  const baseLaunchSilver = (zone.difficulty >= 8 ? 8500 : zone.difficulty >= 5 ? 5500 : 3000) * ECONOMY_SCALE;
  const extraPerSeason =
    ((zone.seasonalType === 'summer_camp' || zone.id === 'xr_shazhou' ? 2800 : 1200) +
    (isCrossDao ? 1800 : 0)) * ECONOMY_SCALE;

  // 作战议事已预扣开拔费时跳过（prepaid）
  if (!prepaid && !paySilver(state, baseLaunchSilver, `征讨${zone.name}开拔费`)) {
    state.toastMessage = `出师开拔费不足（需银 ${baseLaunchSilver.toLocaleString()} 两，可折粮但受单季上限约束）。`;
    return state;
  }
  const rng = new SeededRng(state.rngSeed);
  // 作战方式决定战期——rng.int 仍按原次数原区间抽一次 base，之后按方略确定性微调：
  // 强攻 −1 季（下限 1），长围 +2 季（上限 maxSeasons+2），野战为正保持 base。
  const baseTotalSeasons = rng.int(zone.minSeasons, zone.maxSeasons);
  const totalSeasons = siegeStrategy === '强攻'
    ? Math.max(1, baseTotalSeasons - 1)
    : siegeStrategy === '长围'
      ? Math.min(zone.maxSeasons + 2, baseTotalSeasons + 2)
      : baseTotalSeasons;

  // 战后军报台账初始化。prepaid（枢密议事）时开拔费与规模银粮由 decideWarCouncilAction 回填，避免重复计入。
  const ledgerOpeningSilver = prepaid ? 0 : baseLaunchSilver;

  // 锁定本道随军武官名单（府州兵官/县尉/寨堡），随主帅出征并计入战力与战损。
  // 纯派生；禁军出征不抽调道兵武官。
  const subordinateIds = collectCampaignSubordinateIds(state, sourceDaoId, commander.id, guard ? 'guard' : 'dao');
  const subordinateNames = subordinateIds.map((id) => state.officials[id]?.name).filter(Boolean);

  const campaign: ActiveCampaign = {
    id: `cmp_${state.turn}_${zoneId}`,
    factionId: zone.factionId,
    zoneId,
    zoneName: zone.name,
    daoId: sourceDaoId,
    armySource: guard ? 'guard' : 'dao',
    purpose,
    commanderId: commander.id,
    commanderName: commander.name,
    campaignOfficerIds: subordinateIds,
    armyType: guard ? '禁军' : dao.armyType,
    eunuchSupervisor: includeEunuchSupervisor,
    totalSeasons,
    elapsedSeasons: 0,
    supplyHealth: zone.seasonalType === 'summer_camp' && state.season === '夏' ? 58 : 88,
    progressScore: 50,
    extraSupplyCostPerSeason: extraPerSeason,
    siegeStrategy,
    warLedger: {
      committedTroops: 0,
      silverSpent: ledgerOpeningSilver,
      grainSpent: 0,
      deaths: 0,
      seasons: [],
    },
    prefectureId: isRecovery ? zoneId.slice('recover_'.length) : undefined,
    logs: [
      `${state.emperor.eraName}${formatYear(state.year)}${state.season}，${guard ? `陛下亲命殿前司都指挥使${commander.name}率直属禁军（${guard.troops.toLocaleString()}人）` : `枢密院签发调令，命${commander.name}率${dao.name}${dao.armyType}`}出征${zone.name}，以${siegeStrategy === '强攻' ? '强攻' : siegeStrategy === '长围' ? '长围' : '野战'}之策，预计跨战 ${totalSeasons} 季。${includeEunuchSupervisor ? '（随军派遣宦官监军）' : '（未派监军，勋贵用命但耳目受限）'}${subordinateNames.length ? `本道${subordinateNames.length}员武官随征：${subordinateNames.join('、')}。` : ''}`,
    ],
  };

  // 监军乃祖制，默认随军，不即时引发勋贵反感；只有监军过分掣肘、将领先上奏且玩家裁决失当，才生怨望。
  if (includeEunuchSupervisor) {
    state.factions.eunuch.eventModifier += 2; // 中使预闻军务，内廷权柄微涨（非好感惩罚）
  } else {
    // 特旨不遣监军：勋贵感恩用命，但耳目受限
    state.factions.xungui.favor = clamp(state.factions.xungui.favor + 3, 0, 100);
    commander.ambition = clamp(commander.ambition + 4, 0, 100);
  }

  state.campaigns.push(campaign);
  state.rngSeed = rng.seed;
  addChronicle(state, '军务', `发兵出征${zone.name}，由${commander.name}统率${guard ? '殿前司直属禁军' : `${dao.name}${dao.armyType}`}，预计历时${totalSeasons}季。`, true);
  calculateAllFactionPowers(state);
  state.toastMessage = `大军已开拔征讨${zone.name}（预计 ${totalSeasons} 季）。`;
  return state;
}

// 8. 司农寺财政与民政操作
/** 生成登科录：正科/恩科放榜后记录录取分布与士林风向，并附登科录折 */
function recordKejuRecord(
  state: GameState,
  kind: '正科' | '恩科',
  admitted: { name: string; faction: FactionId; isCommoner: boolean; rank?: number; tier?: string }[]
): void {
  const counts: Partial<Record<FactionId, number>> = {};
  admitted.forEach((a) => { counts[a.faction] = (counts[a.faction] ?? 0) + 1; });
  const factionSummary = (Object.keys(counts) as FactionId[])
    .map((f) => `${FACTION_META[f].name}${counts[f]}人`).join('、');
  const commonerCount = admitted.filter((a) => a.isCommoner).length;
  const commonerRatio = admitted.length ? commonerCount / admitted.length : 0;
  // 本榜寒门比例直接推移士林风向，并写入文教台账；登科录的定性语取自累积后的风向档
  const moodDelta = commonerRatio >= 0.6 ? 6 : commonerRatio <= 0.2 ? -7 : 1;
  adjustScholarMood(state, moodDelta);
  recordCultureDeed(state, 'expand_keju', 'instant',
    `${kind}取士${admitted.length}名、${commonerRatio >= 0.6 ? '寒门居多' : commonerRatio <= 0.2 ? '世胄为主' : '寒门与世胄相参'}，士林风向${scholarMoodLabel(state)}`);
  const moodNote = `${commonerRatio >= 0.6
    ? '寒门登第者众，士林欢腾，谓朝廷取士得公。'
    : commonerRatio <= 0.2
    ? '登第多为世家子弟，士林颇有非议，谓门第胜于才学。'
    : '寒门与世胄各得其所，士林议论平平。'}（士林风向：${scholarMoodLabel(state)}）`;
  const policy = state.kejuPolicy;
  const policyNote = policy
    ? `取士之制：正科名额${policy.quota}、恩科名额${policy.enQuota ?? 4}、${policy.examFocus}为主、${policy.restrictYin ? '限荫补' : '荫补如旧'}、${policy.regionalQuota ? '分道定额' : '不分道额'}。`
    : '取士之制仍循旧例。';
  const record = {
    id: `keju_${state.turn}_${kind}`,
    turn: state.turn,
    year: state.year,
    kind,
    quota: admitted.length,
    admitted,
    commonerRatio,
    factionSummary,
    moodNote,
    policyNote,
  };
  state.kejuRecords = [...(state.kejuRecords ?? []), record];
  state.memorials.unshift({
    id: `mem_keju_record_${state.turn}_${kind}`,
    turn: state.turn,
    kind: 'keju_record',
    title: `登科录 · ${state.emperor.eraName}${formatYear(state.year)}${kind}`,
    senderName: state.centralOffices.libu_rites.holderId ? state.officials[state.centralOffices.libu_rites.holderId]?.name ?? '礼部' : '礼部',
    senderOffice: '崇文殿礼部',
    senderFaction: 'qingliu',
    body:
      `谨进登科录：是科取士${admitted.length}名，${factionSummary}；寒门子弟${commonerCount}人。` +
      `${moodNote}${policyNote}` +
      `\n\n登第诸名：${admitted.map((a) => `${a.rank && a.tier ? `${a.tier}·` : ''}${a.name}（${FACTION_META[a.faction].name}）`).join('、')}。` +
      `诸人先入翰林院待诏，候陛下拔擢补官。`,
    resolved: false,
    choices: [
      { id: 'acknowledge', label: '览而嘉之', hint: '照例留中，士林无议', style: 'primary' },
    ],
  });
}

/** 武科登科录：武正科/武恩科放榜后记录派系分布并附登科录折（知会性质） */
function recordWukejuRecord(
  state: GameState,
  kind: '武正科' | '武恩科',
  admitted: { name: string; faction: FactionId; rank?: number; tier?: string }[]
): void {
  const counts: Partial<Record<FactionId, number>> = {};
  admitted.forEach((a) => { counts[a.faction] = (counts[a.faction] ?? 0) + 1; });
  const factionSummary = (Object.keys(counts) as FactionId[])
    .map((f) => `${FACTION_META[f].name}${counts[f]}人`).join('、');
  const record = {
    id: `wuke_${state.turn}_${kind}`,
    turn: state.turn,
    year: state.year,
    kind,
    quota: admitted.length,
    admitted,
    factionSummary,
    policyNote: '武科三载一科，取额从减；勋贵居多，清流与远支宗室从寡，宦官不预。',
  };
  state.wukejuRecords = [...(state.wukejuRecords ?? []), record];
  // 武闱由礼部主持、枢密院评定三甲，登科录折由礼部尚书与枢密使联署；缺员按既有代署口径。
  const libuHolderId = state.centralOffices.libu_rites?.holderId;
  const libuOff = libuHolderId ? state.officials[libuHolderId] : undefined;
  const libuActive = libuOff?.status === 'active' ? libuOff : undefined;
  const shumiHolderId = state.centralOffices.shumishi?.holderId;
  const shumiOff = shumiHolderId ? state.officials[shumiHolderId] : undefined;
  const shumiActive = shumiOff?.status === 'active' ? shumiOff : undefined;
  const fushiHolderId = state.centralOffices.shumi_fushi?.holderId;
  const fushiOff = fushiHolderId ? state.officials[fushiHolderId] : undefined;
  const fushiActive = fushiOff?.status === 'active' ? fushiOff : undefined;
  const qianshuHolderId = state.centralOffices.shumi_qianshu?.holderId;
  const qianshuOff = qianshuHolderId ? state.officials[qianshuHolderId] : undefined;
  const qianshuActive = qianshuOff?.status === 'active' ? qianshuOff : undefined;
  const libuSigner = libuActive ? `礼部尚书${libuActive.name}` : '礼部侍郎（代署）';
  const shumiSigner = shumiActive
    ? `枢密使${shumiActive.name}`
    : fushiActive
      ? `同知枢密院事${fushiActive.name}（代署）`
      : qianshuActive
        ? `佥书枢密院事${qianshuActive.name}（代署）`
        : '枢密院（代署）';
  state.memorials.unshift({
    id: `mem_wuke_record_${state.turn}_${kind}`,
    turn: state.turn,
    kind: 'wukeju_record',
    title: `武科登科录 · ${state.emperor.eraName}${formatYear(state.year)}${kind}`,
    senderName: `${libuSigner}、${shumiSigner}`,
    senderOffice: '礼部 · 枢密院',
    senderFaction: 'qingliu',
    body:
      `臣等谨进武科登科录：是科取武进士${admitted.length}名，${factionSummary}。` +
      `武闱由礼部主持，三甲次序由枢密院评定。` +
      `武一甲入武英院候缺，二三甲入武英院待诏，教习散馆后补官。\n\n` +
      `登第诸名：${admitted.map((a) => `${a.tier && a.rank ? `${a.tier}·` : ''}${a.name}（${FACTION_META[a.faction].name}）`).join('、')}。`,
    resolved: false,
    choices: [
      { id: 'acknowledge', label: '览而嘉之', hint: '照例留中，礼部存档、武英院录名', style: 'primary' },
    ],
  });
}

/**
 * 武科举正科放榜：三年一届、turn%12===11 触发（第11季，文举之后、考课之前）。
 * 派系配额按届确定性轮转；排名纯武略；全员派生 RNG 造人。
 * 武一甲免教习直接入池，二三甲入武英院待诏、枢密使（缺则佥书）执教。
 */
function runWukejuExam(state: GameState, usedNames: Set<string>): void {
  if (!isWukejuDue(state)) return;
  state.lastWukejuTurn = state.turn;
  if (!state.talentPool) state.talentPool = [];
  const plan = wukejuFactionPlan(state.turn, WUKE_ZHENG_QUOTA);
  // 武举扩应试池 4 倍、子嗣至多三成、按武略择优；全派生 RNG
  const wkPoolSize = WUKE_ZHENG_QUOTA * EXAM_POOL_MULTIPLIER;
  const wkLocalUsed = new Set(usedNames);
  const wkOffspring = pickExamOffspring(state, Math.floor(wkPoolSize * OFFSPRING_POOL_CAP_RATIO));
  let wkOffspringCursor = 0;
  const wkPool: ExamCandidate<{ id: string; name: string; faction: FactionId; military: number }>[] = [];
  for (let i = 0; i < wkPoolSize; i++) {
    const fid = i < plan.length ? plan[i] : plan[i % plan.length];
    const off = wkOffspring[wkOffspringCursor++];
    // 每人独立派生 RNG：seed 只依赖 rngSeed + turn + 序号，主 RNG 与既有派生链零影响
    const r = wukejuRng(state, 44009 + i * 17);
      const effectiveFid: FactionId = off ? offspringFaction(state, off) : fid;
      const id = `off_wk_${state.turn}_${i}`;
    const jinshi = createOfficial(r, id, effectiveFid, wkLocalUsed, state.emperor.surname, {
      entryPath: '科举',
      age: off ? off.age : r.int(20, 33),
      minMilitary: 62,
      overrideName: off?.name,
    });
    const score = examScoreFor(Boolean(off), off?.talent ?? 0, r);
    wkPool.push({
      entry: { id, name: jinshi.name, faction: effectiveFid, military: score },
      official: jinshi,
      score,
      offspring: off,
    });
  }
  const wkWinners = selectWukeWinners(wkPool, WUKE_ZHENG_QUOTA);
  const rankCandidates: { id: string; name: string; faction: string; military: number }[] = [];
  const wkTalentPool = state.talentPool ?? (state.talentPool = []);
  wkWinners.forEach((w) => {
    const { id, name, faction } = w.entry;
    w.official.military = w.score;
    if (w.offspring) {
      w.official.age = w.offspring.age;
      attachBirthFamily(state, w.official, w.offspring);
    }
    if (!usedNames.has(name)) usedNames.add(name);
    w.official.wukeWaiting = true;
    state.officials[id] = w.official;
    wkTalentPool.push({
      id, name, faction, source: '武科举人', inHanlinWaiting: false, inWukeWaiting: true,
      personality: w.official.personality, entryYear: state.year,
    });
    rankCandidates.push(w.entry);
  });
  const ranked = rankWukeAdmitted(rankCandidates);
  for (const r of ranked) {
    const entry = state.talentPool?.find((t) => t.id === r.id);
    if (entry) { entry.wukeRank = r.rank; entry.wukeTier = r.tier; }
    const jinshi = state.officials[r.id];
    if (!jinshi) continue;
    jinshi.wukeTier = r.tier;
    if (r.tier === '一甲') {
      jinshi.wukeWaiting = false;
      jinshi.officeLabel = '武英院翊威郎·候选待缺';
      if (entry) entry.inWukeWaiting = false;
    } else {
      jinshi.officeLabel = '武英院承节郎·待诏';
    }
  }
  recordWukejuRecord(state, '武正科', ranked.map((r) => ({
    name: r.name, faction: r.faction as FactionId, rank: r.rank, tier: r.tier,
  })));
  addChronicle(state, '军务',
    `枢密院武英院三年一科放榜，录武进士${WUKE_ZHENG_QUOTA}名：武一甲入武英院候缺，二三甲入武英院待诏，教习散馆后补官。`);
  // 宗支应试——武举届全员参加武举，按武略排名至多取2名，派生 RNG、零主漂移
  runDynasticKinExam(state, usedNames, '武');
}

export type FinanceActionType =
  | 'land_survey'    // 清丈某道隐田
  | 'water_works'    // 水利屯田（增粮与税基）
  | 'fortify_border' // 修筑边城马场
  | 'relieve_disaster'// 赈济灾道
  | 'settle_refugees'// 招抚流民充作税基
  | 'commercial_tax'  // 商税（常设第二收入：钞关榷税，每季可征，伤豪强与商民）
  | 'register_population' // 编审人丁（跨季工程，竣工时清查隐丁入册并抬高夏秋两税人丁部分）
  | 'confiscate_corruption' // 查抄贪腐（常设第二收入：抄没贪官家产，须有实据）
  | 'extra_levy'    // 加征杂税（救急但伤民心与终局扣分）
  | 'green_sprout'  // 青苗法：春夏放贷，秋税季连本带息收回
  | 'buy_grain'     // 常平仓平籴：银→粮
  | 'sell_grain'    // 常平仓平粜：粮→银
  | 'recruit';      // 征兵：镇军募本道/跨道流民，边军禁军募良民（daoId 为目标道）

/** 征兵选项：source=来源，count=本次请求兵额（实际按三重约束裁剪） */
export interface RecruitOptions {
  source: import('../types/game').RecruitSource;
  count?: number;
}

export function performFinanceAction(
  prevState: GameState,
  action: FinanceActionType,
  daoId?: DaoId,
  recruitOptions?: RecruitOptions
): GameState {
  const state = cloneState(prevState);
  const dao = daoId ? state.daos[daoId] : undefined;

  if (action === 'land_survey' && dao) {
    // 清丈改跨季工程——下令当季只扣银登记，次季季末统一结算成效
    const pending = state.pendingProjects ?? [];
    if (pending.some((p) => p.daoId === dao.id && p.status !== 'done')) {
      state.toastMessage = `${dao.name}已有在办工程，一季只可兴一项。`;
      return state;
    }
    if (!paySilver(state, financeCost('land_survey'), `${dao.name}清丈`)) return state;
    const plan = projectPlan(dao.id, 'land_survey');
    state.pendingProjects = [...pending, {
      id: `proj_land_${state.turn}_${dao.id}`,
      daoId: dao.id,
      type: 'land_survey',
      orderedTurn: state.turn,
      dueTurn: state.turn + plan.seasons,
      seasons: plan.seasons,
      distanceTier: plan.distanceTier,
      silverSpent: 2500 * ECONOMY_SCALE,
      status: 'in_progress',
    }];
    recordFinanceDeed(state, 'land_survey', 'ordered', `司农寺承办清丈，${plan.distanceTier}工期${plan.seasons}季`, dao.id);
    addChronicle(state, '政事', `敕司农寺于${dao.name}清丈田亩（户部主议），工料已拨；${plan.distanceTier}道远，约${plan.seasons}季告成。`);
    state.toastMessage = `${dao.name}清丈已兴工，${plan.distanceTier}工期${plan.seasons}季，届期季末成效入账。`;
  } else if (action === 'water_works' && dao) {
    const pending = state.pendingProjects ?? [];
    if (pending.some((p) => p.daoId === dao.id && p.status !== 'done')) {
      state.toastMessage = `${dao.name}已有在办工程，一季只可兴一项。`;
      return state;
    }
    if (!paySilver(state, financeCost('water_works'), `${dao.name}水利屯田`)) return state;
    const plan = projectPlan(dao.id, 'water_works');
    state.pendingProjects = [...pending, {
      id: `proj_water_${state.turn}_${dao.id}`,
      daoId: dao.id,
      type: 'water_works',
      orderedTurn: state.turn,
      dueTurn: state.turn + plan.seasons,
      seasons: plan.seasons,
      distanceTier: plan.distanceTier,
      silverSpent: 4000 * ECONOMY_SCALE,
      status: 'in_progress',
    }];
    recordFinanceDeed(state, 'water_works', 'ordered', `工部主议、司农寺拨款，${plan.distanceTier}工期${plan.seasons}季`, dao.id);
    addChronicle(state, '政事', `工部议于${dao.name}兴修水利屯田，司农寺拨款；${plan.distanceTier}道远，约${plan.seasons}季告成。`);
    state.toastMessage = `${dao.name}水利已兴工，${plan.distanceTier}工期${plan.seasons}季，届期季末粮储入账。`;
  } else if (action === 'fortify_border' && dao) {
    // 修城马场亦改跨季：工部主议、司农寺拨款，道里远近定工期
    const pending = state.pendingProjects ?? [];
    if (pending.some((p) => p.daoId === dao.id && p.status !== 'done')) {
      state.toastMessage = `${dao.name}已有在办工程，一季只可兴一项。`;
      return state;
    }
    if (!paySilver(state, financeCost('fortify_border'), `${dao.name}城防`)) return state;
    const plan = projectPlan(dao.id, 'fortify_border');
    state.pendingProjects = [...pending, {
      id: `proj_fort_${state.turn}_${dao.id}`,
      daoId: dao.id,
      type: 'fortify_border',
      orderedTurn: state.turn,
      dueTurn: state.turn + plan.seasons,
      seasons: plan.seasons,
      distanceTier: plan.distanceTier,
      silverSpent: 4500 * ECONOMY_SCALE,
      status: 'in_progress',
    }];
    recordFinanceDeed(state, 'fortify_border', 'ordered', `工部主议、司农寺拨款缮城，${plan.distanceTier}工期${plan.seasons}季`, dao.id);
    addChronicle(state, '军务', `工部议于${dao.name}整修边城堡寨与马场，司农寺拨款；${plan.distanceTier}道远，约${plan.seasons}季告成。`);
    state.toastMessage = `${dao.name}城防工程已兴工，${plan.distanceTier}工期${plan.seasons}季，届期季末见效。`;
  } else if (action === 'relieve_disaster' && dao) {
    if (!dao.disaster || dao.disasterRelieved) {
      state.toastMessage = dao?.disasterRelieved ? `${dao.name}已赈济，无需重复。` : `${dao.name}当前无灾情。`;
      return state;
    }
    // V1.2平衡：赈济以粮为主、银为辅；统一走 relieveDisaster 以便台账与大朝会口径一致。
    // 成本按灾级缩放（小灾约1/3、中灾2/3、大灾全额），与急递折/勘灾折/大朝会同真相源。
    const relief = reliefCostFor(severityOf(dao));
    const outlineAdj = sinongOutlineReliefAdjustment(state);
    const reliefSilver = Math.max(1, Math.round(relief.silver * outlineAdj.costMultiplier));
    const reliefGrain = Math.max(1, Math.round(relief.grain * outlineAdj.costMultiplier));
    if (state.treasury < reliefSilver || state.grain < reliefGrain) {
      state.toastMessage = `开仓赈济${severityOf(dao) === 'large' ? '大灾' : severityOf(dao) === 'medium' ? '中灾' : '小灾'}需银 ${reliefSilver.toLocaleString()}两及粮 ${reliefGrain.toLocaleString()}石。`;
      return state;
    }
    if (!relieveDisaster(state, dao.id, {
      silver: reliefSilver,
      grain: reliefGrain,
      morale: relief.morale + outlineAdj.moraleBonus,
    })) {
      state.toastMessage = `${dao.name}赈济未能成行。`;
      return state;
    }
    recordFinanceDeed(state, 'relieve_disaster', 'instant', `开仓赈济${dao.disaster}${outlineAdj.note ? `，${outlineAdj.note}` : ''}`, dao.id);
    addChronicle(state, '灾异', `司农寺奉旨开仓，赈${dao.name}${dao.disaster}，民心大安。`, true);
    state.toastMessage = `已向${dao.name}拨款开仓赈济${dao.disaster}${outlineAdj.note ? `；${outlineAdj.note}` : ''}。`;
  } else if (action === 'settle_refugees' && dao) {
    // V1.2平衡：招抚同样改为以粮为主，使丰年积粮可转化为安民成效
    if (state.grain < 160000 || state.treasury < 12000) {
      state.toastMessage = '招抚流民需银 12,000两与粮 160,000石。';
      return state;
    }
    state.treasury -= 12000;
    state.grain -= 160000;
    let settled = 0;
    // 司农寺卿经办招抚：治才高则归农者众，贪腐废弛则事倍功半
    const settleRatio = clamp(0.65 * sinongQingFactor(state) + sinongOutlineRefugeeBonus(state), 0.3, 0.9);
    Object.values(state.counties).forEach((c) => {
      if (c.daoId === dao.id && c.refugees > 0) {
        const s = Math.round(c.refugees * settleRatio);
        c.refugees -= s;
        settled += s;
        c.morale = clamp(c.morale + 5, 0, 100);
        c.security = clamp(c.security + 5, 0, 100);
        // 招抚归农即真正入册，入册丁口是本系统唯一新增来源；非军寨同时抬税基。
        c.registeredPop = (c.registeredPop ?? Math.round(c.taxBase * 12)) + s;
        if (!c.isFrontierFort) c.taxBase += Math.round(s * 0.08);
        if (c.manUnrest) c.manUnrest = Math.max(0, c.manUnrest - 22);
      }
    });
    state.rebellionPressure = Math.max(0, state.rebellionPressure - 6);
    if (settled > 0) {
      recordRefugeeCurrent(state, dao.id, 'court', settled);
      applyAuthorityOutcome(state, settled >= 3000 ? 'great' : 'good');
      adjustFavor(state, 'qingliu', 1);
      adjustFavor(state, 'haoqiang', -1);
      adjustFavor(state, 'shijia', -1);
    }
    recordFinanceDeed(state, 'settle_refugees', 'instant', `招抚流民${settled}人入册垦荒`, dao.id);
    addChronicle(state, '政事', `司农寺于${dao.name}发粮招抚流民 ${settled} 人归农入册，渐充税基，朝廷威柄稍振。`);
    state.toastMessage = `已于${dao.name}招抚流民 ${settled} 人入册安居。`;
  } else if (action === 'register_population' && dao) {
    // 编审人丁改跨季工程——下令当季只扣银登记，届期季末统一结算隐丁入册。
    const pending = state.pendingProjects ?? [];
    if (pending.some((p) => p.daoId === dao.id && p.status !== 'done')) {
      state.toastMessage = `${dao.name}已有在办工程，一季只可兴一项。`;
      return state;
    }
    if (!paySilver(state, financeCost('register_population'), `${dao.name}编审人丁`)) return state;
    const plan = projectPlan(dao.id, 'register_population');
    state.pendingProjects = [...pending, {
      id: `proj_pop_${state.turn}_${dao.id}`,
      daoId: dao.id,
      type: 'register_population',
      orderedTurn: state.turn,
      dueTurn: state.turn + plan.seasons,
      seasons: plan.seasons,
      distanceTier: plan.distanceTier,
      silverSpent: financeCost('register_population'),
      status: 'in_progress',
    }];
    recordFinanceDeed(state, 'register_population', 'ordered', `户部主议、司农寺承办编审，${plan.distanceTier}工期${plan.seasons}季`, dao.id);
    addChronicle(state, '政事', `敕司农寺于${dao.name}编审人丁（户部主议），工料已拨；${plan.distanceTier}道远，约${plan.seasons}季告成。`);
    state.toastMessage = `${dao.name}编审已兴工，${plan.distanceTier}工期${plan.seasons}季，届期季末隐丁入册。`;
  } else if (action === 'commercial_tax') {
    // 常设收入一：商税榷课。每季一次（通用节流），避免连点刷国库。
    const scopeKey = turnActionKey(state.turn, 'commercial_tax');
    if (isTurnActionUsed(state, scopeKey)) {
      state.toastMessage = '本季已于商埠榷课，商税须待来季再征。';
      return state;
    }
    const hubuOff = state.centralOffices.hubu.holderId ? state.officials[state.centralOffices.hubu.holderId] : undefined;
    const merchantHubs = Object.values(state.counties).filter((c) => !c.isFrontierFort).length;
    const taxBase = 52000 + merchantHubs * 840 + Math.round(state.nationalMorale * 160);
    // 豪强掌户部则税吏多为其所庇，实收打折；清流掌部则稽核较严（六部派系效率统一口径）
    const hubuFactor = hubuFactionFactor(state);
    // 商力疲劳只按最近四季计，停征后逐渐恢复（原累计总次数永不恢复，与设定矛盾）
    const recentTurns = (state.legacy.commercialTaxTurns ?? []).filter((t) => state.turn - t < 4);
    const fatigue = Math.max(0.45, 1 - recentTurns.length * 0.07);
    const collected = Math.max(12000, Math.round(taxBase * hubuFactor * fatigue));
    state.treasury += collected;
    state.legacy.commercialTaxSeasons = (state.legacy.commercialTaxSeasons ?? 0) + 1;
    state.legacy.commercialTaxTurns = [...recentTurns, state.turn].slice(-4);
    state.legacy.commercialTaxTotal = (state.legacy.commercialTaxTotal ?? 0) + collected;
    state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor - 5, 0, 100);
    state.factions.shijia.favor = clamp(state.factions.shijia.favor - 2, 0, 100);
    Object.values(state.counties).forEach((c) => {
      c.morale = clamp(c.morale - 2, 5, 100);
    });
    markTurnAction(state, scopeKey);
    recordFinanceDeed(state, 'commercial_tax', 'instant', `榷课得银${collected.toLocaleString()}两`);
    addChronicle(state, '政事', `敕户部于商埠水陆要津榷课抽分，得商税 ${collected.toLocaleString()} 两；豪强怨望，商民略有烦言。`);
    state.toastMessage = `商税入库 ${collected.toLocaleString()} 两（豪强好感${getQualitativeFavorDelta(-5)}，民心微降，连征递减）。`;
  } else if (action === 'confiscate_corruption') {
    // 常设收入二：查抄贪腐。每季一次（通用节流），避免一季清空贪腐池。
    const scopeKey = turnActionKey(state.turn, 'confiscate_corruption');
    if (isTurnActionUsed(state, scopeKey)) {
      state.toastMessage = '本季已行追赃，查抄须待来季再举。';
      return state;
    }
    // 查抄贪腐接入统一证据口径——须有查实案、外朝硬据，或至少两条已移交法司的未过期密档。
    const hasHardGraftEvidence = (o: Official): boolean => {
      if ((state.impeachments ?? []).some((c) => c.targetOfficialId === o.id && c.result === 'substantiated')) return true;
      const notes = [...(o.dossierNotes ?? []), ...(o.hiddenSecrets ?? [])].join(' ');
      if (evidenceTextIsHard(notes)) return true;
      const refKey = `official:${o.id}`;
      return (state.intelligence?.surveillanceLog ?? []).filter((l) =>
        (l.refKeys ?? []).includes(refKey) && !l.fabricated && !isIntelStale(state, l)
        && getDossierStatus(state, l) === '已移交法司',
      ).length >= 2;
    };
    const candidates = Object.values(state.officials).filter(
      (o) => o.status === 'active' && o.corruption >= 45 && hasHardGraftEvidence(o)
    );
    const countyTargets = Object.values(state.counties).filter((c) => c.magistrateCorruption >= 58 && !c.vacantSeasons);
    if (candidates.length === 0 && countyTargets.length === 0) {
      state.toastMessage = '朝野暂无查有实据的贪员，需先遣御史或中使探明底细，方可抄没追赃。';
      return state;
    }
    let seized = 0;
    let targetName = '';
    if (candidates.length > 0) {
      const worst = [...candidates].sort((a, b) => b.corruption - a.corruption)[0];
      seized = Math.round(2200 + worst.corruption * 95 + worst.prestige * 25);
      targetName = worst.name;
      worst.corruption = Math.max(10, worst.corruption - 30);
      const fac = state.factions[worst.faction];
      fac.favor = clamp(fac.favor - 9, 0, 100);
      fac.eventModifier -= 5;
      worst.loyalty = clamp(worst.loyalty - 12, 0, 100);
      state.legacy.corruptionCasesHandled += 1;
    } else {
      const worst = [...countyTargets].sort((a, b) => b.magistrateCorruption - a.magistrateCorruption)[0];
      seized = Math.round(1800 + worst.magistrateCorruption * 72);
      targetName = `${worst.name}县令`;
      worst.magistrateCorruption = Math.max(10, worst.magistrateCorruption - 26);
      state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor - 7, 0, 100);
      state.legacy.corruptionCasesHandled += 1;
    }
    state.treasury += seized;
    state.legacy.confiscationTotal = (state.legacy.confiscationTotal ?? 0) + seized;
    Object.values(state.officials).forEach((o) => {
      if (o.status === 'active') o.loyalty = clamp(o.loyalty - 2, 0, 100);
    });
    markTurnAction(state, scopeKey);
    recordFinanceDeed(state, 'confiscate_corruption', 'instant', `查抄${targetName}追赃${seized.toLocaleString()}两`);
    addChronicle(state, '人事', `据实查抄${targetName}贪墨家产，追赃 ${seized.toLocaleString()} 两入官；百官颇有寒心之议。`, true);
    state.toastMessage = `追赃 ${seized.toLocaleString()} 两入库（吏治加分，涉事派系与百官忠诚下降）。`;
  } else if (action === 'extra_levy') {
    // 加征杂税每季一次（通用节流），避免同季连点无限入银。
    const scopeKey = turnActionKey(state.turn, 'extra_levy');
    if (isTurnActionUsed(state, scopeKey)) {
      state.toastMessage = '本季已加征杂税，苛敛不可再叠加。';
      return state;
    }
    markTurnAction(state, scopeKey);
    const raised = financeCost('extra_levy');
    state.treasury += raised;
    state.emperor.excessiveTaxCount += 1;
    Object.values(state.counties).forEach((c) => {
      c.morale = clamp(c.morale - 7, 5, 100);
      c.refugees += 22;
    });
    // 平衡 C-甲：加征杂税叛乱增量 +10 → +6；附带后果（民心−7/流民+22/豪强好感−10）与赤字、季末回落均不变
    state.rebellionPressure = clamp(state.rebellionPressure + 6, 0, 100);
    state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor - 10, 0, 100);
    state.legacy.notableFaults.push(`${state.emperor.eraName}${formatYear(state.year)}滥征杂税以补国库`);
    recordFinanceDeed(state, 'extra_levy', 'instant', `加征杂税得银${raised.toLocaleString()}两`);
    addChronicle(state, '政事', `因国库吃紧加征杂税得银 ${raised.toLocaleString()} 两，天下民心受挫、流民滋长。`, true);
    tagRecentChronicle(state, 'indiscretion', '加征杂税');
    state.toastMessage = `强征杂税得银 ${raised.toLocaleString()} 两，民心与流民态势恶化。`;
  } else if (action === 'green_sprout') {
    // 青苗法：春夏放贷给本道各县，秋税季连本带息收回，灾年豁免；豪强掌司则利息被截留。
    // 每季一次（通用节流），避免同季连点叠加贷款与派系好感。
    if (state.season === '秋' || state.season === '冬') {
      state.toastMessage = '青苗钱谷于春夏青黄不接时发放，秋冬不宜新放。';
      return state;
    }
    if (!dao) { state.toastMessage = '须先择一道。'; return state; }
    const scopeKey = turnActionKey(state.turn, 'green_sprout');
    if (isTurnActionUsed(state, scopeKey)) {
      state.toastMessage = '本季青苗钱已放，须待来季再行。';
      return state;
    }
    markTurnAction(state, scopeKey);
    const principal = financeCost('green_sprout');
    if (!paySilver(state, principal, `${dao.name}青苗本钱`)) return state;
    const counties = Object.values(state.counties).filter((c) => c.daoId === daoId);
    const perCounty = Math.round(principal / Math.max(1, counties.length));
    counties.forEach((c) => { c.greenSproutLoan = (c.greenSproutLoan ?? 0) + perCounty; c.greenSproutTurn = state.turn; });
    state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 2, 0, 100);
    state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor - 2, 0, 100);
    recordFinanceDeed(state, 'green_sprout', 'instant', `${dao.name}青苗放贷本钱${principal.toLocaleString()}两，秋后收息`, dao.id);
    addChronicle(state, '政事', `司农寺于${dao.name}行青苗法，春贷本钱 ${principal.toLocaleString()} 两，秋税季连本带息收回。`, true);
    state.toastMessage = `${dao.name}青苗钱已放，本钱 ${principal.toLocaleString()} 两，秋后收息。`;
  } else if (action === 'buy_grain' || action === 'sell_grain') {
    // 常平仓本义：丰年谷贱则增价平籴，灾年谷贵则减价平粜；官价固定 3 两/石。
    // 灾情须已奏报或勘实才可由朝廷据以开粜，避免瞒报灾情被玩家当作隐藏套利信息。
    const base = financeCost(action);
    const officialPrice = 3; // 两/石
    const knownDisasterDao = !!dao && !!dao.disaster && !dao.disasterRelieved && (dao.disasterReported || dao.disasterVerified);
    if (action === 'buy_grain') {
      if (knownDisasterDao) { state.toastMessage = '灾年谷贵，官仓不宜平籴；宜开仓平粜济民。'; return state; }
      if (state.treasury < base) { state.toastMessage = '国库银两不足，无从平籴。'; return state; }
      const grain = Math.round(base / officialPrice);
      state.treasury -= base;
      state.grain += grain;
      Object.values(state.counties).filter((c) => c.daoId === daoId).forEach((c) => { c.morale = clamp(c.morale + 2, 0, 100); });
      state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor - 2, 0, 100);
      recordFinanceDeed(state, 'buy_grain', 'instant', `平籴：以银${base.toLocaleString()}两按官价${officialPrice}两/石收粮${grain.toLocaleString()}石`, daoId);
      state.toastMessage = `平籴告成：出库银 ${base.toLocaleString()} 两，按官价入仓粮 ${grain.toLocaleString()} 石，民心稍安。`;
    } else {
      if (!knownDisasterDao) { state.toastMessage = '丰年谷贱，官仓不宜平粜；宜平籴储粮以备荒。'; return state; }
      if (state.grain < base / officialPrice) { state.toastMessage = '仓粮不足，无从平粜。'; return state; }
      const grain = Math.round(base / officialPrice);
      const silver = Math.round(grain * officialPrice);
      state.grain -= grain;
      state.treasury += silver;
      // totalRefugees 是县级流民汇总值，须改县实体；直接改汇总值会被 recomputeNationalStats 覆盖。
      let reliefLeft = 200;
      Object.values(state.counties).forEach((c) => {
        if (reliefLeft <= 0 || c.daoId !== daoId || c.isFrontierFort) return;
        const cut = Math.min(c.refugees, reliefLeft);
        c.refugees = Math.max(0, c.refugees - cut);
        reliefLeft -= cut;
      });
      recordFinanceDeed(state, 'sell_grain', 'instant', `平粜：按官价${officialPrice}两/石出粮${grain.toLocaleString()}石得银${silver.toLocaleString()}两`, daoId);
      state.toastMessage = `平粜告成：按官价出仓粮 ${grain.toLocaleString()} 石，得银 ${silver.toLocaleString()} 两，流民稍辑。`;
    }
  } else if (action === 'recruit' && dao && recruitOptions) {
    // 征兵入口：镇军募流民（本道优先，可跨道），边军/禁军只募良民。
    // 三重约束：① 每季 ≤ 在册丁 0.5%；② 实际可募流民/丁口；③ 兵额上限缺口。
    const source = recruitOptions.source;
    const cap = dao.armyType === '边军' ? 60000 : dao.armyType === '禁军' ? 50000 : 40000;
    const slot = Math.max(0, cap - dao.troops);
    if (slot <= 0) { state.toastMessage = `${dao.name}兵额已满，无从募兵。`; return state; }
    // 每季一次节流（按目标道 scope）
    const scopeKey = turnActionKey(state.turn, 'recruit', dao.id);
    if (isTurnActionUsed(state, scopeKey)) { state.toastMessage = `${dao.name}本季已募兵，须待来季。`; return state; }
    // 兵种准入：流民只能入镇军；良民可入镇军/边军/禁军
    if ((source === 'stream' || source === 'cross_stream') && dao.armyType !== '镇军') {
      state.toastMessage = '流民只能编入镇军；边军与禁军须募良民。'; return state;
    }
    // 丁口约束：0.5% 在册丁（含边地军管堡寨。军管非无人区，有丁可就地应募；兵籍仍归本道）
    const localCounties = Object.values(state.counties).filter((c) => c.daoId === dao.id);
    const registeredPop = localCounties.reduce((a, c) => a + (c.registeredPop ?? 0), 0);
    const quota = Math.max(1, Math.round(registeredPop * 0.005));
    // 可募规模：流民按县实体 refugees；良民按在册丁（不实际扣丁，只以民心/流民风险表现）
    let available = 0;
    if (source === 'stream') {
      available = localCounties.reduce((a, c) => a + (c.refugees ?? 0), 0);
    } else if (source === 'cross_stream') {
      available = Object.values(state.counties)
        .filter((c) => !c.isFrontierFort && c.daoId !== dao.id)
        .reduce((a, c) => a + (c.refugees ?? 0), 0);
    } else {
      available = registeredPop; // 良民来源充足，实际由 quota 与兵额限制
    }
    if (available <= 0) {
      state.toastMessage = source === 'civilian' ? '本道无良民可募。' : '无流民可募。';
      return state;
    }
    const requested = Math.max(1, Math.round(recruitOptions.count ?? quota));
    const count = Math.min(requested, quota, slot, available);
    if (count <= 0) { state.toastMessage = '本无可募之额。'; return state; }
    // 费用：流民 1.2 两/人×尺度（实收 24 两/人），跨道加 30% 脚价；良民 2 两/人×尺度
    const perHead = source === 'civilian' ? 2 * ECONOMY_SCALE : 1.2 * ECONOMY_SCALE * (source === 'cross_stream' ? 1.3 : 1);
    const totalCost = Math.round(perHead * count);
    if (!paySilver(state, totalCost, `${dao.name}募兵${count}人`)) return state;
    // 落地：兵额增加（流民计 drafteeRatio，良民不计）
    dao.troops += count;
    if (source !== 'civilian') {
      const nextRatio = Math.min(0.5, (dao.drafteeRatio ?? 0) + count / cap);
      dao.drafteeRatio = nextRatio;
      // 从来源县扣流民；本道优先，跨道则从流民最多的县依次扣
      let left = count;
      const sourceCounties = source === 'stream'
        ? [...localCounties].sort((a, b) => (b.refugees ?? 0) - (a.refugees ?? 0))
        : Object.values(state.counties).filter((c) => !c.isFrontierFort && c.daoId !== dao.id)
            .sort((a, b) => (b.refugees ?? 0) - (a.refugees ?? 0));
      for (const c of sourceCounties) {
        if (left <= 0) break;
        if ((c.refugees ?? 0) <= 0) continue;
        const cut = Math.min(c.refugees ?? 0, left);
        c.refugees = (c.refugees ?? 0) - cut;
        c.security = clamp(c.security + 1, 0, 100);
        left -= cut;
      }
    } else {
      // 良民入伍：普通县民心微降、流民风险微升；军管堡寨有丁可征，但不应因此生出流民
      localCounties.forEach((c) => {
        c.morale = clamp(c.morale - 1, 0, 100);
        if (!c.isFrontierFort) c.refugees = (c.refugees ?? 0) + 1;
      });
    }
    markTurnAction(state, scopeKey);
    if (source !== 'civilian') recordRefugeeCurrent(state, dao.id, 'court', count);
    const srcLabel = source === 'civilian' ? '良民' : source === 'cross_stream' ? '跨道流民' : '本道流民';
    recordFinanceDeed(state, 'recruit', 'instant', `${dao.name}募${srcLabel}${count}人，费银${totalCost.toLocaleString()}两`, dao.id);
    addChronicle(state, '军务', `${dao.name}募${srcLabel} ${count} 人入伍${source !== 'civilian' ? '（新募未习战，战力暂折）' : ''}。`, true);
    state.toastMessage = `${dao.name}募得${srcLabel} ${count} 人，费银 ${totalCost.toLocaleString()} 两${source !== 'civilian' ? '；新兵需数季训练方成劲旅。' : '。'}`;
  }

  recomputeNationalStats(state);
  calculateAllFactionPowers(state);
  return state;
}

// 9. 宗正寺与清宁殿操作
export type RoyalActionType =
  | 'rest_emperor'     // 清宁殿静养圣体
  | 'visit_consort'    // 临幸后宫（遵循生育窗口、胎次与6季冷却）
  | 'designate_heir'   // 宗正寺立储
  | 'educate_child'    // 为童子/少年皇子择师教养
  | 'request_marriage' // 下诏海选赐婚：宗正寺遍择良士，下季呈报名册由皇帝钦点
  | 'regency'          // 皇太子监国：每季一次，代阅常折
  | 'confine_royal'    // 圈禁宗室：压低夺嫡隐患
  | 'release_royal'    // 解除圈禁
  | 'request_peerage'  // 宗正寺奏请封王（旧档成年未封者补办）
  | 'arrange_residence'; // 2026-12-05 宗正寺常设：为已封王未定居者安排就藩

export function performRoyalAction(
  prevState: GameState,
  action: RoyalActionType,
  targetId?: string,
  extraFaction?: FactionId
): GameState {
  const state = cloneState(prevState);
  const rng = new SeededRng(state.rngSeed);

  if (action === 'request_marriage' && targetId) {
    // 下诏海选：宗正寺遍择良士，下季呈报名册。不扣任何忠诚好感。
    orderMarriageSearch(state, targetId, rng);
    state.rngSeed = rng.seed;
    return state;
  }

  if (action === 'rest_emperor') {
    if (state.emperor.lastRestTurn === state.turn) {
      state.toastMessage = '本季已经静养调理，太医劝勿再进补，暂待来季。';
      return state;
    }
    state.emperor.lastRestTurn = state.turn;
    state.emperor.health = clamp(state.emperor.health + 8, 10, 100);
    state.emperor.consecutiveOverwork = 0;
    state.emperor.pulseNote = getPulseDiagnosis(state.emperor.health, state.emperor.age, 0);
    addChronicle(state, '宗室', '帝于清宁殿暂歇理政、延太医调理气血，圣体渐安。');
    state.toastMessage = '已静养调理圣体，太医脉案转佳（本季已用）。';
  } else if (action === 'visit_consort' && targetId) {
    const consort = state.consorts.find((c) => c.id === targetId && c.alive);
    if (!consort) return state;
    if (consort.lastVisitTurn === state.turn) {
      state.toastMessage = `本季已临幸${consort.name}，恩宠不可频仍，暂待来季。`;
      return state;
    }
    consort.lastVisitTurn = state.turn;
    consort.favor = clamp(consort.favor + 6, 0, 100);
    consort.resentment = clamp((consort.resentment ?? 0) - 4, 0, 100); // 承恩消怨
    state.factions[consort.familyFaction].favor = clamp(state.factions[consort.familyFaction].favor + 2, 0, 100);

    const totalImperialChildren = state.royals.filter(
      (r) => (r.relation === '皇子' || r.relation === '皇女') && r.alive
    ).length;
    const canConceive =
      totalImperialChildren < MAX_IMPERIAL_CHILDREN &&
      state.emperor.age <= 60 &&
      consort.age >= 14 &&
      consort.age < 40 &&
      consort.births < consort.maxBirths &&
      consort.cooldownSeasons === 0 &&
      !consort.pregnantSeasons;

    if (canConceive) {
      const baseProb = consort.age <= 30 ? 0.55 : 0.22;
      const healthMod = consort.health >= 70 ? 1.0 : 0.65;
      if (rng.chance(baseProb * healthMod)) {
        consort.pregnantSeasons = 1;
        addChronicle(state, '宗室', `喜讯传出：${consort.name}已有身孕，太医院严加调护。`);
        recordPersonageEvent(state, consort.id, '太医诊得喜脉，已有身孕，严加调护。', '诞育');
        state.toastMessage = `临幸${consort.name}，太医诊得喜脉，已有身孕！`;
      } else {
        // 体虚判定
        if (rng.chance(0.2)) {
          consort.health = clamp(consort.health - 6, 20, 100);
        }
        state.toastMessage = `夜宿${consort.name}宫中，琴瑟和鸣（本期未孕）。`;
      }
    } else {
      state.toastMessage = `探视${consort.name}，恩宠有加（${consort.pregnantSeasons ? '怀胎调养中' : consort.cooldownSeasons > 0 ? `产后调养尚余${consort.cooldownSeasons}季` : '已达生育窗口或胎次限制'}）。`;
    }
  } else if (action === 'designate_heir' && targetId) {
    const prince = state.royals.find((r) => r.id === targetId && r.alive && r.relation === '皇子');
    if (!prince || prince.age < 16) {
      state.toastMessage = '皇子须年满十六岁成年后方可册立为皇太子。';
      return state;
    }
    // 幂等——已是太子则不再重复加好感/后族势力；且每季只立储一次，防反复改立刷好感。
    if (prince.isCrownPrince) {
      state.toastMessage = `${prince.name}已正位东宫，无须重复册立。`;
      return state;
    }
    const scopeKey = turnActionKey(state.turn, 'designate_heir');
    if (isTurnActionUsed(state, scopeKey)) {
      state.toastMessage = '本季已行立储之事，国本不可数易，须待来季。';
      return state;
    }
    markTurnAction(state, scopeKey);
    state.royals.forEach((r) => {
      if (r.isCrownPrince && r.id !== prince.id) {
        // 易储是对旧太子潜邸的强冲击，直接破滞回
        notePrincelyHouse(state, r.id, 'resentful', true);
        r.isCrownPrince = false;
        r.title = '亲王';
        r.portrait = pickPortrait(ROYAL_PORTRAITS['皇子']);
        state.legacy.royalStrifeOccurred = true; // 易储易生夺嫡之隙
        recordPersonageEvent(state, r.id, `被废太子之位，降为亲王，易储生夺嫡之隙。`, '封爵');
      }
    });
    // 新储若已就藩，召回京师并归还食邑。
    const recallNote = recallPrinceFromFief(state, prince);
    prince.isCrownPrince = true;
    prince.title = '皇太子';
    prince.portrait = pickPortrait(ROYAL_PORTRAITS['太子']);
    recordPersonageEvent(state, prince.id, `奉诏册立为皇太子，以定国本。`, '立储');
    // 立储是新储潜邸的强冲击，直接破滞回
    notePrincelyHouse(state, prince.id, 'active', true);
    // 立嫡以长——皇后父族（后族）势力决定派系加成幅度
    const mother = state.consorts.find((c) => c.id === prince.motherId);
    const motherClan = mother ? state.consortClans?.[mother.id] : undefined;
    const clanPower = motherClan?.power ?? 0;
    const legitBonus = prince.isLegitimate === true ? Math.round(2 + clanPower / 20) : 0;
    state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 6 + legitBonus, 0, 100);
    state.factions.shijia.favor = clamp(state.factions.shijia.favor + 4 + legitBonus, 0, 100);
    if (motherClan) {
      motherClan.power = clamp(motherClan.power + 5, 0, 100);
      addChronicle(state, '宗室', `嫡子${prince.name}正位东宫，外家${motherClan.name}与有荣焉，势焰稍长。`);
    }
    // 师承长线：储君师出某派，则该派因"帝师"之望额外结好，他派微妒
    if (prince.tutorFaction && prince.tutorFaction !== 'imperial') {
      state.factions[prince.tutorFaction].favor = clamp(state.factions[prince.tutorFaction].favor + 3, 0, 100);
      addChronicle(state, '宗室', `皇太子${prince.name}师出${FACTION_META[prince.tutorFaction].name}，东宫师承之谊直接影响朝局。`);
    }
    // 宗室共用六性格：强硬储君刚愎难制；未得立的强硬亲王滋生异动
    if (prince.personality === 'strong') {
      state.legacy.royalStrifeOccurred = true;
      state.rebellionPressure = clamp(state.rebellionPressure + 4, 0, 100);
      addChronicle(state, '宗室', `皇太子${prince.name}性情强硬，刚愎自用，东宫僚属忧其异日难制。`, true);
      state.toastMessage = `已册立${prince.name}为皇太子。然其性情强硬，恐将来刚愎难制。`;
    } else {
      state.toastMessage = `已正式册立${prince.name}为皇太子！`;
    }
    const rivalStrong = state.royals.find(
      (r) => r.id !== prince.id && r.alive && r.relation === '皇子' && r.age >= 16 && r.personality === 'strong' && !r.isCrownPrince
    );
    if (rivalStrong) {
      state.legacy.royalStrifeOccurred = true;
      state.rebellionPressure = clamp(state.rebellionPressure + 3, 0, 100);
      addChronicle(state, '宗室', `亲王${rivalStrong.name}性情强硬，见储位旁落，暗蓄异志，宗室隐患暗生。`, true);
    }
    if (prince.personality !== 'strong') addChronicle(state, '宗室', `册立皇子${prince.name}为皇太子，以定国本。`, true);
  } else if (action === 'educate_child' && targetId && extraFaction) {
    const child = state.royals.find((r) => r.id === targetId && r.alive);
    if (!child || child.age < 7) {
      state.toastMessage = '皇嗣须满七岁进入童子期方可择师教养。';
      return state;
    }
    // 幂等——已择师则不再重复加资质/派系好感；同一皇嗣每季只择师一次。
    if (child.tutorFaction) {
      state.toastMessage = `${child.name}已延师授业，无须重复择师。`;
      return state;
    }
    const scopeKey = turnActionKey(state.turn, 'educate_child', targetId);
    if (isTurnActionUsed(state, scopeKey)) {
      state.toastMessage = `${child.name}本季已议择师，须待来季。`;
      return state;
    }
    markTurnAction(state, scopeKey);
    child.tutorFaction = extraFaction;
    // 成年皇子就学属白名单输入；未成年不入潜邸层
    notePrincelyHouse(state, child.id, 'active');
    child.talent = clamp(child.talent + rng.int(4, 9), 20, 99);
    state.factions[extraFaction].favor = clamp(state.factions[extraFaction].favor + 4, 0, 100);
    addChronicle(state, '宗室', `延请${FACTION_META[extraFaction].name}名宿为${child.name}讲学授业，资质渐长。`);
    state.toastMessage = `已为${child.name}延请${FACTION_META[extraFaction].name}名师教养。`;
  } else if (action === 'regency' && targetId) {
    const prince = state.royals.find((r) => r.id === targetId && r.alive && r.isCrownPrince);
    if (!prince) {
      state.toastMessage = '惟在册皇太子可奉敕监国。';
      return state;
    }
    if (prince.lastRegencyTurn === state.turn) {
      state.toastMessage = '皇太子本季已监国，须待来季。';
      return state;
    }
    prince.lastRegencyTurn = state.turn;
    // 开启监国是对储君潜邸的强冲击，直接破滞回
    notePrincelyHouse(state, prince.id, 'active', true);
    prince.talent = clamp(prince.talent + 2, 20, 99);
    const favorFaction = prince.tutorFaction ?? 'imperial';
    state.factions[favorFaction].favor = clamp(state.factions[favorFaction].favor + 2, 0, 100);
    if (prince.personality === 'strong') {
      state.rebellionPressure = clamp(state.rebellionPressure + 2, 0, 100);
    }
    addChronicle(state, '宗室', `皇太子${prince.name}奉敕监国，代阅常折，历事稍长。`, true);
    recordPersonageEvent(state, prince.id, '奉敕监国一季，代阅常折，资质稍长。', '其他');
    state.toastMessage = `已命皇太子${prince.name}监国，代阅常折。`;
  } else if ((action === 'confine_royal' || action === 'release_royal') && targetId) {
    const royal = state.royals.find((r) => r.id === targetId && r.alive);
    if (!royal || royal.isCrownPrince || royal.relation === '皇女' || royal.relation === '皇妹') {
      state.toastMessage = '储君与公主不入圈禁之议。';
      return state;
    }
    const confining = action === 'confine_royal';
    if (Boolean(royal.confined) === confining) {
      state.toastMessage = confining ? '该宗室已在圈禁中。' : '该宗室未被圈禁。';
      return state;
    }
    royal.confined = confining;
    // 圈禁/解禁均为潜邸强冲击，直接破滞回
    notePrincelyHouse(state, royal.id, confining ? 'resentful' : 'quiet', true);
    // 圈禁累积怨望，解禁保留一半（骨肉之伤不即消）
    royal.resentment = clamp((royal.resentment ?? 0) + (confining ? 12 : -6), 0, 100);
    state.rebellionPressure = clamp(state.rebellionPressure + (confining ? -6 : 3) + (royal.resentment >= 60 ? 2 : 0), 0, 100);
    if (confining && royal.commandsGuards) {
      royal.commandsGuards = false;
      const holder = Object.values(state.officials).find((o) => o.royalMemberId === royal.id || (royal.id === 'royal_brother' && o.id === 'off_royal_brother'));
      if (holder && holder.officeId === 'dianqiansi') {
        state.centralOffices.dianqiansi = {
          officeId: 'dianqiansi', holderId: null, vacantSeasons: 0, vacancyReason: 'dismissal',
        };
        holder.officeId = null;
        holder.officeLabel = '圈禁亲王（已夺兵权）';
        holder.status = 'reserve';
      }
    }
    addChronicle(state, '宗室', confining
      ? `帝下旨圈禁${royal.name}，宗室夺嫡之隙稍敛，然骨肉之恩受损。`
      : `帝释${royal.name}圈禁，宗室怨望稍解。`);
    recordPersonageEvent(state, royal.id, confining ? '奉旨圈禁，不得预政。' : '奉旨释禁，复得预政。', '其他');
    state.toastMessage = confining ? `已圈禁${royal.name}，夺嫡隐患下降。` : `已解除${royal.name}圈禁。`;
  } else if (action === 'request_peerage' && targetId) {
    const royal = state.royals.find((r) => r.id === targetId && r.alive && r.relation === '皇子');
    if (!royal || royal.age < 16 || royal.peerage) {
      state.toastMessage = '宗正寺封爵须为年十六以上、尚未定爵之皇子。';
      return state;
    }
    if (state.memorials.some((m) => m.kind === 'royal_peerage' && m.targetRoyalId === royal.id && !m.resolved)) {
      state.toastMessage = '宗正寺封爵折已在御案，无须重复上奏。';
      return state;
    }
    const mem = buildPeerageMemorial(state, royal, rng);
    if (!mem) {
      state.toastMessage = '宗正寺未能拟封，须待来季。';
      return state;
    }
    state.memorials.unshift(mem);
    state.toastMessage = `宗正寺已上${royal.name}封爵折，伏请钦定。`;
  } else if (action === 'arrange_residence' && targetId) {
    // 常设入口：留京/暂缓后仍可随时下旨安排就藩
    const mem = arrangeResidence(state, targetId);
    if (mem) {
      state.memorials.unshift(mem);
      state.toastMessage = `宗正寺已上${state.royals.find((r) => r.id === targetId)?.name ?? '皇子'}就藩封地折，请钦点县。`;
    } else {
      state.toastMessage = '该皇子已定居、未封王或已有在途就藩折，无须重复安排。';
    }
  }

  state.rngSeed = rng.seed;
  calculateAllFactionPowers(state);
  return state;
}

/**
 * 在办工程竣工结算（扩编审）：清丈/编审/水利下令当季只登记，届期季末统一结算成效。
 * 放在 advanceSeason STEP A0（税务之前），故竣工当季即享税基/粮储收益。
 */
function settlePendingProjects(state: GameState, rng: SeededRng): void {
  const pending = state.pendingProjects ?? [];
  const done = pending.filter((p) => p.dueTurn <= state.turn);
  if (!done.length) return;
  for (const p of done) {
    const dao = state.daos[p.daoId];
    if (!dao) continue;
    p.status = 'done';
    // 中央官部务实绩——工程竣工按职能归工部/户部/礼部
    const projectOffice: CentralOfficeId =
      p.type === 'publish_classics' || p.type === 'found_school' || p.type === 'compile_history'
        ? 'libu_rites'
        : p.type === 'land_survey' || p.type === 'register_population' || p.type === 'water_works'
        ? 'dasinong_qing'
        : 'gongbu';
    noteDutyDeed(state, projectOffice, {
      turn: state.turn,
      kind: 'project',
      detail: `${dao.name}${PROJECT_TYPE_LABEL[p.type] ?? '工程'}告成`,
      weight: 5,
    });
    if (p.type === 'land_survey') {
      // 竣工当季按户部派系与知县抵抗掷定，而非下单即锁死
      const hubuOff = state.centralOffices.hubu.holderId ? state.officials[state.centralOffices.hubu.holderId] : undefined;
      const baseEff = (hubuOff?.faction === 'shijia' ? 0.02 : hubuOff?.faction === 'haoqiang' ? 0.04 : 0.07)
        * sinongQingFactor(state) * sinongOutlineActionFactor(state, 'land_survey')
      // 安抚使治才决定地方配合程度：缺员或庸懦则清丈事倍功半
      const anfuEff = anfuAdminFactor(state, dao.id);
      const rngPenalty = rng.chance(0.2) ? 0.5 : 1; // 豪强暗中阻挠
      let cleared = 0;
      Object.values(state.counties).forEach((c) => {
        if (c.daoId === dao.id && !c.isFrontierFort) {
          const baseResistance = c.magistrateFaction === 'haoqiang' ? 0.45 : c.magistrateFaction === 'shijia' ? 0.65 : 1.0;
    // 单族独大抱团抗清丈；承办官可靠度只改上报精度，不改硬阈值
          const resistance = clamp(
            baseResistance * (1 + clampP2Modifier(
              'clearLandResistance',
              gentryClearLandResistanceSource(c),
              nationalPolicyModifierSource(state, 'clearLandResistance'),
              shijiaClearLandResistanceSource(state),
              clerkClearLandSource(state, hubuOff),
            )),
            0.2,
            1.2,
          );
          const delta = baseEff * resistance * rngPenalty * anfuEff;
          c.hiddenLandRate = clamp(c.hiddenLandRate - delta, 0.02, 0.55);
          // 清丈竣工属强冲击：跳过滞回立即重算本县乡绅格局
          forceGentryPatternRefresh(state, c.id, 'clear_land_survey_done');
          cleared++;
        }
      });
      if (rngPenalty < 1) {
        addChronicle(state, '政事', `${dao.name}清丈告成，然豪强阻挠，仅查出部分隐田纳册。`);
        state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor - 3, 0, 100);
      } else {
        addChronicle(state, '政事', `司农寺奏：${dao.name}清丈告成，查出隐田${cleared}县纳入夏秋两税正册。`);
      }
      recordFinanceDeed(state, 'land_survey', 'done', `清丈告成，查出隐田${cleared}县`, dao.id);
      state.legacy.landSurveySuccesses += 1;
      state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor - 5, 0, 100);
      state.factions.shijia.favor = clamp(state.factions.shijia.favor - 3, 0, 100);
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 3, 0, 100);
      state.toastMessage = `${dao.name}清丈工程本季告成，隐田入册。`;
    } else if (p.type === 'register_population') {
      // 编审竣工时按户部派系与寺卿治才结算，隐丁入册、商税税源稍增；豪强世家好感按竣工一次扣减。
      const hubuOff = state.centralOffices.hubu.holderId ? state.officials[state.centralOffices.hubu.holderId] : undefined;
      const eff = (hubuOff?.faction === 'shijia' ? 0.03 : 0.11) * sinongQingFactor(state)
        * sinongOutlineActionFactor(state, 'register_population')
      let addedPop = 0;
      Object.values(state.counties).forEach((c) => {
        if (c.daoId !== dao.id || c.isFrontierFort) return;
        const resistance = c.magistrateFaction === 'haoqiang' ? 0.5 : c.magistrateFaction === 'shijia' ? 0.6 : 1;
        const hidden = c.hiddenPopRate ?? 0.12;
        const revealed = Math.min(hidden, eff * resistance);
        const pop = c.registeredPop ?? Math.round(c.taxBase * 12);
        c.hiddenPopRate = clamp(hidden - revealed, 0.01, 0.5);
        c.registeredPop = Math.round(pop * (1 + revealed / Math.max(0.05, 1 - revealed)));
        c.commerce = clamp((c.commerce ?? 30) + 2, 0, 100);
        addedPop += Math.round(pop * revealed / Math.max(0.05, 1 - revealed));
      });
      state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor - 6, 0, 100);
      state.factions.shijia.favor = clamp(state.factions.shijia.favor - 4, 0, 100);
      state.legacy.populationRegistrations = (state.legacy.populationRegistrations ?? 0) + 1;
      recordFinanceDeed(state, 'register_population', 'done', `编审告成，新增在册约${addedPop.toLocaleString()}口`, dao.id);
      addChronicle(state, '政事', `司农寺奏：${dao.name}编审户口本季告成，新增在册人丁约 ${addedPop.toLocaleString()} 口，人丁税基与商税税源俱增。`);
      state.toastMessage = `${dao.name}编审本季告成，隐丁入册。`;
    } else if (p.type === 'water_works') {
      const factor = sinongQingFactor(state) * sinongOutlineActionFactor(state, 'water_works'); // 司农寺拨款核实，成色随寺卿治才与岁计
      state.grain += Math.round(280000 * factor);
      dao.grainStock += Math.round(6000 * factor);
      dao.waterWorksUntilTurn = state.turn + 3; // 三年内水患减免流民
      Object.values(state.counties).forEach((c) => {
        if (c.daoId === dao.id && !c.isFrontierFort) {
          c.taxBase = Math.round(c.taxBase * (1 + 0.04 * factor));
          c.morale = clamp(c.morale + 3, 0, 100);
        }
      });
      recordFinanceDeed(state, 'water_works', 'done', `水利告成，增粮${Math.round(280000 * factor).toLocaleString()}石`, dao.id);
      addChronicle(state, '政事', `工部奏：${dao.name}水利屯田本季告成，司农寺核发工款，增粮产、固税基，数年之内可少水患之害。`);
      state.toastMessage = `${dao.name}水利工程本季告成，粮储与田赋基础提升。`;
    } else if (p.type === 'fortify_border') {
      const factor = sinongQingFactor(state);
      dao.fortification = clamp(dao.fortification + Math.round(12 * factor), 0, 100);
      dao.armyMorale = clamp(dao.armyMorale + Math.round(6 * factor), 0, 100);
      const relief = Math.round(12 * factor);
      if (dao.id === 'shuofang') state.frontiers.beidi.pressure = Math.max(0, state.frontiers.beidi.pressure - relief);
      else if (dao.id === 'hanning') state.frontiers.xirong.pressure = Math.max(0, state.frontiers.xirong.pressure - relief);
      else if (dao.id === 'taining' || dao.id === 'chengping') state.frontiers.nanman.pressure = Math.max(0, state.frontiers.nanman.pressure - Math.round(10 * factor));
      recordFinanceDeed(state, 'fortify_border', 'done', `城防告成，城防+${Math.round(12 * factor)}`, dao.id);
      addChronicle(state, '军务', `工部奏：${dao.name}城城堡寨与马场修缮告成，司农寺核发工款，城防大固、边患稍慑。`);
      state.toastMessage = `${dao.name}城防工程本季告成，城防与边军士气提升。`;
    } else if (p.type === 'publish_classics') {
      // 刊经史颁州县学：刻板颁行，士林向学，寒门得读书进阶之阶；世家恐失家学之私
      const factor = wenhuaOfficeFactor(state);
      const moodGain = Math.round(9 * factor);
      adjustScholarMood(state, moodGain);
      Object.values(state.counties).forEach((c) => {
        if (c.daoId === dao.id) c.morale = clamp(c.morale + Math.round(3 * factor), 0, 100);
      });
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + Math.round(4 * factor), 0, 100);
      state.factions.shijia.favor = clamp(state.factions.shijia.favor - 3, 0, 100);
      recordCultureDeed(state, 'publish_classics', 'done', `经史刻板颁${dao.name}州县学，士林风向${scholarMoodLabel(state)}`, dao.id);
      addChronicle(state, '政事', `崇文殿奏：${dao.name}刊经史成，颁行州县学舍，寒门始有诵习之资，士林向学。`);
      state.toastMessage = `${dao.name}经史刊行告成，士林风向转佳（${scholarMoodLabel(state)}）。`;
    } else if (p.type === 'found_school') {
      // 兴州县学：增民智、固税基，成效随崇文殿主导官成色
      const factor = wenhuaOfficeFactor(state);
      const moodGain = Math.round(6 * factor);
      adjustScholarMood(state, moodGain);
      let schools = 0;
      Object.values(state.counties).forEach((c) => {
        if (c.daoId === dao.id && !c.isFrontierFort) {
          c.taxBase = Math.round(c.taxBase * (1 + 0.02 * factor));
          c.morale = clamp(c.morale + Math.round(4 * factor), 0, 100);
          schools++;
        }
      });
      recordCultureDeed(state, 'found_school', 'done', `${dao.name}兴州县学${schools}处，税基与风化俱增`, dao.id);
      addChronicle(state, '政事', `崇文殿奏：${dao.name}州县学${schools}处落成，民知向学，税基亦稍增。`);
      state.toastMessage = `${dao.name}州县学落成${schools}处，风化渐开。`;
    } else if (p.type === 'compile_history') {
      // 修国史实录：据 chronicle 实录成书，为后世论定之资；史笔执法，权臣世家有所忌惮
      const factor = wenhuaOfficeFactor(state);
      const moodGain = Math.round(4 * factor);
      adjustScholarMood(state, moodGain);
      // 实录卷数按起居注笔削结果增益——直书者多则史笔详实，卷帙更丰
      const censure = Object.values(state.chronicleAnnals ?? {});
      const uprightCount = censure.filter((m) => m === '直书').length;
      const chapters = Math.max(1, Math.round((state.chronicle?.length ?? 0) / 12) + Math.floor(uprightCount / 2));
      state.legacy.notableAchievements = [
        ...(state.legacy.notableAchievements ?? []),
        `${state.emperor.eraName}朝国史实录成书${chapters}卷（直书${uprightCount}事）`,
      ];
      recordCultureDeed(state, 'compile_history', 'done', `国史实录成书${chapters}卷，据本朝起居注笔削`, dao.id);
      addChronicle(state, '政事', `崇文殿奏：《${state.emperor.eraName}朝实录》成书${chapters}卷，据本朝起居注笔削，藏于史馆。`);
      state.toastMessage = `国史实录告成，凡${chapters}卷，藏于史馆。`;
    }
  }
  state.pendingProjects = pending.filter((p) => p.status !== 'done');
}

/**
 * 镇军移屯实边季末结算。
 * 放在 STEP A0（税务之前）：每季先给边道入屯粮，满期归还兵源 troops。
 * 不消费 rng；到期记录清出台账；兵源/边道任一不存则直接清出，避免悬挂。
 */
function settleTuntianDeployments(state: GameState): void {
  const active = state.tuntianDeployments ?? [];
  if (active.length === 0) return;
  const remaining: typeof active = [];
  active.forEach((dep) => {
    const from = state.daos[dep.fromDaoId];
    const to = state.daos[dep.toDaoId];
    if (!from || !to) return; // 道已不存：清出台账
    if (state.turn >= dep.endTurn) {
      // 满期归还：兵额回兵源道，士气复小幅
      from.troops += dep.troops;
      from.armyMorale = clamp(from.armyMorale + 2, 12, 100);
      addChronicle(state, '军务', `${from.name}赴${to.name}屯田镇军 ${dep.troops.toLocaleString()} 人期满归还，本道兵额复旧。`);
      return;
    }
    // 在屯：每季产粮入边道仓储，边军缺粮压力稍缓
    to.grainStock = Math.min(900000, to.grainStock + dep.grainPerSeason);
    remaining.push(dep);
  });
  state.tuntianDeployments = remaining;
}

/**
 * 玩家在枢密院主动调拨镇军赴围城协防（GameState wrapper，遵守不可变契约）。
 */
export function dispatchReinforcementAction(
  prevState: GameState,
  siegeId: string,
  fromDaoId: DaoId,
): GameState {
  const state = cloneState(prevState);
  const result = dispatchReinforcement(state, siegeId, fromDaoId);
  state.toastMessage = result.note;
  return state;
}

/**
 * 枢密院北境长城军事工程。四段独立下令、独立扣银，不占司农寺工程名额。
 * 关城段须待东/中/西三段结构完成后方可动工；已建成段不再重复拨款，受损段可拨款复修。
 */
export function orderGreatWallSegmentAction(
  prevState: GameState,
  segmentId: 'east' | 'middle' | 'west' | 'gate',
): GameState {
  const state = cloneState(prevState);
  const spec = GREAT_WALL_SEGMENTS[segmentId];
  if (!spec) { state.toastMessage = '无此工程段。'; return state; }
  const wall = ensureGreatWallState(state);
  const seg = wall.segments[segmentId];
  if (seg.status === 'building') {
    state.toastMessage = `${spec.name}正在修筑，工成前不得重复拨款。`;
    return state;
  }
  if (seg.status === 'built') {
    state.toastMessage = `${spec.name}已经完固，无须再修。`;
    return state;
  }
  // 改：北境只开一役——任意一段在建时，其余段一律不得动工。
  const ongoing = GREAT_WALL_SEGMENT_ORDER.find((id) => wall.segments[id].status === 'building');
  if (ongoing) {
    state.toastMessage = `北境工役同时只开一段，${GREAT_WALL_SEGMENTS[ongoing].name}尚未告成，须待其完工再议下一段。`;
    return state;
  }
  // 固定顺序：东→中→西→关，须前一段已成（built/damaged）方能续修；复修残段不受顺序限制。
  const orderIndex = GREAT_WALL_SEGMENT_ORDER.indexOf(segmentId);
  if (seg.status === 'unbuilt') {
    for (let i = 0; i < orderIndex; i += 1) {
      const priorId = GREAT_WALL_SEGMENT_ORDER[i];
      const st = wall.segments[priorId].status;
      if (st !== 'built' && st !== 'damaged') {
        state.toastMessage = `须先修成${GREAT_WALL_SEGMENTS[priorId].name}，方可兴筑${spec.name}。`;
        return state;
      }
    }
  }
  if (segmentId === 'gate') {
    const ready = GREAT_WALL_SEGMENT_ORDER
      .filter((id) => id !== 'gate')
      .every((id) => {
        const st = wall.segments[id].status;
        return st === 'built' || st === 'damaged';
      });
    if (!ready) {
      state.toastMessage = '关城须待东、中、西三段墙垣结构完成后方能合拢建关。';
      return state;
    }
  }
  const isRepair = seg.status === 'damaged';
  const cost = isRepair ? spec.repairCost : spec.cost;
  const seasons = isRepair ? spec.repairSeasons : spec.seasons;
  if (!paySilver(state, cost, `${spec.name}${isRepair ? '复修' : '修筑'}`)) return state;
  seg.status = 'building';
  seg.orderedTurn = state.turn;
  seg.dueTurn = state.turn + seasons;
  seg.silverSpent = (seg.silverSpent ?? 0) + cost;
  seg.extraSilverDue = 0;
  if (!isRepair) seg.delayedSeasons = 0;
  seg.lastRaidTurn = undefined;
  const note = isRepair
    ? `枢密院奏准复修${spec.name}，拨银 ${cost.toLocaleString()} 两，限 ${seasons} 季完工；残破之余，工费仍须追增。`
    : `枢密院兴筑${spec.name}，拨银 ${cost.toLocaleString()} 两，限 ${seasons} 季完工；此役归军费，不占司农寺工程。`;
  addChronicle(state, '军务', note, true);
  state.toastMessage = note;
  return state;
}

/**
 * 玩家在枢密院主动指定兵源道与边道，奏请镇军移屯实边。
 * 有战事或抽调后留守不足一万二千人时，枢密使封驳概率显著提高。
 * 被封驳后同一兵源/边道组合本季不得重试，避免反复点击刷概率；换组合或下季可再议。
 */
export function requestTuntianDeployAction(
  prevState: GameState,
  fromDaoId: DaoId,
  toDaoId: DaoId,
  deployTroops: number,
  seasons = 4
): GameState {
  const state = cloneState(prevState);
  const from = state.daos[fromDaoId];
  const to = state.daos[toDaoId];
  if (!from || !to) {
    state.toastMessage = '所议兵源或边道已不存。';
    return state;
  }
  if (from.armyType !== '镇军') {
    state.toastMessage = '移屯实边只可抽调内地镇军，边军与京畿禁军不得远戍。';
    return state;
  }
  if (!to.isFrontier) {
    state.toastMessage = '受屯之地须为边境道。';
    return state;
  }
  const requested = Math.round((Number(deployTroops) || 0) / 100) * 100;
  const maxDeploy = Math.max(0, from.troops - 6000);
  const troops = clamp(requested, 0, maxDeploy);
  if (troops <= 0) {
    state.toastMessage = `${from.name}镇军须留六千守备，现无可抽调之兵。`;
    return state;
  }
  const lockKey = `${state.turn}:${from.id}:${to.id}`;
  if ((state.tuntianDeployVetoLockedKeys ?? []).includes(lockKey)) {
    state.toastMessage = `${from.name}赴${to.name}移屯之议本季已被枢密使封驳，不得再试；可改择兵源或受屯边道，或待来季。`;
    return state;
  }
  if (state.memorials.some((m) => !m.resolved && m.kind === 'tuntian_deploy' && m.deployFromDaoId === from.id && m.deployToDaoId === to.id)) {
    state.toastMessage = `${from.name}赴${to.name}移屯折尚在待批，不必重复奏请。`;
    return state;
  }
  const term = clamp(Math.round(seasons) || 4, 1, 8);
  const remaining = from.troops - troops;
  const assessment = tuntianDeployVetoAssessment(state, from, remaining);
  // 枢密使为心腹近臣时拱卫圣意，不封驳移屯
  const shumiConfidant = Boolean(getShumiChief(state)?.official.confidant);
  if (!shumiConfidant) {
    const rng = new SeededRng((state.rngSeed ^ stableHash(`tuntian:${from.id}:${to.id}:${troops}:${term}:${state.turn}`)) >>> 0);
    state.rngSeed = rng.seed;
    if (rng.chance(assessment.risk)) {
      state.tuntianDeployVetoLockedKeys = [...(state.tuntianDeployVetoLockedKeys ?? []), lockKey];
      state.toastMessage = `枢密使封驳${from.name}赴${to.name}移屯之请：${assessment.reasons.join('、')}。本季不得再以此组合奏请。`;
      addChronicle(state, '军务', `枢密使封驳${from.name}赴${to.name}移屯奏请（${assessment.reasons.join('、')}）。`);
      return state;
    }
  }

  const holderId = state.localOffices[from.militaryOfficeId]?.holderId;
  const holder = holderId ? state.officials[holderId] : undefined;
  const senderName = holder?.name ?? `${from.name}防御使`;
  const grainGross = Math.round(troops * 0.055 * ECONOMY_SCALE * 0.6);
  const grainNet = Math.max(0, grainGross - Math.round(Math.round(troops * 0.055 * ECONOMY_SCALE) * BORDER_LOCAL_COLLECT_RATIO));
  state.memorials.unshift({
    id: `mem_tuntian_deploy_${state.turn}_${from.id}_${to.id}`,
    turn: state.turn,
    kind: 'tuntian_deploy',
    daoId: to.id,
    deployFromDaoId: from.id,
    deployToDaoId: to.id,
    deployTroops: troops,
    deploySeasons: term,
    title: `${from.name}镇军移屯${to.name}实边奏请`,
    senderName,
    senderOffice: `${from.name}防御使司`,
    senderFaction: holder?.faction ?? 'xungui',
    body:
      `臣${senderName}谨奏：今奉枢密院核议，拟自${from.name}镇军现额 ${from.troops.toLocaleString()} 人中抽调 ${troops.toLocaleString()} 人赴${to.name}且耕且守，` +
      `约每季净增屯粮 ${grainNet.toLocaleString()} 石，${term}季后归还。抽调后本道留守 ${remaining.toLocaleString()} 人。` +
      `伏乞陛下裁示。`,
    resolved: false,
    choices: [
      { id: 'approve', label: `照准，调 ${troops.toLocaleString()} 人`, costEnergy: 1, hint: '边仓得净屯粮，本道战力稍损', style: 'primary' },
      { id: 'reduce', label: '减半移屯', costEnergy: 1, hint: '少损本道战力，边仓增粮亦减半', style: 'secondary' },
      { id: 'reject', label: '驳回移屯', costEnergy: 1, hint: '本道兵额不动', style: 'secondary' },
    ],
  });
  state.toastMessage = `枢密院已核议${from.name}赴${to.name}移屯奏请，折入紫宸殿待批。`;
  return state;
}

// 10. 崇文殿操作（先帝拟谥教学 / 追尊改谥 / 科举寒门政策）
export type CultureActionId =
  | 'predecessor_shiyi' | 'expand_keju' | 'promote_hanlin' | 'keju_policy' | 'teach_hanlin'
  | 'publish_classics' | 'found_school' | 'compile_history' | 'ritual_policy'
  | 'settle_sinecure'    // v2.5 玩家主动把久候无缺的候补外放县佐（系统随机分县、每县一员）
  | 'chronicle_censure';   // 起居注笔削：直书/讳书（chosenChar 传 '直书'/'讳书'，promoteOfficialId 传 turn 字符串）

export interface CulturePolicyPatch {
  /** 正科名额 6/8/10；恩科另用 enQuota 3/4/6，互不联动 */
  quota?: 6 | 8 | 10;
  enQuota?: 3 | 4 | 6;
  restrictYin?: boolean;
  regionalQuota?: boolean;
  examFocus?: '经义' | '策论' | '实务';
  sacrifice?: '简' | '中' | '隆';
  courtRitual?: '简' | '中' | '隆';
  dressCode?: '简' | '中' | '隆';
}

export function performCultureAction(
  prevState: GameState,
  action: CultureActionId,
  chosenChar?: string,
  promoteOfficialId?: string,
  policyPatch?: CulturePolicyPatch
): GameState {
  const state = cloneState(prevState);

  // 候补冗员外放：玩家主动办理，系统随机分县、每县限一员，满额即止。
  if (action === 'settle_sinecure') {
    const exiledNames = settleSinecureAssignees(state);
    if (exiledNames.length > 0) {
      addChronicle(state, '人事', `铨政久壅，${exiledNames.join('、')}改外放各县佐贰挂名，不支俸、不占缺，仍听候出身叙用。`);
      state.toastMessage = `已外放 ${exiledNames.join('、')} 赴各县佐贰候缺。`;
    } else {
      const avail = sinecureAvailability(state);
      state.toastMessage = avail.capacity <= 0
        ? '各县佐贰额已满，须待起复或出缺方能再放。'
        : '暂无久候无缺的候补，或本季佐贰无余额。';
    }
    return state;
  }

  // 起居注笔削：直书抬士林与史评、降当事派系好感；讳书反之。每条目只可定一次。
  if (action === 'chronicle_censure') {
    const turn = Number(promoteOfficialId);
    const mode = chosenChar === '讳书' ? '讳书' : '直书';
    const rec = state.chronicle.find((r) => r.turn === turn && r.notable);
    if (!rec || !Number.isFinite(turn)) { state.toastMessage = '此条起居注不可笔削。'; return state; }
    if (state.chronicleAnnals?.[turn]) { state.toastMessage = '此条已定笔削，不可再改。'; return state; }
    state.chronicleAnnals = state.chronicleAnnals ?? {};
    state.chronicleAnnals[turn] = mode;
    if (mode === '直书') {
      adjustScholarMood(state, 4);
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 2, 0, 100);
      state.factions.shijia.favor = clamp(state.factions.shijia.favor - 2, 0, 100);
      state.legacy.notableAchievements = [...(state.legacy.notableAchievements ?? []), `起居注直书：${rec.summary.slice(0, 20)}`];
      state.toastMessage = '已命史官直书此事：士林称许、清流好感升，世家不悦，后世史评加分。';
    } else {
      adjustScholarMood(state, -3);
      state.factions.shijia.favor = clamp(state.factions.shijia.favor + 2, 0, 100);
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 2, 0, 100);
      state.toastMessage = '已命史官讳书此事：当事者得全，士林窃议，史笔有亏。';
    }
    addChronicle(state, '谥议', `起居注笔削第${turn}季「${rec.category}」一条：${mode}。`);
    if (mode === '讳书') tagRecentChronicle(state, 'indiscretion', '起居注笔削');
    return state;
  }

  if (action === 'predecessor_shiyi' && chosenChar) {
    const entry = POSTHUMOUS_TABLE.find((p) => p.char === chosenChar);
    if (!entry) return state;
    state.emperor.predecessorPosthumous = entry.char;
    state.emperor.predecessorTemple = entry.tier === '上谥' ? '仁宗' : entry.tier === '平谥' ? '穆宗' : '悼宗';
    const firstTime = !state.predecessorTutorialDone;
    state.predecessorTutorialDone = true;
    addChronicle(
      state,
      '谥议',
      `${firstTime ? '崇文殿初行先帝谥议' : '崇文殿追改先帝谥号'}：经礼部拟谥、翰林院驳议、门下省复核，定先帝庙号${state.emperor.predecessorTemple}、谥号“${entry.char}”（${entry.meaning}）。`,
      firstTime
    );
    state.toastMessage = `已定先帝尊号为“${state.emperor.dynastyName}${state.emperor.predecessorTemple}${entry.char}皇帝”。`;
  } else if (action === 'expand_keju') {
    // 特开恩科每季一次，避免同季连点刷好感与人才池。
    const scopeKey = turnActionKey(state.turn, 'expand_keju');
    if (isTurnActionUsed(state, scopeKey)) {
      state.toastMessage = '本季恩科已开，取士须待来季。';
      return state;
    }
    if (!paySilver(state, 3000 * ECONOMY_SCALE, '增设恩科')) return state;
    markTurnAction(state, scopeKey);
    const rng = new SeededRng(state.rngSeed);
    const used = collectUsedNames(state);
    if (!state.talentPool) state.talentPool = [];
  // 恩科名额分 3/4/6 三档，缺省 4。
    const enQuota = state.kejuPolicy?.enQuota ?? 4;
    // 恩科扩应试池至 4 倍、子嗣至多三成、按才具择优；前 4 名主 RNG 逐位不变，扩池派生。
    const enPoolSize = enQuota * EXAM_POOL_MULTIPLIER;
  // 恩科前 min(enQuota, 4) 人使用主 rng，其余使用派生 rng。
    const enMainRngCount = Math.min(enQuota, 4);
    const enExtraRng = new SeededRng(state.rngSeed + state.turn * 104729 + 31);
    const enScoreRng = examDerivedRng(state, 104729 + 37);
    const enLocalUsed = new Set(used);
    const enOffspring = pickExamOffspring(state, Math.floor(enPoolSize * OFFSPRING_POOL_CAP_RATIO));
    let enOffspringCursor = 0;
    const enPool: ExamCandidate<{ id: string; name: string; faction: FactionId; isCommoner: boolean; admin: number }>[] = [];
    for (let i = 0; i < enPoolSize; i++) {
      const r = i < enMainRngCount ? rng : enExtraRng;
      const nameSet = i < enMainRngCount ? used : enLocalUsed;
      const off = i >= enMainRngCount ? enOffspring[enOffspringCursor++] : undefined;
      const fid: FactionId = off ? offspringFaction(state, off) : 'qingliu';
      const id = `off_keju_en_${state.turn}_${i}`;
      const jinshi = createOfficial(r, id, fid, nameSet, state.emperor.surname, {
        entryPath: '科举',
        age: off ? off.age : r.int(22, 32),
        minAdmin: 68,
        overrideName: off?.name,
      });
      const score = examScoreFor(Boolean(off), off?.talent ?? 0, enScoreRng);
      enPool.push({
        entry: { id, name: jinshi.name, faction: fid, isCommoner: fid === 'qingliu' && !off, admin: score },
        official: jinshi,
        score,
        offspring: off,
      });
    }
    const enWinners = selectExamWinners(enPool, enQuota);
    const enRankCandidates: { id: string; name: string; faction: FactionId; isCommoner: boolean; admin: number }[] = [];
    const enTalentPool = state.talentPool ?? (state.talentPool = []);
    enWinners.forEach((w) => {
      const { id, name, faction } = w.entry;
      w.official.admin = w.score;
      if (w.offspring) {
        w.official.age = w.offspring.age;
        attachBirthFamily(state, w.official, w.offspring);
      }
      if (!used.has(name)) used.add(name);
      w.official.hanlinWaiting = true; // 恩科进士同样先入翰林待诏
      state.officials[id] = w.official;
      enTalentPool.push({
        id, name, faction, source: '科举进士', inHanlinWaiting: true,
        personality: w.official.personality, entryYear: state.year,
      });
      enRankCandidates.push(w.entry);
    });
    state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 6, 0, 100);
    state.factions.shijia.favor = clamp(state.factions.shijia.favor - 5, 0, 100);
    state.rngSeed = rng.seed;
    const enNames = `${enQuota}名`;
    // 恩科当榜内按治才排名分等，回写待诏条目、登科录按名次记录
    const enRanked = rankKejuAdmitted(enRankCandidates);
    enRanked.forEach((r) => {
      const entry = state.talentPool?.find((t) => t.id === r.id);
      if (entry) { entry.kejuRank = r.rank; entry.kejuTier = r.tier; }
      const jinshi = state.officials[r.id];
      if (jinshi) {
        jinshi.kejuTier = r.tier;
        // 一甲为翰林院翰林，不设实体官、不必待诏散馆；二三甲仍为庶吉士待诏。
        if (r.tier === '一甲') {
          jinshi.hanlinWaiting = false;
          jinshi.officeLabel = '翰林院翰林·候选待缺';
          if (entry) entry.inHanlinWaiting = false;
        } else {
          jinshi.officeLabel = '翰林院庶吉士·待诏';
        }
      }
    });
    addChronicle(state, '政事', `崇文殿特开恩科广取寒门进士${enNames}，鼎甲入翰林院候缺、余者入翰林待诏，清流欢欣而世家微词。`);
    recordKejuRecord(state, '恩科', enRanked.map((r) => ({
      name: r.name, faction: r.faction as FactionId, isCommoner: r.isCommoner, rank: r.rank, tier: r.tier,
    })));
    maybeGenerateTopRankDirectAppointMemorial(state);
    state.toastMessage = `已于崇文殿增录寒门进士${enNames}，鼎甲入翰林院候缺、余者入待诏，登科录已呈。`;
  } else if (action === 'promote_hanlin' && promoteOfficialId) {
    // 拔擢翰林待诏——须先拔擢，进士才进入可任命的候选池（不凭空上任）
    const off = state.officials[promoteOfficialId];
    if (!off || !off.hanlinWaiting) {
      state.toastMessage = '该员并非翰林院待诏，无从拔擢。';
      return state;
    }
    const taught = off.hanlinTeachCount ?? 0;
    // 散馆口径——一甲免教习，二甲一次、三甲两次；旧档无甲第按两次从严。
    const need = teachingRequiredFor(off);
    if (!hasCompletedTeaching(off)) {
      state.toastMessage = need === 0
        ? `${off.name}不必教习，可径行散馆候缺。`
        : `${off.name}教习未满（${taught}/${need}），须散馆后方得拔擢补官。`;
      return state;
    }
    off.hanlinWaiting = false;
    off.officeLabel = need === 0 ? '翰林院翰林·候选待缺' : '翰林院庶吉士·散馆候缺';
    const tp = state.talentPool?.find((t) => t.id === promoteOfficialId);
    if (tp) tp.inHanlinWaiting = false;
    addChronicle(state, '人事', `帝于崇文殿准${off.name}散馆，${need === 0 ? '鼎甲出身免教习' : `历${taught}次教习`}，命候缺补官。`);
    state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 2, 0, 100);
    state.toastMessage = `已准${off.name}散馆出翰林院，转入候补名录，可于卷宗中任命。`;
  } else if (action === 'keju_policy' && policyPatch) {
    // 取士国策：调整名额/限荫/分道定额/科目，有派系与国库代价，影响下一科
    const prev = state.kejuPolicy ?? { quota: 8 as const, enQuota: 4 as const, restrictYin: false, regionalQuota: false, examFocus: '经义' as const };
    const next = { ...prev, ...policyPatch, changedTurn: state.turn };
    const changed = (Object.keys(policyPatch) as (keyof typeof policyPatch)[])
      .filter((k) => policyPatch[k] !== prev[k as keyof typeof prev]);
    if (!changed.length) {
      state.toastMessage = '取士国策无变更。';
      return state;
    }
    const cost = changed.length * 800 * ECONOMY_SCALE;
    if (!paySilver(state, cost, '厘定取士国策')) return state;
    state.kejuPolicy = next;
    // 恩科每季开科本身已有 +6/−5 好感，独立调额只改人数不再叠加派系好感
    const affectsFavor = changed.some((k) => k !== 'enQuota');
    const quotaUp = affectsFavor && next.quota > prev.quota;
    state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + (affectsFavor ? (quotaUp ? 3 : next.quota < prev.quota ? -2 : 1) : 0), 0, 100);
    state.factions.shijia.favor = clamp(state.factions.shijia.favor + (affectsFavor ? (quotaUp ? -3 : 1) : 0), 0, 100);
    if (next.restrictYin && !prev.restrictYin) state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor - 4, 0, 100);
    if (next.examFocus === '实务') state.factions.xungui.favor = clamp(state.factions.xungui.favor + 1, 0, 100);
    addChronicle(state, '政事', `崇文殿更定取士国策：正科名额${next.quota}、恩科名额${next.enQuota ?? 4}、以${next.examFocus}取士、${next.restrictYin ? '限荫补' : '荫补如旧'}、${next.regionalQuota ? '分道定额' : '不分道额'}，下一科依此举行。`);
    state.toastMessage = `取士国策已更新，下一科依新制取士（耗银${cost}两）。`;
  } else if (action === 'teach_hanlin' && promoteOfficialId) {
    // 翰林教习：每名待诏最多 2 次，10,000两，提 admin/忠诚
    const off = state.officials[promoteOfficialId];
    if (!off?.hanlinWaiting) {
      state.toastMessage = '该员非翰林待诏，无从教习。';
      return state;
    }
    const taught = off.hanlinTeachCount ?? 0;
    const need = teachingRequiredFor(off);
    if (need === 0) {
      state.toastMessage = '一甲翰林出身免教习，无须再教。';
      return state;
    }
    if (taught >= need) {
      state.toastMessage = `该待诏教习已满散馆之数（${need}次），不宜再教。`;
      return state;
    }
    if (!paySilver(state, 500 * ECONOMY_SCALE, `教习${off.name}`)) return state;
    // 统一按 slot.holderId 取任，避免槽位已空但旧官 officeId 未清时误算「学士在任」
    const hanlinId = state.centralOffices.hanlin_xueshi?.holderId;
    const hanlinXueshi = hanlinId && state.officials[hanlinId]?.status === 'active'
      ? state.officials[hanlinId] : undefined;
    // 教习成效随当任翰林学士治才分档（50→3，25→2，75→5），空缺仅 1
    const bonus = hanlinXueshi
      ? Math.round(clamp(3 + (effectiveStats(hanlinXueshi).admin - 50) * 0.06, 2, 5))
      : 1;
    off.admin = clamp(off.admin + bonus, 0, 100);
    off.loyalty = clamp(off.loyalty + bonus * 2, 0, 100);
    off.hanlinTeachCount = taught + 1;
    const teachTone = hanlinXueshi
      ? bonus >= 4 ? '（翰林学士亲自指授，成效卓著）' : bonus >= 3 ? '（翰林学士亲自指授，成效更著）' : '（翰林学士指授，成效平平）'
      : '';
    addChronicle(state, '政事', `崇文殿教习翰林待诏${off.name}，才具与忠诚稍进${teachTone}。`);
    state.toastMessage = `已教习${off.name}（第${taught + 1}/${need}次）。`;
  } else if (action === 'ritual_policy' && policyPatch) {
    // 礼乐典仪：祭祀/朝仪/服色三档更定，改变风化与派系好感，非纯装饰
    const prev = getRitualPolicy(state);
    const next = { ...prev, ...policyPatch, changedTurn: state.turn };
    const keys = ['sacrifice', 'courtRitual', 'dressCode'] as const;
    const changed = keys.filter((k) => policyPatch[k] !== undefined && policyPatch[k] !== prev[k]);
    if (!changed.length) {
      state.toastMessage = '礼制无变更。';
      return state;
    }
    const cost = changed.length * 1200 * ECONOMY_SCALE;
    if (!paySilver(state, cost, '更定礼乐典仪')) return state;
    state.ritualPolicy = next;
    const beforeDelta = ritualMoodDelta(prev);
    const afterDelta = ritualMoodDelta(next);
    adjustScholarMood(state, afterDelta - beforeDelta);
    // 隆盛则世家勋贵称善、清流讥其糜费；简素则清流称是、世家谓其失仪
    const richer = afterDelta > beforeDelta;
    state.factions.shijia.favor = clamp(state.factions.shijia.favor + (richer ? 3 : -2), 0, 100);
    state.factions.xungui.favor = clamp(state.factions.xungui.favor + (richer ? 2 : -1), 0, 100);
    state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + (richer ? -2 : 3), 0, 100);
    // 礼制隆盛则宗室勋贵称善（宗室怨望↓），简素则宗室谓其失仪（怨望↑）
    state.rebellionPressure = clamp(state.rebellionPressure + (richer ? -2 : 2), 0, 100);
    recordCultureDeed(state, 'ritual_policy', 'instant',
      `更定礼制：祭祀${next.sacrifice}、朝仪${next.courtRitual}、服色${next.dressCode}，士林风向${scholarMoodLabel(state)}`);
    addChronicle(state, '政事', `崇文殿更定礼乐：祭祀${next.sacrifice}、朝会仪轨${next.courtRitual}、服色车舆${next.dressCode}。礼官各行其是，士林风气随之。`);
    state.toastMessage = `礼制已更定，士林风向：${scholarMoodLabel(state)}（耗银${cost}两）。`;
  } else if ((action === 'publish_classics' || action === 'found_school' || action === 'compile_history') && promoteOfficialId) {
    // 文教工程：下令当季只登记、按道里远近定期，届期季末结算成效（见 settlePendingProjects）
    const dao = state.daos[promoteOfficialId as DaoId];
    if (!dao) {
      state.toastMessage = '该道不存在，无法兴办文教。';
      return state;
    }
    const plan = cultureProjectPlan(dao.id, action);
    const costMap = { publish_classics: 2400, found_school: 1800, compile_history: 3200 } as const;
    const cost = costMap[action] * ECONOMY_SCALE;
    const labelMap = { publish_classics: '刊经史颁学', found_school: '兴州县学', compile_history: '修国史实录' } as const;
    if (!paySilver(state, cost, `${dao.name}${labelMap[action]}`)) return state;
    const pending = state.pendingProjects ?? [];
    state.pendingProjects = [...pending, {
      id: `proj_culture_${action}_${state.turn}_${dao.id}`,
      daoId: dao.id,
      type: action,
      orderedTurn: state.turn,
      dueTurn: state.turn + plan.seasons,
      silverSpent: cost,
      seasons: plan.seasons,
      distanceTier: plan.distanceTier,
      status: 'in_progress',
    }];
    recordCultureDeed(state, action, 'ordered',
      `令${dao.name}${labelMap[action]}，${plan.distanceTier}凡${plan.seasons}季告成`, dao.id);
    addChronicle(state, '政事', `崇文殿于${dao.name}${labelMap[action]}（${plan.distanceTier}，${plan.seasons}季告成），工料已拨。`);
    state.toastMessage = `${dao.name}${labelMap[action]}已兴办，${plan.distanceTier}历${plan.seasons}季告成后见效。`;
  }

  calculateAllFactionPowers(state);
  return state;
}

// 武科操作：武恩科（特开）、武科待诏教习与散馆
export type WukejuActionId = 'expand_wuke' | 'teach_wuke' | 'promote_wuke';

export function performWukejuAction(
  prevState: GameState,
  action: WukejuActionId,
  officialId?: string,
): GameState {
  const state = cloneState(prevState);
  if (action === 'expand_wuke') {
    // 武恩科：每季一次，花银取三名武进士，派系配额轮转、全派生 RNG
    const scopeKey = turnActionKey(state.turn, 'expand_wuke');
    if (isTurnActionUsed(state, scopeKey)) {
      state.toastMessage = '本季武恩科已开，取士须待来季。';
      return state;
    }
    if (!paySilver(state, 2000 * ECONOMY_SCALE, '特开武恩科')) return state;
    markTurnAction(state, scopeKey);
    const used = collectUsedNames(state);
    if (!state.talentPool) state.talentPool = [];
    const plan = wukejuFactionPlan(state.turn, WUKE_EN_QUOTA);
    // 武恩科扩池 4 倍、子嗣至多三成、按武略择优；全派生 RNG
    const wkePoolSize = WUKE_EN_QUOTA * EXAM_POOL_MULTIPLIER;
    const wkeLocalUsed = new Set(used);
    const wkeOffspring = pickExamOffspring(state, Math.floor(wkePoolSize * OFFSPRING_POOL_CAP_RATIO));
    let wkeOffspringCursor = 0;
    const wkePool: ExamCandidate<{ id: string; name: string; faction: FactionId; military: number }>[] = [];
    for (let i = 0; i < wkePoolSize; i++) {
      const r = wukejuRng(state, 66007 + i * 23);
      const fid = i < plan.length ? plan[i] : plan[i % plan.length];
      const off = wkeOffspring[wkeOffspringCursor++];
      const effectiveFid: FactionId = off ? offspringFaction(state, off) : fid;
      const id = `off_wke_${state.turn}_${i}`;
      const jinshi = createOfficial(r, id, effectiveFid, wkeLocalUsed, state.emperor.surname, {
        entryPath: '科举', age: off ? off.age : r.int(20, 32), minMilitary: 64,
        overrideName: off?.name,
      });
      const score = examScoreFor(Boolean(off), off?.talent ?? 0, r);
      wkePool.push({
        entry: { id, name: jinshi.name, faction: effectiveFid, military: score },
        official: jinshi,
        score,
        offspring: off,
      });
    }
    const wkeWinners = selectWukeWinners(wkePool, WUKE_EN_QUOTA);
    const rankCandidates: { id: string; name: string; faction: string; military: number }[] = [];
    const wkeTalentPool = state.talentPool ?? (state.talentPool = []);
    wkeWinners.forEach((w) => {
      const { id, name, faction } = w.entry;
      w.official.military = w.score;
      if (w.offspring) {
        w.official.age = w.offspring.age;
        attachBirthFamily(state, w.official, w.offspring);
      }
      if (!used.has(name)) used.add(name);
      w.official.wukeWaiting = true;
      state.officials[id] = w.official;
      wkeTalentPool.push({
        id, name, faction, source: '武科举人', inHanlinWaiting: false, inWukeWaiting: true,
        personality: w.official.personality, entryYear: state.year,
      });
      rankCandidates.push(w.entry);
    });
    const ranked = rankWukeAdmitted(rankCandidates);
    for (const r of ranked) {
      const entry = state.talentPool?.find((t) => t.id === r.id);
      if (entry) { entry.wukeRank = r.rank; entry.wukeTier = r.tier; }
      const jinshi = state.officials[r.id];
      if (!jinshi) continue;
      jinshi.wukeTier = r.tier;
      if (r.tier === '一甲') {
        jinshi.wukeWaiting = false;
        jinshi.officeLabel = '武英院武进士·候选待缺';
        if (entry) entry.inWukeWaiting = false;
      } else {
        jinshi.officeLabel = '武英院武进士·待诏';
      }
    }
    recordWukejuRecord(state, '武恩科', ranked.map((r) => ({
      name: r.name, faction: r.faction as FactionId, rank: r.rank, tier: r.tier,
    })));
    maybeGenerateTopRankDirectAppointMemorial(state);
    addChronicle(state, '军务',
      `枢密院特开武恩科，录武进士${WUKE_EN_QUOTA}名，鼎甲入武英院候缺、余者待诏散馆。`);
    state.toastMessage = `已特开武恩科，录武进士${WUKE_EN_QUOTA}名，武科登科录已呈。`;
    return state;
  }
  const off = officialId ? state.officials[officialId] : undefined;
  if (!off?.wukeWaiting) {
    state.toastMessage = '该员非武英院待诏，无从办理。';
    return state;
  }
  const need = wukejuTeachingRequired(off.wukeTier);
  if (action === 'teach_wuke') {
    if (need === 0) {
      state.toastMessage = '武科一甲出身免教习，无须再教。';
      return state;
    }
    const taught = off.wukeTeachCount ?? 0;
    if (taught >= need) {
      state.toastMessage = `该待诏教习已满散馆之数（${need}次），不宜再教。`;
      return state;
    }
    if (!paySilver(state, 500 * ECONOMY_SCALE, `教习${off.name}`)) return state;
    const bonus = wukejuTeacherBonus(state);
    const teacher = wukejuTeacherName(state);
    off.military = clamp((off.military ?? 50) + bonus, 0, 100);
    off.loyalty = clamp(off.loyalty + bonus * 2, 0, 100);
    off.wukeTeachCount = taught + 1;
    addChronicle(state, '军务',
      `武英院教习武科待诏${off.name}，武略与忠诚稍进（${teacher}指授）。`);
    state.toastMessage = `已教习${off.name}（第${taught + 1}/${need}次，${teacher}执教）。`;
    return state;
  }
  // promote_wuke：散馆，须满教习
  if (!hasCompletedWukejuTeaching(off)) {
    state.toastMessage = need === 0
      ? `${off.name}不必教习，可径行散馆候缺。`
      : `${off.name}教习未满（${off.wukeTeachCount ?? 0}/${need}），须散馆后方得拔擢补武职。`;
    return state;
  }
  off.wukeWaiting = false;
  off.officeLabel = need === 0 ? '武英院翊威郎·候选待缺' : '武英院承节郎·散馆候缺';
  const tp = state.talentPool?.find((t) => t.id === officialId);
  if (tp) tp.inWukeWaiting = false;
  addChronicle(state, '军务',
    `枢密院准${off.name}武英院散馆，${need === 0 ? '鼎甲出身免教习' : `历${off.wukeTeachCount}次教习`}，命候缺补武职。`);
  state.toastMessage = `已准${off.name}武英院散馆，转入候补名录，可于卷宗中任命武职。`;
  return state;
}

function recomputeNationalStats(state: GameState): void {
  const list = Object.values(state.counties);
  if (list.length === 0) return;
  state.nationalMorale = Math.round(list.reduce((a, c) => a + c.morale, 0) / list.length);
  state.totalRefugees = list.reduce((a, c) => a + c.refugees, 0);
}

/**
 * 县级折生成（两折）：
 * - 举荐折：只在真出缺（vacantSeasons>0）时生成。
 * - 弹劾折：知县贪腐或不称职时，由对应按察御史与所属本道监察御史联名上奏，接核查链。
 * 两类折都要求该县本季无其他未决县级折，避免刷屏。
 */
function generateCountyMemorials(state: GameState, rng: SeededRng): void {
  const busyCounties = new Set(
    state.memorials.filter((m) => !m.resolved && m.countyId &&
      ['county_recommendation', 'county_impeachment'].includes(m.kind))
      .map((m) => m.countyId!)
  );
  const allCounties = Object.values(state.counties).filter((c) =>
    !c.underInvestigation && !busyCounties.has(c.id)
    && !state.prefectures[c.prefectureId]?.occupiedBy
  );
  if (allCounties.length === 0) return;

  // 久缺县（>4季）举荐强制置顶，不受三折总量上限与弹劾/升迁挤占。
  const longVacant = allCounties
    .filter((c) => c.vacantSeasons > 4)
    .sort((a, b) => b.vacantSeasons - a.vacantSeasons);
  if (longVacant.length > 0) {
    emitCountyRecommendation(state, rng, longVacant[0], true);
    return;
  }

  // 待决县级折总量上限：全朝堂同时最多 2 份，避免刷屏
  const pending = state.memorials.filter((m) => !m.resolved &&
    ['county_recommendation', 'county_impeachment'].includes(m.kind)).length;
  if (pending >= 2) return;

  // — 优先一：真出缺的县生成举荐折 ——
  const vacant = allCounties.filter((c) => c.vacantSeasons > 0);
  if (vacant.length > 0 && rng.chance(0.7)) {
    const targetCounty = rng.pick(vacant);
    emitCountyRecommendation(state, rng, targetCounty);
    return;
  }

  // 优先一b：县尉自然出缺时补县尉举荐折（不占知县缺额）
  const marshalVacant = allCounties.filter((c) => c.type === '县' && !c.marshalName);
  if (marshalVacant.length > 0 && rng.chance(0.45)) {
    emitCountyRecommendation(state, rng, rng.pick(marshalVacant), false, 'marshal');
    return;
  }

  // — 优先二：贪腐/不称职的县生成弹劾折 ——
  const impeachable = allCounties.filter((c) =>
    c.magistrateName && (
      c.magistrateCorruption >= 58 ||
      (c.hiddenLandRate ?? 0) >= 0.26 ||
      c.magistrateAdmin < 40
    )
  );
  if (impeachable.length > 0 && rng.chance(0.34)) {
    const target = rng.pick(impeachable);
    const cause = target.magistrateAdmin < 40 && target.magistrateCorruption < 58
      ? 'incompetent'
      : (target.hiddenLandRate ?? 0) >= 0.26 && target.magistrateCorruption < 58
      ? 'hidden_land'
      : 'corruption';
    emitCountyImpeachment(state, target, cause);
    return;
  }
}

/**
 * 县级举荐候选：一律从合例候补名录中择取既存待铨官，绝不凭空造人（Candidate 必须可点开卷宗）。
 * 排序按待铨品级由高到低（翰林/翊威郎/军功首功正七品 → 庶吉士/承节郎/荫补/军功次积功从七品 → 府佐/戎佐正八品），
 * 同品级优先年龄较长者使其早入仕，再次举主同派系，末以稳定序号定序。
 * 纯函数、不消费 RNG（eligibleCandidatesForOffice 与排序均只读）。
 */
function pickMeritCountyCandidate(
  state: GameState, county: CountyData, seat: 'magistrate' | 'marshal', preferredFaction?: FactionId,
): Official | undefined {
  const officeId = countySeatOfficeId(county.id, seat);
  const pool = eligibleCandidatesForOffice(state, officeId);
  if (pool.length === 0) return undefined;
  const ranked = [...pool].sort((a, b) => {
    const ga = candidatePinGrade(a, state);
    const gb = candidatePinGrade(b, state);
    const fa = preferredFaction && a.faction === preferredFaction ? 1 : 0;
    const fb = preferredFaction && b.faction === preferredFaction ? 1 : 0;
    return ga - gb
      || (b.age ?? 0) - (a.age ?? 0)
      || fb - fa
      || a.id.localeCompare(b.id);
  });
  return ranked[0];
}

/**
 * 荫叙与吏员出身特旨拔擢折（四类统一通路）。
 * - 恩荫、难荫、府佐、戎佐四类：正四品任上连续两考列上等（上上或上中，跨任不清零），
 *   文由吏部、武由兵部奏报特旨入中央；武系另须亲历克捷录有战功。
 * - 仅生成折子，绝不自动任命；仍须逐级、不越祖制红线与派系锁。
 * - 旧档无连续上等计数或战功者不会被误纳入。纯查询、零 rng。
 */
function buildYinSpecialPromotionMemorial(state: GameState): Memorial | null {
  if ((state.memorials ?? []).some((m) => !m.resolved &&
    (m.kind === 'yin_special_promotion' || m.kind === 'merit_displacement'))) return null;
  const allVacancies = [
    ...(Object.entries(state.centralOffices) as [CentralOfficeId, { holderId: string | null }][])
      .filter(([oid, slot]) => !slot.holderId).map(([oid]) => oid),
    ...Object.entries(state.localOffices).filter(([, slot]) => !slot.holderId).map(([oid]) => oid),
  ];
  const isFourClassOrigin = (o: Official) => {
    const org = officialOrigin(o);
    return org === '荫补' || org === '吏员';
  };
  // 四类统一分轨：吏员取 clerkTrack，荫补取显式 yinTrack（旧档按 faction/military 兜底），与 officialOrigin 单一真相源对齐
  const fourClassTrackIsMilitary = (o: Official) => officialOrigin(o) === '吏员'
    ? clerkTrackOf(o) === '武'
    : yinTrackOf(o) === '武';
  const candidates = Object.values(state.officials)
    .filter((o) => o.status === 'active' && isFourClassOrigin(o) && Boolean(o.officeId))
    .filter((o) => gradeOfOffice(o.officeId!, state) === 4) // 正四品任上
    .filter((o) => (o.consecutiveHighAppraisals ?? 0) >= 2) // 连续两考上等，跨任不清零
    .filter((o) => !fourClassTrackIsMilitary(o) || Boolean(o.warMerit))   // 武系另须战功
    .sort((a, b) => (b.prestige ?? 0) - (a.prestige ?? 0) || a.id.localeCompare(b.id));

  for (const off of candidates) {
    const milTrack = fourClassTrackIsMilitary(off);
    const target = allVacancies.find((oid) => {
      const def = oid in CENTRAL_OFFICES ? CENTRAL_OFFICES[oid as CentralOfficeId] : undefined;
      if (def?.nominationRoute === 'none') return false;
      if (def?.lockedFaction && def.lockedFaction !== off.faction) return false;
      if (isFrontierCommandOffice(state, oid) && off.faction !== 'xungui' && !isClanKinOfficial(off) && !isMeritOrigin(off)) return false;
      if (milTrack !== isMilitaryTrackOffice(oid)) return false;
      // 四类统一特旨仅免出身上限、入中央，不越逐级阶梯与祖制红线。
      if (gradeOfOffice(oid, state) > 3) return false;
      if (!isNextCareerStepOffice(off.officeId, oid, state)) return false;
      return hasGradeCredential(off, oid, state)
        && originAppointmentCheck(off, oid, state, { specialPromotion: true }).allowed;
    });
    if (!target) continue;
    const targetName = getOfficeMeta(target, state).label;
    const ministerId = milTrack
      ? state.centralOffices.bingbu?.holderId
      : state.centralOffices.libu_personnel?.holderId;
    const ministerName = ministerId ? state.officials[ministerId]?.name ?? (milTrack ? '兵部尚书' : '吏部尚书')
      : (milTrack ? '兵部尚书' : '吏部尚书');
    const ministerOffice = milTrack ? '尚书省兵部' : '尚书省吏部';
    const originText = officialOrigin(off) === '吏员'
      ? (clerkTrackOf(off) === '武' ? '戎佐出身' : '府佐出身')
      : (off.yinKind === '难荫' ? '难荫出身' : off.yinKind === '恩荫' ? '恩荫出身' : '荫补出身');
    const reason = milTrack
      ? `${off.name}以${originText}入仕，今于正四品任上连续两考列上等、且亲历克捷录有战功，请特旨升授中央武职${targetName}。`
      : `${off.name}以${originText}入仕，例止地方；今于正四品任上连续两考列上等，请特旨拔擢入中央任${targetName}。`;
    return {
      id: `mem_yin_special_${state.turn}_${off.id}`,
      turn: state.turn,
      kind: 'yin_special_promotion',
      title: `出身特旨拔擢折·${off.name}`,
      senderName: ministerName,
      senderOffice: ministerOffice,
      senderFaction: 'qingliu',
      body: `臣${ministerName}谨奏：${reason}此系破格非常之典，仍依资序逐级、不越祖制，伏陛下圣裁；若准，臣当于铨簿注明特旨缘由。`,
      resolved: false,
      targetOfficialId: off.id,
      targetOfficeId: target,
      choices: [
        { id: 'approve', label: `准奏，特旨拔擢${off.name}为${targetName}`, costEnergy: 1, hint: '越出身上限，本人忠诚大增、本派好感稍升', style: 'primary' },
        { id: 'reject', label: '驳回，仍守出身成例', costEnergy: 0, hint: '铨政守成，当事人与其派系不因此受罚', style: 'secondary' },
      ],
    };
  }
  return null;
}

/** 举荐折：仅为真出缺的县生成；seat=marshal 时为县尉补缺。候选一律取自合例候补名录，池空不出折 */
function emitCountyRecommendation(
  state: GameState, rng: SeededRng, targetCounty: CountyData, urgent = false,
  seat: 'magistrate' | 'marshal' = 'magistrate',
): void {
  const dao = state.daos[targetCounty.daoId as DaoId];
  const pf = state.prefectures[targetCounty.prefectureId];
  const recOfficeId = targetCounty.isFrontierFort || seat === 'marshal'
    ? dao.expeditionOfficeId ?? dao.militaryOfficeId
    : dao.civilOfficeId;
  const recId = state.localOffices[recOfficeId]?.holderId;
  const recOff = recId ? state.officials[recId] : undefined;
  // 候选一律为合例候补名录中的既存待铨官（可点开卷宗），绝不再凭空造人；无合例人选时不出折，留待岁首递补或后续铨选。
  const meritOff = pickMeritCountyCandidate(state, targetCounty, seat, recOff?.faction);
  if (!meritOff) return;
  const cand = {
    id: meritOff.id,
    name: meritOff.name,
    faction: meritOff.faction,
    entryPath: meritOff.entryPath,
    age: meritOff.age,
    admin: meritOff.admin,
    military: meritOff.military,
    corruption: meritOff.corruption,
    isNepotism: false,
    hasHiddenCrime: meritOff.scandalFlag ?? false,
    hometownNote: `${meritOff.entryPath}出身，候补在籍`,
    reputationNote: `${FACTION_META[meritOff.faction].name}同列，${
      recOff?.faction === meritOff.faction ? '与举主同派系，' : ''
    }治才${meritOff.admin >= 78 ? '优' : meritOff.admin >= 60 ? '稳' : '平'}，候补在籍堪任`,
    sourceOfficialId: meritOff.id,
    sourceGrade: meritOff.appraisalPending ?? meritOff.lastAppraisal,
  };
  const isMarshal = seat === 'marshal';
  const seatTitle = isMarshal ? '县尉' : targetCounty.isFrontierFort ? (targetCounty.type === '寨' ? '寨主' : '堡监押') : '知县';

  const intelLevel = state.intelligence?.level ?? 0;
  const intelBase = intelLevel === 0 ? 0 : intelLevel === 1 ? 0.35 : intelLevel === 2 ? 0.55 : 0.8;
  // 举主信用越低，所荐名单自带疑点概率越高；所有源送统一出口整体钳位
  const intelChance = clamp(intelBase + clampP2Modifier('recommendDoubt', recommendationDoubtSource(recOff)), 0, 0.95);
  noteRecommendationIntel(state, {
    present: rng.chance(intelChance),
    candId: cand.id, candName: cand.name,
    countyId: targetCounty.id, countyName: targetCounty.name,
    entryPath: cand.entryPath, factionName: FACTION_META[cand.faction].name,
    corruption: cand.corruption, isNepotism: cand.isNepotism,
    recommendsName: recOff?.name ?? '举主',
    recommendId: recOff?.id,
  });

  state.memorials.unshift({
    id: `mem_rec_${state.turn}_${targetCounty.id}${isMarshal ? '_mar' : ''}`,
    turn: state.turn,
    kind: 'county_recommendation',
    title: `举荐${targetCounty.name}${seatTitle}折`,
    senderName: recOff?.name ?? `${dao.name}署官`,
    senderOffice: recOff?.officeLabel ?? `${dao.name}长官`,
    senderFaction: recOff?.faction ?? 'qingliu',
    senderId: recOff?.id,
    countyId: targetCounty.id, countyName: targetCounty.name, daoId: dao.id,
    countySeat: seat,
    recommenderId: recOff?.id, reviewerName: recOff?.name, candidate: cand,
    body: (isMarshal
      ? `臣${recOff?.name ?? '本道主将'}谨奏：${dao.name}${pf?.name ?? ''}属下${targetCounty.name}县尉出缺，一县捕盗、治安、弓手无可统摄。臣谨于行伍勋贵中举荐${cand.name}（${cand.hometownNote}）补授县尉。${cand.reputationNote} 伏乞圣裁。`
      : targetCounty.isFrontierFort
      ? `臣${recOff?.name ?? '边镇主将'}谨奏：${dao.name}${pf?.name ?? ''}属下${targetCounty.name}防务吃紧，依边军旧制自勋贵中举荐${cand.name}充任${targetCounty.type === '寨' ? '寨主' : '堡监押'}。${cand.reputationNote} 伏乞圣裁。`
      : `臣${recOff?.name ?? '本道长官'}谨奏：${dao.name}${pf?.name ?? ''}属下${targetCounty.name}知县出缺待补，经知府初荐、臣复核无异，拟推${cand.name}（${cand.hometownNote}）补授。${cand.reputationNote} 恭候朱批。`) + '　（若另简名单外之人而不用此荐，是为不纳州府所举；连三不纳，朝议将有反响。）',
    resolved: false,
    urgent: urgent || undefined,
    choices: [
      { id: 'approve', label: '准奏授官', costEnergy: 1, hint: '当季生效，举荐人好感上升，然底细未明', style: 'primary' },
      { id: 'reject', label: '驳回另举', costEnergy: 1, hint: '保留空缺交还另举，连驳损举荐人忠诚', style: 'secondary' },
      { id: 'yushi_quick_check', label: '遣御史当季快访', costEnergy: 1, costSilver: 0, hint: '当季即得公开家世乡评，不耗银、不涉隐案实据', style: 'secondary' },
      { id: 'yushi_check', label: '遣巡按御史明察', costEnergy: 1, costSilver: 0, hint: '不耗银两，下季回报，可查实隐案', style: 'secondary' },
      { id: 'zhongshi_check', label: '遣巡察中使密查（动内帑）', costEnergy: 1, costSilver: 24000, payFrom: 'imperial', hint: '耗内帑，当季得隐案实据，地方短期停摆且宦官势力抬升', style: 'danger' },
    ],
  });
}

/** 道府久不荐才的御史台风闻折，送紫宸殿给玩家信号，避免缺县无声卡死。 */
function buildRecommendationNeglectRumor(state: GameState, daoId: DaoId): Memorial {
  const dao = state.daos[daoId];
  const yushiId = state.centralOffices.yushi_zhongcheng?.holderId;
  const yushi = yushiId ? state.officials[yushiId] : undefined;
  return {
    id: `mem_recom_neglect_${state.turn}_${daoId}`,
    turn: state.turn,
    kind: 'recommendation_neglect',
    title: `风闻：${dao.name}道府怠于荐才`,
    senderName: yushi?.name ?? '御史中丞',
    senderOffice: '御史台',
    senderFaction: 'qingliu',
    daoId,
    body:
      `臣${yushi?.name ?? '御史中丞'}谨奏：近闻${dao.name}一道数县久悬正印，道府但以署理支吾，未闻据实荐才。` +
      `县缺一日不补，钱粮刑名皆无专责，乡评亦无人问。此虽风闻，未敢遽指某人怠政，伏乞陛下切责本道，令速举廉能，或付御史台按问。`,
    resolved: false,
    choices: [
      { id: 'urge_recommend', label: '切责本道，限期荐才', hint: '令道府即举正气为知县，仍须陛下朱批授任', style: 'primary' },
      { id: 'censor_dao', label: '付御史台按问', hint: '清流称许，道府受勘，然本道政务再受扰', style: 'secondary' },
      { id: 'ignore', label: '留中不问', hint: '暂不追究，县缺仍悬', style: 'secondary' },
    ],
  };
}

/** 每季至多一道；取久缺县最多之道生成风闻折。 */
function generateRecommendationNeglectMemorial(state: GameState): void {
  if (state.memorials.some((m) => !m.resolved && m.kind === 'recommendation_neglect')) return;
  const counts = new Map<DaoId, number>();
  Object.values(state.counties).forEach((c) => {
    if (c.vacantSeasons > 4 && !state.prefectures[c.prefectureId]?.occupiedBy) {
      const daoId = c.daoId as DaoId;
      counts.set(daoId, (counts.get(daoId) ?? 0) + 1);
    }
  });
  let worstDao: DaoId | null = null;
  let worstCount = 0;
  counts.forEach((count, daoId) => {
    if (count > worstCount) { worstDao = daoId; worstCount = count; }
  });
  if (!worstDao) return;
  const targetDao = worstDao;
  if (state.memorials.some((m) => !m.resolved && m.kind === 'recommendation_neglect' && m.daoId === targetDao)) return;
  state.memorials.unshift(buildRecommendationNeglectRumor(state, targetDao));
}

/**
 * 弹劾折：知县贪腐/隐田/不称职。
 * 署名口径（州府军及辖区）：对应按察御史与所属本道监察御史联名上奏（与三法司案卷一致）；
 * 旧档按察御史未建置时回退本道监察御史，再缺回退御史中丞，最后回退「御史台」。
 */
function emitCountyImpeachment(state: GameState, county: CountyData, cause: 'corruption' | 'incompetent' | 'hidden_land'): void {
  const dao = state.daos[county.daoId as DaoId];
  const pf = state.prefectures[county.prefectureId];
  const censorId = dao?.censorOfficeId ? state.localOffices[dao.censorOfficeId]?.holderId : undefined;
  const censor = censorId ? state.officials[censorId] : undefined;
  const pfCensorOid = pf ? (pf.censorOfficeId ?? `pf:${pf.id}:censor`) : undefined;
  const pfCensorId = pfCensorOid ? state.localOffices[pfCensorOid]?.holderId : undefined;
  const pfCensor = pfCensorId ? state.officials[pfCensorId] : undefined;
  const yushiId = state.centralOffices.yushi_zhongcheng?.holderId;
  const yushi = yushiId ? state.officials[yushiId] : undefined;
  const sender = pfCensor ?? censor ?? yushi ?? undefined;
  const signers = [pfCensor && `${pfCensor.name}（按察御史）`, censor && `${censor.name}（本道监察御史）`].filter(Boolean);
  const signerText = signers.length ? signers.join('、') : (sender?.name ?? '御史台');
  const name = county.magistrateName!;
  const reasonText = cause === 'incompetent'
    ? '考课连下、案牍积滞，乡评谓其不称职'
    : cause === 'hidden_land'
    ? '田亩隐漏、赋额积亏，疑有庇纵豪强之弊'
    : '风闻贪墨、账目不清，民怨渐起';
  // 县案罪名与证据并入统一口径；付法司后按正式罪名入三法司案。
  const crime = countyCrimeForCause(cause);
  state.memorials.unshift({
    id: `mem_impeach_cty_${state.turn}_${county.id}`,
    turn: state.turn,
    kind: 'county_impeachment',
    title: `弹劾${county.name}知县折`,
    senderName: signerText,
    senderOffice: pfCensor ? '御史台·按察监察' : (sender?.officeLabel ?? '御史台'),
    senderFaction: sender?.faction ?? 'qingliu',
    senderId: sender?.id,
    countyId: county.id, countyName: county.name, daoId: dao.id,
    countyCause: cause,
    impeachmentCrime: `${crime}：${reasonText}`,
    impeachmentEvidence: reasonText,
    body: `臣${signerText}谨奏：${dao.name}${pf?.name ?? ''}${county.name}知县${name}，${reasonText}。风闻未可尽信，然民情可虞，请旨遣使按核，或付三法司按验罪名。伏乞圣断。`,
    resolved: false,
    urgent: false,
    choices: [
      { id: 'yushi_check', label: '遣巡按御史明察', costEnergy: 1, costSilver: 0, hint: '不耗银两，下季回报，可查实贪墨', style: 'primary' },
      { id: 'zhongshi_check', label: '遣巡察中使密查（动内帑）', costEnergy: 1, costSilver: 24000, payFrom: 'imperial', hint: '耗内帑，当季得实据，地方短期停摆且宦官势力抬升', style: 'danger' },
      { id: 'refer_trial', label: '付三法司按验', costEnergy: 1, hint: `按${crime}立案，依三法司回报量刑`, style: 'secondary' },
      { id: 'dismiss', label: '留中不问', costEnergy: 1, hint: '压下弹章，暂不追查', style: 'secondary' },
    ],
  });
}

/**
 * A3：三族边患每季自然压力增量（纯函数，供专项诊断直接断言）。
 * 守备虚弱 +4（原 +7）、守备森严 0、中间档 +2；难制 ×threatGrowth。
 */
export function frontierPressureDelta(state: GameState, fid: FrontierFactionId): number {
  const f = state.frontiers[fid];
  const diffCfg = getDifficultyConfig(state);
  const linkedDao = fid === 'beidi' ? state.daos.shuofang : fid === 'xirong' ? state.daos.hanning : state.daos.taining;
  const defenseWeak = linkedDao.fortification < 55 || linkedDao.armyMorale < 50;
  const defenseSolid = linkedDao.fortification >= 74 && linkedDao.armyMorale >= 68;
  // B：守备强度改为连续量（含兵力/守将/兵种），高守备时边患净增长归零甚至回落
  // 截断「失守→守备崩→边患涨→更易失守」的死亡螺旋。garrisonDefenseScore 满配约 100+。
  const garrison = garrisonDefenseScore(state, linkedDao.id);
  const garrisonRelief = garrison >= 100 ? 2 : garrison >= 78 ? 1 : garrison < 45 ? -1 : 0;
  const pacifiedCount = Object.values(state.frontierZones).filter(
    (z) => z.factionId === fid && z.id !== 'xr_passes' && z.status !== 'hostile'
  ).length;
  const bufferReduction = Math.min(2, pacifiedCount);
  let baseDelta = Math.round((defenseWeak ? 4 : defenseSolid ? 0 : 2) * diffCfg.threatGrowth) - garrisonRelief;
  if (f.threatLevel >= 5) baseDelta = Math.round(baseDelta * 0.5);
  const winterBonus = fid === 'beidi' && state.season === '冬' && state.frontierZones.bd_dongying?.status === 'hostile' ? 3 : 0;
  const bigDefeatThisTurn = f.bigDefeatTurn === state.turn;
  const campaignSuppress = !bigDefeatThisTurn && state.campaigns.some((c) => c.factionId === fid) ? 6 : 0;
  let delta = baseDelta + winterBonus - bufferReduction - campaignSuppress;
  // 三隘防线：隘口在手即省兵省饷（边患增长回落），失守则两军暴露、压力额外上行。
  // 与 garrisonDefenseScore 的 ±守备折算叠加，构成「守隘省饷、失守增兵」的核心代价。
  if (fid === 'xirong') delta += isXirongPassHeld(state) ? -2 : 3;
  const diplo = state.diplomacy?.[fid];
  const appeased = diplo ? diplo.covenant >= 60 : false;
  if (f.threatLevel >= 5 && (defenseSolid || appeased)) delta -= 8;
  return delta;
}

/**
 * A档（杠杆一）：边患降阶资格与概率（纯函数，供专项诊断直接断言）。
 * 守备森严或至少一处羁縻/改流时，压力降到 35 以下即可以 40% 概率降阶
 * 让「修城练兵 + 羁縻绥靖」形成可感知的正反馈，避免高威胁阶永久锁定导致必亡。
 * 压力降低且羁縻达标时按概率降阶，降阶后压力重置到 40
 * 仍需重新经营才能再降一阶，不会一夜平推。
 */
export function frontierDeescalationEligibility(
  state: GameState,
  fid: FrontierFactionId,
): { eligible: boolean; chance: number } {
  const f = state.frontiers[fid];
  if (!f || f.threatLevel <= 1 || f.pressure > 35) return { eligible: false, chance: 0 };
  const linkedDao = fid === 'beidi' ? state.daos.shuofang : fid === 'xirong' ? state.daos.hanning : state.daos.taining;
  const defenseSolid = linkedDao.fortification >= 74 && linkedDao.armyMorale >= 68;
  const pacifiedCount = Object.values(state.frontierZones).filter(
    (z) => z.factionId === fid && z.id !== 'xr_passes' && z.status !== 'hostile'
  ).length;
  if (!defenseSolid && pacifiedCount < 1) return { eligible: false, chance: 0 };
  return { eligible: true, chance: 0.4 };
}

/**
 * 西戎夺隘：概率纯函数，供专项诊断直接断言。
 * 门槛：三隘仍在我手、威胁≥3阶、压力≥50；概率随压力与威胁升、随瀚宁守备降。
 * 5万/6万只是用户举例，不代表绑定数值；真实倍率按诊断回测配平。
 */
export function passSeizureChance(state: GameState): number {
  if (!isXirongPassHeld(state)) return 0;
  const f = state.frontiers.xirong;
  if (!f || f.threatLevel < 3 || f.pressure < 50) return 0;
  const defense = garrisonDefenseScore(state, 'hanning');
  const raw = 0.02
    + (f.pressure - 50) * 0.004
    + (f.threatLevel - 3) * 0.04
    - Math.max(0, defense - 85) * 0.004;
  return clamp(raw, 0.005, 0.35);
}

/** 被击溃的三隘每季小概率重聚为 hostile（暂安不是永久平定） */
export function passRegroupChance(state: GameState): number {
  return state.frontierZones.xr_passes?.status === 'raided' ? 0.10 : 0;
}

/**
 * 玄朔关夺关概率：须长城合拢、北狄3阶以上且压力60以上；朔方守备越厚越难夺。
 * 独立散列掷骰，不消费主 rng；概率仅用于内部判定，UI 不暴露具体数值。
 */
export function greatWallSeizureChance(state: GameState): number {
  if (!isGreatWallStructurallyComplete(state) || !isGreatWallPassHeld(state)) return 0;
  const f = state.frontiers.beidi;
  if (!f || f.threatLevel < 3 || f.pressure < 60) return 0;
  const defense = garrisonDefenseScore(state, 'shuofang');
  const raw = 0.015
    + (f.pressure - 60) * 0.0035
    + (f.threatLevel - 3) * 0.035
    - Math.max(0, defense - 100) * 0.005;
  return clamp(raw, 0.003, 0.30);
}

/** 独立散列掷骰：同一季重放结果一致，且绝不消费主 rng。 */
function independentPassChance(key: string, chance: number): boolean {
  if (chance <= 0) return false;
  return new SeededRng(stableHash(key) >>> 0).chance(chance);
}

/** 在建长城是否遭北狄袭扰：围城、朔方失地、关隘失守三者取一，确定性判定不掷骰。 */
function greatWallUnderRaid(state: GameState): boolean {
  if (state.frontierZones.bd_wall_pass?.status === 'hostile') return true;
  if ((state.sieges ?? []).some((s) => s.factionId === 'beidi' && s.daoId === 'shuofang')) return true;
  return Object.values(state.prefectures).some((pf) => pf.daoId === 'shuofang' && pf.occupiedBy === 'beidi');
}

/** 季末推进四段军事工程：先结算遭袭顺延与追加工费，再判竣工；全程不消费主 rng。 */
function settleGreatWallSeason(state: GameState): void {
  const wall = getGreatWallState(state);
  const hasWork = GREAT_WALL_SEGMENT_ORDER.some((id) => wall.segments[id].status === 'building');
  if (!hasWork) return;
  const delays = applyGreatWallRaidDelays(state, state.turn, greatWallUnderRaid(state));
  delays.forEach((d) => {
    const ok = paySilver(state, d.fee, `${d.label}工费追增`);
    const seg = ensureGreatWallState(state).segments[d.id];
    if (ok) {
      seg.extraSilverDue = Math.max(0, (seg.extraSilverDue ?? 0) - d.fee);
      seg.silverSpent = (seg.silverSpent ?? 0) + d.fee;
      addChronicle(state, '军务', `北狄袭扰${d.label}工次，工期顺延一季，另拨银 ${d.fee.toLocaleString()} 两。`);
    } else {
      seg.dueTurn = (seg.dueTurn ?? state.turn + 1) + 1;
      addChronicle(state, '军务', `${d.label}遭袭停工，工费未给，工期再延一季。`, true);
    }
  });

  const current = ensureGreatWallState(state);
  GREAT_WALL_SEGMENT_ORDER.forEach((id) => {
    const seg = current.segments[id];
    if (seg.status !== 'building') return;
    if ((seg.dueTurn ?? Number.MAX_SAFE_INTEGER) > state.turn) return;
    const note = finishGreatWallSegment(state, id);
    if (note) addChronicle(state, '军务', note, true);
  });
}

/**
 * 第五年春「枢密兵部联名请筑北疆长城」折：
 * 枢密使（有阙依次同知枢密院事、佥书枢密院事）＋兵部尚书（有阙则兵部侍郎）联名。
 * 纯读取在任槽位、不写回存档。
 */
function buildGreatWallAdviceMemorial(state: GameState): Memorial | null {
  // 只触发一次：以固定折 ID 去重（含已裁决仍留在列表的旧折）
  const id = 'mem_gw_advice_y5_advice';
  if (state.memorials.some((m) => m.id === id)) return null;
  // 四段长城均未兴筑（无已成/在建/受损史迹）才提示
  const wall = getGreatWallState(state);
  if (!GREAT_WALL_SEGMENT_ORDER.every((sid) => wall.segments[sid].status === 'unbuilt')) return null;

  const shumiChain: CentralOfficeId[] = ['shumishi', 'shumi_fushi', 'shumi_qianshu'];
  let lead: ReturnType<typeof namedOfficeSender> | null = null;
  for (const oid of shumiChain) {
    const candidate = namedOfficeSender(state, oid, {
      senderName: CENTRAL_OFFICES[oid].name,
      senderOffice: CENTRAL_OFFICES[oid].name,
      senderFaction: 'xungui',
    });
    if (candidate.senderId) {
      lead = candidate;
      break;
    }
  }
  const bingbu = namedOfficeSender(state, 'bingbu', {
    senderName: '兵部侍郎',
    senderOffice: '兵部侍郎（代署）',
    senderFaction: 'xungui',
  });
  const coSigners = [
    { name: bingbu.senderId ? bingbu.senderName : '', office: bingbu.senderOffice, faction: bingbu.senderFaction, note: '兵曹同请' },
  ];

  return {
    id,
    turn: state.turn,
    kind: 'routine_ministry',
    title: '枢密兵部联名请筑北疆长城',
    senderName: lead?.senderName ?? '枢密院',
    senderOffice: lead?.senderOffice ?? '枢密院',
    senderFaction: lead?.senderFaction ?? 'xungui',
    senderId: lead?.senderId,
    body: `臣等备位枢府、兵曹，窃见朔方北界自怀朔塞至玄朔关，旧有长城之制，岁久未修，四段阙然。北狄游骑每缘接壤南犯，边民屡被抄掠，戍卒疲于奔命。若自东段怀朔塞起，依次兴筑安朔障、瀚宁垣，终以玄朔关锁其北门，则铁骑不得径踏我疆，三军可省追奔之劳。工役钱粮，臣等谨核旧例别具，惟陛下裁断。臣等联名谨奏。`,
    resolved: false,
    coSignatures: coSigners,
    choices: [
      { id: 'ack', label: '朱批“知道了”，敕枢密院相度兴筑', costEnergy: 0, hint: '可赴枢密院分段兴筑北疆长城', style: 'primary' },
    ],
  };
}

// 11. 核心回合推进管线（每季换季演算）
export function advanceSeason(prevState: GameState): GameState {
  const state = cloneState(prevState);
  if (state.phase !== 'PLAYING') return state;
  // 旧未决恩荫折异姓候选校正（纯写入、零 rng，幂等），确保家族链自洽
  rectifyLegacyYinMemorials(state);
  // 旧档县尉职位编号归一化（撞号 county:<id> → county:<id>:marshal，纯写入、零 rng、幂等）
  normalizeCountyMarshalOfficeIds(state);
  // 季末提示台账每季重置，结算框只显示刚过去这一季的奏报
  state.seasonNotices = [];

  const diffCfg = getDifficultyConfig(state);
  const rng = new SeededRng(state.rngSeed);
  const usedNames = collectUsedNames(state);

  // ==== 时序约定（用户确认）====
  // 玩家在「季度初」操作；点进下一季时，先用本季（state.season）结算收支与事件
  // 结算完成后才推进 turn/season/year。因此下面所有季末结算读到的都是"刚刚结束的这一季"。
  const isNewYear = state.season === '冬'; // 冬季结算完即跨入新年
  state.grainUsedForSilver = 0; // 每季重置粮折银额度
  state.councilResolvedThisTurn = 0;
  state.appointedOfficesThisTurn = []; // 每季重置：同一官职可重新授任
  state.appraisalHandledOfficialIdsThisTurn = []; // 每季重置：第一批已处置官员名单
  tickCareerSeasons(state); // 累计本季在任官员的履历
  // 岁务钦定：夏秋奉行在季末入账，玩家督责只是追加成效与课绩，不代替季末结算。
  if (state.season === '夏' || state.season === '秋') settleMinistryAgendaStage(state);
  applySeasonalGroupPressure(state); // 群体态度事件的短期朝局承压，每季扣 0.5 分

  // 精力系统已移除，仅保留圣体脉案
  state.emperor.pulseNote = getPulseDiagnosis(state.emperor.health, state.emperor.age, state.emperor.consecutiveOverwork);
  // 士林风向真实影响朝臣归属心——归心则岁末少失人心，怨望则加速离散
  const moodDrift = scholarMoodLoyaltyDrift(state);
  if (moodDrift !== 0) {
    Object.values(state.officials).forEach((o) => {
      if (o.status === 'active') o.loyalty = clamp(o.loyalty + moodDrift, 0, 100);
    });
  }
  // 后妃怨望——久不临幸则怨望渐积，过高则可能卷入宫闱相构
  state.consorts.forEach((c) => {
    if (!c.alive) return;
    const last = c.lastVisitTurn ?? 0;
    if (state.turn - last >= 3) c.resentment = clamp((c.resentment ?? 0) + 2, 0, 100);
  });
  // 后族专权——势力>70 时清流警惕、朝局承压；已裁抑者不重复
  Object.values(state.consortClans ?? {}).forEach((clan) => {
    const consort = state.consorts.find((c) => c.id === clan.consortId && c.alive);
    if (!consort || clan.power <= 70) return;
    state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 3, 0, 100);
    if (!clan.curbed) {
      clan.curbed = true;
      addChronicle(state, '宗室', `${consort.name}父族${clan.name}势焰熏天，在朝多士、田产颇广，清流深以为忧。`, true);
      state.toastMessage = `外戚${clan.name}坐大，势焰熏天，清流深以为忧。`;
    }
  });
  // 嫡长未立压力——有嫡子成年而未立其为储（含立庶），每4季五派各-2；立庶则立即-4
  const heirPressure = settleHeirPressure(state);
  if (heirPressure !== 0) {
    const targetFactions: FactionId[] = ['qingliu', 'xungui', 'shijia', 'haoqiang', 'eunuch'];
    targetFactions.forEach((fid) => {
      if (state.factions[fid]) state.factions[fid].favor = clamp(state.factions[fid].favor + heirPressure, 0, 100);
    });
    addChronicle(state, '宗室', heirPressure < 0
      ? `嫡长已成而储位未正，朝议纷纷，诸派好感俱${getQualitativeFavorDelta(heirPressure)}。`
      : `既立嫡长，国本遂定，诸派称善。`);
  }
  // 先帝遗范庇佑——祭祀后四季内每季小幅安民、镇宗室（列祖法度面板的实效）。
  // 注意此时 turn 尚未 +1，消费的是上一季结算；庇佑到期后不再施加。
  const sac = state.templeSacrifice;
  if (sac && (sac.blessingUntilTurn ?? 0) >= state.turn && (sac.blessingMerit ?? 0) > 0) {
    state.nationalMorale = clamp(state.nationalMorale + sac.blessingMerit!, 0, 100);
    state.rebellionPressure = clamp(state.rebellionPressure - sac.blessingMerit!, 0, 100);
  }

  // 季度结算前统一回写县级官实体属性到 county 快照
  // 覆盖教习/大朝会事件/抄没等所有改属性入口，确保计税与巡辑读到的是当期实效。
  Object.values(state.officials).forEach((off) => {
    if (off.officeId?.startsWith('county:')) syncCountyOfficialSnapshot(state, off);
  });

  // === STEP A0: 在办工程竣工结算（清丈/编审/水利，放入税务计算之前，竣工当季即享税基收益）===
  settlePendingProjects(state, rng);

  // === STEP A0.1: 镇军移屯实边——先给边道入屯粮、满期归还兵源，均在税务/军粮扣除之前 ===
  settleTuntianDeployments(state);

  // === STEP A0.5: P2-② 乡评分层季末推进（每季度强制三选一 + 2 季滞回）===
  // 放在清丈冲击之后、税务抗税之前：两种强冲击各自就地刷新，本步只做常规推进。
  advanceGentryPatterns(state);

  // === STEP A0.6: 第4项 县令依附度 / 地方积案慢变量 ===
  // 依附度只对乡绅打分做轻微软倾斜、不覆盖标签；积案只提供 localUnrest 修正源。
  advanceCountyAttachments(state);
  advanceLocalCaseBacklogs(state);

  // === STEP A: 财政与三军粮饷结算 ===
  const isTaxSeason = state.season === '夏' || state.season === '秋';
  // V1.2税制：夏征银、秋征粮，两条独立流水线。夏税银即时入国库，秋税粮经转运入常平仓。
  let seasonRevenue = 0;      // 本季入国库现银（夏税田赋折银 + 四季商税杂课 + 岁贡 + 青苗本息 + 加税追征）
  // 现银进项分项（供年末大朝会述职按类列账；均为真实结算值，不重复计入 seasonRevenue）
  // 田赋现银账只含夏税折银（秋税征粮入仓、走 seasonGrainRevenue，不计现银）
  let seasonLandTax = 0;      // 夏税田赋折银
  let seasonCommercial = 0;   // 商税盐茶关市杂课
  let seasonTribute = 0;      // 羁縻州岁贡
  let seasonGrainRevenue = 0; // 本季秋税征粮额（另计转运仓储损耗）
  let theoreticalTax = 0;
  // 食邑王府收入按季重算，勿跨季累加（大朝会只读最近一季）
  state.royalFiefIncome = {};
  const hubuVacant = state.centralOffices.hubu.vacantSeasons > 0;
  const daoTaxCollected: Record<DaoId, number> = {
    jingji: 0,
    shuofang: 0,
    hanning: 0,
    qinglan: 0,
    xuanhe: 0,
    taining: 0,
    chengping: 0,
  };

  // 内地观察使民情预警：按道缓存系数（治才高则流民增长被抚平），只在新增流民处乘入
  // 不动田赋/途耗（转运使专责）、不动边境安抚使的清丈追征。
  const observerFactorByDao: Partial<Record<DaoId, number>> = {};
  (Object.keys(state.daos) as DaoId[]).forEach((did) => {
    observerFactorByDao[did] = observerIntelFactor(state, did).factor;
  });
  // 府州知府/知州统筹系数按府缓存；纯函数零 RNG，「军」不设文官返回中性。
  const prefCivilByPf: Partial<Record<string, ReturnType<typeof prefectureCivilEffect>>> = {};
  Object.keys(state.prefectures).forEach((pid) => {
    prefCivilByPf[pid] = prefectureCivilEffect(state, pid);
  });

  Object.values(state.counties).forEach((c) => {
    // V1.4：失守州府所属县不复向朝廷缴税/出丁，流民照常累积
    if (isCountyInOccupiedPrefecture(state, c.id)) {
      c.morale = clamp(c.morale - 1, 5, 100);
      c.refugees += 2;
      return;
    }
    const dao = state.daos[c.daoId as DaoId];
    if (c.vacantSeasons > 0) c.vacantSeasons += 1;
    else c.magistrateTenure += 1;

    // 第4项：积案发酵是轻量事件，压力仍走 localUnrest 统一出口。
    maybeFlareCountyCases(state, c);

    // 改土归流怨恨衰减与叛乱风险
    // 新附休养年数越多，反叛触发门槛与概率越低；沿用原有单次 rng.chance 调用骨架，不新增掷取。
    const inGrace = isNewTerritoryInGrace(state, c);
    const graceYears = inGrace ? (c.newTerritoryGraceYears ?? 1) : 0;
    const unrestThreshold = graceYears ? Math.max(35, 60 - graceYears * 8) : 60;
    const unrestChance = graceYears ? Math.max(0.04, 0.22 - graceYears * 0.06) : 0.22;
    if (c.manUnrest && c.manUnrest > 0) {
      c.manUnrest = Math.max(0, c.manUnrest - (inGrace ? 9 : 7));
      if (c.manUnrest > unrestThreshold && rng.chance(unrestChance)) {
        state.frontiers.nanman.pressure = clamp(state.frontiers.nanman.pressure + 12, 0, 100);
        addRumor(state, '边塞急递', `${c.name}改土归流未久，峒民怨恨尚深，山林屡有骚动。`, 'haoqiang');
      }
    }

    // 休养期新县缓征田赋商税、不记积欠、不入考课；只做定性安辑，不扩大税基。
    if (inGrace) {
      c.morale = clamp(c.morale + 1, 0, 100);
      c.security = clamp(c.security + 1, 0, 100);
      return;
    }

    if (!c.isFrontierFort) {
      // 和平无灾且良吏在任时，州县民心与治安缓慢休养生息、流民渐次归农；贪庸或缺官则暗损民力
      if ((!dao.disaster || dao.disasterRelieved) && !isTreasuryDeficit(state)) {
        // 县尉实权：武略与操守决定巡辑之效（期望值小数部分按掷定），贪腐则侵蚀弓手粮饷
        const patrol = marshalPatrolFactor(c);
        const whole = Math.floor(patrol);
        const secGain = whole + (rng.chance(patrol - whole) ? 1 : 0);
        const leak = marshalCorruptionLeak(c);
        // 县尉巡辑独立于知县良劣生效：武略高则治安自增，贪腐侵蚀弓手粮饷
        if (secGain > 0 && c.security < 88) c.security = clamp(c.security + secGain, 10, 100);
        // 府州知府/知州的抚辑成效叠加在本县良吏/贪庸判定之上，封顶仍为 ±1、保底 20 不变
        const civilRelief = prefCivilByPf[c.prefectureId]?.refugeeRelief ?? 0;
        if (c.vacantSeasons === 0 && c.magistrateAdmin >= 56 && c.magistrateCorruption < 54) {
          if (c.morale < 86) c.morale = clamp(c.morale + 1, 5, 100);
          if (c.refugees > 20) {
            // 流民规模上调后，良吏消化力度同比下调、保底抬到 20，避免流民被迅速吃光导致募兵无源
            c.refugees = Math.max(20, c.refugees - Math.round(4 + (c.magistrateAdmin - 50) * 0.2) - Math.max(0, civilRelief));
          }
        } else if (c.vacantSeasons >= 2 || c.magistrateCorruption >= 62) {
          c.morale = clamp(c.morale - 1, 5, 100);
          // 宗族衰弱放大流民压力（统一出口 +1 封顶，不改原有阈值）
          // 再乘内地观察使民情预警系数（治才高则早察觉、增长放缓；边境道 factor=1 不受影响）
          const observerF = observerFactorByDao[c.daoId as DaoId] ?? 1;
          c.refugees += Math.max(1, Math.round((6 + clampP2Modifier(
            'localUnrest',
            gentryLocalUnrestSource(c),
            nationalPolicyModifierSource(state, 'localUnrest'),
            haoqiangUnrestSource(state),
            countyAttachmentUnrestSource(state, c),
            localCaseBacklogUnrestSource(c),
          )) * observerF)) + Math.max(0, -civilRelief);
        }
        if (leak > 0) {
          c.security = clamp(c.security - 1, 10, 100);
          c.refugees += leak;
        }
        // 多族互竞小概率治安轻摆，只 -1、不堆叠、不连锁触发其他事件
        if (shouldGentrySecurityWobble(state, c)) c.security = clamp(c.security - 1, 10, 100);
      }

      // V1.2 动态税基：田亩（隐田清查后扩大）、在册人丁（隐丁编审后增加）、商业发展度三者共同决定。
      // 理论额按"田亩出力 + 人丁出力"合成，再乘隐田/隐丁折损；清丈与编审直接抬高real税基。
      const registeredPop = c.registeredPop ?? Math.round(c.taxBase * 12);
      const hiddenPopRate = c.hiddenPopRate ?? 0.12;
      // 抛荒之田当年不计田赋，随复垦渐复；荒芜率由 warFallowSystem 真相源维护。
      const landYield = c.taxBase * 23 * warFallowTaxFactor(c);
      // 方案B：普通县在册丁 ×8 后丁税系数按比例降至 0.07，逐县丁税精确不变
      // 寨/堡为纯军事据点、人丁未放大，仍用 0.56。可加性公式，仅改系数不影响清丈/编审的增量口径。
      const pollCoef = c.isFrontierFort ? 0.56 : 0.07;
      const pollYield = registeredPop * pollCoef;
      const theoretical = Math.round(landYield + pollYield);
      // 田亩与人丁随年岁自然演化（长期无战乱则增，边境战事则滞）：
      // 田亩：非边境、无灾荒、民心尚可之县每年自然垦辟 +0.5%；边境道不自然增长。
      // 人丁：基础 +1.2%+民心加成，再乘 (1 - 本道战事压力/100)，压力高时趋近持平。
      if (isNewYear && (!dao.disaster || dao.disasterRelieved)) {
        // 兵燹荒芜每年复垦一次（民心/边境/灾情定快慢）；失守县在上方已 return，不复垦。
        if ((c.warFallowRate ?? 0) > 0) {
          reclaimWarFallow(c, warFallowReclaimFactor(c, {
            isFrontier: !!dao.isFrontier,
            hasDisaster: !!dao.disaster && !dao.disasterRelieved,
          }));
        }
        if (!dao.isFrontier && c.morale >= 45) {
          c.taxBase = Math.round(c.taxBase * 1.005);
        }
        const pressureFactor = 1 - warPressureForDao(state, dao.id) / 100;
        c.registeredPop = Math.round(registeredPop * (1 + (0.012 + c.morale / 12000) * pressureFactor));
        // 宗族秩序崩坏则田册无人维持，隐田每年小幅滋生（硬上限仍 0.55）
        c.hiddenLandRate = clamp(c.hiddenLandRate + gentryHiddenLandGrowth(c), 0.02, 0.55);
      }
      theoreticalTax += theoretical;
      if (isTaxSeason) {
        const vacancyPenalty = c.vacantSeasons >= 3 ? 0.65 : c.vacantSeasons >= 1 ? 0.85 : 1.0;
        // 查核导致的田赋减额由 0.78 调轻为 0.88（道级事件保留、影响不再过大）。
        const stallPenalty = dao.stallSeasons > 0 || c.underInvestigation ? 0.88 : 1.0;
        const disasterPenalty = dao.disaster && !dao.disasterRelieved ? DISASTER_SEVERITY[severityOf(dao)].taxMultiplier : 1.0;
        // 户部尚书治才/操守经部务效率进田赋实收（缺员仍按旧 0.88）
        const hubuPenalty = hubuVacant ? 0.88 : clamp(hubuFactionFactor(state), 0.8, 1.15);
        const corruptLeak = 1 - Math.min(0.35, c.magistrateCorruption * 0.0028);
        // 隐田与隐丁双重漏税；清查田亩/人丁即降低这两项
        const hiddenLeak = 1 - c.hiddenLandRate * 0.7 - hiddenPopRate * 0.3;
        // 知县治才：±10% 实收系数（贪腐≥60 者不给加成），与贪腐漏损叠加
        // 再乘知府/知州统筹系数（属县钱粮稽核），两层独立；军不设文官者按中性 1
        const prefTax = prefCivilByPf[c.prefectureId]?.taxFactor ?? 1;
        const collected = Math.max(
          0,
          Math.round(theoretical * hiddenLeak * corruptLeak * vacancyPenalty * stallPenalty * disasterPenalty * hubuPenalty * magistrateTaxFactor(c) * prefTax)
        );
        // 蠲免诏令：该道处于蠲免期时，本季田赋全免（收买民心的代价即此缺口）
        const effectiveCollected = isDaoRemitted(state, c.daoId as DaoId) ? 0 : collected;
        // 郡王食邑：该县部分田赋划归王府，国库实收相应减少（银粮合并计入王府岁入）
        const fiefRate = c.fiefOwnerRoyalId ? Math.min(0.5, c.fiefLeakRate ?? 0) : 0;
        const fiefShare = Math.round(effectiveCollected * fiefRate);
        if (fiefShare > 0 && c.fiefOwnerRoyalId) {
          const income = state.royalFiefIncome ?? (state.royalFiefIncome = {});
          income[c.fiefOwnerRoyalId] = (income[c.fiefOwnerRoyalId] ?? 0) + fiefShare;
        }
        const treasuryCollected = effectiveCollected - fiefShare;
        // 夏税征银入国库；秋税征粮入仓（秋粮须经转运，实收另按损耗计）
        if (state.season === '夏') {
          seasonRevenue += treasuryCollected;
          seasonLandTax += treasuryCollected;
        } else seasonGrainRevenue += treasuryCollected;
        daoTaxCollected[c.daoId as DaoId] += treasuryCollected;
        // 税制：实收不足理论额的部分记为积欠，下季连本带欠追征（蠲免期不记积欠）
        if (!isDaoRemitted(state, c.daoId as DaoId) && theoretical > collected) {
          recordTaxArrears(state, c.id, theoretical - collected);
        }
      }
    }
  });

  // 商税与盐茶关市杂课：四季皆征（田赋为主力，商税为常设辅助税），由各道商业发展度、在册人丁、治安与互市决定。
  // V1.5：原仅冬春征收，与"商税为常设税"设定不符，改为四季征收；夏秋田赋仍为主力进项。
  {
    // 商税杂课同走户部效率，缺员仍按旧 0.84
    const hubuFactor = hubuVacant ? 0.84 : clamp(hubuFactionFactor(state), 0.8, 1.15);
    let commercialDuty = 0;
    Object.values(state.counties).forEach((c) => {
      if (c.isFrontierFort) return;
      if (isNewTerritoryInGrace(state, c)) return; // 休养期新附县缓征商税
      if (isCountyInOccupiedPrefecture(state, c.id)) return; // V1.4：失地无商税
      const commerce = c.commerce ?? 30;
      const pop = c.registeredPop ?? Math.round(c.taxBase * 12);
      // 商业越盛、人丁越众、治安越好，杂课越厚；民心低则商旅不前
      // 方案B：人丁 ×8 后杂课人丁项系数按比例降至 0.03，维持原商税基线
      const local = commerce * 8.4 + pop * 0.03 + c.security * 14 + c.morale * 5;
      // 商税同乘知府/知州统筹系数，与田赋同源、不与转运使途耗重复
      const prefTax = prefCivilByPf[c.prefectureId]?.taxFactor ?? 1;
      const duty = Math.max(120, Math.round(local * (0.55 + state.nationalMorale / 220) * magistrateTaxFactor(c) * prefTax));
      const fiefRate = c.fiefOwnerRoyalId ? Math.min(0.5, c.fiefLeakRate ?? 0) : 0;
      const fiefShare = Math.round(duty * fiefRate);
      if (fiefShare > 0 && c.fiefOwnerRoyalId) {
        const income = state.royalFiefIncome ?? (state.royalFiefIncome = {});
        income[c.fiefOwnerRoyalId] = (income[c.fiefOwnerRoyalId] ?? 0) + fiefShare;
      }
      commercialDuty += duty - fiefShare;
    });
    commercialDuty = Math.round(commercialDuty * hubuFactor);
    // 夏秋田赋为征粮旺季，商旅相对清淡；冬春商路通畅，可全额征收
    const seasonCommerceFactor = isTaxSeason ? 0.6 : 1.0;
    const commercialCollected = Math.round(commercialDuty * seasonCommerceFactor);
    seasonRevenue += commercialCollected;
    seasonCommercial += commercialCollected;
  }
  // 商业发展度随治安与民心缓慢演化：维持原频率（每岁冬春各一次），不因商税改四季而加倍成长
  if (!isTaxSeason) {
    Object.values(state.counties).forEach((c) => {
      if (c.isFrontierFort) return;
      if (isNewTerritoryInGrace(state, c)) return; // 休养期商路未复，商业发展度暂缓演化
      const daoDisaster = state.daos[c.daoId as DaoId]?.disaster && !state.daos[c.daoId as DaoId]?.disasterRelieved;
      const delta = (c.security - 60) / 90 + (c.morale - 65) / 110 - (daoDisaster ? 0.9 : 0);
      c.commerce = clamp(Math.round((c.commerce ?? 30) + delta), 0, 100);
    });
  }

  // 羁縻州岁贡：名实相符，冬季一次入账（四季不重复）；UI 文案亦按「岁贡」口径。
  if (state.season === '冬') {
    Object.values(state.prefectures).forEach((p) => {
      if (p.isJimi && p.annualTribute) {
        seasonRevenue += p.annualTribute;
        seasonTribute += p.annualTribute;
      }
    });
  }

  if (isTaxSeason && theoreticalTax > 0) {
    // 实收率以当季正税（银或粮）对理论额计，供财政评分
    state.legacy.taxCollectionRates.push((seasonRevenue + seasonGrainRevenue) / theoreticalTax);
    if (state.season === '秋') {
      // 秋税因粮食收割而征粮，全额入常平仓；经转运、入仓、保管，途中损耗由治安与户部是否空缺决定
      // 秋粮入仓损耗接户部效率；原 0.9 基准改为乘效率后再按原上下限夹
      const transferEfficiency = clamp(
        0.9 * (hubuVacant ? 1 : clamp(hubuFactionFactor(state), 0.8, 1.15))
          - (hubuVacant ? 0.08 : 0) - (state.nationalMorale < 55 ? 0.05 : 0),
        0.7, 0.95,
      );
      state.grain += Math.round(seasonGrainRevenue * transferEfficiency);
      // 本道仓储分润（边道额外获邻道协济军粮）
      (Object.keys(state.daos) as DaoId[]).forEach((did) => {
        const dao = state.daos[did];
        if (!dao.disaster || dao.disasterRelieved) {
          const localGrainIn = Math.round(daoTaxCollected[did] * 0.55 * transferEfficiency + (dao.isFrontier ? 1900 : 800) * ECONOMY_SCALE);
          dao.grainStock = Math.min(900000, dao.grainStock + localGrainIn);
        }
      });
    }
    // 夏季田赋全额征银入国库，不再产粮；本道仓储夏季仅保留协济基量
    if (state.season === '夏') {
      (Object.keys(state.daos) as DaoId[]).forEach((did) => {
        const dao = state.daos[did];
        if (!dao.disaster || dao.disasterRelieved) {
          dao.grainStock = Math.min(900000, dao.grainStock + (dao.isFrontier ? 1200 : 400) * ECONOMY_SCALE);
        }
      });
    }
  }

  // 青苗法回收：秋税季连本带息收回（20%息），灾年豁免本息并抬民心
  // 豪强掌司农寺则利息被截留（只回本），清流掌寺则全额入官。
  if (state.season === '秋') {
    let greenPrincipal = 0, greenInterest = 0;
    const greenDaoIds = new Set<DaoId>();
    const greenOutline = sinongOutlineGreenSproutAdjustment(state);
    Object.values(state.counties).forEach((c) => {
      const loan = c.greenSproutLoan ?? 0;
      if (loan <= 0) return;
      greenDaoIds.add(c.daoId as DaoId);
      c.greenSproutLoan = 0; c.greenSproutTurn = undefined;
      greenPrincipal += loan;
      const dao = state.daos[c.daoId as DaoId];
      if (dao?.disaster && !dao.disasterRelieved) {
        c.morale = clamp(c.morale + 4, 0, 100); // 灾年豁免，民感皇恩；岁计 bonus 在下方统一入账
        return;
      }
      greenInterest += Math.round(loan * greenOutline.interestRate);
    });
    if (greenPrincipal > 0) {
      if (greenOutline.moraleBonus > 0) {
        greenDaoIds.forEach((daoId) => {
          Object.values(state.counties).forEach((c) => {
            if (c.daoId === daoId) c.morale = clamp(c.morale + greenOutline.moraleBonus, 0, 100);
          });
        });
      }
      const qingFactor = sinongQingFactor(state);
      const holderId = state.centralOffices.dasinong_qing?.holderId;
      const holder = holderId ? state.officials[holderId] : undefined;
      const skimming = holder?.faction === 'haoqiang' || holder?.faction === 'shijia';
      const collectedInterest = skimming ? 0 : Math.round(greenInterest * clamp(qingFactor, 0.5, 1.1));
      state.treasury += greenPrincipal + collectedInterest;
      seasonRevenue += greenPrincipal + collectedInterest;
      if (skimming) {
        state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor + 3, 0, 100);
        addChronicle(state, '政事', `秋税季收回青苗本钱 ${greenPrincipal.toLocaleString()} 两；司农寺为豪强所掌，息钱尽被截留，朝廷仅得本金。`, true);
      } else {
        addChronicle(state, '政事', `秋税季青苗钱连本带息收回 ${(greenPrincipal + collectedInterest).toLocaleString()} 两（本 ${greenPrincipal.toLocaleString()} / 息 ${collectedInterest.toLocaleString()}）。`);
      }
      recordFinanceDeed(state, 'green_sprout', 'instant', `青苗回收：本${greenPrincipal.toLocaleString()}两息${collectedInterest.toLocaleString()}两`);
      state.toastMessage = `青苗钱秋后回收：本 ${greenPrincipal.toLocaleString()} 两、息 ${collectedInterest.toLocaleString()} 两入库。`;
    }
  }

  // Expenses: 三军粮饷 + 宗室俸禄 + 跨季远征追加补给 + 官俸（本折兼支）
  // 原固定 5 万两行政池拆为「行政杂费 + 逐人品级俸禄（折色银）」
  // 本色禄米自国家仓廪支给，按抵支价 3 石=1 两在账本折银呈现（粮可直接折银）。
  const salaryBatch = calculateOfficialSalaries(state);
  // 致仕半俸按季随俸禄批次发放，只计 status='retired' 且已冻结者，死亡转 dead 即停。
  const retirementPension = calculateRetirementPensions(state);
  const ADMIN_MISC_QUARTER = 500 * ECONOMY_SCALE; // 10,000 两/季，中枢与地方常规行政杂费
  let militaryExpense = 0;
  let salarySilverExpense = 0;
  let royalExpense = 0;
  let campaignExpense = 0;
  const addMilitary = (v: number) => { seasonExpense += v; militaryExpense += v; };

  // 安全阀①：亏空季缓发三成折色俸银（记欠俸台账，有结余时优先补发）
  let salaryDeferred = 0;
  if (isTreasuryDeficit(state) && salaryBatch.silverTotal > 0) {
    salaryDeferred = Math.round(salaryBatch.silverTotal * 0.3);
    state.officialSalaryArrears = (state.officialSalaryArrears ?? 0) + salaryDeferred;
  }
  salarySilverExpense = salaryBatch.silverTotal - salaryDeferred;
  // 候缺廪给：候补按县级六品三成（45 两/季）发放；亏空季与在任官同缓发三成记欠俸台账。
  const reserveStipend = calculateReserveStipends(state);
  let reserveStipendDeferred = 0;
  if (isTreasuryDeficit(state) && reserveStipend.silverTotal > 0) {
    reserveStipendDeferred = Math.round(reserveStipend.silverTotal * 0.3);
    state.officialSalaryArrears = (state.officialSalaryArrears ?? 0) + reserveStipendDeferred;
  }
  const stipendSilverExpense = reserveStipend.silverTotal - reserveStipendDeferred;
  state.lastSeasonReserveStipend = stipendSilverExpense;
  state.lastSeasonReserveStipendCount = reserveStipend.count;
  // 本色禄米自仓廪支给（以现粮为限）——粮即折银之实，不重复走国库银。
  const salaryGrainPaid = Math.max(0, Math.min(state.grain, salaryBatch.grainTotal));
  state.grain -= salaryGrainPaid;
  state.lastSeasonOfficialSalaryGrain = salaryGrainPaid;
  state.lastSeasonOfficialSalarySilver = salarySilverExpense;
  state.lastSeasonDockedCount = salaryBatch.dockedCount;

  let seasonExpense = ADMIN_MISC_QUARTER + salarySilverExpense + retirementPension.silverTotal + stipendSilverExpense;
  Object.values(state.daos).forEach((dao) => {
    if (dao.stallSeasons > 0) dao.stallSeasons -= 1;
    // 府州钤辖/都监/知军的军纪按分防兵额加权，季末只修正本道士气一次（±1），不改主将战力
    const pfMilitary = prefectureMilitaryDaoFactor(state, dao.id);
    if (pfMilitary.moraleDelta) {
      dao.armyMorale = clamp(dao.armyMorale + pfMilitary.moraleDelta, 10, 100);
    }
    if (dao.armyType === '禁军') {
      addMilitary(Math.round(dao.troops * 0.075 * ECONOMY_SCALE)); // 朝廷全额
    } else if (dao.armyType === '边军') {
      // 方案C：边道转运使治才高者督运有方，朝廷所担银饷「暗补」稍省（封顶 8%，纯读零 RNG）；缺员不省。
      const subsidySaving = borderSubsidySavings(state, dao.id);
      addMilitary(Math.round(dao.troops * 0.044 * ECONOMY_SCALE * (1 - subsidySaving))); // 朝廷承担半数，另半数由安抚使自本道筹措
      const localShareNeeded = Math.round(dao.troops * 0.055 * ECONOMY_SCALE);
      if (dao.grainStock < localShareNeeded) {
        dao.armyMorale = clamp(dao.armyMorale - 7, 15, 100);
        // 触发文武互劾奏章！
        const anfushiId = state.localOffices[dao.civilOfficeId]?.holderId;
        const jinglueId = dao.expeditionOfficeId ? state.localOffices[dao.expeditionOfficeId]?.holderId : undefined;
        if (anfushiId && jinglueId && !state.memorials.some((m) => !m.resolved && m.kind === 'mutual_impeachment' && m.daoId === dao.id)) {
          const anfu = state.officials[anfushiId];
          const jinglue = state.officials[jinglueId];
          state.memorials.unshift({
            id: `mem_impeach_${state.turn}_${dao.id}`,
            turn: state.turn,
            kind: 'mutual_impeachment',
            title: `${dao.name}安抚使与经略使互劾急折`,
            senderName: `${jinglue.name} / ${anfu.name}`,
            senderOffice: `${dao.name}文武互劾`,
            senderFaction: 'xungui',
            daoId: dao.id,
            targetOfficialId: anfushiId,
            secondaryOfficialId: jinglueId,
            urgent: true,
            body: `经略使${jinglue.name}弹劾安抚使${anfu.name}拖欠本道所负半数边军粮饷，致军心浮动；安抚使${anfu.name}反劾经略使虚冒兵额、挥霍军资。两份弹章同抵宣政殿，伏乞圣断！`,
            resolved: false,
            choices: [
              { id: 'favor_civil', label: '斥责武将虚冒，护安抚使', costEnergy: 1, hint: '清流满意，勋贵怨望且边军士气下跌', style: 'secondary' },
              { id: 'favor_military', label: '严责安抚使筹饷不力，护边将', costEnergy: 1, hint: '边军士气回升，清流哗然抗议', style: 'secondary' },
              { id: 'central_subsidy', label: '国库增拨银90,000两补缺，两厢调停', costEnergy: 1, costSilver: 90000, hint: '耗用国库但保全边境文武与士气', style: 'primary' },
            ],
          });
        }
      } else {
        // 明示口径：边军本道应担半数粮饷，实征按该额的 42% 入仓扣减
        // （约当全军粮饷的两成三），余者朝廷以现银暗补，故不至于本道立竭。
        dao.grainStock -= Math.round(localShareNeeded * BORDER_LOCAL_COLLECT_RATIO);
      }
    } else {
      // 镇军：本道七成（以本道仓储粮供给），朝廷三成。遗诏承诺本道七成须真实扣粮。
      addMilitary(Math.round(dao.troops * 0.024 * ECONOMY_SCALE));
      const localGrainNeeded = Math.round(dao.troops * 0.055 * ECONOMY_SCALE);
      if (dao.grainStock >= localGrainNeeded) {
        dao.grainStock -= localGrainNeeded;
      } else {
        dao.grainStock = 0;
        dao.armyMorale = clamp(dao.armyMorale - 5, 10, 100);
      }
    }
  });

  // 宗室俸禄（子嗣过多冬春尤为吃紧）：宗正寺卿在任可核减虚冒禄米，然宗室怨望
  const stipendUnits = royalStipendUnits(state);
  const stipend = royalStipendEffect(state);
  const grossStipend = Math.round(stipendUnits * 500 * ECONOMY_SCALE * stipend.factor);
  // 食邑供王府：先扣本季划归王府之银粮，其余方由国库支给
  const fiefOffset = Math.round(Object.values(state.royalFiefIncome ?? {}).reduce((a, b) => a + b, 0));
  const stipendDue = Math.max(0, grossStipend - fiefOffset);
  // V1.5 平衡：亏空时暂缓 40% 宗室禄米（记为欠禄），先保军饷行政；有结余时优先补发
  let stipendDeferred = 0;
  if (isTreasuryDeficit(state) && stipendDue > 0) {
    stipendDeferred = Math.round(stipendDue * 0.4);
    state.stipendArrears = (state.stipendArrears ?? 0) + stipendDeferred;
  }
  // 连续欠禄季数：并非亏空季数——有结余而未补清前仍继续累计，补清方重置。
  state.stipendArrearsSeasons = (state.stipendArrears ?? 0) > 0
    ? (state.stipendArrearsSeasons ?? 0) + 1
    : 0;
  royalExpense = stipendDeferred === 0 ? stipendDue : stipendDue - stipendDeferred;
  seasonExpense += royalExpense;
  if (state.turn % 3 === 0) {
    state.factions.imperial.favor = clamp(state.factions.imperial.favor + stipend.favorDelta, 0, 100);
  }

  // 本届考课俸禄增减档（+1 加两成、-1 减两成、0 不变；效力仅至本届、下届重评）
  // 已由 salarySystem.calculateOfficialSalaries 并入名义季俸后再拆银米，
  // 故加俸、减俸在折色银与本色禄米两处同口径体现，不再于此单列银账加俸支出。

  // 跨季战事追加补给（勋贵坐大：军费按坐大档上浮，不战役本身的基础成本）
  const entrenchSupplyFactor = xunguiSupplyCostFactor(state);
  state.campaigns.forEach((cmp) => {
    const supplyCost = Math.round(cmp.extraSupplyCostPerSeason * entrenchSupplyFactor);
    seasonExpense += supplyCost;
    campaignExpense += supplyCost;
    // 逐季军粮按实际出兵人数缩放（原固定 70000 石，大军小仗一个价）。
    // 口径：每人每季 1.6 石（与开拔粮 0.38×ECONOMY_SCALE 同尺度）。
    const troopsForGrain = cmp.committedTroops
      ?? cmp.warLedger?.committedTroops
      ?? (cmp.armySource === 'guard' ? (state.imperialGuard?.troops ?? 30000) : (state.daos[cmp.daoId]?.troops ?? 40000));
    const seasonalGrain = Math.max(6000, Math.round(troopsForGrain * 1.6 / 100) * 100);
    // 军报台账逐季累计实际耗银/耗粮（按真实扣除，仓廪见底则不再虚记）
    if (cmp.warLedger) {
      cmp.warLedger.silverSpent += supplyCost;
      const grainBefore = state.grain;
      state.grain = Math.max(0, grainBefore - seasonalGrain);
      cmp.warLedger.grainSpent += grainBefore - state.grain;
    } else {
      state.grain = Math.max(0, state.grain - seasonalGrain);
    }
  });

  // 新附善后：休养期新县不纳税反而耗国库——军饷、官员俸禄与归附民口粮一并计入边务支出。
  Object.values(state.counties).forEach((c) => {
    if (!isNewTerritoryInGrace(state, c)) return;
    const upkeep = newTerritoryGraceUpkeep(c);
    seasonExpense += upkeep.silver;
    campaignExpense += upkeep.silver; // 结算台账并入边务项，不另开 UI 分类
    state.grain = Math.max(0, state.grain - upkeep.grain);
  });

  // V1.2税制：加税入库、积欠追征、到期停征、苛敛值透出
  const taxSettlement = settleTaxSystem(state);
  seasonRevenue += taxSettlement.addedRevenue;
  // 季末结算框单列：本季加税净入库（进项已含此数，不可重复叠加）
  state.lastSeasonAdditionalTaxRevenue = taxSettlement.taxNetRevenue;

  // 秋税征粮入仓而国库银不增，军饷宗俸仍需现银：银不足时按3石=1两折常平仓粮补银（粮可当银）。
  // 此举让"秋粮入仓"真正能撑起秋冬两季的开支，而非让秋季必陷赤字。
  // 折粮补银确实进了国库（府库增减含它），须同步计入"本季国库进项"
  // 否则结算框"进项−支出"与"府库增减"对不上（差额正是折粮银）。用独立变量累加
  // 只在 lastSeasonRevenue 处并入，不污染 seasonRevenue 本体（年度税账仍按真实税银口径）。
  let grainSubstituteSilver = 0;
  const seasonNetNeed = seasonExpense - seasonRevenue - state.treasury;
  if (seasonNetNeed > 0) {
    grainSubstituteSilver = substituteSilverWithGrain(state, seasonExpense - seasonRevenue).silverFromGrain;
  }
  // 亏空台账：现银先支，不足部分转记 deficit（国库恒 >=0）；结余先填旧欠再入库
  {
    const balance = seasonRevenue - seasonExpense;
    const before = state.deficit ?? 0;
    if (balance >= 0) {
      const paid = Math.min(before, balance);
      state.deficit = before - paid;
      const freeCash = balance - paid;
      state.treasury = Math.max(0, state.treasury) + freeCash;
      // V1.5：填完亏空后，有结余则优先补发缓发的宗室欠禄（以国库现银为限）
      const arrears = state.stipendArrears ?? 0;
      if (arrears > 0 && freeCash > 0 && state.treasury > 0) {
        const repaid = Math.min(Math.floor(arrears), Math.floor(freeCash), Math.floor(state.treasury));
        state.stipendArrears = arrears - repaid;
        state.treasury -= repaid;
      }
      // 宗禄补清后仍有结余，则补发缓发的官俸（欠俸台账）
      const salaryOwed = state.officialSalaryArrears ?? 0;
      const cashLeft = Math.max(0, freeCash - Math.min(freeCash, arrears));
      if (salaryOwed > 0 && cashLeft > 0 && state.treasury > 0) {
        const repaid = Math.min(Math.floor(salaryOwed), Math.floor(cashLeft), Math.floor(state.treasury));
        state.officialSalaryArrears = salaryOwed - repaid;
        state.treasury -= repaid;
      }
      state.lastDeficitChange = -paid;
    } else {
      const short = -balance;
      const fromTreasury = Math.min(Math.max(0, state.treasury), short);
      state.treasury -= fromTreasury;
      state.deficit = before + (short - fromTreasury);
      state.lastDeficitChange = short - fromTreasury;
    }
  }

  // 宗室欠禄久积（连续6季以上）另起怨望线，不并入流民叛乱压力。
  if ((state.stipendArrears ?? 0) <= 0) {
    state.stipendArrearsSeasons = 0;
  } else if ((state.stipendArrearsSeasons ?? 0) >= 6) {
    const before = (state.stipendArrearsSeasons ?? 0);
    state.royals.forEach((r) => {
      if (!r.alive || r.isExternal) return;
      r.resentment = clamp((r.resentment ?? 0) + 3, 0, 100);
      // 欠禄刚满 6 季为强冲击，直接破滞回；之后只维持候选
      notePrincelyHouse(state, r.id, 'resentful', before === 6);
    });
    if (before === 6) {
      addChronicle(state, '宗室', '宗室禄米久缓未清，诸王宗亲怨望渐兴。', true);
    }
  }

  state.lastSeasonRevenue = seasonRevenue + grainSubstituteSilver;
  state.lastSeasonExpense = seasonExpense;
  state.lastSeasonGrainRevenue = seasonGrainRevenue;

  // 年度财政账累积（供年末大朝会汇总；均为平时结算的真实值）
  // 支出分项单列；三公俸禄于季末 settleSangongSalaries 单独扣银，此处按同口径计入账本
  const sangongQuarter = (state.sangong?.length ?? 0) * SANGONG_QUARTERLY_SALARY;
  accumulateAnnualLedger(state, {
    seasonRevenue,
    seasonExpense,
    taxRevenue: seasonLandTax,        // 夏税田赋折银（秋税征粮入仓，不计现银）
    commercial: seasonCommercial,     // 四季商税盐茶关市杂课
    tribute: seasonTribute,           // 羁縻州岁贡（冬季一次）
    // 青苗本息、加税追征等其余进项由 accumulateAnnualLedger 以 seasonRevenue−三项 反推「其他入项」
    expenseParts: {
      military: militaryExpense,
      officialSalary: salarySilverExpense,
      salaryGrainSilver: salaryBatch.grainAsSilver,
      sangongSalary: sangongQuarter,
      adminMisc: ADMIN_MISC_QUARTER,
      royalStipend: royalExpense,
      bonus: 0, // 考课增减俸已并入官员俸禄与禄米折俸，不再单列绩优加俸分项
      campaign: campaignExpense,
      retirementPension: retirementPension.silverTotal,
      reserveStipend: stipendSilverExpense,
    },
  });

  if (isTreasuryDeficit(state)) {
    state.legacy.deficitSeasons += 1;
    state.rebellionPressure = clamp(state.rebellionPressure + 3, 0, 100); // V1.3：原5降为3
    Object.values(state.daos).forEach((d) => {
      d.armyMorale = clamp(d.armyMorale - 3, 10, 100); // V1.3：原5降为3
    });
    addRumor(state, '市井清议', `国库亏空 ${treasuryDeficitAmount(state).toLocaleString()} 两，三军粮饷与宗室俸禄捉襟见肘！`, 'qingliu');
    // 先帝遗诏：三季欠饷，必生哗变。连续三季赤字触发军心崩坏。
    if (state.legacy.deficitSeasons >= 3 && state.legacy.deficitSeasons % 3 === 0) {
      Object.values(state.daos).forEach((d) => {
        d.armyMorale = clamp(d.armyMorale - 12, 5, 100);
      });
      state.rebellionPressure = clamp(state.rebellionPressure + 10, 0, 100);
      addChronicle(state, '军务', `三军积欠粮饷已久，军心哗然，所在骚扰，士气大损。`, true);
      addRumor(state, '市井清议', '三军粮饷久欠，军中怨气沸腾，几至哗变。', 'qingliu');
      state.toastMessage = '⚠ 军饷积欠已久，军心哗变：诸道士气重挫、叛乱压力骤升。';
    }
  } else if (state.legacy.deficitSeasons > 0) {
    // 补足库储即视为清欠，重新计数
    state.legacy.deficitSeasons = 0;
  }

  // 潜邸候选连续 2 季一致才切换正式标签；必须在 turn 推进前结算
  settlePrincelyHouse(state);

  // 本季埋点配额先做 ±0.5 硬限，再固定向 0 回落 0.1；必须在 turn 推进前结算
  settleFactionStanceTrend(state);

  // 宦官连续打压断链——连续两季无白名单打压动作则清零；必须在 turn 推进前结算
  settleEunuchSuppression(state);

  // 第3项：派系积怨只在搁置期自然回落；必须在 turn 推进前结算
  settleFactionGrudge(state);

  // 岁务钦定：冬终先成课、记功过，再封存年度档与翻入新岁。
  if (state.season === '冬') settleMinistryAgendaReport(state);
  if (state.season === '冬') settleSinongOutlineReport(state);

  // === 本季结算完毕，此刻才真正跨入下一季 ===
  const seasonBeforeAdvance = state.season;
  state.turn += 1;
  // 新附休养期满，自本季起照例起征；只写定性编年，不露年数与字段。
  Object.values(state.counties).forEach((c) => {
    if (!isNewTerritoryCounty(state, c) || typeof c.newTerritoryGraceEndTurn !== 'number') return;
    if (state.turn < c.newTerritoryGraceEndTurn) return;
    addChronicle(state, '政事', newTerritoryGraceEndNote(c));
    delete c.newTerritoryGraceYears;
    delete c.newTerritoryGraceEndTurn;
  });
  // 封驳回退目标锁与移屯组合锁只在本季有效，换季即清。
  settleTurnScopedLocks(state);
  state.season = SEASONS[(state.turn - 1) % 4];
  // 大朝会只在春季有效：一入夏即撤去旧朝会，宣政殿该页转历代岁计总录
  if (seasonBeforeAdvance === '春' && state.season !== '春') state.grandCourt = null;
  // 主动廷议每季一次：换季即释放次数（标记存的是上一次的 turn，无需额外清零）
  // state.activeDebateUsedTurn 保留旧 turn，activeDebateUsedThisSeason 以 turn 比对即可。
  if (isNewYear) {
    // 人口同比基线：把刚过去一年的丁口存为"去岁"，供新岁大朝会奏报增减
    snapshotYearlyPopulation(state);
    // 先把整年（含财赋/人事/派系/皇嗣/编年）留档，再归档旧账并开新账
    archiveAnnualRecord(state);
    archiveAnnualLedger(state, state.year + 1);
    state.year += 1;
    state.emperor.age += 1;
    if (state.emperor.age >= 45) {
      state.emperor.health = clamp(state.emperor.health - rng.int(1, 3), 5, 100);
    }
    // 新岁按翻年后局势重开六部一寺岁议；旧岁课报已留在 history 与卷宗中。
    prepareMinistryAgenda(state);
    prepareSinongOutlineYear(state);
    const newYearNotices = [...(state.seasonNotices ?? []), '今岁岁议已开：宣政殿部寺岁务可钦定两项并择差遣使；司农寺岁计亦待订立。'];
    // 候补积滞定性提醒——多年不作为时候补待缺者众，翻春提示擢补或外放，纯文案、不暴露人数、不掷骰。
    const reserveBacklog = Object.values(state.officials).filter((o) => o.status === 'reserve').length;
    if (reserveBacklog >= 60) {
      newYearNotices.push('铨政积滞：候补待缺者众，宜及时擢补实缺，或于崇文殿将久候者外放县佐，以纾廪给。');
    }
    state.seasonNotices = newYearNotices.slice(-8);
  }

  // === STEP B: 缺官效能递减 ===
  (Object.keys(state.centralOffices) as CentralOfficeId[]).forEach((oid) => {
    const slot = state.centralOffices[oid];
    if (!slot.holderId) {
      slot.vacantSeasons += 1;
      if (slot.vacantSeasons >= 5 && slot.vacantSeasons % 2 === 1) {
        addRumor(state, '御史风闻', `${CENTRAL_OFFICES[oid].name}空缺已逾五季，本衙门政务陷入停滞！`, 'qingliu');
      }
    } else {
      slot.vacantSeasons = 0;
    }
  });
  Object.entries(state.localOffices).forEach(([oid, slot]) => {
    if (!slot.holderId) {
      slot.vacantSeasons += 1;
      if (oid.includes(':expedition') || oid.includes(':defense')) {
        const daoId = oid.split(':')[1] as DaoId;
        // 平衡：切断"缺官→城防衰减→失守→再缺官"死亡螺旋。
        // 原为每季-4、下限15，边职一空城防即锁死在15难以回补
        // 改为空悬2季缓冲期后才衰减、每季-2、下限抬至25，给吏部补选留出窗口。
        if (state.daos[daoId]?.isFrontier && slot.vacantSeasons > 2) {
          state.daos[daoId].fortification = clamp(state.daos[daoId].fortification - 2, 25, 100);
        }
      }
    } else {
      slot.vacantSeasons = 0;
    }
  });
  // 六部缺员各有实际代价（铨补/兵籍/刑狱/城防/科场），不止一句风闻
  applyMinistryVacancyPenalties(state);
  // 兵部尚书能力档位每年春季调边军士气一次（缺员已在上式每季扣，不重复）
  if (state.season === '春') applyBingbuMoraleTier(state);
  // 第五年春，若四段长城皆未兴筑，由枢密使（有阙递补同知/佥书）＋兵部尚书（有阙兵部侍郎）联名请筑
  if (state.year === 5 && state.season === '春') {
    const gwAdvice = buildGreatWallAdviceMemorial(state);
    if (gwAdvice) state.memorials.unshift(gwAdvice);
  }
  // 观风参议：在席者按来源道互护/互攻，访察外道田册并上一则民情风闻
  {
    const hiddenDelta = guanfengHiddenLandDelta(state);
    const scope = guanfengSurveyScope(state);
    const surveyed = guanfengSurveyTargets(state, (arr) => rng.pick(arr));
    if (surveyed.length) {
      surveyed.forEach((c) => {
        c.hiddenLandRate = clamp((c.hiddenLandRate ?? 0.12) - hiddenDelta, 0.02, 0.55);
      });
      addRumor(state, '市井清议', `${scope.rumorLead}，奏${surveyed.map((c) => c.name).join('、')}等处田册尚有遗漏、乡民疾苦可悯，已饬有司更正。`, 'haoqiang');
    }
  }
  // 朝中观望随季缓释，避免中旨一次失当永久累积
  // 第 5 批：三公坐议——高声望忠诚者助观望速释，贪鄙低声望者迟滞（观望值仍隐藏）
  const sangongCounsel = sangongCounselEffect(state);
  state.courtEdictCaution = Math.max(0, (state.courtEdictCaution ?? 0) - (3 + sangongCounsel.stabilizeDelta));
  // 部务指令在下一次结算（即所下令之季的后续一季）仍生效，再下一季清除；冷却保留
  SIX_MINISTRIES.forEach((mid) => {
    const a = state.ministryAffairs?.[mid];
    if (a && a.orderTurn !== undefined && state.turn - a.orderTurn > 1) delete a.order;
  });

  // === STEP C: 巡按御史在办核查回报 ===
  state.investigations.forEach((inv) => {
    if (inv.status === 'in_progress' && inv.dueTurn <= state.turn) {
      inv.status = 'reported';
      if (inv.targetKind === 'candidate' && inv.candidateSnapshot) {
        const c = inv.candidateSnapshot;
        inv.resultType = c.hasHiddenCrime
          ? rng.chance(0.35)
            ? 'obstructed'
            : 'corrupt'
          : c.isNepotism && rng.chance(0.45)
          ? 'nepotism'
          : 'clean';
        inv.reportText =
          inv.resultType === 'corrupt'
            ? `【御史巡按回报】核查${c.name}乡评与账目，查有贪墨劣迹，请旨驳回或拿问！`
            : inv.resultType === 'obstructed'
            ? `【御史巡按回报】地方联手遮掩，所获皆套话，未能查出确据（${c.hometownNote}）。`
            : inv.resultType === 'nepotism'
            ? `【御史巡按回报】风闻${c.name}系举荐人同乡故旧，涉请托之嫌。`
            : `【御史巡按回报】核其履历（${c.hometownNote}），乡评尚可，查无实据。`;
      } else if (inv.countyId && state.counties[inv.countyId]) {
        const county = state.counties[inv.countyId];
        const graftConfirmed = county.magistrateCorruption >= 55 || county.hiddenLandRate >= 0.24;
        const roll = graftConfirmed ? false : rng.chance(0.3);
        inv.resultType = graftConfirmed ? 'corrupt' : roll ? 'obstructed' : 'clean';
        // 密监做实：密监期间贪迹虽未达常阈，也由耳目坐实，不被地方套话遮掩
        if (county.monitoredByEunuch && !graftConfirmed && county.magistrateCorruption >= 45) {
          inv.resultType = 'corrupt';
        }
        inv.reportText = buildCountyIncumbentReport(county, 'yushi', inv.resultType);
      } else if (inv.targetKind === 'official' && inv.targetOfficialId) {
        // 方案二：臧否同僚覆核按被评官员真实档案定性回报（纯读，不消费主 RNG）
        const target = state.officials[inv.targetOfficialId];
        if (target) {
          const graft = (target.corruption ?? 0) >= 55 || target.hiddenTrait === '贪墨';
          const lazy = (target.admin ?? 60) < 40;
          inv.resultType = graft ? 'corrupt' : lazy ? 'public_only' : 'clean';
          inv.reportText = graft
            ? `【御史按验回报】核${target.name}操守与案牍，查有贪墨或操守有亏之实，请旨申饬究问。`
            : lazy
            ? `【御史按验回报】${target.name}治事平平、庶政多滞，未得贪墨实据，宜加策励。`
            : `【御史按验回报】核${target.name}才守，与述职所评相合，查无实据，可销案了结。`;
        }
      } else if (inv.targetKind === 'dao_border' && inv.daoId && state.daos[inv.daoId]) {
        // 道级边情/庶政按验：据本道真实军心、城防与所奏定性回报，纯读不消费主 RNG。
        const dao = state.daos[inv.daoId];
        const weak = (dao.armyMorale ?? 60) < 45 || (dao.fortification ?? 60) < 45;
        inv.resultType = weak ? 'public_only' : 'clean';
        inv.reportText = weak
          ? `【御史按验回报】奉旨按验${dao.name}所奏，本道军心或城防确有未固之处，所奏非尽虚妄，宜饬有司整备边备、申明军纪。`
          : `【御史按验回报】奉旨按验${dao.name}所奏，营伍、城防与陈情相合，未见虚报邀功之实，可销案了结。`;
      }
      addRumor(state, '御史风闻', `${inv.title}已呈报紫宸殿，静候御览处置。`, 'qingliu');
    }
  });

  // === STEP C1：密监县贪迹密折——由皇城司耳目按派生种子主动密奏，不耗主 RNG ===
  emitMonitoredCountyIntel(state);

  // === STEP C2：赐婚海选——到期由宗正寺呈报名册奏折 ===
  reportMarriageSearches(state, rng);

  // === V1.2：贪腐核查连锁链——到期回报并生成裁决奏章 ===
  state.corruptionChains.forEach((chain) => {
    if (chain.result === undefined && chain.dueTurn <= state.turn) {
      const result = resolveCorruptionChain(state, chain, rng);
      const resultLabel = result === 'substantiated' ? '查实' : result === 'false_charge' ? '诬告' : '证据不足';
      const bodyMap: Record<string, string> = {
        substantiated: '赃证俱在，数额明确，人证可质。可下狱追赃、夺俸贬官，或搁置不办。',
        false_charge: '查无实据，系御史听信风闻、刻意构陷。可斥责御史、告诫双方，或维护御史继续盯着。',
        insufficient: '线索零碎，有嫌疑而无铁证。可明升暗降调离、放置长期监视，或结案不问。',
      };
      const choices = result === 'substantiated'
        ? [
            { id: 'imprison', label: '下狱追赃', hint: '吏治加分、御史声望升、该派系大幅离心', style: 'danger' as const },
            { id: 'demote', label: '夺俸贬官', hint: '吏治小升、派系不满较轻、御史失望', style: 'secondary' as const },
            { id: 'shelve', label: '搁置不办', hint: '朝廷公信下滑、该官变本加厉', style: 'secondary' as const },
          ]
        : result === 'false_charge'
        ? [
            { id: 'rebuke', label: '斥责御史', hint: '涉案派系满意、御史台士气受挫', style: 'secondary' as const },
            { id: 'warn', label: '告诫双方', hint: '各方平淡', style: 'secondary' as const },
            { id: 'uphold', label: '维护御史继续查', hint: '清流满意、涉案官员忠诚暴跌', style: 'primary' as const },
          ]
        : [
            { id: 'transfer', label: '明升暗降调离', hint: '风险暂移，党羽仍在', style: 'secondary' as const },
            { id: 'monitor', label: '放置长期监视', hint: '留待紫宸殿再查，占一条密报线', style: 'primary' as const },
            { id: 'close', label: '结案不问', hint: '隐患留存，日后或演成大案', style: 'secondary' as const },
          ];
      state.memorials.unshift({
        id: `mem_corruption_${chain.id}`,
        turn: state.turn,
        kind: 'crisis_event',
        title: `贪腐案回报：${chain.targetName}（${resultLabel}）`,
        ...namedOfficeSender(state, 'yushi_zhongcheng', {
          senderName: '御史台', senderOffice: '御史台', senderFaction: 'qingliu',
        }),
        body: `臣奉旨核查${chain.targetName}贪腐一案，今有回报：${bodyMap[result]} 此事关系派系体面，伏候圣裁。`,
        resolved: false,
        urgent: result === 'substantiated',
        choices,
        eventTemplateId: `corruption_chain:${chain.id}`,
      });
    }
  });

  // === 三法司会审：在审弹劾案到期回报，生成定罪折（接宣政殿刑狱页） ===
  reportImpeachments(state, rng);

  // === 皇城司主动移文：密档罪证积累者，请皇帝朱批付法司（每季至多一件） ===
  scanHuangchengsiTransfers(state);

  // === STEP D: 人物生命周期（岁数增长、丁忧期满、致仕请辞、自然病逝、后宫分娩与宗室成长） ===
  Object.values(state.officials).forEach((off) => {
    if (off.status === 'dead') return;
    if (isNewYear) {
      off.age += 1;
      if (off.age >= 60) {
        off.admin = Math.max(25, off.admin - 2);
        off.military = Math.max(20, off.military - 2);
      }
      // 县级官老化后回写 county 快照，杜绝卷宗属性与计税/巡辑口径脱钩
      if (off.officeId?.startsWith('county:')) syncCountyOfficialSnapshot(state, off);
      // 待铨停铨（《官制总叙》）：文武待铨官年满五十五仍未补实缺，予停铨，
      // 退出铨选序列、停发候缺廪给，不走致仕（其尚未正式任官）；年龄线优先于候补满5/8年外放县佐。
      // 两院待制不属待铨之列（不设额限、按原官品级计致仕年岁），不在此停铨。
      // 纯写字段、零 RNG 消费，仅跨年判定一次。
      if (off.status === 'reserve' && off.age >= 55 && !isDaizhi(off)) {
        off.status = 'halted';
        off.officeLabel = '停铨（年高未补）';
        state.talentPool = (state.talentPool ?? []).filter((t) => t.id !== off.id);
        addChronicle(state, '人事', `${off.name}久候无缺、年及致仕之限，有司奏请停铨，罢候缺廪给，退出铨选。`);
      }
    }
    if (off.status === 'active') {
      off.tenureSeasons += 1;
      if (off.tenureSeasons >= 12 && off.officeId?.includes(':expedition')) {
        off.ambition = clamp(off.ambition + 3, 0, 100);
      }
      if (off.salaryDockSeasons && off.salaryDockSeasons > 0) {
        off.salaryDockSeasons -= 1;
      }
    }
    if (off.status === 'mourning' && off.mourningRemaining !== undefined) {
      off.mourningRemaining -= 1;
      if (off.mourningRemaining <= 0) {
        off.status = 'reserve';
        off.officeLabel = '丁忧期满候补';
        off.mourningRemaining = undefined;
        addChronicle(state, '人事', `${off.name}丁忧二十七个月期满起复，已入候补名录。`);
      }
    }
    if ((off.status === 'dismissed' || off.status === 'demoted') && !off.neverReuse && off.dismissedCooldown) {
      off.dismissedCooldown -= 1;
      if (off.dismissedCooldown <= 0) {
        off.status = 'reserve';
        off.officeLabel = '贬后复起候补';
      }
    }

    // 强硬官员多次被强压 → 提升主动求致仕概率（不受年龄限制）
    const coercion = state.coercionPressure?.[off.id] ?? 0;
    if (
      coercion >= 3 &&
      off.status === 'active' &&
      off.personality === 'strong' &&
      rng.chance(Math.min(0.5, (coercion - 2) * 0.12)) &&
      !state.memorials.some((m) => !m.resolved && m.kind === 'retirement_request' && m.targetOfficialId === off.id)
    ) {
      state.memorials.unshift({
        id: `mem_coerce_ret_${state.turn}_${off.id}`,
        turn: state.turn,
        kind: 'retirement_request',
        title: `${off.officeLabel}${off.name}称病乞休折`,
        senderName: off.name,
        senderOffice: off.officeLabel,
        senderFaction: off.faction,
        senderId: off.id,
        targetOfficialId: off.id,
        body: `臣${off.name}连岁奉诏，心力交瘁，旧疾复发，恳请解印归乡、以养余生。伏乞恩准。`,
        resolved: false,
        choices: [
          { id: 'allow_retire', label: '准其致仕', costEnergy: 1, hint: '酬其体面，同派怨气稍缓', style: 'primary' },
          { id: 'deny_retire', label: '夺情留任', costEnergy: 1, hint: '强留任事，忠忱或转怨怼', style: 'danger' },
        ],
      });
    }

    // 致仕请示（新制：分级年龄 + 战争豁免 + 观风/三公例外；仅跨年判定一次）
    const hasOpenRetirement = state.memorials.some(
      (m) => !m.resolved && m.kind === 'retirement_request' && m.targetOfficialId === off.id
    );
    if (isNewYear && !hasOpenRetirement) {
      const verdict = evaluateRetirement(state, off);
      const retained = off.retainedPastRetirement ?? 0;
      // 挽留封顶：最多延缓两年（九成/八成两档衰减）；满两年后致仕折照常出，
      // 由 buildRetirementMemorial 不再给挽留选项，只能准其致仕。
      if (verdict.shouldRequest) {
        // 已挽留者改用派生 RNG 判定再次致仕折，主 RNG 消费次数与此前一致（零主 RNG 漂移）。
        const fileRng = retained > 0 && !verdict.mandatory
          ? new SeededRng((state.rngSeed ^ 0x5245544E ^ state.turn ^ off.id.length) | 0)
          : rng;
        if (fileRng.chance(verdict.chance)) {
          state.memorials.unshift(buildRetirementMemorial(
            state, off, verdict, state.turn, vacantSangongTitles(state)
          ));
        }
      }
    }

    // 随机丁忧事件（青壮年官员父母亡故）
    if (
      off.status === 'active' &&
      off.faction !== 'eunuch' &&
      off.age < 52 &&
      rng.chance(0.003) &&
      !state.memorials.some((m) => !m.resolved && m.kind === 'mourning_notice')
    ) {
      state.memorials.unshift({
        id: `mem_mourn_${state.turn}_${off.id}`,
        turn: state.turn,
        kind: 'mourning_notice',
        title: `${off.officeLabel}${off.name}丁忧请辞折`,
        senderName: off.name,
        senderOffice: off.officeLabel,
        senderFaction: off.faction,
        targetOfficialId: off.id,
        body: `臣${off.name}忽闻亲丧，依祖制须辞官返乡丁忧守制二十七个月（九季），不敢擅离，谨具折奏闻。`,
        resolved: false,
        choices: [
          { id: 'allow_mourning', label: '依礼准其丁忧九季', costEnergy: 0, hint: '岗位空缺一段时日，合乎礼法，亦是换人契机', style: 'primary' },
          { id: 'duoqing', label: '下诏夺情，强留任事', costEnergy: 1, hint: '保住要职，然清流必群起论列，本人声望受损', style: 'danger' },
        ],
      });
    }

    // 自然病逝判定（先帝老臣到期强制薨逝，走同一条病逝/谥议链）
    const deathProb =
      off.age >= off.lifespan
        ? 0.35
        : off.age >= 70
        ? 0.09
        : off.age >= 60
        ? 0.025
        : 0.002;
    const fatedDeath = off.fatedDeathTurn !== undefined && state.turn >= off.fatedDeathTurn;
    const shouldDie = fatedDeath || rng.chance(deathProb);
    if (shouldDie) {
      // 难荫资格（任上病故须正三品及以上、致仕后病故不算）：在清槽前取在任品级与衔
      const diedInOffice = off.status === 'active' && Boolean(off.officeId);
      const finalGrade = diedInOffice ? gradeOfOffice(off.officeId!, state) : undefined;
      // 清槽前定文武轨，供难荫折按轨由吏部/兵部具名上奏
      const finalTrack: '文' | '武' = isMilitaryTrackOffice(off.officeId ?? '') ? '武' : '文';
      const finalOfficeLabel = off.officeLabel;
      if (off.officeId && off.officeId in state.centralOffices) {
        state.centralOffices[off.officeId as CentralOfficeId].holderId = null;
        registerVacancy(state, off.officeId, 'death');
      } else if (off.officeId && state.localOffices[off.officeId]) {
        state.localOffices[off.officeId].holderId = null;
        registerVacancy(state, off.officeId, 'death');
      }
      // 县级官自然死亡同步清 county 平铺字段（此前只清实体，县里仍显示其在任）
      vacateCountySeat(state, off, 'death');
      closeCareer(off, state.turn);
      const oldLabel = off.officeLabel;
      off.officeId = null;
      off.status = 'dead';
      off.officeLabel = '已故';
      // 外放县佐者身故即销去县里挂名，避免县况台账留下故人
      if (off.sinecureCountyId) {
        const sinecureCounty = state.counties[off.sinecureCountyId];
        if (sinecureCounty?.sinecureAssignees) {
          sinecureCounty.sinecureAssignees = sinecureCounty.sinecureAssignees.filter((a) => a.id !== off.id);
        }
        delete off.sinecureCountyId;
      }
      // 三公薨逝即销册，太尉/司徒/司空衔位腾出，可再授他人
      if (state.sangong?.length) {
        state.sangong = state.sangong.filter((r) => r.officialId !== off.id);
      }
      // 编年按真实有无子嗣定性（动态名册在世男丁，或已入仕子嗣），不再依赖静态 hasHeir
      const hasRealSon =
        (state.offspring ?? []).some((o) => o.fatherId === off.id && o.alive && o.gender === '男') ||
        (off.childrenIds ?? []).some((cid) => Boolean(state.officials[cid]));
      addChronicle(state, '人事', fatedDeath
        ? `先帝顾命老臣${oldLabel}${off.name}薨逝，享年${off.age}岁。两朝元老，朝野震悼。`
        : `${oldLabel}${off.name}病逝，享年${off.age}岁。${hasRealSon ? '身后有子承嗣。' : '无子，宗祀不续。'}`, true);
      // 凡绑定宗支/外戚的官员病故，一律同步销名册在世标记并记死因（含皇弟靖安亲王特例）：
      // 否则会出现「官员已死、名册仍在世」的脱节，死人经直任/宗支科举候选复活，
      // 亦令禁军兜底永不触发、宫变判定与廷议抽取误认其尚在。commandsGuards 特意保留，交由兜底判断。
      syncKinDeathOnOfficialDeath(state, off, '病逝');
      // 曾任正三品以上且终身无过者，在职或致仕后病逝皆议谥入《辅臣录》。
      const eligibleForShiyi =
        off.faction !== 'eunuch' && hasHighGradeService(state, off) && hasCleanRecord(state, off);
      if (eligibleForShiyi) {
        appendShiyiMemorial(state, off, highestOfficeLabel(state, off), '病逝', rng);
      } else if (off.pendingShame && off.faction !== 'eunuch') {
        // 犯罪削职者死后立恶谥折入《佞臣录》，用削职前官职与「削职」死因。
        // 削职时已清履历，文武与品级须从标记回填，否则会被误判为文臣。
        appendShiyiMemorial(state, off, off.pendingShame.officeLabel, '削职后病逝', rng, {
          finalGrade: off.pendingShame.grade,
          finalMartial: off.pendingShame.martial,
        });
      }
      // 难荫资格登记：仅任上正三品及以上病故者，待有成年未仕子弟时出难荫折交朱批；
      // 致仕后病故、低品病故、始终无子嗣皆不登记。纯读、零 rng 消费。
      if (diedInOffice && finalGrade !== undefined) {
        registerNanyinForFallen(state, off, '病故', finalTrack, finalOfficeLabel, finalGrade);
      }
      // 旧版此处自动荫子入候补；新制改由难荫折朱批，不再自动造人。
      // 保留等量主 RNG 消费（参数与旧版一致、结果丢弃不入册），守零主 RNG 漂移。
      const carry = takeAdultOffspringOf(state, off.id);
      if (carry && off.faction !== 'eunuch') {
        rng.int(100, 999);
        createOfficial(rng, `off_heir_${state.turn}_0`, off.faction, collectUsedNames(state), state.emperor.surname, {
          age: carry.age,
          entryPath: '荫补',
          overrideName: carry.name,
        });
      }
    }
  });

  // 后宫与宗室生命周期
  state.consorts.forEach((c) => {
    if (!c.alive) return;
    if (isNewYear) c.age += 1;
    // 后妃自然病故（每季判定，参照官员分档略温和；健康亏虚者概率上浮）
    const consortDeathProb = (
      c.age >= 80 ? 0.22
      : c.age >= 70 ? 0.06
      : c.age >= 60 ? 0.018
      : 0.0015
    ) * (c.health < 45 ? 1.6 : 1);
    if (rng.chance(consortDeathProb)) {
      c.alive = false;
      c.deathCause = '病逝';
      addChronicle(state, '宗室', `${c.name}薨逝，享年${c.age}岁。合宫举哀。`, true);
      recordPersonageEvent(state, c.id, `薨逝，享年${c.age}岁。`, '薨逝');
      return;
    }
    if (c.cooldownSeasons > 0) c.cooldownSeasons -= 1;
    if (c.pregnantSeasons) {
      c.pregnantSeasons += 1;
      if (c.pregnantSeasons >= 4) {
        c.pregnantSeasons = undefined;
        // 流产 / 难产判定
        const miscarriage = c.health < 55 ? rng.chance(0.22) : rng.chance(0.08);
        if (miscarriage) {
          c.health = clamp(c.health - 12, 15, 100);
          c.cooldownSeasons = 6;
          addChronicle(state, '宗室', `${c.name}不幸小产，母体受损，敕太医院静心调养六季。`);
          recordPersonageEvent(state, c.id, '不幸小产，母体受损，敕太医院调养六季。', '宫闱');
        } else {
          const difficultBirth = c.health < 50 ? rng.chance(0.18) : rng.chance(0.05);
          c.births += 1;
          c.cooldownSeasons = 6; // 架构书：每产一胎须经六个回合调养
          const isBoy = rng.chance(0.52);
          const childId = `royal_${state.turn}_${rng.int(100, 999)}`;
          // 宗室出生不立即取名，由宗正寺卿奏请皇帝赐名（三选一）
          // 先用占位名，玉牒待钦定；皇子冠字辈、皇女不设字辈
          const placeholder = `${state.emperor.surname}${isBoy ? '某' : '氏'}`;
          const child: RoyalMember = {
            id: childId,
            name: placeholder,
            relation: isBoy ? '皇子' : '皇女',
            gender: isBoy ? '男' : '女',
            age: 0,
            health: rng.int(65, 92),
            talent: rng.int(45, 90),
            title: isBoy ? '皇子（未封）' : '公主',
            isCrownPrince: false,
            childrenCount: 0,
            alive: true,
            motherId: c.id,
            birthTurn: state.turn,
            // 嫡庶出生固化——生母当季位号为皇后即嫡出，继后入宫/生母改封不追溯
            isLegitimate: c.rank === '皇后',
            birthMotherRank: c.rank,
          };
          child.portrait = pickPortrait(ROYAL_PORTRAITS[child.relation] ?? ROYAL_PORTRAITS['皇子']);
          state.royals.push(child);
          if (!state.pendingRoyalNaming) state.pendingRoyalNaming = [];
          const namingCandidates = isBoy
            ? generatePrinceNameCandidates(state, rng)
            : generatePrincessNameCandidates(state, rng);
          state.pendingRoyalNaming.push({
            id: childId,
            relation: isBoy ? '皇子' : '皇女',
            gender: isBoy ? '男' : '女',
            birthTurn: state.turn,
            candidates: namingCandidates,
            motherName: c.name,
          });
      // 赐名走太监报喜弹窗（NamingPopup），不生成奏章进待批列表。
          addChronicle(state, '宗室', `${c.name}诞育${isBoy ? '皇子' : '皇女'}，宗正寺拟名三帧，候陛下钦定。`, true);
          // 个人档案：生母与新生儿双方各记一笔
          recordPersonageEvent(state, c.id, `诞育${isBoy ? '皇子' : '皇女'}（第${c.births}胎），宗正寺奏请赐名。`, '诞育');
          recordPersonageEvent(state, childId, `为${c.name}所出${isBoy ? '皇子' : '皇女'}，玉牒待钦定。`, '诞育');
          if (difficultBirth) {
            c.health = clamp(c.health - 24, 10, 100);
            if (c.health <= 15) {
              c.alive = false;
              c.deathCause = '难产薨逝';
              addChronicle(state, '宗室', `${c.name}分娩难产而薨，合宫哀恸。`, true);
              recordPersonageEvent(state, c.id, '分娩难产而薨，合宫哀恸。', '薨逝');
            }
          }
        }
      }
    }
  });

  state.royals.forEach((r) => {
    if (!r.alive) return;
    if (isNewYear) {
      r.age += 1;
      // 襁褓夭折概率
      if (r.age <= 6 && rng.chance(r.age <= 2 ? 0.05 : 0.02)) {
        r.alive = false;
        r.deathCause = '幼年夭折';
        addChronicle(state, '宗室', `${r.relation}${r.name}年方${r.age}岁不幸夭折。`);
        recordPersonageEvent(state, r.id, `年方${r.age}岁不幸夭折。`, '薨逝');
        return;
      }
      // 第一位皇子满16岁成年：触发皇弟交还禁军剧情！
      if (r.relation === '皇子' && r.age === 16) {
        if (!r.peerage && !r.isCrownPrince) r.title = '皇子（待封）';
        addChronicle(state, '宗室', `皇子${r.name}年满十六成年，宗正寺奏请定封，亦可立为储君。`, true);
        if (!r.peerage && !state.memorials.some((m) => m.kind === 'royal_peerage' && m.targetRoyalId === r.id && !m.resolved)) {
          const peerageMem = buildPeerageMemorial(state, r, rng);
          if (peerageMem) state.memorials.unshift(peerageMem);
        }
        const brother = state.royals.find((b) => b.id === 'royal_brother' && b.alive && b.commandsGuards);
        if (brother && !state.brotherHandoverTriggered) {
          state.brotherHandoverTriggered = true;
          // 交权折的目的是让留京皇子（非储君）接掌禁军，非"出缺任外臣"。
          const princes = eligibleGuardPrinces(state);
          const princeChoices = princes.slice(0, 3).map((p, i) => ({
            id: `brother_handover_to_prince:${p.id}`,
            label: `传位留京皇子${p.name} · 掌殿前司禁军`,
            hint: `${p.age}岁 · ${p.title || '皇子（未封）'} · 宗室世掌禁军，不入外朝铨选`,
            style: (i === 0 ? 'primary' : 'secondary') as 'primary' | 'secondary',
          }));
          state.memorials.unshift({
            id: `mem_brother_handover_${state.turn}`,
            turn: state.turn,
            kind: 'crisis_event',
            title: '皇弟靖安亲王上表交还皇城禁军兵权',
            senderName: brother.name,
            senderOffice: '殿前司都指挥使（靖安亲王）',
            senderFaction: 'imperial',
            urgent: true,
            body:
              `皇子${r.name}今已十六岁成年，臣弟${brother.name}恪守先帝遗制，谨奉殿前司禁军虎符归还陛下，自请转居闲散亲王。` +
              (princes.length
                ? `今留京皇子${princes.map((p) => p.name).join('、')}堪承此任，宗室世掌禁军，外臣不得与闻。伏候圣裁。`
                : '皇子皆已就藩或无皇子，依祖制仍由宗室血亲掌禁军；若血亲尽无，方由宿卫太监暂署。伏候圣裁。'),
            resolved: false,
            choices: [
              ...princeChoices,
              {
                id: 'brother_handover',
                label: princes.length ? '准奏交权，依祖制传首位留京皇子' : '准奏，仍由宗室血亲掌禁军',
                costEnergy: 1,
                hint: princes.length
                  ? '皇弟转闲散，由宗正寺依齿序简授首位留京皇子，仍由圣裁确认'
                  : '皇子皆就藩，起复皇弟仍掌禁军；血亲尽无则宿卫太监暂署',
                style: 'secondary',
              },
              {
                id: 'brother_keep',
                label: princes.length ? '特批皇弟续掌（违祖制）' : '准奏皇弟续掌禁军（祖制）',
                costEnergy: 1,
                hint: princes.length
                  ? '有留京皇子可承而仍用皇弟，清流将集体弹劾、宫变风险上升'
                  : '无留京皇子可承，宗室血亲续掌于制无违',
                style: princes.length ? 'danger' : 'primary',
              },
            ],
          });
        }
      }
    }
    // 成年宗室自然病故（每季判定，参照官员分档略温和）。
    // 皇弟自带官员身份（off_royal_brother），其病故已由上方官员循环判定并同步宗室状态，此处排除以免双重抽取。
    if (r.age > 6 && r.id !== 'royal_brother') {
      const royalDeathProb =
        r.age >= 85 ? 0.25
        : r.age >= 75 ? 0.07
        : r.age >= 65 ? 0.02
        : 0.0015;
      if (rng.chance(royalDeathProb)) {
        r.alive = false;
        r.deathCause = '病逝';
        r.commandsGuards = false;
        // 太子薨逝即空悬储位，季末续奏立储
        clearFallenCrownPrince(state, r);
        addChronicle(state, '宗室', `${r.relation}${r.name}薨逝，享年${r.age}岁。`);
        recordPersonageEvent(state, r.id, `薨逝，享年${r.age}岁。`, '薨逝');
      }
    }
  });

    // 兜底：皇城禁军不可无人统辖，按祖制优先级安置：
  // 留京皇子 → 起复皇弟 → 远支宗室权署 → 宿卫太监暂署。交权折未决时不动，保留玩家圣裁权。
  const holderId = state.centralOffices.dianqiansi?.holderId;
  const holder = holderId ? state.officials[holderId] : undefined;
  const holderValid = Boolean(holder && holder.status !== 'dead' && holder.officeId === 'dianqiansi');
  const handoverPending = (state.memorials ?? []).some((m) => !m.resolved && m.id.startsWith('mem_brother_handover_'));
  if (!holderValid && !handoverPending) {
    const inst = installGuardCommander(state, rng, undefined, '皇室血亲无可用者');
    refreshPalaceSecurity(state);
    if (inst.kind === 'eunuch') {
      addChronicle(state, '人事', `靖安亲王薨逝或殿前司无血亲可承，${inst.note}`, true);
    } else if (inst.kind === 'kin') {
      addChronicle(state, '宗室', `殿前司空阙、血亲无可用者，${inst.note}`, true);
    } else if (inst.kind === 'brother') {
      addChronicle(state, '宗室', `殿前司空阙，${inst.note}`, true);
    }
  }

  // === 谱牒：年度宗支生育 + 年二十未婚选妃奏请 ===
  if (isNewYear) {
    advanceLineageBirths(state, rng);
    // 官员动态子嗣后台生育（派生 RNG、主 RNG 零消耗）
    advanceOfficialBirths(state);
    generateWeddingRequests(state);
    // 宗正寺卿缺员且宗支暂乏时寻访宗支补员，杜绝无人可任
    ensureZongzhengReserve(state);
  }

  // === 心腹近臣季末结算：失眷退回本出派系，达标者循资渐转（纯写字段、零主 RNG）===
  {
    const res = settleConfidants(state);
    res.lost.forEach((item) => {
      if (item.lostFavor) {
        addChronicle(state, '人事', `${item.name}失帝眷，复归${FACTION_META[item.originFaction].name}。`, true);
      }
    });
    if (res.gained) {
      const g = res.gained;
      addChronicle(state, '人事', `帝眷${g.name}日隆，擢列心腹近臣，以${confidantOriginLabel(g.reason)}见知，拱卫圣意。`, true);
      pushSeasonNotice(state, `${g.name}累著忠绩，帝擢列心腹近臣。`);
    }
    calculateAllFactionPowers(state);
  }

  // === STEP E: 定期科举与考课（三载一举，错峰举行） ===
  // 错峰：文举第9季（turn%12===9）、祭祀第10季、武举第11季、考课第12季、殿最第13季。
  // 先放榜取士入池，再考课黜陟，避免贬官无候选可用；相位判定 + lastKejuTurn 去重，旧档兼容。
  if (state.turn % 12 === 9 && state.lastKejuTurn !== state.turn) {
    state.lastKejuTurn = state.turn;
    const libuOff = state.centralOffices.libu_rites.holderId ? state.officials[state.centralOffices.libu_rites.holderId] : undefined;
    const policy = state.kejuPolicy ?? { quota: 8 as const, enQuota: 4 as const, restrictYin: false, regionalQuota: false, examFocus: '经义' as const };
    const newCount = policy.quota;
    if (!state.talentPool) state.talentPool = [];
    // 扩应试池至录取名额 4 倍（四取一），子嗣占池至多三成、平民始终占多数
    // 身份只影响才具分布（子嗣下限高、平民上限高），全员按才具降序取前 newCount，余者落第。
  // 前 4 人使用主 rng，扩池与落第候选使用派生 rng，不污染共享名字池。
    const poolSize = newCount * EXAM_POOL_MULTIPLIER;
    const kejuExtraRng = new SeededRng(state.rngSeed + state.turn * 7919 + 104729);
    const scoreRng = examDerivedRng(state, 104729 + 17);
    const localUsed = new Set(usedNames);
    const offspringPool = pickExamOffspring(state, Math.floor(poolSize * OFFSPRING_POOL_CAP_RATIO));
    let offspringCursor = 0;
    // 同日：礼部尚书派系影响文举正科应试池门第构成——录取仍纯按才具、不设配额
    // 只调入场考生的门第倾斜：清流掌礼部明显抬清流寒门，世家掌礼部明显抬世家/勋贵/豪强。
    // 保留国策限荫、实务/策论、士林风向叠加；仅调 r.chance 阈值与 r.pick 数组内容
    // 调用次数与数组长度均不变。
    const libuFaction = libuOff?.faction;
    const libuCommonerBase = libuFaction === 'qingliu' ? 0.90 : libuFaction === 'shijia' ? 0.40 : 0.82;
    // 非主流派系权重：世家＞豪强＞勋贵，勋贵极少（清流仍为文科举主流，另按 r.chance 取）
    // 数组长度不变（5），r.pick 只消费一次，主 RNG 零漂移。
    const nonCommonerPool: FactionId[] = libuFaction === 'shijia'
      ? ['shijia', 'shijia', 'shijia', 'haoqiang', 'xungui']
      : ['shijia', 'shijia', 'haoqiang', 'haoqiang', 'xungui'];
    const examPool: ExamCandidate<{ id: string; name: string; faction: FactionId; isCommoner: boolean; admin: number }>[] = [];
    for (let i = 0; i < poolSize; i++) {
      const r = i < 4 ? rng : kejuExtraRng;
      const nameSet = i < 4 ? usedNames : localUsed;
      const off = i >= 4 ? offspringPool[offspringCursor++] : undefined;
      // 世家、勋贵、豪强也可科举，但中第比例低于清流（清流正途占多数）
      // 国策影响构成——限荫则寒门清流比例上升，实务/策论偏清流，分道定额则杂派增多
      // 士林风向真实参与科场——风向归心则寒门多取，怨望则世家把持
      const commonerBias = (policy.restrictYin ? 0.10 : 0) + (policy.examFocus === '实务' ? 0.04 : policy.examFocus === '策论' ? 0.02 : 0) + scholarMoodCommonerBias(state);
      const shijiaPush = !off && libuOff?.faction === 'shijia' && i < 2 && !policy.restrictYin;
      const fid: FactionId = off
        ? offspringFaction(state, off)
        : shijiaPush
        ? 'shijia'
        : r.chance(Math.min(0.98, libuCommonerBase + commonerBias))
        ? 'qingliu'
        // 皇权势力（宗室/外戚）改由宗支应试链按才录取，抽签池不再设 imperial 名额
        // 仍保留原数组长度与 r.pick 一次调用。
        : r.pick<FactionId>(policy.regionalQuota
          ? ['shijia', 'xungui', 'haoqiang', 'qingliu', 'shijia']
          : nonCommonerPool);
      const id = `off_kj_${state.turn}_${i}`;
      const jinshi = createOfficial(r, id, fid, nameSet, state.emperor.surname, {
        entryPath: '科举',
        age: off ? off.age : r.int(22, 34),
        minAdmin: policy.examFocus === '实务' ? 66 : 64,
        overrideName: off?.name,
      });
      const score = examScoreFor(Boolean(off), off?.talent ?? 0, scoreRng);
      examPool.push({
        entry: { id, name: jinshi.name, faction: fid, isCommoner: fid === 'qingliu' && !off, admin: score },
        official: jinshi,
        score,
        offspring: off,
      });
    }
    const winners = selectExamWinners(examPool, newCount);
    const rankCandidates: { id: string; name: string; faction: FactionId; isCommoner: boolean; admin: number }[] = [];
    const kjTalentPool = state.talentPool ?? (state.talentPool = []);
    winners.forEach((w) => {
      const { id, name, faction } = w.entry;
      w.official.admin = w.score;
      if (w.offspring) {
        w.official.age = w.offspring.age;
        attachBirthFamily(state, w.official, w.offspring);
      }
      if (id.startsWith(`off_kj_${state.turn}_`) && !usedNames.has(name)) usedNames.add(name);
      // 中进士者入翰林院待诏层，须经拔擢方入候选池（不凭空上任）
      w.official.hanlinWaiting = true;
      state.officials[id] = w.official;
      kjTalentPool.push({
        id, name, faction, source: '科举进士', inHanlinWaiting: true,
        personality: w.official.personality, entryYear: state.year,
      });
      rankCandidates.push(w.entry);
    });
    // 当榜内按治才排名分一二三甲，回写待诏条目供卡片显示，登科录按名次记录
    const ranked = rankKejuAdmitted(rankCandidates);
    ranked.forEach((r) => {
      const entry = state.talentPool?.find((t) => t.id === r.id);
      if (entry) { entry.kejuRank = r.rank; entry.kejuTier = r.tier; }
      const jinshi = state.officials[r.id];
      if (!jinshi) return;
      // 一甲身份随人留存，外放县佐后仍凭此获特旨起复资格
      jinshi.kejuTier = r.tier;
      // 一甲即翰林院翰林，直接入候选池；二三甲为庶吉士，须教习散馆。
      if (r.tier === '一甲') {
        jinshi.hanlinWaiting = false;
        jinshi.officeLabel = '翰林院翰林·候选待缺';
        if (entry) entry.inHanlinWaiting = false;
      } else {
        jinshi.officeLabel = '翰林院庶吉士·待诏';
      }
    });
    const admitted = ranked.map((r) => ({
      name: r.name, faction: r.faction as FactionId, isCommoner: r.isCommoner, rank: r.rank, tier: r.tier,
    }));
    addChronicle(state, '政事', `崇文殿三年大比开科取士，录进士${newCount}名：鼎甲为翰林院翰林候缺，余为翰林院庶吉士，教习散馆后补官。`);
    recordKejuRecord(state, '正科', admitted);
    // 科场舞弊：按礼部尚书派系/贪腐掷定风闻折，复用 courtEvents 的严查/复试/掩盖处置链
    // 礼部派系效率与“贡院监临”部务指令并入舞弊系数
    const baseFraud = libuOff?.faction === 'shijia' ? 0.30 : libuOff?.faction === 'haoqiang' ? 0.25
      : libuOff?.faction === 'qingliu' && (libuOff?.corruption ?? 0) < 40 ? 0.08 : 0.15;
    const fraudChance = baseFraud * examFraudFactor(state);
    if (rng.chance(fraudChance)) {
      const fraudId = `keju_fraud_${state.turn}`;
      if (!state.memorials.some((m) => !m.resolved && m.eventTemplateId === fraudId)) {
        state.memorials.unshift({
          id: `mem_${fraudId}`,
          turn: state.turn,
          kind: 'court_event',
          title: '科场舞弊风闻折',
          ...namedOfficeSender(state, 'yushi_zhongcheng', {
            senderName: '御史中丞', senderOffice: '御史台', senderFaction: 'qingliu',
          }),
          eventTemplateId: fraudId,
          body: `臣闻今科场中，有考官暗通关节、私取世家子弟之说。风闻虽未可尽信，然取士为国之公器，若科场不公，寒门之心尽失。伏请陛下严查、复试，或勒令有司掩盖以全体面，惟圣裁。`,
          resolved: false,
          urgent: true,
          choices: [
            { id: 'investigate', label: '严查科场', hint: '礼部派系好感波动，查实则士林称快', style: 'primary' },
            { id: 'reexam', label: '复试登第诸名', hint: '黜落关节者，寒门好感上升', style: 'secondary' },
            { id: 'cover_up', label: '掩盖风闻', hint: '保全体面，清流怨望', style: 'danger' },
          ],
        });
      }
    }
    // 宗支应试——文举届全员参加文举，按治才排名至多取2名，派生 RNG、零主漂移
    runDynasticKinExam(state, usedNames, '文');
  }

  if (state.turn - state.lastAppraisalTurn >= 12) {
    state.lastAppraisalTurn = state.turn;
    // 三载考绩：五等评定后按「有无决策动作」分流，静默者不占批折队列。
    const result = runAnnualAppraisal(state);
    // + 吏员权署考得上上/上中即就地转正；文吏权署知县、武吏（武英院）权署初级武职
    // 履历保留权署一段，写 convertedFromClerk 后按常格考课轮转，仍守各自出身天花板。
    // 文/武吏员统一为「首次考课合格即转正」，不再要求权署满一考（4 季），先转正再按常格升迁。
    const seenActingTurn = new Set<string>();
    for (const e of [...result.entries, ...result.silent]) {
      if (seenActingTurn.has(e.officialId)) continue;
      seenActingTurn.add(e.officialId);
      if (e.grade !== '上上' && e.grade !== '上中') continue;
      const off = state.officials[e.officialId];
      if (!off || officialOrigin(off) !== '吏员' || !off.officeId || off.convertedFromClerk) continue;
      if (!off.officeLabel.startsWith('权')) continue;
      const track = clerkTrackOf(off);
      const isMagistrateSeat = off.countyRole === 'magistrate'
        && off.officeId.startsWith('county:') && !off.officeId.endsWith(':marshal');
      // 武吏权署只从县级起步（县尉／寨主／堡监押），不落在府州军级武职
      const isMartialSeat = track === '武'
        && (off.officeId.endsWith(':marshal')
          || (off.officeId.startsWith('county:') && state.counties[off.officeId.split(':')[1]]?.type !== '县'));
      if (!isMagistrateSeat && !isMartialSeat) continue;
      // 本循环的官员已被 runAnnualAppraisal 过滤为本任满一年（tenureSeasons≥4）者
      // 故无需再用 careerHistory 起始季重复判「权署满一考」；首次考课达上上/上中即去权转正。
      const currentRecord = [...(off.careerHistory ?? [])].reverse()
        .find((r) => r.officeId === off.officeId && r.endTurn === undefined);
      const formalLabel = dropActingLabel(off.officeLabel);
      if (currentRecord) currentRecord.endTurn = state.turn;
      off.officeLabel = formalLabel;
      off.convertedFromClerk = true;
      const slot = state.localOffices[off.officeId];
      if (slot) slot.acting = false;
      openCareer(off, off.officeId, formalLabel, state.turn, false);
      addChronicle(state, '人事', `${off.name}权署${track === '武' ? '武职' : '知县'}，考列${e.grade}，吏部奏准去权转正，自本届起按常格与缺调。`);
    }
    // 考课/战功达标者仅上折，不自动越过荫补天花板。
    const yinSpecial = buildYinSpecialPromotionMemorial(state);
    if (yinSpecial) state.memorials.unshift(yinSpecial);

    // 第一批折：文／武考课折＋近臣折＋同分争阙钦定折，单一「依议施行」。
    // 本届俸禄增减档先清零，效力仅至本次考课周期结束，由各折裁决写回新档；旧档存量只读兼容。
    // 第二批文／武轮转折待第一批全部批复落位后，基于真实存档即时生成。
    for (const off of Object.values(state.officials)) {
      if (off.status === 'active') off.appraisalSalaryDelta = 0;
    }
    const firstBatch = buildFirstBatchAppraisalMemorials(state, result, `${state.emperor.eraName}${formatYear(state.year)}`);
    state.memorials.unshift(...firstBatch);
    // 禁军血亲替换折：掌殿前司血亲考课下下、且另有合格血亲可替换时才出折（不掷主 RNG）
    maybeGenerateGuardReplacementMemorial(state);
    // 宗正寺卿替换折：宗正寺卿考课下下、且玉牒另有合格未仕远支宗室可替换时才出折（不掷主 RNG）
    maybeGenerateZongzhengReplacementMemorial(state);
  }

  // 基层武官积功擢升：来源三军战功，履历写明，不凭空刷新
  recruitMeritSoldier(state, rng, createOfficial, usedNames);

  // 武科举：三年一届、第11季放榜（文举第9季之后、考课第12季之前），全派生 RNG、零主漂移
  runWukejuExam(state, usedNames);
  // 鼎甲／军功首功有阙直授折：文正科、武正科、军功首功放榜后查对应县级实阙，纯读零主 RNG 漂移
  maybeGenerateTopRankDirectAppointMemorial(state);

  // === STEP E2: 恩荫名额按年结算（固定制度，按年份推进）与恩荫奏请 ===
  if (state.lastYinSettlementYear === undefined) state.lastYinSettlementYear = state.year - 1;
  if (state.year > state.lastYinSettlementYear) {
    state.lastYinSettlementYear = state.year;
    refreshYinLedger(state);
    resetYinAnnualQuota(state);
    // 每年至多一份恩荫奏请折（避免压垮节奏）
    const pendingYin = state.memorials.some((m) => !m.resolved && (m.kind === 'yin_petition' || m.kind === 'yin_investigation'));
    if (!pendingYin) {
      const yinMem = generateYinPetition(state, rng);
      if (yinMem) state.memorials.unshift(yinMem);
    }
    // 府佐/戎佐岁首递补：确定性各补一名文吏、武吏入候补名录，作为兜底人选；派生 RNG 零主漂移
    supplementClerkReserve(state);
    // 内廷选补：候补不足时岁首出折，玩家朱批后补足；派生 RNG 零主漂移
    const eunuchMem = generateEunuchSupplementMemorial(state);
    if (eunuchMem) state.memorials.unshift(eunuchMem);
    // 外放改玩家在崇文殿主动办理（不再年初自动）；年初若有鼎甲沉沦仍上特旨起复折
    const recallMem = generateSinecureRecallMemorial(state);
    if (recallMem) state.memorials.unshift(recallMem);
  }

  // === 难荫折：殉国/任上正三品以上病故者，待有成年未仕子弟时每季至多出一份（零主 RNG 漂移） ===
  const nanyinMem = generateNanyinPetition(state);
  if (nanyinMem) state.memorials.unshift(nanyinMem);

  // === STEP F: 跨季战事推进与异族动态 ===
  const finishedCampaignIds = new Set<string>();
  state.campaigns.forEach((cmp) => {
    cmp.elapsedSeasons += 1;
    const zone = state.frontierZones[cmp.zoneId];
    const cmd = state.officials[cmp.commanderId];
    const dao = state.daos[cmp.daoId];
    // 本季战死起算基线（战斗结算前的累计战死）
    const deathsAtSeasonStart = cmp.warLedger?.deaths ?? 0;

    // 夏营地/极西补给线衰减；兵种差异：镇军屯田就地补给省耗，禁军远征耗大
    // 监督军需：有监军（督公非贪鄙）时堵住军需贪墨损耗，申斥/换人后中使收敛再减一档
    const armyTrait = getArmyTrait(cmp);
    // 第 4 批：同知枢密院事军费核销减免，与监军减免并列、不共用公式
    const supplyGraftRelief = fieldSupervisorBenefits(state, cmp).supplyGraftRelief + chastenedSupplyRelief(cmp) + shumiFushiAuditFactor(state).supplyRelief;
    const supplyDrain = Math.max(2,
      (zone?.seasonalType === 'summer_camp' ? 22 : zone?.id === 'xr_shazhou' ? 20 : 8) +
      (isTreasuryDeficit(state) ? 18 : 0) + armyTrait.supplyDrain - supplyGraftRelief);
    cmp.supplyHealth = clamp(cmp.supplyHealth - supplyDrain + (state.grain > 800000 ? 6 : 0), 0, 100);

    // 监军掣肘判定（祖制默认随军；越权时由将领先上奏，玩家裁决后才反馈好恶）
    // 掣肘概率改由监军督公素质决定（清正低/贪鄙高），rng.chance 仍在原位原次数，零漂移
    if (cmp.eunuchSupervisor && !cmp.eunuchInterfered && rng.chance(supervisorProfile(state).frictionChance)) {
      cmp.eunuchInterfered = true;
      cmp.progressScore -= 8; // 掣肘当下仅小挫战局，怨望留待玩家裁决
      const supervisorName = state.tutorial?.eunuchName ?? '随军中使';
      const offenses = [
        '监军中使不谙军旅，却强令改易已定之阵，诸将不知所从。',
        '中使擅扣军饷、私役军士为其采办土物，营中怨声载道。',
        '中使越权拘讯裨将、擅作威福，称奉密旨，实则无所凭据。',
        '临阵之际中使坚阻出击、误报敌情，致我军坐失战机。',
      ];
      const offense = rng.pick(offenses);
      const severity: '轻' | '中' | '重' = offense.includes('擅扣') || offense.includes('临阵') ? '重' : offense.includes('拘讯') ? '中' : '轻';
      const generalId = cmp.commanderId;
      // 降噪：只有「擅扣军饷/临阵误报」这类重度掣肘才上奏请裁；轻/中度仅记军报日志，不生成折子
      if (severity === '重') {
        state.memorials.unshift({
          id: `mem_supervisor_${state.turn}_${cmp.id}`,
          turn: state.turn,
          kind: 'supervisor_dispute',
          title: `前线将帅奏劾随军监军（${cmp.zoneName}）`,
          senderName: cmd?.name ?? cmp.commanderName,
          senderOffice: `${dao?.name ?? ''}前线主帅`,
          senderFaction: cmd?.faction ?? 'xungui',
          senderId: generalId,
          body:
            `臣${cmd?.name ?? cmp.commanderName}顿首：奉诏征讨${cmp.zoneName}，本欲竭力效命。` +
            `奈随军监军${supervisorName}${offense}` +
            `臣恐因此误国，谨据实上闻，请陛下裁示——或谓中使举动得宜、臣言过当，亦不敢辩。`,
          resolved: false,
          urgent: true,
          supervisorName,
          supervisorOffense: offense,
          supervisorSeverity: severity,
          reportingGeneralId: generalId,
          choices: [
            { id: 'uphold', label: '监军所行得体，将帅宜遵', costEnergy: 0, hint: '维护中使与祖制，然前线将领怨望', style: 'primary' },
            { id: 'reprimand', label: '申斥监军，令其恪守本分', costEnergy: 1, hint: '稍慰将心，中使敛迹；本战役补给损耗再减', style: 'secondary' },
            { id: 'replace', label: '另派妥员更换监军', costEnergy: 1, hint: '将帅感悦，内廷微有不快；本战役补给损耗再减', style: 'secondary' },
            { id: 'punish', label: '夺俸降级，严惩监军', costEnergy: 1, hint: '勋贵大悦，宦官怨怼', style: 'danger' },
            { id: 'execute', label: '奉旨处死监军以肃军纪', costEnergy: 1, hint: '监军越权自取其罪，将帅死心效命、皇权稍振，唯宦官切齿', style: 'danger' },
          ],
        });
        cmp.logs.push(`${state.emperor.eraName}${formatYear(state.year)}${state.season}：【监军掣肘·重】${supervisorName}${offense}主帅已上奏请裁。`);
        addChronicle(state, '军务', `征讨${cmp.zoneName}途中，主帅${cmd?.name ?? cmp.commanderName}奏劾监军${supervisorName}掣肘，请圣裁。`, true);
      } else {
        // 轻/中度：将帅就地申饬、中使稍敛，战局小挫已计入进度，不再惊动圣听
        cmp.logs.push(`${state.emperor.eraName}${formatYear(state.year)}${state.season}：【监军掣肘·${severity}】${supervisorName}${offense}主帅就地申饬了事，未专门上奏。`);
      }
    }

    // V1.2：战果推进改为野战五档结算（战力五项相乘）
    const battle = resolveSeasonBattle(state, cmp, rng);
    const delta = battle.delta;

    // 惩创之战逐季削敌有生力量——每遇小胜/大胜即按 raid 档削当季据点丁口
    // 让"限制其实力而不占地"在战事推进过程中即见效（打赢才削是征伐，逐季削是惩创）。
    if (cmp.purpose === 'punitive' && zone && (battle.tier === '大胜' || battle.tier === '小胜')) {
      // 军功不虚报：监军随军核实战果，惩创削丁口加成略升（真相源给出，无监军为 0）
      const punitiveBonus = fieldSupervisorBenefits(state, cmp).punitiveLossBonus;
      const lost = applyPopulationLoss(state, zone, 'raid', punitiveBonus);
      if (lost > 0) cmp.logs.push(`${state.emperor.eraName}${formatYear(state.year)}${state.season}：【惩创】${battle.tier}，${zone.name}丁口折损约${lost.toLocaleString()}。`);
    }

    // 军报逐季战况（本季战死以季初/季后兵籍差计，含强攻伤亡）
    if (cmp.warLedger) {
      cmp.warLedger.seasons.push({ turn: state.turn, tier: battle.tier, deaths: cmp.warLedger.deaths - deathsAtSeasonStart, note: battle.note });
    }

    // 主帅战死改为随战况浮动——大胜几乎不阵亡，大败/强攻/补给崩溃才显著提高
    // 判定在 resolveSeasonBattle 之后，直接取本季 battle.tier；纯计算见 commanderDeath.ts。
    const deathRisk = cmd && cmd.status === 'active'
      ? commanderDeathRisk(state, cmd, cmp, battle.tier)
      : null;
    if (deathRisk && cmd && rng.chance(deathRisk.chance)) {
      cmp.commanderKilled = true;
      cmp.progressScore -= 22;
      // 保留阵亡前的本职，供恤谥折与《辅臣录》显示，不以"阵亡殉国"覆盖官职
      const fallenOfficeLabel = cmd.officeLabel;
      // 中央官主帅（如殿前司）此前只清 localOffices，会留下"死人占职"。
      // 与任命/贬谪/致仕同口径：中央、地方一律清槽并登记死亡空缺。
      clearFallenCommanderSlot(state, cmd);
      cmd.officeId = null;
      cmd.status = 'dead';
      cmd.officeLabel = '阵亡殉国';
      syncKinDeathOnOfficialDeath(state, cmd, '阵亡殉国');
      if (cmp.armySource === 'guard') {
        const guard = ensureImperialGuard(state);
        guard.morale = clamp(guard.morale - 18, 10, 100);
      } else {
        dao.armyMorale = clamp(dao.armyMorale - 18, 10, 100);
      }
      const fallenCause = deathCauseNote(deathRisk);
      cmp.logs.push(`${state.emperor.eraName}${formatYear(state.year)}${state.season}：主帅${cmd.name}力战阵亡（${fallenCause}）！军心大挫，战果下修一级！`);
      cmp.commanderDeathCause = fallenCause;
      addChronicle(state, '军务', `主帅${cmd.name}于${cmp.zoneName}战役阵亡（${fallenCause}），边防出现缺口，请速补主将！`, true);
      // 第三项即时反馈：结算框强提示 + 内廷奏报条目，玩家确认换季前即可见
      if (!state.seasonNotices) state.seasonNotices = [];
      state.seasonNotices.push(`【主帅阵亡】${cmd.name}于${cmp.zoneName}力战殉国（${fallenCause}），其职已空出，请赴枢密院/吏部速补主将。`);
      state.toastMessage = `急报：主帅${cmd.name}于${cmp.zoneName}阵亡（${fallenCause}）！`;
      // 为国捐躯不限品级、不问贪腐忠诚，主帅与随军武官同入恤谥，并登记难荫资格。
      // zoneName 为敌方据点（如白草原/黑水峒），非我方兵源道，绝不可写「征朔方」。
      appendShiyiMemorial(state, cmd, fallenOfficeLabel, '阵亡殉国', rng, { deathCampaignLabel: `征${cmp.zoneName}之役` });
      registerNanyinForFallen(state, cmd, '殉国', '武', fallenOfficeLabel);
    } else {
      cmp.logs.push(
        `${state.emperor.eraName}${formatYear(state.year)}${state.season}：第${cmp.elapsedSeasons}/${cmp.totalSeasons}季战报——${delta >= 4 ? '前军节节推进' : delta >= -4 ? '双方相持拉锯' : '敌军反扑我军受挫'}（补给线 ${cmp.supplyHealth}%）。`
      );
    }

    // 随军武官分级战死——级别越低、战况越险，风险越高
    // 掷骰走独立散列（同季重放一致、跨季不同），不动主帅战死链。
    for (const sub of campaignSubordinates(state, cmp)) {
      const chance = subordinateDeathChance(sub, battle.tier);
      if (!independentPassChance(`sub_death:${cmp.id}:${sub.id}:${state.turn}`, chance)) continue;
      const fallenLabel = sub.officeLabel;
      clearFallenSubordinateSlot(state, sub);
      sub.officeId = null;
      sub.status = 'dead';
      sub.officeLabel = '阵亡殉国';
      syncKinDeathOnOfficialDeath(state, sub, '阵亡殉国');
      cmp.logs.push(`${state.emperor.eraName}${formatYear(state.year)}${state.season}：随军武官${sub.name}（原${fallenLabel}）力战阵亡。`);
      // 随军武官阵亡亦入军务编年，使年度总录的「战死·殉国」名单不漏随征殉国者
      addChronicle(state, '军务', `随军武官${sub.name}（原${fallenLabel}）于${cmp.zoneName}力战阵亡，其职已空出。`);
      if (!state.seasonNotices) state.seasonNotices = [];
      state.seasonNotices.push(`【武官阵亡】随军${fallenLabel}${sub.name}于${cmp.zoneName}殉国，其职已空出。`);
      // 随军武官虽级别低，同为国捐躯，恤谥折走派生 RNG，并登记难荫资格。
      appendShiyiMemorial(state, sub, fallenLabel, '阵亡殉国', shiyiDerivedRng(state, sub.id, 'sub_shiyi'), { deathCampaignLabel: `征${cmp.zoneName}之役` });
      registerNanyinForFallen(state, sub, '殉国', '武', fallenLabel);
    }

    // 补给崩溃提前溃退（禁军出征须扣禁军兵籍，不可误扣京畿道）
    if (cmp.supplyHealth <= 12) {
      finishedCampaignIds.add(cmp.id);
      state.legacy.battlesLost += 1;
      if (cmp.armySource === 'guard') {
        const guard = ensureImperialGuard(state);
        const before = guard.troops;
        guard.troops = Math.max(6000, Math.round(guard.troops * 0.82));
        if (cmp.warLedger) cmp.warLedger.deaths += Math.max(0, before - guard.troops);
        guard.morale = clamp(guard.morale - 15, 10, 100);
      } else {
        const before = dao.troops;
        dao.troops = Math.max(12000, Math.round(dao.troops * 0.82));
        if (cmp.warLedger) cmp.warLedger.deaths += Math.max(0, before - dao.troops);
        dao.armyMorale = clamp(dao.armyMorale - 15, 10, 100);
      }
      addChronicle(state, '军务', `远征${cmp.zoneName}因补给线彻底崩溃而全线溃退，损兵折将！`, true);
      tagRecentChronicle(state, 'indiscretion', '补给线彻底崩溃');
      applyDefeatPopulationLoss(state, {
        daoId: dao.id,
        rate: 0.025,
        reason: `${dao.name}之役溃退、闾阎骚动`,
      });
      state.legacy.notableFaults.push(`${state.emperor.eraName}${formatYear(state.year)}远征${cmp.zoneName}补给崩溃溃退`);
      pushWarReportMemorial(state, cmp, '溃退', '粮道断绝，全线撤回，未克其地');
      return;
    }

    // 战役完成结算
    if (cmp.elapsedSeasons >= cmp.totalSeasons) {
      finishedCampaignIds.add(cmp.id);
      // 胜利线统一取 warfare 真相源，杜绝一季僵持躺赢。
      const victory = cmp.progressScore >= CAMPAIGN_VICTORY_SCORE && !cmp.commanderKilled;
      // 中旨作战奖惩结算（胜负影响皇权威权、枢密使威望/封驳倾向、边将谨慎度）
      if (cmp.viaEdict) {
        const edictNotes = settleWarEdictOutcome(state, victory, cmp.zoneName, cmp.edictChiefId, cmp.edictChiefLabel);
        edictNotes.forEach((n) => cmp.logs.push(n));
      }
      if (victory && zone) {
        // 胜仗政治回报：有监军且督公非贪鄙时，「天子耳目在军中」——皇权与宦官好感小幅上升
        const fieldFx = fieldSupervisorBenefits(state, cmp);
        if (fieldFx.victoryAuthority > 0 || fieldFx.victoryEunuchFavor > 0) {
          state.imperialAuthority = clamp((state.imperialAuthority ?? 50) + fieldFx.victoryAuthority, 0, 100);
          adjustFavor(state, 'eunuch', fieldFx.victoryEunuchFavor);
          cmp.logs.push(`${state.emperor.eraName}${formatYear(state.year)}${state.season}：【监军奏捷】${fieldFx.note}圣心嘉许，皇权与内廷之谊稍固。`);
        }
        // 收复战役：胜利即落地州府，不再进入羁縻/占领的域外裁定
        if (cmp.prefectureId && state.prefectures[cmp.prefectureId]?.occupiedBy) {
          recoverPrefecture(state, cmp.prefectureId, cmp.factionId);
          cmp.logs.push(`王师克复${state.prefectures[cmp.prefectureId].name}，州府复归版图。`);
        }
        state.legacy.battlesWon += 1;
        // 胜利即刻结算军功与辎重——歼敌入军报、缴获按实耗封顶后入账
        // 所有胜利路径（击溃/羁縻/占领/改流/招抚/收复）共用此源，旧档无台账则跳过。
        const spoils = resolveVictorySpoils(cmp, zone, cmp.victoryTier ?? '小胜');
        if (cmp.warLedger) {
          cmp.warLedger.enemyKills = spoils.enemyKills;
          cmp.warLedger.lootSilver = spoils.lootSilver;
          cmp.warLedger.lootGrain = spoils.lootGrain;
        }
        state.treasury += spoils.lootSilver;
        state.grain += spoils.lootGrain;
        cmp.logs.push(
          `${state.emperor.eraName}${formatYear(state.year)}${state.season}：【军功录案】斩获约${spoils.enemyKills.toLocaleString()}人，` +
          `缴获折银${spoils.lootSilver.toLocaleString()}两、粮${spoils.lootGrain.toLocaleString()}石，仅抵军资之一部。`
        );
        // 枢密院战事实绩——克捷记功
        noteShumiDuty(state, {
          turn: state.turn,
          kind: 'battle',
          detail: `${cmp.zoneName}之役克捷（${cmp.victoryTier ?? '胜'}）`,
          weight: 7,
        });
        if (cmd && cmd.status === 'active') {
          cmd.prestige = clamp(cmd.prestige + 12, 0, 100);
          cmd.ambition = clamp(cmd.ambition + 6, 0, 100);
          // 亲历克捷录战功；武荫补据此可特旨升道级武职并入佥书/枢密使链路。
          cmd.warMerit = true;
        }
        state.factions.xungui.eventModifier += 8;
        if (!cmp.prefectureId) {
        // 惩创之战（未宣战）裁定只给击溃/招抚，不得羁縻/占领；征伐（已宣战）方有全选项。
        const isPunitive = cmp.purpose === 'punitive';
        const choices = isPunitive
          ? (zone.factionId === 'nanman'
              ? [
                  { id: 'pacify', label: '招抚归顺，岁纳土贡', costEnergy: 1, hint: '惩创之后抚其酋众，不夺其地', style: 'secondary' as const },
                ]
              : [
                  { id: 'raid_only', label: '击溃不占，缴获战马牛羊班师', costEnergy: 1, hint: '惩创之战：降敌威胁、缴获略补军资，不占地', style: 'secondary' as const },
                ])
          : (zone.factionId === 'nanman'
            ? [
                ...(zone.status === 'hostile'
                  ? [{ id: 'gaituguiliu', label: '废峒酋，峒民编入现有县', costEnergy: 1, costSilver: 60000, hint: '编户入册扩充南方税基，然短期峒民怨恨极高', style: 'primary' as const }]
                  : []),
                { id: 'pacify', label: '招抚归顺，岁纳土贡', costEnergy: 1, hint: '得银钞且省驻兵之费', style: 'secondary' as const },
              ]
            : [
                { id: 'raid_only', label: '击溃不占，缴获战马牛羊班师', costEnergy: 1, hint: '降敌威胁、缴获略补军资，不增长期驻兵负担', style: 'secondary' as const },
                { id: 'jimi', label: '册封其酋设羁縻州，岁纳贡赋', costEnergy: 1, hint: '低成本稳住边境，不派流官不入正税', style: 'primary' as const },
                { id: 'annex_frontier', label: '犁庭扫穴纳入版图，改设新府新县', costEnergy: 1, costSilver: 100000, hint: '纳入版图后须先休养生息：数年内田赋不入，国库仍供军饷俸禄口粮', style: 'danger' as const },
              ]);
        state.memorials.unshift({
          id: `mem_win_${state.turn}_${zone.id}`,
          turn: state.turn,
          kind: 'campaign_settlement',
          title: `大捷！${cmp.zoneName}战役凯旋裁定奏报`,
          senderName: cmp.commanderName,
          senderOffice: `${dao.name}前线捷报`,
          senderFaction: 'xungui',
          zoneId: zone.id,
          newTerritoryStrategy: cmp.siegeStrategy,
          // 军报斩获即丁口折损下限，裁定削丁口时据此保底，杜绝虚报军功。
          populationLossFloor: spoils.populationLossFloor,
          urgent: true,
          body: `仰赖陛下天威，我军历经${cmp.totalSeasons}季苦战，终破${cmp.zoneName}！今前线待命，请陛下裁定战后区划处置之策。`,
          // 枢密院录案：由主事者署名附处置建议，裁定权仍归宣政殿
          shumiDossierNote: (() => {
            const chief = getShumiChief(state);
            const label = chief?.label ?? '枢密院';
            const advice = zone.factionId === 'nanman'
              ? '臣等以为南路峒寨宜先招抚，若其反复再议改流，免生边衅。'
              : cmp.siegeStrategy === '长围'
              ? '此役以长围困守取胜，边民被祸较轻，宜册其酋为羁縻，岁贡马匹。'
              : '此役亟攻拔栅，敌庭已溃，宜乘势犁庭或羁縻其酋，勿使复聚。';
            return `${label}${chief?.official.name ?? ''}谨录案：${advice}（录案附议，伏候圣裁于宣政殿。）`;
          })(),
          resolved: false,
          choices,
        });
        }
        pushWarReportMemorial(
          state, cmp,
          cmp.victoryTier === '大胜' ? '大捷' : '克捷',
          cmp.prefectureId
            ? `${state.prefectures[cmp.prefectureId]?.name ?? '失地'}克复，地方复旧`
            : zone.factionId === 'nanman' ? '诸峒震慑，边地暂安' : '破其众、夺其辎重，敌势顿挫'
        );
      } else {
        state.legacy.battlesLost += 1;
        // 枢密院战事实绩——失利记过
        noteShumiDuty(state, {
          turn: state.turn,
          kind: 'defeat',
          detail: `${cmp.zoneName}之役失利`,
          weight: -9,
        });
        // 战败损兵按兵种士气侵蚀差异，且禁军出征扣禁军兵籍
        const moraleLoss = clamp(10 * armyTrait.moraleLossRate, 5, 16);
        if (cmp.armySource === 'guard') {
          const guard = ensureImperialGuard(state);
          const before = guard.troops;
          guard.troops = Math.max(6000, Math.round(guard.troops * 0.9));
          if (cmp.warLedger) cmp.warLedger.deaths += Math.max(0, before - guard.troops);
          guard.morale = clamp(guard.morale - moraleLoss, 10, 100);
        } else {
          const before = dao.troops;
          dao.troops = Math.max(15000, Math.round(dao.troops * 0.88));
          if (cmp.warLedger) cmp.warLedger.deaths += Math.max(0, before - dao.troops);
          dao.armyMorale = clamp(dao.armyMorale - moraleLoss, 10, 100);
        }
        state.frontiers[cmp.factionId].pressure = clamp(state.frontiers[cmp.factionId].pressure + 18, 0, 100);
        addChronicle(state, '军务', `出征${cmp.zoneName}未能克竟全功，师老无功而返。`, true);
        applyDefeatPopulationLoss(state, {
          daoId: dao.id,
          rate: 0.02,
          reason: `${dao.name}征${cmp.zoneName}失利`,
        });
        pushWarReportMemorial(state, cmp, '失利', '师老无功而返，与地方略受兵祸');
      }
    }
  });
  state.campaigns = state.campaigns.filter((c) => !finishedCampaignIds.has(c.id));

  // 三方异族威胁自然演化（守备森严与羁縻/改流缓冲可有效慑止边患，虚弱则迅速升级）
  (['beidi', 'xirong', 'nanman'] as const).forEach((fid) => {
    const f = state.frontiers[fid];
    const delta = frontierPressureDelta(state, fid);
    // 升/降阶分支沿用同一组守备口径，故在此重算（纯读取，不重复花费）
    const linkedDao = fid === 'beidi' ? state.daos.shuofang : fid === 'xirong' ? state.daos.hanning : state.daos.taining;
    const defenseSolid = linkedDao.fortification >= 74 && linkedDao.armyMorale >= 68;
    const appeased = (state.diplomacy?.[fid]?.covenant ?? 0) >= 60;
    // 大败标记当季消费一次（大败当季不享征讨牵制抵扣）
    if (f.bigDefeatTurn === state.turn) f.bigDefeatTurn = undefined;
    f.pressure = clamp(f.pressure + delta, 0, 100);
    // 西戎夺隘：独立散列掷骰，不改主 rng 序列；夺隘当季为反应窗口，下一季才暴露宣威/威远。
    if (fid === 'xirong') {
      if (independentPassChance(`pass_seize:${state.turn}`, passSeizureChance(state))) {
        const note = loseXirongPass(state);
        if (note) addRumor(state, '边塞急递', `急报：${note}`, 'xungui');
      }
      if (independentPassChance(`pass_regroup:${state.turn}`, passRegroupChance(state))) {
        const z = state.frontierZones.xr_passes;
        if (z) {
          z.status = 'hostile';
          z.passDefended = false;
          z.passLostTurn = state.turn;
          addChronicle(state, '军务', '石门三隘败残之敌重聚，再据隘口；宣威、威远复受威胁。', true);
        }
      }
    }
    // 玄朔关夺关：独立散列，不碰主 rng；当季反应窗口，下一季三寨才复开放。
    if (fid === 'beidi' && independentPassChance(`wall_pass_seize:${state.turn}`, greatWallSeizureChance(state))) {
      const note = loseBeidiWallPass(state);
      if (note) addRumor(state, '边塞急递', `急报：${note}`, 'xungui');
    }
    // A档：资格判定须用本季更新后的压力，故置于压力结算之后
    const deescalation = frontierDeescalationEligibility(state, fid);
    // 被击溃的游牧近塞冬营地隔年有小概率重新集结
    if (fid === 'beidi' && state.season === '冬' && state.frontierZones.bd_dongying?.status === 'raided' && rng.chance(0.18)) {
      state.frontierZones.bd_dongying.status = 'hostile';
    }
    if (f.pressure >= 100 && f.threatLevel < 5) {
      // 升阶：压力到顶且未满5阶
      f.threatLevel = (f.threatLevel + 1) as 1 | 2 | 3 | 4 | 5;
      f.pressure = 25;
      addChronicle(state, '军务', `${f.name}边患升级至第${f.threatLevel}阶【${f.threatLabels[f.threatLevel - 1]}】！`, true);
      addRumor(state, '边塞急递', `急报：${f.name}动向剧变，已达【${f.threatLabels[f.threatLevel - 1]}】之势！`, 'xungui');
    } else if (f.pressure >= 100 && f.threatLevel >= 5) {
      // V1.2平衡：满5阶且压力到顶——若边防巩固/邦交敦睦则勉强守住(回落至78留喘息)
      // 倾国之危不再由边患压力/威胁阶直接亡国；亡国见 STEP J——京兆府失守且围城满期。
      if (defenseSolid || appeased) {
        f.pressure = 78;
        addChronicle(state, '军务', `${f.name}举国来犯，赖边防坚固/邦交羁縻，京师暂保。`);
      }
    } else if (deescalation.eligible && rng.chance(deescalation.chance)) {
      // A档（杠杆一）：门槛放宽至压力≤35、羁縻≥1 或守备森严，概率 0.3→0.4
      // 资格判定抽成纯函数供专项诊断断言，降阶后压力重置 40 仍需重新经营，不会一夜平推。
      f.threatLevel = (f.threatLevel - 1) as 1 | 2 | 3 | 4 | 5;
      f.pressure = 40;
      addChronicle(state, '军务', `边防坚固、塞外慑服，${f.name}边患降至第${f.threatLevel}阶【${f.threatLabels[f.threatLevel - 1]}】。`);
    }
    // 南蛮五阶令南方税源受挫、流民渐增，不直接攻入京畿（架构书第十一章）
    if (fid === 'nanman' && f.threatLevel === 5) {
      Object.values(state.counties).forEach((c) => {
        if (c.daoId === 'taining' || c.daoId === 'chengping' || c.daoId === 'xuanhe') {
          c.refugees += Math.round(6 * diffCfg.refugeeGrowth);  // V1.3：原9再降为6，难制×1.25
          c.morale = clamp(c.morale - 2, 5, 100);
        }
      });
    }
  });

  // 北境长城：四段军事工程独立结算；遭袭顺延加钱，竣工合拢 Insert 玄朔关。
  settleGreatWallSeason(state);

  // 南疆悉平：四峒编户后边患彻底锁死——压力归零、威胁阶锁 1
  // 置于升阶/降阶分支之后统一覆盖，避免降阶重置 pressure=40 又把数值抬回去（纯改数值，RNG 零漂移）。
  if (isNanmanPacified(state)) {
    state.frontiers.nanman.pressure = 0;
    state.frontiers.nanman.threatLevel = 1;
  }

  // V1.4 州府级失守 / 收复拉锯：沿接壤逐府推进，治所失守迁移，京兆府失守亡国
  const occupationReport = advanceOccupation(state, rng);
  occupationReport.notes.forEach((n) => addChronicle(state, '军务', n, n.includes('京兆')));

  // V1.3 胡虏相制：北狄西戎世仇，一方强攻过猛时另一方可能相攻分心
  resolveFactionRivalry(state, rng);

  // === STEP G: 灾异事件 ===
  // === V1.2：外交状态每季演化、边境互市抽税、兵力恢复、异族残部复起 ===
  advanceDiplomacy(state, rng);
  settleFrontierMarkets(state, rng);
  resurgentRemnants(state, rng);
  recoverTroops(state, rng);
  // 新募流民逐季训练转正，drafteeRatio 每季 ×0.82（约4季降至三分之一）
  Object.values(state.daos).forEach((d) => {
    if (d.drafteeRatio && d.drafteeRatio > 0) {
      d.drafteeRatio = d.drafteeRatio * 0.82 < 0.005 ? 0 : Math.round(d.drafteeRatio * 0.82 * 10000) / 10000;
    }
  });
  // 异族丁口逐季繁衍（难制增幅更大，封顶初始×2.2；羁縻减速、占领不增）
  breedFrontierPopulation(state);
  // 塞外疫病/灾荒：敌对据点小概率折损人口，与难度灾异概率挂钩
  if (rng.chance(diffCfg.disasterChance * 0.35)) {
    const hostileZones = Object.values(state.frontierZones).filter((z) => z.status === 'hostile');
    if (hostileZones.length > 0) {
      const stricken = rng.pick(hostileZones);
      const lost = applyPopulationLoss(state, stricken, 'disaster');
      addChronicle(state, '灾异', `塞外${stricken.name}疫疠流行，丁口折损约${Math.round(lost / 1000)}千，部众元气稍损。`);
    }
  }
  decayProbeMarks(state);
  // 灾情三档：先结算上一季遗留灾情的多档损失与持续季数，再掷本季新灾。
  // 新灾落地当季只写数据、不广播编年；是否奏报由地方官决断，皇城司密报按等级给线索。
  // 难度系数乘入流民基数：把 diffCfg 传入后统一在 disasterSystem 里按比例作用。
  const prevRefugeeScale = diffCfg.refugeeGrowth;
  applySeasonalDisasterEffects(state, rng, prevRefugeeScale);
  if (rng.chance(diffCfg.disasterChance)) {
    const targetDao = rng.pick(Object.values(state.daos));
    const disasterType = rng.pick<'旱灾' | '水患' | '蝗灾' | '疫病'>(['旱灾', '水患', '蝗灾', '疫病']);
    const severity = rollDisasterSeverity(rng, disasterType);
    const conceal = rollConcealment(state, rng, severity, targetDao.id);
    targetDao.disaster = disasterType;
    targetDao.disasterSeverity = severity;
    targetDao.disasterTurnsLeft = DISASTER_SEVERITY[severity].seasons;
    // 大灾落地一次性冲击：+10 叛乱压力，使「大灾不赈」真实有代价；小/中灾为 0 不动。
    // 与逐季 +8/+4 叠加，真相源在 DISASTER_SEVERITY.onsetRebellion，不新增 RNG 消耗。
    const onsetRebellion = DISASTER_SEVERITY[severity].onsetRebellion;
    if (onsetRebellion > 0) state.rebellionPressure = clamp(state.rebellionPressure + onsetRebellion, 0, 100);
    targetDao.disasterRelieved = false;
    targetDao.disasterConcealed = conceal.concealed;
    targetDao.disasterConcealerId = conceal.concealed ? conceal.governorId : undefined;
    targetDao.disasterReported = !conceal.concealed;
    targetDao.disasterVerified = false;
    targetDao.disasterHiddenTurns = 0;
    state.legacy.disastersTotal += 1;
    recordDisasterOccurrence(state, targetDao.id, disasterType, severity, conceal.concealed);
    // 灾情落地不在编年/结算框广播：只有地方官奏报的急递折才让玩家看到明确灾种
    if (!conceal.concealed) {
      state.memorials.unshift(buildDisasterUrgentMemorial(state, targetDao.id, severity));
      state.toastMessage = `${targetDao.name}急递：${disasterType}请赈折已呈，请至宣政殿批阅。`;
    }
    // ⑨搁置宫中浪费：奢靡隐患在灾异时加剧财用压力
    if (state.legacy.groupFlags?.luxuryRisk) {
      chargeTreasury(state, 16000);
      addChronicle(state, '灾异', `内廷奢靡之弊未革，${targetDao.name}宫中用度不减，国库额外耗银一万六千两。`);
    }
  }
  // 皇城司按等级产出灾情密报（全部标急报）；连续两季未发现的瞒报灾由御史台出风闻折保底
  reportDisasterIntel(state, rng);
  Object.values(state.daos).forEach((dao) => {
    // 累计与保底同在此处，不再依赖皇城司密报函数（情报等级 0 时它整段早退）。
    if (!dao.disasterConcealed || dao.disasterVerified) return;
    dao.disasterHiddenTurns = (dao.disasterHiddenTurns ?? 0) + 1;
    if ((dao.disasterHiddenTurns ?? 0) >= 2 &&
        !state.memorials.some((m) => !m.resolved && m.kind === 'disaster_concealment' && m.daoId === dao.id)) {
      state.memorials.unshift(buildConcealmentRumor(state, dao.id));
      dao.disasterHiddenTurns = 0;
    }
  });
  // 勘灾差遣回报（御史下季/中使当季）
  settleDisasterInquiries(state, rng);

  // === STEP H: 清理逾两季未批的朝政议事折，生成新的县官举荐与每季朝政议事事件 ===
  state.memorials.forEach((m) => {
    // 勾当公事更替折为内廷知会，不涉地方迁延，逾季不批不按"留中失机"扣叛乱压力
    const isCourtNotice = m.eventTemplateId?.startsWith('goudang_rotation_');
    if (!m.resolved && m.kind === 'court_event' && state.turn - m.turn >= 2 && !isCourtNotice) {
      m.resolved = true;
      m.resolutionNote = '【留中失机】逾两季未予朱批，地方迁延误事。';
      state.rebellionPressure = clamp(state.rebellionPressure + 2, 0, 100);
      // 群体态度折不绑定五派系，留中不扣任何派系好感
      if (!m.groupAttitude && m.senderFaction !== 'imperial') {
        state.factions[m.senderFaction].favor = clamp(state.factions[m.senderFaction].favor - 2, 0, 100);
      }
    } else if (!m.resolved && isCourtNotice && state.turn - m.turn >= 2) {
      // 内廷知会久不批：视为默认照准，署名更易本就生效，不额外奖惩
      m.resolved = true;
      m.resolutionNote = '【知会备案】勾当公事更替已备案，密折署名依新补诸员。';
    }
  });

  // 县级两折：举荐只在真出缺时生成；另生成贪腐/不称职弹劾折。
  // 岗位有人且无罪 -> 不生成任何换人折（用户规则）。
  generateCountyMemorials(state, rng);
  // 连续多季缺县补一道御史风闻折，给玩家显式信号，避免无声卡死。
  generateRecommendationNeglectMemorial(state);

  // 三法司：御史风闻自动纠劾中央/道级高官（每季至多一件，贪腐/劣迹为依据）
  if (rng.chance(0.32)) {
    const target = pickAutoImpeachmentTarget(state, rng);
    if (target) {
      const c = createImpeachmentCase(state, target.id, 'auto', rng);
      if (c) {
        state.memorials.unshift(buildImpeachmentMemorial(state, c));
        const signLabel = impeachmentSignerShort(c);
        addChronicle(state, '人事', `${signLabel}风闻纠劾${c.targetLabel}${c.targetName}${c.crime}，折付宣政殿。`, true);
      }
    }
  }

  // V1.2：各道自报屯田比例——无战事之道多屯、有战事之道少屯，须奏准朝廷方可施行
  if (state.turn % 4 === 0 && state.memorials.filter((m) => !m.resolved && m.kind === 'tuntian_report').length < 1) {
    const candidateDaos = Object.values(state.daos).filter((d) => d.armyType === '镇军');
    if (candidateDaos.length > 0) {
      const dao = rng.pick(candidateDaos);
      const atWar = state.campaigns.some((c) => c.daoId === dao.id);
      const frontierHot = dao.isFrontier && (dao.fortification < 55 || state.frontiers[dao.id === 'shuofang' ? 'beidi' : dao.id === 'hanning' ? 'xirong' : 'nanman'].threatLevel >= 3);
      // 道里依实情自报：无战事可屯 40%~60%，有战事仅 10%~20%
      const proposed = atWar || frontierHot ? rng.int(10, 20) / 100 : rng.int(40, 60) / 100;
      dao.tuntianProposed = proposed;
      const holderId = state.localOffices[dao.militaryOfficeId]?.holderId;
      const holder = holderId ? state.officials[holderId] : undefined;
      state.memorials.unshift({
        id: `mem_tuntian_${state.turn}_${dao.id}`,
        turn: state.turn,
        kind: 'tuntian_report',
        daoId: dao.id,
        title: `${dao.name}镇军屯田比例奏请`,
        senderName: holder?.name ?? `${dao.name}防御使`,
        senderOffice: `${dao.name}防御使司`,
        senderFaction: holder?.faction ?? 'xungui',
        body:
          `臣${holder?.name ?? '某'}谨奏：本道镇军现额 ${dao.troops.toLocaleString()} 人，${atWar || frontierHot ? '近边防吃紧、军务倥偬' : '境内清平、并无战事'}。` +
          `依祖制军屯之例，拟以所部 ${Math.round(proposed * 100)}% 兵力且耕且守，垦荒扩田、增秋税之入；` +
          `然屯田既分兵力，本道战力与士气不能无损。比例多寡，伏乞陛下奏准裁示。`,
        resolved: false,
        choices: [
          { id: 'approve', label: `照准 ${Math.round(proposed * 100)}%`, costEnergy: 1, hint: '依道里所报施行', style: 'primary' },
          { id: 'reduce', label: '减半屯田', costEnergy: 1, hint: '改为所报一半，保留战力', style: 'secondary' },
          { id: 'raise', label: '加额屯田', costEnergy: 1, hint: '再加一成，田赋更多而战力更损', style: 'danger' },
          { id: 'reject', label: '驳回，不得屯田', costEnergy: 1, hint: '本道全力备战，无新增田赋', style: 'secondary' },
        ],
      });
    }
  }

  // 镇军移屯实边由玩家在枢密院主动指定兵源道与边道。

  // 每季注入 1~2 份差异化朝政/边务/民生/密奏议事折，保持每季待批奏章在 2~4 份的充实节奏（零空转回合）
  const pendingTotalBeforeEvents = state.memorials.filter((m) => !m.resolved).length;
  const pendingCourtEvents = state.memorials.filter((m) => !m.resolved && m.kind === 'court_event').length;
  let newEventCount = 1;
  if (pendingTotalBeforeEvents <= 1) {
    newEventCount = 2;
  } else if (pendingTotalBeforeEvents === 2 && pendingCourtEvents === 0 && rng.chance(0.55)) {
    newEventCount = 2;
  } else if (pendingTotalBeforeEvents >= 4 && pendingCourtEvents >= 1) {
    newEventCount = 0;
  }
  if (newEventCount > 0) {
    const freshEvents = generateSeasonalCourtEvents(state, rng, newEventCount);
    freshEvents.forEach((ev) => state.memorials.unshift(ev));
  }
  // 民变预警：压力达档且无在途急折时，确定性生成戡抚急折并写入结算提示。
  // 不掷新 rng，固定种子 AB 零漂移；季末亡国判定在下方，保证亡国前必有至少一次可见预警。
  const rebellionCrisis = maybeGenerateRebellionCrisis(state);
  if (rebellionCrisis) {
    state.memorials.unshift(rebellionCrisis.memorial);
    state.seasonNotices = [...(state.seasonNotices ?? []), rebellionCrisis.notice].slice(-8);
  }
  // 宫变方向二：皇权低落 + 怨望宗室时，先上「宗藩异动」折给玩家一季处置窗口。
  // 不掷新 rng、不改结局判定顺序；一季未有效处置才会在 STEP J 触发提前结局。
  const coupWarning = buildCoupWarningMemorial(state);
  if (coupWarning) {
    state.memorials.unshift(coupWarning.memorial);
    state.seasonNotices = [...(state.seasonNotices ?? []), coupWarning.notice].slice(-8);
    state.royalCoupAlert = { turn: state.turn, royalId: coupWarning.memorial.targetRoyalId ?? '' };
  }
  // 南蛮镇抚：势大（压力≥60或威胁≥3）且无在途折时，确定性生成镇抚急折。
  // 不掷新 rng、3 季冷却；平时本道镇军自行截击小股山寇，不惊动圣听。
  const nanmanCrisis = maybeGenerateNanmanCrisis(state);
  if (nanmanCrisis) {
    state.memorials.unshift(nanmanCrisis.memorial);
    state.seasonNotices = [...(state.seasonNotices ?? []), nanmanCrisis.notice].slice(-8);
  }
  // 群体态度事件的延迟连锁（讲学结党 / 盐井私售），到季自动生成专项奏折
  const chainEvents = generateGroupChainMemorials(state, rng);
  chainEvents.forEach((ev) => state.memorials.unshift(ev));
  // 监军督公定期密折：有边情每季一封、无事每两季一封（独立于随机事件池）
  const jianjunReport = generateJianjunPeriodicReport(state, rng);
  if (jianjunReport) state.memorials.unshift(jianjunReport);
  // 兑现 staticData「干政致边镇怨」空头承诺：贪鄙督公在任时，边镇勋贵好感逐季下滑。
  // 每季仅扣一次、共用 supervisorProfile 真相源、不动主循环其他派系演化。
  const supProfile = supervisorProfile(state);
  if (supProfile.nobleFavorDrain > 0) {
    state.factions.xungui.favor = clamp(state.factions.xungui.favor - supProfile.nobleFavorDrain, 0, 100);
  }

  // 考课当季（本季考课／轮转折尚未批复）：暂停常规非考课举荐折，当季非因考课与轮转新产生的空阙留待下季消化。
  // 两类急递（枢密两使并缺、道/州府文武并缺）延后至考课折批复后由 resolveMemorial 触发，
  // 且考课季一律只权署（考课未补阙即无合例实授人选）；全程零主 RNG 消费。
  const appraisalPause = hasPendingAppraisalMemorials(state);
  const deferredEmergencies = maybeGenerateDeferredEmergencies(state);
  deferredEmergencies.forEach((m) => state.memorials.unshift(m));
  if (!appraisalPause) {
    // 中枢阙（三省长官／枢密使／同知单缺）奏请廷推折：未任命下季合并催办为一条
    const centralMem = generateCentralNominationRequest(state);
    // 催办时既有折原地更新并返回同一对象，已在奏折箱内不得再次置顶插入（避免同号两折）
    if (centralMem && !state.memorials.includes(centralMem)) state.memorials.unshift(centralMem);
    // ==== 高层官职空缺荐举折（取消每季一份上限，边境缺官不限次数）与权署复奏 ====
    const nomMems = generateHighOfficeRecommendations(state, rng);
    nomMems.forEach((m) => state.memorials.unshift(m));
    const hasHighNom = nomMems.length > 0;
    // 四级府州官荐举折：隔1季反馈、按登记先后久缺优先（生成函数取队列首个符合条件者）。
    // 高层折只取中央/道级、府州折只取 pf:，二者不竞争，取消旧的"高层折当季压制府州折"。
    // 积压超过 6 缺时每季放 3 份加速消化，平时仍每季 1 份，避免无谓充斥奏折箱。
    const pfBacklog = (state.pendingVacancies ?? []).filter(
      (v) => /^pf:[^:]+:(gov|mil|censor)$/.test(v.officeId) && !state.localOffices[v.officeId]?.holderId
    ).length;
    const pfQuota = pfBacklog > 6 ? 3 : 1;
    let pfGenerated = 0;
    for (let i = 0; i < pfQuota; i++) {
      const pfMem = generatePrefectureRecommendation(state, rng);
      if (!pfMem) break;
      state.memorials.unshift(pfMem);
      pfGenerated += 1;
    }
    // 观风参议：三年届满换届 / 出缺荐举（本道观察使/安抚使举荐，皇帝钦点）
    if (!hasHighNom && pfGenerated === 0) {
      const gfMem = generateGuanfengRotation(state, rng) ?? generateGuanfengVacancyRecommendation(state, rng);
      if (gfMem) state.memorials.unshift(gfMem);
    }
    const pendingNomKinds = state.memorials.filter((m) => !m.resolved && (m.kind === 'high_office_recommendation' || m.kind === 'prefecture_recommendation' || m.kind === 'acting_review')).length;
    if (pendingNomKinds === 0) {
      const reviewMem = generateActingReview(state, rng);
      if (reviewMem) state.memorials.unshift(reviewMem);
    }
    // 久缺兜底——常规荐举折消化后仍有积压逾季的空阙，吏部上折请钦点（绝不自动任命）。
    const longVacMem = generateLongVacancyRecommendation(state, rng);
    if (longVacMem) state.memorials.unshift(longVacMem);
  }

  // V1.2：外交事件与后宫外戚事件生成（自带节流，独立于常规议事节奏）
  maybeGenerateDiplomaticEvent(state, rng);
  advanceHarem(state, rng);
  maybeGenerateHaremEvent(state, rng);

  // ==== 改版：述职 / 后妃补选 / 祭祀提醒 / 三省议处 ====
  // 季末：本季未召见的述职官即离京返任所，不在京城积压（名单每季重生成）
  const unmetAudits = (state.currentAudits ?? []).filter((a) => !a.questioned);
  if (unmetAudits.length > 0) {
    const eunuch = state.tutorial?.eunuchName ?? '王谨';
    const names = unmetAudits.map((a) => a.officialName).join('、');
    addRumor(state, '宦官密报', `${eunuch}禀：「${names}候于澄闻殿一季，未蒙召见，今日已束装返任。地方不可久无主事，陛下欲问，宜趁其留京之时。」`);
  }
  // 每季地方官述职（七道依距离轮转、边境半年保底、每季必三人）
  state.currentAudits = generateQuarterlyAudits(state, rng);

  // 宣召面圣：本季降旨者下季抵京。宣召亦属回京述职，只是不占每季三名轮番名额
  // 故并入 currentAudits，与常例述职官同在澄闻殿接见。
  const arrivals = processAudienceArrivals(state);
  if (arrivals.length > 0) {
    const arrivalAudits: AuditVisit[] = arrivals.map((a) => ({
      id: `audit_summon_${a.orderedTurn}_${a.stableKey}`,
      level: a.countyType ? '县' : /知府|知州|钤辖|都监|知军/.test(a.officeLabel) ? '府' : '道',
      // 县级官已实体化，stableKey 即实体 id（mag_/mar_ 平铺 ID），直接填以复用真实卷宗
      officialId: a.stableKey,
      stableKey: a.stableKey,
      officialName: a.name,
      officeLabel: a.officeLabel,
      daoId: a.daoId,
      daoName: a.daoName,
      isFrontier: false,
      questioned: false,
      countyType: a.countyType,
      isSummoned: true,
    }));
    state.currentAudits = [...(state.currentAudits ?? []), ...arrivalAudits];
    const eunuch = state.tutorial?.eunuchName ?? '王谨';
    const names = arrivals.map((a) => `${a.name}（${a.officeLabel}）`).join('、');
    state.toastMessage = `${eunuch}禀：「前旨宣召之${names}已抵京，候于澄闻殿，陛下可召见问对。」`;
  }

  // 转运使请拨折：本道仓储不敷下季军粮时，列中央调拨与邻道协济之议。
  // 生成位置在述职名单之后：转运使当季在京述职或缺员时，由本道安抚/观察使权领转运司事、代署上奏。
  (Object.keys(state.daos) as DaoId[]).forEach((did) => {
    const dao = state.daos[did];
    if (state.memorials.some((m) => !m.resolved && m.kind === 'transport_relief' && m.daoId === did)) return;
    const need = localGrainNeed(dao);
    // A2：边军按实际入仓负担（42%）判缺，消除"存粮够一季半仍报缺"的虚警。
    const burden = localGrainBurden(dao);
    if (burden <= 0 || dao.grainStock >= burden) return;
    // B1：发粮按补足两季储备计，一次转运可支撑约两季，不再每季重复请拨。
    const shortfall = transportGap(state, did);
    const quotes = buildTransportQuotes(state, did, shortfall);
    if (quotes.length === 0) return;

    const tHolderId = dao.transportOfficeId ? state.localOffices[dao.transportOfficeId]?.holderId : undefined;
    const onAudit = !!tHolderId && (state.currentAudits ?? []).some((a) => a.officialId === tHolderId);
    const acting = !tHolderId || onAudit;
    const actorId = acting ? state.localOffices[dao.civilOfficeId]?.holderId : tHolderId;
    const officer = actorId ? state.officials[actorId] : undefined;
    // 转运使与本道民政长官俱缺：无人可署名，本季不为该道生成转运折
    if (!officer) return;

    const civilTitle = dao.isFrontier ? '安抚使' : '观察使';
    const senderOffice = acting ? `${dao.name}${civilTitle}权领转运司事` : `${dao.name}转运司`;
    const central = quotes.find((q) => q.mode === 'central');
    const feasible = quotes.filter((q) => q.available);
    const reason = !tHolderId ? '本道转运使缺员' : '转运使当季入京述职';
    state.memorials.unshift({
      id: `mem_transport_${state.turn}_${did}`,
      turn: state.turn,
      kind: 'transport_relief',
      title: acting ? `${dao.name}转运司事代奏请拨军粮折` : `${dao.name}转运使请拨军粮折`,
      senderName: officer.name,
      senderOffice,
      senderFaction: officer.faction,
      daoId: did,
      urgent: true,
      body: `臣${officer.name}谨奏${acting ? `（${reason}，臣权领转运司事）` : '（转运使）'}：本道仓储现存 ${dao.grainStock.toLocaleString()} 石，每季本道实筹军粮 ${burden.toLocaleString()} 石（名义应筹 ${need.toLocaleString()} 石${dao.armyType === '边军' ? '，边军半饷以库银暗补' : ''}），不足以支两季，须补 ${shortfall.toLocaleString()} 石方敷储备。`
        + `臣查转运则例：${describeTransportRules(did)}`
        + ` 谨列三策：${central?.hint ?? '中央调拨暂无定额'}；邻道有余粮者方可协济，须各留两季军粮。伏乞圣裁。`
        + (feasible.length === 0 ? '（今库仓与脚价俱紧，诸策皆难即行，唯圣上酌之。）' : ''),
      resolved: false,
      transportShortfall: shortfall,
      transportQuotes: quotes,
      transportActing: acting,
      choices: [
        ...quotes.map((q) => ({
          id: q.id,
          label: q.label,
          costEnergy: 1,
          hint: q.hint,
          style: (q.available ? 'primary' : 'secondary') as 'primary' | 'secondary',
        })),
        { id: 'reject', label: '不准所请，令本道自筹', costEnergy: 1, hint: '不耗库银，但本道军心下滑、叛乱压力上升', style: 'danger' as const },
      ],
    });
  });

  // 大朝会改在每年春季：读上一年度归档账，总结完整四季；开国第一年不举行。
  if (state.season === '春' && state.year >= 2 && !state.grandCourt) {
    const summaryYear = state.year - 1;
    if (!state.grandCourtYears?.includes(summaryYear)) {
      state.grandCourt = buildGrandCourt(state, rng, {
        year: summaryYear,
        ledger: state.lastAnnualLedger ?? state.annualLedger,
      });
    }
  }

  // 廷议：春夏秋每季由 200 条事件池抽 1~3 件，宣政殿界面内裁决，可延至下季（未裁决则保留、不新建）
  // 连续 2 季不裁决触发御史怠政弹劾、皇权下降；大朝会当季不另生廷议（大朝会内可发起）
  const debatePending = state.courtDebate && !state.courtDebate.resolved;
  if (debatePending) {
    // 上季廷议未决：保留、累加怠政季数
    state.debateNeglectTurns = Math.min(3, (state.debateNeglectTurns ?? 0) + 1);
    if (state.debateNeglectTurns >= 2 && state.debateNeglectTurns === 2
        && !state.memorials.some((m) => !m.resolved && m.kind === 'lazy_governance')) {
      state.imperialAuthority = clamp((state.imperialAuthority ?? 50) - 6, 0, 100);
      const lazySender = namedOfficeSender(state, 'yushi_zhongcheng', {
        senderName: '御史中丞', senderOffice: '御史台', senderFaction: 'qingliu',
      });
      state.memorials.unshift({
        id: `mem_lazy_${state.turn}`, turn: state.turn, kind: 'lazy_governance',
        title: '御史弹劾 · 陛下怠政',
        ...lazySender,
        urgent: true, resolved: false,
        body: `${lazySender.senderName}上疏：廷议积压两季不决，百司观望，政事壅滞。此陛下怠于听政之征也，臣请陛下即日裁决，以肃朝纲。`,
        choices: [
          { id: 'accept', label: '引咎即断廷议', costEnergy: 1, hint: '清流满意，皇权稍复', style: 'secondary' },
          { id: 'defend', label: '下诏自辩', costEnergy: 1, hint: '皇权或不复，清流怨望', style: 'secondary' },
        ],
      });
    }
  } else {
    // 无未决廷议：重置怠政计数，生成新一季廷议
    state.debateNeglectTurns = 0;
    // 大朝会已移至春季，当季由大朝会自带 1 件待定夺事，不另生常驻廷议
    // 冬季无大朝会，照常由事件池抽题，避免一年少一季廷议。
    const grandCourtBlocking = state.season === '春' && state.grandCourt && !state.grandCourt.resolved;
    if (!grandCourtBlocking) {
      // 四季均可抽 1~3 件（全年 4~10 件，令 200 条池流转）
      const n = rng.int(1, 3);
      const debates = buildStandingDebates(state, rng, n);
      if (debates.length > 0) {
        state.courtDebate = debates[0];
        state.pendingDebates = debates.slice(1);
      }
    }
  }
  // 后宫定额五人，缺位按原封号同号顶替；三十岁广选仅一次
  const livingConsorts = state.consorts.filter((c) => c.alive).length;
  const hasConsortMemorial = state.memorials.some((m) => !m.resolved && (m.kind === 'accession_consorts' || m.kind === 'harem_expansion'));
  if (livingConsorts < 5 && !hasConsortMemorial) {
    // 补选折只在「后妃薨逝、原封号悬缺」时发。
    // 开局三人未满五人的空位是三十岁广选预留的名额，不得提前拆成补选折发出。
    const aliveRanks = new Set(state.consorts.filter((c) => c.alive).map((c) => c.rank));
    const deadRanks = state.consorts.filter((c) => !c.alive).map((c) => c.rank);
    const missingRank = deadRanks.find((r) => !aliveRanks.has(r));
    if (missingRank) {
      const replaceMem = buildConsortReplacementMemorial(state, rng, missingRank);
      if (replaceMem) state.memorials.unshift(replaceMem);
    }
  }
  if (state.emperor.age >= 30 && !state.emperor.haremExpanded) {
    const expandMem = buildHaremExpansionMemorial(state, rng);
    if (expandMem) state.memorials.unshift(expandMem);
  }
  // 嫡长子成年：宗正寺奏请立储（每嫡子一次）
  const heirMem = buildHeirPrimaryMemorial(state, rng);
  if (heirMem) state.memorials.unshift(heirMem);
  // 皇子二十岁定就藩/留京/暂缓（每人一次，不掷 rng）
  generateResidencePlanMemorials(state);
  // 太子薨逝后储位空悬，宗正寺续奏立储（不掷 rng）
  maybeGenerateHeirSuccessionMemorial(state);
  // 留京亲王尽殁且储位或殿前司有缺，宗正寺奏调出镇食邑亲王还京参政（不掷 rng）
  maybeGenerateRoyalRecallMemorial(state);
  // 祭期提醒（advisory，不占待办）：第 10 季起每 12 季当季由礼部尚书上奏
  if (canPerformSacrifice(state)) {
    const sacReminder = buildSacrificeReminder(state);
    if (sacReminder && !state.memorials.some((m) => m.id === sacReminder.id)) {
      state.memorials.unshift(sacReminder);
    }
  }

  // === STEP I: 派系势力重算、警戒线危机与风闻刷新 ===
  calculateAllFactionPowers(state);
  // 坐大计数：在势力重算后按本季是否越线累计；overLineSeasons 只增不减另在下方累计。
  // 第3季起实祸修正/第5季起质变折据此生效；各通道修正自下一季结算起作用于财政与战事。
  (['qingliu', 'xungui', 'shijia', 'haoqiang', 'eunuch'] as FactionId[]).forEach((fid) => {
    advanceEntrenchmentStreak(state, fid, state.factions[fid]?.crisisStage === 2);
  });
  applyEntrenchmentSeasonalPressure(state);
  let anyOverLine = false;
  (['qingliu', 'xungui', 'shijia', 'haoqiang', 'eunuch'] as FactionId[]).forEach((fid) => {
    const f = state.factions[fid];
    if (!f) return;
    if (f.crisisStage === 2) {
      anyOverLine = true;
      f.overLineSeasons += 1;
      if (fid === 'eunuch' && f.overLineSeasons >= 3) {
        state.legacy.eunuchIsolatedCourt = true;
      }
      // 坐大实祸：第3季起改标题/正文/选项，第5季起质变三选一；旧折未决则就地升级，不另挂一件。
      const level = entrenchmentLevel(state, fid);
      const content = entrenchmentCrisisContent(state, fid, level);
      const memoryNote = factionMemorySentence(state, fid);
      const body = `${content.body}${memoryNote ? `\n${memoryNote}` : ''}`;
      const existingCrisis = state.memorials.find(
        (m) => !m.resolved && m.kind === 'crisis_event' && m.crisisFaction === fid,
      );
      if (existingCrisis) {
        existingCrisis.title = content.title;
        existingCrisis.body = body;
        existingCrisis.eventTemplateId = content.eventTemplateId;
        existingCrisis.choices = content.choices;
      } else {
        state.memorials.unshift({
          id: `mem_crisis_${state.turn}_${fid}`,
          turn: state.turn,
          kind: 'crisis_event',
          title: content.title,
          senderName: '紫宸殿密报',
          senderOffice: '朝堂急警',
          senderFaction: fid,
          crisisFaction: fid,
          urgent: true,
          eventTemplateId: content.eventTemplateId,
          body,
          resolved: false,
          choices: content.choices,
        });
      }
    } else if (f.power < 28) {
      f.atrophySeasons += 1;
      addRumor(state, '市井清议', `${FACTION_META[fid].name}一派彻底萎缩，其所司职能几近停摆。`, fid);
    }
    // 近期事件修正缓慢自然衰减（与 P2-④ stanceTrend 完全隔离，互不联动）
    if (f.eventModifier > 0) f.eventModifier = Math.max(0, f.eventModifier - 2);
    else if (f.eventModifier < 0) f.eventModifier = Math.min(0, f.eventModifier + 2);
  });

  if (!anyOverLine) {
    state.legacy.consecutiveNoCrisisSeasons += 1;
    state.legacy.maxNoCrisisStreak = Math.max(state.legacy.maxNoCrisisStreak, state.legacy.consecutiveNoCrisisSeasons);
  } else {
    state.legacy.consecutiveNoCrisisSeasons = 0;
  }

  // 每季更新一条朝堂风闻（让黑箱可感知）
  const topFaction = (['qingliu', 'xungui', 'shijia', 'haoqiang', 'eunuch'] as FactionId[])
    .map((id) => state.factions[id])
    .sort((a, b) => b.power / b.warningThreshold - a.power / a.warningThreshold)[0];
  if (topFaction) {
    const ratio = topFaction.power / topFaction.warningThreshold;
    const tone =
      ratio >= 1
        ? `势焰熏天，已越警戒红线，朝野暗流汹涌！`
        : ratio >= 0.85
        ? `势力悄然逼近警戒线，州县与中枢多见其党羽。`
        : `目前位居诸派之首，尚在制衡可控之内。`;
    const stanceLine = factionStanceTrendSentence(state, topFaction.id);
    addRumor(
      state,
      '宦官密报',
      `入内内侍省季末密呈：综观中枢要缺与百县暗流，当下${topFaction.name}${tone}${stanceLine ? `；${stanceLine}` : ''}`,
      topFaction.id,
    );
  }

  // 皇弟典禁军且野心渐露时，给定性风闻预警（不出示野心数值）。
  const royalBrother = state.royals.find((r) => r.id === 'royal_brother' && r.alive && r.commandsGuards);
  if (royalBrother && (state.officials.off_royal_brother?.ambition ?? 0) >= 70) {
    const warning = `近闻${royalBrother.name}府中时时聚饮，殿前司旧部往还甚密，禁军中渐有「旧部」之说，识者窃忧其结党。`;
    if (!state.rumors.some((r) => r.text === warning)) {
      addRumor(state, '宦官密报', warning, 'imperial');
    }
    const intel = state.intelligence;
    if (intel && !(intel.surveillanceLog ?? []).some((l) => l.text === warning)) {
      intel.surveillanceLog = [...(intel.surveillanceLog ?? []), {
        turn: state.turn,
        target: royalBrother.name,
        text: warning,
        category: 'command' as const,
        refKeys: ['official:off_royal_brother'],
        intelLevel: 1 as const,
      }].slice(-60);
    }
  }

  recomputeNationalStats(state);
  // 第5项②：营伍风气季末按宿卫贪腐/勋贵恩荫缓慢漂移，再重算宫城安全
  advanceBarrackMood(state);
  // 宫城安全按禁军兵额士气与宿卫三职在任重算，供宫变判定与终局军政分使用
  // 宿卫废弛（<40）每季微增叛乱压力，宫禁失序终将动摇国本。
  state.palaceSecurity = computePalaceSecurity(state);
  if (state.palaceSecurity < 40) {
    state.rebellionPressure = clamp(state.rebellionPressure + (state.palaceSecurity < 25 ? 2 : 1), 0, 100);
  }
  state.legacy.moraleSamples.push(state.nationalMorale);
  if (state.nationalMorale < diffCfg.moraleDoom || state.totalRefugees > diffCfg.refugeeDoom) {
    state.rebellionPressure = clamp(state.rebellionPressure + 4, 0, 100);  // V1.3：死亡阈值11500→14000
  } else if (state.nationalMorale >= 64 && state.totalRefugees <= 6500) {
    state.rebellionPressure = clamp(state.rebellionPressure - 3, 0, 100); // V1.3：安心区6000→6500
  } else {
    state.rebellionPressure = clamp(state.rebellionPressure - 2, 0, 100);
  }

  // 季末只记流民依附大势，不扣县里流民、不进派系势力；未抚之众继续作民变燃料。
  accrueRefugeeCurrents(state);

  // 举荐信用每季向 0 慢衰减（褒扬/失察的增量扰动随季抹平，不永久固化）
  decayRecommendationCredits(state);

  // === STEP J: 结局触发优先级检测（架构书第十二章第一节） ===
  // V1.4：异族灭国改由“京兆府失守”唯一触发（压力槽/威胁阶仅驱动州府攻势，不再直接亡国）。
  // 州府沿接壤逐府失守，京兆府为最后一关；南蛮按设定不北犯京畿。
  // A2：doomTurns 已由 advanceOccupation 作为围城倒计时推进
  // 京兆失守则锁定在缓冲档位以上（供三公危难起复），围城未解时不再在此清零。
  const foreignDoom = capitalHasFallen(state);
  if (foreignDoom) state.doomTurns = Math.max(state.doomTurns ?? 0, CAPITAL_SIEGE_TURNS_REQUIRED);
  // 宫变方向二（宗室夺位、禁军护驾）：概率与护驾系数统一收口到 royalCoupSystem
  // 基准/储君折半/潜邸与藩王居地微调均沿用原口径，禁军护驾档位作乘数，一次 rng.chance 骨架不变。
  const coupChance = effectiveCoupChance(state);
  const coupReady = coupReadiness(state);
  // 一季处置窗口：宗藩异动折在换季生成（turn == 本季），须到下一季仍未化解才可宫变。
  // 有效处置会删掉 royalCoupAlert；「姑置之」重记预警回合并进入宽限，窗口判定统一收口到 royalCoupSystem。
  const coupWindowExpired = isCoupWindowExpired(state);
  let endingTrigger: EndingTrigger | null = null;
  let rebellionDoomDeferred = false;
  if (foreignDoom) {
    endingTrigger = 'foreign_conquest';
  } else if (state.rebellionPressure >= diffCfg.rebellionDoom) {
    // 亡国前必须已有上一季的预警；同季才见急折不立刻亡国，留一季处置窗口。
    const alreadyWarned = Boolean(state.rebellionAlert && state.rebellionAlert.turn < state.turn);
    if (alreadyWarned) {
      endingTrigger = 'rebellion_fall';
    } else {
      rebellionDoomDeferred = true;
    }
  } else if (
    // 皇权低落 + 怨望宗室 + 已过一季处置窗口；禁军护驾系数并入 coupChance。
    // 「姑置之」保留隐患但须过宽限季数方可再掷；有效处置已清预警则不入此支。
    coupReady.ready && coupWindowExpired && rng.chance(coupChance)
  ) {
    endingTrigger = 'royal_coup';
  } else if (state.emperor.health <= 12 || (state.emperor.health <= 24 && rng.chance(0.22))) {
    endingTrigger = 'sudden_death';
  } else if (state.emperor.age >= 58 || state.turn > 120) {
    // 平衡补丁 A1：善终门槛由64岁/172季前移至58岁/120季（30年）
    // 大幅降低"必须几十年不间断盯边防"的硬性通关压力；30年足够走完储君/宗室/后妃/派系长期博弈。
    // 暴崩、宫变、亡国三条提前结局分支顺序不变，摆烂者仍会被边患/叛乱提前终结。
    endingTrigger = 'natural_end';
  }

  // ==== 三公：每季俸禄（国库支出）+ 荣养机会 + 危难起复奏章 ====
  settleSangongSalaries(state);
  // 散官：每季厚禄（国库支出、账本单列），与三公/致仕半俸/候缺廪给互不重叠
  settleHonorarySalaries(state);
  // 翰林院／武英院待制：候缺满 12 季自动按才具改授低一级职
  autoReassignDaizhi(state);
  // 危难起复：国难当头时，在册三公可起复实职（每季至多一奏）
  if (state.sangong && state.sangong.length > 0 && isNationalCrisis(state) && !endingTrigger) {
    const hasRestoreMemorial = state.memorials.some((m) => m.kind === 'sangong_restore' && !m.resolved);
    if (!hasRestoreMemorial) {
      const candidate = state.sangong.find((r) => !r.restoredTurn);
      if (candidate && !state.officials[candidate.officialId]?.sangongRestoredOnce) {
        const off = state.officials[candidate.officialId];
        const options = sangongRestoreOptions(state, candidate.officialId);
        // 无可授实职（候选职位全被派系锁死等）则不出折，避免生成只有"不许"的空折
        if (options.length > 0) state.memorials.push({
          id: `sangong_restore_${candidate.officialId}_${state.turn}`,
          kind: 'sangong_restore',
          turn: state.turn,
          title: `危难起复：起用${candidate.name}`,
          ...namedOfficeSender(state, 'libu_personnel', {
            senderName: '吏部尚书', senderOffice: '吏部', senderFaction: 'qingliu',
          }),
          body: `今国势阽危，(${candidate.title})${candidate.name}虽居虚衔，然素有声望。吏部奏请起复实职以济时艰，起复后致仕之年依三公例再延二载；然一生只得起复一次，伏请陛下钦定所授之职。`,
          resolved: false,
          urgent: true,
          targetOfficialId: candidate.officialId,
          restoreOfficeOptions: options,
          choices: [
            ...options.map((o) => ({
              id: `restore:${o.officeId}`,
              label: `起用${candidate.name}为${o.label}${o.incumbentName ? `（现任${o.incumbentName}改入候补）` : ''}`,
              hint: `${o.note ? o.note + '；' : ''}现任者改入备选池；国库拨资12,000两；忠好略损；一生仅此一次`,
              style: 'primary' as const,
            })),
            { id: 'keep', label: '不许，仍享虚禄', style: 'secondary' },
          ],
        });
      }
    }
  }
  // 国难平息后：已起复的老臣可请归荣养（让玩家定去留，不自动收回）
  if (!isNationalCrisis(state) && !endingTrigger) {
    const restoredElders = (state.sangong ?? []).filter((r) => r.restoredTurn);
    for (const rec of restoredElders) {
      const off = state.officials[rec.officialId];
      if (!off || off.status !== 'active' || !off.officeId) continue;
      if (state.turn - (off.restoredFromSangongTurn ?? state.turn) < 4) continue; // 至少任事一年
      if (state.memorials.some((m) => !m.resolved && m.kind === 'elder_return' && m.targetOfficialId === rec.officialId)) continue;
      state.memorials.unshift({
        id: `elder_return_${rec.officialId}_${state.turn}`,
        kind: 'elder_return',
        turn: state.turn,
        title: `老臣请归：${off.name}乞荣养`,
        senderName: off.name,
        senderOffice: off.officeLabel,
        senderFaction: off.faction,
        targetOfficialId: rec.officialId,
        body: `臣${off.name}自起复视事，于今一载。赖陛下神威，国难粗平，臣犬马之齿已高，精力不逮，恐负委任。伏乞恩准归第荣养，仍备顾问；或留任视事，惟陛下裁之。`,
        resolved: false,
        choices: [
          { id: 'return', label: `准奏，${off.name}归第荣养`, hint: '回三公虚衔、腾出实职；其一生已起复，归老后不可再起', style: 'primary' },
          { id: 'stay', label: '慰留，继续任事', hint: '仍掌实职，至致仕之年依法请退', style: 'secondary' },
        ],
      });
    }
  }

  // ==== 三省议处：季末未批的可委托奏折，按职务派系推演议处结果，下季呈报 ====
  if (!endingTrigger) {
    const delegated = delegatePendingMemorials(state, rng);
    if (delegated > 0) {
      const report = buildCouncilReport(state, delegated);
      addRumor(state, '宦官密报', report);
    }
  }

  // 皇城司：内帑每季收支 + 主动耳目奏报（内侍都知每季奏报）
  const intelAfter = processIntelligenceSeason(state, rng);
  Object.assign(state, intelAfter);
  state.rngSeed = rng.seed;

  // 季末提示统一进 seasonNotices，由结算框逐条展示
  // 不再以单一 toastMessage 覆盖勾当公事更替、设司奏请、经费拖欠等内廷奏报。
  pushSeasonNotice(state, `已入${state.emperor.eraName}${formatYear(state.year)}${state.season}（第${state.turn}季），上一季收支已于换季时结算。`);
  if (rebellionDoomDeferred) {
    pushSeasonNotice(state, '民变压力已至倾覆之境，然此前未有预警：朝廷先发戡抚急折，暂续一季，下季不救则社稷倾覆。');
  }
  state.toastMessage = null;
  if (endingTrigger) {
    state.phase = 'ENDGAME';
    state.endgame = evaluateEndgame(state, endingTrigger, { allowHardModeUnlock: true });
  }

  // 第4项：异地转任脉冲只在本季生效，所有 localUnrest 结算点之后统一清除。
  consumeCountyTransferShocks(state);

  // 地方近事快照：供下一季召见地方官时作真实“较前季”定性对比
  recordLocalBriefSnapshots(state);

  // 开发态季末状态校验——只读告警，正式版完全短路；不改 state、不影响结果
  runSeasonValidation(state);

  return state;
}

// 供测试或玩家主动退位/触发善终预览（不破坏正常游玩，亦可在清宁殿大限将至时使用）
export function forceTriggerEndgame(prevState: GameState, trigger: EndingTrigger): GameState {
  const state = cloneState(prevState);
  state.phase = 'ENDGAME';
  state.endgame = evaluateEndgame(state, trigger, { allowHardModeUnlock: true });
  return state;
}

// ===== V1.2：对外导出的新增系统操作入口 =====

/** 开设边境互市（App 枢密院调用）：走 clone 流程，返回新状态 */
export function openFrontierMarketAction(prevState: GameState, fid: FrontierFactionId): GameState {
  const state = cloneState(prevState);
  const note = openFrontierMarket(state, fid);
  state.toastMessage = note;
  calculateAllFactionPowers(state);
  return state;
}

/** V1.3 遣使离间北狄西戎（App 枢密院调用）：走 clone 流程，返回新状态 */
export function sowDiscordAction(prevState: GameState, spendSilver: number): GameState {
  const state = cloneState(prevState);
  const rng = new SeededRng(state.rngSeed ^ (state.turn * 2654435761));
  const note = sowDiscord(state, spendSilver, rng);
  state.rngSeed = rng.seed;
  state.toastMessage = note;
  ensureFactionRelations(state);
  return state;
}

// ===== V1.2 税制：App 宣政殿廷议调用 =====

/** 开征一项加税 */
export function levyTaxAction(
  prevState: GameState,
  taxId: AdditionalTaxId,
  forced: boolean,
  pretext: string,
  years: number | null,
  eunuchSupervised: boolean
): GameState {
  const state = cloneState(prevState);
  const res = levyTax(state, taxId, forced, pretext, years, eunuchSupervised);
  if (!res.ok) {
    state.toastMessage = res.note;
    return state;
  }
  state.toastMessage = res.note;
  addChronicle(state, '政事', res.note, true);
  calculateAllFactionPowers(state);
  return state;
}

/** 蠲除一项加税 */
export function remitTaxAction(prevState: GameState, taxId: AdditionalTaxId): GameState {
  const state = cloneState(prevState);
  const res = remitTax(state, taxId);
  state.toastMessage = res.note;
  if (res.ok) addChronicle(state, '政事', res.note, true);
  calculateAllFactionPowers(state);
  return state;
}

/** 下诏蠲免一地道一季之赋 */
export function grantRemissionAction(
  prevState: GameState,
  daoId: DaoId,
  seasons: number,
  reason: string
): GameState {
  const state = cloneState(prevState);
  const res = grantTaxRemission(state, daoId, seasons, reason);
  if (!res.ok) {
    state.toastMessage = res.note;
    return state;
  }
  state.toastMessage = res.note;
  addChronicle(state, '政事', res.note, true);
  calculateAllFactionPowers(state);
  return state;
}

/** 裁决后宫/外戚事件（App 清宁殿调用） */
/** 遣使勘灾：御史下季回报 / 中使当季回报（供司农寺、皇城司急报调用） */
export function dispatchDisasterInquiryAction(prevState: GameState, daoId: DaoId, method: 'yushi' | 'zhongshi'): GameState {
  return dispatchDisasterInquiry(prevState, daoId, method);
}

export function resolveHaremEventAction(
  prevState: GameState,
  eventId: string,
  choiceId: string
): GameState {
  const state = cloneState(prevState);
  const rng = new SeededRng(state.rngSeed);
  const res = resolveHaremEvent(state, eventId, choiceId, rng);
  state.rngSeed = rng.seed;
  state.toastMessage = res.note;
  calculateAllFactionPowers(state);
  return state;
}

/** 从任免/探查等行为中累积行为标签（App 调用） */
export function tagBehavior(
  state: GameState,
  kind: 'appoint_eunuch' | 'appoint_shijia' | 'alienate_qingliu' | 'probe' | 'war' | 'finance' | 'idle'
): void {
  switch (kind) {
    case 'appoint_eunuch': state.behaviorTags.重用宦官 += 1; break;
    case 'appoint_shijia': state.behaviorTags.偏爱世家 += 1; break;
    case 'alienate_qingliu': state.behaviorTags.疏远清流 += 1; break;
    case 'probe': state.behaviorTags.好遣使探查 += 1; break;
    case 'war': state.behaviorTags.从不兴兵 = Math.max(0, state.behaviorTags.从不兴兵 - 1); break;
    case 'finance': state.behaviorTags.长于理财 += 1; break;
    case 'idle': state.behaviorTags.怠于临朝 += 1; break;
  }
}

/** 记录官员立场表态（App 在召见/批奏时调用，被动解锁用） */
export function recordOfficialStance(
  prevState: GameState,
  officialId: string,
  direction: FactionId | 'neutral',
  context: string
): GameState {
  const state = cloneState(prevState);
  recordStanceSignal(state, officialId, direction, context);
  return state;
}

/**
 * 从这次问对的实际内容派生"政策立场方向"与可回看的问答摘要。
 * direction 取官员真实派系（其答语按该立场措辞），context 取本次问答的题目标签
 * 供 v12Systems 的"三度一致方解锁"机制使用——不再伪造固定的 stanceHistory。
 */
function stanceFromDialogue(off: Official, dialogue: SummonDialogueExchange[]): { direction: FactionId | 'neutral'; context: string } {
  const direction: FactionId | 'neutral' = off.isLoneOfficial ? 'neutral' : off.faction;
  const labels = dialogue.map((d) => d.questionLabel.replace(/^问/, '')).filter(Boolean);
  return { direction, context: labels.length ? `问对·${labels.slice(0, 2).join('与')}` : '一次召对' };
}

// ===== 改版：登基首朝 / 崇元庙 / 述职 / 清宁殿 对外入口 =====

/** 首次进入宣政殿上朝时生成"登基首朝三事"（幂等：handled 标记后不再生成） */
export function ensureAccessionMemorials(prevState: GameState): GameState {
  if (prevState.accessionFirstCourtHandled) return prevState;
  const state = cloneState(prevState);
  const rng = new SeededRng(state.rngSeed);
  const mems = buildAccessionMemorials(state, rng);
  mems.forEach((m) => state.memorials.unshift(m));
  state.accessionFirstCourtHandled = true;
  state.rngSeed = rng.seed;
  addChronicle(state, '政事', '登基首朝，礼部、吏部、宗正寺各具本奏请拟谥、禁军、后妃三事，候圣裁。', true);
  return state;
}

/** 崇元庙祭祀（App 崇元庙殿调用，支持小/中/大祭规格） */
export function performSacrificeAction(prevState: GameState, tier?: '小祭' | '中祭' | '大祭'): GameState {
  return performSacrifice(prevState, tier);
}

/**
 * 述职问询（澄闻殿·地方官）：问本职近况、施政建议、同僚臧否三事，另可问钱粮/盗贼/民情/边情专题。
 * 口径：澄闻殿接见地方述职官，问同僚为定性臧否（据实短评，不示精确数值）
 * 紫宸殿单独召见（summonOfficial）接见中央官与京畿长官，问同僚为私议且累计召见次数收窄掌握区间。
 * 两殿对象不同，问同僚各有其用，并非互斥。
 */
export function questionAuditAction(prevState: GameState, auditId: string, questions?: SummonQuestionId[]): GameState {
  const state = cloneState(prevState);
  const audit = state.currentAudits?.find((a) => a.id === auditId);
  if (!audit || audit.questioned) return state;

  const rng = new SeededRng(state.rngSeed);
  // 澄闻殿接见地方官：可问职掌、施政及同僚（上/同/下合并一问），累积问对。
  const askedBefore: SummonQuestionId[] = audit.askedQuestions ?? [];
  const requested: SummonQuestionId[] = questions && questions.length ? questions : ['duty', 'advice', 'peer'];
  const askQuestions: SummonQuestionId[] = requested.filter((q) => !askedBefore.includes(q));
  if (askQuestions.length === 0) return state;
  const ALL_QUESTIONS: SummonQuestionId[] = ['duty', 'advice', 'peer', 'grain', 'bandits', 'people', ...(audit.isFrontier ? ['border' as SummonQuestionId] : [])];

  // 优先复用 officials 字典中的真实官员对象生成对话（文/武/宦官口吻各异）
  const off = audit.officialId ? state.officials[audit.officialId] : undefined;
  let freshDialogue: SummonDialogueExchange[] = [];
  if (off) {
    freshDialogue = generateSummonDialogue(state, off, askQuestions, rng);
    audit.dialogue = [...(audit.dialogue ?? []), ...freshDialogue];
    off.loyalty = clamp(off.loyalty + 2, 0, 100);
    // 掌握度：澄闻殿问对同样计入召见次数（地方述职官入册，与紫宸殿口径一致）
    const prevSummon = state.summons?.[off.id];
    const count = (prevSummon?.count ?? 0) + 1;
    if (!state.summons) state.summons = {};
    state.summons[off.id] = {
      officialId: off.id,
      count,
      lastTurn: state.turn,
      lastDialogue: freshDialogue,
      stanceHistory: [...(prevSummon?.stanceHistory ?? []), off.faction],
    };
    // 澄闻殿问对同样落真实立场信号（与紫宸殿同口径）
    const stance = stanceFromDialogue(off, freshDialogue);
    recordStanceSignal(state, off.id, stance.direction, stance.context);
    off.intelLevel = count >= 2 ? 2 : 1;
  } else {
    // 县级官已实体化，正常路径走上方 off 真实体分支。此处仅作旧档兜底——
    // 老存档里已生成的 currentAudits.officialId 为空、或实体意外缺失时，才用临时档案套对话模板。
    // 派系/数值按席位取（县尉 mar_*、知县 mag_*），不再一律用知县数据。
    const countyId = audit.countyId ?? audit.id.split('_')[2];
    const county = state.counties[audit.countyId ?? ''] ?? Object.values(state.counties).find((c) => c.id.includes(countyId) || countyId.includes(c.id));
    const isMarshal = audit.countySeat === 'marshal';
    const faction: FactionId = audit.countyType === '寨' || audit.countyType === '堡'
      ? 'xungui'
      : (isMarshal ? (county?.marshalFaction ?? 'xungui') : (county?.magistrateFaction ?? 'qingliu'));
    const proxy: Official = {
      id: `proxy_${audit.id}`,
      name: audit.officialName,
      faction,
      entryPath: faction === 'xungui' ? '荫补' : '科举',
      age: 40,
      lifespan: 70,
      admin: isMarshal ? (county?.marshalMilitary ?? 55) : (county?.magistrateAdmin ?? 60),
      military: isMarshal ? (county?.marshalMilitary ?? 55) : 20,
      prestige: 50,
      ambition: 40,
      loyalty: 60,
      corruption: isMarshal ? (county?.marshalCorruption ?? 30) : (county?.magistrateCorruption ?? 30),
      intelLevel: 1,
      status: 'active',
      // 用真实 countyId（而非县类型），使 summonDialogue 的 county refKey 归集可命中；
      // 县尉带 :marshal 后缀与知县分号，保证代理身份文武分轨一致
      officeId: countyId ? countySeatOfficeId(countyId, isMarshal ? 'marshal' : 'magistrate') : null,
      officeLabel: audit.officeLabel,
      tenureSeasons: isMarshal ? (county?.marshalTenure ?? 1) : (county?.magistrateTenure ?? 1),
      hasHeir: true,
      bio: `${audit.daoName}${audit.officeLabel}，本季循例回京述职。`,
      isLoneOfficial: false,
      countyRole: isMarshal ? 'marshal' : 'magistrate',
    };
    freshDialogue = generateSummonDialogue(state, proxy, askQuestions, rng);
    audit.dialogue = [...(audit.dialogue ?? []), ...freshDialogue];
    // 旧档兜底：问对补写皇城司卷宗并挂 county + 席位实体 refKey，供后续举荐/弹劾界面查考。
    if (countyId && state.intelligence) {
      const seatId = isMarshal
        ? (county?.marshalOfficialId ?? county?.marshalId)
        : (county?.magistrateOfficialId ?? county?.magistrateId);
      state.intelligence.surveillanceLog = state.intelligence.surveillanceLog ?? [];
      state.intelligence.surveillanceLog.push({
        turn: state.turn,
        target: audit.officialName,
        text: `澄闻殿问对：${freshDialogue.map((d) => `${d.questionLabel}——${d.answer}`).join(' ')}`,
        category: 'local_official',
        refKeys: [`county:${countyId}`, seatId ? `official:${seatId}` : ''].filter(Boolean),
        intelLevel: 1,
      });
    }
  }
  state.rngSeed = rng.seed;

  // 问答凝练的情报统一写入皇城司卷宗（带 refKeys，供决策界面"相关密档"匹配）
  if (state.intelligence) {
    state.intelligence.surveillanceLog = state.intelligence.surveillanceLog ?? [];
    freshDialogue.forEach((d) => {
      if (!d.intel) return;
      state.intelligence!.surveillanceLog!.push({
        turn: state.turn,
        target: d.targetName ?? audit.officialName,
        text: d.intel!.text,
        category: d.intel!.category,
        refKeys: d.intel!.refKeys,
        intelLevel: 1,
      });
    });
  }

  // 考课联动：按问对实况生成据实评语，写入述职条目并进官员档案，供三载考绩参酌。
  const askedSet = new Set(audit.askedQuestions ?? []);
  const hasTopic = (['grain', 'bandits', 'people', 'border'] as SummonQuestionId[]).some((q) => askedSet.has(q));
  const exposedIssue = freshDialogue.some((d) => d.intel && /积欠|不靖|盗|流民|互异|尚薄|隐田|兵额/.test(d.intel.text));
  audit.auditNote = hasTopic && exposedIssue
    ? `澄闻殿面奏地方利弊，据实无隐，应对详明，考等宜从优叙。`
    : hasTopic
      ? `澄闻殿面奏地方诸务，应答有据，考等照常。`
      : `澄闻殿应询职掌与同僚，应对如常，无殊绩可纪。`;
  if (off) {
    off.auditNote = audit.auditNote;
    recordConduct(state, off.id, '述职', audit.auditNote);
  }

  // 记录本次新问之题，累积已问清单。
  // 放宽题锁：原"三问齐全才锁"改为"问完全部可用题 或 达当季问对上限（4题）即锁"
  // 使四道专题问有机会问到，同时避免述职待办常驻不消。
  audit.askedQuestions = [...askedBefore, ...askQuestions];
  const AUDIT_QUESTION_LIMIT = 4;
  const allAsked = ALL_QUESTIONS.every((q) => audit.askedQuestions?.includes(q));
  audit.questioned = allAsked || (audit.askedQuestions?.length ?? 0) >= AUDIT_QUESTION_LIMIT;

  // 问对全文已写入述职卷宗，风闻只记问过何题，不再重复铺陈。
  const askedLabels = askQuestions
    .map((q) => (audit.dialogue ?? []).find((d) => d.questionId === q)?.questionLabel)
    .filter(Boolean)
    .join('、');
  addRumor(state, '宦官密报', `澄闻殿接见${audit.officialName}（${audit.officeLabel}）：问以${askedLabels || '职掌诸事'}，对答详见述职问对卷宗。`);

  // 行动闭环：问答问出劣迹/高积欠/边患/人事臧否时，生成一份"澄闻殿问对陈情折"供朱批处置。
  // 每名述职官至多一份（以 eventTemplateId 去重），避免每次问对都刷折。
  // 陈情折题材改为跟本次问答走（原先写死取本地 brief，导致"问同僚"却出"案牍积压"折）。
  const followupId = `audit_followup_${audit.id}`;
  if (!state.memorials.some((m) => (m.eventTemplateId ?? '').startsWith(followupId))) {
    let issue = '';
    let template = '';
    let peerTargetOfficialId: string | undefined;
    let peerTargetName: string | undefined;
    // 优先：本次问对中"问其同僚"确有可查弊端/疑点或对质互异，才据实生成臧否折
    // 纯称许、纯中性或全无实据的泛评不再出折，避免无端要求"参酌黜陟"。零主 RNG 漂移。
    const peerExchange = freshDialogue.find((d) => d.questionId === 'peer' && d.targetName);
    if (peerExchange && exchangeHasPublicIssue(peerExchange)) {
      // 纯读从问同僚情报的官籍索引里定位被评者：优先取确有劣迹/疑点者，其次取首位在任实体。
      const refIds = (peerExchange.intel?.refKeys ?? [])
        .map((k) => /^official:(.+)$/.exec(k)?.[1])
        .filter((id): id is string => Boolean(id));
      const suspects = refIds
        .map((id) => state.officials[id])
        .filter((o) => o && o.status === 'active');
      const target = suspects.find((o) => o.corruption >= 55 || o.admin < 40 || o.hiddenTrait === '贪墨')
        ?? suspects[0];
      peerTargetOfficialId = target?.id;
      peerTargetName = target?.name;
      issue = peerTargetName
        ? `同僚${peerTargetName}才守有可查之疑，臣已据实评骘`
        : `同僚才守有可查之疑，臣已据实评骘`;
      template = 'personnel';
    }
    // 其次：本次问对的地方专题（钱粮/盗贼/民情/边情），须问答确揭具体弊端或明确疑点才出折。
    // 甲案：取消「地方常态」兜底出折（田赋积欠/流民渐集/边情吃紧原系地方常态），
    // 不在问对中揭出具体可查之弊，则不出陈情折，避免几乎人人出事、查实率偏低。
    if (!template) {
      const topicExchange = freshDialogue.find((d) =>
        (d.questionId === 'grain' || d.questionId === 'bandits' || d.questionId === 'people' || d.questionId === 'border')
        && d.intel && /积欠|不靖|盗|流民|隐田|案牍积压|拖欠|空虚|见绌/.test(d.intel.text));
      if (topicExchange) {
        const qLabel = topicExchange.questionLabel.replace(/^问/, '');
        issue = `${audit.daoName}${qLabel}诸事，据问对所见有未安者`;
        template = topicExchange.questionId === 'grain' ? 'arrears'
          : topicExchange.questionId === 'bandits' ? 'bandits'
          : topicExchange.questionId === 'people' ? 'refugees' : 'border';
      }
    }
    if (issue && template) {
      const countyId = audit.countyId;
      state.memorials.unshift({
        id: `mem_audit_followup_${audit.id}`,
        turn: state.turn,
        kind: 'court_event',
        eventTemplateId: `${followupId}:${template}`,
        title: template === 'personnel'
          ? `澄闻殿问对·臧否同僚折`
          : `澄闻殿问对陈情·${audit.daoName}`,
        senderName: audit.officialName,
        senderOffice: audit.officeLabel,
        senderFaction: state.officials[audit.officialId]?.faction ?? 'qingliu',
        body: template === 'personnel'
          ? `臣${audit.officialName}今于澄闻殿备问同僚：${issue}，愿陛下参酌黜陟。`
          : `臣${audit.officialName}今于澄闻殿面奏：${issue}，臣已据实陈明，愿陛下裁处。`,
        resolved: false,
        countyId,
        daoId: audit.daoId,
        peerTargetOfficialId,
        peerTargetName,
        choices: [
          { id: 'investigate', label: '遣使覆核', hint: template === 'personnel'
              ? '按所评同僚立案核查，下季回报，卷宗在案'
              : '县事由御史／中使密查，道级由御史台立案按验军备虚实，均下季回报', style: 'primary' },
          { id: 'urge', label: '下旨催办', hint: '责令有司限期办结，稍增民心压力', style: 'secondary' },
          { id: 'archive', label: '留中备案', hint: '卷宗存查，暂不处置', style: 'secondary' },
        ],
      });
    }
  }

  const remain = ALL_QUESTIONS.filter((q) => !audit.askedQuestions?.includes(q)).length;
  state.toastMessage = audit.questioned
    ? `已于澄闻殿问询${audit.officialName}。问对已毕，所评之人及地方实情皆入卷宗。`
    : `已于澄闻殿问询${audit.officialName}。尚有 ${remain} 题可继续问对。`;
  return state;
}

/**
 * 澄闻殿「宣付外朝」：把一条问答从留中改为公开。
 * 公开后情报等级提升（朝议共见），按内容 impact 结算派系好感与官员声望；每问答只结算一次。
 */
export function publishAuditExchangeAction(prevState: GameState, auditId: string, exchangeIndex: number): GameState {
  const state = cloneState(prevState);
  const audit = state.currentAudits?.find((a) => a.id === auditId);
  const ex = audit?.dialogue?.[exchangeIndex];
  if (!audit || !ex || ex.disposition === 'published') return state;
  if (!exchangeHasPublicIssue(ex)) {
    state.toastMessage = '寻常问对无可宣付之疑点。';
    return state;
  }

  ex.disposition = 'published';
  ex.publishedTurn = state.turn;
  const text = `${ex.intel?.text ?? ex.answer}`;
  const negative = exchangeHasPublicIssue(ex);

  // 卷宗中对应条目升为 L2（朝议可查），并补一条公开记录
  if (state.intelligence) {
    const log = state.intelligence.surveillanceLog ?? [];
    const match = log.find((e) => e.text === text && e.turn <= state.turn);
    if (match) match.intelLevel = 2;
    log.push({
      turn: state.turn,
      target: ex.targetName ?? audit.officialName,
      text: `澄闻殿宣付外朝：${text}`,
      category: ex.intel?.category ?? 'local_official',
      refKeys: ex.intel?.refKeys,
      intelLevel: 2,
    });
    state.intelligence.surveillanceLog = log.slice(-60);
  }

  // 派系与声望结算：揭发弊政则清流称善、涉事派系怨望；寻常宣付只加提问官声望
  const speaker = state.officials[audit.officialId];
  const fav = (fid: FactionId, d: number) => {
    if (state.factions[fid]) state.factions[fid].favor = clamp(state.factions[fid].favor + d, 0, 100);
  };
  if (negative) {
    fav('qingliu', 2);
    fav('haoqiang', -1);
    const implicated = ex.intel?.refKeys?.find((k) => k.startsWith('official:'))?.slice(9);
    const target = implicated ? state.officials[implicated] : undefined;
    if (target) {
      target.prestige = clamp(target.prestige - 2, 0, 100);
      fav(target.faction, -1);
    }
  } else {
    if (speaker) fav(speaker.faction, 1);
  }
  if (speaker) speaker.prestige = clamp(speaker.prestige + 1, 0, 100);
  addRumor(state, '市井清议', `澄闻殿以${ex.questionLabel}之对宣付外朝：${text}`);
  addChronicle(state, '政事', `澄闻殿问对宣付：${audit.officialName}对${ex.questionLabel}，${text}`, true);
  state.toastMessage = `已宣付外朝：${ex.questionLabel}之对载入朝议，卷宗升为朝议可查。`;
  return state;
}

/**
 * 紫宸殿「宣付外朝」：把一条召见问答从留中改为公开。
 * 结算规则与澄闻殿 publishAuditExchangeAction 完全一致（卷宗升 L2 + 派系好感/声望）
 * 仅数据源改为 state.summons[officialId].lastDialogue；每问答只结算一次。
 */
export function publishSummonExchangeAction(prevState: GameState, officialId: string, exchangeIndex: number): GameState {
  const state = cloneState(prevState);
  const rec = state.summons?.[officialId];
  const ex = rec?.lastDialogue?.[exchangeIndex];
  const off = state.officials[officialId];
  if (!rec || !ex || !off || ex.disposition === 'published') return state;

  ex.disposition = 'published';
  ex.publishedTurn = state.turn;
  const text = `${ex.intel?.text ?? ex.answer}`;
  const negative = /贪|不靖|积欠|流民|盗|隐田|可议|所议|互异|尚薄|见绌|悬缺|不谨|未结/.test(text);

  // 卷宗对应条目升 L2（朝议可查），并补一条公开记录
  if (state.intelligence) {
    const log = state.intelligence.surveillanceLog ?? [];
    const match = log.find((e) => e.text === text && e.turn <= state.turn);
    if (match) match.intelLevel = 2;
    log.push({
      turn: state.turn,
      target: ex.targetName ?? off.name,
      text: `紫宸殿召对宣付外朝：${text}`,
      category: ex.intel?.category ?? 'capital_official',
      refKeys: ex.intel?.refKeys,
      intelLevel: 2,
    });
    state.intelligence.surveillanceLog = log.slice(-60);
  }

  // 派系与声望结算：揭发弊政则清流称善、涉事派系怨望；寻常宣付只加发言官声望
  const fav = (fid: FactionId, d: number) => {
    if (state.factions[fid]) state.factions[fid].favor = clamp(state.factions[fid].favor + d, 0, 100);
  };
  if (negative) {
    fav('qingliu', 2);
    fav('haoqiang', -1);
    const implicated = ex.intel?.refKeys?.find((k) => k.startsWith('official:'))?.slice(9);
    const target = implicated ? state.officials[implicated] : undefined;
    if (target && target.id !== off.id) {
      target.prestige = clamp(target.prestige - 2, 0, 100);
      fav(target.faction, -1);
    }
  } else {
    fav(off.faction, 1);
  }
  off.prestige = clamp(off.prestige + 1, 0, 100);
  addRumor(state, '市井清议', `紫宸殿以${ex.questionLabel}之对宣付外朝：${text}`);
  addChronicle(state, '政事', `紫宸殿召对宣付：${off.name}对${ex.questionLabel}，${text}`, true);
  state.toastMessage = `已宣付外朝：${ex.questionLabel}之对载入朝议，卷宗升为朝议可查。`;
  return state;
}

/**
 * 澄闻殿「互证对质」：问同僚时，若被评者亦在本季述职，可传其当殿自陈。
 * 两说互异则记高可信疑点入卷宗，为后续遣使覆核提供凭据。
 */
export function confrontAuditExchangeAction(
  prevState: GameState,
  auditId: string,
  exchangeIndex: number,
  targetName: string
): GameState {
  const state = cloneState(prevState);
  const audit = state.currentAudits?.find((a) => a.id === auditId);
  const ex = audit?.dialogue?.[exchangeIndex];
  if (!audit || !ex || ex.questionId !== 'peer' || !ex.answer) return state;
  if ((audit.confrontedTargets ?? []).includes(targetName)) return state;

  // 定位被评者：优先本季述职条目（县级官亦在列），其次 officials 字典
  const subjectAudit = (state.currentAudits ?? []).find(
    (a) => a.id !== auditId && (a.officialName === targetName || targetName.includes(a.officialName))
  );
  const refKey = ex.intel?.refKeys?.find((k) => k.startsWith('official:'));
  const implicitId = refKey?.slice(9);
  const subject = subjectAudit
    ? state.officials[subjectAudit.officialId]
    : (implicitId ? state.officials[implicitId] : undefined);
  const confrontation = buildConfrontation(state, audit.officialName, targetName, ex.answer, subject?.id, subjectAudit?.countyId);
  ex.confrontation = confrontation;
  audit.confrontedTargets = [...(audit.confrontedTargets ?? []), targetName];

  // 对质结果入卷宗：互异者标为高可信疑点（L3），吻合者标 L2
  if (state.intelligence) {
    state.intelligence.surveillanceLog = state.intelligence.surveillanceLog ?? [];
    state.intelligence.surveillanceLog.push({
      turn: state.turn,
      target: targetName,
      text: confrontation.summary,
      core: confrontation.summary,
      category: 'capital_official',
      refKeys: [audit.id, subjectAudit?.id ?? '', implicitId ? `official:${implicitId}` : ''].filter(Boolean),
      intelLevel: confrontation.verdict === 'disputed' ? 3 : 2,
    });
  }
  if (subject) {
    recordConduct(state, subject.id, '述职', `澄闻殿互证对质：${confrontation.summary}`);
  }
  addChronicle(state, '政事', `澄闻殿对质：${confrontation.summary}`, true);
  state.toastMessage = confrontation.verdict === 'disputed'
    ? `${targetName}所陈与${audit.officialName}之评互异，疑点已入卷宗，可遣使覆核。`
    : `${targetName}当殿自陈，与${audit.officialName}之评相合，卷宗存验。`;
  return state;
}

/** 清宁殿祖制弹窗：标记已看过 */
/**
 * 主动奏请转运：玩家在司农寺台账对缺粮道奏请中央调拨/邻道协济。
 * 不直接执行——生成转运折交紫宸殿朱批，与季末自动折同构、互斥去重。
 */
export function requestTransportAction(prevState: GameState, daoId: DaoId): GameState {
  const state = cloneState(prevState);
  const dao = state.daos[daoId];
  if (!dao) { state.toastMessage = '无此道。'; return state; }
  if (state.memorials.some((m) => !m.resolved && m.kind === 'transport_relief' && m.daoId === daoId)) {
    state.toastMessage = `${dao.name}已有未决转运折，俟朱批后另行奏请。`;
    return state;
  }
  const need = localGrainNeed(dao);
  const burden = localGrainBurden(dao);
  // 主动奏请同样按实际负担判缺、按两季储备发粮，与季末自动折完全同构。
  if (burden <= 0 || dao.grainStock >= burden) {
    state.toastMessage = `${dao.name}仓储足敷两季军粮，无须奏请转运。`;
    return state;
  }
  const shortfall = transportGap(state, daoId);
  const quotes = buildTransportQuotes(state, daoId, shortfall);
  if (!quotes.length) {
    state.toastMessage = `${dao.name}无可用转运方案（京仓与邻道皆无可调）。`;
    return state;
  }
  // 署名：转运使缺员/述职则由本道民政长官权领
  const tHolderId = dao.transportOfficeId ? state.localOffices[dao.transportOfficeId]?.holderId : undefined;
  const acting = !tHolderId || (state.currentAudits ?? []).some((a) => a.officialId === tHolderId);
  const actorId = acting ? state.localOffices[dao.civilOfficeId]?.holderId : tHolderId;
  const officer = actorId ? state.officials[actorId] : undefined;
  if (!officer) { state.toastMessage = `${dao.name}转运使与民政长官俱缺，无人署名奏请。`; return state; }
  const civilTitle = dao.isFrontier ? '安抚使' : '观察使';
  state.memorials.unshift({
    id: `mem_transport_req_${state.turn}_${daoId}`,
    turn: state.turn,
    kind: 'transport_relief',
    title: `${dao.name}转运司奏请调拨军粮折`,
    senderName: officer.name,
    senderOffice: acting ? `${dao.name}${civilTitle}权领转运司事` : `${dao.name}转运司`,
    senderFaction: officer.faction,
    daoId,
    urgent: true,
    body: `臣${officer.name}谨奏：本道仓储现存 ${dao.grainStock.toLocaleString()} 石，每季实筹军粮 ${burden.toLocaleString()} 石（名义应筹 ${need.toLocaleString()} 石${dao.armyType === '边军' ? '，边军半饷以库银暗补' : ''}），不足以支两季，须补 ${shortfall.toLocaleString()} 石。臣查转运则例：${describeTransportRules(daoId)} 谨列调拨与协济之策，伏乞圣裁。`,
    resolved: false,
    transportShortfall: shortfall,
    transportQuotes: quotes,
    transportActing: acting,
    choices: [
      ...quotes.map((q) => ({ id: q.id, label: q.label, costEnergy: 1, hint: q.hint, style: (q.available ? 'primary' : 'secondary') as 'primary' | 'secondary' })),
      { id: 'reject', label: '不准所请，令本道自筹', costEnergy: 1, hint: '不耗库银，但本道军心下滑', style: 'danger' as const },
    ],
  });
  state.toastMessage = `${dao.name}转运使奏请调拨折已呈紫宸殿，俟朱批施行。`;
  return state;
}

export function markYuqinRulesSeen(prevState: GameState): GameState {
  const state = cloneState(prevState);
  state.yuqinRulesSeen = true;
  return state;
}

// ===== 三公荣养 / 危难起复对外入口 =====
/** 玩家发起：拟升某重臣为三公，生成吏部奏章进入待批（不立即生效，需玩家批准） */
export function proposeSangongPromotionAction(prevState: GameState, officialId: string): GameState {
  const state = cloneState(prevState);
  const off = state.officials[officialId];
  if (!off || !isSangongEligible(off)) {
    state.toastMessage = '此人非三省长官或枢密使，不得升三公。';
    return state;
  }
  // 三公甲：文武对应选衔（太尉限武/司徒司空限文），与卷宗「荣养三公」入口共用同一真相源。
  const title = eligibleSangongTitle(state, off) ?? vacantSangongTitle(state);
  if (!title) {
    state.toastMessage = '对应三公之席已满，须先腾出。';
    return state;
  }
  if (state.memorials.some((m) => m.kind === 'sangong_promotion' && m.targetOfficialId === officialId && !m.resolved)) {
    state.toastMessage = '吏部已有此人的荣养奏章待批。';
    return state;
  }
  state.memorials.push(buildSangongMemorial(state, off, title));
  state.toastMessage = `吏部已拟奏章：升${off.name}为${title}，请于宣政殿批阅。`;
  return state;
}

// ===== 散官荣养 / 有阙起复 对外入口 =====
/** 玩家发起：拟授某官散官虚衔（从二品/正三品/正四品），生成吏部奏章进待批，不立即生效。 */
export function proposeHonoraryPromotionAction(prevState: GameState, officialId: string): GameState {
  const state = cloneState(prevState);
  const off = state.officials[officialId];
  if (!off) return state;
  const def = eligibleHonoraryRank(state, off);
  if (!def) {
    state.toastMessage = '此人非合例荣养对象，或相应散官虚衔已满。';
    return state;
  }
  if (state.memorials.some((m) => m.kind === 'honorary_promotion' && m.targetOfficialId === officialId && !m.resolved)) {
    state.toastMessage = '吏部已有此人的荣养奏章待批。';
    return state;
  }
  state.memorials.push(buildHonoraryPromotionMemorial(state, off, def));
  state.toastMessage = `吏部已拟奏章：升${off.name}为${def.rank}，请于宣政殿批阅。`;
  return state;
}

/** 玩家主动起复在册散官：须有合例空阙且国库足支递增代价；先授实职成功后才清册扣资，避免中间态。 */
export function restoreHonoraryRankAction(prevState: GameState, officialId: string, officeId: string): GameState {
  const state = cloneState(prevState);
  const off = state.officials[officialId];
  const rec = (state.honoraryRoster ?? []).find(
    (r) => r.officialId === officialId && r.restoredTurn === undefined,
  );
  if (!off || !rec) {
    state.toastMessage = '此人不在散官荣养册中。';
    return state;
  }
  const vacancies = honoraryRestoreVacancies(state, officialId);
  if (!vacancies.some((v) => v.officeId === officeId)) {
    state.toastMessage = '所择官职不在合例起复名单内。';
    return state;
  }
  const times = nextHonoraryRestoreTimes(state, officialId);
  const cost = honoraryRestoreCost(times);
  if (state.treasury < cost.silver) {
    state.toastMessage = '国库不足，暂无法起复。';
    return state;
  }
  // 先走真实任命链（原任者改入候补、原阙销账、履历齐备），授职成功后才清册扣资
  const appointed = appointToOffice(state, officeId, officialId, true, true);
  Object.assign(state, appointed);
  if (state.officials[officialId]?.officeId !== officeId) {
    state.toastMessage = `起复未果：${state.toastMessage ?? '官职未就'}。`;
    return state;
  }
  const released = releaseHonoraryRank(state, officialId, officeId);
  if (!released) {
    state.toastMessage = '起复未果，仍享虚禄。';
    return state;
  }
  addChronicle(state, '人事', `有阙起复：${off.name}自${rec.rank}荣养复出，授${getOfficeMeta(officeId, state).label}；第${times}次起复，库资与忠好依例递减。`, true);
  state.toastMessage = `已起复${off.name}为${getOfficeMeta(officeId, state).label}。`;
  return state;
}

// ===== 皇城司 / 内帑对外入口 =====
export type { IntelCommand } from './imperialIntelligence';
export {
  upgradeIntelligence,
  intelligenceCommand,
  bribeOfficial,
  INTEL_UPGRADE_COST,
} from './imperialIntelligence';

// ===== 权力运行层：作战议事 / 廷议对外入口 =====

/**
 * 枢密院常设戡抚入口：
 * 民情达骚动以上时可由玩家主动下旨生成戡抚急折；不掷新 rng，冷却与去重仍生效。
 */
export function openRebellionCrisisAction(prevState: GameState): GameState {
  const state = cloneState(prevState);
  const crisis = maybeGenerateRebellionCrisis(state, true);
  if (!crisis) {
    state.toastMessage = state.memorials.some(
      (m) => !m.resolved && m.eventTemplateId === REBELLION_CRISIS_ID,
    )
      ? '戡抚急折已在待批奏章中，请先批阅。'
      : '民情尚安，枢密院无戡抚之议。';
    return state;
  }
  state.memorials.unshift(crisis.memorial);
  state.toastMessage = crisis.notice;
  return state;
}

/** 枢密院发起作战议事：生成枢密使发文、问策意见、三档规模+自定义 */
export function openWarCouncilAction(
  prevState: GameState,
  zoneId: string,
  sourceDaoId: DaoId,
  armySource: 'dao' | 'guard' = 'dao',
  purpose: 'punitive' | 'conquest' = 'conquest'
): GameState {
  const state = cloneState(prevState);
  const zone = state.frontierZones[zoneId];
  // 未宣战不再挡住开议——野战惩创（逐季削敌、不占地）任何时节皆可。
  // 是否占地交由作战议事内的作战方式决定：强攻/长围方可占地，且须已宣战（弹窗禁用 + decide 层兜底）。
  if (armySource !== 'guard' && !getShumiChief(state)) {
    state.toastMessage = '枢密院两使并缺，无人签发调兵文书；宣政殿军国急递已催请补授。';
    return state;
  }
  if (state.campaigns.some((c) => c.zoneId === zoneId)) {
    state.toastMessage = '该目标已有大军征讨中。';
    return state;
  }
  if (isWarVetoTargetLocked(state, zoneId)) {
    state.toastMessage = '本季已因枢密使封驳而收回成命，不得再议征讨此地；可改议他处，或待来季。';
    return state;
  }
  const council = armySource === 'guard'
    ? buildImperialGuardCouncil(state, zoneId, sourceDaoId)
    : buildWarCouncil(state, zoneId, sourceDaoId, armySource);
  if (!council) {
    state.toastMessage = '无法获取该战场信息。';
    return state;
  }
  // 开议仅记初始意图，战役性质由议事内所选作战方式在拍板时最终确定（野战=惩创，强攻/长围=征伐占地）
  council.purpose = purpose;
  state.warCouncil = council;
  state.toastMessage = (council.authority === 'palace'
    ? '御前定策已开，殿前司都指挥使听命，不受枢密封驳。'
    : `${council.shumishiLabel ?? '枢密使'}${council.shumishiName}已发文，作战议事开议。`) + ' 请于议事内择作战方式：野战惩创不占地，强攻或长围方可占地。';
  return state;
}

/**
 * 收复失地改走正常 campaign：为失守州府开作战议事
 * 复用选兵/封驳/中旨/跨季推进/军报全流程；胜利时由战役结算调用 recoverPrefecture 落地。
 * 旧「即时收复」动作保留兼容旧档与既有诊断。
 */
export function openRecoverWarCouncilAction(
  prevState: GameState,
  pfId: string,
  sourceDaoId?: DaoId,
  armySource: 'dao' | 'guard' = 'dao'
): GameState {
  const state = cloneState(prevState);
  const pf = state.prefectures[pfId];
  if (!pf?.occupiedBy) {
    state.toastMessage = '该州府并未失守。';
    return state;
  }
  const assess = assessRecoverPrefecture(state, pfId);
  if (!assess.canAttack || !assess.basePfId) {
    state.toastMessage = `${pf.name}四面皆敌，无可进兵之基，须先收复邻近州府。`;
    return state;
  }
  if (armySource !== 'guard' && !getShumiChief(state)) {
    state.toastMessage = '枢密院两使并缺，无人签发调兵文书；宣政殿军国急递已催请补授。';
    return state;
  }
  const zoneId = ensureRecoveryZone(state, pfId);
  if (!zoneId) {
    state.toastMessage = '无法建立该州府的收复战场。';
    return state;
  }
  if (state.campaigns.some((c) => c.zoneId === zoneId || c.prefectureId === pfId)) {
    state.toastMessage = `${pf.name}已有大军收复中，不必重复发兵。`;
    return state;
  }
  if (isWarVetoTargetLocked(state, zoneId)) {
    state.toastMessage = `本季${pf.name}收复之议已因枢密使封驳而收回成命，不得再议；可改议他处，或待来季。`;
    return state;
  }
  const fromDao = sourceDaoId ?? (state.prefectures[assess.basePfId]?.daoId as DaoId | undefined) ?? (pf.daoId as DaoId);
  const council = armySource === 'guard'
    ? buildImperialGuardCouncil(state, zoneId, fromDao)
    : buildWarCouncil(state, zoneId, fromDao, armySource);
  if (!council) {
    state.toastMessage = '无法获取该战场信息。';
    return state;
  }
  council.purpose = 'recover';
  council.prefectureId = pfId;
  state.warCouncil = council;
  state.toastMessage = council.authority === 'palace'
    ? `御前定策收复${pf.name}，殿前司都指挥使听命，不受枢密封驳。`
    : `枢密院开议收复${pf.name}，请择出兵规模。`;
  return state;
}

/** 关闭作战议事：若封驳后未发中旨而退议，本季锁定该目标，避免反复开议刷封驳概率。 */
export function closeWarCouncilAction(prevState: GameState): GameState {
  const state = cloneState(prevState);
  const council = state.warCouncil;
  if (council?.status === 'vetoed') lockWarVetoTarget(state, council.zoneId);
  state.warCouncil = null;
  return state;
}

export type WarScaleChoice = 'conservative' | 'normal' | 'allout' | 'custom';

/**
 * 作战议事拍板：玩家选择规模（含自定义人数）后下令。
 * 枢密使依派系/威望/好感判定是否封驳；封驳则进入 vetoed 态，玩家可选经内侍都知发中旨。
 */
export function decideWarCouncilAction(
  prevState: GameState,
  scaleId: WarScaleChoice,
  customTroops?: number,
  useEdict = false,
  includeSupervisor = true,
  siegeStrategy?: '强攻' | '长围'
): GameState {
  const state = cloneState(prevState);
  const council = state.warCouncil;
  if (!council || (council.status !== 'consulting' && council.status !== 'vetoed')) return state;
  // guard 议事即使没有 authority 字段，也按御前定策处理。
  const isPalaceCouncil = council.authority === 'palace' || council.armySource === 'guard';

  // 枢密院军权坐大——皇权-3、该派势焰+3。
  // 佥书甲：口径改为「同知（监督者）是否被枢密使/佥书武官集团同化」，三处判定共用 shumiFactionCollusion 单一真相源。
  // 禁军御前定策不经枢密院，不触发此军权坐大惩罚。
  if (!isPalaceCouncil) {
    const collusion = shumiFactionCollusion(state);
    if (collusion.colluded && collusion.faction) {
      state.imperialAuthority = clamp((state.imperialAuthority ?? 50) - 3, 0, 100);
      state.factions[collusion.faction].power = clamp(state.factions[collusion.faction].power + 3, 0, 100);
    }
  }

  let scale = council.scales.find((s) => s.id === scaleId) ?? council.scales[1];
  if (scaleId === 'custom' && customTroops && customTroops > 0) {
    const guard = council.armySource === 'guard' ? ensureImperialGuard(state) : undefined;
    const dao = state.daos[council.sourceDaoId];
    const cap = guard ? guard.troops : (dao?.troops ?? customTroops);
    const troops = Math.min(cap, Math.max(100, Math.round(customTroops / 100) * 100));
    scale = {
      ...scale,
      troops,
      silverCost: Math.round(troops * 0.26 * ECONOMY_SCALE),
      grainCost: Math.round(troops * 0.38 * ECONOMY_SCALE),
    };
    const idx = council.scales.findIndex((s) => s.isCustom);
    if (idx >= 0) council.scales[idx] = scale;
  }
  council.chosenScaleId = scaleId;
  council.chosenTroops = scale.troops;

  const rng = new SeededRng(state.rngSeed + state.turn * 31 + scale.troops);

  // 若尚未封驳，先做封驳判定（侍中不介入军事命令；只由枢密使封驳）。
  // 关键一致性：枢密使在便殿问策时明确主战（hawk）的，不得出尔反尔封驳
  // 只有问策持重（cautious）者才按威望/好感/规模掷骰封驳；中立或缺员不封驳。
  if (!isPalaceCouncil && council.status === 'consulting') {
    const shumiOpinion = council.opinions?.find((o) => o.role === 'shumishi');
    const shumiStance = shumiOpinion?.stance ?? 'cautious';
    // 封驳权范围：廷议「约束枢密封驳」后，唯倾巢/亲定大规模出征可封驳
    const scopeAllows = !state.shumishiVetoScopeLimited || scaleId === 'allout' || scaleId === 'custom';
    // 与 UI/注释对齐——唯枢密使明言持重方可能封驳，中立不封驳
    if (shumiStance === 'cautious' && scopeAllows) {
      const veto = shumishiWillVeto(state, rng, scaleId === 'custom' ? 'custom' : (scaleId as 'conservative' | 'normal' | 'allout'), shumiStance);
      if (veto) {
        council.status = 'vetoed';
        council.vetoedBy = council.shumishiName;
        council.vetoReason = buildShumishiVetoReason(state, scale, shumiStance);
        state.toastMessage = `${council.shumishiLabel ?? '枢密使'}${council.shumishiName}封驳军令。可收回成命，或经内侍都知径发中旨。`;
        state.rngSeed = rng.seed;
        return state;
      }
    }
  }

  // 若已封驳且玩家选择中旨：走内侍都知路径；禁军御前定策无枢密封驳，自然无中旨。
  const viaEdict = !isPalaceCouncil && council.status === 'vetoed';
  if (viaEdict && !useEdict) {
    state.toastMessage = '枢密使已封驳，请明示是否经内侍都知发中旨。';
    return state;
  }

  // 发兵前置校验先行：战场已在征、同源已另有大军、主帅或枢密缺员等一律先拦，绝不先扣银粮
  const councilLaunchBlock = campaignLaunchBlockReason(
    state, council.zoneId, council.sourceDaoId, council.armySource ?? 'dao',
  );
  if (councilLaunchBlock) {
    state.toastMessage = councilLaunchBlock;
    state.rngSeed = rng.seed;
    return state;
  }

  // 开拔军粮与开拔费同批预检：军粮实扣常平仓；若现银不足需折粮，须把折粮一并计入库存校验，避免扣一半
  const launchGrainCost = Math.max(0, Math.round(scale.grainCost ?? 0));
  const silverGap = Math.max(0, scale.silverCost - state.treasury);
  const neededGrain = launchGrainCost + silverGap * GRAIN_PER_SILVER;
  if (state.grain < neededGrain) {
    state.toastMessage = `开拔军粮不足（需粮 ${launchGrainCost.toLocaleString()} 石${silverGap > 0 ? '，另需折粮补足银两缺口' : ''}，常平仓现存 ${state.grain.toLocaleString()} 石）。`;
    state.rngSeed = rng.seed;
    return state;
  }
  // 银两校验
  if (!paySilver(state, scale.silverCost, `征讨${council.zoneName}开拔费`)) {
    state.toastMessage = `开拔费不足（需银 ${scale.silverCost.toLocaleString()} 两，可折粮但受单季上限）。`;
    state.rngSeed = rng.seed;
    return state;
  }
  // 银两与军粮齐备后，开拔军粮实扣常平仓（与军报台账同额，不再只记账不出库）
  if (launchGrainCost > 0) state.grain = Math.max(0, state.grain - launchGrainCost);
  if (viaEdict) {
    const edicted = issueWarEdict(state);
    Object.assign(state, edicted);
  }

  // 作战方式决定战役性质——野战为正即惩创（不占地），强攻/长围方为征伐（可占地）。
  // core 兜底：未宣战者强攻/长围一律降级为惩创，杜绝绕过 UI 的占地。收复战役（recover）不走此限。
  const battleZone = state.frontierZones[council.zoneId];
  const canOccupy = council.purpose === 'recover' || (!!battleZone && isFactionAtWar(state, battleZone.factionId));
  const effectivePurpose: 'punitive' | 'conquest' = siegeStrategy && canOccupy ? 'conquest' : 'punitive';
  const effectiveStrategy = canOccupy ? siegeStrategy : undefined;
  council.purpose = effectivePurpose;

  // 调用现有出征逻辑（读 warCouncil 的规模覆盖默认兵力）
  const launched = launchCampaign(state, council.zoneId, council.sourceDaoId, includeSupervisor, true, council.armySource ?? 'dao', effectivePurpose, effectiveStrategy);
  const cmp = launched.campaigns.find((c) => c.zoneId === council.zoneId);
  if (cmp) {
    // 中旨 + 边将谨慎：实际投入兵力打折（进入战力计算）
    const factor = viaEdict ? warEdictExecutionFactor(state) : 1;
    // 第 4 批：同知枢密院事核销兵籍——议事三档按核销成色微调实到之数
    // 玩家亲定人数（custom）不折、尊重圣断；不改银粮预扣与封驳判定，零 RNG 漂移。
    const auditRoll = scaleId === 'custom' ? 1 : shumiFushiAuditFactor(state).troopRoll;
    // 实到兵数恒不超过账面发兵数（审计成色上界曾使实到反超发兵，名实不符）。
    // 只封顶不兜底：核销折损仍照常生效（factor/auditRoll<1），仅截去 >1 的溢出部分。
    const actualTroops = Math.min(scale.troops, Math.round(scale.troops * factor * auditRoll / 100) * 100);
    cmp.committedTroops = actualTroops;
    // 议事已预扣银粮，回填军报台账（含粮饷），避免与每季补给重复
    if (cmp.warLedger) {
      cmp.warLedger.committedTroops = actualTroops;
      cmp.warLedger.silverSpent = scale.silverCost;
      cmp.warLedger.grainSpent = scale.grainCost;
    }
    cmp.viaEdict = viaEdict;
    if (viaEdict) {
      cmp.edictChiefId = council.shumishiOfficialId;
      cmp.edictChiefLabel = council.shumishiLabel;
    }
    // 围城两策：此前 siegeStrategy 从未写入，攻坚/长围分支恒不触发。
    // 以 effectiveStrategy 为准——未宣战已降级为野战，杜绝"惩创之名、占地之实"。
    if (effectiveStrategy) {
      cmp.siegeStrategy = effectiveStrategy;
      cmp.logs.push(`${isPalaceCouncil ? '御前' : '枢密院'}定攻取方略：${effectiveStrategy}${effectiveStrategy === '长围' ? '（缓攻城寨、以困守为上）' : '（亟攻拔栅、伤亡较众）'}。`);
    } else if (siegeStrategy && !canOccupy) {
      cmp.logs.push(`未宣战不得攻城占地，所择${siegeStrategy}已改为野战惩创。`);
    }
    if (viaEdict && factor < 1) {
      const neishiNote = neishiEdictDistortionFactor(state).note;
      cmp.logs.push(`【中旨趣战】帝越枢密使径命出征，前线将领观望，实到${actualTroops.toLocaleString()}人${neishiNote ? `；${neishiNote}` : ''}。`);
    }
    if (auditRoll < 1) {
      cmp.logs.push(`【军籍核销】同知枢密院事稽核不力，兵籍虚冒，实到${actualTroops.toLocaleString()}人。`);
    } else if (auditRoll > 1) {
      // 审计上等只把兵籍虚冒核清、实到不越过账面发兵数；若另有中旨折损仍以实到为准。
      cmp.logs.push(actualTroops >= scale.troops
        ? '【军籍核销】同知枢密院事核清虚冒，实到足额。'
        : `【军籍核销】同知枢密院事核清虚冒，实到${actualTroops.toLocaleString()}人。`);
    }
    cmp.logs.push(`${isPalaceCouncil ? '殿前司奉御前之命' : viaEdict ? '中旨越过枢密使' : '枢密院奉诏'}发兵${scale.troops.toLocaleString()}人征讨${council.zoneName}，开拔费银${scale.silverCost.toLocaleString()}两。`);
  }
  council.status = 'resolved';
  council.resolvedNote = isPalaceCouncil
    ? `御前亲命殿前司都指挥使统禁军出征${council.zoneName}。`
    : viaEdict
      ? `帝从内侍都知之议，径发中旨命将出征${council.zoneName}。`
      : `枢密使签发军令，发兵${council.zoneName}。`;
  launched.warCouncil = council;
  launched.toastMessage = council.resolvedNote;
  launched.rngSeed = rng.seed;
  return launched;
}

/** 枢密使封驳后，玩家选择"收回成命" */
export function withdrawWarCouncilAction(prevState: GameState): GameState {
  const state = cloneState(prevState);
  const council = state.warCouncil;
  if (!council || council.status !== 'vetoed') return state;
  council.status = 'resolved';
  council.resolvedNote = `帝从枢密使之议，收回成命，${council.zoneName}之征暂罢。`;
  // 未下中旨而收回成命，本季不得再议同一目标；换目标或下季不受限。
  lockWarVetoTarget(state, council.zoneId);
  state.toastMessage = `${council.resolvedNote}本季不得再议征讨${council.zoneName}。`;
  return state;
}

// 中旨执行系数（供 UI 展示边将谨慎度）

/**
 * 大朝会直断议题的专题廷议：殿最/灾赈/边备等非事件题通用。
 * 复用通用 buildCourtDebate 生成列席表态，但选项改为与大朝会圣断完全相同的
 * directChoices，避免"问灾赈、议加税"或"问考课、议它事"的错配。裁决走
 * resolveCourtDebateAction 的大朝会直断分支（与直接圣断共用 applyGrandCourtDirectChoice）。
 */
function buildGrandCourtDebate(state: GameState, court: import('../types/game').GrandCourt): import('../types/game').CourtDebate | null {
  const base = buildCourtDebate(state, 'general' as DebateTopic, court.decision.title, court.decision.detail, 0, court.decision.proposerOffice);
  if (!base) return null;
  const result: CourtDebate = {
    ...base,
    topic: court.decision.title,
    topicTitle: court.decision.title,
    proposal: court.decision.detail,
    proposerName: court.decision.proposerName,
    proposerOffice: court.decision.proposerOffice,
    choices: (court.decision.directChoices ?? []).map((c, i) => ({
      id: c.id, label: c.label, hint: c.hint,
      style: (i === 0 ? 'primary' : 'secondary') as 'primary' | 'secondary',
    })),
  };
  // 廷议甲：选项被大朝会直断题替换后，势头按最终选项重算（直断结算本身不打折）
  const title = court.decision.title;
  const key = /灾|赈|饥/.test(title) ? 'relieve' : /边|敌|战|备/.test(title) ? 'fortify' : /税|财|赋/.test(title) ? 'extra_tax' : 'general';
  const tags = topicBehaviorTags(key);
  initializeDebateMeta(state, result, result.choices.map(() => tags));
  return result;
}

/** 廷议甲：从已生成廷议反推各选项标签（拉拢翻档/结算共用，不消费 RNG） */
function tagsOfDebate(state: GameState, debate: CourtDebate): string[][] {
  if (debate.eventId) {
    const ev = getDebateEvent(debate.eventId);
    if (ev) return debate.choices.map((c) => choiceBehaviorTags(ev.choices.find((x) => x.id === c.id)?.effect));
  }
  if (debate.activeEventId) {
    const ev = getActiveDebateEvent(debate.activeEventId);
    if (ev) return debate.choices.map((c) => choiceBehaviorTags(ev.choices.find((x) => x.id === c.id)?.effect));
  }
  const topicKey = debate.id.startsWith('court_debate_') ? debate.id.slice('court_debate_'.length).split('_').pop() ?? 'general' : 'general';
  const tags = topicBehaviorTags(topicKey);
  return debate.choices.map(() => tags);
}

/** 宣政殿发起廷议：主管堂官上奏 → 列席官员按派系公开表态 */
export function openCourtDebateAction(
  prevState: GameState,
  topic: DebateTopic,
  topicTitle: string,
  proposal: string,
  requestedSilver: number,
  proposerOffice: string
): GameState {
  const state = cloneState(prevState);
  const debate = buildCourtDebate(state, topic, topicTitle, proposal, requestedSilver, proposerOffice);
  if (!debate) {
    state.toastMessage = '朝中无可用列席官员，廷议作罢。';
    return state;
  }
  state.courtDebate = debate;
  state.toastMessage = `${debate.proposerName}上奏，廷议开议。`;
  return state;
}

/**
 * 廷议甲：追问改为「拉拢翻档 + 动态私议」。
 * 旧档无 reshapeCount 时保持原行为（只解锁私议）；次数按进场势锁定，翻不动也有台词回应。
 */
export function questionDebateOfficialAction(prevState: GameState, officialId: string): GameState {
  const state = cloneState(prevState);
  const debate = state.courtDebate;
  if (!debate || debate.resolved) return state;
  if (!debate.questionedIds.includes(officialId)) debate.questionedIds.push(officialId);
  if (debate.reshapeCount !== undefined) {
    const res = tryReshapeSeat(state, debate, officialId, tagsOfDebate(state, debate));
    state.toastMessage = res.note;
    // 劝改其议：把定性回执写回席位，卡片正文持久显示（旧档无此字段不显示）
    const op = debate.debate.find((o) => o.officialId === officialId);
    if (op) op.reshapeNote = res.note;
  }
  return state;
}

/** 玩家在宣政殿主动发起廷议（每季一次，与随机廷议并存） */
export function conveneActiveDebateAction(
  prevState: GameState,
  eventId: string,
  target?: TuituiTarget,
  plan?: CourtDebate['taxPlan'],
  opts?: { exemptQuota?: boolean; strictEligibleOnly?: boolean },
): GameState {
  const state = cloneState(prevState);
  const res = conveneActiveDebate(state, eventId, target, plan, opts);
  state.toastMessage = res.note;
  return state;
}

/** 廷推/驳罢裁决：真实授官 + 原阙销账 + 调任原职另走荐举 */
function resolveNominationDebate(state: GameState, debate: CourtDebate, choiceId: string): string {
  const nom = debate.nomination;
  if (!nom) return '';
  const parsed = parseNominationChoice(choiceId);
  if (!parsed) return '';
  const bump = (fid: FactionId, delta: number) => {
    if (state.factions[fid]) state.factions[fid].favor = clamp(state.factions[fid].favor + delta, 0, 100);
  };

  if (parsed.mode === 'defer') {
    state.imperialAuthority = clamp((state.imperialAuthority ?? 50) + 1, 0, 100);
    return `廷议「${debate.topicTitle ?? debate.topic}」：${nom.officeLabel}暂缓补授，仍悬以待才。`;
  }

  const candidate = state.officials[parsed.candidateId];
  if (!candidate || candidate.status === 'dead') return `所择之人已不在仕籍，${nom.officeLabel}廷推未果。`;
  const previousOfficeId = candidate.officeId;
  const next = appointToOffice(state, nom.officeId, candidate.id, false, true, false, false);
  Object.assign(state, next);
  if (state.officials[candidate.id]?.officeId !== nom.officeId) {
    return `廷推所择之人未能授任：${state.toastMessage || '程限未合，须另择他人。'}`;
  }

  // 本阙销账；驳罢折结案；中枢奏请折同步移除该阙选项（补一职折仍留待续办其余）
  state.pendingVacancies = (state.pendingVacancies ?? []).filter((v) => v.officeId !== nom.officeId);
  pruneCentralNominationMemorial(state, nom.officeId);
  if (nom.sourceMemorialId) {
    const source = state.memorials.find((m) => m.id === nom.sourceMemorialId);
    if (source) {
      source.resolved = true;
      source.resolutionNote = `廷议驳罢原荐，改授${candidate.name}为${nom.officeLabel}。`;
    }
  }
  // 调任在任官：中央原阙 appointToOffice 已登记；府州/道级原阙在此补登记
  if (previousOfficeId && state.localOffices[previousOfficeId]) {
    state.localOffices[previousOfficeId].holderId = null;
    registerVacancy(state, previousOfficeId, 'transfer');
  }

  if (parsed.mode === 'pick') {
    bump('qingliu', 1);
    bump('shijia', 1);
    state.imperialAuthority = clamp((state.imperialAuthority ?? 50) + 1, 0, 100);
    return `廷推${nom.officeLabel}：从众议授${candidate.name}，朝论称允，吏部称善。`;
  }
  bump('imperial', 2);
  bump('qingliu', -1);
  state.imperialAuthority = clamp((state.imperialAuthority ?? 50) + 2, 0, 100);
  return `廷推${nom.officeLabel}：帝不从众推，特简${candidate.name}，皇权伸张，朝臣侧目。${previousOfficeId ? '其原职另下荐举。' : ''}`;
}

/**
 * 逆势强推的收尾（皇权闭环）：
 * - 取消原无条件 +2，改为按执行前后国家实绩分档回补皇权（有成 +5 / 小成 +2 / 平妥 0 / 失当 −3）。
 * - 封驳仍照扣 authorityCost（强推代价），两者叠加后即为净额。
 * - 三项调用点都传裁决前快照 before；旧档/无快照兜底为中性。
 */
function applyStrongPushAftermath(
  state: GameState,
  note: string,
  veto: { fired: boolean; note: string; authorityCost: number },
  band: 'with' | 'even' | 'against',
  before?: ReturnType<typeof snapshotAuthorityMetrics>,
): string {
  if (band === 'against' && before) {
    if (veto.authorityCost > 0) {
      state.imperialAuthority = clamp((state.imperialAuthority ?? 50) - veto.authorityCost, 0, 100);
    }
    const outcome = judgeAuthorityOutcome(before, snapshotAuthorityMetrics(state));
    applyAuthorityOutcome(state, outcome);
    return `${veto.note ? `${note} ${veto.note}` : note} ${authorityOutcomeNote(outcome)}`;
  }
  if (band === 'against') {
    // 无快照兜底：保留原封驳扣减，不再无条件 +2
    if (veto.authorityCost > 0) {
      state.imperialAuthority = clamp((state.imperialAuthority ?? 50) - veto.authorityCost, 0, 100);
    }
  }
  return veto.note ? `${note} ${veto.note}` : note;
}

/** 通用廷议好感改走席位立场单一真相源，折半向零取整；暂缓则反转立场方向。 */
function applyGenericDebateFavor(state: GameState, debate: CourtDebate, isDefer: boolean): void {
  for (const op of debate.debate ?? []) {
    const delta = debateFavorDelta(debate, op.officialId, isDefer);
    if (!delta) continue;
    const faction = state.factions[delta.faction];
    if (!faction) continue;
    const half = Math.trunc(delta.delta / 2);
    if (half === 0) continue;
    faction.favor = clamp(faction.favor + half, 0, 100);
  }
}

/** 廷议拍板：照原议 / 折中减半 / 暂缓不行 */
export function resolveCourtDebateAction(prevState: GameState, choiceId: string, inline = false): GameState {
  const state = inline ? prevState : cloneState(prevState);
  const debate = state.courtDebate;
  if (!debate || debate.resolved) return state;
  // 皇权闭环：裁决前记录国家实绩快照，供逆势强推按结果回补皇权（不纳入皇权自身，避免循环判定）
  const authorityBefore = snapshotAuthorityMetrics(state);

  // 廷议甲：势头取生成时锁定值（旧档按势均）；廷推与大朝会直断题不打折、不触发封驳
  const idx = Math.max(0, debate.choices.findIndex((c) => c.id === choiceId));
  const band = debate.choiceMomentum ? bandOfDebate(debate, Math.min(idx, debate.choiceMomentum.length - 1)) : 'even';
  const gainScale = band === 'against' ? 0.7 : 1;
  // 惰性求值：拨款不足等早退分支不得先吃封驳代价
  let vetoCache: { fired: boolean; note: string; authorityCost: number } | null = null;
  const getVeto = () => {
    if (!vetoCache) {
      vetoCache = band === 'against' && !debate.nomination && debate.fromGrandCourtYear === undefined
        ? resolveStrongPushVeto(state, debate)
        : { fired: false, note: '', authorityCost: 0 };
    }
    return vetoCache;
  };

  // 廷推补缺 / 驳罢举荐：动态选项走真实任命链，不进通用效果表
  if (debate.nomination) {
    let note = resolveNominationDebate(state, debate, choiceId);
    if (note) {
      // 人事任命逆势强推保留仪式性门下异议记录，但绝不阻却已经生效的任命。
      const ceremonial = resolveNominationCeremonialVeto(state, debate, band);
      if (ceremonial.fired) note = `${note} ${ceremonial.note}`;
      const current = state.courtDebate;
      if (current) {
        current.resolved = true;
        current.resolutionNote = note;
      }
      addChronicle(state, '人事', `廷议「${debate.topicTitle ?? debate.topic}」：${note}`, true);
      state.toastMessage = note;
      calculateAllFactionPowers(state);
    }
    const next = (state.pendingDebates ?? []).shift();
    if (next) state.courtDebate = next;
    return state;
  }

  // 主动廷议分支：18 篇独立结算（通用效果 + 席位表态 + 六标签 + 税务动作）
  if (debate.activeEventId) {
    const note = applyStrongPushAftermath(state, resolveActiveDebate(state, debate, choiceId, gainScale, band !== 'against'), getVeto(), band, authorityBefore);
    if (note) {
      debate.resolutionNote = note;
      addChronicle(state, '政事', `廷议「${debate.topicTitle ?? debate.topic}」：${note}`, true);
      state.toastMessage = note;
      calculateAllFactionPowers(state);
    }
    // 裁决后从待议队列取下件（特召廷议排队时不覆盖常朝廷议，此处为正常续议路径）
    const next = (state.pendingDebates ?? []).shift();
    if (next) state.courtDebate = next;
    return state;
  }

  const rng = new SeededRng(state.rngSeed + state.turn * 13);

  // 一件裁决后，从本季待议队列取下件候场（无则清空当前为已决态）
  const advanceQueue = () => {
    const next = (state.pendingDebates ?? []).shift();
    if (next) state.courtDebate = next;
    state.pendingDebates = state.pendingDebates ?? [];
  };

  // 大朝会直断题廷议：殿最/灾赈/边备等与直接圣断共用同一结算入口
  // 保证"发起廷议问众臣"后所选选项与所问议题一致、效果同源；殿最同时写三年窗口。
  if (debate.fromGrandCourtYear !== undefined && !debate.eventId && state.grandCourt?.year === debate.fromGrandCourtYear) {
    const court = state.grandCourt;
    if (court && !court.resolved && (court.decision.directChoices ?? []).some((c) => c.id === choiceId)) {
      const { note } = applyGrandCourtDirectChoice(state, court, choiceId);
      court.resolved = true;
      court.resolutionNote = `殿廷议决「${court.decision.title}」：${note}`;
      state.grandCourtYears = [...(state.grandCourtYears ?? []), court.year];
      addChronicle(state, '政事', `大朝会「${court.decision.title}」经廷议定夺：${note}`, true);
      state.toastMessage = note;
    }
    debate.resolved = true;
    debate.resolutionNote = debate.resolutionNote ?? '廷议之议已定，着所司施行。';
    advanceQueue();
    return state;
  }

  // 事件型廷议：按事件效果表结算（中等力度），派系按实际表态增减
  if (debate.eventId) {
    const event = getDebateEvent(debate.eventId);
    if (event) {
      const targetDaos = resolveEventTargetDaos(state, event);
      const note = applyStrongPushAftermath(state, applyDebateEventEffect(state, event, choiceId, targetDaos, gainScale).note, getVeto(), band, authorityBefore);
      applyStanceFavor(state, event, choiceId, debate);
      debate.resolved = true;
      debate.resolutionNote = note;
      // 顺议保底 +1 仅顺议给；逆势强推改由 applyStrongPushAftermath 按结果回补，避免双拿
      if (band !== 'against') state.imperialAuthority = clamp((state.imperialAuthority ?? 50) + 1, 0, 100);
      state.rngSeed = rng.seed;
      recordDebateChronicle(state, `廷议「${debate.topicTitle ?? debate.topic}」：${note}`);
      state.toastMessage = note;
      if (state.grandCourt && !state.grandCourt.resolved && debate.fromGrandCourtYear === state.grandCourt.year) {
        state.grandCourt.resolved = true;
        state.grandCourt.resolutionNote = `大朝会待定夺事经廷议裁决：${note}`;
        state.grandCourtYears = [...(state.grandCourtYears ?? []), state.grandCourt.year];
      }
      advanceQueue();
      return state;
    }
  }

  const requested = debate.requestedSilver;
  if (choiceId === 'approve_full') {
    if (requested > 0 && !paySilver(state, requested, `廷议「${debate.topic}」`)) {
      state.toastMessage = `国库不足以拨付全款（需银 ${requested.toLocaleString()} 两）。`;
      return state;
    }
    debate.resolutionNote = `帝从众议，照${debate.proposerName}原议施行${debate.topic}。`;
    applyGenericDebateFavor(state, debate, false);
  } else if (choiceId === 'approve_reduced') {
    const half = Math.round(requested / 2);
    if (half > 0 && !paySilver(state, half, `廷议「${debate.topic}」折中`)) {
      state.toastMessage = `国库不足以拨付折中款（需银 ${half.toLocaleString()} 两）。`;
      return state;
    }
    debate.resolutionNote = `帝采折中之议，减半拨付、责成所司立限奏效。`;
    applyGenericDebateFavor(state, debate, false);
  } else {
    debate.resolutionNote = `帝从异议，暂缓${debate.topic}，留待后议。`;
    applyGenericDebateFavor(state, debate, true);
  }
  debate.resolved = true;
  debate.resolutionNote = applyStrongPushAftermath(state, debate.resolutionNote, getVeto(), band, authorityBefore);
  // 顺议保底 +2 仅顺议给；逆势强推改由 applyStrongPushAftermath 按结果回补，避免双拿
  if (band !== 'against') state.imperialAuthority = clamp((state.imperialAuthority ?? 50) + 2, 0, 100);
  addChronicle(state, '政事', debate.resolutionNote, true);
  state.rngSeed = rng.seed;
  state.toastMessage = debate.resolutionNote;
  // 若此廷议由大朝会待定夺事发起，裁决即视为大朝会已结案
  if (state.grandCourt && !state.grandCourt.resolved && debate.fromGrandCourtYear === state.grandCourt.year) {
    state.grandCourt.resolved = true;
    state.grandCourt.resolutionNote = `大朝会待定夺事经廷议裁决：${debate.resolutionNote}`;
    state.grandCourtYears = [...(state.grandCourtYears ?? []), state.grandCourt.year];
  }
  advanceQueue();
  return state;
}

// ===== 朝仪系统对外入口=====

/** 大朝会朝班公问：每人每场一题、整场最多六问；只记录已问，不改数值不写卷宗不消费 RNG */
export function askGrandCourtAction(
  prevState: GameState,
  key: string,
  questionId: CourtQuestionId = 'decision',
): GameState {
  const state = cloneState(prevState);
  const court = state.grandCourt;
  if (!court || court.resolved) return state;
  // 旧档回退：无 courtQa 时沿用原 opinions 单题逻辑
  if (!court.courtQa) {
    if (!court.opinions?.[key]) return state;
    if (!court.askedIds) court.askedIds = [];
    if (!court.askedIds.includes(key)) court.askedIds.push(key);
    return state;
  }
  const qaKey = `${key}:${questionId}`;
  if (!court.courtQa[qaKey]) return state;
  const asked = court.askedIds ?? [];
  if (asked.length >= 6) return state;
  if (asked.some((id) => id === key || id.startsWith(`${key}:`))) return state;
  if (!court.askedIds) court.askedIds = [];
  court.askedIds.push(qaKey);
  return state;
}

/** 年末大朝会裁决：直接决定某事项，或发起廷议 */
/**
 * 国是大议裁决：只处理大朝会内的独立区块
 * 不写 court.resolved，待定夺事仍按原流程强制圣断。
 */
export function resolveNationalPolicyAction(
  prevState: GameState,
  choice: NationalPolicyId | null,
): GameState {
  const state = cloneState(prevState);
  if (!P2_FLAGS.nationalPolicy) return state;
  const court = state.grandCourt;
  if (!court?.nationalDebate || court.nationalDebate.resolved) return state;
  const result = applyNationalPolicyChoice(state, choice);
  court.nationalDebate.resolved = true;
  court.nationalDebate.choiceId = choice;
  court.nationalDebate.note = result.note;
  addChronicle(state, '政事', `国是大议：${result.note}`, true);
  state.toastMessage = result.note;
  return state;
}

/**
 * 大朝会待定夺事的直接效果：直接圣断与「发起廷议」裁决共用同一入口
 * 保证廷议选项与实际效果完全同源（杜绝"问考课、议它事"）；事件题仍走事件效果表。
 * 殿最裁决同时写入三年生效窗口，仅覆盖下一次三载考课。
 */
function applyGrandCourtDirectChoice(state: GameState, court: import('../types/game').GrandCourt, id: string): { note: string; morale: number; authority: number } {
  const choice = court.decision.directChoices.find((c) => c.id === id);
  const label = choice?.label ?? '圣断';
  let note = `大朝会定夺「${court.decision.title}」：${label}。`;
  let morale = 0;
  let authority = 2;
  if (id === 'relief_full' || id === 'relief_part') {
    // 与急递折/勘灾折/司农寺卿共用统一赈济口径：按灾级基数取足额或减半，不再写死大灾金额。
    const full = id === 'relief_full';
    const daoId = (court.decision.daoId ?? '') as DaoId;
    const dao = state.daos[daoId];
    const relief = reliefCostFor(severityOf(dao ?? {}), full ? 1 : 0.5);
    const silver = relief.silver;
    const grain = relief.grain;
    const ok = dao?.disaster && !dao.disasterRelieved
      ? relieveDisaster(state, daoId, { silver, grain, morale: relief.morale })
      : (state.treasury >= silver && state.grain >= grain
        ? (state.treasury -= silver, state.grain -= grain, true) : false);
    morale = ok ? (full ? 6 : 2) : -3;
    note += ok
      ? `${full ? '足额拨赈' : '酌量减赈'}，${dao?.name ?? '该道'}民得安辑。`
      : '库储不足，赈济未行，民有怨色。';
  }
  else if (id === 'relief_defer') { morale = -5; note += '令本道自救，民有怨色。'; }
  else if (id === 'war_prep') {
    chargeTreasury(state, 70000); authority += 1; note += '增兵缮城，边防益固。';
    noteJuannaEarmark(state, 'war');
  }
  else if (id === 'market') { morale = 2; note += '开互市羁縻，边情稍缓。'; }
  else if (id === 'hold') { note += '按兵不动。'; }
  else if (id === 'strict' || id === 'lenient' || id === 'maintain') {
    // policy 仅在 [state.turn, lastAppraisalTurn + 12] 生效，恰好覆盖下一次三载考课
    state.appraisalStrictness = id;
    state.appraisalStrictnessStartTurn = state.turn;
    state.appraisalStrictnessUntilTurn = state.lastAppraisalTurn + 12;
    if (id === 'strict') { authority += 2; note += '严考课，吏治一肃，臣下侧目；下一三载考课上下档从严。'; }
    else if (id === 'lenient') { authority -= 1; note += '从宽殿最，群臣安；下一三载考课上下档从宽。'; }
    else { note += '仍旧贯，考课阈值如故。'; }
  }
  else { note += choice ? '所司奉行。' : '圣断允行。'; }
  return { note, morale, authority };
}

export function resolveGrandCourtAction(prevState: GameState, choiceId: string, inline = false): GameState {
  const state = inline ? prevState : cloneState(prevState);
  const court = state.grandCourt;
  if (!court || court.resolved) return state;
  const rng = new SeededRng(state.rngSeed + state.year * 7);

  // 来自事件池的待定夺事：直接裁决按事件效果表结算
  if (court.eventId && choiceId !== 'debate_it') {
    const event = getDebateEvent(court.eventId);
    if (event && event.choices.some((c) => c.id === choiceId)) {
      const targetDaos = resolveEventTargetDaos(state, event);
      const { note } = applyDebateEventEffect(state, event, choiceId, targetDaos);
      applyStanceFavor(state, event, choiceId);
      court.resolved = true;
      court.resolutionNote = note;
      state.grandCourtYears = [...(state.grandCourtYears ?? []), court.year];
      recordDebateChronicle(state, `大朝会定夺「${court.decision.title}」：${note}`);
      state.rngSeed = rng.seed;
      state.toastMessage = note;
      return state;
    }
  }

  const applyOutcome = (note: string, moraleDelta: number, authorityDelta: number) => {
    court.resolved = true;
    court.resolutionNote = note;
    state.nationalMorale = clamp(state.nationalMorale + moraleDelta, 0, 100);
    state.imperialAuthority = clamp((state.imperialAuthority ?? 50) + authorityDelta, 0, 100);
    state.grandCourtYears = [...(state.grandCourtYears ?? []), court.year];
    addChronicle(state, '政事', `大朝会：${note}`, true);
    state.rngSeed = rng.seed;
    state.toastMessage = note;
  };

  const id = choiceId;
  if (id === 'debate_it') {
    // 发起廷议：把大朝会待定夺事原样转成一个廷议，选项与议题必须与所问一致。
    // 事件题走事件效果表；殿最/灾赈/边备等直断题沿用大朝会 directChoices，杜绝错配。
    const source = court.decision.agendaSource;
    const event = court.eventId ? getDebateEvent(court.eventId) : undefined;
    let debate: import('../types/game').CourtDebate | null;
    if (!court.eventId && (court.decision.directChoices ?? []).length > 0) {
      debate = buildGrandCourtDebate(state, court);
    } else if (event) {
      debate = buildEventDebate(state, event);
    } else {
      debate = buildCourtDebate(state, 'general' as DebateTopic, court.decision.title, court.decision.detail, 0, court.decision.proposerOffice);
    }
    if (debate) {
      debate.fromGrandCourtYear = court.year;
      debate.grandCourtAgendaSource = source;
      state.courtDebate = debate;
      state.toastMessage = `大朝会待定夺事「${court.decision.title}」已付廷议。`;
    } else {
      state.toastMessage = '朝中无可用列席官员，廷议作罢，请径行圣断。';
    }
    return state;
  }

  const { note, morale, authority } = applyGrandCourtDirectChoice(state, court, id);
  applyOutcome(note, morale, authority);
  return state;
}

/** 宣召面圣：本季降旨、下季进京（薄封装，供 UI 调用） */
export function orderAudienceAction2(prevState: GameState, payload: {
  stableKey: string; name: string; officeLabel: string; daoId: DaoId; daoName: string;
  countyType?: '县' | '寨' | '堡';
}): GameState {
  const state = cloneState(prevState);
  return orderAudienceAction(state, payload.stableKey, payload.name, payload.officeLabel, payload.daoId, payload.daoName, payload.countyType);
}

/** 太监报喜赐名：钦定三名之一，录入玉牒、出队（供 NamingPopup 调用） */
export function chooseRoyalNameAction(prevState: GameState, royalId: string, chosenName: string): GameState {
  const state = cloneState(prevState);
  const entry = state.pendingRoyalNaming?.find((p) => p.id === royalId);
  if (!entry || !entry.candidates.includes(chosenName)) return state;
  applyRoyalName(state, royalId, chosenName);
  addChronicle(state, '宗室', `帝为新生${entry.relation}赐名「${chosenName}」，宗正寺录入玉牒，昭告崇元庙。`, true);
  state.toastMessage = `已赐名「${chosenName}」，录入玉牒。`;
  return state;
}
