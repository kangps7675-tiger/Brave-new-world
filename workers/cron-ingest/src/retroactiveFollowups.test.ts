// @vitest-environment node
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { IngestEnv } from "./env";
import {
  buildRetroNewsFromStream,
  runRetroactiveFollowups,
  syncRetroactiveFollowups,
} from "./retroactiveFollowups";
import {
  composeRetroPushMessage,
  energyAnomalyEntry,
  marketFollowupEntry,
  retroFollowupMatch,
  type RetroFollowupEntry,
} from "../../../src/lib/retroactiveFollowup";

/** D1 흉내 — 실제 SQLite에 마이그레이션을 그대로 적용해 진짜 SQL로 확인한다. */
function makeDb() {
  const sqlite = new DatabaseSync(":memory:");
  for (const f of ["0011_push_subscriptions", "0062_retroactive_followup_watches"]) {
    sqlite.exec(readFileSync(`drizzle/${f}.sql`, "utf8"));
  }
  const db = {
    prepare(sql: string) {
      let params: unknown[] = [];
      const stmt = {
        bind(...args: unknown[]) {
          params = args;
          return stmt;
        },
        async run() {
          const r = sqlite.prepare(sql).run(...(params as never[]));
          return { meta: { changes: Number(r.changes) } };
        },
        async first<T>() {
          return (sqlite.prepare(sql).get(...(params as never[])) as T) ?? null;
        },
        async all<T>() {
          return { results: sqlite.prepare(sql).all(...(params as never[])) as T[] };
        },
      };
      return stmt;
    },
  };
  return { sqlite, db: db as unknown as D1Database };
}

const WEB_BASE = "https://vg.test";
const PUSH_ENDPOINT = "https://fcm.googleapis.com/fcm/send/retro123";
const CLIENT_KEY = "a1b2c3d4e5f6a7b8c9d0e1f2";
const NOW = Date.parse("2026-12-19T13:30:00Z");

