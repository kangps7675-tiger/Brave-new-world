"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useDockExpanded } from "@/components/globe/dockExpandContext";
import { DESK_HAIRLINE, DESK_LABEL, DESK_NUM, DeskPanelHeader, LiveDot } from "@/components/globe/desk/DeskPanel";
import { PolymarketChart } from "@/components/globe/polymarket/PolymarketChart";
import { PolymarketHolders } from "@/components/globe/polymarket/PolymarketHolders";
import { PolymarketOrderBook } from "@/components/globe/polymarket/PolymarketOrderBook";
import { usePolymarketLive } from "@/components/globe/polymarket/usePolymarketLive";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { NewsTheater } from "@/lib/news/types";
import type {
  AxisStatus,
  PolymarketEvidencePayload,
  PolymarketHistoryPayload,
  PolymarketHoldersPayload,
  PolymarketInterval,
  PolymarketListPayload,
  PolymarketMarket,
  PolymarketTopic,
} from "@/lib/polymarket/types";

/**
 * 우측 도크 「예측」 — Polymarket 지정학 마켓.
 *
 * 목록은 10분마다, 선택한 마켓의 시계열·근거는 마켓을 고를 때 받는다.
 * 고른 마켓은 WebSocket으로 실시간 확률과 호가를 받고, 막히면 15초 폴링으로 내려간다.
 * 여기서 할 수 있는 일은 읽기뿐이다. 주문·매매·지갑 연결은 없다.
 */

const TOPIC_LABEL: Record<PolymarketTopic, { ko: string; en: string }> = {
  maritime: { ko: "해협·공역", en: "Chokepoint" },
  conflict: { ko: "전선·휴전", en: "Conflict" },
  leadership: { ko: "지도부", en: "Leadership" },
  other: { ko: "기타", en: "Other" },
};

const THEATER_LABEL: Record<NewsTheater, { ko: string; en: string }> = {
  "middle-east": { ko: "중동", en: "Middle East" },
  "russia-ukraine": { ko: "우크라이나·러시아", en: "Ukraine & Russia" },
  "china-taiwan": { ko: "대만 해협", en: "Taiwan Strait" },
  korea: { ko: "한반도", en: "Korea" },
  japan: { ko: "일본", en: "Japan" },
  "south-asia": { ko: "남아시아", en: "South Asia" },
  "southeast-asia": { ko: "동남아시아", en: "Southeast Asia" },
  "south-america": { ko: "남아메리카", en: "South America" },
  africa: { ko: "아프리카", en: "Africa" },
  arctic: { ko: "북극", en: "Arctic" },
  atlantic: { ko: "대서양", en: "Atlantic" },
  global: { ko: "전 세계", en: "Global" },
};

const INTERVALS: Array<{ id: PolymarketInterval; ko: string; en: string }> = [
  { id: "1d", ko: "1일", en: "1D" },
  { id: "1w", ko: "1주", en: "1W" },
  { id: "1m", ko: "1개월", en: "1M" },
];

function num(n: number | null): string {
  if (n == null) return "—";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return `${Math.round(n)}`;
}

function probabilityLabel(p: number): string {
  return `${(p * 100).toFixed(1).replace(/\.0$/, "")}%`;
}

function changeLabel(change: number | null): string {
  if (change == null) return "—";
  const pct = change * 100;
  if (Math.abs(pct) < 0.1) return "0.0%p";
  return `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%p`;
}

function dDay(market: PolymarketMarket, en: boolean): string {
  if (market.daysToClose == null) return "—";
  if (market.daysToClose === 0) return en ? "today" : "오늘";
  return `D-${market.daysToClose}`;
}

function shortDate(iso: string | null): string {
  if (!iso) return "—";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "—";
  return new Date(ts).toISOString().slice(5, 10).replace("-", "/");
}

function timeLabel(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  return new Date(ts).toISOString().slice(5, 16).replace("-", "/").replace("T", " ");
}

