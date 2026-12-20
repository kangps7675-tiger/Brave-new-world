import {
  AXIS_EDGES,
  AXIS_HUB_META,
  AXIS_NODES,
  axisRelationKindBlurb,
  axisRelationKindLabel,
  type AxisHubId,
} from "@/data/axisNetwork";
import {
  STRATEGIC_CORRIDORS,
  corridorStatusLabel,
  type CorridorCategory,
  type CorridorMode,
  type CorridorStatus,
  type StrategicCorridor,
} from "@/data/strategicCorridors";
import briPayload from "@/data/bri-trade-connectivity.json";
import dfcPayload from "@/data/us-dfc-supply-chain.json";
import { corridorIndicatorCoverage, getCorridorRank } from "@/lib/corridorRanks";

export type CorridorLang = "ko" | "en";

export type CorridorTextEntry = {
  id: string;
  name: string;
  category: CorridorCategory;
  categoryLabel: string;
  modeLabel: string;
  statusLabel: string;
  routeText: string;
  note: string | null;
  sources: string[];
  scalerank: number | null;
  indicatorLabel: string | null;
};

export type AxisLinkTextEntry = {
  id: string;
  label: string;
  relationLabel: string;
  blurb: string;
  hubsLabel: string;
  pairLabel: string;
};

export type BriTextEntry = {
  id: string;
  name: string;
  impactPct: number;
};

export type DfcTextEntry = {
  id: string;
  country: string;
  projectCount: number;
  committedLabel: string;
  topSector: string;
  topProject: string;
};

export type CorridorTextDirectory = {
  strategic: CorridorTextEntry[];
  strategicByCategory: { category: CorridorCategory; label: string; entries: CorridorTextEntry[] }[];
  axisLinks: AxisLinkTextEntry[];
  bri: {
    countries: BriTextEntry[];
    cities: BriTextEntry[];
    source: string;
    attribution: string;
    generatedAt: string;
  };
  dfc: {
    links: DfcTextEntry[];
    summary: {
      mappedCountries: number;
      mappedProjects: number;
      mappedCommitmentUsd: number;
    };
    source: string;
    attribution: string;
    generatedAt: string;
  };
};

const CATEGORY_ORDER: CorridorCategory[] = ["trade", "military-logistics", "sanctions-evasion"];

export const CORRIDOR_CATEGORY_LABEL: Record<CorridorCategory, { ko: string; en: string }> = {
  trade: { ko: "무역·물류 회랑", en: "Trade & logistics corridors" },
  "military-logistics": { ko: "군수·보급 회랑", en: "Military logistics corridors" },
  "sanctions-evasion": { ko: "제재 회피 회랑", en: "Sanctions-evasion corridors" },
};

const MODE_LABEL: Record<CorridorMode, { ko: string; en: string }> = {
  rail: { ko: "철도", en: "Rail" },
  sea: { ko: "해상", en: "Sea" },
  road: { ko: "도로", en: "Road" },
  mixed: { ko: "복합", en: "Mixed" },
};

function pick(lang: CorridorLang, ko: string, en: string): string {
  return lang === "en" ? en : ko;
}

function statusLabel(status: CorridorStatus, lang: CorridorLang): string {
  if (status === "operational") return pick(lang, "운영 중", "Operational");
  return corridorStatusLabel(status, lang) ?? status;
}

function waypointLabel(w: { lat: number; lng: number; name?: string }): string {
  return w.name?.trim() || `${w.lat.toFixed(2)}, ${w.lng.toFixed(2)}`;
}

/** 회랑의 이름 붙은 경유지를 "A → B → C"로 잇는다. 다구간이면 구간별 운송수단을 앞에 붙인다. */
export function corridorRouteText(corridor: StrategicCorridor, lang: CorridorLang): string {
  if (corridor.legs && corridor.legs.length > 0) {
    return corridor.legs
      .map((leg) => {
        const chain = leg.waypoints.map(waypointLabel).join(" → ");
        const mode = MODE_LABEL[leg.mode]?.[lang] ?? leg.mode;
        return `${mode}: ${chain}`;
      })
      .join(" · ");
  }
  if (corridor.waypoints.length === 0) {
    return pick(lang, "구간 정보 없음", "No route data");
  }
  return corridor.waypoints.map(waypointLabel).join(" → ");
}

