import { describe, expect, it } from "vitest";
import type { StackItem } from "@/lib/incidentStack/build";
import type { OfficialDocMeta } from "@/data/officialDocs";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { buildRelatedDocs, buildRelatedEvents, dossierEventText, RELATED_EVENT_MAX } from "@/lib/dossierContext";

/* ── 고정 자료 ─────────────────────────────────────────────────── */

const EVENT_AT = Date.UTC(2026, 11, 5, 6, 34);

function event(over: Partial<StackItem> = {}): StackItem {
  return {
    id: "evt-kaniv",
    source: "liveua",
    at: EVENT_AT,
    title: "Russian missiles hit the Kaniv dam",
    place: "Kaniv, Cherkasy",
    lat: 49.75,
    lng: 31.47,
    sea: null,
    liveua: {
      bodyKo: "러시아 미사일이 카니우 수력발전소와 댐을 파괴했습니다.",
      body: "Russian missiles destroyed the Kaniv plant and dam.",
    },
    ...over,
  } as StackItem;
}

function doc(over: Partial<OfficialDocMeta> = {}): OfficialDocMeta {
  return {
    id: "doc-1",
    issuerIds: ["us"],
    kind: "statement",
    weight: "unilateral",
    title: "Statement on strikes against power plants",
    publishedAt: "2026-12-05",
    sourceUrl: "https://example.org/doc",
    fetchedAt: "2026-12-06",
    sha256: "0".repeat(64),
    language: "en",
    relatedTags: [],
    terms: "public domain",
    ...over,
  };
}

function polled(over: Partial<PolledDoc> = {}): PolledDoc {
  return {
    id: "p-1",
    issuerId: "ir",
    kind: "statement",
    weight: "unilateral",
    title: "Statement on the tanker attack in the Strait of Hormuz",
    url: "https://example.org/p1",
    publishedAt: "2026-12-04",
    summary: "",
    tags: "hormuz",
    feed: "test",
    agency: "Iran",
    ...over,
  };
}

/* ── 연관 사건 ─────────────────────────────────────────────────── */

describe("buildRelatedEvents", () => {
  it("같은 해역 사건을 붙이고 이유에 해역 이름을 적는다", () => {
    const item = event({ sea: "black_sea", place: "흑해" });
    const pool = [
      item,
      event({ id: "evt-2", at: EVENT_AT - 2 * 3_600_000, sea: "black_sea", place: "흑해", title: "Drone hit a patrol boat" }),
    ];
    const rows = buildRelatedEvents({ item, pool });
    expect(rows).toHaveLength(1);
    expect(rows[0].item.id).toBe("evt-2");
    expect(rows[0].reason.ko).toContain("같은 해역");
    expect(rows[0].reason.ko).toContain("2시간 전");
  });

  it("같은 전선(place) 사건을 붙인다", () => {
    const rows = buildRelatedEvents({
      item: event(),
      pool: [event(), event({ id: "evt-3", at: EVENT_AT - 86_400_000, title: "Repair crews at the dam" })],
    });
    expect(rows.map((r) => r.item.id)).toEqual(["evt-3"]);
    expect(rows[0].reason.ko).toContain("같은 전선");
  });

  it("7일을 넘긴 사건은 붙이지 않는다", () => {
    const rows = buildRelatedEvents({
      item: event(),
      pool: [event(), event({ id: "evt-old", at: EVENT_AT - 9 * 86_400_000 })],
    });
    expect(rows).toHaveLength(0);
  });

  it("나라 이름 하나만 겹치는 사건은 붙이지 않는다", () => {
    const item = event({ place: "우크라이나", sea: null });
    const pool = [
      item,
      event({ id: "evt-far", at: EVENT_AT - 2 * 86_400_000, place: "시베리아", lat: 62, lng: 100, title: "Russia tests a missile" }),
    ];
    expect(buildRelatedEvents({ item, pool })).toHaveLength(0);
  });

  it("같은 전장 분류(middle-east)만 겹치는 사건은 붙이지 않는다", () => {
    const item = event({ place: "middle-east", sea: null, liveua: undefined, detail: null, title: "Tanker seized off the coast" });
    const pool = [
      item,
      event({ id: "evt-theater", at: EVENT_AT - 6 * 3_600_000, place: "middle-east", sea: null, lat: 31.5, lng: 34.5, title: "Aid convoy reaches a camp" }),
    ];
    expect(buildRelatedEvents({ item, pool })).toHaveLength(0);
  });

  it("최대 네 건까지만, 가까운 순서로 돌려준다", () => {
    const item = event();
    const pool = [item, ...Array.from({ length: 7 }, (_, i) => event({ id: `evt-${i}`, at: EVENT_AT - (i + 1) * 3_600_000 }))];
    const rows = buildRelatedEvents({ item, pool });
    expect(rows).toHaveLength(RELATED_EVENT_MAX);
    expect(rows[0].item.id).toBe("evt-0");
  });

  it("pool이 비면 nearby 목록으로 대신한다", () => {
    const item = event();
    const rows = buildRelatedEvents({
      item,
      nearby: [event({ id: "evt-near", at: EVENT_AT - 3_600_000 })],
    });
    expect(rows.map((r) => r.item.id)).toEqual(["evt-near"]);
  });

  it("영어 화면에서는 이유도 영어로 쓴다", () => {
    const item = event({ sea: "red_sea", place: "Red Sea" });
    const rows = buildRelatedEvents({
      item,
      en: true,
      pool: [item, event({ id: "evt-2", sea: "red_sea", place: "Red Sea", at: EVENT_AT - 3_600_000 })],
    });
    expect(rows[0].reason.en).toContain("same waters");
  });
});

