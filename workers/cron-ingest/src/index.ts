import { triggerConvergenceRecording } from "./convergenceRecorder";
import type { IngestEnv } from "./env";
import { extractNewsWarmDetail, newsWarmUrls } from "./newsWarm";
import {
  getAisVesselPositions,
  getAisZoneFlowCounts,
  getFirmsMapKey,
  insertAisZoneCrossings,
  insertUiEvent,
  pruneOldRows,
  readAdsbAircraft,
  readAisVessels,
  readFirmsFires,
  readGdeltPoints,
  readIntVar,
  readTelegramAlerts,
  readTelegramVideos,
  recordIngestRun,
  upsertAdsbAircraft,
  upsertAisVessels,
  upsertFirmsFires,
  upsertGdeltPoints,
  upsertTelegramAlerts,
} from "./db";
import { fetchAisVessels } from "./ais";
import { spreadByGrid } from "./aisSpread";
import { buildAisZoneCrossings } from "./aisZones";
import { adsbMaxAgeMinutes, fetchAdsbAircraft } from "./adsb";
import { runAdsbMilRapid } from "./adsbMilRapid";
import {
  extractAdsbRunDiagnostics,
  normalizeIngestedAt,
  sanitizeErrorMessage,
  summarizeAdsbByMode,
  type AdsbModeDiag,
} from "./adsbDiagnostics";
import { fetchFirmsForTheaters } from "./firms";
import { fetchGdeltTensionPoints } from "./gdeltExport";
import { fetchTelegramAlerts } from "./telegram";
import { readBriefingStats, upsertBriefingPeriodStats } from "./briefingStats";
import { readDailyRanks, readWorldTension, upsertDailyRanks } from "./dailyRanks";
import { detectAndRecordConvergence } from "./convergence";
import { backfillOutcomes, ingestMarketDaily } from "./marketResponse";
import { recordHeartbeat } from "./pipelineHealth";
import { curateLivingTaiwan } from "./livingTaiwan";
import { fetchAndUpsertAirRaids } from "./airRaidIngest";
import { fetchAndUpsertUkmto } from "./ukmto";
import { runStrikeSnapshots } from "./strikeSnapshot";
import { runSeaWeatherNow } from "./seaWeatherNow";
import { runStrikeNames } from "./strikeNames";
import { fetchAndReplaceNavarea } from "./navarea";
import { fetchAndUpsertWarRisk } from "./warRisk";
import { fetchAndUpsertOfficialDocs } from "./officialDocsIngest";
import { fetchAndUpsertMarineWeather } from "./marineWeather";
import { videoCaption } from "../../../src/lib/telegramVideo";
import { EMAIL_DIGEST_CRON, handleEmailRequest, runDailyEmailDigest } from "./emailSub";
import {
  DEEP_REPORT_CRON,
  handleDeepReportRequest,
  runDeepReportCron,
} from "./emailDeepReportCron";
import { fetchAndUpsertReferenceMonitor } from "./referenceMonitor";
import { fetchAndUpsertMilitaryExercises } from "./exerciseIngest";
import { maybeLightBaselineBackfill, runBaselineBackfill } from "./baselineBackfill";
import { snapshotSignalBaselines } from "./signalBaselineSnapshot";
import { runBaselineRollup } from "./baselineRollup";
import {
  broadcastPush,
  deletePushSubscription,
  upsertNativePushToken,
  upsertPushSubscription,
} from "./push";
import {
  isNativePushPlatform,
  isValidFcmToken,
  normalizePushLang,
} from "../../../src/lib/native/pushToken";
import { dispatchSitrepDigestPush } from "./sitrepPush";
import {
  disableConditionalAlerts,
  listConditionalAlerts,
  renderConditionalUnsubscribePage,
  runConditionalAlerts,
  subscribeConditionalAlert,
  unsubscribeConditionalAlert,
  type ConditionalUnsubscribeResult,
} from "./conditionalAlerts";
import { listFlashStars, removeFlashStar, runStarAlerts, subscribeFlashStar } from "./starAlerts";
import {
  runRetroactiveFollowups,
  syncRetroactiveFollowups,
} from "./retroactiveFollowups";
import { readLeadTimeRecord } from "./leadTimeRecord";
import { unavailableLeadTimeRecord } from "../../../src/lib/leadTimeRecord";
import {
  appendAisHistory,
  appendMilAdsbHistory,
  pruneTrackHistory,
  trackHistoryRetentionDays,
} from "./trackHistory";
import { refreshUsCarriers } from "./usCarriers";
import { runDroneWarIngest } from "./droneWarIngest";
import { issueCollectUrl } from "./issueCollect";
import { verifyWorkerSecret } from "./secretThrottle";

export type { IngestEnv };

type WarmResult = { ok: boolean; status: number; detail?: string };

type IngestResult = {
  ok: boolean;
  startedAt: string;
  finishedAt: string;
  firmsCount: number;
  gdeltCount: number;
  telegramCount: number;
  aisCount: number;
  adsbCount: number;
  newsWarm?: WarmResult;
  videoNewsWarm?: WarmResult;
  aisWarm?: WarmResult;
  adsbWarm?: WarmResult;
  tunnelsWarm?: WarmResult;
  disputeHatchWarm?: WarmResult;
  ukraineHatchWarm?: WarmResult;
  shipMovementsWarm?: WarmResult;
  usCarriersWarm?: WarmResult;
  navalPositionsWarm?: WarmResult;
  deepstateOccupiedWarm?: WarmResult;
  liveuamapWarm?: WarmResult;
  newfeedsWarm?: WarmResult;
  firmsErrors: string[];
  gdeltErrors: string[];
  telegramErrors: string[];
  aisErrors: string[];
  adsbErrors: string[];
  pruned?: {
    firmsDeleted: number;
    gdeltDeleted: number;
    newsSnapshotsDeleted?: number;
    newsItemsDeleted?: number;
    aisDeleted?: number;
    adsbDeleted?: number;
    telegramDeleted?: number;
    airRaidDeleted?: number;
    signalDailyDeleted?: number;
    cutoff: string;
  };
  airRaid?: {
    count: number;
    tzevaCount: number;
    neptunCount: number;
    sampleCount?: number;
    intervalTouched?: number;
    geoRestricted: boolean;
    errors: string[];
  } | null;
  baselineBackfill?: {
    ran: boolean;
    rowsUpserted?: number;
    errors?: string[];
  } | null;
  droneWar?: {
    ok: boolean;
    seeded: boolean;
    days: number;
    hours: number;
    errors: string[];
    reason?: string;
  } | null;
  briefingStats?: {
    dailyKey: string;
    weeklyKey: string;
    monthlyKey: string;
  } | null;
  dailyRanks?: {
    rankDate: string;
    theaterCount: number;
    chokepointCount: number;
    worldTension: number;
  } | null;
  sitrepPush?: {
    skipped: boolean;
    reason?: string;
    rankDate?: string;
    eventCount?: number;
    koSent?: number;
    enSent?: number;
  } | null;
  livingTaiwan?: {
    conflictId: string;
    entryDate: string;
    upserted: number;
    skipped: boolean;
    reason?: string;
  } | null;
  ukmto?: {
    count: number;
    fetched: number;
    errors: string[];
    skipped: boolean;
  } | null;
  navarea?: {
    count: number;
    fetched: number;
    errors: string[];
    skipped: boolean;
  } | null;
  referenceMonitor?: {
    count: number;
    fetched: number;
    csis: number;
    nti: number;
    crink: number;
    ntiPath: string;
    errors: string[];
    skipped: boolean;
  } | null;
  militaryExercises?: {
    count: number;
    fromNavarea: number;
    fromNews: number;
    errors: string[];
    skipped: boolean;
  } | null;
  error: string | null;
};

async function warmEndpoint(
  url: string | undefined,
  env: IngestEnv,
  label: string,
  timeoutMs?: number,
): Promise<WarmResult | undefined> {
  const warmUrl = url?.trim();
  if (!warmUrl) return undefined;
  try {
    const headers: Record<string, string> = { Accept: "application/json" };
    const secret = env.INGEST_CRON_SECRET?.trim();
    if (secret) headers.Authorization = `Bearer ${secret}`;
    const res = await fetch(warmUrl, {
      method: "POST",
      headers,
      ...(timeoutMs ? { signal: AbortSignal.timeout(timeoutMs) } : {}),
    });
    const text = await res.text();
    return {
      ok: res.ok,
      status: res.status,
      detail: text.slice(0, 400),
    };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      detail: error instanceof Error ? error.message : `${label} warm failed`,
    };
  }
}

/** 판 하나 빌드가 이보다 오래 걸리면 끊고 다음 판으로 — 한 판이 매달려 나머지가 밀리지 않게 */
const NEWS_WARM_TIMEOUT_MS = 170_000;

/**
 * 뉴스 데우기 — 판마다 따로 부른다. 예전에는 한 요청이 여덟 판을 다 빌드해, 기본 판 빌드(1~2분)가
 * 요청 한도에 잘리면 D1 기본 판 사본이 2026-12-22 밤 뒤로 바뀌지 않았다(2026-12-23 진단:
 * 패키지 판은 쓰기 ok, 기본 판은 too_old). 판마다 요청을 나누면 판마다 한도를 따로 쓴다. 두 판씩 함께 돈다.
 */
