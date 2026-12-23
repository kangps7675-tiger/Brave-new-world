import { describe, expect, it } from "vitest";
import {
  explainLayer,
  layerIdFromPathKind,
  layerIdFromStaticKind,
  withLayerExplain,
} from "@/lib/layerHoverExplain";
import type { HoverCard } from "@/components/globe/types";

describe("layerHoverExplain", () => {
  it("maps pipeline and cable path kinds", () => {
    expect(layerIdFromPathKind("oil-pipeline")).toBe("oil-pipelines");
    expect(layerIdFromPathKind("gas-pipeline")).toBe("gas-pipelines");
    expect(layerIdFromPathKind("subsea-pipeline")).toBe("subsea-pipelines");
    expect(layerIdFromPathKind("submarine-cable")).toBe("submarine-cables");
    expect(layerIdFromPathKind("shipping-lane")).toBe("trade-routes");
    expect(layerIdFromPathKind("axis-link")).toBe("axis-network");
  });

  it("maps static kinds including GEM", () => {
    expect(layerIdFromStaticKind("military-base")).toBe("military-bases");
    expect(layerIdFromStaticKind("gem-coal-plant")).toBe("gem-facilities");
    expect(layerIdFromStaticKind("lng-terminal")).toBe("lng-terminals");
  });

  it("explains carriers in plain Korean with acronyms expanded", () => {
    const text = explainLayer("us-carriers", "ko");
    expect(text).toBeTruthy();
    expect(text!).toContain("USNI");
    expect(text!).toContain("실시간");
  });

  it("fills empty body on hover card", () => {
    const card: HoverCard = {
      kind: "path",
      title: "Test pipe",
      detail: "송유관 (GEM)",
    };
    const next = withLayerExplain(card, "oil-pipelines", "ko");
    const body = "body" in next ? next.body : undefined;
    expect(body).toBeTruthy();
    expect(body).toContain("GEM");
  });

  it("국가 윤곽 설명에 삭제된 지경학 색칠을 언급하지 않는다", () => {
    const ko = explainLayer("countries", "ko");
    const en = explainLayer("countries", "en");
    expect(ko).toContain("진영");
    expect(ko).not.toContain("지경학");
    expect(en).toContain("alliance");
    expect(en).not.toContain("geoeconomic");
  });

  it("does not overwrite existing body", () => {
    const card: HoverCard = {
      kind: "path",
      title: "Axis",
      detail: "축",
      body: "이미 있는 설명",
    };
    const next = withLayerExplain(card, "axis-network", "ko");
    expect("body" in next ? next.body : undefined).toBe("이미 있는 설명");
  });
});
