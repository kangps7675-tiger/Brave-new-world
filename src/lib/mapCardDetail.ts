/**
 * 지도 카드(에너지 시설 이상 · 5대양 해양활동 · 인터넷 차단 · BGP)를 누르면
 * 「날아간 뒤 → 멈추고 → 창이 열리는」 그 창에 담을 내용.
 *
 * 화면 문구는 각 패널(EnergyAnomalyPanel·NavalActivityPanel·InternetOutagePanel)이 이미 쓰는
 * 라벨·문장을 그대로 가져온다. 여기서 새 사실을 만들지 않는다 — 자료에 없는 값은 비워 두거나
 * "명시되지 않음"으로 적는다.
 *
 * 창(ParchmentLetter)은 한 언어로 그려지므로 builder가 lang을 받아 그 언어 문장을 만든다.
 */

import type { LabelLanguage } from "@/lib/layerPrefs";
import type { EnergyAnomaly, MajorQuake } from "@/lib/energyAnomaly";
import {
  energyAnomalyMarkerFacilityName,
  energyAnomalySourceLabel,
  energyAnomalySummary,
  facilityTypeLabel,
  severityLabel,
} from "@/lib/energyAnomalyMarker";
import { formatUtcFull, parseTime } from "@/lib/provenance";
import {
  navalActivityNote,
  navalCountryLabel,
  navalKindLabel,
  navalOceanLabel,
  navalSourceLabel,
  type NavalActivityItem,
} from "@/lib/maritime/navalActivity";
import type { InternetOutage } from "@/lib/internetOutages";
import type { BgpAnomalyKind, BgpCountrySnapshot } from "@/lib/bgpRouting";

export type MapCardDetailRow = { label: string; value: string };

/** 확인된 출처 링크 한 건 — 여러 출처를 한 카드에 싣는 카드(스윙·BRICS+ 등)용 */
export type MapCardLink = { label: string; url: string };

export type MapCardDetail = {
  /** 같은 카드를 다시 눌렀을 때를 가르는 키 */
  id: string;
  /** 창 위 작은 머리말 — "에너지 시설 지진·열점 이상" 같은 갈래 */
  kicker: string;
  title: string;
  /** 본문 단락 — ParchmentLetter에 그대로 들어간다 */
  paragraphs: string[];
  /** 사실 표 — 라벨과 값 */
  rows: MapCardDetailRow[];
  /** 원문에서 확인된 근거 문장과 번역 (있을 때만) */
  quote?: { original: string; translation?: string | null } | null;
  /** 원문 링크 — 없으면 버튼도 없다 */
  sourceLabel?: string | null;
  sourceUrl?: string | null;
  /** 출처가 여러 건일 때의 링크 목록 — 있으면 단일 원문 버튼 대신 이 목록을 그린다 */
  links?: MapCardLink[];
  lat: number;
  lng: number;
};

function utcText(iso: string | null | undefined, lang: LabelLanguage): string | null {
  if (!iso) return null;
  const ms = parseTime(iso);
  if (ms == null) return iso;
  return formatUtcFull(ms, lang);
}

function fmtNumber(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return "—";
  const rounded = Math.round(value * 10 ** digits) / 10 ** digits;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(digits);
}

/* ── 에너지 시설 지진·열점 이상 ─────────────────────────────────── */

