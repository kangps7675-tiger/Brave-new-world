import { describe, expect, it } from "vitest";
import { buildFrontlineFallback } from "@/lib/liveuamap/frontlineFallback";
import { liveuaEventOriginNote, liveuaEventSourceLabel } from "@/lib/liveuamap/sourceLabel";
import { flashPhysicalAnchor } from "@/lib/news/flashPhysical";
import { stackItemFromLiveua } from "@/lib/incidentStack/build";
import type { TelegramAlert } from "@/lib/telegramAlerts";

const now = Date.parse("2026-12-20T18:30:00Z");

function alert(channelUsername: string, text: string): TelegramAlert {
  return {
    id: `${channelUsername}-1`,
    channelUsername,
    text,
    receivedAt: "2026-12-20T18:00:00Z",
    region: "ukraine",
  } as TelegramAlert;
}

describe("텔레그램 대체 속보의 국영·당사자 표시", () => {
  it("@rian_ru 글은 국영 매체로 밝히고 독립 보도로 세지 않는다고 적는다", () => {
    const { events } = buildFrontlineFallback({
      alerts: [alert("rian_ru", "Удар по Харкову: ракетна атака, вибухи в місті")],
      now,
    });
    const ev = events[0];
    expect(ev).toBeDefined();
    if (!ev) return;
    expect(ev.affiliation).toBe("state-media");
    expect(liveuaEventSourceLabel(ev)).toContain("국영 매체");
    expect(liveuaEventSourceLabel(ev, "en")).toContain("state media");
    expect(liveuaEventOriginNote(ev, "ko")).toContain("독립 보도로 세지 않음");
  });

  it("대체 속보는 물리 근거 대조에 쓰지 않는다(좌표가 지명 사전 중심점)", () => {
    const item = stackItemFromLiveua(
      {
        id: "tg:1",
        origin: "telegram",
        regionId: "ukraine",
        resid: 0,
        theater: "russia-ukraine",
        lat: 48.46,
        lng: 35.05,
        title: "Missile strike on Dnipro, explosions reported",
        body: "Missile strike on Dnipro, explosions reported",
        sourceUrl: "https://t.me/example/1",
        publishedAt: "2026-12-20T18:00:00Z",
        tags: ["telegram", "example", "strike"],
      },
      true,
    );
    expect(item).not.toBeNull();
    expect(flashPhysicalAnchor(item!)).toBeNull();
  });
});
