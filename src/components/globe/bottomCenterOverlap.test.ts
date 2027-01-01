import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

/**
 * 2026-12-27 하단 가운데 겹침 수리.
 *
 * 사진(운영 화면): 「▲ 레이어 · 상태」 바로 밑에 파란 알약(범례)이 깔려
 * 「공개 출처 자료 …」 면책 줄 뒤에서 반쯤 잘렸다.
 * 원인 — GeopoliticsChrome 의 범례 줄과 DashboardOverlayHost 의 하단 기둥(「레이어 · 상태」 + 면책)이
 * 같은 `.cv-bottom-chrome-above-stack`(같은 bottom 앵커·같은 z-20)을 써서 한 자리에 포개졌다.
 * 게다가 clearance 는 36vh 상한(clamp)이 걸리면 스택 실제 높이보다 작아져 기둥이 스택을 덮었다.
 */
describe("하단 가운데 겹침 수리 — 범례 알약과 하단 기둥", () => {
  const css = read("../../app/globals.css");
  const chrome = read("./GeopoliticsChrome.tsx");
  const host = read("./DashboardOverlayHost.tsx");
  const stack = read("../BottomIntelStack.tsx");

  it("범례 줄은 더 이상 기둥과 같은 앵커(cluster)를 쓰지 않는다", () => {
    expect(chrome).toContain("cv-bottom-chrome-above-slim");
    expect(chrome).not.toContain('className="cv-bottom-chrome-above-stack');
  });

  it("범례 줄은 기둥 실측 높이만큼 위에 선다", () => {
    const idx = css.indexOf(".cv-bottom-chrome-above-slim");
    expect(idx).toBeGreaterThan(-1);
    const block = css.slice(idx, idx + 600);
    expect(block).toContain("--bottom-slim-stack-height");
    expect(block).toContain("--bottom-intel-stack-clearance");
    expect(block).toContain("--bottom-intel-stack-top");
  });

  it("하단 기둥은 clearance 와 스택 실제 윗변 중 더 위에 선다 — 36vh 상한에서도 덮지 않는다", () => {
    const match = /\n\.cv-bottom-chrome-above-stack \{\n  position: fixed/.exec(css);
    expect(match).not.toBeNull();
    const idx = match!.index;
    const block = css.slice(idx, idx + 800);
    expect(block).toContain("bottom: max(");
    expect(block).toContain("--bottom-intel-stack-top");
  });

  it("DashboardOverlayHost 가 기둥 높이를 재서 --bottom-slim-stack-height 로 적고 걷는다", () => {
    expect(host).toContain('root.style.setProperty("--bottom-slim-stack-height"');
    expect(host).toContain('root.style.removeProperty("--bottom-slim-stack-height")');
    expect(host).toContain("ref={bottomSlimRef}");
    expect(host).toContain("new ResizeObserver(publish)");
  });

  it("BottomIntelStack 이 스택 실제 윗변을 --bottom-intel-stack-top 으로 적는다", () => {
    expect(stack).toContain('root.style.setProperty("--bottom-intel-stack-top"');
    expect(stack).toContain('root.style.removeProperty("--bottom-intel-stack-top")');
  });
});