export function buildEnergyAnomalyDetail(
  anomaly: EnergyAnomaly,
  lang: LabelLanguage,
): MapCardDetail {
  const en = lang === "en";
  const name = energyAnomalyMarkerFacilityName(
    { facilityName: anomaly.facilityName, facilityNameKo: anomaly.facilityNameKo },
    en ? "en" : "ko",
  );
  const typeText = facilityTypeLabel(anomaly.facilityType, en ? "en" : "ko");
  const sev = severityLabel(anomaly.severity, en ? "en" : "ko");
  const summary = energyAnomalySummary(anomaly, en ? "en" : "ko");
  const source = energyAnomalySourceLabel(anomaly.kind, en ? "en" : "ko");
  const when = utcText(anomaly.occurredAt, lang) ?? anomaly.occurredAt;
  const kindText = anomaly.kind === "seismic" ? (en ? "Earthquake" : "지진") : en ? "Thermal hotspot" : "열점";
  const sizeText =
    anomaly.kind === "seismic"
      ? `M${anomaly.magnitudeOrFrp.toFixed(1)}`
      : en
        ? `FRP ${fmtNumber(anomaly.magnitudeOrFrp)} MW`
        : `FRP ${fmtNumber(anomaly.magnitudeOrFrp)}MW`;
  const km = fmtNumber(anomaly.distanceKm);

  const paragraphs = en
    ? [
        `A ${kindText.toLowerCase()} signal (${summary}) was detected near the tracked energy facility ${name} (${typeText}). Severity: ${sev}.`,
        "Only magnitude 5.0+ earthquakes within 50 km or FRP 30 MW+ thermal hotspots within 30 km of a tracked facility are listed. The cause is not inferred.",
      ]
    : [
        `등록된 에너지 시설 ${name}(${typeText}) 반경에서 ${kindText} 신호(${summary})가 잡혔습니다. 심각도는 ${sev}입니다.`,
        "시설 반경 50km 안의 규모 5.0 이상 지진과 반경 30km 안의 FRP 30MW 이상 열점만 올립니다. 원인은 단정하지 않습니다.",
      ];

  return {
    id: `energy-anomaly:${anomaly.id}`,
    kicker: en ? "Energy site anomaly" : "에너지 시설 지진·열점 이상",
    title: en ? `${name} · ${typeText}` : `${name} · ${typeText}`,
    paragraphs,
    rows: [
      { label: en ? "Facility type" : "시설 종류", value: typeText },
      { label: en ? "Severity" : "심각도", value: sev },
      { label: en ? "Signal" : "이상", value: kindText },
      { label: en ? "Size" : "규모·FRP", value: sizeText },
      { label: en ? "Distance from facility" : "시설까지 거리", value: `${km} km` },
      { label: en ? "Time" : "시각", value: when },
      { label: en ? "Source" : "출처", value: source },
    ],
    sourceLabel: source,
    sourceUrl: anomaly.sourceUrl || null,
    lat: anomaly.lat,
    lng: anomaly.lng,
  };
}

/* ── 세계 M5.5+ 대형 지진 ───────────────────────────────────────── */

export function buildMajorQuakeDetail(quake: MajorQuake, lang: LabelLanguage): MapCardDetail {
  const en = lang === "en";
  const mag = quake.magnitude.toFixed(1);
  const place = quake.place?.trim() || (en ? "Location unknown" : "위치 미상");
  const when = utcText(quake.occurredAt, lang) ?? quake.occurredAt;
  const depth =
    quake.depthKm != null && Number.isFinite(quake.depthKm)
      ? `${fmtNumber(quake.depthKm)} km`
      : en
        ? "Not stated"
        : "명시되지 않음";
  const tsunami = quake.tsunami
    ? en
      ? "Tsunami flag attached"
      : "쓰나미 표시 붙음"
    : en
      ? "No tsunami flag"
      : "쓰나미 표시 없음";

  const paragraphs = en
    ? [
        `A magnitude ${mag} earthquake occurred at ${place}${quake.depthKm != null ? `, depth ${fmtNumber(quake.depthKm)} km` : ""}. ${tsunami}.`,
        "This is the US Geological Survey (USGS) earthquake record. An explosion can be recorded as an earthquake, and USGS does not state the cause.",
      ]
    : [
        `규모 ${mag} 지진이 ${place}에서 일어났습니다${quake.depthKm != null ? `, 깊이 ${fmtNumber(quake.depthKm)}km` : ""}. ${tsunami}.`,
        "미 지질조사국(USGS) 지진 기록입니다. 폭발이 지진처럼 기록될 수 있지만 원인은 USGS가 말하지 않습니다.",
      ];

  return {
    id: `major-quake:${quake.id}`,
    kicker: en ? "Global M5.5+ earthquake" : "세계 M5.5+ 대형 지진",
    title: `M${mag} · ${place}`,
    paragraphs,
    rows: [
      { label: en ? "Magnitude" : "규모", value: `M${mag}` },
      { label: en ? "Place" : "위치", value: place },
      { label: en ? "Depth" : "깊이", value: depth },
      { label: en ? "Time" : "시각", value: when },
      { label: en ? "Tsunami flag" : "쓰나미 표시", value: tsunami },
      { label: en ? "Source" : "출처", value: en ? "US Geological Survey (USGS)" : "미 지질조사국(USGS)" },
    ],
    sourceLabel: en ? "US Geological Survey (USGS)" : "미 지질조사국(USGS)",
    sourceUrl: quake.sourceUrl || null,
    lat: quake.lat,
    lng: quake.lng,
  };
}

/* ── 5대양 군사 해양활동 ─────────────────────────────────────────── */