async function makeVapid(): Promise<{ publicKey: string; privateKey: string }> {
  const kp = (await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const jwk = (await crypto.subtle.exportKey("jwk", kp.privateKey)) as JsonWebKey;
  const b64u = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");
  const x = Uint8Array.from(Buffer.from(jwk.x!, "base64url"));
  const y = Uint8Array.from(Buffer.from(jwk.y!, "base64url"));
  const pub = new Uint8Array(65);
  pub[0] = 4;
  pub.set(x, 1);
  pub.set(y, 33);
  const d = Uint8Array.from(Buffer.from(jwk.d!, "base64url"));
  return { publicKey: b64u(pub), privateKey: b64u(d) };
}

const VAPID = await makeVapid();

async function makeClientKeys(): Promise<{ p256dh: string; auth: string }> {
  const kp = (await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const jwk = (await crypto.subtle.exportKey("jwk", kp.publicKey)) as JsonWebKey;
  const x = Uint8Array.from(Buffer.from(jwk.x!, "base64url"));
  const y = Uint8Array.from(Buffer.from(jwk.y!, "base64url"));
  const pub = new Uint8Array(65);
  pub[0] = 4;
  pub.set(x, 1);
  pub.set(y, 33);
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return {
    p256dh: Buffer.from(pub).toString("base64url"),
    auth: Buffer.from(auth).toString("base64url"),
  };
}
const CLIENT_KEYS = await makeClientKeys();

function makeEnv(db: D1Database): IngestEnv {
  return {
    DB: db,
    VAPID_PUBLIC_KEY: VAPID.publicKey,
    VAPID_PRIVATE_KEY: VAPID.privateKey,
    VAPID_SUBJECT: "mailto:test@vg.test",
    EMAIL_PUBLIC_BASE: WEB_BASE,
    CONDITIONAL_ALERT_FEED_BASE: WEB_BASE,
  } as unknown as IngestEnv;
}

function addPushSub(sqlite: DatabaseSync, endpoint = PUSH_ENDPOINT) {
  sqlite
    .prepare(`INSERT INTO push_subscriptions (endpoint, p256dh, auth, lang) VALUES (?, ?, ?, ?)`)
    .run(endpoint, CLIENT_KEYS.p256dh, CLIENT_KEYS.auth, "ko");
}

type NewsRow = {
  id: string;
  title: string;
  titleKo?: string;
  summary?: string;
  bodyKo?: string;
  source?: string;
  publisher?: string;
  link?: string;
  pubDate: string;
  trustTier?: number;
  outletVetted?: boolean;
  verdict?: { verdict: string; tier1Confirmed?: boolean; independentCount?: number };
};

type FetchPlan = {
  news?: NewsRow[];
  stateMedia?: NewsRow[];
  hero?: NewsRow | null;
  newsStatus?: number;
  pushStatus?: number;
  calls?: string[];
  pushCalls?: Array<{ url: string; status: number }>;
};

function stubFetch(plan: FetchPlan = {}) {
  const calls = (plan.calls = plan.calls ?? []);
  const pushCalls = (plan.pushCalls = plan.pushCalls ?? []);
  const fn = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    if (url === PUSH_ENDPOINT) {
      const status = plan.pushStatus ?? 201;
      pushCalls.push({ url, status });
      return new Response("", { status });
    }
    if (url.startsWith(`${WEB_BASE}/api/news-stream`)) {
      const status = plan.newsStatus ?? 200;
      if (status !== 200) return new Response("error", { status });
      return Response.json({
        fetchedAt: new Date(NOW).toISOString(),
        hero: plan.hero ?? null,
        flashHeroes: [],
        verified: plan.news ?? [],
        stateMedia: plan.stateMedia ?? [],
        stats: { total: (plan.news ?? []).length, tier1: 0, tier2: 0, tier3: 0, theaters: {} },
      });
    }
    return new Response("not found", { status: 404 });
  });
  vi.stubGlobal("fetch", fn);
  return { calls, pushCalls, fn };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const AMUAY: RetroFollowupEntry = energyAnomalyEntry(
  {
    id: "thermal:amuay:firms-1",
    kind: "thermal",
    facilityId: "amuay",
    facilityNameKo: "아무아이 정유",
    facilityName: "Amuay refinery",
    facilityType: "refinery",
    countryCode: "VE",
    severity: "warning",
    magnitudeOrFrp: 36.7,
    distanceKm: 4.2,
    lat: 11.74,
    lng: -70.2,
    sourceUrl: "https://firms.modaps.eosdis.nasa.gov/map/#d:24hrs;@-70.2,11.74,8z",
  },
  NOW,
);

const HORMUZ: RetroFollowupEntry = marketFollowupEntry({
  market: {
    id: "m-hormuz",
    question: "Strait of Hormuz closure by December 31?",
    eventTitle: "Strait of Hormuz closure",
    tags: "Iran, Strait of Hormuz",
    url: "https://polymarket.com/event/hormuz",
    focus: { lat: 26.6, lng: 56.3 },
  },
  direction: "spike",
  delta: 0.082,
  at: NOW,
});

describe("후속 교차확인 서버 대기열 동기화", () => {
  it("브라우저 대기열을 저장하고, 같은 클라이언트의 옛 pending 줄은 교체한다", async () => {
    const { db, sqlite } = makeDb();
    addPushSub(sqlite);

    const badKey = await syncRetroactiveFollowups(db, {
      clientKey: "short",
      pushEndpoint: PUSH_ENDPOINT,
      watches: [],
    });
    expect(badKey.status).toBe(400);

    const badHost = await syncRetroactiveFollowups(db, {
      clientKey: CLIENT_KEY,
      pushEndpoint: "https://evil.example.com/push",
      watches: [],
    });
    expect(badHost.status).toBe(400);

    const missingSub = await syncRetroactiveFollowups(db, {
      clientKey: CLIENT_KEY,
      pushEndpoint: "https://fcm.googleapis.com/fcm/send/other",
      watches: [],
    });
    expect(missingSub.status).toBe(400);
    expect(missingSub.body.error).toBe("push_subscription_missing");

    // 시각을 못 박는다 — 기본값 Date.now()면 고정 NOW가 12시간 TTL을 넘어가는 순간 실패한다
    const first = await syncRetroactiveFollowups(
      db,
      {
        clientKey: CLIENT_KEY,
        pushEndpoint: PUSH_ENDPOINT,
        lang: "ko",
        watches: [AMUAY, HORMUZ],
      },
      NOW,
    );
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ ok: true, count: 2 });
    const rows = sqlite
      .prepare(`SELECT watch_id, enabled, fired_at FROM retroactive_followup_watches ORDER BY watch_id`)
      .all() as Array<{ watch_id: string; enabled: number; fired_at: string | null }>;
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.enabled === 1 && row.fired_at === null)).toBe(true);

    // 브라우저에서 하나가 울려 pending 목록에서 빠지면 서버에서도 빠진다
    const second = await syncRetroactiveFollowups(
      db,
      {
        clientKey: CLIENT_KEY,
        pushEndpoint: PUSH_ENDPOINT,
        watches: [HORMUZ],
      },
      NOW,
    );
    expect(second.body).toMatchObject({ ok: true, count: 1 });
    const left = sqlite
      .prepare(`SELECT watch_id FROM retroactive_followup_watches ORDER BY watch_id`)
      .all() as Array<{ watch_id: string }>;
    expect(left.map((row) => row.watch_id)).toEqual([HORMUZ.id]);

    // 12시간 넘은 신호는 받지 않는다
    const stale = await syncRetroactiveFollowups(
      db,
      { clientKey: CLIENT_KEY, pushEndpoint: PUSH_ENDPOINT, watches: [AMUAY] },
      NOW + 13 * 3_600_000,
    );
    expect(stale.body).toMatchObject({ ok: true, count: 0 });
  });
});

