import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { evictedLayerNames, evictedLayerSentence } from "@/components/LayerCapToast";

/**
 * 2026-12-26 실서버 점검 — `라이트 ON`에서 모드 프리셋을 누르면 뜨던 자동 강등 토스트.
 *  - 문구가 `Us Carriers을(를) 잠시 껐습니다.` · `해상 항로을(를) 잠시 껐습니다.`로 나왔다.
 *  - 하단 뉴스 창이 열려 있으면 `--bottom-intel-stack-clearance`가 커져 토스트가
 *    지구본 정중앙까지 올라와 지도를 덮었다.
 */
const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

describe("자동 강등 토스트 문구 — 한글 이름 + 받침에 맞는 조사", () => {
  it("showUsCarriers는 「미 항공모함」으로 쓰고 받침이 있으니 「을」을 붙인다", () => {
    expect(evictedLayerNames(["showUsCarriers"], "ko")).toEqual(["미 항공모함"]);
    expect(evictedLayerSentence(["showUsCarriers"], "ko")).toBe("미 항공모함을 잠시 껐습니다.");
    expect(evictedLayerSentence(["showUsCarriers"], "ko")).not.toContain("Us Carriers");
    expect(evictedLayerSentence(["showUsCarriers"], "ko")).not.toContain("을(를)");
  });

  it("해상 항로(showShippingLanes)는 받침이 없으니 「를」을 붙인다", () => {
    expect(evictedLayerSentence(["showShippingLanes"], "ko")).toBe("해상 항로를 잠시 껐습니다.");
    expect(evictedLayerSentence(["showShippingLanes"], "ko")).not.toContain("을(를)");
  });

  it("여러 레이어는 「·」로 잇고 마지막 이름의 받침으로 조사를 고른다", () => {
    expect(evictedLayerSentence(["showUsCarriers", "showShippingLanes"], "ko")).toBe(
      "미 항공모함·해상 항로를 잠시 껐습니다.",
    );
  });

  it("셋을 넘으면 「외 N개」로 접고 조사는 「를」이다", () => {
    expect(
      evictedLayerSentence(
        ["showAis", "showAirTraffic", "showMilitaryActivity", "showClouds"],
        "ko",
      ),
    ).toBe("선박 (AIS)·민항기·군용기 외 1개를 잠시 껐습니다.");
  });

  it("영어 화면은 짧은 이름 그대로 적는다", () => {
    expect(evictedLayerSentence(["showUsCarriers", "showClouds"], "en")).toBe(
      "Temporarily turned off: US carriers, Live clouds.",
    );
  });

  it("문자열 템플릿에 「을(를)」 플레이스홀더가 남아 있지 않다", () => {
    const strings = read("../lib/uiStrings.ts");
    const line = strings.split("\n").find((l) => l.includes("layerEvictBody") || l.includes("{names}"));
    expect(line).toBeTruthy();
    expect(strings).not.toMatch(/layerEvictBody:\s*\{\s*\n\s*ko:\s*"[^"]*을\(를\)/);
  });
});

describe("자동 강등 토스트 자리 — 하단 왼쪽 얇은 1줄", () => {
  const src = read("./LayerCapToast.tsx");

  it("지구본 정중앙(가운데 정렬·translate)에 두지 않는다", () => {
    expect(src).not.toContain("left-1/2");
    expect(src).not.toContain("-translate-x-1/2");
    expect(src).not.toContain("w-[min(92vw,26rem)] -translate");
  });

  it("왼쪽 구석에 고정하고, 하단 스택 높이 위로 띄운다", () => {
    expect(src).toContain("data-layer-evict-toast");
    expect(src).toContain("fixed left-2");
    expect(src).toContain("--bottom-intel-stack-clearance");
    expect(src).toContain("truncate"); // 한 줄로 자른다
  });

  it("조사는 josa()로 고르고, 이름은 layerPrefKeyLabel로 찾는다", () => {
    expect(src).toContain('josa(listed, "을/를")');
    expect(src).toContain("layerPrefKeyLabel");
    expect(src).toContain("claimNonUrgentNotice(\"layerCapToast\")");
  });
});
