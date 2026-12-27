/**
 * 인프라 정적 포인트의 커서 옆 정보 — 정유시설(oil-refinery) · 대형 댐(dam).
 *
 * 2026-12-27 필성 지시(「아 그리고 인프라는 콜아웃시 떠야함」 → 「인프라 콜아웃 말고
 * 커서 옆에 인프라 정보가 뜨는걸로 할까」): 지도에 영구 라벨을 깔지 않고, 마커에 커서를
 * 올리면(HoverCard = 커서 옆 카드, CursorHoverCard) 이름·종류·한 줄 의미·출처가 뜬다.
 * 누르면 같은 내용을 AnalysisPanel 「static-infra」 카드로 연다(카메라 비행 없음).
 *
 * 출처 표기는 infraStaticDatasets.ts 의 attribution 을 그대로 쓴다 — 지어낸 출처 0건.
 * React·DOM 없는 순수 함수만 둔다.
 */

import type { StaticPoint } from "@/data/geoTypes";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { infraStaticDataset, type InfraStaticDatasetId } from "@/lib/infraStaticDatasets";
import { staticKindLabel } from "@/lib/hoverLabels";
import { countryNameFor } from "@/lib/land/landMilitaryActivity";

export type InfraStaticFactRow = { label: string; value: string };

export type InfraStaticCallout = {
  /** 종류 + 국가 — 제목 아래 한 줄 */
  detail: string;
  /** 한 줄 「왜 중요한가」 — 매수·매도 의견 없음 */
  why: string;
  /** 정제능력·높이처럼 그 시설의 실제 사실 줄(커서 옆 카드용, 짧게) */
  facts: string;
  /** 출처 표기 — infraStaticDatasets.ts 의 attribution 그대로 */
  source: string;
};

/** 커서 옆 정보를 붙이는 static kind → 데이터셋 id */
const DATASET_BY_KIND: Record<string, InfraStaticDatasetId> = {
  "oil-refinery": "oil-refineries",
  dam: "dams",
};

/** 한 줄 「왜 중요한가」 — 범례(OSINT_LAYER_WHY)와 커서 옆 정보가 같은 문장을 쓴다 */
export const INFRA_CALLOUT_WHY: Record<string, { ko: string; en: string }> = {
  "oil-refinery": {
    ko: "공습·가동 중단 시 휘발유·디젤 가격 직결",
    en: "A strike or outage here feeds straight into gasoline and diesel prices.",
  },
  dam: {
    ko: "파괴·차단 시 전력·식수·하류 도시 마비",
    en: "Damage or a shutdown stalls power, drinking water and downstream cities.",
  },
};

export function isInfraCalloutKind(kind: string): boolean {
  return kind in DATASET_BY_KIND;
}

/** 이 종류의 데이터셋 attribution — 출처 표기 의무 문구 */
export function infraCalloutSource(kind: string): string | null {
  const id = DATASET_BY_KIND[kind];
  if (!id) return null;
  return infraStaticDataset(id)?.attribution ?? null;
}