function corridorEntry(corridor: StrategicCorridor, lang: CorridorLang): CorridorTextEntry {
  const rank = getCorridorRank(corridor.id);
  const coverage = rank ? corridorIndicatorCoverage(rank) : null;
  return {
    id: corridor.id,
    name: pick(lang, corridor.nameKo, corridor.nameEn),
    category: corridor.category,
    categoryLabel: CORRIDOR_CATEGORY_LABEL[corridor.category][lang],
    modeLabel: MODE_LABEL[corridor.mode]?.[lang] ?? corridor.mode,
    statusLabel: statusLabel(corridor.status, lang),
    routeText: corridorRouteText(corridor, lang),
    note: corridor.note ?? null,
    sources: corridor.sources,
    scalerank: rank?.scalerank ?? null,
    indicatorLabel: coverage
      ? pick(
          lang,
          `핵심 지표 ${coverage.available}/${coverage.total}`,
          `Core indicators ${coverage.available}/${coverage.total}`,
        )
      : null,
  };
}

function formatUsd(amountUsd: number): string {
  if (amountUsd >= 1e9) return `$${(amountUsd / 1e9).toFixed(1)}B`;
  if (amountUsd >= 1e6) return `$${(amountUsd / 1e6).toFixed(0)}M`;
  if (amountUsd >= 1e3) return `$${(amountUsd / 1e3).toFixed(0)}K`;
  return `$${Math.round(amountUsd).toLocaleString("en-US")}`;
}

type BriCountryLink = {
  id: string;
  nameEn: string;
  nameKo: string;
  impactPct: number;
};

type BriCityLink = {
  id: string;
  originCity: string;
  destCity: string;
  impactPct: number;
};

type DfcLink = {
  id: string;
  country: string;
  projectCount: number;
  committedUsd: number;
  topSector: string;
  topProject: string;
};

/** 54개 회랑·축 관계·BRI·DFC 자료를 텍스트 목록용으로 정리한다. 원본 데이터는 건드리지 않는다. */
export function buildCorridorTextDirectory(lang: CorridorLang = "ko"): CorridorTextDirectory {
  const strategic = STRATEGIC_CORRIDORS.map((c) => corridorEntry(c, lang));
  const strategicByCategory = CATEGORY_ORDER.map((category) => ({
    category,
    label: CORRIDOR_CATEGORY_LABEL[category][lang],
    entries: strategic.filter((e) => e.category === category),
  })).filter((group) => group.entries.length > 0);

  const axisLinks: AxisLinkTextEntry[] = AXIS_EDGES.map((edge) => {
    const a = AXIS_NODES[edge.a];
    const b = AXIS_NODES[edge.b];
    const fromName = a ? pick(lang, a.nameKo, a.nameEn) : edge.a;
    const toName = b ? pick(lang, b.nameKo, b.nameEn) : edge.b;
    const hubsLabel = edge.hubs
      .map((hub: AxisHubId) => {
        const meta = AXIS_HUB_META[hub];
        return meta ? pick(lang, meta.nameKo, meta.nameEn) : hub;
      })
      .join(" · ");
    return {
      id: edge.id,
      label: pick(lang, edge.labelKo, edge.labelEn),
      relationLabel: axisRelationKindLabel(edge.kind, lang),
      blurb: axisRelationKindBlurb(edge.kind, lang),
      hubsLabel,
      pairLabel: `${fromName} ↔ ${toName}`,
    };
  });

  const briCountryLinks = (briPayload.countryLinks as BriCountryLink[])
    .slice()
    .sort((a, b) => b.impactPct - a.impactPct)
    .map((row) => ({
      id: row.id,
      name: pick(lang, row.nameKo, row.nameEn),
      impactPct: row.impactPct,
    }));

  const briCityLinks = (briPayload.cityLinks as BriCityLink[])
    .slice()
    .sort((a, b) => b.impactPct - a.impactPct)
    .map((row) => ({
      id: row.id,
      name: `${row.originCity} → ${row.destCity}`,
      impactPct: row.impactPct,
    }));

  const dfcLinks = (dfcPayload.links as DfcLink[])
    .slice()
    .sort((a, b) => b.committedUsd - a.committedUsd)
    .map((row) => ({
      id: row.id,
      country: row.country,
      projectCount: row.projectCount,
      committedLabel: formatUsd(row.committedUsd),
      topSector: row.topSector,
      topProject: row.topProject,
    }));

  const dfcSummary = (dfcPayload as {
    summary: { mappedCountries: number; mappedProjects: number; mappedCommitmentUsd: number };
  }).summary;

  return {
    strategic,
    strategicByCategory,
    axisLinks,
    bri: {
      countries: briCountryLinks,
      cities: briCityLinks,
      source: String((briPayload as { source?: string }).source ?? ""),
      attribution: String((briPayload as { attribution?: string }).attribution ?? ""),
      generatedAt: String((briPayload as { generatedAt?: string }).generatedAt ?? ""),
    },
    dfc: {
      links: dfcLinks,
      summary: dfcSummary,
      source: String((dfcPayload as { source?: string }).source ?? ""),
      attribution: String((dfcPayload as { attribution?: string }).attribution ?? ""),
      generatedAt: String((dfcPayload as { generatedAt?: string }).generatedAt ?? ""),
    },
  };
}
