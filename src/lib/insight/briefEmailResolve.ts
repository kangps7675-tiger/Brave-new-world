import { linkEntry } from "@/data/koreaLinkMap";
import type { EmailRef } from "./koreaCardEmail";

/**
 * 한국 연결 지도의 항목 id → 메일에서 쓸 출처 한 줄.
 *
 * 브리핑의 사실 문장은 지도 항목 id를 달고 나오고, 메일은 그 id를 주소·이름·확인일로 바꿔 근거 카드를 만든다.
 * 확인하지 못한 항목(unverified)·출처가 없는 항목은 null — 메일에 근거처럼 싣지 않는다.
 * (앱 별칭을 쓰는 유일한 자리다. 나머지 메일 모듈은 상대 경로만 쓴다 — 워커 번들이 이 파일만 alias로 푼다.)
 */
export function resolveBriefRef(id: string): EmailRef | null {
  const entry = linkEntry(id);
  const source = entry?.sources[0];
  if (!entry || !source || entry.confidence === "unverified") return null;
  return {
    confidence: entry.confidence,
    sourceName: source.name,
    url: source.url,
    retrievedAt: source.retrievedAt,
    label: entry.labelKo,
  };
}
