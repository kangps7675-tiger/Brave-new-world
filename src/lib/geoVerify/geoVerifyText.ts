/**
 * 위치·시각 근거(`geoVerify.ts`)를 화면 문장으로. 지구본 양피지와 공유 페이지(`/e/[id]`)가 같이 쓴다.
 * 한 줄에 한 가지만 말하고, 대조하지 못한 것은 못 했다고 적는다.
 */

import { flashPhysicalEvidenceLine, flashPhysicalKindLabel, FLASH_PHYSICAL_KINDS, type FlashPhysicalKind } from "@/lib/news/flashPhysicalText";
import { formatUtcFull } from "@/lib/provenance";
import type { GeoPlaceLevel, GeoTimeLevel, GeoUnchecked, GeoVerification } from "@/lib/geoVerify/geoVerify";

type Lang = "ko" | "en";

/** 배지 색 갈래 — 화면마다 팔레트는 따로 고른다 */
export type GeoTone = "strong" | "ok" | "weak" | "bad";

const PLACE_LABEL: Record<GeoPlaceLevel, { ko: string; en: string; tone: GeoTone }> = {
  sensor: { ko: "센서 일치", en: "Sensor match", tone: "strong" },
  agree: { ko: "지명 일치", en: "Matches named place", tone: "ok" },
  source: { ko: "출처 좌표", en: "Source coordinates", tone: "ok" },
  editor: { ko: "편집자 지정", en: "Set by editor", tone: "ok" },
  inferred: { ko: "지명으로 추정", en: "Inferred from place name", tone: "weak" },
  conflict: { ko: "위치 어긋남", en: "Location mismatch", tone: "bad" },
  none: { ko: "위치 자료 없음", en: "No location", tone: "weak" },
};

const TIME_LABEL: Record<GeoTimeLevel, { ko: string; en: string; tone: GeoTone }> = {
  sensor: { ko: "센서 시각 일치", en: "Sensor time match", tone: "strong" },
  source: { ko: "출처 발생 시각", en: "Source incident time", tone: "ok" },
  body: { ko: "본문 날짜", en: "Date in text", tone: "ok" },
  editor: { ko: "편집자 지정", en: "Set by editor", tone: "ok" },
  published: { ko: "발표 시각뿐", en: "Publication time only", tone: "weak" },
  conflict: { ko: "날짜 확인 필요", en: "Date needs checking", tone: "bad" },
  none: { ko: "시각 자료 없음", en: "No time", tone: "weak" },
};

export function geoPlaceLabel(level: GeoPlaceLevel, lang: Lang): { text: string; tone: GeoTone } {
  const l = PLACE_LABEL[level];
  return { text: l[lang], tone: l.tone };
}

export function geoTimeLabel(level: GeoTimeLevel, lang: Lang): { text: string; tone: GeoTone } {
  const l = TIME_LABEL[level];
  return { text: l[lang], tone: l.tone };
}

function coord(lat: number, lng: number): string {
  return `${lat.toFixed(3)}, ${lng.toFixed(3)}`;
}

/** 위치 근거 문장들 */
export function geoPlaceLines(v: GeoVerification, sourceName: string, lang: Lang): string[] {
  const en = lang === "en";
  const p = v.place;
  const out: string[] = [];
  if (p.lat == null || p.lng == null) {
    out.push(en ? "No coordinates came with this item." : "이 소식에는 좌표가 없습니다.");
    return out;
  }
  const at = coord(p.lat, p.lng);
  const label = p.resolvedLabel;
  if (p.basis === "source-coords") {
    out.push(en ? `${sourceName} sent the coordinates (${at}).` : `${sourceName}에서 받은 좌표입니다(${at}).`);
  } else if (p.basis === "dictionary") {
    out.push(
      en
        ? `Pinned to the town centre of "${label ?? "a named place"}" from our place list (${at}), not the exact impact point.`
        : `지명 사전에서 «${label ?? "글의 지명"}»의 시가지 중심점을 찍은 좌표입니다(${at}). 정확한 타격 지점이 아닙니다.`,
    );
  } else if (p.basis === "text") {
    out.push(
      en
        ? `We found "${label ?? "a place name"}" in the headline or text and used its centre (${at}). The source gave no coordinates.`
        : `제목·본문에 나온 «${label ?? "지명"}»의 중심 좌표입니다(${at}). 출처가 준 좌표가 아닙니다.`,
    );
  } else if (p.basis === "editor") {
    out.push(en ? `An editor set the point on the map (${at}).` : `편집자가 지도에서 정한 좌표입니다(${at}).`);
  }

  const n = p.nearest;
  if (n && p.basis !== "text") {
    if (p.level === "conflict") {
      out.push(
        en
          ? `The text names "${n.label}", ${n.distanceKm} km away. The pin may be in the wrong place.`
          : `본문이 말하는 «${n.label}»에서 ${n.distanceKm}km 떨어져 있습니다. 좌표가 틀렸을 수 있습니다.`,
      );
    } else if (n.distanceKm <= 1) {
      out.push(en ? `It sits on "${n.label}", named in the text.` : `본문에 나온 «${n.label}» 자리입니다.`);
    } else if (p.level === "source") {
      out.push(
        en
          ? `The nearest place named in the text is "${n.label}", ${n.distanceKm} km away. That can still be the same district or sea area.`
          : `본문 지명 가운데 가장 가까운 «${n.label}»에서 ${n.distanceKm}km 떨어져 있습니다. 같은 주나 해역 안일 수 있습니다.`,
      );
    } else {
      out.push(
        en
          ? `"${n.label}", named in the text, is ${n.distanceKm} km from the pin.`
          : `본문에 나온 «${n.label}»에서 ${n.distanceKm}km 떨어진 곳입니다.`,
      );
    }
  }

  if (v.sensor) {
    if (v.sensor.evidence.length > 0) {
      const lines = v.sensor.evidence.map((e) => flashPhysicalEvidenceLine(e, lang)).join(", ");
      out.push(en ? `Sensors at the same place and time: ${lines}.` : `같은 자리·시각에 잡힌 센서: ${lines}.`);
    } else {
      out.push(
        en
          ? "No sensor record at the same place and time. That does not mean nothing happened."
          : "같은 자리·시각의 센서 기록은 없습니다. 일이 없었다는 뜻은 아닙니다.",
      );
    }
  }
  return out;
}

