import { describe, expect, it } from "vitest";
import {
  appendSparkTail,
  applyWsPayload,
  buildMarketSubscribe,
  liveViewOf,
  mergeMarketLive,
  mergeMarketsLive,
  priceMapOf,
  seedSparkPoints,
  seedSparkSeries,
  sparkTrend,
  type BatchAssets,
} from "@/lib/polymarket/liveBatch";
import { pickHeadlineMarket } from "@/lib/polymarket/markets";
import { surgeWatchPrices } from "@/lib/predictionMarketLiquidity";
import { createSpikeBook, observeSpikeBook } from "@/lib/polymarket/spikeWatch";
import type { PolymarketMarket } from "@/lib/polymarket/types";

/**
 * 일괄 구독이 실제로 움직이는지 — 상단 칩과 목록이 같은 값을 보는지.
 *
 * 메시지 모양은 실제 ws-subscriptions-clob 응답에서 가져왔다(book은 배열로,
 * price_change는 한 메시지에 Yes·No 두 자산이 같이 온다).
 */

const YES = "38667196958602416137463628517439560119304765709104570192447644733106171420112";
const NO = "6638895201070039547671726076818069674458322142629985177641367819559425166288";
const OTHER = "111206023652925249192617904527998565944558514529537236601741996492948632883698";

function market(over: Partial<PolymarketMarket> & { id: string; tokenId: string }): PolymarketMarket {
  return {
    eventId: `${over.id}-event`,
    eventSlug: `${over.id}-slug`,
    eventTitle: "사건",
    question: `질문 ${over.id}`,
    tags: "geopolitics",
    topic: "conflict",
    probability: 0.5,
    change24h: 0,
    volume24h: 1000,
    liquidity: 1000,
    endDate: null,
    daysToClose: null,
    noTokenId: null,
    conditionId: null,
    url: "https://polymarket.com/event/x",
    focus: null,
    theater: null,
    keywordIds: [],
    subjects: { ko: [], en: [] },
    evidence: null,
    resolution: null,
    ...over,
  };
}

describe("한 연결로 여러 토큰 구독", () => {
  it("토큰을 한 번의 구독 메시지로 묶고, 빈 값·중복은 버린다", () => {
    const message = buildMarketSubscribe([YES, "", NO, YES, OTHER]);
    expect(JSON.parse(message)).toEqual({ assets_ids: [YES, NO, OTHER], type: "market" });
  });

  it("book 스냅샷이 배열로 와도 토큰마다 따로 담는다", () => {
    const assets: BatchAssets = new Map();
    const raw = [
      { event_type: "book", asset_id: YES, bids: [{ price: "0.30", size: "100" }], asks: [{ price: "0.32", size: "120" }] },
      { event_type: "book", asset_id: NO, bids: [{ price: "0.68", size: "90" }], asks: [{ price: "0.70", size: "80" }] },
    ];
    const applied = applyWsPayload(assets, raw, 1_767_000_000);
    expect(applied).toBe(2);
    expect(assets.get(YES)?.price).toBeCloseTo(0.31, 6);
    expect(assets.get(NO)?.price).toBeCloseTo(0.69, 6);
  });

  it("price_change 한 건에 Yes·No가 같이 와도 각 토큰 값이 맞게 바뀐다", () => {
    const assets: BatchAssets = new Map();
    applyWsPayload(
      assets,
      [
        { event_type: "book", asset_id: YES, bids: [{ price: "0.30", size: "100" }], asks: [{ price: "0.32", size: "100" }] },
        { event_type: "book", asset_id: OTHER, bids: [{ price: "0.10", size: "10" }], asks: [{ price: "0.12", size: "10" }] },
      ],
      1_767_000_000,
    );

    applyWsPayload(
      assets,
      {
        event_type: "price_change",
        price_changes: [
          { asset_id: YES, price: "0.33", size: "50", side: "BUY", best_bid: "0.32", best_ask: "0.34" },
          { asset_id: NO, price: "0.67", size: "50", side: "SELL", best_bid: "0.66", best_ask: "0.68" },
        ],
      },
      1_767_000_001,
    );

    expect(assets.get(YES)?.price).toBeCloseTo(0.33, 6);
    expect(assets.get(NO)?.price).toBeCloseTo(0.67, 6);
    // 구독하지 않은 토큰은 그대로
    expect(assets.get(OTHER)?.price).toBeCloseTo(0.11, 6);
  });

  it("구독하지 않은 자산의 변화는 버린다", () => {
    const assets: BatchAssets = new Map();
    const wanted = new Set([YES]);
    const applied = applyWsPayload(
      assets,
      { event_type: "price_change", price_changes: [{ asset_id: NO, price: "0.4", size: "10", side: "BUY" }] },
      1_767_000_000,
      wanted,
    );
    expect(applied).toBe(0);
    expect(assets.size).toBe(0);
  });
});

