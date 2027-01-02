import { z } from "zod";
import { CHART_TIMEFRAME_KEYS } from "@/lib/chartRanges";

/** Query flag: live=1 */
export const liveFlagSchema = z
  .enum(["0", "1"])
  .optional()
  .transform((v) => v === "1");

export const bboxQuerySchema = z.object({
  west: z.coerce.number().min(-180).max(180).optional(),
  south: z.coerce.number().min(-90).max(90).optional(),
  east: z.coerce.number().min(-180).max(180).optional(),
  north: z.coerce.number().min(-90).max(90).optional(),
});

export const firmsFiresQuerySchema = z.object({
  west: z.coerce.number().min(-180).max(180).optional(),
  south: z.coerce.number().min(-90).max(90).optional(),
  east: z.coerce.number().min(-180).max(180).optional(),
  north: z.coerce.number().min(-90).max(90).optional(),
  days: z.coerce.number().int().min(1).max(5).optional().default(1),
  source: z.string().min(1).max(64).optional().default("VIIRS_SNPP_NRT"),
  max: z.coerce.number().int().min(1).max(900).optional().default(900),
  live: liveFlagSchema,
});

export const adsbMilQuerySchema = z.object({
  max: z.coerce.number().int().min(1).max(10_000).optional().default(10_000),
  /** all=전체(기본, 하위 호환) · core=정찰·급유·수송·전투만 */
  scope: z.enum(["all", "core"]).optional().default("all"),
  live: liveFlagSchema,
});

/** lat/lng 를 빼면 전 세계 스냅샷. 있으면 그 지점 주변만. */
export const adsbTrafficQuerySchema = z
  .object({
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
    dist: z.coerce.number().min(25).max(1500).optional().default(250),
    max: z.coerce.number().int().min(1).max(5000).optional().default(3000),
    live: liveFlagSchema,
  })
  .refine((data) => (data.lat == null) === (data.lng == null), {
    message: "lat과 lng는 함께 보내야 합니다",
    path: ["lat"],
  });

export const aisQuerySchema = z
  .object({
    max: z.coerce.number().int().min(1).max(3000).optional().default(250),
    seconds: z.coerce.number().int().min(1).max(20).optional().default(8),
    debug: liveFlagSchema,
    class: z.string().max(32).optional(),
    provider: z.enum(["openwaters", "aisstream", "marinetraffic", "auto"]).optional(),
    live: liveFlagSchema,
    bbox: z.string().optional(),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
    dist: z.coerce.number().min(25).max(1500).optional().default(250),
  })
  .refine((data) => (data.lat == null) === (data.lng == null), {
    message: "lat과 lng는 함께 보내야 합니다",
    path: ["lat"],
  });

/** 군용기·함정 페이드아웃 항적 — D1 이력만 읽는다(`/api/layers/mil-track-trails`) */
export const milTrailsQuerySchema = z.object({
  /** 궤적 시간 창 (시간). 최대 24 — MAP 페이드아웃 창과 같은 상한 */
  hours: z.coerce.number().int().min(1).max(24).optional().default(24),
});

/** theme=cyber|election 전용. 전쟁 등은 theme 없이 /api/gdelt → events[].eventTier */
export const GDELT_THEMES = ["cyber", "election"] as const;

export const gdeltQuerySchema = z.object({
  theme: z
    .enum(GDELT_THEMES, {
      error: "허용값: cyber, election (전쟁은 theme 아님 — /api/gdelt → eventTier)",
    })
    .optional(),
  live: liveFlagSchema,
  slices: z.coerce.number().int().min(1).max(48).optional(),
});

export const globeLodTierSchema = z.enum([
  "global",
  "continent",
  "regional",
  "near",
  "village",
]);

export const viewportPathsQuerySchema = z.object({
  layer: z.string().min(1).max(64).optional().default("railroads"),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  tier: globeLodTierSchema.optional().default("regional"),
  radius: z.coerce.number().min(0).max(80).optional().default(16),
  max: z.coerce.number().int().min(1).max(5000).optional(),
  maxScalerank: z.coerce.number().int().min(0).max(20).optional(),
  arterialMaxRank: z.coerce.number().int().min(0).max(20).optional(),
  viewerMode: z.enum(["conflict", "economy"]).optional().default("conflict"),
});

export const viewportPointsQuerySchema = z.object({
  layer: z.string().min(1).max(64).optional().default("airports"),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  tier: globeLodTierSchema.optional().default("regional"),
  radius: z.coerce.number().min(0).max(90).optional().default(16),
  max: z.coerce.number().int().min(1).max(5000).optional(),
  /** military-bases: comma-separated force ids (us,rok,japan,philippines,eastern-nato) */
  forces: z.string().max(80).optional(),
});