async function warmNewsByPack(raw: string | undefined, env: IngestEnv): Promise<WarmResult | undefined> {
  const urls = newsWarmUrls(raw);
  if (urls.length === 0) return undefined;
  if (urls.length === 1) return warmEndpoint(urls[0], env, "news");
  const results: Array<{ url: string; result: WarmResult | undefined; retried?: boolean }> = [];
  let cursor = 0;
  async function worker() {
    while (cursor < urls.length) {
      const url = urls[cursor++]!;
      results.push({ url, result: await warmEndpoint(url, env, "news", NEWS_WARM_TIMEOUT_MS) });
    }
  }
  await Promise.all([worker(), worker()]);
  // 38차 점검: 12/29 16:18 UTC부터 기본 판 말고는 사본이 안 바뀌었다. 실패한 판은 한 번 더, 하나씩 다시 부른다
  for (const r of results) {
    if (r.result?.ok) continue;
    const again = await warmEndpoint(r.url, env, "news", NEWS_WARM_TIMEOUT_MS);
    if (again) {
      r.result = again;
      r.retried = true;
    }
  }
  const failed = results.filter((r) => !r.result?.ok);
  const label = (u: string) => {
    const q = new URL(u).searchParams;
    return `${q.get("packages")}:${q.get("lang")}`;
  };
  return {
    ok: failed.length === 0,
    status: failed[0]?.result?.status ?? 200,
    detail: results
      .map(
        (r) =>
          `${label(r.url)}=${r.result?.ok ? "ok" : (r.result?.status ?? "fail")}${r.retried ? "(retry)" : ""}` +
          // 실패 사유 앞부분 — /latest에서 원인(시간 초과·1102·401 등)을 볼 수 있게
          (r.result?.ok ? "" : `[${(r.result?.detail ?? "").replace(/\s+/g, " ").slice(0, 60)}]`),
      )
      .join(" ")
      .slice(0, 400),
  };
}

/** wrangler.ingest.toml 의 빠른 크론 표현식과 같아야 한다 */
const FAST_ALERT_CRON = "*/5 * * * *";

/**
 * 시간에 민감한 경보만 5분 간격으로: UKMTO 피습·나포, liveuamap 속보 동기화, 이란·중동 공격 소식.
 * 각 소스는 자체 최소 간격(UKMTO 5분, liveuamap 슬롯별 한도)으로 스스로 스로틀한다.
 * 전체 수집(runIngest)은 AIS WebSocket·FIRMS·GDELT 때문에 ~90초가 걸려 이 주기로 돌리지 않는다.
 */
async function runFastAlerts(env: IngestEnv): Promise<void> {
  const out: string[] = [];
  try {
    const mil = await runAdsbMilRapid(env);
    if (mil.called) out.push(`adsbMil=${mil.count} month=${mil.monthCalls}`);
    if (mil.error) out.push(`adsbMilErr=${mil.error}`);
  } catch (error) {
    out.push(`adsbMilErr=${error instanceof Error ? error.message : "failed"}`);
  }
  try {
    const uk = await fetchAndUpsertUkmto(env);
    out.push(`ukmto=${uk.skipped ? "skip" : uk.count}`);
    if (uk.errors.length > 0) out.push(`ukmtoErr=${uk.errors[0]}`);
  } catch (error) {
    out.push(`ukmtoErr=${error instanceof Error ? error.message : "failed"}`);
  }
  try {
    const snap = await runStrikeSnapshots(env);
    if (snap.snapshots + snap.shared + snap.histories > 0) {
      out.push(`strikeSnap=${snap.snapshots}+${snap.shared}shared hist=${snap.histories} credits=${snap.credits}`);
    }
    if (snap.errors.length > 0) out.push(`strikeSnapErr=${snap.errors[0]}`);
  } catch (error) {
    out.push(`strikeSnapErr=${error instanceof Error ? error.message : "failed"}`);
  }
  try {
    const names = await runStrikeNames(env);
    if (names.searched + names.verified + names.rejected > 0) {
      out.push(`strikeNames=search${names.searched} claims${names.claims} ok${names.verified} no${names.rejected} credits=${names.credits}`);
    }
    if (names.errors.length > 0) out.push(`strikeNamesErr=${names.errors[0]}`);
  } catch (error) {
    out.push(`strikeNamesErr=${error instanceof Error ? error.message : "failed"}`);
  }
  try {
    const wx = await runSeaWeatherNow(env);
    if (wx.fetched + wx.failed > 0) out.push(`seaWx=ok${wx.fetched} fail${wx.failed} credits=${wx.credits}`);
    if (wx.errors.length > 0) out.push(`seaWxErr=${wx.errors[0]}`);
  } catch (error) {
    out.push(`seaWxErr=${error instanceof Error ? error.message : "failed"}`);
  }
  const live = await warmEndpoint(env.LIVEUAMAP_SYNC_URL, env, "liveuamap");
  if (live) out.push(`liveuamap=${live.ok ? "ok" : "fail"}`);
  const feeds = await warmEndpoint(env.NEWFEEDS_SYNC_URL, env, "newfeeds-iran");
  if (feeds) out.push(`newfeeds=${feeds.ok ? "ok" : "fail"}`);
  try {
    // 창을 닫아도 울리는 교차 조건 경보 — 활성 구독이 없으면 D1 한 번 읽고 끝난다
    const cond = await runConditionalAlerts(env);
    if (cond.evaluated > 0 || cond.failed > 0 || cond.disabled > 0 || cond.skipped) {
      out.push(
        `condAlerts=eval${cond.evaluated} trig${cond.triggered} push${cond.pushSent} mail${cond.emailSent} fail${cond.failed}` +
          (cond.disabled > 0 ? ` off${cond.disabled}` : "") +
          (cond.skipped ? ` skip=${cond.skipped}` : ""),
      );
    }
  } catch (error) {
    out.push(`condAlertsErr=${error instanceof Error ? error.message : "failed"}`);
  }
  try {
    // 원인 미상 선행신호 → 후속 속보 교차확인 — 창을 닫아 둔 유저에게 웹 푸시로 한 통
    const retro = await runRetroactiveFollowups(env);
    if (retro.evaluated > 0 || retro.triggered > 0 || retro.skipped) {
      out.push(
        `retroAlerts=eval${retro.evaluated} trig${retro.triggered} push${retro.pushSent} gone${retro.pushGone} fail${retro.failed}` +
          (retro.skipped ? ` skip=${retro.skipped}` : ""),
      );
    }
  } catch (error) {
    out.push(`retroAlertsErr=${error instanceof Error ? error.message : "failed"}`);
  }
  try {
    // 별표 단 속보가 유력·확인으로 올라가면 창을 닫아 둔 유저에게 웹 푸시 한 통
    const stars = await runStarAlerts(env);
    if (stars.evaluated > 0 || stars.expired > 0 || stars.skipped) {
      out.push(
        `starAlerts=eval${stars.evaluated} base${stars.baselined} push${stars.pushSent} gone${stars.pushGone} fail${stars.failed}` +
          (stars.skipped ? ` skip=${stars.skipped}` : ""),
      );
    }
  } catch (error) {
    out.push(`starAlertsErr=${error instanceof Error ? error.message : "failed"}`);
  }
  console.log(`[fast-alerts] ${out.join(" ")}`);
}

