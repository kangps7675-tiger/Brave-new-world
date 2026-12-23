import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const route = readFileSync("src/app/api/polymarket/holders/route.ts", "utf8");
const panel = readFileSync("src/components/globe/PolymarketPanel.tsx", "utf8");

describe("보유자 코멘트 안내 문구 언어", () => {
  it("라우트가 lang을 읽고 캐시 키에 넣는다", () => {
    expect(route).toContain('searchParams.get("lang") === "en"');
    expect(route).toContain("polymarket:holders:v2:${lang}:${eventId}");
  });
  it("안내 문구마다 한국어와 영어가 같이 있다", () => {
    const keys = ["staleFallback", "noneReceived", "tooShort", "noneYet"];
    for (const key of keys) {
      const block = route.match(new RegExp(`${key}: \\{[\\s\\S]*?\\},`));
      expect(block, key).not.toBeNull();
      expect(block![0]).toMatch(/ko: "/);
      expect(block![0]).toMatch(/en: "/);
    }
  });
  it("패널이 화면 언어를 요청에 싣는다", () => {
    expect(panel).toMatch(/url: market\.url,\s*lang,/);
  });
});
