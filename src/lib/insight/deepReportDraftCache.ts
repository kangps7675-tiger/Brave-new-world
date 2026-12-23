import type { DispatchDb } from "./dailyBriefingDispatch";
import type { DeepDraftKey, DeepDraftStore } from "./deepReportAiNarrative";
import type { DeepNarrative, NarrativeSection, NarrativeSource } from "./deepReportNarrative";

/**
 * 같은 날·분야·언어의 심층 보고서 원고를 D1에 남겨 두고 다시 쓴다.
 *
 * 왜: 확인 직후에는 고른 분야(최대 7개)마다 한 통이 나가고, 정기 보고서는 같은 분야를 고른
 * 구독자 수만큼 나간다. 언어별로 한 번만 쓰지만, 10분 크론의 재시도나 같은 날 재발송(`force`)에서
 * 같은 원고를 또 부르면 값만 나가고 글이 달라진다. (날짜, 분야, 언어) 하나에 원고 하나를 둔다.
 *
 * 지키는 것
 *  - 표가 없거나(마이그레이션 전 배포) D1이 잠깐 실패해도 발송은 그대로 간다. 읽기·쓰기 실패는 조용히 넘긴다.
 *  - 저장된 JSON은 우리가 쓴 값이지만, 모양이 어긋나면(절이 6개가 아니거나 출처에 주소가 없으면)
 *    그 원고를 쓰지 않고 새로 쓴다. 남의 데이터가 메일에 실리지 않게.
 *  - 같은 키에 이미 원고가 있으면 덮어쓰지 않는다. 그날 처음 쓴 원고가 그날의 원고다.
 */

/** 한국시간 날짜 키 — 크론 시각(22:30 UTC)은 이미 다음 날 07:30 KST다 */
export function deepDraftKeyOf(now: number, category: string, lang: "ko" | "en"): DeepDraftKey {
  const kst = new Date(now + 9 * 3_600_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    dateKey: `${kst.getUTCFullYear()}-${pad(kst.getUTCMonth() + 1)}-${pad(kst.getUTCDate())}`,
    category,
    lang,
  };
}

function str(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** 저장해 둔 원고 JSON을 읽는다. 모양이 어긋나면 null — 그 원고는 쓰지 않는다 */
export function parseStoredNarrative(raw: string): DeepNarrative | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const notice = str(row.notice, 4_000);
  const summaryHeading = str(row.summaryHeading, 120);
  const summary = str(row.summary, 8_000);
  const sourcesHeading = str(row.sourcesHeading, 120);
  if (!notice || !summaryHeading || !summary || !sourcesHeading) return null;
  if (!Array.isArray(row.sections) || row.sections.length !== 6) return null;
  const sections: NarrativeSection[] = [];
  for (const item of row.sections) {
    if (!item || typeof item !== "object") return null;
    const sec = item as Record<string, unknown>;
    const heading = str(sec.heading, 200);
    const paragraphs = Array.isArray(sec.paragraphs)
      ? sec.paragraphs.map((p) => str(p, 8_000)).filter(Boolean)
      : [];
    if (!heading || paragraphs.length === 0) return null;
    sections.push({ n: str(sec.n, 4) || String(sections.length + 1), heading, paragraphs });
  }
  if (!Array.isArray(row.sources)) return null;
  const sources: NarrativeSource[] = [];
  for (const item of row.sources) {
    if (!item || typeof item !== "object") return null;
    const src = item as Record<string, unknown>;
    const url = str(src.url, 1_000);
    const n = Number(src.n);
    const org = str(src.org, 200);
    const title = str(src.title, 400);
    const date = str(src.date, 40);
    const note = str(src.note, 200);
    if (!Number.isFinite(n) || n <= 0 || !/^https?:\/\//i.test(url) || !org || !title) return null;
    sources.push({ n, org, title, date, url, note });
  }
  const researchOrgs = Number(row.researchOrgs);
  const researchQuotes = Number(row.researchQuotes);
  return {
    notice,
    summaryHeading,
    summary,
    sections,
    sourcesHeading,
    sources,
    researchOrgs: Number.isFinite(researchOrgs) ? researchOrgs : 0,
    researchQuotes: Number.isFinite(researchQuotes) ? researchQuotes : 0,
  };
}

/** D1 원고 저장소 — 표나 연결이 없으면 읽기는 null, 쓰기는 조용히 실패한다 */
export function d1DeepDraftStore(db: DispatchDb, log: (message: string) => void = () => {}): DeepDraftStore {
  return {
    async get(key) {
      try {
        const row = await db
          .prepare(`SELECT narrative_json FROM deep_report_drafts WHERE date_key = ?1 AND category = ?2 AND lang = ?3`)
          .bind(key.dateKey, key.category, key.lang)
          .first<{ narrative_json: string }>();
        if (!row?.narrative_json) return null;
        return parseStoredNarrative(row.narrative_json);
      } catch (error) {
        log(`deep report: draft cache read skipped — ${error instanceof Error ? error.message : "unknown"}`);
        return null;
      }
    },
    async put(key, narrative, meta) {
      try {
        await db
          .prepare(
            `INSERT INTO deep_report_drafts (date_key, category, lang, narrative_json, source, model, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
             ON CONFLICT(date_key, category, lang) DO NOTHING`,
          )
          .bind(
            key.dateKey,
            key.category,
            key.lang,
            JSON.stringify(narrative),
            meta?.source ?? "ai",
            meta?.model ?? null,
            new Date().toISOString(),
          )
          .run();
      } catch (error) {
        log(`deep report: draft cache write skipped — ${error instanceof Error ? error.message : "unknown"}`);
      }
    },
  };
}

/** 테스트·단일 실행용 메모리 저장소 — 프로세스가 끝나면 사라진다 */
export function memoryDeepDraftStore(): DeepDraftStore & { keys: () => string[] } {
  const rows = new Map<string, DeepNarrative>();
  const id = (key: DeepDraftKey) => `${key.dateKey}|${key.category}|${key.lang}`;
  return {
    async get(key) {
      return rows.get(id(key)) ?? null;
    },
    async put(key, narrative) {
      if (!rows.has(id(key))) rows.set(id(key), narrative);
    },
    keys: () => [...rows.keys()],
  };
}