async function runIngest(env: IngestEnv): Promise<IngestResult> {
  const startedAt = new Date().toISOString();
  const firmsErrors: string[] = [];
  const gdeltErrors: string[] = [];
  const telegramErrors: string[] = [];
  const aisErrors: string[] = [];
  const adsbErrors: string[] = [];
  let firmsCount = 0;
  let gdeltCount = 0;
  let telegramCount = 0;
  let aisCount = 0;
  let adsbCount = 0;
  let pruned: IngestResult["pruned"];
  let newsWarm: IngestResult["newsWarm"];
  let videoNewsWarm: IngestResult["videoNewsWarm"];
  let aisWarm: IngestResult["aisWarm"];
  let adsbWarm: IngestResult["adsbWarm"];
  let tunnelsWarm: IngestResult["tunnelsWarm"];
  let disputeHatchWarm: IngestResult["disputeHatchWarm"];
  let ukraineHatchWarm: IngestResult["ukraineHatchWarm"];
  let shipMovementsWarm: IngestResult["shipMovementsWarm"];
  let usCarriersWarm: IngestResult["usCarriersWarm"];
  let navalPositionsWarm: IngestResult["navalPositionsWarm"];
  let deepstateOccupiedWarm: IngestResult["deepstateOccupiedWarm"];
  let liveuamapWarm: IngestResult["liveuamapWarm"];
  let newfeedsWarm: IngestResult["newfeedsWarm"];

  try {
    const dayRange = Math.min(5, Math.max(1, readIntVar(env, "FIRMS_DAY_RANGE", 1)));
    const maxPerTheater = Math.min(
      800,
      Math.max(50, readIntVar(env, "FIRMS_MAX_PER_THEATER", 400)),
    );
    const gdeltMax = Math.min(400, Math.max(80, readIntVar(env, "GDELT_MAX_POINTS", 250)));
    const retentionHours = Math.min(
      168,
      Math.max(6, readIntVar(env, "RETENTION_HOURS", 48)),
    );

    // ADS-B 먼저(빠른 HTTP) → AIS(WebSocket ~4s) → FIRMS/GDELT
    const milMax = readIntVar(env, "ADSB_MIL_MAX", 10_000);
    const civPerHub = Math.min(80, Math.max(10, readIntVar(env, "ADSB_CIV_PER_HUB", 80)));
    const civMax = Math.min(5000, Math.max(50, readIntVar(env, "ADSB_CIV_MAX", 3000)));
    // 허브(adsb.lol 250NM)는 실행마다 돌려 가며 조금씩 부른다 — 한도가 하루 500회(IP 공유)라서
    // 슬라이스로 반씩 나누던 방식은 반경 250NM 상한과 함께 의미가 없어졌다.
    const tickIndex = Math.floor(Date.now() / (10 * 60_000));
    const adsb = await fetchAdsbAircraft(env, { milMax, civMax, civPerHub, tickIndex });
    adsbErrors.push(...adsb.errors.slice(0, 12));
    adsbCount = await upsertAdsbAircraft(env.DB, adsb.aircraft);
    try {
      await appendMilAdsbHistory(env.DB, adsb.aircraft);
    } catch (error) {
      adsbErrors.push(
        `track-history: ${error instanceof Error ? error.message : "append failed"}`,
      );
    }

    const aisMax = Math.min(3000, Math.max(50, readIntVar(env, "AIS_MAX_VESSELS", 3000)));
    const ais = await fetchAisVessels(env, aisMax);
    aisErrors.push(...ais.errors.slice(0, 8));

    // upsert로 덮어쓰기 전에 이전 위치를 먼저 읽어서 게이트 통과 여부를 판정한다.
    // 순서를 바꾸면(upsert 먼저) 항상 같은 위치와 비교하게 된다 — 크로싱이 영영 만들어지지 않는다.
    try {
      const priorPositions = await getAisVesselPositions(
        env.DB,
        ais.vessels.map((v) => v.id),
      );
      const zoneCrossings = buildAisZoneCrossings(ais.vessels, priorPositions);
      if (zoneCrossings.length > 0) {
        await insertAisZoneCrossings(env.DB, zoneCrossings);
      }
    } catch (error) {
      aisErrors.push(
        `zone-crossing: ${error instanceof Error ? error.message : "detection failed"}`,
      );
    }

    aisCount = await upsertAisVessels(env.DB, ais.vessels);
    try {
      // 이력은 솎아내기 전 초크포인트 선박까지 포함 — 피격 매칭 후보가 10° 셀 캡에 지워지지 않게
      await appendAisHistory(env.DB, ais.historyVessels);
    } catch (error) {
      aisErrors.push(
        `track-history: ${error instanceof Error ? error.message : "append failed"}`,
      );
    }

    const mapKey = getFirmsMapKey(env);
    if (mapKey) {
      const firms = await fetchFirmsForTheaters({
        mapKey,
        dayRange,
        maxPerTheater,
      });
      firmsErrors.push(...firms.errors);
      firmsCount = await upsertFirmsFires(env.DB, firms.fires);
    } else {
      firmsErrors.push("NASA_FIRMS_API_KEY (or FIRMS_MAP_KEY) missing — FIRMS skipped");
    }

    const gdelt = await fetchGdeltTensionPoints({ maxPoints: gdeltMax });
    gdeltErrors.push(...gdelt.errors);
    gdeltCount = await upsertGdeltPoints(env.DB, gdelt.points);

    const telegramEnabled =
      (env.TELEGRAM_INGEST_ENABLED ?? "true").toLowerCase() !== "false" &&
      env.TELEGRAM_INGEST_ENABLED !== "0";
    if (telegramEnabled) {
      const tgMax = Math.min(400, Math.max(50, readIntVar(env, "TELEGRAM_MAX_ALERTS", 200)));
      const telegram = await fetchTelegramAlerts({ maxAlerts: tgMax, maxChannels: 25 });
      telegramErrors.push(...telegram.errors.slice(0, 10));
      telegramCount = await upsertTelegramAlerts(env.DB, telegram.alerts);
    }

    let airRaid: IngestResult["airRaid"] = null;
    try {
      const air = await fetchAndUpsertAirRaids(env);
      airRaid = {
        count: air.count,
        tzevaCount: air.tzevaCount,
        neptunCount: air.neptunCount,
        sampleCount: air.sampleCount,
        intervalTouched: air.intervalTouched,
        geoRestricted: air.geoRestricted,
        errors: air.errors.slice(0, 6),
      };
    } catch (error) {
      airRaid = {
        count: 0,
        tzevaCount: 0,
        neptunCount: 0,
        sampleCount: 0,
        intervalTouched: 0,
        geoRestricted: false,
        errors: [error instanceof Error ? error.message : "air raid ingest failed"],
      };
    }

    let ukmto: IngestResult["ukmto"] = null;
    try {
      const uk = await fetchAndUpsertUkmto(env);
      ukmto = {
        count: uk.count,
        fetched: uk.fetched,
        errors: uk.errors.slice(0, 6),
        skipped: uk.skipped,
      };
    } catch (error) {
      ukmto = {
        count: 0,
        fetched: 0,
        errors: [error instanceof Error ? error.message : "ukmto ingest failed"],
        skipped: false,
      };
    }

    let navarea: IngestResult["navarea"] = null;
    try {
      const na = await fetchAndReplaceNavarea(env);
      navarea = {
        count: na.count,
        fetched: na.fetched,
        errors: na.errors.slice(0, 6),
        skipped: na.skipped,
      };
    } catch (error) {
      navarea = {
        count: 0,
        fetched: 0,
        errors: [error instanceof Error ? error.message : "navarea ingest failed"],
        skipped: false,
      };
    }

    let referenceMonitor: IngestResult["referenceMonitor"] = null;
    try {
      const rm = await fetchAndUpsertReferenceMonitor(env);
      referenceMonitor = {
        count: rm.count,
        fetched: rm.fetched,
        csis: rm.csis,
        nti: rm.nti,
        crink: rm.crink,
        ntiPath: rm.ntiPath,
        errors: rm.errors.slice(0, 6),
        skipped: rm.skipped,
      };
    } catch (error) {
      referenceMonitor = {
        count: 0,
        fetched: 0,
        csis: 0,
        nti: 0,
        crink: 0,
        ntiPath: "error",
        errors: [error instanceof Error ? error.message : "reference monitor ingest failed"],
        skipped: false,
      };
    }

    let militaryExercises: IngestResult["militaryExercises"] = null;
    try {
      const ex = await fetchAndUpsertMilitaryExercises(env);
      militaryExercises = {
        count: ex.count,
        fromNavarea: ex.fromNavarea,
        fromNews: ex.fromNews,
        errors: ex.errors.slice(0, 6),
        skipped: ex.skipped,
      };
    } catch (error) {
      militaryExercises = {
        count: 0,
        fromNavarea: 0,
        fromNews: 0,
        errors: [error instanceof Error ? error.message : "military exercise ingest failed"],
        skipped: false,
      };
    }

    pruned = await pruneOldRows(env.DB, retentionHours);
    await pruneTrackHistory(env.DB, trackHistoryRetentionDays(env));
    newsWarm = await warmNewsByPack(env.NEWS_WARM_URL, env);
    videoNewsWarm = await warmEndpoint(env.VIDEO_NEWS_WARM_URL, env, "video-news");
    aisWarm = await warmEndpoint(env.AIS_WARM_URL, env, "ais");
    adsbWarm = await warmEndpoint(env.ADSB_WARM_URL, env, "adsb");
    tunnelsWarm = await warmEndpoint(env.TUNNELS_WARM_URL, env, "tunnels");
    disputeHatchWarm = await warmEndpoint(env.DISPUTE_HATCH_WARM_URL, env, "dispute-hatch");
    ukraineHatchWarm = await warmEndpoint(env.UKRAINE_HATCH_WARM_URL, env, "ukraine-hatch");
    shipMovementsWarm = await warmEndpoint(
      env.SHIP_MOVEMENTS_WARM_URL,
      env,
      "ship-movements",
    );
    try {
      const wr = await fetchAndUpsertWarRisk(env);
      if (!wr.skipped) {
        console.log(
          `[war-risk] scanned=${wr.scanned} stored=${wr.count}` +
            (wr.errors.length > 0 ? ` errors=${wr.errors.join(" | ")}` : ""),
        );
      }
    } catch (error) {
      console.warn("[war-risk] skipped:", error instanceof Error ? error.message : error);
    }
    try {
      const od = await fetchAndUpsertOfficialDocs(env);
      if (!od.skipped) {
        console.log(
          `[official-docs] feeds ok=${od.feedsOk} failed=${od.feedsFailed} stored=${od.stored}` +
            (od.errors.length > 0 ? ` errors=${od.errors.join(" | ")}` : ""),
        );
      }
    } catch (error) {
      console.warn("[official-docs] skipped:", error instanceof Error ? error.message : error);
    }
    try {
      const mw = await fetchAndUpsertMarineWeather(env);
      if (!mw.skipped && (mw.files > 0 || mw.errors.length > 0)) {
        console.log(
          `[marine-weather] cycle=${mw.cycle ?? "-"} files=${mw.files} rows=${mw.rows}` +
            (mw.errors.length > 0 ? ` errors=${mw.errors.join(" | ")}` : ""),
        );
      }
    } catch (error) {
      console.warn("[marine-weather] skipped:", error instanceof Error ? error.message : error);
    }
    if (env.US_CARRIERS_WARM_URL?.trim()) {
      usCarriersWarm = await warmEndpoint(env.US_CARRIERS_WARM_URL, env, "us-carriers");
    } else {
      try {
        usCarriersWarm = await refreshUsCarriers(env);
      } catch (error) {
        usCarriersWarm = {
          ok: false,
          status: 0,
          detail: error instanceof Error ? error.message : "us-carriers refresh failed",
        };
      }
    }
    if (env.NAVAL_POSITIONS_WARM_URL?.trim()) {
      navalPositionsWarm = await warmEndpoint(
        env.NAVAL_POSITIONS_WARM_URL,
        env,
        "naval-positions",
      );
    }
    deepstateOccupiedWarm = await warmEndpoint(
      env.DEEPSTATE_SYNC_URL,
      env,
      "deepstate-occupied",
    );
    liveuamapWarm = await warmEndpoint(
      env.LIVEUAMAP_SYNC_URL,
      env,
      "liveuamap",
    );
    newfeedsWarm = await warmEndpoint(
      env.NEWFEEDS_SYNC_URL,
      env,
      "newfeeds-iran",
    );
    // 장기 사안 자료 — 공식 문서 적재 뒤에 불러야 이번 주기에 들어온 문서까지 사안에 붙는다
    const issueCollect = await warmEndpoint(issueCollectUrl(env) ?? undefined, env, "issue-collect");
    if (issueCollect) {
      console.log(`[issue-collect] status=${issueCollect.status} ${(issueCollect.detail ?? "").slice(0, 200)}`);
    }

    const finishedAt = new Date().toISOString();
    const hardFail =
      Boolean(mapKey) && firmsCount === 0 && firmsErrors.length > 0 && gdeltCount === 0;

    let briefingStats: IngestResult["briefingStats"] = null;
    try {
      briefingStats = await upsertBriefingPeriodStats(env.DB);
    } catch (error) {
      console.warn(
        "[ingest] briefing stats upsert skipped:",
        error instanceof Error ? error.message : error,
      );
    }

    let dailyRanks: IngestResult["dailyRanks"] = null;
    try {
      dailyRanks = await upsertDailyRanks(env.DB);
    } catch (error) {
      console.warn(
        "[ingest] daily ranks upsert skipped:",
        error instanceof Error ? error.message : error,
      );
    }

    // 평시 대비 이상 배수(베이스라인) — 이미 받아 둔 FIRMS 행에서 시설별 일별 최대 FRP를 쌓는다(추가 호출 0원).
    try {
      const sb = await snapshotSignalBaselines(env.DB);
      if (sb.rows > 0) {
        console.log(`[signal-baseline] rows=${sb.rows} facilities=${sb.facilities}`);
      }
      if (sb.errors.length > 0) {
        console.warn(`[signal-baseline] partial: ${sb.errors.join("; ")}`);
      }
    } catch (error) {
      console.warn(
        "[signal-baseline] snapshot skipped:",
        error instanceof Error ? error.message : error,
      );
    }

    // 평시 기준선(10° 격자 · 시간별) — 이미 받아 둔 D1 자료만 1시간에 한 번 집계한다(추가 유료 호출 0원).
    try {
      const rb = await runBaselineRollup(env.DB);
      if (rb.ran) {
        console.log(
          `[baseline-rollup] hour=${rb.bucketHour} cells=${rb.cells} rows=${rb.rowsWritten} pruned=${rb.pruned}`,
        );
      }
      if (rb.errors.length > 0) {
        console.warn(`[baseline-rollup] partial: ${rb.errors.join("; ")}`);
      }
    } catch (error) {
      console.warn(
        "[baseline-rollup] skipped:",
        error instanceof Error ? error.message : error,
      );
    }

    // ── 컨버전스 파이프라인 ────────────────────────────────────
    // 순서가 중요하다: 시장 시계열 적재 → 발화 감지 → 결과 백필 → 하트비트.
    // 어느 하나가 실패해도 인제스트 전체를 죽이지 않는다(전부 try/catch).
    // 단 하트비트는 실패 사실 자체를 기록하므로 마지막에 둔다.
    try {
      if (env.FRED_API_KEY) {
        const mkt = await ingestMarketDaily(env.DB, env.FRED_API_KEY);
        if (mkt.errors.length) console.warn("[market] partial:", mkt.errors.join("; "));
      }
    } catch (error) {
      console.warn(
        "[market] daily ingest skipped:",
        error instanceof Error ? error.message : error,
      );
    }

    try {
      const conv = await detectAndRecordConvergence(env.DB);
      if (conv.fired > 0) {
        console.log(`[convergence] fired=${conv.fired} ids=${conv.ids.join(",")}`);
      }
    } catch (error) {
      console.warn(
        "[convergence] detection skipped:",
        error instanceof Error ? error.message : error,
      );
    }

    try {
      await backfillOutcomes(env.DB);
    } catch (error) {
      console.warn(
        "[convergence] outcome backfill skipped:",
        error instanceof Error ? error.message : error,
      );
    }

    try {
      await recordHeartbeat(env.DB);
    } catch (error) {
      console.warn(
        "[heartbeat] skipped:",
        error instanceof Error ? error.message : error,
      );
    }

    let sitrepPush: IngestResult["sitrepPush"] = null;
    try {
      const digest = await dispatchSitrepDigestPush(env);
      sitrepPush = {
        skipped: digest.skipped,
        reason: digest.reason,
        rankDate: digest.rankDate,
        eventCount: digest.eventCount,
        koSent: digest.ko?.sent,
        enSent: digest.en?.sent,
      };
    } catch (error) {
      console.warn(
        "[ingest] sitrep push skipped:",
        error instanceof Error ? error.message : error,
      );
      sitrepPush = {
        skipped: true,
        reason: error instanceof Error ? error.message : "sitrep push failed",
      };
    }

    let baselineBackfill: IngestResult["baselineBackfill"] = null;
    try {
      const light = await maybeLightBaselineBackfill(env);
      baselineBackfill = light.ran
        ? {
            ran: true,
            rowsUpserted: light.detail?.rowsUpserted,
            errors: light.detail?.errors,
          }
        : { ran: false };
    } catch (error) {
      baselineBackfill = {
        ran: false,
        errors: [error instanceof Error ? error.message : "baseline backfill failed"],
      };
    }

    let livingTaiwan: IngestResult["livingTaiwan"] = null;
    try {
      livingTaiwan = await curateLivingTaiwan(env.DB);
    } catch (error) {
      console.warn(
        "[ingest] living taiwan curate skipped:",
        error instanceof Error ? error.message : error,
      );
    }

    let droneWar: IngestResult["droneWar"] = null;
    try {
      const dw = await runDroneWarIngest(env);
      droneWar = {
        ok: dw.ok,
        seeded: dw.seeded,
        days: dw.daysUpserted,
        hours: dw.hoursUpserted,
        errors: dw.errors,
        reason: dw.reason,
      };
      if (dw.ok) {
        console.log(
          `[drone-war] seeded=${dw.seeded} days=${dw.daysUpserted} hours=${dw.hoursUpserted}` +
            (dw.errors.length > 0 ? ` errors=${dw.errors[0]}` : ""),
        );
      } else if (dw.reason) {
        console.warn(`[drone-war] skipped: ${dw.reason}`);
      }
    } catch (error) {
      console.warn(
        "[drone-war] skipped:",
        error instanceof Error ? error.message : error,
      );
    }

    const result: IngestResult = {
      ok: !hardFail,
      startedAt,
      finishedAt,
      firmsCount,
      gdeltCount,
      telegramCount,
      aisCount,
      adsbCount,
      newsWarm,
      videoNewsWarm,
      aisWarm,
      adsbWarm,
      tunnelsWarm,
      disputeHatchWarm,
      ukraineHatchWarm,
      shipMovementsWarm,
      usCarriersWarm,
      navalPositionsWarm,
      deepstateOccupiedWarm,
      liveuamapWarm,
      newfeedsWarm,
      firmsErrors,
      gdeltErrors,
      telegramErrors,
      aisErrors,
      adsbErrors,
      pruned,
      briefingStats,
      dailyRanks,
      sitrepPush,
      airRaid,
      baselineBackfill,
      droneWar,
      livingTaiwan,
      ukmto,
      navarea,
      referenceMonitor,
      militaryExercises,
      error: hardFail ? firmsErrors.join("; ") || "ingest failed" : null,
    };

    await recordIngestRun(env.DB, {
      startedAt,
      finishedAt,
      firmsCount,
      gdeltCount,
      ok: result.ok,
      error: result.error,
      detail: {
        firmsErrors,
        gdeltErrors,
        telegramErrors,
        telegramCount,
        aisCount,
        adsbCount,
        aisErrors,
        adsbErrors,
        pruned,
        newsWarm,
        videoNewsWarm,
        aisWarm,
        adsbWarm,
        tunnelsWarm,
        disputeHatchWarm,
        ukraineHatchWarm,
        shipMovementsWarm,
        usCarriersWarm,
        navalPositionsWarm,
        deepstateOccupiedWarm,
        liveuamapWarm,
        newfeedsWarm,
        briefingStats,
        dailyRanks,
        sitrepPush,
        livingTaiwan,
        ukmto,
        navarea,
        referenceMonitor,
      },
    });

    return result;
  } catch (error) {
    const finishedAt = new Date().toISOString();
    const message = error instanceof Error ? error.message : "ingest crashed";
    try {
      await recordIngestRun(env.DB, {
        startedAt,
        finishedAt,
        firmsCount,
        gdeltCount,
        ok: false,
        error: message,
        detail: { firmsErrors, gdeltErrors, telegramErrors, telegramCount, aisCount, adsbCount, aisErrors, adsbErrors, newsWarm, aisWarm, adsbWarm, tunnelsWarm, disputeHatchWarm, ukraineHatchWarm, shipMovementsWarm, usCarriersWarm, navalPositionsWarm, deepstateOccupiedWarm, liveuamapWarm, newfeedsWarm },
      });
    } catch {
      // ignore secondary logging failure
    }
    return {
      ok: false,
      startedAt,
      finishedAt,
      firmsCount,
      gdeltCount,
      telegramCount,
      aisCount,
      adsbCount,
      newsWarm,
      aisWarm,
      adsbWarm,
      tunnelsWarm,
      disputeHatchWarm,
      ukraineHatchWarm,
      shipMovementsWarm,
      usCarriersWarm,
      navalPositionsWarm,
      deepstateOccupiedWarm,
      liveuamapWarm,
      newfeedsWarm,
      firmsErrors,
      gdeltErrors,
      telegramErrors,
      aisErrors,
      adsbErrors,
      error: message,
    };
  }
}

