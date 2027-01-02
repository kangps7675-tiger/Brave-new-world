/**
 * 라이브 쇼릴(지휘관 자동 순회) 정류장 — 지금 실제로 들어와 있는 데이터에서만
 * 위험도·신선도 상위 1~3건을 고른다. 유료 API·LLM 호출 없음.
 *
 *  - 수렴 경보(실제 3축 이상 경보 저장소) → 교전·속보 순으로 점수를 매긴다.
 *  - 시각·좌표가 없거나 오래된(48시간 밖) 항목은 고르지 않는다.
 *  - 요약 한 줄은 원본 레코드의 실제 필드만 이어 붙인다(숫자·문구를 지어내지 않음).
 */

import type {
  OntologyBreakingInput,
  OntologyConvergenceInput,
  OntologyEventInput,
} from "@/lib/ontology/buildEntityGraph";
import { pickOfficialVideo } from "@/lib/officialVideo/matchOfficialVideo";
import type { OfficialVideo } from "@/lib/officialVideo/officialVideo";

export const SHOWREEL_INTERVAL_MS = 12_000;
export const SHOWREEL_MAX_STOPS = 3;
export const SHOWREEL_LOOKBACK_MS = 48 * 60 * 60 * 1000;
export const SHOWREEL_CONVERGENCE_WINDOW_MS = 24 * 60 * 60 * 1000;
export const SHOWREEL_FLY_DURATION_MS = 1600;
export const SHOWREEL_MIN_SEPARATION_KM = 120;

export type ShowreelStopKind = "convergence" | "breaking" | "clash";

export type ShowreelStop = {
  id: string;
  /** 온톨로지 그래프의 노드 id (event:… · breaking:… · convergence:…) */
  nodeId: string;
  kind: ShowreelStopKind;
  lat: number;
  lng: number;
  title: string;
  titleEn: string;
  /** 핵심 1줄 수치·원문 요약 (한국어) */
  summaryKo: string;
  summaryEn: string;
  at: number | null;
  score: number;
  source?: string;
  url?: string;
  /** flyTo 목표 고도(지구본 반경 배수) */
  altitude: number;
  /** 이 정류장에 붙는 공식 공개(DVIDS) 영상 — 확인된 카탈로그에서만 고른다 */
  officialVideo?: OfficialVideo;
};

export type SelectShowreelStopsInput = {
  now: number;
  convergence?: readonly OntologyConvergenceInput[];
  breaking?: readonly (OntologyBreakingInput & { sourceLabel?: string; verdict?: string })[];
  events?: readonly (OntologyEventInput & { eventTier?: string | null })[];
  max?: number;
};

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

const pad2 = (n: number) => (n < 10 ? `0${n}` : String(n));

