"use client";

import { useEffect, useMemo, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { StackItem } from "@/lib/incidentStack/build";
import type { OfficialRecord } from "@/lib/officialRecords";
import { useOfficialRecords } from "@/hooks/useOfficialRecords";
import { useDialog } from "@/hooks/useDialog";
import { zc } from "@/lib/uiStack";
import {
  bgpHeadline,
  euGasHeadline,
  mobileOfficialRecordsOrder,
  powerGridAlertCount,
  powerGridHeadline,
  selectMobileCapexSignals,
  type MobileCapexSignal,
} from "@/lib/mobileApp/signalStrip";
import {
  EuGasStorageStrip,
  type EuGasFeedState,
} from "@/components/globe/EuGasStorageStrip";
import { PowerGridStrip, type PowerGridFeedState } from "@/components/globe/PowerGridStrip";
import { BgpRoutingSection, type BgpRoutingFeedState } from "@/components/globe/BgpRoutingSection";
import { SecDscaLivePanel } from "@/components/globe/SecDscaLivePanel";
import { useSecDscaLive } from "@/components/globe/hooks/useSecDscaLive";
import { ThinkTankFeedPanel } from "@/components/globe/ThinkTankFeedPanel";
import { AlliedNuclearWatchPanel } from "@/components/globe/AlliedNuclearWatchPanel";
import { OfficialRecordA4Modal } from "@/components/globe/OfficialRecordA4Modal";
import type { EuGasStoragePayload } from "@/lib/euGasStorage";
import type { PowerGridPayload } from "@/lib/powerGrid";
import type { BgpRoutingPayload } from "@/lib/bgpRouting";
import {
  CAPEX_FOCUS_LABEL,
  CAPEX_REFERENCE_LABEL,
  CAPEX_REFERENCE_VISIBLE_MAX,
} from "@/lib/capexContext";
import { tickerDisplayName } from "@/lib/stockTickers";
import { formatBaselineMultiple } from "@/lib/signalBaseline";
import { physicalMovesFromItems, type PhysicalMoveRow } from "@/lib/liveDesk/signalBoard";

const PAPER = "#F5EFE4";
const INK = "#141310";
const BODY = "#3A3327";
const MUTED = "#5B4F3D";
const RULE = "#DDD4C3";
const WARM = "#8A5A12";
const WARN = "#B03A2E";

/** A4 원문 창에 세울 1등급 공식 원문 수 — 폰에서 이전·다음으로 넘겨 보기 좋은 만큼 */
export const MOBILE_A4_RECORDS_LIMIT = 12;

export type MobileSignalSheetKind = "energy" | "bgp" | "filings" | "thinktank" | "alliednuclear";

/**
 * 첫 화면이 뜬 뒤에만 데이터를 묻는다. 폰 첫 부팅(사건 목록·지도)이 끝나기 전에
 * 공식 원문·가스·전력·BGP 요청 네 개가 끼어들지 않게 잠깐 미룬다.
 */
function useIdleReady(delayMs = 1200): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [delayMs]);
  return ready;
}

export type MobileSignalStripViewProps = {
  en: boolean;
  /** 1등급 공식 원문 — 정렬된 순서 */
  tier1: readonly OfficialRecord[];
  gas: EuGasFeedState;
  power: PowerGridFeedState;
  bgp: BgpRoutingFeedState;
  capex: readonly MobileCapexSignal[];
  /** 물리 이상치 — 평시 대비 배수 ×N.N 상위. 없으면 그 줄을 그리지 않는다 */
  physical?: readonly PhysicalMoveRow[];
  onOpenA4: () => void;
  onOpenSheet: (kind: MobileSignalSheetKind) => void;
  onOpenCase: (id: string) => void;
};

/**
 * 「핵심 신호」 — 한 줄에 하나씩, 모바일에서 필요한 것만.
 *
 *  · 1차 공식 원문 A4(한글 자동 번역): 누르면 OfficialRecordA4Modal이 바로 열린다
 *  · 에너지·전력·가스: EU 가스 저장고·영국/독일 도매가 한 줄 → 누르면 전체 표
 *  · BGP 라우팅: 경보 건수 한 줄 → 누르면 국가별 표
 *  · 긴급공시·무기수출: 미 상장사 긴급공시·미 해외 무기수출 공고 → 누르면 원문 A4 목록
 *  · 싱크탱크: 누르면 양피지 리더로 읽을 글 목록
 *  · 국책·데이터센터 투자: 최대 두 건, 누르면 사건 파일
 *
 * 받은 값이 없으면 그 줄을 그리지 않는다(값을 지어내지 않는다).
 */
