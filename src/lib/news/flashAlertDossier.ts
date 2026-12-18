/**
 * 위쪽 속보 배너 → 양피지 사건 파일.
 *
 * 배너를 누르면 지구본이 그 자리로 날아가는 것과 함께, 그 속보의 양피지 사건 파일(근거·교차검증 포함)을
 * 바로 연다. 사건 파일은 `NewsStreamItem` 한 건으로 여는데(`openNewsDossier`), 배너는 `deskItems`
 * (사건 스택)에서 왔으므로 같은 속보를 뉴스 목록(`deskNewsPool`)에서 다시 찾아 준다.
 *
 * 찾는 순서는 id → 원문 주소 → 제목이다. 못 찾으면 배너가 들고 있는 제목·본문·발행처·시각·주소로
 * 즉석에서 한 건을 만든다. 좌표는 배너가 맞춘 값을 쓰라고 호출부가 따로 넘긴다(여기엔 담지 않는다).
 */

import type { FlashAlert } from "@/lib/flashAlert";
import type { NewsStreamItem } from "@/lib/news/types";

/** 제목 비교용 키 — 대소문자·공백·문장부호 차이를 없앤다 */
export function dossierTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[\s"'`“”‘’.,!?:;·…\-–—()[\]{}]+/g, " ")
    .trim();
}

/**
 * 배너가 가리킨 속보를 뉴스 목록에서 찾는다.
 * id(뉴스 id) → 원문 주소 → 제목(원문·번역 제목 모두) 순으로 맞추고, 없으면 null.
 */
export function findNewsStreamItemForAlert(
  alert: Pick<FlashAlert, "newsId" | "url" | "title">,
  pool: readonly NewsStreamItem[],
): NewsStreamItem | null {
  const id = alert.newsId?.trim();
  if (id) {
    const hit = pool.find((n) => n.id === id);
    if (hit) return hit;
  }
  const url = alert.url?.trim();
  if (url) {
    const hit = pool.find((n) => n.link?.trim() === url);
    if (hit) return hit;
  }
  const key = dossierTitleKey(alert.title ?? "");
  if (key) {
    const hit = pool.find(
      (n) =>
        dossierTitleKey(n.title ?? "") === key ||
        (n.titleKo ? dossierTitleKey(n.titleKo) === key : false),
    );
    if (hit) return hit;
  }
  return null;
}

/**
 * 목록에 없는 배너 속보로 즉석 사건 파일의 씨앗(`NewsStreamItem`)을 만든다.
 * 발행 시각이 없거나 읽을 수 없으면 배너가 선 시각을 쓴다 — 사건 파일은 시각이 없으면 열리지 않는다.
 */
export function newsStreamItemFromAlert(alert: FlashAlert): NewsStreamItem {
  const published = alert.publishedAt?.trim();
  const at =
    published && Number.isFinite(Date.parse(published))
      ? published
      : new Date(alert.at).toISOString();
  return {
    id: alert.newsId?.trim() || alert.id,
    title: alert.title,
    link: alert.url?.trim() || "",
    source: alert.source?.trim() || "",
    pubDate: at,
    theater: "global",
    trustTier: 2,
    summary: alert.text?.trim() || undefined,
  };
}

/**
 * 배너 하나를 사건 파일로 열 때 쓸 뉴스 한 건 — 목록에서 찾으면 그것, 없으면 배너로 만든 것.
 */
export function newsStreamItemForAlert(
  alert: FlashAlert,
  pool: readonly NewsStreamItem[],
): NewsStreamItem {
  return findNewsStreamItemForAlert(alert, pool) ?? newsStreamItemFromAlert(alert);
}