/* ── 연관 공식 문서 ────────────────────────────────────────────── */

describe("buildRelatedDocs", () => {
  it("승인 문서의 겹치는 낱말을 근거로 붙이고 이유를 한 줄로 남긴다", () => {
    const rows = buildRelatedDocs({
      item: event(),
      approved: [doc({ keywords: ["kaniv dam"] })],
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].reviewed).toBe(true);
    expect(rows[0].why.ko).toContain("kaniv dam");
    expect(rows[0].why.en.toLowerCase()).toContain("kaniv dam");
  });

  it("겹치는 지명 태그가 있고 본문 핵심어도 겹치면 그 지명을 이유로 적는다", () => {
    const item = event({ title: "Tanker seized near the Strait of Hormuz", liveua: undefined, detail: null });
    const rows = buildRelatedDocs({
      item,
      approved: [doc({ title: "Statement on the tanker seized near the Strait of Hormuz", relatedTags: ["hormuz"] })],
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].why.ko).toContain("호르무즈");
  });

  it("지명 태그만 겹치고 본문 핵심어가 모자라면 사건 파일에 싣지 않는다", () => {
    const item = event({ title: "Tanker seized near the Strait of Hormuz", liveua: undefined, detail: null });
    const rows = buildRelatedDocs({ item, approved: [doc({ relatedTags: ["hormuz"] })] });
    expect(rows).toHaveLength(0);
  });

  it("이유를 말할 수 없는 문서는 목록에 넣지 않는다", () => {
    const rows = buildRelatedDocs({
      item: event(),
      approved: [doc({ relatedTags: ["gaza"], keywords: ["ceasefire"], issuerIds: ["il"] })],
    });
    expect(rows).toHaveLength(0);
  });

  it("수집 문서는 같은 지명·사안 유형 단서로 붙고, 그 단서를 이유로 쓴다", () => {
    const item = event({
      title: "Iran warns shipping near the Strait of Hormuz after a tanker attack",
      liveua: undefined,
      detail: null,
      lat: 26.5,
      lng: 56.3,
    });
    const rows = buildRelatedDocs({ item, polled: [polled()] });
    expect(rows).toHaveLength(1);
    expect(rows[0].reviewed).toBe(false);
    expect(rows[0].why.ko).toContain("같은 지명");
    expect(rows[0].issuer).toBe("이란");
  });

  it("지명 태그만 같은 수집 문서는 붙이지 않는다", () => {
    const item = event({ title: "Iran warns shipping near the Strait of Hormuz", liveua: undefined, detail: null });
    const rows = buildRelatedDocs({
      item,
      polled: [polled({ title: "Statement on the Strait of Hormuz", summary: "" })],
    });
    expect(rows).toEqual([]);
  });

  it("문서는 최대 네 건까지만 돌려준다", () => {
    const item = event({
      title: "Iran warns shipping near the Strait of Hormuz as strikes hit the Kaniv dam",
      liveua: undefined,
      detail: null,
    });
    const approved = Array.from({ length: 5 }, (_, i) =>
      doc({ id: `doc-${i}`, sourceUrl: `https://example.org/${i}`, keywords: ["kaniv"] }),
    );
    const rows = buildRelatedDocs({ item, approved, polled: [polled(), polled({ id: "p-2", url: "https://example.org/p2" })] });
    expect(rows.length).toBeLessThanOrEqual(4);
    expect(rows.length).toBeGreaterThan(0);
  });

  it("사건 글을 읽을 수 없으면 아무것도 붙이지 않는다", () => {
    const rows = buildRelatedDocs({
      item: { id: "x", source: "rss", at: EVENT_AT, title: "", place: "", lat: NaN, lng: NaN, sea: null } as StackItem,
      approved: [doc({ keywords: ["kaniv"] })],
    });
    expect(rows).toHaveLength(0);
  });
});

describe("dossierEventText", () => {
  it("제목·상세·한국어 본문·영어 본문을 한 덩어리로 모은다", () => {
    const text = dossierEventText(event({ detail: "UKMTO advisory" }));
    expect(text).toContain("Kaniv");
    expect(text).toContain("UKMTO advisory");
    expect(text).toContain("카니우");
  });

  it("한국어 화면의 사건도 원문 영어 제목·본문을 함께 담는다 — 번역문만 넘기지 않는다", () => {
    const item = event({
      title: "러시아 미사일이 카니우 댐을 때렸다",
      titleEn: "Russian missiles hit the Kaniv dam",
      detail: "카니우 수력발전소와 댐 피격",
      detailEn: "Russian missiles destroyed the Kaniv plant and dam",
      liveua: undefined,
    });
    const text = dossierEventText(item);
    expect(text).toContain("러시아 미사일이 카니우 댐을 때렸다");
    expect(text).toContain("Russian missiles hit the Kaniv dam");
    expect(text).toContain("Russian missiles destroyed the Kaniv plant and dam");
  });
});
