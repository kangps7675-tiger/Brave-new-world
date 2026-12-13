"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DeskPanelHeader, LiveDot, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import { PolymarketChart } from "@/components/globe/polymarket/PolymarketChart";
import { PolymarketFocusModal } from "@/components/globe/polymarket/PolymarketFocusModal";
import { PolymarketSpikeBanner } from "@/components/globe/polymarket/PolymarketSpikeBanner";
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
} from "@/lib/polymarket/types";

/**
 * 우측 도크 「예측」 — Polymarket 지정학 마켓.
 *
 * 목록은 제목·확률·24시간 변동만 둔다. 한 줄을 누르면 큰 분석 창이 열리고,
 * 그 창에서 그래프·핵심 근거 3~4개·접힌 세부를 본다. 첫 진입에는 거래가 크고 많이 움직인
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

  useEffect(() => {
    void pullList();
    const timer = window.setInterval(() => void pullList(), 10 * 60_000);
    return () => window.clearInterval(timer);
  }, [pullList]);

  /**
   * 첫 진입 자동 열기 — 거래가 크고 많이 움직인 마켓 하나.
   * 사용자가 ✕로 닫은 적이 있으면 다시 열지 않는다.
   */
  useEffect(() => {
    if (autoOpened.current || !payload || payload.markets.length === 0) return;
    autoOpened.current = true;
    if (focusWasDismissed()) return;
    const headline = pickHeadlineMarket(payload.markets);
    if (!headline) return;
    setSelectedId(headline.id);
    setFocusOpen(true);
  }, [payload]);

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

  useEffect(() => {
    if (!selected) {
      setHistory(null);
      setEvidence(null);
      setHolders(null);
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
    setHoldersLoading(true);
    setEvidence(null);
    setHolders(null);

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

    const holderParams = new URLSearchParams({
      eventId: selected.eventId,
      tokenId: selected.tokenId,
      p: String(selected.probability),
      url: selected.url,
    });
    if (selected.noTokenId) holderParams.set("noTokenId", selected.noTokenId);
    void fetch(`/api/polymarket/holders?${holderParams.toString()}`)
      .then((res) => res.json() as Promise<PolymarketHoldersPayload>)
      .then((json) => {
        if (alive && json && "notes" in json) setHolders(json);
      })
      .catch(() => alive && setHolders(null))
      .finally(() => alive && setHoldersLoading(false));

    return () => {
      alive = false;
    };
  }, [selected, intervalId, lang]);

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
   * 소리는 예전 「오늘의 등불」이 쓰던 타전음+박수(cheer), 타전음+쾅(dark)을 그대로 쓴다.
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
      // 등불 원래 크기 그대로면 작은 창에는 너무 크다 — 창 안에서는 조금 낮춰 울린다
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
      className={`${flush ? "w-full" : "w-[min(26rem,92vw)]"} ${compact ? "text-micro" : ""}`}
    >
      <DeskPanelHeader
        label={en ? "Prediction markets · Polymarket" : "예측 시장 · Polymarket"}
        right={
          <span className="flex items-center gap-1">
            <LiveDot on={live.status === "live"} />
            {live.status === "live" ? (en ? "live" : "실시간") : live.status === "polling" ? (en ? "polling" : "폴링") : en ? "list" : "목록"}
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
                on ? "border-amber-500/60 bg-amber-500/20 text-amber-50" : "border-amber-600/25 text-amber-200/60 hover:text-amber-50"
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
        <ul className="intel-scroll-y max-h-[18rem] divide-y divide-amber-600/12 overflow-y-auto">
          {filtered.map((market) => {
            const on = market.id === selectedId;
            const price = on && live.price != null ? live.price : market.probability;
            return (
              <li key={market.id}>
                <button
                  type="button"
                  onClick={() => openMarket(market)}
                  aria-pressed={on}
                  className={`block w-full px-1.5 py-1 text-left transition ${on ? "bg-amber-500/10" : "hover:bg-amber-500/[0.06]"}`}
                >
                  <div className="flex items-start gap-1">
                    <span className="mt-[1px] shrink-0 rounded-[2px] border border-amber-600/30 px-1 font-mono text-micro text-amber-200/60">
                      {en ? TOPIC_LABEL[market.topic].en : TOPIC_LABEL[market.topic].ko}
                    </span>
                    <span className="min-w-0 flex-1 leading-tight text-amber-50">{market.question}</span>
                  </div>
                  <div className="mt-0.5 flex items-baseline gap-2 font-mono text-micro">
                    <span className={`${DESK_NUM} text-meta font-semibold text-amber-50`}>{probabilityLabel(price)}</span>
                    <span className={market.change24h == null ? "text-amber-200/40" : market.change24h > 0 ? "text-amber-100" : "text-amber-200/60"}>
                      {changeLabel(market.change24h)}
                    </span>
                    <span className="ml-auto text-amber-200/45">{dDayLabel(market, en)}</span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {selected ? (
        <div className="border-t border-amber-600/20" data-polymarket-detail>
          <div className="px-1.5 py-1">
            <h4 className="text-meta font-semibold leading-tight text-amber-50">{selected.question}</h4>
            <div className="mt-0.5 flex items-baseline gap-2">
              <span className={`${DESK_NUM} text-xl font-semibold text-amber-50`}>
                {shownProbability == null ? "—" : probabilityLabel(shownProbability)}
              </span>
              <span className="font-mono text-micro text-amber-200/55">{changeLabel(selected.change24h)}</span>
              <button
                type="button"
                onClick={() => setFocusOpen(true)}
                className="ml-auto rounded-[2px] border border-amber-500/45 px-1.5 py-0.5 font-mono text-micro text-amber-100 hover:bg-amber-500/20"
              >
                {en ? "Open analysis" : "크게 보기"}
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
                height={96}
              />
            ) : (
              <p className="px-1 py-1.5 text-micro text-amber-200/45">
                {historyLoading ? (en ? "Loading price history…" : "시계열을 불러오는 중…") : en ? "No price history." : "시계열이 없습니다."}
              </p>
            )}
            {evidence?.conclusion ? (
              <p className="mt-0.5 line-clamp-3 text-micro leading-snug text-amber-100/80">{evidence.conclusion}</p>
            ) : null}
          </div>
        </div>
      ) : (
        <p className="border-t border-amber-600/15 px-1.5 py-1 text-micro leading-snug text-amber-200/45">
          {en
            ? "Pick a market to open its probability history, key evidence and order book."
            : "마켓을 고르면 확률 추이·핵심 근거·호가창을 큰 창으로 보여 줍니다."}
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

      <p className="border-t border-amber-600/15 px-1.5 py-1 text-micro leading-snug text-amber-200/40">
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