export function buildNavalActivityDetail(
  item: NavalActivityItem,
  lang: LabelLanguage,
): MapCardDetail {
  const en = lang === "en";
  const country = navalCountryLabel(item.country, en ? "en" : "ko");
  const kind = navalKindLabel(item.kind, en ? "en" : "ko");
  const ocean = navalOceanLabel(item.ocean, en ? "en" : "ko");
  const sourceType = navalSourceLabel(item.sourceType, en ? "en" : "ko");
  const sourceName = en ? item.sourceNameEn : item.sourceNameKo;
  const title = en ? item.titleEn || item.titleKo : item.titleKo || item.titleEn;
  const when = utcText(item.observedAt, lang);

  const countryLine = (() => {
    if (item.country === "UNKNOWN") {
      return en
        ? "The warning names no navy, so the country is unknown. Only the jurisdiction is known."
        : "경보에 주체가 없어 국가는 미상입니다. 관할 구역만 확인됩니다.";
    }
    if (item.attribution === "named-actor") {
      return en
        ? `Country: ${country}. A navy, ship or coast guard is named in the warning text.`
        : `국가는 ${country}입니다. 경보 원문에 해군·함정·해안경비대가 적혀 있어 그 나라로 붙였습니다.`;
    }
    if (item.attribution === "stated-country") {
      return en
        ? `Country: ${country}. Based on the country or place named in the warning; the acting navy is not stated.`
        : `국가는 ${country}입니다. 경보 원문에 적힌 국가·지명 기준이며, 훈련 주체는 명시 없음입니다.`;
    }
    return en ? `Country: ${country}.` : `국가는 ${country}입니다.`;
  })();

  const precisionLine = (() => {
    switch (item.precision) {
      case "warning-area":
        return en
          ? "Position: centre of the warning area. Not a ship track."
          : "위치는 경보 구역의 중심점입니다. 배의 항적이 아닙니다.";
      case "approx":
        return en
          ? "Position: approximate point published with the report."
          : "위치는 보도에 적힌 대략 지점입니다.";
      case "reported-area":
        return en
          ? "Position: approximate centre of the sea area named in the report."
          : "위치는 보도에 적힌 해역의 대략 중심입니다.";
      default:
        return en ? "The source states no position." : "자료에 위치가 없습니다.";
    }
  })();

  const paragraphs: string[] = [
    en
      ? `${kind} · ${ocean} · ${sourceType} (${sourceName}).`
      : `${kind} · ${ocean} · ${sourceType}(${sourceName}).`,
    countryLine,
    precisionLine,
  ];
  if (item.kind === "hazardous-operations") {
    paragraphs.push(
      en
        ? "The warning closes off a range or an exercise area but names neither the navy nor the activity."
        : "경보가 훈련·시험 구역을 막아 두었지만, 어떤 나라 군이 무엇을 하는지는 적혀 있지 않습니다.",
    );
  }
  paragraphs.push(navalActivityNote(en ? "en" : "ko"));

  const rows: MapCardDetailRow[] = [
    { label: en ? "Activity" : "활동", value: kind },
    { label: en ? "Country" : "국가", value: country },
    { label: en ? "Ocean" : "해역", value: ocean },
    { label: en ? "Source" : "출처", value: `${sourceType} · ${sourceName}` },
  ];
  if (item.jurisdictionKo || item.jurisdictionEn) {
    rows.push({
      label: en ? "Jurisdiction" : "관할 구역",
      value: (en ? item.jurisdictionEn : item.jurisdictionKo) || item.jurisdictionKo || item.jurisdictionEn || "",
    });
  }
  if (when) rows.push({ label: en ? "Observed" : "관측 시각", value: when });
  rows.push({ label: en ? "Position" : "위치 성격", value: precisionLine.replace(/^(Position|위치는)\s*[:：]?\s*/, "") });

  const quote = item.evidenceQuote
    ? {
        original: item.evidenceQuote,
        translation: en ? item.quoteEn ?? null : item.quoteKo ?? null,
      }
    : null;

  return {
    id: `naval-activity:${item.id}`,
    kicker: en ? "Five oceans · naval activity" : "5대양 · 군사 해양활동",
    title,
    paragraphs,
    rows,
    quote,
    sourceLabel: sourceName,
    sourceUrl: item.sourceUrl || null,
    lat: item.lat ?? Number.NaN,
    lng: item.lng ?? Number.NaN,
  };
}

/* ── 인터넷 차단 경보 (IODA) ─────────────────────────────────────── */

