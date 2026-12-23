import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createStrategicPostureElement,
  sourceHostLabel,
  strategicPostureHtmlMarkers,
  type StrategicPostureHtmlMarker,
} from "@/lib/strategicFormationMarkers";

type FakeEl = {
  tagName: string;
  style: { cssText: string; [key: string]: unknown };
  children: FakeEl[];
  listeners: Record<string, Array<(event: unknown) => void>>;
  textContent: string;
  innerHTML: string;
  className: string;
  id: string;
  appendChild: (child: FakeEl) => FakeEl;
  addEventListener: (type: string, fn: (event: unknown) => void) => void;
  dispatch: (type: string, event?: unknown) => void;
};

function makeFakeDocument() {
  const createElement = (tag: string): FakeEl => {
    const el: FakeEl = {
      tagName: tag,
      style: { cssText: "" },
      children: [],
      listeners: {},
      textContent: "",
      innerHTML: "",
      className: "",
      id: "",
      appendChild(child) {
        this.children.push(child);
        return child;
      },
      addEventListener(type, fn) {
        (this.listeners[type] ??= []).push(fn);
      },
      dispatch(type, event = { stopPropagation: () => {} }) {
        for (const fn of this.listeners[type] ?? []) fn(event);
      },
    };
    return el;
  };
  const head = createElement("head");
  return {
    createElement,
    head,
    getElementById: () => null,
  } as unknown as Document;
}

const russiaMarker = (): StrategicPostureHtmlMarker => {
  const marker = strategicPostureHtmlMarkers().find((m) => m.id === "fac-ru-engels-2");
  if (!marker) throw new Error("러시아 전략 거점 마커가 목록에 없습니다");
  return marker;
};

describe("strategicPostureHtmlMarkers — 러시아 전략 거점", () => {
  it("러시아 거점이 중국과 같은 displayKind·markerId 규칙으로 들어간다", () => {
    const markers = strategicPostureHtmlMarkers();
    const ru = markers.filter((m) => m.id.startsWith("fac-ru-"));
    expect(ru.length).toBeGreaterThanOrEqual(30);
    for (const m of ru) {
      expect(m.displayKind).toBe("strategic-posture");
      expect(m.markerId).toBe(`strategic-posture-${m.id}`);
      expect(m.variant).toBe("facility-crink");
    }
    expect(markers.some((m) => m.id === "infra-estlink-2" && m.variant === "infra-crink")).toBe(true);
  });
});

describe("createStrategicPostureElement — 호버 카드(이름·분류·설명·출처)와 클릭", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("러시아 거점 툴팁에는 거점명·CRINK측 거점·분류·설명·출처가 들어간다", () => {
    vi.stubGlobal("document", makeFakeDocument());
    const marker = russiaMarker();
    const root = createStrategicPostureElement(marker, "ko") as unknown as FakeEl;
    expect(root.className).toBe("strategic-posture-marker");
    expect(root.style.cssText).toContain("cursor:default");
    // [별 뱃지, 툴팁]
    const [badge, tip] = root.children;
    expect(badge!.innerHTML).toContain("<svg");
    expect(tip!.className).toBe("strategic-posture-tip");
    expect(tip!.innerHTML).toContain(marker.nameKo);
    expect(tip!.innerHTML).toContain("CRINK측 거점");
    expect(tip!.innerHTML).toContain(marker.kindKo!);
    expect(tip!.innerHTML).toContain("전략폭격기 기지");
    expect(tip!.innerHTML).toContain("출처 · en.wikipedia.org ↗");
    expect(tip!.innerHTML).not.toContain("클릭하면");
  });

  it("onClick을 넘기면 클릭 가능해지고 이벤트 전파를 멈춘 뒤 핸들러를 부른다", () => {
    vi.stubGlobal("document", makeFakeDocument());
    const onClick = vi.fn();
    const root = createStrategicPostureElement(russiaMarker(), "ko", { onClick }) as unknown as FakeEl;
    expect(root.style.cssText).toContain("cursor:pointer");
    expect(root.children[1]!.innerHTML).toContain("클릭하면 출처 문서를 엽니다");
    const stopPropagation = vi.fn();
    root.dispatch("click", { stopPropagation });
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(stopPropagation).toHaveBeenCalledTimes(1);
  });

  it("영문 툴팁은 영어 이름·분류·출처 라벨을 쓴다", () => {
    vi.stubGlobal("document", makeFakeDocument());
    const marker = russiaMarker();
    const root = createStrategicPostureElement(marker, "en", { onClick: vi.fn() }) as unknown as FakeEl;
    const tip = root.children[1]!;
    expect(tip.innerHTML).toContain(marker.nameEn);
    expect(tip.innerHTML).toContain("CRINK facility");
    expect(tip.innerHTML).toContain(marker.kindEn!);
    expect(tip.innerHTML).toContain("Source · en.wikipedia.org ↗");
  });

  it("출처가 없는 중국 거점은 클릭 안내가 첨보 열기로 바뀐다", () => {
    vi.stubGlobal("document", makeFakeDocument());
    const china = strategicPostureHtmlMarkers().find((m) => m.id === "fac-cn-jiangnan-shipyard");
    expect(china).toBeDefined();
    const root = createStrategicPostureElement(china!, "ko", { onClick: vi.fn() }) as unknown as FakeEl;
    const tip = root.children[1]!;
    expect(tip.innerHTML).toContain("클릭하면 이 위치의 정보를 엽니다");
    expect(tip.innerHTML).toContain(china!.kindKo!);
  });

  it("발트해 해저 인프라 손상 지점은 다이아몬드와 별도 분류 라벨로 그린다", () => {
    vi.stubGlobal("document", makeFakeDocument());
    const infra = strategicPostureHtmlMarkers().find((m) => m.id === "infra-estlink-2");
    expect(infra).toBeDefined();
    const root = createStrategicPostureElement(infra!, "ko", { onClick: vi.fn() }) as unknown as FakeEl;
    const [diamond, tip] = root.children;
    expect(diamond!.style.cssText).toContain("rotate(45deg)");
    expect(diamond!.innerHTML).toBe("");
    expect(tip!.innerHTML).toContain("발트해 해저 인프라 손상 지점");
    expect(tip!.innerHTML).not.toContain("CRINK측 거점");
    expect(tip!.innerHTML).toContain("2024-12-25");
  });
});

describe("sourceHostLabel", () => {
  it("호스트만 짧게 돌려주고 잘못된 주소는 빈 문자열", () => {
    expect(sourceHostLabel("https://en.wikipedia.org/wiki/Engels-2")).toBe("en.wikipedia.org");
    expect(sourceHostLabel("https://www.brockmann-consult.de/x")).toBe("brockmann-consult.de");
    expect(sourceHostLabel(undefined)).toBe("");
    expect(sourceHostLabel("not a url")).toBe("");
  });
});
