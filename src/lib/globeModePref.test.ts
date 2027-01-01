import { describe, expect, it } from "vitest";
import {
  FIRST_SCREEN_GLOBE_MODE,
  GLOBE_MODE_STORAGE_KEY,
  globeModeFromSearch,
  parseGlobeModeId,
  readStoredGlobeMode,
  rememberGlobeMode,
  resolveInitialGlobeMode,
  urlWithGlobeMode,
  writeStoredGlobeMode,
} from "@/lib/globeModePref";

function memStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    dump: () => Object.fromEntries(map),
  };
}

describe("마지막 선택 모드 localStorage", () => {
  it("저장한 모드를 다시 읽고, 모르는 값·빈 값은 null로 둔다", () => {
    const storage = memStorage();
    expect(readStoredGlobeMode(storage)).toBeNull();
    expect(writeStoredGlobeMode("trader", storage)).toBe(true);
    expect(readStoredGlobeMode(storage)).toBe("trader");
    expect(storage.dump()[GLOBE_MODE_STORAGE_KEY]).toBe("trader");
    writeStoredGlobeMode("tactical", storage);
    expect(readStoredGlobeMode(storage)).toBe("tactical");
    writeStoredGlobeMode("observe", storage);
    expect(readStoredGlobeMode(storage)).toBe("observe");

    expect(readStoredGlobeMode(memStorage({ [GLOBE_MODE_STORAGE_KEY]: "macro" }))).toBeNull();
    expect(readStoredGlobeMode(memStorage({ [GLOBE_MODE_STORAGE_KEY]: "" }))).toBeNull();
  });

  it("저장소가 던지거나 없어도 조용히 null·false로 떨어진다(SSR·사파리 프라이빗)", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("quota");
      },
    };
    expect(readStoredGlobeMode(broken)).toBeNull();
    expect(writeStoredGlobeMode("trader", broken)).toBe(false);
    expect(readStoredGlobeMode(null)).toBeNull();
    expect(writeStoredGlobeMode("trader", null)).toBe(false);
    // node 환경(window 없음)에서도 던지지 않는다
    expect(() => readStoredGlobeMode()).not.toThrow();
    expect(() => writeStoredGlobeMode("trader")).not.toThrow();
    expect(() => rememberGlobeMode("trader")).not.toThrow();
  });
});

describe("주소 ?mode= 파라미터", () => {
  it("mode 값 네 개만 받는다 — 대소문자·공백은 정리하고 모르는 값은 null", () => {
    expect(parseGlobeModeId("trader")).toBe("trader");
    expect(parseGlobeModeId(" Observe ")).toBe("observe");
    expect(parseGlobeModeId("TACTICAL")).toBe("tactical");
    expect(parseGlobeModeId("Prediction")).toBe("prediction");
    expect(parseGlobeModeId("macro")).toBeNull();
    expect(parseGlobeModeId("")).toBeNull();
    expect(parseGlobeModeId(null)).toBeNull();
  });

  it("검색 문자열에서 mode를 꺼낸다 — 다른 쿼리와 같이 있어도 된다", () => {
    expect(globeModeFromSearch("?mode=trader")).toBe("trader");
    expect(globeModeFromSearch("?enter=1&mode=tactical&lang=ko")).toBe("tactical");
    expect(globeModeFromSearch("?mode=observe")).toBe("observe");
    expect(globeModeFromSearch("?mode=prediction")).toBe("prediction");
    expect(globeModeFromSearch("?mode=macro")).toBeNull();
    expect(globeModeFromSearch("?enter=1")).toBeNull();
    expect(globeModeFromSearch("")).toBeNull();
    expect(globeModeFromSearch(null)).toBeNull();
  });

  it("주소에 mode를 넣고, 관측이면 지우며, 다른 쿼리·해시는 그대로 둔다", () => {
    expect(urlWithGlobeMode("https://www.crosscheckglobe.com/?enter=1", "trader")).toBe(
      "/?enter=1&mode=trader",
    );
    expect(urlWithGlobeMode("https://www.crosscheckglobe.com/?mode=trader&enter=1#top", "tactical")).toBe(
      "/?mode=tactical&enter=1#top",
    );
    expect(urlWithGlobeMode("https://www.crosscheckglobe.com/?enter=1&mode=trader", "observe")).toBe(
      "/?enter=1",
    );
    expect(urlWithGlobeMode("https://www.crosscheckglobe.com/?enter=1", "observe")).toBe("/?enter=1");
    // 「2 예측」은 주소로도 연다 — 링크를 받은 사람이 바로 그 모드로 들어간다
    expect(urlWithGlobeMode("https://www.crosscheckglobe.com/?enter=1", "prediction")).toBe(
      "/?enter=1&mode=prediction",
    );
    expect(urlWithGlobeMode("not a url", "trader")).toBeNull();
  });
});

describe("첫 화면 모드 — ?mode= 링크가 없으면 무조건 1번 시장(trader)", () => {
  it("?mode= 링크로 들어오면 그 모드로 연다", () => {
    expect(resolveInitialGlobeMode("?mode=trader")).toEqual({
      mode: "trader",
      source: "query",
    });
    expect(resolveInitialGlobeMode("?mode=observe")).toEqual({
      mode: "observe",
      source: "query",
    });
  });

  it("재방문 — 저장된 마지막 모드를 읽지 않으므로 쿼리가 없으면 1번 시장", () => {
    // 저장값은 resolveInitialGlobeMode의 입력이 아니다(2026-12-30 필성 지시)
    expect(resolveInitialGlobeMode.length).toBe(1);
    expect(resolveInitialGlobeMode("?enter=1")).toEqual({ mode: "trader", source: "default" });
    expect(resolveInitialGlobeMode(null)).toEqual({ mode: "trader", source: "default" });
  });

  it("첫 방문 — 쿼리도 저장값도 없으면 1번 시장, 모르는 쿼리 값도 1번 시장", () => {
    expect(FIRST_SCREEN_GLOBE_MODE).toBe("trader");
    expect(resolveInitialGlobeMode("")).toEqual({ mode: "trader", source: "default" });
    expect(resolveInitialGlobeMode(null)).toEqual({ mode: "trader", source: "default" });
    expect(resolveInitialGlobeMode("?mode=macro")).toEqual({
      mode: "trader",
      source: "default",
    });
  });
});