/** 시각 근거 문장들 */
export function geoTimeLines(v: GeoVerification, sourceName: string, lang: Lang): string[] {
  const en = lang === "en";
  const t = v.time;
  const out: string[] = [];
  if (t.basis === "source-occurred" && t.occurredAt != null) {
    out.push(
      en
        ? `${sourceName} gave the incident time: ${formatUtcFull(t.occurredAt, lang)}.`
        : `${sourceName}에서 밝힌 사건 시각: ${formatUtcFull(t.occurredAt, lang)}.`,
    );
  } else if (t.basis === "editor" && t.occurredAt != null) {
    out.push(en ? `Editor set the time: ${formatUtcFull(t.occurredAt, lang)}.` : `편집자가 정한 시각: ${formatUtcFull(t.occurredAt, lang)}.`);
  } else if (t.basis === "body") {
    if (t.occurredAt != null) {
      out.push(en ? `Time stated in the text: ${formatUtcFull(t.occurredAt, lang)}.` : `본문에 적힌 시각: ${formatUtcFull(t.occurredAt, lang)}.`);
    } else if (t.bodyDate) {
      out.push(en ? `Date stated in the text: ${t.bodyDate}.` : `본문에 적힌 날짜: ${t.bodyDate}.`);
    }
  }
  if (t.publishedAt != null) {
    const head = en ? `${sourceName} published ${formatUtcFull(t.publishedAt, lang)}.` : `${sourceName} 발표: ${formatUtcFull(t.publishedAt, lang)}.`;
    out.push(
      t.level === "published"
        ? en
          ? `${head} The text does not say when it happened.`
          : `${head} 언제 일어났는지는 글에 없습니다.`
        : head,
    );
  }
  if (t.level === "conflict" && t.bodyDate && t.bodyGapHours != null) {
    // 달력 날짜로 센다(12/20 발표에 12/10 본문이면 10일)
    const pubDay = t.publishedAt != null ? Date.parse(new Date(t.publishedAt).toISOString().slice(0, 10)) : Number.NaN;
    const calendar = Math.round((pubDay - Date.parse(t.bodyDate)) / 86_400_000);
    const days = Number.isFinite(calendar) ? Math.max(2, calendar) : Math.max(2, Math.round(t.bodyGapHours / 24));
    out.push(
      en
        ? `The text is dated ${t.bodyDate}, ${days} days before publication. It may describe an earlier event or reuse old photos or video.`
        : `본문에 발표보다 ${days}일 앞선 날짜(${t.bodyDate})가 있습니다. 지난 일을 다룬 글이거나 옛 사진·영상을 다시 올린 것일 수 있습니다.`,
    );
  }
  if (t.bodyCue) {
    out.push(en ? `Time cue in the text: "${t.bodyCue}".` : `본문의 시각 단서: «${t.bodyCue}».`);
  }
  if (v.sensor && v.sensor.evidence.some((e) => e.timeDeltaMinutes != null) && t.level === "sensor") {
    out.push(
      en
        ? "Sensor times above are measured from this item's time."
        : "위 센서 시각 차는 이 소식의 시각에서 잰 값입니다.",
    );
  }
  return out;
}

function isPhysicalKind(raw: string): raw is FlashPhysicalKind {
  return (FLASH_PHYSICAL_KINDS as readonly string[]).includes(raw);
}

/** 자동으로 대조하지 못한 것 */
export function geoUncheckedLines(v: GeoVerification, lang: Lang): string[] {
  const en = lang === "en";
  const out: string[] = [];
  for (const u of v.unchecked as GeoUnchecked[]) {
    if (u === "media-manual") {
      const parts: string[] = [];
      if (v.media.photos > 0) parts.push(en ? `${v.media.photos} photo${v.media.photos > 1 ? "s" : ""}` : `사진 ${v.media.photos}장`);
      if (v.media.videos > 0) parts.push(en ? `${v.media.videos} video${v.media.videos > 1 ? "s" : ""}` : `영상 ${v.media.videos}개`);
      out.push(
        en
          ? `Where and when the ${parts.join(" and ")} were taken has not been checked. That needs a person.`
          : `${parts.join("·")}의 촬영 장소·시각은 아직 대조하지 않았습니다. 사람이 봐야 합니다.`,
      );
    } else if (u === "no-mention") {
      out.push(
        en
          ? "No place in our place lists appears in the text, so the pin could not be compared with it."
          : "본문에서 지명 사전에 있는 곳을 찾지 못해 좌표와 대조하지 못했습니다.",
      );
    } else if (u === "sensor-not-applicable") {
      out.push(
        en
          ? "Sensor checks run only on strike and maritime items whose source gave coordinates."
          : "센서 대조는 출처가 좌표를 준 타격·해상 사건만 합니다.",
      );
    } else if (u === "sensor-unavailable" && v.sensor) {
      const names = v.sensor.unavailable.map((k) => (isPhysicalKind(k) ? flashPhysicalKindLabel(k, lang) : k)).join(", ");
      out.push(en ? `Sensors we could not read this time: ${names}.` : `이번에 읽지 못한 센서: ${names}.`);
    }
  }
  return out;
}
