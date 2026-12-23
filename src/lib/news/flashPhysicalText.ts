/**
 * 속보 배지의 물리 근거 — 자료형과 문장. 무거운 의존이 없어 배지 판정(flashVerdict.ts)이 바로 쓴다.
 * 대조 규칙과 앵커는 `flashPhysical.ts`에 있다.
 */

import type { EvidenceSourceKind } from "@/lib/caseFile/sourceKind";
import type { EvidenceStrength, Verdict } from "@/lib/caseFile/types";
import type { FlashVerdict } from "@/lib/news/flashVerdict";

export type FlashPhysicalKind = Extract<EvidenceSourceKind, "firms" | "neptun" | "tzeva-adom" | "ukmto">;

export const FLASH_PHYSICAL_KINDS: readonly FlashPhysicalKind[] = ["firms", "neptun", "tzeva-adom", "ukmto"];

/** 사건 발생을 뒷받침한 센서 근거 한 건 (서버가 상한·거리·시간 강등을 거친 뒤의 값) */
export type FlashPhysicalEvidence = {
  kind: FlashPhysicalKind;
  strength: EvidenceStrength;
  /** 속보 지점에서 잰 거리(km). 경보 구역처럼 좌표가 없으면 null */
  distanceKm: number | null;
  /** 근거 시각 − 속보 시각(분). 근거가 뒤면 양수 */
  timeDeltaMinutes: number | null;
};

export type FlashPhysical = {
  /** 서버가 센서를 읽은 시각(ISO) */
  checkedAt: string;
  evidence: FlashPhysicalEvidence[];
  /** 못 읽은 센서 */
  unavailable: string[];
};

export type FlashPhysicalLookup = ReadonlyMap<string, FlashPhysical>;

export type FlashPhysicalAnchorKind = "strike" | "maritime";

export type FlashPhysicalAnchor = {
  id: string;
  lat: number;
  lng: number;
  /** epoch ms */
  at: number;
  kind: FlashPhysicalAnchorKind;
  /** UKMTO 경보 자신이면 UKMTO를 근거로 다시 세지 않는다 */
  selfUkmto?: boolean;
};

/** 배지에 붙는 물리 근거 기록 — 무엇이 근거였고, 판정을 어디서 올렸는지 */
export type FlashPhysicalBasis = {
  evidence: FlashPhysicalEvidence[];
  /** 사건 파일 규칙으로 읽은 「사건 발생」 판정 */
  occurrence: Verdict;
  /** 물리 근거가 배지를 올렸으면 올리기 전 판정, 아니면 null */
  raisedFrom: FlashVerdict | null;
};

const KIND_LABEL: Record<FlashPhysicalKind, { ko: string; en: string }> = {
  firms: { ko: "위성 열점(FIRMS)", en: "satellite heat (FIRMS)" },
  neptun: { ko: "공습 위협 항적(NEPTUN)", en: "air-threat track (NEPTUN)" },
  "tzeva-adom": { ko: "공습경보(Tzeva Adom)", en: "air-raid alert (Tzeva Adom)" },
  ukmto: { ko: "UKMTO 공격 경보", en: "UKMTO attack alert" },
};

export function flashPhysicalKindLabel(kind: FlashPhysicalKind, lang: "ko" | "en"): string {
  return KIND_LABEL[kind][lang];
}

function formatDelta(min: number, lang: "ko" | "en"): string {
  const sign = min >= 0 ? "+" : "−";
  const abs = Math.abs(Math.round(min));
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (lang === "en") {
    if (h === 0) return `${sign}${m} min`;
    return m === 0 ? `${sign}${h} h` : `${sign}${h} h ${m} min`;
  }
  if (h === 0) return `${sign}${m}분`;
  return m === 0 ? `${sign}${h}시간` : `${sign}${h}시간 ${m}분`;
}

/** 근거 한 건을 한 줄로 — 「위성 열점(FIRMS) 3.2km·+40분」 */
export function flashPhysicalEvidenceLine(e: FlashPhysicalEvidence, lang: "ko" | "en"): string {
  const parts: string[] = [];
  if (e.distanceKm != null) parts.push(`${Math.round(e.distanceKm * 10) / 10}km`);
  if (e.timeDeltaMinutes != null) parts.push(formatDelta(e.timeDeltaMinutes, lang));
  const label = flashPhysicalKindLabel(e.kind, lang);
  return parts.length ? `${label} ${parts.join("·")}` : label;
}

const WAS_KO: Record<FlashVerdict, string> = {
  confirmed: "확인이었고",
  likely: "유력이었고",
  solo: "단독 보도였고",
  nodata: "자료 없음이었고",
};

const TO_KO: Record<FlashVerdict, string> = {
  confirmed: "확인으로",
  likely: "유력으로",
  solo: "단독 보도로",
  nodata: "자료 없음으로",
};

const NAME_EN: Record<FlashVerdict, string> = {
  confirmed: "Confirmed",
  likely: "Likely",
  solo: "Single report",
  nodata: "No data",
};

/**
 * 배지 근거 줄에 덧붙이는 물리 근거 문장. 무엇이 잡혔는지, 그래서 판정을 올렸는지를 말한다.
 * 근거가 없으면 빈 문자열이다.
 */
export function flashPhysicalSentence(
  verdict: FlashVerdict,
  basis: FlashPhysicalBasis | undefined,
  lang: "ko" | "en",
): string {
  if (!basis || basis.evidence.length === 0) return "";
  const lines = basis.evidence.map((e) => flashPhysicalEvidenceLine(e, lang)).join(", ");
  const kinds = new Set(basis.evidence.map((e) => e.kind)).size;
  if (lang === "en") {
    const head = `Physical evidence at the same place and time: ${lines}.`;
    if (!basis.raisedFrom) return ` ${head}`;
    return ` ${head} Press reports alone gave ${NAME_EN[basis.raisedFrom]}; ${kinds > 1 ? `${kinds} different sensors` : "a sensor"} moved it up to ${NAME_EN[verdict]}.`;
  }
  const head = `같은 자리·시각의 물리 근거: ${lines}.`;
  if (!basis.raisedFrom) return ` ${head}`;
  return ` ${head} 보도로는 ${WAS_KO[basis.raisedFrom]}, ${kinds > 1 ? `서로 다른 센서 ${kinds}종이` : "센서 근거가"} 받쳐 ${TO_KO[verdict]} 올렸습니다.`;
}