function jsonPublic(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
      "cache-control": "public, max-age=60",
    },
  });
}

/** Next.js(Vercel, D1 바인딩 없음)의 /api/track이 전달하는 이벤트만 허용 */
const ALLOWED_TRACK_EVENTS = new Set([
  "share_view_click",
  "share_view_success",
  "friction_card_share_click",
  "friction_card_share_success",
  "daily_rank_card_share_click",
  "daily_rank_card_share_success",
  "daily_predict_submit",
  "daily_predict_change",
  "mobile_home_view_toggle",
  "pwa_prompt_shown",
  "pwa_prompt_accept",
  "pwa_prompt_dismiss",
  "pwa_installed",
  "push_subscribed",
  "push_subscribe_denied",
  "push_opened",
  // Pro 버튼 퍼널(2026-12-19) — Vercel /api/track이 익명 visitorHash를 붙여 넘긴다
  "pro_gate_click",
  "pro_free_preview_click",
  "pro_earlybird_modal_open",
  "pro_checkout_click",
  "pro_waitlist_submit",
]);

/** 브라우저 벤더 푸시 서비스 호스트 화이트리스트. */
const ALLOWED_PUSH_HOSTS = [
  /\.google\.com$/i,
  /\.googleapis\.com$/i,
  /\.mozilla\.com$/i,
  /\.mozaws\.net$/i,
  /\.windows\.com$/i,
  /\.microsoft\.com$/i,
  /\.apple\.com$/i,
];