function AxisShell({
  title,
  status,
  lang,
  children,
}: {
  title: string;
  status: AxisStatus;
  lang: LabelLanguage;
  children: ReactNode;
}) {
  const en = lang === "en";
  return (
    <div className={`rounded-[2px] border ${DESK_HAIRLINE} bg-amber-500/[0.03]`}>
      <div className="flex items-center justify-between border-b border-amber-600/15 px-1.5 py-0.5">
        <span className="truncate font-mono text-micro font-semibold uppercase tracking-[0.08em] text-amber-200/75">
          {title}
        </span>
        <span
          className={`shrink-0 font-mono text-micro ${status === "ok" ? "text-emerald-300/80" : status === "thin" ? "text-amber-300/70" : "text-stone-400/70"}`}
        >
          {status === "ok" ? (en ? "data" : "값 있음") : status === "thin" ? (en ? "thin" : "적음") : en ? "none" : "없음"}
        </span>
      </div>
      <div className="space-y-0.5 px-1.5 py-1 text-micro leading-snug text-amber-100/80">{children}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="shrink-0 text-amber-200/55">{label}</span>
      <span className={`${DESK_NUM} truncate text-right text-amber-50`}>{value}</span>
    </div>
  );
}

function EvidenceSection({
  lang,
  evidence,
  loading,
}: {
  lang: LabelLanguage;
  evidence: PolymarketEvidencePayload | null;
  loading: boolean;
}) {
  const en = lang === "en";
  if (!evidence) {
    return (
      <p className="px-2 py-1.5 text-micro text-amber-200/50">
        {loading
          ? en
            ? "Loading evidence…"
            : "근거를 불러오는 중…"
          : en
            ? "Evidence could not be loaded."
            : "근거를 받지 못했습니다."}
      </p>
    );
  }
  const { official, physical, press, conclusion } = evidence;

  return (
    <div className="space-y-1 px-1.5 pb-1">
      <div className="grid grid-cols-1 gap-1">
        <AxisShell title={en ? "Official calendar & documents" : "공식 일정·문서"} status={official.status} lang={lang}>
          <Row label={en ? "Close date" : "마감"} value={official.daysToClose == null ? "—" : official.daysToClose === 0 ? (en ? "today" : "오늘") : `D-${official.daysToClose}`} />
          <Row
            label={en ? `Documents · ${official.docWindowDays}d` : `공식 문서 · ${official.docWindowDays}일`}
            value={`${official.docCount}${en ? "" : "건"}`}
          />
          {official.upcoming.map((row) => (
            <Row
              key={`${row.start}-${row.labelEn}`}
              label={en ? row.labelEn : row.labelKo}
              value={en ? `in ${row.daysAway}d` : `${row.daysAway}일 뒤`}
            />
          ))}
          {official.docs.slice(0, 2).map((doc) => (
            <a
              key={doc.url}
              href={doc.url}
              target="_blank"
              rel="noopener noreferrer"
              className="block truncate text-amber-200/70 underline-offset-2 hover:text-amber-50 hover:underline"
              title={`${doc.issuerId} · ${doc.publishedAt}`}
            >
              {doc.publishedAt.slice(5)} · {doc.titleKo ?? doc.title}
            </a>
          ))}
          {official.docCount === 0 && official.upcoming.length === 0 ? (
            <p className="text-amber-200/45">{en ? "Nothing matched in the last 14 days." : "최근 14일 안에 맞는 문서가 없습니다."}</p>
          ) : null}
        </AxisShell>

        <AxisShell title={en ? "Front line & physical" : "전선·물리"} status={physical.status} lang={lang}>
          {physical.theater ? (
            <Row label={en ? "Theater" : "무대"} value={en ? THEATER_LABEL[physical.theater].en : THEATER_LABEL[physical.theater].ko} />
          ) : (
            <p className="text-amber-200/45">{en ? "No theater matched this question." : "질문에서 전선 무대를 정하지 못했습니다."}</p>
          )}
          <Row label={en ? "Mentions · 7d" : "언급 · 7일"} value={physical.mentions == null ? "—" : num(physical.mentions)} />
          <Row
            label={en ? "vs previous days" : "직전 대비"}
            value={
              physical.changePct == null ? (
                "—"
              ) : (
                <span className={physical.changePct > 0 ? "text-rose-200/90" : physical.changePct < 0 ? "text-emerald-200/90" : ""}>
                  {physical.changePct > 0 ? "+" : ""}
                  {physical.changePct}%
                </span>
              )
            }
          />
          <Row label={en ? "FIRMS fires · 7d" : "화재 지점 · 7일"} value={physical.firmsFires == null ? "—" : num(physical.firmsFires)} />
          <Row label={en ? "Telegram alerts · 7d" : "텔레그램 경보 · 7일"} value={physical.telegramCount == null ? "—" : num(physical.telegramCount)} />
        </AxisShell>

        <AxisShell title={en ? "Press flow · 48h" : "보도 흐름 · 48시간"} status={press.status} lang={lang}>
          <Row label={en ? "Diplomacy" : "협상·외교"} value={`${press.diplomacy}${en ? "" : "건"}`} />
          <Row label={en ? "Escalation" : "격화"} value={`${press.escalation}${en ? "" : "건"}`} />
          <Row label={en ? "Matched items" : "맞은 기사"} value={`${press.total}${en ? "" : "건"}`} />
          {press.samples.map((item) => (
            <a
              key={item.url}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="block truncate text-amber-200/70 underline-offset-2 hover:text-amber-50 hover:underline"
              title={`${item.source} · ${item.title}`}
            >
              {timeLabel(item.at)} · {item.source}
            </a>
          ))}
        </AxisShell>
      </div>

      <div className="rounded-[2px] border border-amber-500/35 bg-amber-500/[0.06] px-2 py-1.5">
        <div className={`${DESK_LABEL} pb-0.5`}>{en ? "What the data says" : "합리적 결론"}</div>
        <p className="text-meta leading-snug text-amber-50">
          {conclusion ?? (en ? "Not enough evidence to draw a line yet." : "결론을 그을 만큼의 근거가 아직 없습니다.")}
        </p>
      </div>

      {evidence.notes.length > 0 ? (
        <ul className="space-y-0.5 px-0.5 text-micro text-amber-200/40">
          {evidence.notes.map((note) => (
            <li key={note}>· {note}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function PolymarketPanel({
  lang,
  compact = false,
  flush = false,
  onGoToLocation,
  focusMarketId = null,
  onFocusConsumed,
}: {
  lang: LabelLanguage;
  compact?: boolean;
  /** 도크 안 — 테두리·배경은 도크 것이므로 카드 틀을 벗긴다 */
  flush?: boolean;
  onGoToLocation?: (lat: number, lng: number) => void;
  /** 양피지 등 바깥에서 특정 마켓을 열어 달라고 할 때 */
  focusMarketId?: string | null;
  onFocusConsumed?: () => void;
}) {
  const en = lang === "en";
  const expanded = useDockExpanded();

  const [payload, setPayload] = useState<PolymarketListPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [topic, setTopic] = useState<PolymarketTopic | "all">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [intervalId, setIntervalSel] = useState<PolymarketInterval>("1w");
  const [history, setHistory] = useState<PolymarketHistoryPayload | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [evidence, setEvidence] = useState<PolymarketEvidencePayload | null>(null);
  const [evidenceLoading, setEvidenceLoading] = useState(false);
  const [holders, setHolders] = useState<PolymarketHoldersPayload | null>(null);
  const [holdersLoading, setHoldersLoading] = useState(false);

  const markets = payload?.markets ?? [];
  const filtered = useMemo(
    () => (topic === "all" ? markets : markets.filter((m) => m.topic === topic)),
    [markets, topic],
  );
  const selected = useMemo(() => markets.find((m) => m.id === selectedId) ?? null, [markets, selectedId]);
  const [selectedPin, setSelectedPin] = useState<number | null>(null);

  const live = usePolymarketLive(selected?.tokenId ?? null, Boolean(selected));

  const pullList = useCallback(async () => {
    try {
      const res = await fetch("/api/polymarket?limit=20");
      const json = (await res.json()) as PolymarketListPayload;
      setPayload(json);
      setListError(json.ok ? null : json.error ?? "list_unavailable");
    } catch {
      setListError("network");
    } finally {
      setLoading(false);
    }
  }, []);

  // 바깥에서 지정한 마켓을 목록에서 찾아 고른다 (목록이 늦게 와도 한 번은 적용)
  useEffect(() => {
    if (!focusMarketId || !payload) return;
    const hit = payload.markets.find((m) => m.id === focusMarketId || m.eventId === focusMarketId);
    if (hit) setSelectedId(hit.id);
    onFocusConsumed?.();
  }, [focusMarketId, payload, onFocusConsumed]);

  useEffect(() => {
    void pullList();
    const timer = window.setInterval(() => void pullList(), 10 * 60_000);
    return () => window.clearInterval(timer);
  }, [pullList]);

  useEffect(() => {
    if (!selected) {
      setHistory(null);
      setEvidence(null);
      setSelectedPin(null);
      return undefined;
    }
    let alive = true;
    setSelectedPin(null);
    const params = new URLSearchParams({
      tokenId: selected.tokenId,
      interval: intervalId,
      q: selected.question,
      title: selected.eventTitle,
      tags: selected.tags,
    });
    setHistoryLoading(true);
    setEvidenceLoading(true);
    setEvidence(null);

    void fetch(`/api/polymarket/history?${params.toString()}`)
      .then((res) => res.json() as Promise<PolymarketHistoryPayload>)
      .then((json) => {
        if (alive) setHistory(json);
      })
      .catch(() => alive && setHistory(null))
      .finally(() => alive && setHistoryLoading(false));

    const evidenceParams = new URLSearchParams({
      id: selected.id,
      q: selected.question,
      title: selected.eventTitle,
      tags: selected.tags,
      lang,
    });
    if (selected.endDate) evidenceParams.set("endDate", selected.endDate);
    evidenceParams.set("p", String(selected.probability));
    if (selected.change24h != null) evidenceParams.set("c", String(selected.change24h));

    void fetch(`/api/polymarket/evidence?${evidenceParams.toString()}`)
      .then((res) => res.json() as Promise<PolymarketEvidencePayload>)
      .then((json) => {
        if (alive && json && "official" in json) setEvidence(json);
      })
      .catch(() => alive && setEvidence(null))
      .finally(() => alive && setEvidenceLoading(false));

    return () => {
      alive = false;
    };
  }, [selected, intervalId, lang]);

  // 포지션 보유자 코멘트 — 사건 단위이고 가격이 크게 바뀌지 않아 마켓을 고를 때만 받는다
  useEffect(() => {
    if (!selected) {
      setHolders(null);
      return undefined;
    }
    let alive = true;
    setHoldersLoading(true);
    setHolders(null);
    const params = new URLSearchParams({
      eventId: selected.eventId,
      tokenId: selected.tokenId,
      p: String(selected.probability),
      url: selected.url,
    });
    if (selected.noTokenId) params.set("noTokenId", selected.noTokenId);
    void fetch(`/api/polymarket/holders?${params.toString()}`)
      .then((res) => res.json() as Promise<PolymarketHoldersPayload>)
      .then((json) => {
        if (alive && json && "notes" in json) setHolders(json);
      })
      .catch(() => alive && setHolders(null))
      .finally(() => alive && setHoldersLoading(false));
    return () => {
      alive = false;
    };
  }, [selected]);

  const livePrice = live.price;
  const shownProbability = livePrice ?? selected?.probability ?? null;
  const shownChange = selected?.change24h ?? null;
  const activePin = history?.pins.find((pin) => pin.t === selectedPin) ?? null;

  return (
    <section
      aria-label={en ? "Prediction markets from Polymarket" : "Polymarket 예측 시장"}
      className={`${flush ? "w-full" : "w-[min(26rem,92vw)]"} ${compact ? "text-micro" : ""}`}
    >
      <DeskPanelHeader
        label={en ? "Prediction markets · Polymarket" : "예측 시장 · Polymarket"}
        right={
          <span className="flex items-center gap-1">
            <LiveDot on={live.status === "live"} />
            {live.status === "live" ? (en ? "live" : "실시간") : live.status === "polling" ? (en ? "polling" : "폴링") : live.status === "connecting" ? (en ? "connecting" : "연결 중") : en ? "list" : "목록"}
          </span>
        }
      />

      <div className="flex flex-wrap gap-1 border-b border-amber-600/15 px-1.5 py-1">
        {(["all", "maritime", "conflict", "leadership"] as const).map((id) => {
          const on = topic === id;
          const label = id === "all" ? (en ? "All" : "전체") : en ? TOPIC_LABEL[id].en : TOPIC_LABEL[id].ko;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTopic(id)}
              aria-pressed={on}
              className={`rounded-[2px] border px-1.5 py-0.5 text-micro transition ${
                on
                  ? "border-amber-500/60 bg-amber-500/20 text-amber-50"
                  : "border-amber-600/25 text-amber-200/60 hover:text-amber-50"
              }`}
            >
              {label}
            </button>
          );
        })}
        <span className="ml-auto self-center font-mono text-micro text-amber-200/40">
          {payload ? `${filtered.length}/${markets.length}` : ""}
        </span>
      </div>

      {loading ? (
        <p className="px-2 py-2 text-micro text-amber-200/50">{en ? "Loading markets…" : "마켓을 불러오는 중…"}</p>
      ) : filtered.length === 0 ? (
        <p className="px-2 py-2 text-micro text-amber-200/55">
          {listError
            ? en
              ? "Polymarket markets could not be loaded."
              : "Polymarket 마켓을 받지 못했습니다."
            : en
              ? "No live geopolitics market in this group."
              : "이 갈래에서 지금 움직이는 마켓이 없습니다."}
        </p>
      ) : (
        <ul className={`divide-y divide-amber-600/12 ${expanded ? "max-h-[22rem]" : "max-h-[16rem]"} overflow-y-auto intel-scroll-y`}>
          {filtered.map((market) => {
            const on = market.id === selectedId;
            return (
              <li key={market.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(on ? null : market.id)}
                  aria-pressed={on}
                  className={`block w-full px-1.5 py-1 text-left transition ${on ? "bg-amber-500/10" : "hover:bg-amber-500/[0.06]"}`}
                >
                  <div className="flex items-start gap-1">
                    <span className="mt-[1px] shrink-0 rounded-[2px] border border-amber-600/30 px-1 font-mono text-micro text-amber-200/60">
                      {en ? TOPIC_LABEL[market.topic].en : TOPIC_LABEL[market.topic].ko}
                    </span>
                    <span className="min-w-0 flex-1 leading-tight text-amber-50">{market.question}</span>
                  </div>
                  <div className="mt-0.5 flex items-baseline gap-1.5 font-mono text-micro text-amber-200/50">
                    <span className={`${DESK_NUM} text-meta font-semibold text-amber-50`}>
                      {probabilityLabel(market.id === selectedId && livePrice != null ? livePrice : market.probability)}
                    </span>
                    <span
                      className={
                        market.change24h == null
                          ? "text-amber-200/40"
                          : market.change24h > 0
                            ? "text-amber-100"
                            : market.change24h < 0
                              ? "text-amber-200/60"
                              : ""
                      }
                    >
                      {changeLabel(market.change24h)}
                    </span>
                    <span>{en ? "$" : ""}{num(market.volume24h)}{en ? "" : " 거래"}</span>
                    <span>
                      {en ? "evidence " : "근거 "}
                      {market.evidence ? market.evidence.total : "—"}
                    </span>
                    <span className="ml-auto">{dDay(market, en)}</span>
                  </div>
                  <div className="mt-0.5 h-[2px] w-full bg-amber-600/15" aria-hidden>
                    <div
                      className="h-full bg-amber-400/70"
                      style={{ width: `${Math.round(market.probability * 100)}%` }}
                    />
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {selected ? (
        <div className={`border-t ${DESK_HAIRLINE}`} data-polymarket-detail>
          <div className="px-1.5 py-1">
            <div className="flex items-start gap-1">
              <h4 className="min-w-0 flex-1 text-meta font-semibold leading-tight text-amber-50">{selected.question}</h4>
              <a
                href={selected.url}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 rounded-[2px] border border-amber-500/40 px-1.5 py-0.5 font-mono text-micro text-amber-100 hover:bg-amber-500/20"
              >
                Polymarket ↗
              </a>
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className={`${DESK_NUM} text-2xl font-semibold text-amber-50`}>
                {shownProbability == null ? "—" : probabilityLabel(shownProbability)}
              </span>
              <span
                className={`${DESK_NUM} text-micro ${
                  shownChange == null ? "text-amber-200/40" : shownChange > 0 ? "text-amber-100" : shownChange < 0 ? "text-amber-200/60" : "text-amber-200/60"
                }`}
              >
                {changeLabel(shownChange)}
              </span>
              {livePrice != null ? (
                <span className="rounded-[2px] border border-emerald-400/40 px-1 font-mono text-micro text-emerald-200/90">
                  {en ? "live" : "실시간"}
                </span>
              ) : null}
              <span className="ml-auto font-mono text-micro text-amber-200/55">
                {en ? "close " : "마감 "}
                {dDay(selected, en)}
                {selected.endDate ? ` · ${shortDate(selected.endDate)}` : ""}
              </span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-mono text-micro text-amber-200/50">
              <span>
                {en ? "vol 24h " : "24시간 거래 "}
                {num(selected.volume24h)}
              </span>
              {selected.subjects.ko.length > 0 ? (
                <span className="truncate">
                  {en ? selected.subjects.en.slice(0, 3).join(" · ") : selected.subjects.ko.slice(0, 3).join(" · ")}
                </span>
              ) : null}
              {selected.focus && onGoToLocation ? (
                <button
                  type="button"
                  onClick={() => onGoToLocation(selected.focus!.lat, selected.focus!.lng)}
                  className="text-amber-300/80 underline-offset-2 hover:text-amber-50 hover:underline"
                >
                  {en ? "Show on globe" : "지구본에서 보기"}
                </button>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-1 border-y border-amber-600/15 px-1.5 py-0.5">
            {INTERVALS.map((item) => {
              const on = intervalId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setIntervalSel(item.id)}
                  aria-pressed={on}
                  className={`rounded-[2px] px-1.5 py-0.5 font-mono text-micro ${
                    on ? "bg-amber-500/20 text-amber-50" : "text-amber-200/55 hover:text-amber-50"
                  }`}
                >
                  {en ? item.en : item.ko}
                </button>
              );
            })}
            <span className="ml-auto font-mono text-micro text-amber-200/40">
              {historyLoading ? (en ? "loading…" : "불러오는 중…") : history ? `${history.points.length}${en ? " pts" : "점"}` : ""}
            </span>
          </div>

          {history ? (
            <PolymarketChart
              points={history.points}
              inflections={history.inflections}
              pins={history.pins}
              interval={history.interval}
              lang={lang}
              livePrice={livePrice}
              liveAt={live.asOf}
              selectedPin={selectedPin}
              onSelectPin={setSelectedPin}
              emptyText={en ? "No price history for this period." : "이 기간의 시계열이 없습니다."}
              ariaLabel={en ? "Probability history" : "확률 추이"}
            />
          ) : (
            <p className="px-2 py-2 text-micro text-amber-200/50">
              {historyLoading ? (en ? "Loading price history…" : "시계열을 불러오는 중…") : en ? "No price history." : "시계열이 없습니다."}
            </p>
          )}

          {activePin ? (
            <div className="mx-1.5 mb-1 rounded-[2px] border border-amber-500/40 bg-[#171008]/95 px-1.5 py-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono text-micro text-amber-200/70">
                  {timeLabel(new Date(activePin.t * 1000).toISOString())} · {probabilityLabel(activePin.from)} →{" "}
                  {probabilityLabel(activePin.to)} ({activePin.delta > 0 ? "+" : ""}
                  {(activePin.delta * 100).toFixed(1)}%p)
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedPin(null)}
                  className="font-mono text-micro text-amber-200/50 hover:text-amber-50"
                  aria-label={en ? "Close turning point" : "변곡점 닫기"}
                >
                  ✕
                </button>
              </div>
              {activePin.items.length === 0 ? (
                <p className="mt-0.5 text-micro text-amber-200/50">
                  {en
                    ? `No news or official document matched within ±${history?.windowHours ?? 6}h.`
                    : `앞뒤 ${history?.windowHours ?? 6}시간 안에 맞는 속보·공식문서가 없습니다.`}
                </p>
              ) : (
                <ul className="mt-0.5 space-y-0.5">
                  {activePin.items.map((item) => (
                    <li key={`${item.kind}-${item.url}`} className="leading-snug">
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-amber-100/90 underline-offset-2 hover:text-amber-50 hover:underline"
                      >
                        {item.kind === "official" ? (en ? "[doc] " : "[문서] ") : ""}
                        {item.titleKo ?? item.title}
                      </a>
                      <span className="ml-1 font-mono text-micro text-amber-200/45">
                        {item.source} · {item.timePrecision === "date" ? (en ? "date only" : "발행일 기준") : timeLabel(item.at)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}

          {/* 실시간 호가 — WebSocket이 살아 있으면 화면이 스스로 바뀐다 */}
          <div className={`border-t ${DESK_HAIRLINE}`}>
            <div className="flex items-center justify-between px-1.5 py-0.5">
              <span className={`${DESK_LABEL}`}>{en ? "Order book" : "호가창"}</span>
              <span className="font-mono text-micro text-amber-200/45">
                {live.status === "live"
                  ? en
                    ? "websocket"
                    : "웹소켓"
                  : live.status === "polling"
                    ? en
                      ? "15s poll"
                      : "15초 폴링"
                    : live.status === "connecting"
                      ? en
                        ? "connecting"
                        : "연결 중"
                      : en
                        ? "offline"
                        : "연결 안 됨"}
                {live.events > 0 ? ` · ${live.events}` : ""}
              </span>
            </div>
            <PolymarketOrderBook lang={lang} book={live.book} status={live.status} />
          </div>

          <EvidenceSection lang={lang} evidence={evidence} loading={evidenceLoading} />

          <div className="px-1.5 pb-1">
            <PolymarketHolders lang={lang} data={holders} loading={holdersLoading} />
          </div>

          {selected.resolution ? (
            <details className="border-t border-amber-600/15 px-1.5 py-1">
              <summary className="cursor-pointer font-mono text-micro text-amber-200/60">{en ? "Resolution rules" : "판정 조건"}</summary>
              <p className="mt-0.5 text-micro leading-snug text-amber-100/70">{selected.resolution}</p>
            </details>
          ) : null}

          <p className="border-t border-amber-600/15 px-1.5 py-1 text-micro leading-snug text-amber-200/40">
            {en
              ? "These are market prices from Polymarket, not a call to trade. No orders can be placed from here."
              : "확률은 Polymarket 참여자들이 매긴 가격입니다. 여기서 매매를 권하지 않고, 주문도 넣을 수 없습니다."}
          </p>
        </div>
      ) : (
        <p className="border-t border-amber-600/15 px-1.5 py-1 text-micro leading-snug text-amber-200/45">
          {en
            ? "Pick a market to see its probability history, order book and the evidence behind it."
            : "마켓을 고르면 확률 추이, 호가창, 그 뒤의 근거를 함께 보여 줍니다."}
        </p>
      )}
    </section>
  );
}
