import { describe, expect, it } from "vitest";
import { classifyFrontlineText, frontlineTitle } from "@/lib/liveuamap/frontlineText";
import { liveuaConfirmedStrike } from "@/lib/liveuamap/confirmedStrike";

const base = { title: "", body: "", tags: [], lat: 48.5, lng: 35.0 };

describe("classifyFrontlineText", () => {
  it("우크라이나 공군의 드론 경보를 경보 갈래로 잡는다", () => {
    const text =
      "🏍 Дніпропетровщина: реактивний БпЛА повз П'ятихатки ➡️ курсом на Кіровоградщину";
    const hit = classifyFrontlineText(text);
    // 맞은 곳이 아니라 다가오는 중이라는 글 — 타격으로 세지 않고 경보로 둔다
    expect(hit?.kind).toBe("alert");
    expect(hit?.cues.length).toBeGreaterThan(0);
    expect(liveuaConfirmedStrike({ ...base, title: text })).toBeNull();
  });

  it("드론이 때린 글은 드론 타격으로 잡는다", () => {
    const hit = classifyFrontlineText("Russian drone struck a warehouse in Odesa, fire broke out");
    expect(hit?.kind).toBe("drone");
  });

  it("미사일이 드론보다 앞선다", () => {
    const text =
      "Russian forces launched 3 Kalibr missiles and 40 Shahed drones at Odesa overnight, air defence shot down most of them";
    expect(classifyFrontlineText(text)?.kind).toBe("missile");
  });

  it("유도폭탄 공습을 폭탄 갈래로 잡는다", () => {
    const text = "Airstrike with KAB guided bombs hit a village in Kharkiv Oblast, houses damaged";
    expect(classifyFrontlineText(text)?.kind).toBe("bomb");
  });

  it("포격만 있으면 포격 갈래", () => {
    const text = "Russian artillery shelling of Nikopol damaged power lines";
    expect(classifyFrontlineText(text)?.kind).toBe("shelling");
  });

  it("전선 교전 소식", () => {
    const text = "Heavy fighting continues on the front line near Pokrovsk, assaults repelled";
    expect(classifyFrontlineText(text)?.kind).toBe("front");
  });

  it("무기 이야기만 있고 움직임이 없으면 올리지 않는다", () => {
    const text = "우리 대표단은 드론 지원 확대를 논의했다고 밝혔다. 다음 주 회담이 예정돼 있다.";
    expect(classifyFrontlineText(text)).toBeNull();
  });

  it("움직임만 있고 무기·전선 이야기가 없으면 올리지 않는다", () => {
    const text = "The president arrived in the capital for a two-day state visit, officials said";
    expect(classifyFrontlineText(text)).toBeNull();
  });

  it("너무 짧은 글은 건너뛴다", () => {
    expect(classifyFrontlineText("드론")).toBeNull();
  });
});

describe("frontlineTitle", () => {
  it("첫 줄을 제목으로 쓰고 길면 줄인다", () => {
    const text = "Drone attack on Kyiv\nSecond line with details";
    expect(frontlineTitle(text)).toBe("Drone attack on Kyiv");
    const long = `${"a".repeat(200)}`;
    expect(frontlineTitle(long, 40).endsWith("…")).toBe(true);
  });
});
