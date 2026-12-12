import { describe, expect, it } from "vitest";
import {
  hasEventPoint,
  liveuaEventOriginNote,
  liveuaEventSourceLabel,
} from "@/lib/liveuamap/sourceLabel";
import type { LiveuamapEvent } from "@/lib/liveuamap/types";

const ev = (over: Partial<LiveuamapEvent>): LiveuamapEvent => ({
  id: "x",
  regionId: "ukraine",
  resid: 0,
  theater: "russia-ukraine",
  lat: 48.5,
  lng: 35,
  title: "t",
  body: "",
  sourceUrl: "https://t.me/kpszsu/1",
  publishedAt: "2026-12-12T03:00:00.000Z",
  tags: [],
  ...over,
});

describe("liveuaEventSourceLabel", () => {
  it("Liveuamap 이벤트는 그대로 Liveuamap", () => {
    expect(liveuaEventSourceLabel(ev({ viaSource: "Reuters" }))).toBe("Liveuamap");
  });

  it("텔레그램은 채널 이름까지 적는다", () => {
    expect(liveuaEventSourceLabel(ev({ origin: "telegram", viaSource: "@kpszsu" }))).toBe(
      "Telegram · @kpszsu",
    );
  });

  it("viaSource가 없으면 원문 주소에서 채널을 읽는다", () => {
    expect(liveuaEventSourceLabel(ev({ origin: "telegram", viaSource: undefined }))).toBe(
      "Telegram · @kpszsu",
    );
  });

  it("mapa.ua 집계는 mapa.ua로 적는다", () => {
    expect(liveuaEventSourceLabel(ev({ origin: "mapa", sourceUrl: "https://mapa.ua/" }))).toBe("mapa.ua");
  });
});

describe("liveuaEventOriginNote", () => {
  it("텔레그램은 공개 글에서 옮겼고 확인 전이라고 밝힌다", () => {
    const note = liveuaEventOriginNote(
      { origin: "telegram", viaSource: "@kpszsu", placeLabel: "Odesa" },
      "ko",
    );
    expect(note).toContain("텔레그램");
    expect(note).toContain("Odesa");
    expect(note).toContain("확인 전");
  });

  it("mapa.ua는 좌표가 없다는 사실을 적는다", () => {
    expect(liveuaEventOriginNote({ origin: "mapa" }, "ko")).toContain("좌표");
  });

  it("Liveuamap 이벤트에는 덧붙이지 않는다", () => {
    expect(liveuaEventOriginNote({}, "ko")).toBeNull();
  });
});

describe("hasEventPoint", () => {
  it("좌표가 없으면 false", () => {
    expect(hasEventPoint({ lat: Number.NaN, lng: Number.NaN })).toBe(false);
    expect(hasEventPoint({ lat: 37.5, lng: 127 })).toBe(true);
  });
});
