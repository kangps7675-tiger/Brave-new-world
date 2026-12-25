/**
 * 편제 지휘부 ↔ 이미 받아 둔 실시간 속보 매칭 (드로어의 「최근 확인된 동향」).
 *
 * 추가 폴링 없음 — 지구본·시그널 탭이 이미 쓰는 항목(`StackItem`)을 그대로 걸러 보여 준다.
 * 규칙은 결정론적 낱말 매칭뿐이다.
 *  - 지휘부 이름·약어·본부 지명에서 토큰을 만든다(상위 지휘부 이름 포함).
 *  - 매칭된 항목을 최신순으로 최대 `limit`건.
 *  - 하나도 없으면 빈 배열 → 화면은 "최근 확인된 동향 없음"을 그대로 보여 준다.
 *
 * 순수 함수만 둔다(React·네트워크 없음).
 */

import { majorOobAncestry, majorOobNodeById, type MajorOobNode } from "@/data/majorMilitaryOob";
import { classifyMilitaryMovementItem, type MilitaryMovementKind } from "@/lib/militaryMovementSignal";

const STOP_WORDS = new Set([
  // 영문 일반어
  "the",
  "of",
  "and",
  "for",
  "forces",
  "force",
  "command",
  "command.",
  "headquarters",
  "hq",
  "navy",
  "army",
  "air",
  "air force",
  "space",
  "joint",
  "staff",
  "department",
  "ministry",
  "defense",
  "defence",
  "base",
  "naval",
  "station",
  "fleet",
  "group",
  "corps",
  "division",
  "united",
  "states",
  "republic",
  "korea",
  "japan",
  "china",
  "russia",
  // 한글 일반어
  "본부",
  "사령부",
  "막료감부",
  "총사령부",
  "참모부",
  "기지",
  "해군기지",
  "공군기지",
  "함대",
  "전단",
  "군단",
  "사단",
  "여단",
  "국방부",
  "합동참모본부",
  "해군",
  "육군",
  "공군",
  "우주군",
  "전략",
  "합동",
  "미국",
  "중국",
  "러시아",
  "한국",
  "일본",
  "북한",
  "이란",
  "영국",
  "프랑스",
  "인도",
]);

/** 서수 영단어 → 숫자 표기 별칭 (7th Fleet ↔ Seventh Fleet) */
const ORDINAL_TO_NUM: ReadonlyArray<[RegExp, string]> = [
  [/\bfirst\b/g, "1st"],
  [/\bsecond\b/g, "2nd"],
  [/\bthird\b/g, "3rd"],
  [/\bfourth\b/g, "4th"],
  [/\bfifth\b/g, "5th"],
  [/\bsixth\b/g, "6th"],
  [/\bseventh\b/g, "7th"],
  [/\beighth\b/g, "8th"],
  [/\bninth\b/g, "9th"],
  [/\btenth\b/g, "10th"],
];

function addNumericOrdinalVariants(tokens: Set<string>, value: string): void {
  for (const [re, num] of ORDINAL_TO_NUM) {
    if (re.test(value)) {
      const v = value.replace(re, num);
      if (v.length >= 2) tokens.add(v);
    }
  }
}

/** 노드 하나에서 검색 토큰을 만든다 — 일반 명사는 빼고 고유 이름·약어·지명만 남긴다 */
export function oobActivityTokens(node: MajorOobNode): string[] {
  const raw: string[] = [];
  const push = (s: string | undefined | null) => {
    const v = (s ?? "").trim();
    if (v) raw.push(v);
  };
  push(node.abbr);
  push(node.nameEn);
  push(node.nameKo);
  push(node.hqEn);
  push(node.hqKo);

  const tokens = new Set<string>();
  for (const value of raw) {
    // 괄호 안 약어·별칭도 토큰으로
    const parts = value.split(/[,·/()]/).map((s) => s.trim());
    for (const part of parts) {
      const lower = part.toLowerCase();
      if (!lower) continue;
      addNumericOrdinalVariants(tokens, lower);
      if (lower.length >= 3 && !STOP_WORDS.has(lower)) {
        // "US Seventh Fleet" 같은 긴 이름에서 일반어가 섞인 토큰은 건너뛴다
        if (!STOP_WORDS.has(lower)) tokens.add(lower);
      }
      for (const word of part.split(/\s+/)) {
        const w = word.trim().toLowerCase();
        if (w.length < 2) continue;
        if (STOP_WORDS.has(w)) continue;
        addNumericOrdinalVariants(tokens, w);
        // 한 글자 + 숫자 조합(예: "7함대")과 영문 고유어만
        if (/^[0-9]+[가-힣]+$/.test(w) || /^[가-힣]{2,}$/.test(w) || /^[a-z][a-z0-9-]{2,}$/.test(w)) {
          tokens.add(w);
        }
        // "제7함대" → "7함대" 별칭
        const noJe = w.replace(/^제(?=\d)/, "");
        if (noJe !== w && noJe.length >= 2) tokens.add(noJe);
      }
    }
  }
  return [...tokens];
}

/** 상위 지휘부까지 합친 토큰 (함대 이름만으로도 상위 사령부와 잡히게) */
export function oobActivityTokensWithAncestry(nodeId: string): string[] {
  const chain = majorOobAncestry(nodeId);
  const out = new Set<string>();
  // 자기 자신 → 직속 상위 순으로. 너무 넓어지는 루트(국방부)는 뺀다.
  for (let i = chain.length - 1; i >= Math.max(0, chain.length - 3); i -= 1) {
    const n = chain[i]!;
    if (n.parentId === null) continue;
    for (const t of oobActivityTokens(n)) out.add(t);
  }
  return [...out];
}

export type OobActivityMatch = {
  itemId: string;
  title: string;
  titleEn?: string;
  at: number;
  place: string;
  url?: string;
  matched: string;
  kind: MilitaryMovementKind | null;
};

export type OobActivityInput = {
  id: string;
  title?: string | null;
  titleEn?: string | null;
  detail?: string | null;
  detailEn?: string | null;
  at?: number | null;
  place?: string | null;
  url?: string | null;
};

/**
 * 지휘부 노드(사이트 묶음 가능)에 걸리는 이미 받아 둔 속보 항목.
 * 낱말 토큰이 맞고, 군사동향 분류기에 걸리는 항목만 — 아니면 거른다(잡음 방지).
 */
export function matchOobActivity(
  nodeIds: readonly string[],
  items: readonly OobActivityInput[],
  limit = 6,
): OobActivityMatch[] {
  const tokenByNode = new Map<string, string[]>();
  for (const id of nodeIds) {
    if (!majorOobNodeById(id)) continue;
    tokenByNode.set(id, oobActivityTokensWithAncestry(id));
  }
  const out: OobActivityMatch[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const text = [item.title, item.titleEn, item.detail, item.detailEn, item.place]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    if (!text) continue;
    let matched: string | null = null;
    for (const tokens of tokenByNode.values()) {
      for (const t of tokens) {
        if (t.length >= 2 && text.includes(t)) {
          matched = t;
          break;
        }
      }
      if (matched) break;
    }
    if (!matched) continue;
    const sig = classifyMilitaryMovementItem(item);
    if (!sig.isMilitaryMovement) continue;
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    out.push({
      itemId: item.id,
      title: item.title ?? item.titleEn ?? "",
      titleEn: item.titleEn ?? undefined,
      at: typeof item.at === "number" && Number.isFinite(item.at) ? item.at : 0,
      place: item.place ?? "",
      url: item.url ?? undefined,
      matched,
      kind: sig.kind,
    });
  }
  return out.sort((a, b) => b.at - a.at).slice(0, limit);
}
