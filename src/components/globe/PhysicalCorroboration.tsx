"use client";

import { useEffect, useMemo, useState } from "react";
import {
  PHYSICAL_FOOTNOTE,
  SATELLITE_MISSING,
  SENSOR_LABEL,
  STATE_LABEL,
  satelliteCaption,
} from "@/lib/physicalCorroboration/copy";
import type {
  PhysicalCorroborationResult,
  PhysicalSignal,
  SensorReport,
  SensorState,
} from "@/lib/physicalCorroboration/types";

/**
 * 사건 파일의 「물리적 교차 근거」.
 *
 * 텍스트 보도 옆에 실제 센서가 본 것을 나란히 놓는다. 위성 열점·공역 통제·군용기·
 * 긴급 스쿼크·위장 선박·지진 여섯 가지다.
 *
 * 지키는 것
 *  - `관측 없음`(뒤졌는데 기록 없음)과 `수신 안 됨`(못 받음)을 다른 말로 쓴다.
 *  - 응답이 준 거리·시각·출처만 적는다. 없으면 비운다.
 *  - 위성 카드는 사건일 장면과 위성 이름·해상도를 함께 적는다.
 * 상자와 둥근 테두리를 쓰지 않는다. 얇은 가로선과 모노 라벨만 쓴다(사건 파일과 같은 결).
 */

const INK = "#141310";
const BODY = "#3A362E";
const MUTED = "#5B4F3D";
const FAINT = "#665E50";
const RULE = "#DDD4C3";
const RULE_ROW = "#E8E0D1";
const PAPER_DEEP = "#E4DACA";
const OBSERVED_INK = "#1F6B52";
const ALERT_INK = "#8E2A20";

const CACHE_TTL_MS = 3 * 60_000;
const cache = new Map<string, { at: number; value: PhysicalCorroborationResult | null }>();

type Payload = PhysicalCorroborationResult | { ok: false; reason: string };

function stateInk(state: SensorState): string {
  if (state === "observed") return OBSERVED_INK;
  if (state === "unavailable") return ALERT_INK;
  return FAINT;
}

function utcTime(ms: number | null, fallbackIso: string | null): string {
  const value = ms != null && Number.isFinite(ms) ? ms : fallbackIso ? Date.parse(fallbackIso) : Number.NaN;
  if (!Number.isFinite(value)) return "시각 없음";
  return `${new Date(value).toISOString().slice(11, 16)} UTC`;
}

function distanceText(km: number | null): string | null {
  if (km == null || !Number.isFinite(km)) return null;
  return km < 10 ? `${km.toFixed(1)}km` : `${Math.round(km)}km`;
}

function offsetText(minutes: number | null): string | null {
  if (minutes == null || !Number.isFinite(minutes)) return null;
  if (minutes === 0) return "사건 시각";
  const sign = minutes > 0 ? "+" : "−";
  const abs = Math.abs(minutes);
  return abs < 60 ? `${sign}${abs}분` : `${sign}${Math.round(abs / 60)}시간`;
}

/** 시간 창 표기 — 공역 통제는 "발효 중", 시드 좌표는 "관측 시각 없음"으로 쓴다. */
function windowText(report: SensorReport, en: boolean): string {
  if (report.sensor === "notam") return en ? "in force" : "발효 중";
  if (report.sensor === "ais-disguised") return en ? "no time" : "시각 없음";
  return `±${report.windowHours}h`;
}

function SensorRow({ report, en }: { report: SensorReport; en: boolean }) {
  const lang = en ? "en" : "ko";
  const label = SENSOR_LABEL[report.sensor][lang];
  const state = STATE_LABEL[report.state][lang];
  const shown = report.signals.slice(0, 2);
  const hidden = report.signals.length - shown.length;
  const note = report.note?.[lang] ?? null;

  return (
    <li
      className="border-b py-2"
      style={{ borderColor: RULE_ROW }}
      data-physical-sensor={report.sensor}
      data-physical-state={report.state}
    >
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-mono text-micro uppercase tracking-[0.09em]" style={{ color: MUTED }}>
          {label}
        </span>
        <span className="font-mono text-micro font-semibold" style={{ color: stateInk(report.state) }}>
          {report.state === "observed" ? `${state} ${report.signals.length}` : state}
        </span>
        <span className="ml-auto font-mono text-micro tabular-nums" style={{ color: FAINT }}>
          {`${report.radiusKm}km · ${windowText(report, en)}`}
        </span>
      </p>

      {note ? (
        <p className="mt-0.5 text-micro leading-snug" style={{ color: report.state === "unavailable" ? ALERT_INK : MUTED }}>
          {note}
        </p>
      ) : null}

      {shown.length > 0 ? (
        <ul className="mt-1">
          {shown.map((signal) => (
            <SignalLine key={`${signal.sensor}-${signal.id}`} signal={signal} en={en} />
          ))}
        </ul>
      ) : null}

      {hidden > 0 ? (
        <p className="mt-0.5 font-mono text-micro" style={{ color: FAINT }}>
          {en ? `${hidden} more` : `${hidden}건 더`}
        </p>
      ) : null}
    </li>
  );
}