function isAllowedPushEndpoint(raw: string): boolean {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return false;
    return ALLOWED_PUSH_HOSTS.some((re) => re.test(url.hostname));
  } catch {
    return false;
  }
}

/**
 * 수동 트리거 인증 게이트 — **fail-closed**.
 *
 * 이 Worker는 workers.dev 또는 커스텀 도메인으로 인터넷에 노출되며,
 * /push/send 는 전체 구독자 브로드캐스트, /run 은 유료 외부 API 쿼터를 소모한다.
 * 따라서 INGEST_CRON_SECRET 미설정 시 **거부**한다.
 *
 * 로컬 개발에서만 .dev.vars 에 ALLOW_UNAUTHENTICATED_INGEST="true" 로 우회할 수 있다.
 * (프로덕션에는 절대 설정하지 말 것 — wrangler secret/vars 에 넣지 않으면 undefined)
 *
 * 시크릿은 Authorization 헤더로만 받는다. `?secret=` 쿼리는 CDN 액세스 로그·
 * Referer 에 평문으로 남기 때문에 인증 수단에서 제외했다.
 */
function authorizeManual(request: Request, env: IngestEnv): boolean {
  const secret = env.INGEST_CRON_SECRET?.trim();
  if (!secret) {
    return env.ALLOW_UNAUTHENTICATED_INGEST === "true";
  }
  const header = request.headers.get("authorization") || "";
  const bearer = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  return verifyWorkerSecret(request, "manual", bearer, secret);
}

