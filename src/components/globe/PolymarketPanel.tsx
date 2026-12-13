"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { PolymarketChart } from "@/components/globe/polymarket/PolymarketChart";
import { PolymarketFocusModal } from "@/components/globe/polymarket/PolymarketFocusModal";
import { PolymarketSpikeBanner } from "@/components/globe/polymarket/PolymarketSpikeBanner";
import { PaperLabel } from "@/components/globe/polymarket/PolymarketReportBlocks";
import { PM_ALERT, PM_BODY, PM_FAINT, PM_INK, PM_MUTED, PM_OK, PM_PAPER, PM_PAPER_SOFT, PM_RULE } from "@/components/globe/polymarket/paper";
import { emitBreakingDispatchSound, emitPinTickSound } from "@/components/SoundEffectsBridge";
import { usePolymarketLive } from "@/components/globe/polymarket/usePolymarketLive";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { closeState, pickHeadlineMarket } from "@/lib/polymarket/markets";
import { createSpikeTracker, detectSpike, shouldPlaySpikeSound, type Spike } from "@/lib/polymarket/spike";
import type {
  PolymarketEvidencePayload,
  PolymarketHistoryPayload,
  PolymarketHoldersPayload,
  PolymarketInterval,
  PolymarketListPayload,
  PolymarketMarket,
  PolymarketTopic,
  PolymarketWhalesPayload,
} from "@/lib/polymarket/types";

/**
 * Polymarket 마켓 목록 — 상단 nav 칩을 누르면 내려오는 팝오버에 산다.
 *
 * 목록은 제목·확률·24시간 변동만 둔다. 한 줄을 누르면 보고서 창이 열리고,
 * 그 창에서 그래프·근거·보유자·큰손 체결을 본다. 첫 진입에는 거래가 크고 많이 움직인
 * 마켓 하나를 자동으로 크게 연다(닫으면 다시 열지 않는다).
 *
 * 읽기 전용이다. 주문·지갑·서명 경로는 없다.
 */

const FOCUS_DISMISS_KEY = "cv-polymarket-focus-dismissed-v1";

