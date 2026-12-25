import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetLocalizedTextCacheForTests,
  buildLocalizedTextMap,
  localizedDisplayText,
  type TextEntry,
} from "./useLocalizedTextMap";

describe("useLocalizedTextMap 코어 — 번역은 끝난 뒤 한 번만 반영한다", () => {
  beforeEach(() => {
    __resetLocalizedTextCacheForTests();
  });

  it("번역이 필요한 항목만 묶고, 이미 목표 언어인 항목은 맵에 넣지 않는다", async () => {
    const entries: TextEntry[] = [
      { key: "a", text: "Hello world" },
      { key: "b", text: "안녕하세요 세계" },
      { key: "c", text: "   " },
    ];
    const translate = vi.fn(async (texts: string[]) => texts.map((t) => `번역:${t}`));

    const map = await buildLocalizedTextMap(entries, "ko", translate);

    expect(translate).toHaveBeenCalledTimes(1);
    expect(translate).toHaveBeenCalledWith(["Hello world"], "ko");
    expect(map?.get("a")).toBe("번역:Hello world");
    expect(map?.has("b")).toBe(false);
    expect(map?.has("c")).toBe(false);
    // 호출부 폴백은 원문 그대로 — 맵에 없는 키는 fallback을 쓴다
    expect(localizedDisplayText(map!, "b", "안녕하세요 세계")).toBe("안녕하세요 세계");
  });

  it("항목이 20개를 넘으면 묶음 단위로 나눠 부르고 한 맵으로 합친다", async () => {
    const entries: TextEntry[] = Array.from({ length: 25 }, (_, i) => ({
      key: `k${i}`,
      text: `Headline number ${i}`,
    }));
    const translate = vi.fn(async (texts: string[]) => texts.map((t) => `번역:${t}`));

    const map = await buildLocalizedTextMap(entries, "ko", translate);

    expect(translate).toHaveBeenCalledTimes(2);
    expect(translate.mock.calls[0]![0]).toHaveLength(20);
    expect(translate.mock.calls[1]![0]).toHaveLength(5);
    expect(map?.size).toBe(25);
    expect(map?.get("k24")).toBe("번역:Headline number 24");
  });

  it("취소되었으면 null을 돌려주어 호출부가 상태를 바꾸지 않게 한다", async () => {
    const entries: TextEntry[] = Array.from({ length: 25 }, (_, i) => ({
      key: `k${i}`,
      text: `Cancel case ${i}`,
    }));
    const translate = vi.fn(async (texts: string[]) => texts.map((t) => `번역:${t}`));

    const map = await buildLocalizedTextMap(entries, "ko", translate, () => true);

    expect(map).toBeNull();
    expect(translate).toHaveBeenCalledTimes(1);
  });

  it("번역이 실패해 원문이 돌아온 글은 담지 않고 다음 호출에서 다시 번역한다", async () => {
    const entries: TextEntry[] = [{ key: "t", text: "Failed translation text" }];
    const fail = vi.fn(async (texts: string[]) => texts);
    const ok = vi.fn(async (texts: string[]) => texts.map((t) => `성공:${t}`));

    const first = await buildLocalizedTextMap(entries, "ko", fail);
    expect(first?.size).toBe(0);

    const second = await buildLocalizedTextMap(entries, "ko", ok);
    expect(second?.get("t")).toBe("성공:Failed translation text");
    expect(ok).toHaveBeenCalledTimes(1);
  });

  it("같은 글은 캐시에 남아 다음 호출에서 번역 API를 다시 부르지 않는다", async () => {
    const entries: TextEntry[] = [{ key: "one", text: "Cache me please" }];
    const translate = vi.fn(async (texts: string[]) => texts.map((t) => `한글:${t}`));

    await buildLocalizedTextMap(entries, "ko", translate);
    const second = await buildLocalizedTextMap([{ key: "renamed", text: "Cache me please" }], "ko", translate);

    expect(translate).toHaveBeenCalledTimes(1);
    expect(second?.get("renamed")).toBe("한글:Cache me please");
  });

  it("영어 화면에서는 한국어 항목을 번역하고 영어 항목은 그대로 둔다", async () => {
    const entries: TextEntry[] = [
      { key: "ko", text: "한국어 제목입니다" },
      { key: "en", text: "Already English headline" },
    ];
    const translate = vi.fn(async (texts: string[]) => texts.map((t) => `EN:${t}`));

    const map = await buildLocalizedTextMap(entries, "en", translate);

    expect(translate).toHaveBeenCalledWith(["한국어 제목입니다"], "en");
    expect(map?.get("ko")).toBe("EN:한국어 제목입니다");
    expect(map?.has("en")).toBe(false);
  });

  it("같은 항목을 다시 부르면 캐시로 같은 내용의 맵이 나온다", async () => {
    const entries: TextEntry[] = [{ key: "x", text: "Same map content" }];
    const translate = vi.fn(async (texts: string[]) => texts.map((t) => `고정:${t}`));

    const first = await buildLocalizedTextMap(entries, "ko", translate);
    const second = await buildLocalizedTextMap(entries, "ko", translate);

    expect(fn(second)).toBe(fn(first));
    expect(translate).toHaveBeenCalledTimes(1);
  });

  it("훅은 묶음 루프 안에서 setState 하지 않고 끝난 뒤 한 번만 반영한다", () => {
    const src = readFileSync(new URL("./useLocalizedTextMap.ts", import.meta.url), "utf8");
    // 빈 목록 처리 1곳 + 번역이 끝난 뒤 최종 반영 1곳
    expect(src.match(/setMap\(/g)?.length).toBe(2);
    expect(src).toContain("sameMap(prev, next) ? prev : next");
  });
});

function fn(map: Map<string, string> | null): string {
  return JSON.stringify([...(map ?? new Map()).entries()]);
}