const worker = {
  async scheduled(
    controller: ScheduledController,
    env: IngestEnv,
    ctx: ExecutionContext,
  ) {
    // 아침 1통 크론 — 한국시간 07:30(22:30 UTC). 개장 전 트레이더 노트(모닝 브리핑)와 정기 심층 보고서가 같은 시각이다.
    // 먼저 심층 보고서 원고·요약을 남기고(모닝 브리핑을 받는 active 구독자에게는 따로 보내지 않는다),
    // 같은 한 통이 그 심층 절을 자기 것으로 싣는다. 두 통이 몰리지 않는다.
    if (controller.cron === EMAIL_DIGEST_CRON) {
      ctx.waitUntil(
        (async () => {
          try {
            const deep = await runDeepReportCron(env, { consolidateActive: true });
            if (!deep.skipped) console.log(`[deep-report] ${JSON.stringify(deep)}`);
          } catch (error) {
            console.warn("[deep-report]", error instanceof Error ? error.message : error);
          }
          try {
            const result = await runDailyEmailDigest(env);
            console.log(`[email-digest] ${JSON.stringify(result)}`);
          } catch (error) {
            console.warn("[email-digest]", error instanceof Error ? error.message : error);
          }
        })(),
      );
      return;
    }
    if (controller.cron === FAST_ALERT_CRON) {
      ctx.waitUntil(runFastAlerts(env));
      return;
    }
    // 10분 크론 — 끊긴 아침 실행을 이어서 한다.
    ctx.waitUntil(
      triggerConvergenceRecording(env).then((result) => {
        const message = "[convergence-recording] status=" + result.status + (result.reason ? " " + result.reason : "");
        if (result.ok) console.log(message);
        else console.warn(message);
      }),
    );

    // 심층 보고서를 먼저 채워야 아침 한 통이 그 요약을 싣는다(순서를 지켜 한 줄로 이어 돌린다).
    ctx.waitUntil(
      (async () => {
        try {
          const deep = await runDeepReportCron(env, { retryOnly: true, consolidateActive: true });
          if (!deep.skipped) console.log(`[deep-report] retry ${JSON.stringify(deep)}`);
        } catch (error) {
          console.warn("[deep-report] retry", error instanceof Error ? error.message : error);
        }
        try {
          const result = await runDailyEmailDigest(env, { retryOnly: true });
          if (!result.skipped) console.log(`[email-digest] retry ${JSON.stringify(result)}`);
        } catch (error) {
          console.warn("[email-digest] retry", error instanceof Error ? error.message : error);
        }
      })(),
    );
    ctx.waitUntil(
      runIngest(env).then((result) => {
        console.log(
          `[ingest] ok=${result.ok} firms=${result.firmsCount} gdelt=${result.gdeltCount} telegram=${result.telegramCount} ais=${result.aisCount} adsb=${result.adsbCount}` +
            (result.newsWarm
              ? ` newsWarm=${result.newsWarm.ok ? "ok" : "fail"}`
              : ""),
          result.error ? `error=${result.error}` : "",
        );
      }),
    );
  },

  async fetch(request: Request, env: IngestEnv, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    // 정기 심층 보고서 수동 트리거 — /email/* 의 404 처리보다 먼저 본다
    const deepReportResponse = await handleDeepReportRequest(request, env, url);
    if (deepReportResponse) return deepReportResponse;

    const emailResponse = await handleEmailRequest(request, env, url, ctx);
    if (emailResponse) return emailResponse;

    if (url.pathname === "/" || url.pathname === "/health") {
      return Response.json({
        service: "conflict-view-ingest",
        cron: "*/10 * * * *", fastAlertCron: FAST_ALERT_CRON, emailDigestCron: EMAIL_DIGEST_CRON,
        deepReportCron: DEEP_REPORT_CRON,
        endpoints: {
          health: "GET /health",
          run: "POST /run (Bearer INGEST_CRON_SECRET — required)",
          latest: "GET /latest",
          telegram: "GET /telegram?limit=200 (public read of D1 alerts)",
          firms: "GET /firms?west&south&east&north&max (public read of D1 fires)",
          gdelt: "GET /gdelt?limit=1200 (public read of D1 tension points)",
          ais: "GET /ais?category=all|military|commercial&max=250",
          aisZones: "GET /ais/zones?hours=24",
          adsb: "GET /adsb?mode=mil|civ&west&south&east&north&max=400",
          briefingStats:
            "GET /briefing-stats?key=daily-YYYY-MM-DD|weekly-YYYY-Www|monthly-YYYY-MM or ?tier=daily|weekly|monthly",
          dailyRanks:
            "GET /daily-ranks?date=YYYY-MM-DD&kind=theater|chokepoint&limit=5",
          leadTimeRecord:
            "GET /lead-time-record?limit=50 (public read of fired earlier signals vs follow-up news, anonymized)",
          track: "POST /track (Bearer INGEST_CRON_SECRET, D1-less hosts like Vercel forward here)",
          proFunnelStats:
            "GET /pro-funnel-stats?limit= (Bearer INGEST_CRON_SECRET; Pro 버튼 퍼널 ui_events 행)",
          pushSubscribe: "POST /push/subscribe (public; body endpoint,keys)",
          pushUnsubscribe: "POST /push/unsubscribe (body endpoint)",
          pushNativeSubscribe: "POST /push/native/subscribe (public; body token,platform=android|ios,lang)",
          pushSend: "POST /push/send (Bearer INGEST_CRON_SECRET; body title,body,url,tag)",
          conditionalAlertsSubscribe:
            "POST /conditional-alerts/subscribe (public; body clientKey,rule,channel=push|email,pushEndpoint?,email?,lang?)",
          conditionalAlertsList: "GET /conditional-alerts/subscribe?clientKey= (활성 구독 목록)",
          conditionalAlertsDisable: "DELETE /conditional-alerts/subscribe (body clientKey,ruleId?,channel?)",
          conditionalAlertsUnsubscribe:
            "GET or POST /conditional-alerts/unsubscribe?token= (메일 원클릭 해지)",
          conditionalAlertsEvaluate:
            "POST /conditional-alerts/evaluate (Bearer INGEST_CRON_SECRET; body dryRun? — 지금 바로 판정·발송)",
          emailSubscribe: "POST /email/subscribe (public; body email,lang)",
          emailConfirm:
            "GET /email/confirm?token= (확인 직후 아침 브리핑 1통 + 고른 분야 심층 보고서 1통씩을 뒤에서 보낸다; ?format=json, DB 오류는 500 {state:'error'})",
          emailUnsubscribe: "GET or POST /email/unsubscribe?token= (일간 브리핑 열쇠는 일간만, 심층 보고서 열쇠는 심층만 해지)",
          emailDeepPrefs: "GET or POST /email/deep-prefs?token= (심층 보고서 받을 분야)",
          emailDigest: "POST /email/digest (Bearer INGEST_CRON_SECRET; ?force=1 resends today)",
          emailDeepReport:
            "POST /email/deep-report (Bearer INGEST_CRON_SECRET; body category?,force?,dryRun? — 오늘 요일 분야의 정기 심층 보고서)",
          droneWar:
            "POST /drone-war?full=1 (Bearer INGEST_CRON_SECRET; 드론 개전일 집계를 D1에 다시 채운다)",
        },
      });
    }

    if (url.pathname === "/push/subscribe" && request.method === "POST") {
      try {
        const body = (await request.json()) as {
          endpoint?: string;
          keys?: { p256dh?: string; auth?: string };
          lang?: string;
          userAgent?: string;
        };
        const endpoint = typeof body.endpoint === "string" ? body.endpoint.trim() : "";
        const p256dh = typeof body.keys?.p256dh === "string" ? body.keys.p256dh.trim() : "";
        const auth = typeof body.keys?.auth === "string" ? body.keys.auth.trim() : "";
        // 실제 푸시 서비스 호스트만 허용 — 임의 URL 구독은 D1 증식 +
        // 브로드캐스트 시 SSRF-유사 증폭기가 된다.
        if (!isAllowedPushEndpoint(endpoint) || !p256dh || !auth) {
          return Response.json({ ok: false, error: "invalid subscription" }, { status: 400 });
        }
        if (endpoint.length > 2048 || p256dh.length > 200 || auth.length > 100) {
          return Response.json({ ok: false, error: "subscription too large" }, { status: 400 });
        }
        await upsertPushSubscription(env.DB, {
          endpoint,
          p256dh,
          auth,
          userAgent:
            typeof body.userAgent === "string"
              ? body.userAgent.slice(0, 256)
              : (request.headers.get("user-agent") || "").slice(0, 256) || null,
          lang: typeof body.lang === "string" ? body.lang.slice(0, 8) : null,
        });
        return Response.json({ ok: true });
      } catch (error) {
        return Response.json(
          {
            ok: false,
            error: error instanceof Error ? error.message : "subscribe failed",
          },
          { status: 500 },
        );
      }
    }

    if (url.pathname === "/push/native/subscribe" && request.method === "POST") {
      try {
        const body = (await request.json()) as {
          token?: unknown;
          platform?: unknown;
          lang?: unknown;
        };
        const token = typeof body.token === "string" ? body.token.trim() : "";
        if (!isValidFcmToken(token) || !isNativePushPlatform(body.platform)) {
          return Response.json({ ok: false, error: "invalid token" }, { status: 400 });
        }
        await upsertNativePushToken(env.DB, {
          token,
          platform: body.platform,
          lang: normalizePushLang(body.lang),
        });
        return Response.json({ ok: true });
      } catch (error) {
        return Response.json(
          {
            ok: false,
            error: error instanceof Error ? error.message : "subscribe failed",
          },
          { status: 500 },
        );
      }
    }

    if (url.pathname === "/push/unsubscribe" && request.method === "POST") {
      try {
        const body = (await request.json()) as { endpoint?: string };
        const endpoint = typeof body.endpoint === "string" ? body.endpoint.trim() : "";
        if (!endpoint) {
          return Response.json({ ok: false, error: "endpoint required" }, { status: 400 });
        }
        await deletePushSubscription(env.DB, endpoint);
        return Response.json({ ok: true });
      } catch (error) {
        return Response.json(
          {
            ok: false,
            error: error instanceof Error ? error.message : "unsubscribe failed",
          },
          { status: 500 },
        );
      }
    }

    if (url.pathname === "/push/send" && request.method === "POST") {
      if (!authorizeManual(request, env)) {
        return Response.json({ error: "unauthorized" }, { status: 401 });
      }
      try {
        const body = (await request.json()) as {
          title?: string;
          body?: string;
          url?: string;
          tag?: string;
        };
        const title = typeof body.title === "string" ? body.title.trim() : "";
        if (!title || title.length > 120) {
          return Response.json({ ok: false, error: "title required (≤120)" }, { status: 400 });
        }
        const result = await broadcastPush(env, {
          title,
          body: typeof body.body === "string" ? body.body.slice(0, 500) : "",
          url: typeof body.url === "string" ? body.url.slice(0, 500) : "/",
          tag: typeof body.tag === "string" ? body.tag.slice(0, 64) : "cv-push",
        });
        return Response.json(result, { status: result.ok ? 200 : 500 });
      } catch (error) {
        return Response.json(
          { ok: false, error: error instanceof Error ? error.message : "send failed" },
          { status: 500 },
        );
      }
    }

    if (url.pathname === "/retroactive-followups/sync" && request.method === "POST") {
      try {
        const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
        if (!body || typeof body !== "object") {
          return Response.json({ ok: false, error: "invalid body" }, { status: 400 });
        }
        const result = await syncRetroactiveFollowups(env.DB, body);
        return Response.json(result.body, { status: result.status, headers: { "cache-control": "no-store" } });
      } catch (error) {
        return Response.json(
          { ok: false, error: error instanceof Error ? error.message : "retro follow-up sync failed" },
          { status: 500, headers: { "cache-control": "no-store" } },
        );
      }
    }

    if (url.pathname === "/retroactive-followups/evaluate" && request.method === "POST") {
      if (!authorizeManual(request, env)) {
        return Response.json({ error: "unauthorized" }, { status: 401 });
      }
      try {
        const body = (await request.json().catch(() => null)) as { dryRun?: unknown } | null;
        const result = await runRetroactiveFollowups(env, { dryRun: body?.dryRun === true });
        return Response.json({ ok: true, ...result }, { headers: { "cache-control": "no-store" } });
      } catch (error) {
        return Response.json(
          { ok: false, error: error instanceof Error ? error.message : "evaluate failed" },
          { status: 500 },
        );
      }
    }

    if (url.pathname === "/lead-time-record" && request.method === "GET") {
      try {
        const payload = await readLeadTimeRecord(env.DB, {
          limit: url.searchParams.get("limit"),
        });
        // 발동 줄은 5분 크론이 쓴다 — 60초 캐시로 같은 표를 수십만이 열어도 D1 을 한 번만 읽는다
        return new Response(JSON.stringify(payload), {
          headers: {
            "content-type": "application/json; charset=utf-8",
            "access-control-allow-origin": "*",
            "cache-control": "public, max-age=60, stale-while-revalidate=120",
          },
        });
      } catch {
        return Response.json(
          { ...unavailableLeadTimeRecord(), error: "unavailable" },
          {
            status: 503,
            headers: { "cache-control": "no-store" },
          },
        );
      }
    }

    if (url.pathname === "/flash-stars/subscribe") {
      try {
        if (request.method === "GET") {
          const result = await listFlashStars(env.DB, url.searchParams.get("clientKey") ?? "");
          return Response.json(result.body, { status: result.status, headers: { "cache-control": "no-store" } });
        }
        if (request.method === "POST" || request.method === "DELETE") {
          const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
          if (!body || typeof body !== "object") {
            return Response.json({ ok: false, error: "invalid body" }, { status: 400 });
          }
          const result =
            request.method === "POST" ? await subscribeFlashStar(env.DB, body) : await removeFlashStar(env.DB, body);
          return Response.json(result.body, { status: result.status, headers: { "cache-control": "no-store" } });
        }
        return Response.json({ ok: false, error: "method not allowed" }, { status: 405 });
      } catch (error) {
        return Response.json(
          { ok: false, error: error instanceof Error ? error.message : "flash stars failed" },
          { status: 500, headers: { "cache-control": "no-store" } },
        );
      }
    }

    if (url.pathname === "/conditional-alerts/subscribe") {
      try {
        if (request.method === "POST") {
          const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
          if (!body || typeof body !== "object") {
            return Response.json({ ok: false, error: "invalid body" }, { status: 400 });
          }
          const result = await subscribeConditionalAlert(env.DB, body);
          return Response.json(result.body, { status: result.status, headers: { "cache-control": "no-store" } });
        }
        if (request.method === "GET") {
          const result = await listConditionalAlerts(env.DB, url.searchParams.get("clientKey") ?? "");
          return Response.json(result.body, { status: result.status, headers: { "cache-control": "no-store" } });
        }
        if (request.method === "DELETE") {
          const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
          if (!body || typeof body !== "object") {
            return Response.json({ ok: false, error: "invalid body" }, { status: 400 });
          }
          const result = await disableConditionalAlerts(env.DB, body);
          return Response.json(result.body, { status: result.status, headers: { "cache-control": "no-store" } });
        }
        return Response.json({ ok: false, error: "method not allowed" }, { status: 405 });
      } catch (error) {
        return Response.json(
          { ok: false, error: error instanceof Error ? error.message : "conditional alerts failed" },
          { status: 500, headers: { "cache-control": "no-store" } },
        );
      }
    }

    if (
      url.pathname === "/conditional-alerts/unsubscribe" &&
      (request.method === "GET" || request.method === "POST")
    ) {
      try {
        const token = (url.searchParams.get("token") ?? "").trim();
        const result: ConditionalUnsubscribeResult = await unsubscribeConditionalAlert(env.DB, token);
        const wantJson =
          request.method === "POST" ||
          url.searchParams.get("format") === "json" ||
          (request.headers.get("accept") || "").includes("application/json");
        if (wantJson) {
          return Response.json(
            { ok: result.state === "unsubscribed", state: result.state },
            { status: result.state === "unsubscribed" ? 200 : 404, headers: { "cache-control": "no-store" } },
          );
        }
        return new Response(renderConditionalUnsubscribePage(result), {
          status: result.state === "unsubscribed" ? 200 : 404,
          headers: {
            "content-type": "text/html; charset=utf-8",
            "referrer-policy": "no-referrer",
            "cache-control": "no-store",
          },
        });
      } catch (error) {
        return Response.json(
          { ok: false, error: error instanceof Error ? error.message : "unsubscribe failed" },
          { status: 500, headers: { "cache-control": "no-store" } },
        );
      }
    }

    if (url.pathname === "/conditional-alerts/evaluate" && request.method === "POST") {
      if (!authorizeManual(request, env)) {
        return Response.json({ error: "unauthorized" }, { status: 401 });
      }
      try {
        const body = (await request.json().catch(() => null)) as { dryRun?: unknown } | null;
        const result = await runConditionalAlerts(env, { dryRun: body?.dryRun === true });
        return Response.json({ ok: true, ...result }, { headers: { "cache-control": "no-store" } });
      } catch (error) {
        return Response.json(
          { ok: false, error: error instanceof Error ? error.message : "evaluate failed" },
          { status: 500 },
        );
      }
    }

    if (url.pathname === "/track" && request.method === "POST") {
      if (!authorizeManual(request, env)) {
        return Response.json({ error: "unauthorized" }, { status: 401 });
      }
      try {
        const body = (await request.json()) as {
          event?: string;
          meta?: unknown;
          viewerMode?: string;
          lang?: string;
        };
        const event = typeof body.event === "string" ? body.event : "";
        if (!ALLOWED_TRACK_EVENTS.has(event)) {
          return Response.json({ ok: false, error: "event not allowed" }, { status: 400 });
        }
        await insertUiEvent(env.DB, {
          event,
          metaJson: body.meta ? JSON.stringify(body.meta) : null,
          viewerMode: typeof body.viewerMode === "string" ? body.viewerMode.slice(0, 32) : null,
          lang: typeof body.lang === "string" ? body.lang.slice(0, 8) : null,
        });
        return Response.json({ ok: true });
      } catch (error) {
        return Response.json(
          { ok: false, error: error instanceof Error ? error.message : "track insert failed" },
          { status: 500 },
        );
      }
    }

    if (url.pathname === "/pro-funnel-stats" && request.method === "GET") {
      // 관리자 조회(/api/admin/pro-funnel-stats)가 Vercel에서 D1 없이 부르는 폴백 — Bearer INGEST_CRON_SECRET
      if (!authorizeManual(request, env)) {
        return Response.json({ error: "unauthorized" }, { status: 401 });
      }
      try {
        const limitRaw = Number(url.searchParams.get("limit"));
        const limit =
          Number.isFinite(limitRaw) && limitRaw > 0
            ? Math.min(Math.floor(limitRaw), 50000)
            : 50000;
        const result = await env.DB.prepare(
          `SELECT id, event, meta_json, created_at FROM ui_events
           WHERE event IN (?, ?, ?, ?, ?)
           ORDER BY created_at DESC, id DESC
           LIMIT ?`,
        )
          .bind(
            "pro_gate_click",
            "pro_free_preview_click",
            "pro_earlybird_modal_open",
            "pro_checkout_click",
            "pro_waitlist_submit",
            limit,
          )
          .all<{
            id: number;
            event: string;
            meta_json: string | null;
            created_at: string;
          }>();
        const rows = (result.results ?? []).map((r) => ({
          id: r.id,
          event: r.event,
          metaJson: r.meta_json,
          createdAt: r.created_at,
        }));
        return Response.json({ ok: true, rows }, { headers: { "cache-control": "no-store" } });
      } catch (error) {
        return Response.json(
          { ok: false, error: error instanceof Error ? error.message : "pro funnel stats failed" },
          { status: 500 },
        );
      }
    }

    if (url.pathname === "/briefing-stats") {
      const key = (url.searchParams.get("key") || "").trim();
      const tier = (url.searchParams.get("tier") || "").trim();
      try {
        if (key) {
          const row = await readBriefingStats(env.DB, key);
          return jsonPublic({
            fetchedAt: new Date().toISOString(),
            source: "d1-cron",
            stats: row,
          });
        }
        if (tier === "daily" || tier === "weekly" || tier === "monthly") {
          const row = await env.DB.prepare(
            `SELECT period_key, tier, gdelt_count, firms_count, telegram_count, news_item_count,
                    top_gdelt_tag, top_telegram_region, detail_json, window_start, window_end, updated_at
             FROM briefing_period_stats
             WHERE tier = ?
             ORDER BY updated_at DESC
             LIMIT 1`,
          )
            .bind(tier)
            .first();
          return jsonPublic({
            fetchedAt: new Date().toISOString(),
            source: "d1-cron",
            stats: row ?? null,
          });
        }
        return Response.json(
          { error: "Provide ?key= or ?tier=daily|weekly|monthly", stats: null },
          { status: 400 },
        );
      } catch (error) {
        return jsonPublic({
          fetchedAt: new Date().toISOString(),
          source: "d1-cron",
          stats: null,
          error: error instanceof Error ? error.message : "briefing-stats failed",
        });
      }
    }

    if (url.pathname === "/daily-ranks") {
      const date = (url.searchParams.get("date") || "").trim() || undefined;
      const kindRaw = (url.searchParams.get("kind") || "").trim();
      const kind =
        kindRaw === "theater" || kindRaw === "chokepoint" ? kindRaw : undefined;
      const limit = Number(url.searchParams.get("limit") || "5");
      try {
        const ranks = await readDailyRanks(env.DB, {
          date,
          kind,
          limit: Number.isFinite(limit) ? limit : 5,
        });
        let worldTension: Awaited<ReturnType<typeof readWorldTension>> = null;
        try {
          worldTension = await readWorldTension(env.DB, date);
        } catch {
          worldTension = null;
        }
        return jsonPublic({
          fetchedAt: new Date().toISOString(),
          source: "d1-cron",
          date: date || null,
          kind: kind || "all",
          ranks,
          worldTension,
        });
      } catch (error) {
        return jsonPublic({
          fetchedAt: new Date().toISOString(),
          source: "d1-cron",
          ranks: [],
          error: error instanceof Error ? error.message : "daily-ranks failed",
        });
      }
    }

    if (url.pathname === "/firms") {
      const num = (k: string, d: number) => {
        const v = Number(url.searchParams.get(k));
        return Number.isFinite(v) ? v : d;
      };
      const west = num("west", -180);
      const south = num("south", -90);
      const east = num("east", 180);
      const north = num("north", 90);
      const max = Math.min(2000, Math.max(1, Math.floor(num("max", 900))));
      let fires: Array<Record<string, unknown>> = [];
      try {
        const rows = await readFirmsFires(env.DB, { west, south, east, north, limit: max });
        fires = rows.map((row) => ({
          id: row.id,
          lat: row.lat,
          lng: row.lng,
          frp: row.frp,
          brightness: row.brightness,
          confidence: row.confidence,
          acqDate: row.acq_date,
          acqTime: row.acq_time,
          satellite: row.satellite,
          daynight: row.daynight,
        }));
      } catch {
        fires = [];
      }
      return jsonPublic({
        receivedAt: new Date().toISOString(),
        source: "d1-cron",
        count: fires.length,
        bbox: { west, south, east, north },
        fires,
      });
    }

    if (url.pathname === "/gdelt") {
      const limitRaw = Number.parseInt(url.searchParams.get("limit") || "1200", 10);
      const limit = Math.min(2000, Math.max(1, Number.isFinite(limitRaw) ? limitRaw : 1200));
      let events: Array<Record<string, unknown>> = [];
      try {
        const rows = await readGdeltPoints(env.DB, limit);
        events = rows.map((row) => ({
          id: row.id,
          lat: row.lat,
          lng: row.lng,
          name: row.name,
          url: row.url,
          mentionCount: row.mention_count,
          queryTag: row.query_tag,
        }));
      } catch {
        events = [];
      }
      return jsonPublic({
        fetchedAt: new Date().toISOString(),
        source: "d1-cron",
        count: events.length,
        events,
      });
    }

    if (url.pathname === "/ais") {
      const maxRaw = Number.parseInt(url.searchParams.get("max") || "250", 10);
      const max = Math.min(3000, Math.max(1, Number.isFinite(maxRaw) ? maxRaw : 250));
      const category = url.searchParams.get("category") || "all";
      let vessels: Array<Record<string, unknown>> = [];
      try {
        const pool = await readAisVessels(env.DB, { category, limit: Math.min(9000, max * 3) });
        const rows = spreadByGrid(
          pool as Array<Record<string, unknown> & { lat: number; lng: number }>,
          max,
        );
        vessels = rows.map((row) => ({
          id: row.id,
          mmsi: row.mmsi,
          shipName: row.ship_name,
          lat: row.lat,
          lng: row.lng,
          speedOverGround: row.sog,
          courseOverGround: row.cog,
          trueHeading: row.true_heading,
          shipType: row.ship_type,
          shipTypeLabel: row.ship_type_label,
          category: row.category,
          timestamp: row.timestamp,
        }));
      } catch {
        vessels = [];
      }
      return jsonPublic({
        receivedAt: new Date().toISOString(),
        source: "d1-cron",
        count: vessels.length,
        vessels,
      });
    }

    if (url.pathname === "/ais/zones") {
      const hoursRaw = Number.parseInt(url.searchParams.get("hours") || "24", 10);
      const hours = Math.min(168, Math.max(1, Number.isFinite(hoursRaw) ? hoursRaw : 24));
      let counts: Array<{ zone_id: string; direction: string; category: string | null; count: number }> = [];
      try {
        counts = await getAisZoneFlowCounts(env.DB, hours);
      } catch {
        counts = [];
      }
      return jsonPublic({
        receivedAt: new Date().toISOString(),
        source: "d1-cron",
        windowHours: hours,
        // 어느 정도 샘플링이 느쟈한지의 자동 판정은 없다 — 숬다치해협·베링해협은
        // 트래픽이 희박해 대부분 실행에서 0개일 수 있다. 화면에서는 0을
        // "통과 없음"이 아니라 "이 시간대에 포착된 것 없음"으로 표기해야 한다.
        counts,
      });
    }

    if (url.pathname === "/adsb") {
      const num = (k: string) => {
        // 쿼리에 없는 파라미터는 get() 이 null → Number(null) === 0 이 되어
        // bbox 없음(전역 조회)이 lat=lng=0 한 점으로 오판되던 버그를 막는다.
        const raw = url.searchParams.get(k);
        if (raw == null || raw.trim() === "") return null;
        const v = Number(raw);
        return Number.isFinite(v) ? v : null;
      };
      const modeParam = url.searchParams.get("mode");
      const mode: "mil" | "civ" = modeParam === "civ" ? "civ" : "mil";
      const maxRaw = Number.parseInt(url.searchParams.get("max") || "400", 10);
      const max = Math.min(mode === "mil" ? 10_000 : 2000, Math.max(1, Number.isFinite(maxRaw) ? maxRaw : 400));
      const west = num("west");
      const south = num("south");
      const east = num("east");
      const north = num("north");
      // 민항은 허브 회전 한 바퀴(50분)를 기다려야 한다 — 기본 15분으로 자르면 0건이 흔했다
      const maxAgeParam = num("maxAge");
      const maxAgeMinutes =
        maxAgeParam != null && maxAgeParam > 0
          ? Math.min(24 * 60, Math.floor(maxAgeParam))
          : adsbMaxAgeMinutes(mode);
      let aircraft: Array<Record<string, unknown>> = [];
      // 읽기가 실패해도 기존 계약(빈 목록)은 유지하되, 원인은 readError 로 밖에 드러낸다
      let readError: string | null = null;
      try {
        const rows = await readAdsbAircraft(env.DB, {
          mode,
          limit: max,
          maxAgeMinutes,
          west: west ?? undefined,
          south: south ?? undefined,
          east: east ?? undefined,
          north: north ?? undefined,
        });
        aircraft = rows.map((row) => {
          try {
            return JSON.parse(String(row.payload_json)) as Record<string, unknown>;
          } catch {
            return {
              id: row.hex,
              hex: row.hex,
              callsign: row.callsign,
              registration: row.registration,
              lat: row.lat,
              lng: row.lng,
              altitude: row.altitude,
              altitudeGeom: row.altitude_geom,
              groundSpeed: row.ground_speed,
              track: row.track,
              type: row.type,
              category: row.category,
              dbFlags: row.db_flags,
              squawk: row.squawk,
              emergency: row.emergency,
            };
          }
        });
      } catch (error) {
        aircraft = [];
        readError = sanitizeErrorMessage(error);
      }
      return jsonPublic({
        receivedAt: new Date().toISOString(),
        source: "d1-cron",
        mode,
        count: aircraft.length,
        aircraft,
        readError,
      });
    }

    if (url.pathname === "/telegram/videos") {
      const limitRaw = Number.parseInt(url.searchParams.get("limit") || "24", 10);
      const limit = Math.min(60, Math.max(1, Number.isFinite(limitRaw) ? limitRaw : 24));
      const rows = await readTelegramVideos(env.DB, limit);
      return jsonPublic({
        fetchedAt: new Date().toISOString(),
        count: rows.length,
        // 영상 자체는 내려받지 않는다 — 앱이 텔레그램 공식 임베드로 보여 준다. 캡션은 짧게만.
        videos: rows.map((row) => ({
          id: row.id,
          channelTitle: row.channel_title,
          region: row.region,
          caption: videoCaption(row.text),
          receivedAt: row.received_at,
          messageUrl: row.message_url,
        })),
      });
    }

    if (url.pathname === "/telegram") {
      const limitRaw = Number.parseInt(url.searchParams.get("limit") || "200", 10);
      const limit = Math.min(400, Math.max(1, Number.isFinite(limitRaw) ? limitRaw : 200));
      let alerts: Array<Record<string, unknown>> = [];
      let fetchedAt: string | null = null;
      try {
        const rows = await readTelegramAlerts(env.DB, limit);
        alerts = rows.map((row) => {
          const full = typeof row.text === "string" ? row.text.trim() : "";
          // 공개 엔드포인트 — 짧은 글 포함 약 절반만 (전문은 messageUrl CTA)
          let snippet = full;
          if (full.length === 1) {
            snippet = `${full}…`;
          } else if (full.length > 1) {
            const half = Math.min(Math.ceil(full.length / 2), 280);
            let cut = full.slice(0, half);
            if (half >= 4) {
              const breakAt = Math.max(cut.lastIndexOf("\n"), cut.lastIndexOf(" "));
              if (breakAt >= Math.floor(half * 0.55)) cut = cut.slice(0, breakAt);
            }
            cut = cut.trimEnd() || full.slice(0, half);
            if (cut.length >= full.length) {
              cut = full.slice(0, Math.max(1, Math.ceil(full.length / 2))).trimEnd();
            }
            snippet = `${cut}…`;
          }
          return {
            id: row.id,
            channelUsername: row.channel_username,
            channelTitle: row.channel_title,
            region: row.region,
            text: snippet,
            textTruncated: full.length > 0,
            messageUrl: row.message_url,
            receivedAt: row.received_at,
          };
        });
        fetchedAt = rows[0]?.ingested_at ?? null;
      } catch {
        alerts = [];
      }
      return jsonPublic({
        fetchedAt: fetchedAt ?? new Date().toISOString(),
        live: alerts.length > 0,
        source: "d1-cron",
        alerts,
      });
    }

    if (url.pathname === "/latest") {
      const firms = await env.DB.prepare(
        `SELECT COUNT(*) AS c FROM firms_fires`,
      ).first<{ c: number }>();
      const gdelt = await env.DB.prepare(
        `SELECT COUNT(*) AS c FROM gdelt_points`,
      ).first<{ c: number }>();
      let telegramRows = 0;
      try {
        const tg = await env.DB.prepare(
          `SELECT COUNT(*) AS c FROM telegram_alerts`,
        ).first<{ c: number }>();
        telegramRows = tg?.c ?? 0;
      } catch {
        // migration 0005 not applied yet
      }
      let aisRows = 0;
      let adsbRows = 0;
      try {
        const ais = await env.DB.prepare(`SELECT COUNT(*) AS c FROM ais_vessels`).first<{ c: number }>();
        const adsb = await env.DB.prepare(`SELECT COUNT(*) AS c FROM adsb_aircraft`).first<{ c: number }>();
        aisRows = ais?.c ?? 0;
        adsbRows = adsb?.c ?? 0;
      } catch {
        // migration 0002
      }
      let newsSnapshots = 0;
      let newsItems = 0;
      try {
        const snap = await env.DB.prepare(
          `SELECT COUNT(*) AS c FROM news_stream_snapshots`,
        ).first<{ c: number }>();
        const items = await env.DB.prepare(
          `SELECT COUNT(*) AS c FROM news_stream_items`,
        ).first<{ c: number }>();
        newsSnapshots = snap?.c ?? 0;
        newsItems = items?.c ?? 0;
      } catch {
        // migration not applied yet
      }
      // ADS-B 진단 — /adsb 가 0대를 돌려줄 때 "행이 오래됐는지 · mode 가 어긋났는지 · 읽기가 깨지는지"를
      // 밖에서 볼 수 있게 한다. 실패해도 /latest 자체는 살아 있어야 하므로 각각 null/[] 로 떨어뜨린다.
      let adsbMaxIngestedAt: string | null = null;
      let adsbByMode: AdsbModeDiag[] = summarizeAdsbByMode([]);
      let adsbLastCount: number | null = null;
      let adsbLastErrors: string[] = [];
      let newsWarmLast: string | null = null;
      let adsbDiagError: string | null = null;
      try {
        const maxRow = await env.DB.prepare(
          `SELECT MAX(ingested_at) AS latest FROM adsb_aircraft`,
        ).first<{ latest: string | null }>();
        adsbMaxIngestedAt = normalizeIngestedAt(maxRow?.latest);
        const modeRows = await env.DB.prepare(
          `SELECT mode, COUNT(*) AS c, MAX(ingested_at) AS latest
           FROM adsb_aircraft GROUP BY mode`,
        ).all<{ mode: string; c: number; latest: string | null }>();
        adsbByMode = summarizeAdsbByMode(modeRows.results ?? []);
      } catch (error) {
        adsbDiagError = sanitizeErrorMessage(error);
      }
      try {
        // ingest_runs 의 실제 컬럼은 detail_json (detail 아님) — recordIngestRun INSERT 와 같은 이름이다
        const lastDetail = await env.DB.prepare(
          `SELECT detail_json FROM ingest_runs ORDER BY id DESC LIMIT 1`,
        ).first<{ detail_json: string | null }>();
        const extracted = extractAdsbRunDiagnostics(lastDetail?.detail_json ?? null);
        adsbLastCount = extracted.adsbLastCount;
        adsbLastErrors = extracted.adsbLastErrors;
        newsWarmLast = extractNewsWarmDetail(lastDetail?.detail_json ?? null);
      } catch (error) {
        if (adsbDiagError === null) adsbDiagError = sanitizeErrorMessage(error);
      }
      const last = await env.DB.prepare(
        `SELECT started_at, finished_at, firms_count, gdelt_count, ok, error
         FROM ingest_runs ORDER BY id DESC LIMIT 1`,
      ).first();
      return Response.json({
        firmsRows: firms?.c ?? 0,
        gdeltRows: gdelt?.c ?? 0,
        telegramRows,
        aisRows,
        adsbRows,
        adsbMaxIngestedAt,
        adsbByMode,
        adsbLastCount,
        adsbLastErrors,
        adsbDiagError,
        newsWarmLast,
        newsSnapshots,
        newsItems,
        lastRun: last ?? null,
      });
    }

    if (url.pathname === "/run" && (request.method === "POST" || request.method === "GET")) {
      if (!authorizeManual(request, env)) {
        return Response.json({ error: "unauthorized" }, { status: 401 });
      }
      const result = await runIngest(env);
      ctx.waitUntil(Promise.resolve());
      return Response.json(result, { status: result.ok ? 200 : 502 });
    }

    if (
      url.pathname === "/drone-war" &&
      (request.method === "POST" || request.method === "GET")
    ) {
      if (!authorizeManual(request, env)) {
        return Response.json({ error: "unauthorized" }, { status: 401 });
      }
      const full = url.searchParams.get("full") === "1";
      const result = await runDroneWarIngest(env, { full });
      return Response.json(result, { status: result.ok ? 200 : 502 });
    }

    if (
      url.pathname === "/backfill-baseline" &&
      (request.method === "POST" || request.method === "GET")
    ) {
      if (!authorizeManual(request, env)) {
        return Response.json({ error: "unauthorized" }, { status: 401 });
      }
      const days = Math.min(
        90,
        Math.max(7, Number(url.searchParams.get("days") || "90") || 90),
      );
      const archiveChunks = Math.min(
        12,
        Math.max(0, Number(url.searchParams.get("archiveChunks") || "6") || 6),
      );
      const result = await runBaselineBackfill(env, {
        days,
        firmsDays: 5,
        includeArchive: archiveChunks > 0,
        archiveChunks,
      });
      return Response.json(result, { status: result.ok ? 200 : 502 });
    }

    return Response.json({ error: "not found" }, { status: 404 });
  },
};

export default worker;