/** 한국 시간 MM-DD HH:mm — 원본 시각을 그대로 표기 */
export function formatShowreelKst(ms: number | null | undefined): string {
  if (typeof ms !== "number" || !Number.isFinite(ms)) return "--";
  const d = new Date(ms + KST_OFFSET_MS);
  return `${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
}

function finiteCoord(lat: unknown, lng: unknown): { lat: number; lng: number } | null {
  if (typeof lat !== "number" || typeof lng !== "number") return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

function parseEpoch(value: number | string | null | undefined): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string" || !value.trim()) return null;
  const t = Date.parse(value);
  return Number.isFinite(t) ? t : null;
}

function roughKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = (a.lat - b.lat) * 111;
  const dLng = (a.lng - b.lng) * 111 * Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180));
  return Math.hypot(dLat, dLng);
}

function firstLine(text: string | null | undefined, max = 70): string {
  if (typeof text !== "string") return "";
  const line = text.replace(/\s+/g, " ").trim();
  if (!line) return "";
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
}

const VERDICT_KO: Record<string, string> = {
  confirmed: "확인",
  likely: "유력",
  solo: "단독",
  nodata: "자료 없음",
};
const VERDICT_EN: Record<string, string> = {
  confirmed: "confirmed",
  likely: "likely",
  solo: "single source",
  nodata: "no supporting data",
};

/**
 * 상위 1~3건 정류장을 고른다. 결정론적이며 입력이 같으면 같은 결과다.
 */
export function selectShowreelStops(input: SelectShowreelStopsInput): ShowreelStop[] {
  const now = typeof input.now === "number" && Number.isFinite(input.now) ? input.now : Date.now();
  const max = Math.max(1, Math.min(SHOWREEL_MAX_STOPS, Math.floor(input.max ?? SHOWREEL_MAX_STOPS)));
  const candidates: ShowreelStop[] = [];

  /* 1) 수렴 경보 — 가장 위험한 실제 경보 */
  for (const t of input.convergence ?? []) {
    if (!t?.id || !Number.isFinite(t.at)) continue;
    const coord = finiteCoord(t.lat, t.lng);
    if (!coord) continue;
    const age = now - t.at;
    if (age < -5 * 60_000 || age > SHOWREEL_CONVERGENCE_WINDOW_MS) continue;
    const axesKo = (t.axesKo ?? []).filter(Boolean);
    const axesEn = (t.axesEn ?? []).filter(Boolean);
    const axisCount = Number.isFinite(t.axisCount) ? t.axisCount : axesKo.length;
    const tierKo = t.tier === "critical" ? "위험" : "경계";
    const tierEn = t.tier === "critical" ? "critical" : "elevated";
    const factKo = firstLine(t.factKo || t.titleKo, 70);
    const factEn = firstLine(t.factEn || t.titleEn, 70);
    const recency = Math.max(0, 12 - age / (2 * 3_600_000));
    const officialVideo = pickOfficialVideo([t.titleKo, t.titleEn, t.factKo, t.factEn]) ?? undefined;
    candidates.push({
      id: `convergence:${t.id}`,
      nodeId: `convergence:${t.id}`,
      kind: "convergence",
      lat: coord.lat,
      lng: coord.lng,
      title: t.titleKo || `${t.nameKo} 수렴 경보`,
      titleEn: t.titleEn || `${t.nameEn} convergence alert`,
      summaryKo: `${factKo}${factKo ? " · " : ""}${tierKo} · 독립 축 ${axisCount}개(${axesKo.slice(0, 3).join("·") || "—"}) · ${formatShowreelKst(t.at)}`,
      summaryEn: `${factEn}${factEn ? " · " : ""}${tierEn} · ${axisCount} independent axes (${axesEn.slice(0, 3).join("·") || "—"}) · ${formatShowreelKst(t.at)}`,
      at: t.at,
      score: 100 + (t.tier === "critical" ? 20 : 10) + axisCount * 3 + recency,
      source: "수렴 경보",
      altitude: 0.52,
      ...(officialVideo ? { officialVideo } : {}),
    });
  }

  /* 2) 속보 — 최근 48시간, 실제 좌표가 있는 것 */
  for (const item of input.breaking ?? []) {
    if (!item?.id || typeof item.title !== "string" || !item.title.trim()) continue;
    if (!Number.isFinite(item.at)) continue;
    const coord = finiteCoord(item.lat, item.lng);
    if (!coord) continue;
    const age = now - item.at;
    if (age < -5 * 60_000 || age > SHOWREEL_LOOKBACK_MS) continue;
    const freshBonus = age <= 6 * 3_600_000 ? 25 : age <= 24 * 3_600_000 ? 15 : 5;
    const verdict = typeof item.verdict === "string" ? item.verdict : "";
    const verdictBonus = verdict === "confirmed" ? 9 : verdict === "likely" ? 5 : 0;
    const sourceLabel = (item.sourceLabel || item.source || "속보").trim();
    const detail = firstLine(item.detail ?? "", 64);
    const detailEn = firstLine(item.detailEn ?? "", 64);
    const verdictKo = VERDICT_KO[verdict];
    const verdictEn = VERDICT_EN[verdict];
    const place = (item.place ?? "").trim();
    const metaKo = [sourceLabel, formatShowreelKst(item.at), verdictKo, place].filter(Boolean).join(" · ");
    const metaEn = [sourceLabel, formatShowreelKst(item.at), verdictEn, place].filter(Boolean).join(" · ");
    const officialVideo = pickOfficialVideo([item.title, item.titleEn, item.detail, item.detailEn]) ?? undefined;
    candidates.push({
      id: `breaking:${item.id}`,
      nodeId: `breaking:${item.id}`,
      kind: "breaking",
      lat: coord.lat,
      lng: coord.lng,
      title: item.title.trim(),
      titleEn: (item.titleEn || item.title).trim(),
      summaryKo: detail ? `${metaKo} — ${detail}` : metaKo,
      summaryEn: detailEn || detail ? `${metaEn} — ${detailEn || detail}` : metaEn,
      at: item.at,
      score: 55 + freshBonus + verdictBonus,
      source: sourceLabel,
      url: item.url,
      altitude: 0.6,
      ...(officialVideo ? { officialVideo } : {}),
    });
  }

  /* 3) 교전 사건 — 실제 tensionScore·severity 기반 */
  for (const ev of input.events ?? []) {
    if (!ev?.id) continue;
    const coord = finiteCoord(ev.lat, ev.lng);
    if (!coord) continue;
    const at = parseEpoch(ev.createdAt) ?? parseEpoch(ev.eventDate);
    if (at != null) {
      const age = now - at;
      if (age > SHOWREEL_LOOKBACK_MS || age < -5 * 60_000) continue;
    }
    const tier = typeof ev.eventTier === "string" ? ev.eventTier : "";
    const category = (ev.category ?? "").trim();
    const isClash = tier === "war" || category === "Battles" || category === "Violence against civilians";
    if (!isClash) continue;
    const tension = typeof ev.tensionScore === "number" && Number.isFinite(ev.tensionScore) ? ev.tensionScore : 0;
    const severity = typeof ev.severity === "number" && Number.isFinite(ev.severity) ? ev.severity : 0;
    const recency = at != null ? Math.max(0, 12 - Math.max(0, now - at) / (4 * 3_600_000)) : 0;
    const country = (ev.country ?? "").trim();
    const title = (ev.title ?? "").trim() || `${category || "교전"}${country ? ` · ${country}` : ""}`;
    const summaryKo = [category || null, severity ? `심각도 ${severity}` : null, tension ? `긴장도 ${Math.round(tension)}` : null, country || null, at != null ? formatShowreelKst(at) : null]
      .filter(Boolean)
      .join(" · ");
    const summaryEn = [category || null, severity ? `severity ${severity}` : null, tension ? `tension ${Math.round(tension)}` : null, country || null, at != null ? formatShowreelKst(at) : null]
      .filter(Boolean)
      .join(" · ");
    const officialVideo = pickOfficialVideo([title, category]) ?? undefined;
    candidates.push({
      id: `event:${ev.id}`,
      nodeId: `event:${ev.id}`,
      kind: "clash",
      lat: coord.lat,
      lng: coord.lng,
      title,
      titleEn: title,
      summaryKo,
      summaryEn,
      at,
      score: 34 + tension * 0.45 + severity * 2 + recency,
      source: "GDELT/ACLED",
      url: ev.sourceUrl ?? undefined,
      altitude: 0.74,
      ...(officialVideo ? { officialVideo } : {}),
    });
  }

  /* 정렬 — 점수 내림차순, 동점은 최신, 그다음 id */
  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const at = a.at ?? 0;
    const bt = b.at ?? 0;
    if (bt !== at) return bt - at;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

  const picked: ShowreelStop[] = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    if (picked.length >= max) break;
    if (seen.has(c.id)) continue;
    // 같은 장소를 연달아 비행하지 않는다 — 가깝면 건너뛰고 다음 후보로 채운다
    if (picked.some((p) => roughKm(p, c) < SHOWREEL_MIN_SEPARATION_KM)) continue;
    seen.add(c.id);
    picked.push(c);
  }
  // 서로 가까워 덜 채워졌으면, 남은 후보로 상한까지 채운다
  if (picked.length < max) {
    for (const c of candidates) {
      if (picked.length >= max) break;
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      picked.push(c);
    }
  }
  return picked;
}
