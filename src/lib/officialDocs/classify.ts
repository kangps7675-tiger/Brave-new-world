import type { DocKind, DocWeight } from "@/data/officialDocs";

/** 제목만 보고 문서 종류를 짐작한다. 확정이 아니라 후보 정렬용이고, 승인할 때 사람이 고친다. */
export function classifyDocKind(title: string): DocKind {
  const t = title.toLowerCase();
  // 남이 낸 공동성명을 반박·비난·논평하는 글("MOFA refutes … China-Gabon joint statement")은 합의문이 아니라 한쪽의 성명이다.
  if (/\b(refut\w*|reject\w*|condemn\w*|respon\w+|protest\w*)\b/.test(t) && /\bjoint (statement|declaration|communiqu[eé])\b/.test(t)) return "statement";
  if (/\b(joint (statement|declaration|communiqu[eé])|communiqu[eé]|summit declaration)\b|공동성명|공동선언|공동 ?발표/.test(t)) return "joint-statement";
  if (/\bfact ?sheet\b|팩트시트/.test(t)) return "factsheet";
  // «통화정책»(monetary policy)의 통화를 회담 요약으로 읽지 않는다 — 전화 통화·통화 요약만
  if (/\b(readout|telephone conversation|phone (call|conversation)|call with|talks (with|between))\b|회담 결과|회담 요약|통화(?!\s?(?:정책|량|가치|단위))/.test(t)) return "readout";
  // 의회 조사기관의 브리핑은 기자회견(briefing)보다 먼저 알아본다("Research briefing"·"Library briefing"·"Briefing paper")
  if (/\b(research briefing\w*|library briefing\w*|briefing paper\w*|policy briefing\w*|issue brief\w*|in focus|in brief|research note\w*|discussion paper\w*)\b/i.test(t)) return "briefing";
  // 워킹페이퍼·보고서·감사보고서. "report" 낱말 하나만으로는 가르지 않는다("reports progress" 같은 동사와 섞인다)
  if (/\b(working paper\w*|research paper\w*|policy paper\w*|annual report|quarterly report|technical report|staff report|assessment report|special report|committee report|report to (the )?(congress|parliament|assembly)|reports? (on|to)\b|study|evaluation|audit|white paper|green paper)\b/i.test(t)) return "report";
  // "agreement"라는 단어만으로는 조약으로 보지 않는다("Paris Agreement"를 말하는 기사, "reach agreement"인 합의 소식이 섞인다).
  if (/\b(treaty|memorandum of understanding|convention on|free trade agreement)\b|\bagreement (signed|between|on the|with)\b|\b(signing|ratification|approval) of (the )?[\w' -]{0,60}agreement\b|조약|협정/.test(t)) return "treaty";
  if (/\b(remarks|speech|press conference|press briefing|briefing|address|interview|op-?ed)\b|연설|기자회견|브리핑|인터뷰/.test(t)) return "remarks";
  if (/\bstatement\b|성명|입장/.test(t)) return "statement";
  return "press-release";
}

/** 문서가 누구의 무게로 서는지. 합의문서와 일방 발표, 개인 발언을 같은 무게로 보이지 않게 한다. */
export function weightOf(kind: DocKind): DocWeight {
  if (kind === "joint-statement" || kind === "treaty") return "agreed";
  if (kind === "remarks") return "remarks";
  return "unilateral";
}

export const KIND_KO: Record<DocKind, string> = {
  factsheet: "팩트시트",
  "joint-statement": "공동성명",
  readout: "회담 요약",
  statement: "성명",
  "press-release": "보도자료",
  remarks: "발언·기자회견",
  treaty: "조약·협정",
  report: "보고서",
  briefing: "조사 브리핑",
};

export const WEIGHT_KO: Record<DocWeight, string> = {
  agreed: "합의 문서",
  unilateral: "한쪽이 낸 발표",
  remarks: "개인 발언",
};