function focusWasDismissed(): boolean {
  try {
    return window.localStorage.getItem(FOCUS_DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

function rememberFocusDismissed(): void {
  try {
    window.localStorage.setItem(FOCUS_DISMISS_KEY, "1");
  } catch {
    // 저장 못 해도 이번 방문에는 닫힌 채로 둔다
  }
}

const TOPIC_LABEL: Record<PolymarketTopic, { ko: string; en: string }> = {
  maritime: { ko: "해협·공역", en: "Chokepoint" },
  conflict: { ko: "전선·휴전", en: "Conflict" },
  leadership: { ko: "지도부", en: "Leadership" },
  other: { ko: "기타", en: "Other" },
};

function probabilityLabel(p: number): string {
  return `${(p * 100).toFixed(1).replace(/\.0$/, "")}%`;
}

function dDayLabel(market: PolymarketMarket, en: boolean): string {
  const state = closeState(market.endDate, Date.now());
  if (state === "none") return "";
  if (state === "passed") return en ? "past close" : "마감 지남";
  if (state === "today") return en ? "today" : "오늘";
  return market.daysToClose == null ? "" : `D-${market.daysToClose}`;
}

function changeLabel(change: number | null): string {
  if (change == null) return "—";
  const pct = change * 100;
  if (Math.abs(pct) < 0.1) return "0.0%p";
  return `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%p`;
}

const LIST_REFRESH_OPEN_MS = 30_000;
const LIST_REFRESH_IDLE_MS = 10 * 60_000;

export function PolymarketPanel({
  lang,
  compact = false,
  onGoToLocation,
  focusMarketId = null,
  onFocusConsumed,
  autoOpenHeadline = true,
  active = true,
}: {
  lang: LabelLanguage;
  compact?: boolean;
  onGoToLocation?: (lat: number, lng: number) => void;
  /** 양피지 등 바깥에서 특정 마켓을 열어 달라고 할 때 */
  focusMarketId?: string | null;
  onFocusConsumed?: () => void;
  /** 첫 진입에 대표 마켓을 한 번 크게 연다(창을 닫은 적 있으면 열지 않는다) */
  autoOpenHeadline?: boolean;
  /** 이 패널이 지금 화면에 보이는가 — 보일 때만 목록을 자주 새로 받는다 */
  active?: boolean;
}) {
  const en = lang === "en";

  const [payload, setPayload] = useState<PolymarketListPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [topic, setTopic] = useState<PolymarketTopic | "all">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusOpen, setFocusOpen] = useState(false);
  const [intervalId, setIntervalSel] = useState<PolymarketInterval>("1w");
  const [history, setHistory] = useState<PolymarketHistoryPayload | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [evidence, setEvidence] = useState<PolymarketEvidencePayload | null>(null);
  const [evidenceLoading, setEvidenceLoading] = useState(false);
  const [holders, setHolders] = useState<PolymarketHoldersPayload | null>(null);
  const [holdersLoading, setHoldersLoading] = useState(false);
  const [whales, setWhales] = useState<PolymarketWhalesPayload | null>(null);
  const [whalesLoading, setWhalesLoading] = useState(false);
  const [selectedPin, setSelectedPin] = useState<number | null>(null);
  const [spike, setSpike] = useState<{ market: PolymarketMarket; event: Spike } | null>(null);
  const [soundMuted, setSoundMuted] = useState(false);
  const spikeTracker = useRef(createSpikeTracker());
  const autoOpened = useRef(false);

  const markets = payload?.markets ?? [];
  const filtered = useMemo(
    () => (topic === "all" ? markets : markets.filter((m) => m.topic === topic)),
    [markets, topic],
  );
  const selected = useMemo(() => markets.find((m) => m.id === selectedId) ?? null, [markets, selectedId]);
  // 실시간 연결은 보고서 창이 열려 있는 동안만 켠다. 창을 닫으면 소켓도 같이 닫힌다.
  const live = usePolymarketLive(selected?.tokenId ?? null, focusOpen && Boolean(selected));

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

  // 목록은 팝오버가 열려 있는 동안만 30초마다 새로 받는다. 닫혀 있으면 10분마다 한 번.
  useEffect(() => {
    void pullList();
    const timer = window.setInterval(() => void pullList(), active ? LIST_REFRESH_OPEN_MS : LIST_REFRESH_IDLE_MS);
    return () => window.clearInterval(timer);
  }, [pullList, active]);

  /**
   * 첫 진입 자동 열기 — 거래가 크고 많이 움직인 마켓 하나.
   * 사용자가 ✕로 닫은 적이 있으면 다시 열지 않는다.
   */
  useEffect(() => {
    if (!autoOpenHeadline || autoOpened.current || !payload || payload.markets.length === 0) return;
    autoOpened.current = true;
    if (focusWasDismissed()) return;
    const headline = pickHeadlineMarket(payload.markets);
    if (!headline) return;
    setSelectedId(headline.id);
    setFocusOpen(true);
  }, [payload, autoOpenHeadline]);

  // 바깥에서 지정한 마켓 — 목록이 늦게 와도 한 번은 적용한다
  useEffect(() => {
    if (!focusMarketId || !payload) return;
    const hit = payload.markets.find((m) => m.id === focusMarketId || m.eventId === focusMarketId);
    if (hit) {
      setSelectedId(hit.id);
      setFocusOpen(true);
    }
    onFocusConsumed?.();
  }, [focusMarketId, payload, onFocusConsumed]);

  /**
   * 마켓 하나의 자료 4종(시계열·근거·보유자·큰손 체결)을 한 번에 받는다.
   * 미리 받아 둔 값이 있으면 즉시 그려 주고, 네트워크는 뒤에서 새로 받는다
   * (창을 열 때 로딩 화면이 보이지 않게 하려는 것).
   */
  const dataCache = useRef(new Map<string, { history: PolymarketHistoryPayload | null; evidence: PolymarketEvidencePayload | null; holders: PolymarketHoldersPayload | null; whales: PolymarketWhalesPayload | null; at: number; interval: PolymarketInterval }>());
  const inflight = useRef(new Set<string>());

  const urlsFor = useCallback((market: PolymarketMarket, interval: PolymarketInterval) => {
    const historyParams = new URLSearchParams({
      tokenId: market.tokenId,
      interval,
      q: market.question,
      title: market.eventTitle,
      tags: market.tags,
    });
    const evidenceParams = new URLSearchParams({
      id: market.id,
      q: market.question,
      title: market.eventTitle,
      tags: market.tags,
      lang,
    });
    if (market.endDate) evidenceParams.set("endDate", market.endDate);
    evidenceParams.set("p", String(market.probability));
    if (market.change24h != null) evidenceParams.set("c", String(market.change24h));
    const holderParams = new URLSearchParams({
      eventId: market.eventId,
      tokenId: market.tokenId,
      p: String(market.probability),
      url: market.url,
    });
    if (market.noTokenId) holderParams.set("noTokenId", market.noTokenId);
    const whaleParams = new URLSearchParams({ conditionId: market.conditionId ?? "" });
    return {
      history: `/api/polymarket/history?${historyParams.toString()}`,
      evidence: `/api/polymarket/evidence?${evidenceParams.toString()}`,
      holders: `/api/polymarket/holders?${holderParams.toString()}`,
      whales: market.conditionId ? `/api/polymarket/whales?${whaleParams.toString()}` : null,
    };
  }, [lang]);

  const loadMarket = useCallback(async (market: PolymarketMarket, interval: PolymarketInterval) => {
    const key = `${market.id}:${interval}`;
    const urls = urlsFor(market, interval);
    const [history, evidence, holders, whales] = await Promise.allSettled([
      fetch(urls.history).then((res) => res.json() as Promise<PolymarketHistoryPayload>),
      fetch(urls.evidence).then((res) => res.json() as Promise<PolymarketEvidencePayload>),
      fetch(urls.holders).then((res) => res.json() as Promise<PolymarketHoldersPayload>),
      urls.whales ? fetch(urls.whales).then((res) => res.json() as Promise<PolymarketWhalesPayload>) : Promise.resolve(null),
    ]);
    const data = {
      history: history.status === "fulfilled" ? history.value : null,
      evidence: evidence.status === "fulfilled" && evidence.value && "official" in evidence.value ? evidence.value : null,
      holders: holders.status === "fulfilled" && holders.value && "notes" in holders.value ? holders.value : null,
      whales: whales.status === "fulfilled" ? ((whales.value as PolymarketWhalesPayload | null) ?? null) : null,
      at: Date.now(),
      interval,
    };
    dataCache.current.set(key, data);
    return data;
  }, [urlsFor]);

  /** 미리 받기 — 호버·포커스, 첫 목록 로드 뒤 상위 몇 건 */
  const prefetch = useCallback(
    (market: PolymarketMarket) => {
      const key = `${market.id}:${intervalId}`;
      const hit = dataCache.current.get(key);
      if (hit && Date.now() - hit.at < 90_000) return;
      if (inflight.current.has(key)) return;
      inflight.current.add(key);
      void loadMarket(market, intervalId).finally(() => inflight.current.delete(key));
    },
    [intervalId, loadMarket],
  );

  // 목록이 오면 대표 마켓과 상위 4건을 미리 받아 둔다 (첫 자동 열기 포함)
  useEffect(() => {
    if (!payload || payload.markets.length === 0) return;
    const headline = pickHeadlineMarket(payload.markets);
    const top = payload.markets.slice(0, 4);
    const list = headline && !top.some((m) => m.id === headline.id) ? [headline, ...top] : top;
    for (const market of list) prefetch(market);
  }, [payload, prefetch]);

  useEffect(() => {
    if (!selected) {
      setHistory(null);
      setEvidence(null);
      setHolders(null);
      setWhales(null);
      setSelectedPin(null);
      return undefined;
    }
    let alive = true;
    setSelectedPin(null);

    const key = `${selected.id}:${intervalId}`;
    const cached = dataCache.current.get(key);
    const fresh = cached && Date.now() - cached.at < 90_000;
    if (cached) {
      // 미리 받아 둔 값으로 즉시 그린다 — 창이 열리는 순간 근거가 이미 있다
      setHistory(cached.history);
      setEvidence(cached.evidence);
      setHolders(cached.holders);
      setWhales(cached.whales);
    }
    setHistoryLoading(!cached?.history);
    setEvidenceLoading(!cached?.evidence);
    setHoldersLoading(!cached?.holders);
    setWhalesLoading(!cached?.whales && Boolean(selected.conditionId));
    if (!cached) {
      setEvidence(null);
      setHolders(null);
      setWhales(null);
    }
    if (fresh) return () => {
      alive = false;
    };

    setHistoryLoading(!cached?.history);
    void loadMarket(selected, intervalId).then((data) => {
      if (!alive) return;
      if (data.history) setHistory(data.history);
      if (data.evidence) setEvidence(data.evidence);
      if (data.holders) setHolders(data.holders);
      if (data.whales) setWhales(data.whales);
      setHistoryLoading(false);
      setEvidenceLoading(false);
      setHoldersLoading(false);
      setWhalesLoading(false);
    });

    return () => {
      alive = false;
    };
  }, [selected, intervalId, loadMarket]);

  // 마켓을 바꾸면 급변 기준을 새로 잡는다 — 다른 마켓의 옛 가격과 견주면 안 된다
  useEffect(() => {
    spikeTracker.current = createSpikeTracker();
    setSpike(null);
  }, [selectedId]);

  /**
   * 급변 감지. 첫 값은 기준으로만 쓰고 울리지 않는다.
   *
   * 큰 창에서 그 마켓을 보고 있으면 소리만 내고 배너는 띄우지 않는다(같은 사실을 두 번 알리지 않는다).
   * 창이 닫혀 있거나 음소거면 조용한 배너만 띄운다. 소리는 어느 경우에도 배너 쪽에서 나지 않는다.
   */
  useEffect(() => {
    if (!selected || live.price == null) return;
    const event = detectSpike(spikeTracker.current, live.price, Date.now());
    if (!event) return;
    const playSound = shouldPlaySpikeSound({
      spikeMarketId: selected.id,
      focusMarketId: selectedId,
      focusOpen,
      muted: soundMuted,
    });
    if (playSound) {
      emitBreakingDispatchSound(
        event.direction === "up" ? { bed: "cheer", gain: 0.8 } : { bed: "dark", gain: 0.35 },
      );
      setSpike(null);
      return;
    }
    setSpike({ market: selected, event });
  }, [live.price, selected, selectedId, focusOpen, soundMuted]);

  const openMarket = (market: PolymarketMarket) => {
    setSelectedId(market.id);
    setFocusOpen(true);
  };
  const closeFocus = () => {
    setFocusOpen(false);
    rememberFocusDismissed();
  };

  const shownProbability = live.price ?? selected?.probability ?? null;

  return (
    <section
      aria-label={en ? "Prediction markets from Polymarket" : "Polymarket 예측 시장"}
      className={`${compact ? "text-micro" : ""} w-full`}
      style={{ background: PM_PAPER, color: PM_INK }}
      data-polymarket-panel
    >
      <div className="flex items-center gap-2 border-b px-3 py-2" style={{ borderColor: PM_RULE }}>
        <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: live.status === "live" ? PM_OK : PM_RULE }} />
        <span className="min-w-0 flex-1 truncate font-mono text-micro uppercase tracking-[0.14em]">{en ? "Prediction markets · Polymarket" : "예측 시장 · POLYMARKET"}</span>
        <span className="shrink-0 font-mono text-micro" style={{ color: PM_FAINT }}>
          {live.status === "live" ? (en ? "live" : "실시간") : live.status === "polling" ? (en ? "polling" : "폴링") : en ? "list" : "목록"}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1 border-b px-2 py-1.5" style={{ borderColor: PM_RULE }}>
        {(["all", "maritime", "conflict", "leadership"] as const).map((id) => {
          const on = topic === id;
          const label = id === "all" ? (en ? "All" : "전체") : en ? TOPIC_LABEL[id].en : TOPIC_LABEL[id].ko;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTopic(id)}
              aria-pressed={on}
              className="border px-1.5 py-0.5 text-micro"
              style={on ? { borderColor: PM_INK, background: PM_INK, color: PM_PAPER } : { borderColor: PM_RULE, color: PM_MUTED }}
            >
              {label}
            </button>
          );
        })}
        <span className="ml-auto font-mono text-micro" style={{ color: PM_FAINT }}>
          {payload ? `${filtered.length}/${markets.length}` : ""}
        </span>
      </div>

      {loading ? (
        <p className="px-3 py-2 text-micro" style={{ color: PM_MUTED }}>
          {en ? "Loading markets…" : "마켓을 불러오는 중…"}
        </p>
      ) : filtered.length === 0 ? (
        <p className="px-3 py-2 text-micro" style={{ color: PM_MUTED }}>
          {listError
            ? en
              ? "Polymarket markets could not be loaded."
              : "Polymarket 마켓을 받지 못했습니다."
            : en
              ? "No live geopolitics market in this group."
              : "이 갈래에서 지금 움직이는 마켓이 없습니다."}
        </p>
      ) : (
        <ul className="max-h-[22rem] overflow-y-auto">
          {filtered.map((market) => {
            const on = market.id === selectedId;
            const price = on && live.price != null ? live.price : market.probability;
            return (
              <li key={market.id} className="border-b" style={{ borderColor: "#E8E0D1" }}>
                <button
                  type="button"
                  onClick={() => openMarket(market)}
                  onMouseEnter={() => prefetch(market)}
                  onFocus={() => prefetch(market)}
                  aria-pressed={on}
                  className="block w-full px-3 py-2 text-left"
                  style={{ background: on ? PM_PAPER_SOFT : "transparent" }}
                >
                  <div className="flex items-start gap-1.5">
                    <span className="mt-[1px] shrink-0 border px-1 font-mono text-micro" style={{ borderColor: PM_RULE, color: PM_FAINT }}>
                      {en ? TOPIC_LABEL[market.topic].en : TOPIC_LABEL[market.topic].ko}
                    </span>
                    <span className="min-w-0 flex-1 text-caption leading-snug">{market.question}</span>
                  </div>
                  <div className="mt-1 flex items-baseline gap-2 font-mono text-micro">
                    <span className="text-meta font-semibold tabular-nums">{probabilityLabel(price)}</span>
                    <span style={{ color: market.change24h == null ? PM_FAINT : market.change24h > 0 ? PM_OK : PM_ALERT }}>
                      {changeLabel(market.change24h)}
                    </span>
                    <span className="ml-auto" style={{ color: PM_FAINT }}>
                      {dDayLabel(market, en)}
                    </span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {selected ? (
        <div className="border-t" style={{ borderColor: PM_RULE }} data-polymarket-detail>
          <div className="px-3 py-2">
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold tabular-nums">
                {shownProbability == null ? "—" : probabilityLabel(shownProbability)}
              </span>
              <span className="font-mono text-micro" style={{ color: PM_MUTED }}>
                {changeLabel(selected.change24h)}
              </span>
              <button
                type="button"
                onClick={() => setFocusOpen(true)}
                className="ml-auto border px-2 py-0.5 font-mono text-micro"
                style={{ borderColor: PM_INK, color: PM_INK }}
              >
                {en ? "Open report" : "보고서 열기"}
              </button>
            </div>
            {history ? (
              <PolymarketChart
                points={history.points}
                inflections={history.inflections}
                pins={history.pins}
                interval={history.interval}
                lang={lang}
                livePrice={live.price}
                liveAt={live.asOf}
                selectedPin={null}
                onSelectPin={() => undefined}
                emptyText={en ? "No price history." : "시계열이 없습니다."}
                ariaLabel={en ? "Probability history" : "확률 추이"}
                height={92}
              />
            ) : (
              <p className="px-1 py-1.5 text-micro" style={{ color: PM_MUTED }}>
                {historyLoading ? (en ? "Loading price history…" : "시계열을 불러오는 중…") : en ? "No price history." : "시계열이 없습니다."}
              </p>
            )}
            {evidence?.conclusion ? (
              <p className="mt-1 line-clamp-3 text-micro leading-snug" style={{ color: PM_BODY }}>
                {evidence.conclusion}
              </p>
            ) : null}
          </div>
        </div>
      ) : (
        <p className="border-t px-3 py-2 text-micro leading-snug" style={{ borderColor: PM_RULE, color: PM_MUTED }}>
          {en
            ? "Pick a market to open its probability history, key evidence and order book."
            : "마켓을 고르면 확률 추이·핵심 근거·호가창을 보고서 창으로 보여 줍니다."}
        </p>
      )}

      {focusOpen && selected && typeof document !== "undefined"
        ? createPortal(
            <PolymarketFocusModal
              lang={lang}
              market={selected}
              probability={shownProbability}
              change24h={selected.change24h}
              live={live}
              history={history}
              historyLoading={historyLoading}
              interval={intervalId}
              onIntervalChange={setIntervalSel}
              evidence={evidence}
              evidenceLoading={evidenceLoading}
              holders={holders}
              holdersLoading={holdersLoading}
              whales={whales}
              whalesLoading={whalesLoading}
              selectedPin={selectedPin}
              onSelectPin={(t) => {
                setSelectedPin(t);
                // 핀을 고를 때만 아주 짧은 틱 — 음소거면 조용히 넘어간다
                if (t != null && !soundMuted) emitPinTickSound();
              }}
              soundMuted={soundMuted}
              onToggleSound={() => setSoundMuted((v) => !v)}
              onClose={closeFocus}
              onGoToLocation={onGoToLocation}
            />,
            document.body,
          )
        : null}

      <p className="border-t px-3 py-2 text-micro leading-snug" style={{ borderColor: PM_RULE, color: PM_FAINT }}>
        <PaperLabel>{en ? "Read only" : "읽기 전용"}</PaperLabel>{" "}
        {en
          ? "Market prices from Polymarket, not a call to trade. No orders can be placed here."
          : "확률은 Polymarket 참여자들이 매긴 가격입니다. 매매를 권하지 않고, 주문도 넣을 수 없습니다."}
      </p>

      {spike ? (
        <PolymarketSpikeBanner
          lang={lang}
          spike={spike.event}
          question={spike.market.question}
          onOpen={() => {
            setSelectedId(spike.market.id);
            setFocusOpen(true);
            setSpike(null);
          }}
          onClose={() => setSpike(null)}
        />
      ) : null}
    </section>
  );
}
