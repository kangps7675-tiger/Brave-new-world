"use client";

import { useEffect, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { OpsWeatherCondition, OpsWeatherWindow } from "@/lib/opsWeatherWindow";

/**
 * 노트 보고서 본문 1줄 — 「작전 기상 창(Operational Weather Window)」.
 *
 * 좌표가 있는 사건의 노트 보고서를 열 때만 마운트되고, 그때 `/api/ops-weather`를 한 번 읽는다
 * (사용자 클릭 = 온디맨드). 같은 좌표(소수 둘째 자리) 응답은 5분 모듈 캐시에 두어
 * 같은 사건을 닫았다 열거나 앞뒤 사건을 오가도 반복 호출하지 않는다(진행 중 요청도 합친다).
 *
 *  - 달 위상은 서버(`opsWeatherWindow.ts`)가 천문 계산으로 낸다(외부 호출 0건).
 *  - 기상은 Open-Meteo 무료 호스트만 쓰는 기존 라우트를 그대로 부른다 — 추가 유료 API 0원.
 *  - 응답이 없거나 실패하면 숫자를 지어내지 않고 「미확인」 한 줄로 둔다.
 *
 * 약관 메모: Open-Meteo 무료 티어는 비상업 용도 전용(CC BY 4.0 출처 표기 필요)이다.
 * 구독·광고가 붙는 상업 서비스에서 상시 호출하려면 유료 라이선스가 필요하다 —
 * 서버 라우트는 OPEN_METEO_API_KEY 가 있을 때 고객 호스트로 보낸다(`opsWeatherWindow.ts`).
 * 그래서 이 줄은 출처(Open-Meteo · CC BY 4.0)를 화면에 함께 적는다.
 */

/** 같은 좌표 응답을 다시 쓰는 시간 — 서버 엣지 캐시(s-maxage=300)와 맞춘다 */
export const OPS_WEATHER_LINE_TTL_MS = 5 * 60_000;

type OpsWeatherResponse = Partial<OpsWeatherWindow> &
  Pick<OpsWeatherWindow, "condition" | "signalConfidenceModifier" | "moon" | "weather"> & {
    ok?: boolean;
    attribution?: string;
  };

type CacheEntry = { at: number; value: OpsWeatherResponse };
const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<OpsWeatherResponse | null>>();

function coordKey(lat: number, lng: number): string {
  return `${lat.toFixed(2)},${lng.toFixed(2)}`;
}

async function fetchOpsWeather(lat: number, lng: number): Promise<OpsWeatherResponse | null> {
  const key = coordKey(lat, lng);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < OPS_WEATHER_LINE_TTL_MS) return hit.value;
  const running = inflight.get(key);
  if (running) return running;
  const job = (async () => {
    try {
      const res = await fetch(
        `/api/ops-weather?lat=${encodeURIComponent(lat.toFixed(2))}&lng=${encodeURIComponent(lng.toFixed(2))}`,
        { cache: "no-store", headers: { Accept: "application/json" } },
      );
      if (!res.ok) return null;
      const payload = (await res.json()) as OpsWeatherResponse | null;
      if (!payload || payload.ok !== true || typeof payload.condition !== "string") return null;
      cache.set(key, { at: Date.now(), value: payload });
      return payload;
    } catch {
      return null;
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, job);
  return job;
}

const CONDITION_LABEL: Record<OpsWeatherCondition, { ko: string; en: string }> = {
  favorable: { ko: "양호", en: "Favorable" },
  marginal: { ko: "한계", en: "Marginal" },
  degraded: { ko: "악화", en: "Degraded" },
  unknown: { ko: "미확인", en: "Unknown" },
};

function fmtNum(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 10) / 10);
}

function moonLabelEn(phaseName: string | undefined): string {
  if (!phaseName) return "moon";
  return phaseName.replace(/_/g, " ");
}