function SignalLine({ signal, en }: { signal: PhysicalSignal; en: boolean }) {
  const meta = [
    distanceText(signal.distanceKm),
    offsetText(signal.minutesFromEvent),
    signal.observedAt != null ? utcTime(signal.observedAt, null) : null,
    signal.source,
  ].filter(Boolean) as string[];

  return (
    <li className="mt-1" data-physical-signal={signal.id}>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-micro font-semibold leading-snug" style={{ color: INK }}>
          {signal.title[en ? "en" : "ko"]}
        </span>
        {signal.href ? (
          <a
            href={signal.href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-micro font-semibold underline decoration-1 underline-offset-2"
            style={{ color: INK }}
          >
            {en ? "Source ↗" : "원문 ↗"}
          </a>
        ) : null}
      </p>
      <p className="font-mono text-micro leading-snug" style={{ color: FAINT }}>
        {meta.join(" · ")}
      </p>
      {signal.detail ? (
        <p className="text-micro leading-snug" style={{ color: BODY }}>
          {signal.detail[en ? "en" : "ko"]}
        </p>
      ) : null}
      {signal.raw ? (
        <details className="mt-0.5">
          <summary className="cursor-pointer font-mono text-micro" style={{ color: MUTED }}>
            {en ? "raw record" : "기록"}
          </summary>
          <p className="mt-0.5 break-words font-mono text-micro leading-relaxed" style={{ color: BODY }}>
            {signal.raw}
          </p>
        </details>
      ) : null}
    </li>
  );
}

export function PhysicalCorroboration({
  en,
  item,
}: {
  en: boolean;
  item: { lat: number; lng: number; at: number };
}) {
  const lang = en ? "en" : "ko";
  const cacheKey = useMemo(
    () =>
      Number.isFinite(item.lat) && Number.isFinite(item.lng)
        ? `${item.lat.toFixed(2)}:${item.lng.toFixed(2)}:${Math.round(item.at / 3_600_000)}`
        : "no-coords",
    [item.lat, item.lng, item.at],
  );
  const [payload, setPayload] = useState<Payload | null>(() => cache.get(cacheKey)?.value ?? null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
    const hit = cache.get(cacheKey);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
      setPayload(hit.value);
      setFailed(false);
      return;
    }
    if (!Number.isFinite(item.lat) || !Number.isFinite(item.lng) || !Number.isFinite(item.at)) {
      setPayload(null);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    const url = `/api/physical-corroboration?lat=${item.lat.toFixed(4)}&lng=${item.lng.toFixed(
      4,
    )}&at=${Math.round(item.at)}`;
    fetch(url, { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<Payload>) : null))
      .then((value) => {
        if (value && "ok" in value) {
          cache.set(cacheKey, { at: Date.now(), value: value as PhysicalCorroborationResult });
          setPayload(value);
          setFailed(false);
        } else {
          setFailed(true);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [cacheKey, item.lat, item.lng, item.at]);

  const result = payload && payload.ok ? payload : null;
  const satellite = result && result.ok ? result.satellite : null;

  return (
    <section aria-label={en ? "Physical corroboration" : "물리적 교차 근거"} data-dossier-physical className="mt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-t pt-2.5" style={{ borderColor: RULE }}>
        <h3 className="font-mono text-micro uppercase tracking-[0.13em]" style={{ color: FAINT }}>
          {en ? "Physical corroboration" : "물리적 교차 근거"}
        </h3>
        <span className="font-mono text-micro" style={{ color: FAINT }}>
          {loading
            ? en
              ? "reading sensors"
              : "센서 확인 중"
            : result
              ? en
                ? `${result.counts.observed} of 6 sensors saw something · ${utcTime(Date.parse(result.checkedAt), null)}`
                : `센서 6종 중 ${result.counts.observed}종 관측 · ${utcTime(Date.parse(result.checkedAt), null)}`
              : en
                ? "sensors"
                : "센서 6종"}
        </span>
      </div>

      {failed && !result ? (
        <p className="border-b py-2 text-micro leading-snug" style={{ borderColor: RULE_ROW, color: ALERT_INK }}>
          {lang === "en"
            ? "The sensors did not answer. Open the file again in a moment and they are read once more."
            : "센서 응답을 받지 못했습니다. 잠시 뒤 파일을 다시 열면 한 번 더 확인합니다."}
        </p>
      ) : null}

      {payload && !payload.ok && !failed ? (
        <p className="border-b py-2 text-micro leading-snug" style={{ borderColor: RULE_ROW, color: MUTED }}>
          {payload.reason === "invalid-time"
            ? lang === "en"
              ? "No event time, so the sensor window could not be set."
              : "사건 시각이 없어 센서 시간 창을 잡지 못했습니다."
            : lang === "en"
              ? "No usable event coordinates, so sensors were not read."
              : "사건 좌표가 없어 센서를 읽지 않았습니다."}
        </p>
      ) : null}

      {result ? (
        <>
          <ul className="mt-1" data-physical-sensors>
            {result.sensors.map((report) => (
              <SensorRow key={report.sensor} report={report} en={en} />
            ))}
          </ul>

          {(result.signals.length > 0 || result.counts.unavailable > 0) ? (
            <p className="mt-1.5 text-micro leading-snug" style={{ color: MUTED }}>
              {result.signals.length > 0
                ? lang === "en"
                  ? `${result.signals.length} observation(s) in all, nearest first.`
                  : `모두 ${result.signals.length}건, 가까운 것부터 적었습니다.`
                : lang === "en"
                  ? "No sensor returned a record to place next to this event."
                  : "이 사건 옆에 놓을 센서 기록을 받지 못했습니다."}
            </p>
          ) : null}

          {satellite ? (
            <figure className="mt-3" data-dossier-physical-satellite>
              <figcaption className="font-mono text-micro uppercase tracking-[0.09em]" style={{ color: FAINT }}>
                {en ? "Satellite · event day" : "위성 · 사건일"}
              </figcaption>
              <div className="mt-1 overflow-hidden" style={{ background: PAPER_DEEP }}>
                {imageFailed ? (
                  <div className="flex aspect-[2/1] items-center justify-center px-3">
                    <span className="text-center text-micro leading-snug" style={{ color: MUTED }}>
                      {SATELLITE_MISSING[lang]}
                    </span>
                  </div>
                ) : (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={satellite.url}
                    alt={en ? `Satellite image around the event, ${satellite.date}` : `사건 지점 위성 영상 ${satellite.date}`}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() => setImageFailed(true)}
                    className="aspect-[2/1] w-full object-cover"
                  />
                )}
              </div>
              <p className="mt-1 text-micro leading-snug" style={{ color: FAINT }}>
                {satelliteCaption(satellite.date, satellite.sourceName, satellite.resolution)[lang]}
              </p>
              <p className="mt-0.5 text-micro">
                <a
                  href={satellite.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold underline decoration-1 underline-offset-2"
                  style={{ color: INK }}
                >
                  {en ? "Sentinel-2 at 10 m · Copernicus ↗" : "센티널-2 · 10m 확대해 보기 ↗"}
                </a>
                <span style={{ color: FAINT }}>
                  {en ? " · checked by hand, not a verdict" : " · 직접 확인용, 판정 아님"}
                </span>
              </p>
              <p className="mt-0.5 text-micro leading-relaxed" style={{ color: FAINT }}>
                {satellite.attribution}
              </p>
            </figure>
          ) : null}

          <p className="mt-2 text-micro leading-relaxed" style={{ color: FAINT }}>
            {PHYSICAL_FOOTNOTE[lang]}
          </p>
        </>
      ) : null}
    </section>
  );
}
