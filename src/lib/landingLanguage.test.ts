import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LANDING_LANG_EVENT,
  publishLandingLanguage,
  readLandingLanguageChoice,
} from "@/lib/landingLanguage";
import { LAYER_PREFS_KEY, loadLayerPrefs } from "@/lib/layerPrefs";

/** Node 환경(vitest environment: node)에는 Web Storage가 없다 — 스텁 필수 */
function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
    get length() {
      return store.size;
    },
    key: (index: number) => [...store.keys()][index] ?? null,
  };
}

const localStorage = createMemoryStorage();
const sessionStorage = createMemoryStorage();
const dispatchEvent = vi.fn();
const documentElement = { lang: "" };

function defineGlobal(name: string, value: unknown) {
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
}

describe("랜딩 언어 선택 저장 — publishLandingLanguage(기존 언어 저장 경로)", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    dispatchEvent.mockClear();
    documentElement.lang = "";
    // layerPrefs는 프로덕션(NODE_ENV=production)에서만 localStorage에 저장한다
    vi.stubEnv("NODE_ENV", "production");
    defineGlobal("localStorage", localStorage);
    defineGlobal("sessionStorage", sessionStorage);
    defineGlobal("window", {
      dispatchEvent,
      location: { search: "" },
      matchMedia: () => ({ matches: false }),
    });
    defineGlobal("document", { referrer: "", documentElement });
    vi.stubGlobal("navigator", { languages: ["ko-KR"], language: "ko-KR" });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("sessionStorage와 layerPrefs(labelLanguage)에 기록하고 document.lang·이벤트를 갱신한다", () => {
    publishLandingLanguage("en");

    expect(sessionStorage.getItem("straitdesk-landing-lang")).toBe("en");
    expect(readLandingLanguageChoice()).toBe("en");
    expect(documentElement.lang).toBe("en");
    expect(dispatchEvent).toHaveBeenCalledTimes(1);
    const event = dispatchEvent.mock.calls[0]?.[0] as CustomEvent;
    expect(event.type).toBe(LANDING_LANG_EVENT);
    expect(event.detail).toBe("en");

    // 지구본 입장 때 같은 언어가 이어지도록 labelLanguage prefs(localStorage)에도 저장된다
    const raw = localStorage.getItem(LAYER_PREFS_KEY);
    expect(raw).not.toBeNull();
    expect(JSON.parse(raw!).labelLanguage).toBe("en");
    expect(loadLayerPrefs().labelLanguage).toBe("en");
  });

  it("ko로 되돌려도 같은 저장 경로를 그대로 쓴다", () => {
    publishLandingLanguage("en");
    publishLandingLanguage("ko");

    expect(sessionStorage.getItem("straitdesk-landing-lang")).toBe("ko");
    expect(readLandingLanguageChoice()).toBe("ko");
    expect(documentElement.lang).toBe("ko");
    expect(JSON.parse(localStorage.getItem(LAYER_PREFS_KEY)!).labelLanguage).toBe("ko");
  });
});
