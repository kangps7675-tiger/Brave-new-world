import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { StackItem } from "@/lib/incidentStack/build";
import { deskFeedKind, deskRegionLabel } from "./deskKind";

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