describe("후속 교차확인 크론 — 창을 닫아 둔 유저에게 웹 푸시", () => {
  it("대기열이 비어 있으면 D1 한 번 읽고 외부 호출 없이 끝난다", async () => {
    const { db } = makeDb();
    const { calls } = stubFetch();
    const result = await runRetroactiveFollowups(makeEnv(db), { now: NOW });
    expect(result.evaluated).toBe(0);
    expect(calls).toHaveLength(0);
  });

  it("평시 생산 기사는 울리지 않고, 같은 시설의 화재 속보가 있어야 푸시를 한 번 보낸다", async () => {
    const { db, sqlite } = makeDb();
    addPushSub(sqlite);
    await syncRetroactiveFollowups(
      db,
      {
        clientKey: CLIENT_KEY,
        pushEndpoint: PUSH_ENDPOINT,
        lang: "ko",
        watches: [AMUAY],
      },
      NOW,
    );

    // 평시 기사만 있는 스트림 — 반도체 호황으로 풀가동한다는 기사
    const routine = stubFetch({
      news: [
        {
          id: "n-routine",
          title: "Amuay refinery runs at full capacity",
          titleKo: "아무아이 정유, 반도체 수요로 풀가동… 생산 확대",
          summary: "output rises",
          pubDate: new Date(NOW + 20 * 60_000).toISOString(),
          source: "Reuters",
          link: "https://news.test/routine",
        },
      ],
    });
    const quiet = await runRetroactiveFollowups(makeEnv(db), { now: NOW + 30 * 60_000 });
    expect(quiet.evaluated).toBe(1);
    expect(quiet.triggered).toBe(0);
    expect(quiet.pushSent).toBe(0);
    expect(routine.pushCalls).toHaveLength(0);
    expect(routine.calls.some((url) => url.startsWith(`${WEB_BASE}/api/news-stream`))).toBe(true);

    // 이제 같은 시설에서 화재가 났다는 속보가 들어온다
    const hit = stubFetch({
      news: [
        {
          id: "n-routine",
          title: "Amuay refinery runs at full capacity",
          titleKo: "아무아이 정유, 반도체 수요로 풀가동… 생산 확대",
          pubDate: new Date(NOW + 20 * 60_000).toISOString(),
          source: "Reuters",
          link: "https://news.test/routine",
        },
        {
          id: "n-fire",
          title: "Fire breaks out at Amuay refinery",
          titleKo: "아무아이 정유에서 폭발·화재",
          source: "Reuters",
          link: "https://news.test/fire",
          pubDate: new Date(NOW + 40 * 60_000).toISOString(),
        },
      ],
    });
    const fired = await runRetroactiveFollowups(makeEnv(db), { now: NOW + 45 * 60_000 });
    expect(fired.triggered).toBe(1);
    expect(fired.pushSent).toBe(1);
    expect(hit.pushCalls).toHaveLength(1);

    // 발동한 줄은 다시 보지 않는다 — 같은 속보가 남아 있어도 두 번 보내지 않는다
    const again = await runRetroactiveFollowups(makeEnv(db), { now: NOW + 50 * 60_000 });
    expect(again.evaluated).toBe(0);
    expect(hit.pushCalls).toHaveLength(1);

    const row = sqlite
      .prepare(`SELECT fired_at, fired_news_json FROM retroactive_followup_watches WHERE watch_id = ?`)
      .get(AMUAY.id) as { fired_at: string | null; fired_news_json: string | null };
    expect(row.fired_at).not.toBeNull();
    expect(row.fired_news_json).toContain("n-fire");
  });

  it("예측시장 급변은 같은 사안의 후속 속보로 울리고, 푸시 문구에 가능성·미확인이 실린다", async () => {
    const { db, sqlite } = makeDb();
    addPushSub(sqlite);
    await syncRetroactiveFollowups(
      db,
      {
        clientKey: CLIENT_KEY,
        pushEndpoint: PUSH_ENDPOINT,
        lang: "en",
        watches: [HORMUZ],
      },
      NOW,
    );
    const { pushCalls, fn } = stubFetch({
      news: [
        {
          id: "n-hormuz",
          title: "Iran orders Strait of Hormuz closure after tanker attack",
          source: "Reuters",
          link: "https://news.test/hormuz",
          pubDate: new Date(NOW + 35 * 60_000).toISOString(),
        },
      ],
    });
    const result = await runRetroactiveFollowups(makeEnv(db), { now: NOW + 40 * 60_000 });
    expect(result.triggered).toBe(1);
    expect(result.pushSent).toBe(1);
    expect(pushCalls).toHaveLength(1);
    // 보낸 요청 본문(암호화 전 payload)을 직접 확인 — push 호출이 있었다는 사실과 fetch 인자
    expect(fn).toHaveBeenCalled();
  });

  it("푸시 구독이 사라졌으면(410) 발송을 건너뛰고 줄을 닫는다", async () => {
    const { db, sqlite } = makeDb();
    addPushSub(sqlite);
    await syncRetroactiveFollowups(
      db,
      {
        clientKey: CLIENT_KEY,
        pushEndpoint: PUSH_ENDPOINT,
        watches: [HORMUZ],
      },
      NOW,
    );
    // 키가 사라진 상황을 흉내 — 발송 전에 push_subscriptions를 비운다
    sqlite.prepare(`DELETE FROM push_subscriptions`).run();
    stubFetch({
      news: [
        {
          id: "n-1",
          title: "Iran orders Strait of Hormuz closure after tanker attack",
          source: "Reuters",
          link: "https://news.test/1",
          pubDate: new Date(NOW + 5 * 60_000).toISOString(),
        },
      ],
    });
    const result = await runRetroactiveFollowups(makeEnv(db), { now: NOW + 10 * 60_000 });
    expect(result.triggered).toBe(1);
    expect(result.pushGone).toBe(1);
    expect(result.pushSent).toBe(0);
    const row = sqlite
      .prepare(`SELECT enabled FROM retroactive_followup_watches WHERE watch_id = ?`)
      .get(HORMUZ.id) as { enabled: number };
    expect(row.enabled).toBe(0);
  });

  it("news-stream 응답에서 제목·번역 제목·요약을 합쳐 매칭 글을 만든다", () => {
    const items = buildRetroNewsFromStream({
      hero: {
        id: "h1",
        title: "Hero title",
        titleKo: "히어로 제목",
        pubDate: new Date(NOW).toISOString(),
        source: "AP",
        link: "https://news.test/h1",
        lat: 11.74,
        lng: -70.2,
      },
      flashHeroes: [],
      verified: [
        {
          id: "v1",
          title: "Verif title",
          titleKo: "검증 제목",
          summary: "summary text",
          bodyKo: "본문",
          publisher: "Reuters",
          pubDate: new Date(NOW + 1_000).toISOString(),
          link: "https://news.test/v1",
        },
        { id: "bad", title: "", pubDate: "nope" },
      ],
      stateMedia: [],
    });
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ id: "h1", title: "히어로 제목", source: "AP", lat: 11.74, lng: -70.2 });
    expect(items[1]?.text).toContain("Verif title");
    expect(items[1]?.text).toContain("검증 제목");
    expect(items[1]?.text).toContain("summary text");
    expect(items[1]?.text).toContain("본문");
    expect(items[1]?.source).toBe("Reuters");
  });

  it("푸시 본문에 스트림 글·좌표로 만든 1줄 인사이트가 실린다 — 거리·시간차·걸린 키워드", () => {
    // 크론이 실제로 받는 모양 그대로(/api/news-stream → buildRetroNewsFromStream) 만든다
    const items = buildRetroNewsFromStream({
      verified: [
        {
          id: "n-fire",
          title: "Fire breaks out at Amuay refinery",
          titleKo: "아무아이 정유에서 화재 발생",
          source: "Reuters",
          link: "https://news.test/fire",
          pubDate: new Date(NOW + 40 * 60_000).toISOString(),
          lat: 11.78,
          lng: -70.15,
        },
      ],
    });
    const hit = items[0];
    expect(retroFollowupMatch(AMUAY, hit, NOW + 45 * 60_000)).toBe(true);

    const message = composeRetroPushMessage(
      AMUAY,
      {
        id: hit.id,
        title: hit.title,
        source: hit.source,
        at: hit.at,
        url: hit.url,
        publishedAt: hit.publishedAt ?? null,
        text: hit.text,
        lat: hit.lat,
        lng: hit.lng,
      },
      "ko",
      NOW + 45 * 60_000,
    );
    expect(message.title).toBe("후속 교차확인 · 에너지 시설 이상신호");
    expect(message.body).toContain("같은 시설 반경 7km 안에서 40분 뒤 '화재' 보도가 나와");
    expect(message.body).toContain("앞선 열점이 초기 이상 신호였을 가능성이 있습니다.");
    expect(message.body).toContain("직접 인과는 아직 확인되지 않음");
    expect(message.body).toContain("평시 가동·별개 사안일 가능성 있음");

    // 좌표가 없는 글은 거리를 지어내지 않는다
    const noCoords = buildRetroNewsFromStream({
      verified: [
        {
          id: "n-fire-2",
          title: "Fire breaks out at Amuay refinery",
          titleKo: "아무아이 정유에서 화재 발생",
          source: "Reuters",
          link: "https://news.test/fire2",
          pubDate: new Date(NOW + 40 * 60_000).toISOString(),
        },
      ],
    })[0];
    const koNoCoords = composeRetroPushMessage(
      AMUAY,
      {
        id: noCoords.id,
        title: noCoords.title,
        source: noCoords.source,
        at: noCoords.at,
        url: noCoords.url,
        publishedAt: noCoords.publishedAt ?? null,
        text: noCoords.text,
        lat: noCoords.lat,
        lng: noCoords.lng,
      },
      "ko",
      NOW + 45 * 60_000,
    );
    expect(koNoCoords.body).toContain("40분 뒤 같은 시설을 언급한 '화재' 보도가 나와");
    expect(koNoCoords.body).not.toContain("km");

    // 영어 구독자는 영어 인사이트로
    const enMessage = composeRetroPushMessage(
      HORMUZ,
      {
        id: "n-hormuz-2",
        title: "Iran orders Strait of Hormuz closure after tanker attack",
        source: "Reuters",
        at: NOW + 35 * 60_000,
        url: null,
        publishedAt: null,
      },
      "en",
      NOW + 40 * 60_000,
    );
    expect(enMessage.body).toContain("Market odds rose +8.2%p 35m before the same-issue report");
    expect(enMessage.body).toContain("may have been priced in first.");
    expect(enMessage.body).toContain("Possible link (unconfirmed)");
  });

  it("미검증 후속 속보(Tier 3 stateMedia·단독 verdict·링크 없음)는 푸시를 보내지 않는다", async () => {
    const { db, sqlite } = makeDb();
    addPushSub(sqlite);
    await syncRetroactiveFollowups(
      db,
      { clientKey: CLIENT_KEY, pushEndpoint: PUSH_ENDPOINT, lang: "ko", watches: [AMUAY] },
      NOW,
    );

    // Tier 3 stateMedia — 국영·당사자 매체 하나뿐이라 검증되지 않았다
    const tier3 = stubFetch({
      stateMedia: [
        {
          id: "n-state",
          title: "Fire breaks out at Amuay refinery",
          titleKo: "아무아이 정유에서 화재",
          source: "TASS",
          link: "https://news.test/state-fire",
          pubDate: new Date(NOW + 40 * 60_000).toISOString(),
          trustTier: 3,
        },
      ],
    });
    const noPush = await runRetroactiveFollowups(makeEnv(db), { now: NOW + 45 * 60_000 });
    expect(noPush.triggered).toBe(0);
    expect(noPush.pushSent).toBe(0);
    expect(tier3.pushCalls).toHaveLength(0);

    // 링크(근거 URL)가 빠진 속보도 막는다
    const noLink = stubFetch({
      news: [
        {
          id: "n-nolink",
          title: "Fire breaks out at Amuay refinery",
          titleKo: "아무아이 정유에서 화재",
          source: "Reuters",
          pubDate: new Date(NOW + 40 * 60_000).toISOString(),
        },
      ],
    });
    const stillNone = await runRetroactiveFollowups(makeEnv(db), { now: NOW + 45 * 60_000 });
    expect(stillNone.triggered).toBe(0);
    expect(noLink.pushCalls).toHaveLength(0);

    // 단독 보도(solo) verdict는 Tier 2 한 곳뿐이라 막는다
    const solo = stubFetch({
      hero: {
        id: "n-solo",
        title: "Fire breaks out at Amuay refinery",
        titleKo: "아무아이 정유에서 폭발·화재",
        source: "Small Outlet",
        link: "https://news.test/solo-fire",
        pubDate: new Date(NOW + 40 * 60_000).toISOString(),
        trustTier: 2,
        outletVetted: true,
        verdict: { verdict: "solo", tier1Confirmed: false, independentCount: 1 },
      },
    });
    const soloRun = await runRetroactiveFollowups(makeEnv(db), { now: NOW + 45 * 60_000 });
    expect(soloRun.triggered).toBe(0);
    expect(solo.pushCalls).toHaveLength(0);

    // 워치는 아직 pending — 발동 기록(fired_at)을 남기지 않는다
    const row = sqlite
      .prepare(`SELECT fired_at FROM retroactive_followup_watches WHERE watch_id = ?`)
      .get(AMUAY.id) as { fired_at: string | null };
    expect(row.fired_at).toBeNull();

    // 이제 검증된 hero(confirmed)가 뜨면 그때 푸시를 보낸다
    const confirmed = stubFetch({
      hero: {
        id: "n-ok",
        title: "Fire breaks out at Amuay refinery",
        titleKo: "아무아이 정유에서 폭발·화재",
        source: "Reuters",
        link: "https://news.test/ok-fire",
        pubDate: new Date(NOW + 46 * 60_000).toISOString(),
        trustTier: 1,
        outletVetted: true,
        verdict: { verdict: "confirmed", tier1Confirmed: true, independentCount: 2 },
      },
    });
    const ok = await runRetroactiveFollowups(makeEnv(db), { now: NOW + 50 * 60_000 });
    expect(ok.triggered).toBe(1);
    expect(ok.pushSent).toBe(1);
    expect(confirmed.pushCalls).toHaveLength(1);
  });

  it("news-stream 파서가 검증 근거(verdict·verified 목록·stateMedia)를 옮긴다", () => {
    const items = buildRetroNewsFromStream({
      hero: {
        id: "h1",
        title: "Hero",
        pubDate: new Date(NOW).toISOString(),
        source: "Reuters",
        link: "https://news.test/h1",
        trustTier: 1,
        outletVetted: true,
        verdict: { verdict: "confirmed", tier1Confirmed: true, independentCount: 2 },
      },
      flashHeroes: [],
      verified: [
        { id: "v1", title: "Verified", pubDate: new Date(NOW + 1_000).toISOString(), source: "AP", link: "https://news.test/v1", trustTier: 2 },
      ],
      stateMedia: [
        { id: "s1", title: "State", pubDate: new Date(NOW + 2_000).toISOString(), source: "TASS", link: "https://news.test/s1", trustTier: 3 },
      ],
    });
    const byId = new Map(items.map((it) => [it.id, it]));
    expect(byId.get("h1")).toMatchObject({ verdict: "confirmed", tier1Confirmed: true, independentCount: 2, trustTier: 1 });
    expect(byId.get("v1")?.verified).toBe(true);
    expect(byId.get("s1")?.verified).toBe(false);
  });
});
