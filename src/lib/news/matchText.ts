/**
 * 근거(공식 문서·싱크탱크 분석·연관 사건)를 맞출 때 넘기는 글.
 *
 * 화면에 보이는 제목은 한국어 화면에서 번역문(`titleKo`)이다. 그 번역문만 매칭에 넘기면
 * 영어 고유명사가 사라져, 핵심어가 1~2개로 줄고 엉뚱한 문서가 붙거나(문턱이 낮아짐)
 * 같은 사안의 문서가 붙지 않는다(핵심어가 없음).
 *
 * 그래서 매칭에는 **화면 언어와 무관하게 원문(영어) 제목·본문을 함께** 넣는다.
 * 판정·표시에 쓰는 글은 그대로 두고, 이 함수의 결과만 `strictMatch` 계열에 넘긴다.
 *
 * 이 파일은 순수 함수만 둔다(React·네트워크·저장소 없음).
 */

import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsStreamItem } from "@/lib/news/types";
import { bridgeKoToEn } from "@/lib/news/koEnBridge";

type MatchTextPart = string | null | undefined;

function join(parts: readonly MatchTextPart[]): string {
  return parts
    .filter((part): part is string => Boolean(part && part.trim()))
    .map((part) => part.trim())
    .join(" ");
}

/**
 * 사건 한 건(스택 항목)의 매칭 글 — 화면 제목·본문과 원문 영어 제목·본문을 모두 담는다.
 * 같은 문장이 두 번 들어가도 핵심어는 집합으로 세므로 결과가 달라지지 않는다.
 * 원문 영어가 없는 한국어 단신은 `bridgeKoToEn`이 한국어 핵심 지명·기관·사안 낱말을
 * 대응 영문 정규 토큰으로 보태, 핵심어가 비어 근거가 빠지는 자리를 메운다.
 */
export function flashMatchText(
  item: Pick<StackItem, "title" | "detail" | "liveua"> & Partial<Pick<StackItem, "titleEn" | "detailEn">>,
): string {
  return bridgeKoToEn(
    join([
      item.title,
      item.titleEn,
      item.detail,
      item.detailEn,
      item.liveua?.title,
      item.liveua?.titleKo,
      item.liveua?.body,
      item.liveua?.bodyKo,
    ]),
  );
}

/** 뉴스 기사 한 건의 매칭 글 — 원문 제목·요약과 번역문을 함께 담는다. */
export function newsItemMatchText(
  item: Pick<NewsStreamItem, "title" | "summary"> & Partial<Pick<NewsStreamItem, "titleKo" | "bodyKo">>,
): string {
  return bridgeKoToEn(join([item.title, item.titleKo, item.summary, item.bodyKo]));
}