function str(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function num(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/**
 * 나라 이름 표(landMilitaryActivity)에 없는 ISO3를 alpha-2 로 옮기는 표.
 * Intl.DisplayNames 는 alpha-3("IND")를 받지 않아(alpha-2 "IN" 만) 이 25개만 따로 둔다.
 */
const ISO3_TO_ISO2: Record<string, string> = {
  KWT: "KW",
  CUW: "CW",
  BHR: "BH",
  OMN: "OM",
  BRN: "BN",
  TTO: "TT",
  UZB: "UZ",
  TKM: "TM",
  AGO: "AO",
  URY: "UY",
  MKD: "MK",
  JAM: "JM",
  DOM: "DO",
  GAB: "GA",
  SLV: "SV",
  COG: "CG",
  LAO: "LA",
  NIC: "NI",
  MTQ: "MQ",
  SUR: "SR",
  ALB: "AL",
  LBR: "LR",
  PRY: "PY",
  ZMB: "ZM",
  CRI: "CR",
};

/** ISO3("IND")면 한국어·영어 나라 이름으로 — 이미 나라 이름이면("Uganda") 그대로 */
export function infraCountryName(raw: unknown, lang: LabelLanguage): string {
  const s = str(raw);
  if (!s) return "";
  if (/^[A-Z]{3}$/.test(s)) {
    const known = countryNameFor(s);
    const named = known ? known[lang === "en" ? "en" : "ko"] : "";
    if (named && named !== s) return named;
    const iso2 = ISO3_TO_ISO2[s];
    if (iso2) {
      try {
        const out = new Intl.DisplayNames([lang === "en" ? "en" : "ko"], { type: "region" }).of(iso2);
        if (out) return out;
      } catch {
        /* Intl 미지원 — 코드 그대로 */
      }
    }
  }
  return s;
}

/** 상세 카드·커서 옆 카드가 함께 쓰는 사실 행 — 있는 값만 */
export function infraStaticFactRows(
  point: Pick<StaticPoint, "kind" | "meta">,
  lang: LabelLanguage,
): InfraStaticFactRow[] {
  if (!isInfraCalloutKind(point.kind)) return [];
  const en = lang === "en";
  const m = point.meta ?? {};
  const rows: InfraStaticFactRow[] = [];
  const country = infraCountryName(m.country, lang);
  if (country) rows.push({ label: en ? "Country" : "국가", value: country });

  if (point.kind === "oil-refinery") {
    const cap = num(m.capacityBpd);
    if (cap != null) {
      rows.push({
        label: en ? "Refining capacity" : "정제능력",
        value: `${Math.round(cap).toLocaleString("en-US")} ${en ? "bbl/d" : "bbl/일"}`,
      });
    }
    const assetType = str(m.assetType);
    if (assetType) rows.push({ label: en ? "Type" : "유형", value: assetType });
    const owner = str(m.owner);
    if (owner) rows.push({ label: en ? "Operator" : "운영", value: owner });
  } else if (point.kind === "dam") {
    const damType = str(m.damType);
    if (damType) rows.push({ label: en ? "Type" : "형식", value: damType });
    const height = num(m.heightM);
    if (height != null) rows.push({ label: en ? "Height" : "높이", value: `${height} m` });
    const cap = num(m.capacityMcm);
    if (cap != null) {
      rows.push({
        label: en ? "Storage" : "저수량",
        value: `${cap.toLocaleString("en-US")} ${en ? "million m³" : "백만㎥"}`,
      });
    }
    const power = num(m.powerMw);
    if (power != null) {
      rows.push({
        label: en ? "Hydropower" : "수력",
        value: `${power.toLocaleString("en-US")} MW`,
      });
    }
    const river = str(m.river);
    if (river) rows.push({ label: en ? "River" : "강", value: river });
    const use = str(m.mainUse);
    if (use) rows.push({ label: en ? "Main use" : "주용도", value: use });
    const year = num(m.year);
    if (year != null) rows.push({ label: en ? "Completed" : "완공", value: String(Math.round(year)) });
  }
  return rows;
}

/** 커서 옆 카드·상세 카드에 쓸 정보 — 모르는 종류이면 null */
export function infraStaticCalloutFor(
  point: Pick<StaticPoint, "kind" | "meta">,
  lang: LabelLanguage,
): InfraStaticCallout | null {
  if (!isInfraCalloutKind(point.kind)) return null;
  const en = lang === "en";
  const why = INFRA_CALLOUT_WHY[point.kind]?.[en ? "en" : "ko"] ?? "";
  const source = infraCalloutSource(point.kind) ?? "";
  const country = infraCountryName(point.meta?.country, lang);
  const kindLabel = staticKindLabel(point.kind, lang);
  const countryLabel = en ? "Country" : "국가";
  const facts = infraStaticFactRows(point, lang)
    .filter((row) => row.label !== countryLabel)
    .slice(0, 3)
    .map((row) => `${row.label} ${row.value}`)
    .join(" · ");
  return {
    detail: [kindLabel, country].filter(Boolean).join(" · "),
    why,
    facts,
    source,
  };
}

/**
 * 인프라 마커를 눌렀을 때의 동작 — 「제자리 선택(카메라 고정)」인지 「비행 후 열기」인지.
 * 정유시설·대형 댐은 상세 카드만 열고 카메라는 그대로 둔다(2026-12-27: 원치 않는 flyTo 금지).
 */
export type InfraStaticClickPlan = "select-in-place" | "fly";

export function infraStaticClickPlan(kind: string): InfraStaticClickPlan {
  return isInfraCalloutKind(kind) ? "select-in-place" : "fly";
}
