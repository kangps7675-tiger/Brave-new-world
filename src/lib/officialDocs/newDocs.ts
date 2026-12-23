import type { PolledDoc } from "./matchPolled";

/** 속보창에 올릴 만한 종류. 일반 보도자료는 양이 많아 여기서는 뺀다(문서함 몫). */
const SHOWN_KINDS = new Set(["joint-statement", "treaty", "factsheet", "readout", "statement"]);

/** 속보창 "신규 공식 문서"에 올라오는 종류인가. 워커가 화면 캡처를 찍을 문서를 고르는 기준도 같다(보이는 것만 찍는다). */
export function isShownKind(kind: string): boolean {
  return SHOWN_KINDS.has(kind);
}

const MAX_DOCS = 12;
const WINDOW_MS = 7 * 86_400_000;
/** 서버·발행처 시계가 조금 앞서 있어도 오늘 문서를 미래로 버리지 않는다 */
const FUTURE_TOLERANCE_MS = 60 * 60_000;

/** 발행일이 실제로 온 문서인가 — 연방관보 사전 공개분처럼 내일 날짜가 오늘 목록에 앉지 않게 */
function publishedBy(d: PolledDoc, now: number): number | null {
  const at = Date.parse(d.publishedAt ?? "");
  if (!Number.isFinite(at) || at > now + FUTURE_TOLERANCE_MS) return null;
  return at;
}

/** 최근 7일 안에 새로 모인 주요 공식 문서(공동성명·조약·팩트시트·회담 요약·성명), 최신순 */
export function pickNewDocs(docs: readonly PolledDoc[], now: number): PolledDoc[] {
  const since = now - WINDOW_MS;
  return docs
    .map((d) => ({ d, at: publishedBy(d, now) }))
    .filter((row): row is { d: PolledDoc; at: number } => row.at !== null && SHOWN_KINDS.has(row.d.kind) && row.at >= since)
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX_DOCS)
    .map((row) => row.d);
}

/** NEW 배지 — 48시간 안에 발행된 문서. 아직 발행일이 오지 않은 문서에는 붙이지 않는다 */
export function isFreshDoc(doc: PolledDoc, now: number): boolean {
  const at = publishedBy(doc, now);
  return at !== null && now - at < 48 * 3_600_000;
}
