"use client";

import { useState } from "react";
import type { AisVessel } from "@/data/geoTypes";
import { RouteCheckBlock } from "@/components/globe/RouteCheckBlock";
import { useFleetWatch } from "@/hooks/useFleetWatch";
import { useSeaBrief } from "@/hooks/useSeaBrief";
import { parseFleetInput } from "@/lib/myFleet";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { SEA_REGIONS, SEA_REGION_VIEW, type SeaRegion, type SeaStance, type SeaTrend } from "@/lib/seaBrief";
import { useRouteStripOpen } from "@/lib/routeStripStore";
import { zc } from "@/lib/uiStack";
import { WAR_RISK_REGION_LABEL_KO } from "@/lib/warRisk/regionGeo";

const LABEL_EN: Record<SeaRegion, string> = {
  "red-sea": "Red Sea · Gulf of Aden",
  hormuz: "Hormuz · Gulf",
  "black-sea": "Black Sea",
  "taiwan-strait": "Taiwan Strait",
  malacca: "Malacca",
};

const STANCE: Record<SeaStance, { ko: string; en: string; cls: string }> = {
  avoid: { ko: "우회 검토", en: "Consider rerouting", cls: "bg-rose-600 text-white" },
  caution: { ko: "주의하며 통항", en: "Transit with caution", cls: "bg-amber-500 text-black" },
  normal: { ko: "특이 신호 없음", en: "No notable signal", cls: "bg-emerald-600 text-white" },
  nodata: { ko: "자료 없음", en: "No data", cls: "bg-slate-600 text-white" },
};

const TREND: Record<SeaTrend, { ko: string; en: string }> = {
  rising: { ko: "위험 커지는 중", en: "Rising" },
  easing: { ko: "잦아드는 중", en: "Easing" },
  flat: { ko: "비슷한 수준", en: "Flat" },
  quiet: { ko: "조용함", en: "Quiet" },
};

type Props = {
  lang: LabelLanguage;
  onGoToLocation: (lat: number, lng: number) => void;
  /** 「내 배」를 MMSI·선명으로 맞춰 볼 AIS 선박 */
  vessels?: readonly AisVessel[];
  /** 우측 도크 안 — 띄우는 버튼·고정 좌표 없이 내용만 그린다 */
  embedded?: boolean;
};