export function MobileSignalStripView({
  en,
  tier1,
  gas,
  power,
  bgp,
  capex,
  physical = [],
  onOpenA4,
  onOpenSheet,
  onOpenCase,
}: MobileSignalStripViewProps) {
  const gasLine = gas.kind === "ok" ? euGasHeadline(gas.payload) : null;
  const powerLine = power.kind === "ok" ? powerGridHeadline(power.payload, en) : null;
  const powerAlerts = power.kind === "ok" ? powerGridAlertCount(power.payload) : 0;
  const energyLine = [gasLine, powerLine].filter(Boolean).join(" · ");
  const bgpLine = bgp.kind === "ok" ? bgpHeadline(bgp.payload, en) : null;
  const latest = tier1[0] ?? null;

  /**
   * 기본은 두 줄만 보이고 나머지는 「더 보기」로 접는다(2026-12-20).
   * 접힌 줄도 HTML에는 남겨 둔다(검사·스크린리더가 줄 목록을 그대로 읽는다) — 화면에서만 display:none.
   */
  const [expanded, setExpanded] = useState(false);
  const presentKeys: string[] = [];
  // 핵심 시그널·배수는 기사 피드보다 먼저 스캔되도록 앞에 둔다
  if (physical.length > 0) presentKeys.push("physical");
  if (tier1.length > 0) presentKeys.push("a4");
  if (energyLine) presentKeys.push("energy");
  if (bgpLine) presentKeys.push("bgp");
  presentKeys.push("filings", "thinktank", "alliednuclear");
  if (capex.length > 0) presentKeys.push("capex");
  const previewCount = 2;
  const shownCount = expanded ? presentKeys.length : Math.min(previewCount, presentKeys.length);
  const rowDisplay = (key: string): "flex" | "none" =>
    presentKeys.indexOf(key) < shownCount ? "flex" : "none";

  const rowButton =
    "flex w-full items-baseline gap-2 border-t px-3 py-1.5 text-left transition-colors active:bg-[#EDE4D2] motion-reduce:transition-none";

  return (
    <div data-mobile-signal-rows>
      {physical.length > 0 ? (
        <ul className="border-t" style={{ borderColor: RULE, display: rowDisplay("physical") }} data-mobile-signal-physical-list>
          {physical.slice(0, 2).map((row) => (
            <li key={row.id}>
              <button
                type="button"
                onClick={() => onOpenCase(row.id)}
                className="flex w-full items-baseline gap-2 px-3 py-1.5 text-left active:bg-[#EDE4D2] motion-reduce:transition-none"
                data-mobile-signal="physical"
              >
                <span
                  className="shrink-0 rounded-sm px-1 font-mono text-micro font-bold tabular-nums"
                  style={{ background: "#FBEAE7", color: WARN }}
                  data-mobile-signal-multiple
                >
                  {formatBaselineMultiple(row.multiple)}
                </span>
                <span className="min-w-0 flex-1 truncate text-micro font-semibold" style={{ color: INK }}>
                  {row.title}
                </span>
                <span className="shrink-0 text-micro" style={{ color: MUTED }} aria-hidden>
                  →
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {tier1.length > 0 ? (
        <button
          type="button"
          onClick={onOpenA4}
          className={rowButton}
          style={{ borderColor: RULE, display: rowDisplay("a4") }}
          data-mobile-signal="official-a4"
          aria-label={
            en
              ? `Open ${tier1.length} primary official records on A4 with Korean translation`
              : `1차 공식 원문 ${tier1.length}건을 A4로 열기(한글 번역)`
          }
        >
          <span
            className="shrink-0 border px-1 font-mono text-micro font-bold leading-[1.4]"
            style={{ borderColor: MUTED, color: MUTED }}
          >
            A4
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline gap-1.5 text-micro">
              <span className="font-bold" style={{ color: INK }}>
                {en ? "Primary official records · A4" : "1차 공식 원문 · A4 한글 번역"}
              </span>
              <span className="shrink-0 font-mono tabular-nums" style={{ color: MUTED }}>
                {tier1.length}
              </span>
              <span className="ml-auto shrink-0 text-micro" style={{ color: WARM }}>
                {en ? "Open →" : "열기 →"}
              </span>
            </span>
            {latest ? (
              <span className="mt-0.5 block truncate text-micro" style={{ color: MUTED }}>
                {latest.source} · {latest.title}
              </span>
            ) : null}
          </span>
        </button>
      ) : null}

      {energyLine ? (
        <button
          type="button"
          onClick={() => onOpenSheet("energy")}
          className={rowButton}
          style={{ borderColor: RULE, display: rowDisplay("energy") }}
          data-mobile-signal="energy"
        >
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline gap-1.5 text-micro">
              <span className="font-bold" style={{ color: INK }}>
                {en ? "Energy · power · gas" : "에너지·전력·가스"}
              </span>
              {powerAlerts > 0 ? (
                <span
                  className="shrink-0 rounded-sm px-1 font-mono text-micro font-bold"
                  style={{ background: "#FBEAE7", color: WARN }}
                  data-mobile-signal-alert="power"
                >
                  {en ? `Alert ${powerAlerts}` : `경보 ${powerAlerts}`}
                </span>
              ) : null}
              <span className="ml-auto shrink-0 text-micro" style={{ color: MUTED }} aria-hidden>
                ›
              </span>
            </span>
            <span className="mt-0.5 block truncate font-mono text-micro leading-snug tabular-nums" style={{ color: BODY }}>
              {energyLine}
            </span>
          </span>
        </button>
      ) : null}

      {bgpLine ? (
        <button
          type="button"
          onClick={() => onOpenSheet("bgp")}
          className={rowButton}
          style={{ borderColor: RULE, display: rowDisplay("bgp") }}
          data-mobile-signal="bgp"
        >
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline gap-1.5 text-micro">
              <span className="font-bold" style={{ color: INK }}>
                {en ? "BGP routing" : "BGP 라우팅"}
              </span>
              <span className="ml-auto shrink-0 text-micro" style={{ color: MUTED }} aria-hidden>
                ›
              </span>
            </span>
            <span className="mt-0.5 block truncate text-micro leading-snug" style={{ color: BODY }}>
              {bgpLine}
            </span>
          </span>
        </button>
      ) : null}

      <button
        type="button"
        onClick={() => onOpenSheet("filings")}
        className={rowButton}
        style={{ borderColor: RULE, display: rowDisplay("filings") }}
        data-mobile-signal="filings"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-1.5 text-micro">
            <span className="font-bold" style={{ color: INK }}>
              {en ? "Filings · Arms sales" : "긴급공시·무기수출"}
            </span>
            <span className="ml-auto shrink-0 text-micro" style={{ color: MUTED }} aria-hidden>
              ›
            </span>
          </span>
          <span className="mt-0.5 block truncate text-micro leading-snug" style={{ color: BODY }}>
            {en
              ? "US corporate filings · US arms sales notices — open as A4"
              : "미 상장사 긴급공시 · 미 해외 무기수출 공고 — 원문 A4로 열기"}
          </span>
        </span>
      </button>

      <button
        type="button"
        onClick={() => onOpenSheet("thinktank")}
        className={rowButton}
        style={{ borderColor: RULE, display: rowDisplay("thinktank") }}
        data-mobile-signal="thinktank"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-1.5 text-micro">
            <span className="font-bold" style={{ color: INK }}>
              {en ? "Think tank analysis" : "싱크탱크 분석"}
            </span>
            <span className="ml-auto shrink-0 text-micro" style={{ color: MUTED }} aria-hidden>
              ›
            </span>
          </span>
          <span className="mt-0.5 block truncate text-micro leading-snug" style={{ color: BODY }}>
            {en
              ? "Research reports open in the parchment reader"
              : "연구기관 보고서를 양피지 리더로 읽기"}
          </span>
        </span>
      </button>

      <button
        type="button"
        onClick={() => onOpenSheet("alliednuclear")}
        className={rowButton}
        style={{ borderColor: RULE, display: rowDisplay("alliednuclear") }}
        data-mobile-signal="alliednuclear"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-1.5 text-micro">
            <span className="font-bold" style={{ color: INK }}>
              {en ? "Allied nuclear threshold" : "동맹국 핵 임계 감시"}
            </span>
            <span className="ml-auto shrink-0 text-micro" style={{ color: MUTED }} aria-hidden>
              ›
            </span>
          </span>
          <span className="mt-0.5 block truncate text-micro leading-snug" style={{ color: BODY }}>
            {en
              ? "Korea · Japan · Poland · Germany/EU · Saudi Arabia · Taiwan — verified sources"
              : "한국·일본·폴란드·독일/EU·사우디·대만 — 정책 논의·시그널·임계점과 원문 링크"}
          </span>
        </span>
      </button>

      {capex.length > 0 ? (
        <ul className="border-t" style={{ borderColor: RULE, display: rowDisplay("capex") }} data-mobile-signal-capex-list>
          {capex.map((signal) => (
            <li key={signal.id}>
              <button
                type="button"
                onClick={() => onOpenCase(signal.id)}
                className="flex w-full items-start gap-2 px-3 py-1.5 text-left active:bg-[#EDE4D2] motion-reduce:transition-none"
                data-mobile-signal="capex"
                data-mobile-capex-kind={signal.kind}
              >
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-1.5 text-micro">
                    <span
                      className="shrink-0 rounded-sm px-1 font-mono text-micro font-bold"
                      style={{ background: "#FBF0D8", color: WARM }}
                    >
                      {en ? "Capex" : "국책 투자"} · {signal.kindLabel}
                    </span>
                    <span className="ml-auto shrink-0 text-micro" style={{ color: MUTED }} aria-hidden>
                      →
                    </span>
                  </span>
                  <span className="mt-0.5 line-clamp-2 block text-micro font-semibold leading-snug" style={{ color: INK }}>
                    {signal.title}
                  </span>
                  {signal.referenceTickers && signal.referenceTickers.length > 0 ? (
                    <span
                      className="mt-1 block text-micro leading-snug"
                      style={{ color: BODY }}
                      data-mobile-capex-tickers
                    >
                      <span className="font-bold" style={{ color: WARM }}>
                        {CAPEX_REFERENCE_LABEL[en ? "en" : "ko"]}
                      </span>{" "}
                      {signal.referenceTickers
                        .slice(0, CAPEX_REFERENCE_VISIBLE_MAX)
                        .map((symbol) => `${tickerDisplayName(symbol, en ? "en" : "ko")}(${symbol})`)
                        .join(" · ")}
                    </span>
                  ) : null}
                  {signal.focusName ? (
                    <span
                      className="mt-0.5 block text-micro leading-snug"
                      style={{ color: MUTED }}
                      data-mobile-capex-focus
                    >
                      <span className="font-bold" style={{ color: WARM }}>
                        {CAPEX_FOCUS_LABEL[en ? "en" : "ko"]}
                      </span>{" "}
                      {signal.focusName}
                    </span>
                  ) : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {presentKeys.length > previewCount ? (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          data-mobile-signal-more-toggle
          className="flex w-full items-center justify-center gap-1 border-t px-3 py-1.5 text-meta font-semibold"
          style={{ borderColor: RULE, color: INK }}
        >
          {expanded
            ? en
              ? "Show less ▴"
              : "접기 ▴"
            : en
              ? `More ${presentKeys.length - previewCount} ▾`
              : `더 보기 ${presentKeys.length - previewCount}건 ▾`}
        </button>
      ) : null}
    </div>
  );
}

/** 시트 안에서만 부르는 긴급공시·무기수출 몸통 — 시트를 열 때 처음 요청이 나간다 */
function FilingsSheetBody({ lang }: { lang: LabelLanguage }) {
  const { sec, dsca } = useSecDscaLive();
  return <SecDscaLivePanel lang={lang} sec={sec} dsca={dsca} />;
}

const SHEET_TITLE: Record<MobileSignalSheetKind, { ko: string; en: string }> = {
  energy: { ko: "에너지·전력·가스", en: "Energy · power · gas" },
  bgp: { ko: "BGP 라우팅 경보", en: "BGP routing early warning" },
  filings: { ko: "긴급공시·무기수출 · 원문 A4", en: "Filings · Arms sales · A4" },
  thinktank: { ko: "싱크탱크 분석", en: "Think tank analysis" },
  alliednuclear: { ko: "동맹국 핵 임계 감시", en: "Allied nuclear threshold" },
};

function MobileSignalSheet({
  kind,
  lang,
  en,
  onClose,
}: {
  kind: MobileSignalSheetKind;
  lang: LabelLanguage;
  en: boolean;
  onClose: () => void;
}) {
  const dialogRef = useDialog<HTMLDivElement>({ open: true, onClose });
  const title = SHEET_TITLE[kind][en ? "en" : "ko"];
  return (
    <div
      className={`fixed inset-0 flex items-center justify-center bg-black/70 p-2 ${zc("toast")}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      data-mobile-signal-sheet={kind}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="flex max-h-[92vh] w-full max-w-[30rem] flex-col overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termBg text-cv-termText shadow-2xl outline-none"
      >
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-cv-termLine bg-cv-termPanel px-2.5 py-1.5">
          <span className="min-w-0 truncate font-mono text-micro font-semibold uppercase tracking-[0.14em] text-cv-amberText">
            {title}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label={en ? "Close" : "닫기"}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] border border-cv-termLine text-caption leading-none text-cv-termText"
            data-mobile-signal-sheet-close
          >
            ×
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {kind === "energy" ? (
            <>
              <EuGasStorageStrip lang={lang} />
              <PowerGridStrip lang={lang} compact />
            </>
          ) : null}
          {kind === "bgp" ? <BgpRoutingSection lang={lang} compact /> : null}
          {kind === "filings" ? <FilingsSheetBody lang={lang} /> : null}
          {kind === "thinktank" ? <ThinkTankFeedPanel lang={lang} compact /> : null}
          {kind === "alliednuclear" ? <AlliedNuclearWatchPanel en={en} compact /> : null}
        </div>
      </div>
    </div>
  );
}

export type MobileSignalStripProps = {
  en: boolean;
  lang: LabelLanguage;
  /** 사건 목록 — 국책·데이터센터 투자 속보를 고른다 */
  items: readonly StackItem[];
  onOpenCase: (id: string) => void;
};

/**
 * 폰 사건 첫 화면의 「핵심 신호」 줄(붙이는 쪽).
 *
 * 첫 화면이 그려진 뒤에만 요청을 보내고(useIdleReady), 상세 표·차트는 탭했을 때
 * 시트로 연다. 그래서 사건 탭 첫 스크롤에는 한 줄짜리 신호만 남는다.
 */
export function MobileSignalStrip({ en, lang, items, onOpenCase }: MobileSignalStripProps) {
  const ready = useIdleReady();
  const records = useOfficialRecords(ready);
  const [gas, setGas] = useState<EuGasFeedState>({ kind: "loading" });
  const [power, setPower] = useState<PowerGridFeedState>({ kind: "loading" });
  const [bgp, setBgp] = useState<BgpRoutingFeedState>({ kind: "loading" });
  const [a4Open, setA4Open] = useState(false);
  const [sheet, setSheet] = useState<MobileSignalSheetKind | null>(null);

  useEffect(() => {
    if (!ready) return undefined;
    let alive = true;

    void fetch("/api/eu-gas-storage", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<EuGasStoragePayload>) : null))
      .then((payload) => {
        if (!alive) return;
        if (payload && typeof payload === "object" && payload.eu && typeof payload.eu === "object") {
          if (payload.ok === true && payload.available !== false) setGas({ kind: "ok", payload });
          else if (payload.needsKey === "GIE_API_KEY") setGas({ kind: "needs-key", payload });
          else setGas({ kind: "error" });
        } else {
          setGas({ kind: "error" });
        }
      })
      .catch(() => {
        if (alive) setGas({ kind: "error" });
      });

    void fetch("/api/power-grid", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<PowerGridPayload>) : null))
      .then((payload) => {
        if (!alive) return;
        if (payload && payload.ok === true && Array.isArray(payload.markets)) setPower({ kind: "ok", payload });
        else setPower({ kind: "error" });
      })
      .catch(() => {
        if (alive) setPower({ kind: "error" });
      });

    void fetch("/api/bgp-routing", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<BgpRoutingPayload>) : null))
      .then((payload) => {
        if (!alive) return;
        if (payload && payload.ok === true && Array.isArray(payload.countries)) setBgp({ kind: "ok", payload });
        else setBgp({ kind: "error" });
      })
      .catch(() => {
        if (alive) setBgp({ kind: "error" });
      });

    return () => {
      alive = false;
    };
  }, [ready]);

  const tier1 = useMemo(
    () => mobileOfficialRecordsOrder(records).slice(0, MOBILE_A4_RECORDS_LIMIT),
    [records],
  );
  const capex = useMemo(() => selectMobileCapexSignals(items, en, 2), [items, en]);
  const physical = useMemo(() => physicalMovesFromItems(items, 2), [items]);

  if (!ready) return null;

  return (
    <section
      className="shrink-0 border-b pb-1"
      style={{ borderColor: RULE, background: PAPER }}
      aria-label={en ? "Core signals" : "핵심 신호"}
      data-mobile-signal-strip
    >
      <h2 className="px-3 pb-0.5 pt-1.5 text-micro font-bold uppercase tracking-wider" style={{ color: MUTED }}>
        {en ? "Core signals" : "핵심 신호"}
      </h2>
      <MobileSignalStripView
        en={en}
        tier1={tier1}
        gas={gas}
        power={power}
        bgp={bgp}
        capex={capex}
        physical={physical}
        onOpenA4={() => setA4Open(true)}
        onOpenSheet={(kind) => setSheet(kind)}
        onOpenCase={onOpenCase}
      />
      {a4Open && tier1.length > 0 ? (
        <OfficialRecordA4Modal en={en} records={tier1} onClose={() => setA4Open(false)} />
      ) : null}
      {sheet ? (
        <MobileSignalSheet kind={sheet} lang={lang} en={en} onClose={() => setSheet(null)} />
      ) : null}
    </section>
  );
}

export default MobileSignalStrip;
