import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { StackItem } from "@/lib/incidentStack/build";
import { capDeskItemsByKind, deskFeedKind, deskRegionLabel } from "./deskKind";

function item(over: Partial<StackItem>): StackItem {
  return {
    id: "x",
    source: "rss",
    at: 1,
    title: "t",
    place: "global",
    lat: Number.NaN,
    lng: Number.NaN,
    sea: null,
    ...over,
  } as StackItem;
}

describe("우측 창 갈래", () => {
  it("RSS·NewFeeds는 속보, 나머지는 시그널", () => {
    expect(deskFeedKind(item({ source: "rss" }), false)).toBe("flash");
    expect(deskFeedKind(item({ source: "newfeeds" }), false)).toBe("flash");
    expect(deskFeedKind(item({ source: "ukmto" }), false)).toBe("signal");
    expect(deskFeedKind(item({ source: "liveua" }), false)).toBe("signal");
  });

  it("텔레그램 채널 보도는 속보, mapa.ua·Liveuamap 직접 글은 시그널", () => {
    const tg = { origin: "telegram" } as StackItem["liveua"];
    const mapa = { origin: "mapa" } as StackItem["liveua"];
    const lm = { origin: "liveuamap" } as StackItem["liveua"];
    expect(deskFeedKind(item({ source: "liveua", liveua: tg }), false)).toBe("flash");
    expect(deskFeedKind(item({ source: "liveua", liveua: mapa }), false)).toBe("signal");
    expect(deskFeedKind(item({ source: "liveua", liveua: lm }), false)).toBe("signal");
    expect(deskFeedKind(item({ source: "liveua", liveua: tg }), true)).toBe("signal");
  });

  it("선박 사건은 시그널", () => {
    expect(deskFeedKind(item({ source: "liveua" }), true)).toBe("signal");
  });
});

describe("카드 지역명", () => {
  it("RSS 속보는 전장 이름", () => {
    expect(deskRegionLabel(item({ place: "middle-east" }), "ko")).toBe("중동");
    expect(deskRegionLabel(item({ place: "russia-ukraine" }), "en")).toBe("Russia-Ukraine");
  });

  it("라이브유에이는 전장 · 출처가 준 지명", () => {
    const liveua = { theater: "russia-ukraine", regionId: "ukraine" } as StackItem["liveua"];
    expect(deskRegionLabel(item({ source: "liveua", place: "Kharkiv", liveua }), "ko")).toBe("러·우 · Kharkiv");
  });

  it("지명이 지역 id 그대로면 전장만", () => {
    const liveua = { theater: "middle-east", regionId: "yemen" } as StackItem["liveua"];
    expect(deskRegionLabel(item({ source: "liveua", place: "yemen", liveua }), "ko")).toBe("중동");
  });

  it("UKMTO는 전장을 모르면 지명만, 둘 다 없으면 null", () => {
    expect(deskRegionLabel(item({ source: "ukmto", place: "Hormuz" }), "ko")).toBe("Hormuz");
    expect(deskRegionLabel(item({ source: "ukmto", place: "" }), "ko")).toBeNull();
  });
});

describe("새 속보 비행 · 탭 점 연결", () => {
  it("대시보드가 속보 갈래만 칩으로 날리고, 데스크는 안 보는 탭에 점을 단다", () => {
    const dash = readFileSync(join(process.cwd(), "src/components/GlobeDashboard.tsx"), "utf8");
    expect(dash).toContain('deskFeedKind(it, false) === "flash"');
    const desk = readFileSync(join(process.cwd(), "src/components/globe/LiveFlashDesk.tsx"), "utf8");
    expect(desk).toContain("data-desk-kind-fresh");
  });
});

describe("갈래별 상한", () => {
  it("시그널이 많아도 속보가 밀려나지 않는다 — 갈래마다 최신 cap건", () => {
    const list: StackItem[] = [];
    for (let i = 0; i < 30; i += 1) list.push(item({ id: `s${i}`, source: "ukmto", at: 1000 - i }));
    for (let i = 0; i < 30; i += 1) list.push(item({ id: `f${i}`, source: "rss", at: 500 - i }));
    const out = capDeskItemsByKind(list, new Set(), 10);
    expect(out.filter((x) => x.source === "ukmto")).toHaveLength(10);
    expect(out.filter((x) => x.source === "rss")).toHaveLength(10);
    // 갈래 안에서는 앞(최신)부터 남고 입력 순서를 지킨다
    expect(out.filter((x) => x.source === "rss").map((x) => x.id)).toEqual(
      Array.from({ length: 10 }, (_, i) => `f${i}`),
    );
    expect(out.map((x) => x.id)).toEqual([...out].map((x) => x.id));
  });

  it("선박 id는 속보 RSS여도 시그널로 센다", () => {
    const list = [item({ id: "a", source: "rss" }), item({ id: "b", source: "rss" })];
    const out = capDeskItemsByKind(list, new Set(["a", "b"]), 1);
    expect(out.map((x) => x.id)).toEqual(["a"]);
  });
});
