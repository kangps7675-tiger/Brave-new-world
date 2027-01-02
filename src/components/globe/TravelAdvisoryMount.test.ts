import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * 배선 점검 — 여행경보 호스트/목록이 실제로 지구본 화면에 걸려 있는지,
 * 수렴 Flash 감시자가 브라우저 경보를 채점 서버로 보내지 않는지 원문으로 확인한다.
 */

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("여행경보·수렴 경보 배선", () => {
  it("GlobeDashboard 가 긴급 배너·A4 문서 창 호스트를 최상단에 건다", () => {
    const src = (read("../GlobeDashboard.tsx") + read("../globe/DashboardWatchers.tsx"));
    expect(src).toContain("TravelAdvisoryBeacon");
    expect(src).toContain("<TravelAdvisoryBeacon lang={labelLanguage} enabled />");
  });

  it("아래 유틸 줄(belowNav)에 조용한 여행경보 목록이 함께 선다", () => {
    const src = (read("../GlobeDashboard.tsx") + read("../globe/DashboardWatchers.tsx"));
    expect(src).toContain("TravelAdvisoryNoticeListLive");
    expect(src).toContain("<TravelAdvisoryNoticeListLive lang={labelLanguage} />");
    expect(src).toContain("<TraderWatchlistStrip lang={labelLanguage} variant=\"desktop\" news={liveDeskItems} />");
  });

  it("텍스트 수렴 Flash 감시자는 경보를 표시하고 채점 서버로 보내지 않는다", () => {
    const src = read("./TheaterConvergenceFlashWatcher.tsx");
    expect(src).toContain("emitTheaterConvergenceFlashes(snapshot, now);");
    expect(src).not.toContain("/api/convergence-accuracy");
    expect(src).not.toContain("reportTheaterConvergenceFlashes");
  });

  it("긴급 배너는 기존 속보 배너 속성(data-flash-banner)을 쓰지 않는다 — 배너 겹침 규칙과 분리", () => {
    const banner = read("./TravelAdvisoryUrgentBanner.tsx");
    const code = banner.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    // 주석(설명)에는 이름이 나오지만 실제 JSX 속성으로는 쓰지 않는다
    expect(code).not.toContain("data-flash-banner=");
    expect(code).not.toContain("data-flash-banner{");
    expect(code).toContain("data-travel-advisory-banner");
  });
});