describe("상단 칩과 목록은 같은 값을 본다", () => {
  const markets = [
    market({ id: "a", tokenId: YES, probability: 0.254, change24h: -0.36, volume24h: 9_000_000 }),
    market({ id: "b", tokenId: NO, probability: 0.284, change24h: -0.335, volume24h: 5_000 }),
    market({ id: "c", tokenId: OTHER, probability: 0.4, change24h: 0.02, volume24h: 100 }),
  ];

  it("실시간 값이 얹힌 배열에서 대표 마켓을 고르면 같은 객체다", () => {
    const prices = new Map([[YES, { price: 0.271, at: 1_767_000_000 }]]);
    const merged = mergeMarketsLive(markets, prices);
    const headline = pickHeadlineMarket(merged);
    expect(headline).not.toBeNull();
    // 칩이 읽는 객체와 목록 첫 줄이 같은 객체 → 숫자가 어긋날 자리가 없다
    expect(merged.includes(headline!)).toBe(true);
    expect(headline!.probability).toBeCloseTo(0.271, 6);
  });

  it("값이 없으면 받은 배열을 그대로 쓴다(다시 그리지 않게)", () => {
    const merged = mergeMarketsLive(markets, new Map());
    expect(merged).toBe(markets);
  });

  it("변동은 기준 자리(anchor)에서 움직인 만큼만 따라온다 — 열자마자 튀지 않는다", () => {
    const target = markets[0]!;
    const anchor = target.probability;
    // 실시간 값이 처음 잡힌 자리 그대로면 변동은 목록 값 그대로
    expect(mergeMarketLive(target, { price: anchor, at: 1 }, anchor).change24h).toBeCloseTo(-0.36, 6);
    // 2%p 오르면 변동도 2%p 줄어든다 (내림폭이 줄어듦)
    const moved = mergeMarketLive(target, { price: anchor + 0.02, at: 2 }, anchor);
    expect(moved.probability).toBeCloseTo(anchor + 0.02, 6);
    expect(moved.change24h).toBeCloseTo(-0.34, 6);
  });

  it("받은 값이 그대로면 같은 객체를 돌려준다", () => {
    const target = markets[0]!;
    expect(mergeMarketLive(target, { price: target.probability, at: 1 }, target.probability)).toBe(target);
  });

  it("보고서 창은 구독한 토큰의 호가창까지 본다", () => {
    const assets: BatchAssets = new Map();
    applyWsPayload(
      assets,
      [
        {
          event_type: "book",
          asset_id: YES,
          bids: [{ price: "0.30", size: "100" }],
          asks: [{ price: "0.32", size: "100" }],
          // 라이브와 같은 모양 — 이 값은 반대쪽(No)의 마지막 체결가라서 확률로 쓰지 않는다
          last_trade_price: "0.71",
        },
      ],
      1_767_000_000,
    );
    const view = liveViewOf(assets, YES, "live");
    expect(view.status).toBe("live");
    // 이 토큰 자기 호가창의 중간값(0.30·0.32 → 0.31)이다. last_trade_price 0.71이 아니다
    expect(view.price).toBeCloseTo(0.31, 6);
    expect(view.bestBid).toBeCloseTo(0.3, 6);
    expect(view.book).not.toBeNull();

    const missing = liveViewOf(assets, OTHER, "live");
    expect(missing.price).toBeNull();
  });

  it("확률 지도는 값이 있는 토큰만 담는다", () => {
    const assets: BatchAssets = new Map();
    applyWsPayload(assets, { event_type: "book", asset_id: YES, bids: [{ price: "0.4", size: "1" }], asks: [] }, 1_767_000_000);
    const prices = priceMapOf(assets);
    expect(prices.get(YES)?.price).toBeCloseTo(0.4, 6);
    expect(prices.size).toBe(1);
  });
});