/** 응답 하나를 노트 보고서용 1줄로 — 없는 값은 「—」로 두고 지어내지 않는다 */
export function formatOpsWeatherLine(
  data: OpsWeatherResponse | null | undefined,
  lang: LabelLanguage,
): string {
  const en = lang === "en";
  if (!data || typeof data.condition !== "string") {
    return en
      ? "Operational weather window: unavailable — no response. Nothing is filled in."
      : "작전 기상 창: 미확인 — 응답 없음. 값을 채우지 않습니다.";
  }
  const cond = CONDITION_LABEL[data.condition] ?? CONDITION_LABEL.unknown;
  const weather = data.weather ?? { status: "unavailable", windSpeedKmh: null, precipitationMm: null, visibilityM: null, waveHeightM: null } as unknown as OpsWeatherWindow["weather"];
  const moon = data.moon;
  const modifier = typeof data.signalConfidenceModifier === "number" ? data.signalConfidenceModifier.toFixed(2) : "1.00";
  const attribution =
    data.attribution && data.attribution.trim()
      ? data.attribution.trim()
      : "Weather data by Open-Meteo.com (CC BY 4.0)";
  if (en) {
    const parts = [
      `Operational weather window: ${cond.en}`,
      `wind ${fmtNum(weather.windSpeedKmh)} km/h`,
      `precip ${fmtNum(weather.precipitationMm)} mm`,
      `visibility ${fmtNum(weather.visibilityM)} m`,
      moon ? `moon ${moon.illuminationPct}% (${moonLabelEn(moon.phaseName)})` : null,
      `confidence modifier ${modifier}`,
      `Source: ${attribution}`,
    ].filter(Boolean);
    return parts.join(" · ");
  }
  const parts = [
    `작전 기상 창 ${cond.ko}`,
    `풍속 ${fmtNum(weather.windSpeedKmh)} km/h`,
    `강수 ${fmtNum(weather.precipitationMm)} mm`,
    `시정 ${fmtNum(weather.visibilityM)} m`,
    moon ? `달 ${moon.phaseNameKo} ${moon.illuminationPct}%` : null,
    `신뢰도 가중치 ${modifier}`,
    `출처 Open-Meteo (CC BY 4.0)`,
  ].filter(Boolean);
  return parts.join(" · ");
}

export function OpsWeatherLine({
  lat,
  lng,
  lang = "ko",
  className = "",
}: {
  lat: number;
  lng: number;
  lang?: LabelLanguage;
  className?: string;
}) {
  const en = lang === "en";
  const [data, setData] = useState<OpsWeatherResponse | null>(() => {
    const hit = cache.get(coordKey(lat, lng));
    return hit && Date.now() - hit.at < OPS_WEATHER_LINE_TTL_MS ? hit.value : null;
  });
  const [status, setStatus] = useState<"loading" | "ok" | "error">(() => {
    const hit = cache.get(coordKey(lat, lng));
    return hit && Date.now() - hit.at < OPS_WEATHER_LINE_TTL_MS ? "ok" : "loading";
  });

  useEffect(() => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
    let alive = true;
    setStatus("loading");
    void fetchOpsWeather(lat, lng).then((value) => {
      if (!alive) return;
      if (value) {
        setData(value);
        setStatus("ok");
      } else {
        setStatus("error");
      }
    });
    return () => {
      alive = false;
    };
  }, [lat, lng]);

  const text =
    status === "loading"
      ? en
        ? "Operational weather window: loading…"
        : "작전 기상 창: 확인 중…"
      : status === "error"
        ? formatOpsWeatherLine(null, lang)
        : formatOpsWeatherLine(data, lang);

  return (
    <p
      data-ops-weather-line
      data-ops-weather-status={status}
      data-ops-weather-condition={data?.condition ?? undefined}
      className={`font-mono text-micro leading-snug ${className}`.trim()}
    >
      {text}
    </p>
  );
}

export default OpsWeatherLine;
