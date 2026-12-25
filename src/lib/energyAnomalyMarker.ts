/**
 * 에너지 시설 지진·열점 이상을 지구본 위 마커로 그리는 재료.
 *
 * 마커는 이상이 잡힌 시설의 실제 좌표(anomaly.lat/lng)에만 선다. 평시에는 목록이 비어
 * 마커가 하나도 없다. 라벨에는 시설 이름·시설 종류·어떤 이상인지·시각·출처가 한눈에 들어온다.
 */
import type {
  EnergyAnomaly,
  EnergyAnomalyKind,
  EnergyAnomalySeverity,
  EnergyFacilityType,
} from "@/lib/energyAnomaly";
import { applyCalloutPlacement, placeCallout } from "@/lib/mapCalloutPlacement";
import { safeHttpUrl } from "@/lib/safeHttpUrl";

export type EnergyAnomalyHtmlMarker = {
  markerId: string;
  displayKind: "energy-anomaly-html";
  anomalyId: string;
  /** 시설 좌표 — 마커가 서는 자리 */
  lat: number;
  lng: number;
  facilityId: string;
  facilityName: string;
  facilityNameKo: string;
  facilityType: EnergyFacilityType;
  countryCode: string;
  kind: EnergyAnomalyKind;
  severity: EnergyAnomalySeverity;
  magnitudeOrFrp: number;
  distanceKm: number;
  occurredAt: string;
  sourceUrl: string;
  /** 같은 시설에 잡힌 다른 이상 수 */
  extraCount: number;
};

/** 이상이 없을 때 돌려주는 고정 배열 — 지도가 다시 그려지지 않게 참조를 고정한다. */
export const EMPTY_ENERGY_ANOMALY_MARKERS: EnergyAnomalyHtmlMarker[] = [];

const FACILITY_TYPE_LABEL: Record<EnergyFacilityType, { ko: string; en: string }> = {
  nuclear: { ko: "원전", en: "Nuclear plant" },
  refinery: { ko: "정유·석유처리", en: "Refinery" },
  "lng-terminal": { ko: "LNG 터미널", en: "LNG terminal" },
  "oil-terminal": { ko: "석유 터미널", en: "Oil terminal" },
  "export-port": { ko: "수출항", en: "Export port" },
  "subsea-cable": { ko: "해저케이블", en: "Subsea cable" },
};

export function facilityTypeLabel(type: EnergyFacilityType, lang: "ko" | "en"): string {
  return FACILITY_TYPE_LABEL[type]?.[lang] ?? type;
}

export function severityLabel(severity: EnergyAnomalySeverity, lang: "ko" | "en"): string {
  if (lang === "en") return severity === "critical" ? "critical" : "warning";
  return severity === "critical" ? "심각" : "경고";
}