export function buildInternetOutageDetail(
  outage: InternetOutage,
  lang: LabelLanguage,
): MapCardDetail {
  const en = lang === "en";
  const name = en ? outage.countryNameEn || outage.countryName : outage.countryNameKo || outage.countryName;
  const critical = outage.level === "critical";
  const level = critical ? (en ? "critical" : "심각") : en ? "warning" : "경고";
  const share = Math.round(outage.dropRatio * 100);
  const when = utcText(outage.startedAt, lang) ?? outage.startedAt;
  const lastSeen = utcText(outage.lastSeenAt, lang);

  const paragraphs = en
    ? [
        `Traffic in ${name} fell to ${share}% of baseline in Georgia Tech IODA data. Level: ${level}.`,
        "Only country-level drops flagged above the noise threshold (traffic under half of baseline) are listed. The cause is not inferred.",
      ]
    : [
        `${name}의 인터넷 트래픽이 조지아텍 인터넷 차단 감시(IODA) 관측에서 평소의 ${share}%까지 떨어졌습니다. 단계는 ${level}입니다.`,
        "조지아텍 인터넷 차단 감시(IODA)가 국가 단위로 포착한 급락(평소 트래픽의 절반 아래)만 추립니다. 원인은 단정하지 않습니다.",
      ];

  const rows: MapCardDetailRow[] = [
    { label: en ? "Country" : "국가", value: name },
    { label: en ? "Level" : "단계", value: level },
    { label: en ? "Traffic vs baseline" : "평소 대비 트래픽", value: `${share}%` },
    { label: en ? "Observed / baseline" : "관측값 / 평소값", value: `${fmtNumber(outage.observedValue, 2)} / ${fmtNumber(outage.baselineValue, 2)}` },
    { label: en ? "Data source" : "관측 소스", value: outage.datasource },
    { label: en ? "Started" : "시작", value: when },
  ];
  if (lastSeen) rows.push({ label: en ? "Last seen" : "마지막 관측", value: lastSeen });

  return {
    id: `internet-outage:${outage.id}`,
    kicker: en ? "Internet blackout alert" : "인터넷 차단 경보",
    title: en ? `${name} · ${level}` : `${name} · ${level}`,
    paragraphs,
    rows,
    sourceLabel: en ? "Georgia Tech IODA" : "조지아텍 IODA",
    sourceUrl: outage.sourceUrl || null,
    lat: outage.lat,
    lng: outage.lng,
  };
}

/* ── 사전 BGP 라우팅 경보 (RIPE NCC) ─────────────────────────────── */

const BGP_ANOMALY_LABEL: Record<BgpAnomalyKind, { ko: string; en: string }> = {
  "prefix-drop": { ko: "프리픽스 감소", en: "Prefix drop" },
  "prefix-surge": { ko: "프리픽스 급증", en: "Prefix surge" },
  "asn-change": { ko: "ASN 변화", en: "ASN change" },
};

function bgpPct(delta: { pct: number } | null): string {
  if (!delta || !Number.isFinite(delta.pct)) return "—";
  const sign = delta.pct > 0 ? "+" : "";
  return `${sign}${delta.pct.toFixed(1)}%`;
}

export function buildBgpRoutingDetail(
  country: BgpCountrySnapshot,
  lang: LabelLanguage,
): MapCardDetail {
  const en = lang === "en";
  const name = en ? country.nameEn : country.nameKo;
  const when = utcText(country.observedAt, lang) ?? country.observedAt;
  const alertText =
    country.alerts.length > 0
      ? country.alerts.map((kind) => (en ? BGP_ANOMALY_LABEL[kind].en : BGP_ANOMALY_LABEL[kind].ko)).join(" · ")
      : en
        ? "No alert above threshold"
        : "기준을 넘은 경보 없음";

  const paragraphs = en
    ? [
        `RIPE NCC RIPEstat hourly country-resource-stats for ${name}: ${country.v4.toLocaleString("en-US")} IPv4 prefixes, ${country.v6.toLocaleString("en-US")} IPv6 prefixes, ${country.asns.toLocaleString("en-US")} ASNs.`,
        `Alerts: ${alertText}. The cause is not inferred. RIPE NCC data is for non-commercial use.`,
      ]
    : [
        `유럽 인터넷망 관리기구(RIPE NCC) RIPEstat 시간별 집계입니다. ${name}의 IPv4 프리픽스 ${country.v4.toLocaleString("en-US")}개, IPv6 ${country.v6.toLocaleString("en-US")}개, ASN ${country.asns.toLocaleString("en-US")}개입니다.`,
        `경보: ${alertText}. 원인은 단정하지 않습니다. RIPE NCC 자료는 비상업 이용만 허용합니다.`,
      ];

  return {
    id: `bgp-routing:${country.code}`,
    kicker: en ? "BGP routing early warning" : "사전 BGP 라우팅 경보",
    title: `${name} (${country.code})`,
    paragraphs,
    rows: [
      { label: en ? "Country" : "국가", value: name },
      { label: "IPv4", value: country.v4.toLocaleString("en-US") },
      { label: "IPv6", value: country.v6.toLocaleString("en-US") },
      { label: "ASN", value: country.asns.toLocaleString("en-US") },
      { label: en ? "Alert" : "경보", value: alertText },
      { label: en ? "IPv4 change (24h)" : "IPv4 변화(24시간)", value: bgpPct(country.v4Change24h) },
      { label: en ? "Observed" : "관측 시각", value: when },
    ],
    sourceLabel: en ? "RIPE NCC" : "유럽 인터넷망 관리기구(RIPE NCC)",
    sourceUrl: country.sourceUrl || null,
    lat: country.lat,
    lng: country.lng,
  };
}