describe("미니 그래프 꼬리", () => {
  it("1주·1일·1시간 변동에서 가격을 거꾸로 되짚는다", () => {
    const points = seedSparkPoints({ price: 0.5, oneDayChange: -0.1, oneHourChange: 0.02 });
    expect(points).toEqual([0.6, 0.48, 0.5]);
  });

  it("변동 값을 못 받으면 지금 확률 한 점만 — 점 하나짜리 선은 그리지 않는다", () => {
    expect(seedSparkPoints({ price: 0.42 })).toEqual([0.42]);
  });

  it("간격을 두고 새 점을 잇고, 그 사이에는 끝점만 옮긴다", () => {
    const series = seedSparkSeries([0.4, 0.45, 0.5]);
    const first = appendSparkTail(series, 0.52, 10_000);
    expect(first.points).toEqual([0.4, 0.45, 0.5, 0.52]);

    // 간격(2.5초) 안에서 들어온 값은 점을 늘리지 않고 오른쪽 끝만 옮긴다
    const withinGap = appendSparkTail(first, 0.53, 11_000);
    expect(withinGap.points).toEqual([0.4, 0.45, 0.5, 0.53]);
    expect(withinGap.lastAt).toBe(10_000);

    // 같은 값을 다시 계산해도 새 객체를 만들지 않는다
    expect(appendSparkTail(withinGap, 0.53, 12_000)).toBe(withinGap);
  });

  it("점이 넘치면 앞에서부터 버린다", () => {
    let series = seedSparkSeries([0.5]);
    for (let i = 0; i < 10; i += 1) {
      series = appendSparkTail(series, 0.5 + i * 0.01, i * 10_000, { maxPoints: 4 });
    }
    expect(series.points.length).toBe(4);
    expect(series.points[series.points.length - 1]).toBeCloseTo(0.59, 6);
  });

  it("방향은 왼쪽 끝과 오른쪽 끝으로만 본다", () => {
    expect(sparkTrend([0.4, 0.5])).toBe("up");
    expect(sparkTrend([0.5, 0.4])).toBe("down");
    expect(sparkTrend([0.5])).toBe("flat");
  });
});

describe("스테일 표기", () => {
  it("캐시·스테일 폴링 값은 stale을 달고 가격맵·실시간 보기로 전달된다", () => {
    const assets: BatchAssets = new Map([
      [
        YES,
        {
          price: 0.43,
          book: null,
          asOf: Date.parse("2026-12-20T04:10:00Z") / 1000,
          events: 1,
          stale: true,
          source: "stale",
        },
      ],
    ]);
    const price = priceMapOf(assets).get(YES);
    expect(price?.stale).toBe(true);
    expect(price?.source).toBe("stale");
    // 기준 시각은 요청 시각이 아니라 응답의 fetchedAt
    expect(price?.at).toBe(Date.parse("2026-12-20T04:10:00Z") / 1000);
    expect(liveViewOf(assets, YES, "polling").stale).toBe(true);
  });

  it("실시간 WS 값은 stale=false로 되돌리고 출처를 ws로 둔다", () => {
    const assets: BatchAssets = new Map([
      [YES, { price: 0.43, book: null, asOf: 1, events: 1, stale: true, source: "stale" }],
    ]);
    const applied = applyWsPayload(
      assets,
      { event_type: "last_trade_price", asset_id: YES, price: "0.48" },
      1000,
    );
    expect(applied).toBeGreaterThan(0);
    const price = priceMapOf(assets).get(YES);
    expect(price?.stale).toBeUndefined();
    expect(price?.source).toBe("ws");
    expect(liveViewOf(assets, YES, "live").stale).toBe(false);
  });
});