function formatDistance(distanceKm: number): string {
  const rounded = Math.round(distanceKm * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function formatFrp(frp: number): string {
  const rounded = Math.round(frp * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/** "지진 M5.8 · 반경 18km" / "고열점 이상 · FRP 120MW · 반경 3km" */
export function energyAnomalySummary(
  anomaly: Pick<EnergyAnomaly, "kind" | "magnitudeOrFrp" | "distanceKm">,
  lang: "ko" | "en",
): string {
  const km = formatDistance(anomaly.distanceKm);
  if (anomaly.kind === "seismic") {
    const mag = anomaly.magnitudeOrFrp.toFixed(1);
    return lang === "en" ? `Earthquake M${mag} · ${km} km away` : `지진 M${mag} · 반경 ${km}km`;
  }
  const frp = formatFrp(anomaly.magnitudeOrFrp);
  return lang === "en"
    ? `Thermal anomaly · FRP ${frp} MW · ${km} km away`
    : `고열점 이상 · FRP ${frp}MW · 반경 ${km}km`;
}

export function energyAnomalySourceLabel(kind: EnergyAnomalyKind, lang: "ko" | "en" = "ko"): string {
  if (kind === "seismic") return lang === "en" ? "US Geological Survey (USGS)" : "미 지질조사국(USGS)";
  return lang === "en" ? "NASA Satellite Thermal" : "미 항공우주국(NASA) 위성 열점";
}

/** "12-18 10:12 UTC" */
export function formatAnomalyUtcShort(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
}

export function energyAnomalyMarkerFacilityName(
  marker: Pick<EnergyAnomalyHtmlMarker, "facilityNameKo" | "facilityName">,
  lang: "ko" | "en",
): string {
  return lang === "en" ? marker.facilityName : marker.facilityNameKo || marker.facilityName;
}

/** 마커 툴팁·스크린리더용 한 줄 설명 */
export function energyAnomalyMarkerTitle(
  marker: EnergyAnomalyHtmlMarker,
  lang: "ko" | "en",
): string {
  const name = energyAnomalyMarkerFacilityName(marker, lang);
  const type = facilityTypeLabel(marker.facilityType, lang);
  const summary = energyAnomalySummary(marker, lang);
  const sev = severityLabel(marker.severity, lang);
  const time = formatAnomalyUtcShort(marker.occurredAt);
  const extra =
    marker.extraCount > 0
      ? lang === "en"
        ? ` · +${marker.extraCount} more`
        : ` · 외 ${marker.extraCount}건`
      : "";
  const source = energyAnomalySourceLabel(marker.kind, lang);
  return lang === "en"
    ? `${name} (${type}) · ${sev} · ${summary} · ${time}${extra} · ${source}`
    : `${name} (${type}) · ${sev} · ${summary} · ${time}${extra} · 출처 ${source}`;
}

/**
 * 경보 목록 → 시설 하나당 마커 하나.
 * 목록은 이미 심각한 것부터 정렬돼 있으므로 시설에서 처음 만난 이상을 대표로 세운다.
 * 이상이 없으면 고정 빈 배열을 돌려준다.
 */
export function energyAnomalyToHtmlMarkers(
  anomalies: readonly EnergyAnomaly[] | null | undefined,
): EnergyAnomalyHtmlMarker[] {
  if (!anomalies || anomalies.length === 0) return EMPTY_ENERGY_ANOMALY_MARKERS;
  const byFacility = new Map<string, { primary: EnergyAnomaly; count: number }>();
  for (const anomaly of anomalies) {
    const key = anomaly.facilityId || `${anomaly.lat.toFixed(3)},${anomaly.lng.toFixed(3)}`;
    const prev = byFacility.get(key);
    if (!prev) {
      byFacility.set(key, { primary: anomaly, count: 1 });
      continue;
    }
    prev.count += 1;
    // 같은 시설 안에서 심각도·값을 다시 비교한다(목록 정렬이 바뀌어도 안전하게).
    if (
      rankOf(anomaly) > rankOf(prev.primary) ||
      (rankOf(anomaly) === rankOf(prev.primary) &&
        anomaly.magnitudeOrFrp > prev.primary.magnitudeOrFrp)
    ) {
      byFacility.set(key, { primary: anomaly, count: prev.count });
    }
  }
  return Array.from(byFacility.values()).map(({ primary, count }) => ({
    // 내용이 바뀌면markerId도 바뀐다 — MapLibre 마커 ref가 글자까지 다시 그리게 하려는 것.
    markerId: `energy-anomaly-${primary.facilityId}-${hashMarkerSignature([
      primary.id,
      primary.severity,
      String(primary.magnitudeOrFrp),
      String(primary.distanceKm),
      primary.occurredAt,
      primary.sourceUrl,
      String(count - 1),
    ].join("|"))}`,
    displayKind: "energy-anomaly-html" as const,
    anomalyId: primary.id,
    lat: primary.lat,
    lng: primary.lng,
    facilityId: primary.facilityId,
    facilityName: primary.facilityName,
    facilityNameKo: primary.facilityNameKo,
    facilityType: primary.facilityType,
    countryCode: primary.countryCode,
    kind: primary.kind,
    severity: primary.severity,
    magnitudeOrFrp: primary.magnitudeOrFrp,
    distanceKm: primary.distanceKm,
    occurredAt: primary.occurredAt,
    sourceUrl: primary.sourceUrl,
    extraCount: count - 1,
  }));
}

function rankOf(anomaly: Pick<EnergyAnomaly, "severity" | "kind">): number {
  const severity = anomaly.severity === "critical" ? 2 : 1;
  const kind = anomaly.kind === "seismic" ? 2 : 1;
  return severity * 10 + kind;
}

/** 짧은 djb2 해시 — 마커 DOM을 다시 그려야 할 때만 markerId가 달라지게 한다. */
function hashMarkerSignature(text: string): string {
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) {
    hash = ((hash << 5) + hash + text.charCodeAt(i)) >>> 0;
  }
  return hash.toString(36);
}

const SEVERITY_COLOR: Record<EnergyAnomalySeverity, string> = {
  critical: "#fa4d56",
  warning: "#f1c21b",
};

/**
 * 지구본 HTML 마커 DOM. pin은 시설 좌표에 중심을 맞추고, 라벨 칩은 그 오른쪽에 붙는다.
 * 라벨을 누르거나 pin을 누르면 onClick, 출처 링크는 새 탭으로 연다.
 */
export function createEnergyAnomalyMarkerElement(
  marker: EnergyAnomalyHtmlMarker,
  lang: "ko" | "en",
  onClick?: () => void,
): HTMLElement {
  const en = lang === "en";
  const color = SEVERITY_COLOR[marker.severity];
  const severityText = severityLabel(marker.severity, lang);
  const name = energyAnomalyMarkerFacilityName(marker, lang);
  const typeText = facilityTypeLabel(marker.facilityType, lang);
  const summary = energyAnomalySummary(marker, lang);
  const timeText = formatAnomalyUtcShort(marker.occurredAt);
  const sourceText = energyAnomalySourceLabel(marker.kind, lang);
  const extraText =
    marker.extraCount > 0 ? (en ? ` +${marker.extraCount}` : ` 외 ${marker.extraCount}건`) : "";
  const title = energyAnomalyMarkerTitle(marker, lang);

  const root = document.createElement("div");
  root.className = "energy-anomaly-marker";
  root.dataset.energyAnomalyId = marker.facilityId;
  root.dataset.energyAnomalyKind = marker.kind;
  root.dataset.energyAnomalySeverity = marker.severity;
  root.title = title;
  root.setAttribute("aria-label", title);
  root.style.cssText = [
    "position:relative",
    "width:16px",
    "height:16px",
    "transform:translate(-50%,-50%)",
    "pointer-events:none",
    "user-select:none",
  ].join(";");

  // 좌표 중심의 pin
  const pin = document.createElement("span");
  pin.style.cssText = [
    "position:absolute",
    "left:1px",
    "top:1px",
    "width:14px",
    "height:14px",
    "border-radius:999px",
    `background:${color}`,
    "border:2px solid rgba(255,255,255,0.92)",
    `box-shadow:0 0 10px ${color},0 0 22px ${color}88`,
    "pointer-events:auto",
    "cursor:pointer",
    "box-sizing:border-box",
  ].join(";");

  // 라벨 칩 — pin 오른쪽에 붙어 시설 이름·종류·이상·시각·출처를 보여 준다
  const chip = document.createElement("div");
  chip.dataset.energyAnomalyChip = "1";
  chip.style.cssText = [
    "position:absolute",
    "left:20px",
    "top:50%",
    "transform:translateY(-50%)",
    "display:flex",
    "flex-direction:column",
    "gap:1px",
    "padding:4px 7px",
    "border-radius:3px",
    "border:1px solid " + color,
    "background:rgba(22,22,22,0.92)",
    "box-shadow:0 2px 10px rgba(0,0,0,0.45)",
    "font-family:ui-monospace,SFMono-Regular,Menlo,monospace",
    "font-size:11px",
    "line-height:1.35",
    "color:#f4f4f4",
    "white-space:nowrap",
    "pointer-events:auto",
    "cursor:pointer",
  ].join(";");

  const row1 = document.createElement("span");
  row1.style.cssText = "display:flex;align-items:center;gap:5px;";
  const sev = document.createElement("span");
  sev.textContent = severityText;
  sev.style.cssText = [
    "display:inline-block",
    "padding:0 4px",
    "border-radius:2px",
    `background:${color}`,
    "color:#161616",
    "font-weight:700",
    "font-size:10px",
    "letter-spacing:0.02em",
  ].join(";");
  const nameEl = document.createElement("span");
  nameEl.textContent = name;
  nameEl.style.cssText = "font-weight:700;color:#f4f4f4;";
  const typeEl = document.createElement("span");
  typeEl.textContent = typeText;
  typeEl.style.cssText = "color:#c6c6c6;font-weight:400;";
  row1.appendChild(sev);
  row1.appendChild(nameEl);
  row1.appendChild(typeEl);
  if (extraText) {
    const extraEl = document.createElement("span");
    extraEl.textContent = extraText.trim();
    extraEl.style.cssText = "color:#c6c6c6;font-weight:400;";
    row1.appendChild(extraEl);
  }

  const row2 = document.createElement("span");
  row2.style.cssText = "display:flex;align-items:center;gap:5px;color:#f4f4f4;";
  const summaryEl = document.createElement("span");
  summaryEl.textContent = summary;
  summaryEl.style.cssText = "font-weight:600;";
  const timeEl = document.createElement("span");
  timeEl.textContent = timeText;
  timeEl.style.cssText = "color:#64748b;font-weight:400;";
  const safeSource = safeHttpUrl(marker.sourceUrl);
  const anchor = safeSource ? (document.createElement("a") as HTMLAnchorElement) : null;
  const link: HTMLElement = anchor ?? document.createElement("span");
  if (anchor && safeSource) {
    anchor.href = safeSource;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    anchor.style.cssText = "color:#78a9ff;text-decoration:underline;font-weight:600;";
    anchor.setAttribute("aria-label", en ? `Open ${sourceText} source` : `${sourceText} 출처 열기`);
    anchor.addEventListener("click", (event) => {
      event.stopPropagation();
    });
  } else {
    link.style.cssText = "color:#c6c6c6;font-weight:400;";
  }
  link.textContent = anchor ? `${sourceText} ↗` : sourceText;
  row2.appendChild(summaryEl);
  row2.appendChild(timeEl);
  row2.appendChild(link);

  chip.appendChild(row1);
  chip.appendChild(row2);

  const activate = (event: Event) => {
    event.stopPropagation();
    onClick?.();
  };
  pin.addEventListener("click", activate);
  chip.addEventListener("click", activate);
  chip.setAttribute("role", "button");
  chip.tabIndex = 0;
  chip.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      activate(event);
    }
  });

  // 호버로 칩이 열릴 때 화면 오른쪽·위 끝에서 잘리지 않게 편을 바꾼다(2026-12-26).
  // 저줌에서는 칩이 접혀 있어 offsetWidth가 0이므로 칩 폭은 어림값을 쓴다.
  const placeChip = () => {
    if (typeof window === "undefined") return;
    if (typeof root.getBoundingClientRect !== "function") return;
    const placement = placeCallout({
      anchor: root.getBoundingClientRect(),
      chip: { width: chip.offsetWidth || 300, height: chip.offsetHeight || 42 },
      viewport: { width: window.innerWidth, height: window.innerHeight },
    });
    applyCalloutPlacement(chip, placement);
  };
  root.addEventListener("mouseenter", placeChip);
  root.addEventListener("focusin", placeChip);

  root.appendChild(pin);
  root.appendChild(chip);
  return root;
}
