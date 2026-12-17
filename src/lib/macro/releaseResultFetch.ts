import { ANNOUNCEMENT_CALENDAR, type AnnouncementEvent } from "@/lib/announcementCalendar";
import { getCached, setCached } from "@/lib/apiCache";
import { parseFredCsv } from "@/lib/macro/fredCsv";
import {
  bojStatementUrl,
  buildBojResult,
  buildFomcResult,
  buildFredResult,
  fomcStatementUrl,
  fredSeriesFor,
  fredStartDate,
  parseBojDecision,
  parseFomcDecision,
  supportsReleaseResult,
  type FredSeriesMap,
  type ReleaseResultResponse,
} from "@/lib/macro/releaseResult";

/**
 * 거시 일정 결과를 공식 원문에서 읽어 온다 — 서버 전용.
 *
 * 발표 전에는 «아직»이고(원문 페이지 404, 또는 FRED의 마지막 관측월이 발표월 전달이 아님),
 * 나왔으면 값을 만든다. 읽기에 실패하거나 문장을 해석하지 못하면 `unavailable`이다.
 * 어느 쪽도 값을 지어내지 않는다.
 *
 * 나온 결과는 12시간, «아직»은 45초 캐시한다. 열린 탭이 1분마다 물어도 원문 서버는 그 간격으로만 맞는다.
 */

const UA = "conflict-view/0.2 (+https://conflict-view.vercel.app)";
const TIMEOUT_MS = 10_000;
const FRED_CSV_URL = "https://fred.stlouisfed.org/graph/fredgraph.csv";

const OUT_TTL_MS = 12 * 60 * 60_000;
const PENDING_TTL_MS = 45_000;
const FAILED_TTL_MS = 30_000;

export function findAnnouncement(id: string): AnnouncementEvent | null {
  return ANNOUNCEMENT_CALENDAR.find((event) => event.id === id) ?? null;
}

async function fetchText(url: string, accept: string): Promise<{ status: number; type: string; text: string }> {
  const res = await fetch(url, {
    headers: { Accept: accept, "User-Agent": UA },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  return { status: res.status, type: res.headers.get("content-type") ?? "", text: res.ok ? await res.text() : "" };
}

async function readFomc(event: AnnouncementEvent): Promise<ReleaseResultResponse> {
  const page = await fetchText(fomcStatementUrl(event.date), "text/html");
  if (page.status === 404) return { status: "pending" };
  if (page.status !== 200) return { status: "unavailable" };
  const decision = parseFomcDecision(page.text);
  return decision ? { status: "out", result: buildFomcResult(event, decision) } : { status: "unavailable" };
}

async function readBoj(event: AnnouncementEvent): Promise<ReleaseResultResponse> {
  const url = bojStatementUrl(event.date);
  if (!url) return { status: "unsupported" };
  const page = await fetchText(url, "text/html");
  if (page.status === 404) return { status: "pending" };
  if (page.status !== 200) return { status: "unavailable" };
  const decision = parseBojDecision(page.text);
  return decision ? { status: "out", result: buildBojResult(event, decision, url) } : { status: "unavailable" };
}

async function readFred(event: AnnouncementEvent): Promise<ReleaseResultResponse> {
  const ids = fredSeriesFor(event.kind);
  if (!ids) return { status: "unsupported" };
  const params = new URLSearchParams({ id: ids.join(","), cosd: fredStartDate(event) });
  const page = await fetchText(`${FRED_CSV_URL}?${params.toString()}`, "text/csv");
  // 없는 series나 오류는 HTML로 온다 — CSV가 아니면 값이 아니라 실패다
  if (page.status !== 200 || !page.type.includes("csv")) return { status: "unavailable" };
  const series: FredSeriesMap = {};
  for (const id of ids) series[id] = parseFredCsv(page.text, id).observations;
  const result = buildFredResult(event, series);
  return result ? { status: "out", result } : { status: "pending" };
}

/** 오늘(UTC) 날짜 문자열 */
function utcDate(now: Date): string {
  return now.toISOString().slice(0, 10);
}

export async function readReleaseResult(
  event: AnnouncementEvent,
  now: Date = new Date(),
): Promise<ReleaseResultResponse> {
  if (!supportsReleaseResult(event.kind)) return { status: "unsupported" };
  // 발표일 전에는 원문 서버에 묻지 않는다
  if (event.date > utcDate(now)) return { status: "pending" };

  const key = `macro:release-result:${event.id}`;
  const hit = getCached<ReleaseResultResponse>(key);
  if (hit) return hit;

  let response: ReleaseResultResponse;
  try {
    response =
      event.kind === "fomc" ? await readFomc(event) : event.kind === "boj" ? await readBoj(event) : await readFred(event);
  } catch {
    response = { status: "unavailable" };
  }
  const ttl = response.status === "out" ? OUT_TTL_MS : response.status === "pending" ? PENDING_TTL_MS : FAILED_TTL_MS;
  setCached(key, response, ttl);
  return response;
}