describe("Yes/No 뒤집힘 — book 이벤트의 last_trade_price (2026-12-22 점검)", () => {
  // 라이브 2026-12-22: 「Putin out as President of Russia by March 31, 2027?」 (Gamma 6343893, Yes 3.7%).
  // Yes 토큰(호가 중간값 0.037)과 No 토큰(0.963)의 book 이벤트가 둘 다 last_trade_price 0.962를
  // 실어 왔다. 그 값은 이 토큰이 아니라 반대쪽(No)의 마지막 체결가다.
  const PUTIN_YES = "22592715518246517106136111546118923707146365287280547784260589913366032838595";
  const PUTIN_NO = "102473147541324061452648182475987893832336721826927605307074837063468610310333";
  const AT = 1_797_910_335.401;

  it("book 스냅샷은 마지막 체결가가 아니라 그 토큰 자기 호가창의 중간값을 확률로 쓴다", () => {
    const assets: BatchAssets = new Map();
    applyWsPayload(
      assets,
      [
        {
          event_type: "book",
          asset_id: PUTIN_YES,
          bids: [
            { price: "0.001", size: "299155.91" },
            { price: "0.036", size: "50" },
          ],
          asks: [
            { price: "0.999", size: "154388.45" },
            { price: "0.038", size: "1977.771052" },
          ],
          last_trade_price: "0.962",
        },
        {
          event_type: "book",
          asset_id: PUTIN_NO,
          bids: [{ price: "0.962", size: "1977.77" }],
          asks: [{ price: "0.964", size: "100" }],
          last_trade_price: "0.962",
        },
      ],
      AT,
    );
    const prices = priceMapOf(assets);
    expect(prices.get(PUTIN_YES)?.price).toBeCloseTo(0.037, 6);
    expect(prices.get(PUTIN_NO)?.price).toBeCloseTo(0.963, 6);
    // Yes와 No의 합은 1 근처다 — 예전처럼 한쪽 값이 양쪽에 복사되지 않는다
    expect((prices.get(PUTIN_YES)?.price ?? 0) + (prices.get(PUTIN_NO)?.price ?? 0)).toBeCloseTo(1, 2);
  });

  it("book 스냅샷 뒤 1분 만에 price_change가 와도 -92.5%p 급락 Flash가 울리지 않는다", () => {
    const putin = market({
      id: "6343893",
      tokenId: PUTIN_YES,
      probability: 0.037,
      volume24h: 50_000,
      liquidity: 20_000,
      question: "Putin out as President of Russia by March 31, 2027?",
    });
    const marketByToken = new Map([[PUTIN_YES, putin]]);
    const wanted = new Set([PUTIN_YES]);
    const assets: BatchAssets = new Map();
    const book = createSpikeBook();
    const t0 = 1_800_000_000_000;

    // 1) 첫 book 스냅샷. 예전 코드는 last_trade_price 0.962(No 가격)를 Yes 확률로 담았다
    applyWsPayload(
      assets,
      {
        event_type: "book",
        asset_id: PUTIN_YES,
        bids: [{ price: "0.036", size: "50" }],
        asks: [{ price: "0.038", size: "1977.77" }],
        last_trade_price: "0.962",
      },
      t0 / 1000,
      wanted,
    );
    expect(observeSpikeBook(book, surgeWatchPrices(priceMapOf(assets), marketByToken), t0)).toEqual([]);

    // 2) 1분 뒤 이 토큰의 호가가 그대로 0.036/0.038인 price_change
    applyWsPayload(
      assets,
      {
        event_type: "price_change",
        price_changes: [
          { asset_id: PUTIN_YES, price: "0.038", size: "10", side: "SELL", best_bid: "0.036", best_ask: "0.038" },
          { asset_id: PUTIN_NO, price: "0.962", size: "10", side: "BUY", best_bid: "0.962", best_ask: "0.964" },
        ],
      },
      t0 / 1000 + 60,
      wanted,
    );
    const prices = surgeWatchPrices(priceMapOf(assets), marketByToken);
    expect(prices.get(PUTIN_YES)).toBeCloseTo(0.037, 6);
    expect(observeSpikeBook(book, prices, t0 + 60_000)).toEqual([]);
  });

  it("예전 코드가 만든 0.962→0.037 짝이면 -92.5%p 급락이 울렸다 — 기준값을 반대쪽 결과에서 끌어오면 안 되는 이유다", () => {
    const book = createSpikeBook();
    const t0 = 1_800_000_000_000;
    observeSpikeBook(book, new Map([[PUTIN_YES, 0.962]]), t0);
    const moves = observeSpikeBook(book, new Map([[PUTIN_YES, 0.037]]), t0 + 60_000);
    expect(moves).toHaveLength(1);
    expect(moves[0]?.direction).toBe("drop");
    expect(moves[0]?.delta).toBeCloseTo(-0.925, 3);
  });

  it("price_change의 최우선가는 같은 행의 best_bid·best_ask를 쓴다 — No 행 값이 Yes에 섞이지 않는다", () => {
    const assets: BatchAssets = new Map();
    applyWsPayload(
      assets,
      {
        event_type: "price_change",
        price_changes: [
          { asset_id: PUTIN_YES, price: "0.20", size: "10", side: "SELL", best_bid: "0.18", best_ask: "0.23" },
          { asset_id: PUTIN_NO, price: "0.80", size: "10", side: "BUY", best_bid: "0.77", best_ask: "0.82" },
        ],
      },
      AT,
    );
    const prices = priceMapOf(assets);
    expect(prices.get(PUTIN_YES)?.price).toBeCloseTo(0.205, 6);
    expect(prices.get(PUTIN_NO)?.price).toBeCloseTo(0.795, 6);
  });
});
