import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { VerdictUpgradeStamp, VerdictUpgradeStampView } from "@/components/globe/VerdictUpgradeStamp";
import type { VerdictUpgrade } from "@/lib/verdictUpgradeBurst";
import { emitVerdictUpgrades, subscribeVerdictUpgrades } from "@/lib/verdictUpgradeStore";

const base: VerdictUpgrade = {
  id: "n1",
  title: "Hormuz tanker struck",
  from: "likely",
  to: "confirmed",
  tier: "big",
  lat: 26.5,
  lng: 56.3,
  sinceMs: 192_000,
  at: 1,
};

describe("판정 승급 도장", () => {
  it("확인 승급은 도장·시간·한계 문구와 가장자리 번쩍임을 그린다", () => {
    const html = renderToStaticMarkup(createElement(VerdictUpgradeStampView, { upgrade: base, en: false, sparks: 14 }));
    expect(html).toContain("data-verdict-upgrade=\"confirmed\"");
    expect(html).toContain("유력 → <strong>확인</strong>");
    expect(html).toContain("올라온 지 3분 12초 만에");
    expect(html).toContain("보도가 사실이라는 뜻은 아닙니다");
    expect(html).toContain("cv-vup-edge");
    expect((html.match(/cv-vup-spark/g) ?? []).length).toBe(14);
    expect((html.match(/cv-vup-wave/g) ?? []).length).toBe(3);
  });

  it("유력 승급은 보통 크기이고 시간을 모르면 시간 줄을 빼며 영어도 같은 구조다", () => {
    const html = renderToStaticMarkup(
      createElement(VerdictUpgradeStampView, {
        upgrade: { ...base, from: "solo", to: "likely", tier: "up", sinceMs: null },
        en: true,
        sparks: 6,
      }),
    );
    expect(html).toContain("data-verdict-upgrade-tier=\"up\"");
    expect(html).not.toContain("cv-vup-edge");
    expect(html).not.toContain("after it was posted");
    expect(html).toContain("independent outlets");
    expect((html.match(/cv-vup-wave/g) ?? []).length).toBe(2);
  });

  it("승급이 없을 때는 아무것도 그리지 않는다", () => {
    expect(renderToStaticMarkup(createElement(VerdictUpgradeStamp, { en: false }))).toBe("");
  });

  it("저장소는 구독자에게만 전하고 한 구독자의 오류가 다른 구독자를 막지 않는다", () => {
    const got: string[] = [];
    const off1 = subscribeVerdictUpgrades(() => {
      throw new Error("boom");
    });
    const off2 = subscribeVerdictUpgrades((u) => got.push(u.id));
    emitVerdictUpgrades([base]);
    off1();
    off2();
    emitVerdictUpgrades([{ ...base, id: "n2" }]);
    expect(got).toEqual(["n1"]);
  });

  it("데스크·대시보드·지도에 연결돼 있고 모션 줄이기를 따른다", () => {
    const read = (p: string) => readFileSync(p, "utf8");
    expect(read("src/components/globe/LiveFlashDesk.tsx")).toContain("useVerdictUpgradeBursts(flips, sorted");
    expect((read("src/components/GlobeDashboard.tsx") + read("src/components/globe/DashboardWatchers.tsx"))).toContain("<VerdictUpgradeStamp");
    expect(read("src/components/MapGlobeView.tsx")).toContain("<VerdictUpgradeRings enabled={!ultraLite}");
    const css = read("src/app/globals.css");
    const reduced = css.slice(css.lastIndexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reduced).toContain(".cv-vup-spark");
    expect(reduced).toContain(".cv-vup-edge");
  });
});
