import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

describe("모달이 열릴 때 화면이 위로 밀리지 않는다", () => {
  it("useDialog 의 모든 focus 호출은 스크롤을 막는다", () => {
    const src = read("src/hooks/useDialog.ts");
    const calls = src.match(/\.focus\??\.?\([^)]*\)/g) ?? [];
    expect(calls.length).toBeGreaterThan(0);
    for (const call of calls) expect(call).toContain("preventScroll: true");
  });

  it("대시보드 바깥 틀은 스크립트로도 스크롤되지 않는 overflow-clip 이다", () => {
    // overflow-hidden 은 focus()·scrollIntoView 로 위로 밀릴 수 있어, 안의 absolute 패널이 함께 화면 위로 나간다
    const src = read("src/components/GlobeDashboard.tsx");
    expect(src).toContain('className="relative flex h-screen w-screen flex-col overflow-clip');
  });

  it("양피지 편지 높이는 주소창이 줄어든 화면(dvh) 기준이다", () => {
    expect(read("src/components/ParchmentLetter.tsx")).toContain("max-h-[min(92dvh,880px)]");
  });
});

describe("레이어 패널과 UX 안내 양피지가 한꺼번에 뜨지 않는다", () => {
  it("안내 양피지는 패널이 열려 있는 동안 건너뛰고, 처음 연 패널을 닫은 뒤에 띄운다", () => {
    const src = read("src/components/globe/hooks/useAlertAndAutoOfferEffects.ts");
    const start = src.indexOf("처음 열었다 닫은 뒤");
    const effect = src.slice(start, src.indexOf("setUxGuideBrief(buildUxGuideBriefContent"));
    expect(effect).toContain("layerPanelOpenedRef.current = true");
    expect(effect).toMatch(/if \(showLeftPanel\) \{[\s\S]*?return;/);
    expect(effect).toContain("if (!layerPanelOpenedRef.current) return;");
  });
});
