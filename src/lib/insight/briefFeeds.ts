import type { NewsStreamItem, NewsStreamPayload } from "@/lib/news/types";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { BRIEF_SECTIONS, buildKoreaBrief, type KoreaBrief } from "./koreaBrief";
import type { PrimarySourceInput } from "./primarySources";

/**
 * 사이트의 읽기 API(`/api/news-stream`, `/api/official-docs`)가 돌려준 JSON을 브리핑 재료로 바꾼다.
 *
 * 워커는 Next 앱의 RSS 파이프라인·D1 스냅샷 계산을 자기 안에 넣지 않고, 화면과 같은 주소에서 같은 자료를 받아
 * `buildKoreaBrief`에 넘긴다 — 화면에서 보는 브리핑과 메일이 어긋나지 않게. 응답 모양이 바뀌어도 여기서 걸러
 * 메일이 깨지지 않게 하고, 빠진 항목은 조용히 버린다(브리핑은 "없음"을 그대로 적는 설계다).
 */

const isText = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

/** `/api/news-stream` 응답 → 기사 목록. 확인 매체(verified)와 국영 매체(stateMedia)를 함께 쓴다. */
export function newsFromPayload(raw: unknown): NewsStreamItem[] {
  const payload = isObject(raw) ? (raw as Partial<NewsStreamPayload>) : null;
  if (!payload) return [];
  const rows = [
    ...(Array.isArray(payload.verified) ? payload.verified : []),
    ...(Array.isArray(payload.stateMedia) ? payload.stateMedia : []),
  ];
  const out: NewsStreamItem[] = [];
  for (const row of rows) {
    if (!isObject(row)) continue;
    const item = row as Partial<NewsStreamItem>;
    if (!isText(item.id) || !isText(item.title) || !isText(item.link) || !isText(item.pubDate) || !isText(item.source) || !isText(item.theater)) {
      continue;
    }
    out.push(item as NewsStreamItem);
  }
  return out;
}

/** `/api/official-docs` 응답 → 공식 문서 목록. 발행일이 없는 문서는 브리핑이 쓰지 않으므로 뺀다. */
export function docsFromPayload(raw: unknown): PolledDoc[] {
  const payload = isObject(raw) ? raw : null;
  const rows = payload && Array.isArray(payload.docs) ? payload.docs : [];
  const out: PolledDoc[] = [];
  for (const row of rows) {
    if (!isObject(row)) continue;
    const doc = row as Partial<PolledDoc>;
    if (!isText(doc.id) || !isText(doc.url) || !isText(doc.title) || !isText(doc.publishedAt) || !isText(doc.kind)) continue;
    out.push(doc as PolledDoc);
  }
  return out;
}

/**
 * 최근 문서를 「원문 1차 자료」 입력으로 바꾼다 — 관보·정부 발표문·팩트시트·싱크탱크 보고서.
 * 갈래 분류와 중복 제거는 `primarySources`가 하고, 여기서는 최근 것만 고른다(메일이 Gmail의 102KB에서 잘리지 않게).
 */
export function primarySourcesFromDocs(
  docs: readonly PolledDoc[],
  now: number,
  options: { days?: number; max?: number } = {},
): PrimarySourceInput[] {
  const days = options.days ?? 30;
  const max = options.max ?? 40;
  const since = now - days * 86_400_000;
  const fresh = docs
    .filter((d) => {
      const at = Date.parse(d.publishedAt ?? "");
      return Number.isFinite(at) && at >= since;
    })
    .sort((a, b) => Date.parse(b.publishedAt ?? "") - Date.parse(a.publishedAt ?? ""));
  const out: PrimarySourceInput[] = [];
  for (const d of fresh) {
    const title = d.titleKo?.trim() || d.title;
    // 어느 분야 문서인지 — 관보·법령을 「오늘 사건에 맞는 배경」으로만 싣는 판단에 쓴다(맞는 분야가 없으면 비운다)
    const section = BRIEF_SECTIONS.find((def) => def.docTopic.test(`${d.title} ${d.titleEn ?? ""} ${d.summary} ${d.tags}`))?.title;
    out.push({
      url: d.url,
      title,
      publisher: d.agency || d.issuerId,
      date: (d.publishedAt ?? "").slice(0, 10),
      section,
      kind: d.kind,
    });
    if (out.length >= max) break;
  }
  return out;
}

/** 화면과 같은 규칙(72시간 뉴스·14일 과거 근거 표시)으로 브리핑을 세운다. */
export function buildBriefFromFeeds(input: {
  news: readonly NewsStreamItem[];
  docs: readonly PolledDoc[];
  now: number;
  /** `en`이면 기사·문서 제목을 영어로 고른다(글로벌 판 메일) */
  lang?: "ko" | "en";
}): KoreaBrief {
  return buildKoreaBrief({ news: input.news, docs: input.docs, now: input.now, lang: input.lang });
}