export const shipMovementsQuerySchema = z.object({
  lang: z.enum(["ko", "en"]).optional().default("ko"),
  week: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  view: z.enum(["map", "timeline"]).optional().default("timeline"),
  navy: z.string().max(32).optional(),
});

export const stockReactionQuerySchema = z.object({
  theater: z.string().min(1).max(64).optional().default("all"),
  ageMinutes: z.coerce.number().min(0).max(60 * 24 * 365).optional().default(0),
  anchorDate: z.string().max(32).optional(),
  anchorId: z.string().max(128).optional(),
  chokepointId: z.string().max(64).optional(),
  viewerMode: z.enum(["conflict", "economy"]).optional().default("conflict"),
  mode: z.enum(["reaction", "counterfactual"]).optional().default("reaction"),
});

/** 종목 차트 이력 — 심볼 + 공용 10단 기간(6H·1D·1W·1M·3M·6M·1Y·3Y·5Y·10Y) */
export const stockHistoryQuerySchema = z.object({
  symbol: z.string().min(1).max(24),
  timeframe: z.enum(CHART_TIMEFRAME_KEYS),
});

/** 매크로 데스크 차트 이력 — 공용 10단 기간(없으면 기본 1년) */
export const macroDeskQuerySchema = z.object({
  timeframe: z.enum(CHART_TIMEFRAME_KEYS).optional(),
});

/**
 * 공습 이력 시각+반경 검색.
 * - at + windowHours: 주장 시각 ±N시간
 * - 또는 from + to: 명시 구간
 */
export const airRaidHistoryQuerySchema = z
  .object({
    lat: z.coerce.number().min(-90).max(90),
    lng: z.coerce.number().min(-180).max(180),
    /** ISO 시각. windowHours와 함께 쓰면 ±window 구간 */
    at: z.string().min(8).max(40).optional(),
    windowHours: z.coerce.number().min(0.25).max(72).optional().default(1),
    from: z.string().min(8).max(40).optional(),
    to: z.string().min(8).max(40).optional(),
    radiusKm: z.coerce.number().min(1).max(200).optional().default(30),
    source: z.enum(["all", "neptun", "tzeva-adom"]).optional().default("all"),
    maxThreats: z.coerce.number().int().min(1).max(200).optional().default(50),
    maxAlerts: z.coerce.number().int().min(1).max(200).optional().default(80),
  })
  .superRefine((data, ctx) => {
    const hasRange = Boolean(data.from && data.to);
    const hasAt = Boolean(data.at);
    if (!hasRange && !hasAt) {
      ctx.addIssue({
        code: "custom",
        message: "at 또는 from+to 중 하나가 필요합니다",
        path: ["at"],
      });
    }
  });

export type FirmsFiresQuery = z.infer<typeof firmsFiresQuerySchema>;
export type AdsbMilQuery = z.infer<typeof adsbMilQuerySchema>;
export type AdsbTrafficQuery = z.infer<typeof adsbTrafficQuerySchema>;
export type AisQuery = z.infer<typeof aisQuerySchema>;
export type MilTrailsQuery = z.infer<typeof milTrailsQuerySchema>;
export type GdeltQuery = z.infer<typeof gdeltQuerySchema>;
export type ViewportPathsQuery = z.infer<typeof viewportPathsQuerySchema>;
export type ViewportPointsQuery = z.infer<typeof viewportPointsQuerySchema>;
export type ShipMovementsQuery = z.infer<typeof shipMovementsQuerySchema>;
export type StockReactionQuery = z.infer<typeof stockReactionQuerySchema>;
export type StockHistoryQuery = z.infer<typeof stockHistoryQuerySchema>;
export type MacroDeskQuery = z.infer<typeof macroDeskQuerySchema>;
export type AirRaidHistoryQueryParams = z.infer<typeof airRaidHistoryQuerySchema>;

/** Parse URLSearchParams with a Zod schema; returns 400 payload on failure. */
export function parseSearchParams<T extends z.ZodTypeAny>(
  searchParams: URLSearchParams,
  schema: T,
): { ok: true; data: z.infer<T> } | { ok: false; error: string; issues: z.ZodIssue[] } {
  const raw: Record<string, string> = {};
  searchParams.forEach((value, key) => {
    raw[key] = value;
  });
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Invalid query parameters",
      issues: parsed.error.issues,
    };
  }
  return { ok: true, data: parsed.data };
}