/** 해역을 고르면 최근 피격·보험료·파고를 묶어 「지나가도 되나」를 한 장으로 답한다. */
export function SeaRegionPanel({ lang, onGoToLocation, vessels = [], embedded = false }: Props) {
  const en = lang === "en";
  const stripOpen = useRouteStripOpen();
  const [open, setOpen] = useState(false);
  const [region, setRegion] = useState<SeaRegion>("hormuz");
  const { loading, brief } = useSeaBrief(region, open || embedded, lang);
  const { fleet, setFleet, statuses, alerts } = useFleetWatch(vessels);
  const [fleetText, setFleetText] = useState("");
  const [notifPerm, setNotifPerm] = useState<string>(typeof Notification === "undefined" ? "unsupported" : Notification.permission);

  const pick = (r: SeaRegion) => {
    setRegion(r);
    const v = SEA_REGION_VIEW[r];
    onGoToLocation(v.lat, v.lng);
  };

  const fleetBlock = (
    <div className="border-t border-cv-termLine/70 pt-3">
      <p className="mb-1 text-micro font-semibold text-cv-text2">{en ? "My ships" : "내 배"}</p>
      {alerts.length > 0 ? (
        <ul className="mb-2 space-y-1">
          {alerts.map((a) => (
            <li key={`${a.entry.value}:${a.incident.id}`} className="rounded-sm bg-rose-600/30 px-2 py-1 text-meta text-rose-50">
              {a.vesselName ?? a.entry.value}
              {en ? ` — ${a.distanceNm} nm from a ${a.incident.incidentTypeName} (last 72h)` : ` — 최근 72시간 사건(${a.incident.incidentTypeName}) 지점에서 ${a.distanceNm}해리`}
            </li>
          ))}
        </ul>
      ) : fleet.length > 0 ? (
        <p className="mb-2 text-micro text-cv-termMuted">{en ? "No ship of yours is within 50 nm of a recent incident." : "최근 72시간 사건 50해리 안에 든 내 배는 없습니다."}</p>
      ) : null}
      {statuses.length > 0 ? (
        <ul className="mb-2 space-y-0.5 text-micro text-cv-text2">
          {statuses.map((s) => (
            <li key={`${s.entry.kind}:${s.entry.value}`} className="flex items-center gap-1">
              <span className="font-medium">{s.entry.value}</span>
              <span className="text-cv-termMuted">
                {s.entry.kind === "imo" ? (en ? "IMO — AIS match not possible, use MMSI" : "IMO — AIS와 맞출 수 없음, MMSI로 등록") : s.vessel ? (en ? "on AIS" : "AIS 수신 중") : en ? "not on AIS now (no data)" : "지금 AIS에 없음 (자료 없음)"}
              </span>
              {s.vessel ? (
                <button type="button" className="ml-auto rounded-sm bg-cv-focus/20 px-1.5" onClick={() => onGoToLocation(s.vessel!.lat, s.vessel!.lng)}>
                  {en ? "go" : "이동"}
                </button>
              ) : null}
              <button type="button" aria-label={en ? "Remove" : "빼기"} className={s.vessel ? "px-1" : "ml-auto px-1"} onClick={() => setFleet(fleet.filter((e) => e !== s.entry))}>
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <textarea
        value={fleetText}
        onChange={(e) => setFleetText(e.target.value)}
        rows={2}
        placeholder={en ? "MMSI (9 digits) or ship name, one per line" : "MMSI(9자리) 또는 선명, 줄바꿈으로 여러 척"}
        className="w-full rounded-sm border border-cv-termLine/70 bg-cv-termBg px-2 py-1 text-micro text-cv-termText placeholder:text-cv-termMuted"
      />
      <div className="mt-1 flex gap-1">
        <button
          type="button"
          className="rounded-sm bg-cv-focus/25 px-2 py-1 text-micro font-semibold"
          onClick={() => {
            const add = parseFleetInput(fleetText);
            const merged = parseFleetInput([...fleet, ...add].map((e) => e.value).join("\n"));
            setFleet(merged);
            setFleetText("");
          }}
        >
          {en ? "Add" : "추가"}
        </button>
        {notifPerm === "default" ? (
          <button
            type="button"
            className="rounded-sm bg-cv-warn/20 px-2 py-1 text-micro"
            onClick={() => void Notification.requestPermission().then(setNotifPerm)}
          >
            {en ? "Allow browser alerts" : "브라우저 알림 허용"}
          </button>
        ) : null}
      </div>
      <p className="mt-1 text-micro text-cv-termMuted">
        {en ? "Stored in this browser only. Alerts work while this tab is open." : "이 브라우저에만 저장됩니다. 알림은 탭이 열려 있을 때만 갑니다."}
      </p>
    </div>
  );

  const st = brief ? STANCE[brief.stance] : null;

  const regionNav = (
    <nav className="flex flex-wrap gap-1 border-b border-cv-termLine/70 px-2 py-1.5">
      {SEA_REGIONS.map((r) => (
        <button
          key={r}
          type="button"
          onClick={() => pick(r)}
          aria-current={r === region}
          className={`rounded-sm px-2 py-1 text-micro ${r === region ? "bg-cv-focus/25 font-semibold" : "bg-cv-termBg hover:bg-cv-amber/10"}`}
        >
          {en ? LABEL_EN[r] : WAR_RISK_REGION_LABEL_KO[r]}
        </button>
      ))}
    </nav>
  );

  const seaBody = (
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
      {loading && !brief ? <p className="text-meta text-cv-termMuted">{en ? "Loading…" : "불러오는 중…"}</p> : null}
      {brief && st ? (
        <>
          <div className="flex items-center gap-2">
            <span className={`rounded-sm px-2 py-1 text-caption font-bold ${st.cls}`}>{en ? st.en : st.ko}</span>
            <span className="text-meta text-cv-text2">{en ? TREND[brief.trend].en : TREND[brief.trend].ko}</span>
          </div>
          {brief.anchorages.length > 0 ? (
            <ul className="space-y-0.5 text-meta text-cv-termText">
              {brief.anchorages.map((a) => (
                <li key={a.nameKo}>
                  {en ? a.nameEn : a.nameKo} · {a.n}
                  {en ? "" : "건"}
                </li>
              ))}
            </ul>
          ) : null}
          <ul className="list-disc space-y-1 pl-4 text-meta leading-snug text-cv-termText">
            {brief.reasons.map((x) => (
              <li key={x}>{x}</li>
            ))}
            {brief.premium?.url ? (
              <li>
                <a href={brief.premium.url} target="_blank" rel="noreferrer" className="underline decoration-cv-line">
                  {en ? "Premium source" : "보험료 출처 보기"}
                </a>
              </li>
            ) : null}
          </ul>
          <div>
            <p className="mb-1 text-micro font-semibold text-cv-text2">{en ? "What this cannot tell you" : "이 판단이 말해 주지 못하는 것"}</p>
            <ul className="list-disc space-y-0.5 pl-4 text-micro leading-snug text-cv-termMuted">
              {brief.limits.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
        </>
      ) : null}
      <RouteCheckBlock lang={lang} onShowRoute={onGoToLocation} />
      {fleetBlock}
    </div>
  );

  if (embedded) {
    return (
      <div className="flex w-full flex-col" aria-label={en ? "Sea region check" : "해역 판단"} data-sea-region-panel>
        {regionNav}
        {seaBody}
      </div>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-sea-region-open
        className={`pointer-events-auto fixed bottom-16 left-3 rounded-[2px] border border-cv-termLine/70 bg-cv-termBg px-3 py-2 font-mono text-caption font-semibold text-cv-termText shadow-lg hover:border-cv-focus hover:bg-cv-amber/10 ${zc("panel")}`}
      >
        {en ? "Sea check" : "해역 판단"}
      </button>
    );
  }

  return (
    <aside
      className={`pointer-events-auto fixed ${stripOpen ? "bottom-[11.5rem]" : "bottom-16"} left-3 flex max-h-[70vh] transition-[bottom] duration-300 motion-reduce:transition-none w-[min(22rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-[2px] border border-cv-termLine/70 bg-cv-termBg text-cv-termText shadow-2xl ${zc("panel")}`}
      aria-label={en ? "Sea region check" : "해역 판단"}
      data-sea-region-panel
    >
      <header className="flex items-center justify-between border-b border-cv-termLine/70 px-3 py-2">
        <span className="text-caption font-semibold">{en ? "Is this sea passable now?" : "이 바다, 지금 지나다닐 만한가"}</span>
        <button type="button" onClick={() => setOpen(false)} aria-label={en ? "Close" : "닫기"} className="rounded-[2px] px-2 text-cv-text2 hover:bg-cv-amber/10 hover:text-cv-termText">
          ×
        </button>
      </header>
      {regionNav}
      {seaBody}
    </aside>
  );
}
