import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * 사건 파일 안의 「매일 아침 브리핑 메일로 받기」가 지구본 화면을 떠나지 않는가.
 *
 * 예전에는 이 한 줄이 `<a href="/landing#email-signup">`라서, 수신함에서 연 보고서 창의
 * 링크를 누르면 보던 지구본을 벗어나 랜딩 페이지로 튕겨 나갔다. 이제는 그 자리에서
 * BriefingSignupDialog(z 900)를 띄운다 — 다만 화면 위에 뜨는지는 DOM 순서가 정한다.
 *
 * 컴포넌트를 실제로 렌더하지 않고 소스를 읽는다. 이 저장소의 UI 규칙 테스트(useDialog.test.ts)와
 * 같은 방식이다.
 */
const read = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

describe("사건 파일의 메일 신청", () => {
  const dossier = read("src/components/globe/ParchmentDossier.tsx");

  it("신청 창을 여는 손잡이(onOpenBriefingSignup)를 받는다", () => {
    expect(dossier).toContain("onOpenBriefingSignup?: () => void;");
  });

  it("손잡이가 있으면 링크 대신 그 자리에서 신청 창을 연다", () => {
    const start = dossier.indexOf("{onOpenBriefingSignup ? (");
    expect(start).toBeGreaterThan(0);
    const branch = dossier.slice(start, dossier.indexOf(") : (", start));
    expect(branch).toContain('type="button"');
    expect(branch).toContain("onClick={onOpenBriefingSignup}");
    expect(branch).not.toContain("/landing#email-signup");
  });

  it("손잡이가 없는 독립 경로에서만 랜딩의 신청 자리로 보낸다", () => {
    const start = dossier.indexOf("{onOpenBriefingSignup ? (");
    const fallback = dossier.slice(start);
    expect(fallback).toContain('href="/landing#email-signup"');
    // 실제로 나가는 문(href)은 폴백 한 곳뿐 — 지구본 안에서 나가는 문이 다시 늘지 않게
    expect(dossier.match(/href="\/landing#email-signup"/g)?.length).toBe(1);
  });

  it("속보 데스크가 그 손잡이를 사건 파일에 그대로 넘긴다", () => {
    const desk = read("src/components/globe/LiveFlashDesk.tsx");
    expect(desk).toContain("onOpenBriefingSignup={onOpenBriefingSignup}");
  });
});

describe("신청 창이 위쪽에서 잘리지 않는다", () => {
  const dialog = read("src/components/globe/BriefingSignupDialog.tsx");

  it("세로 가운데 정렬을 바깥 컨테이너에 두지 않는다 — 폼이 화면보다 길면 위가 잘린다", () => {
    const container = dialog.slice(
      dialog.indexOf("pointer-events-auto fixed inset-0"),
      dialog.indexOf("data-briefing-signup-dialog"),
    );
    expect(container).toContain("items-start");
    expect(container).not.toContain("sm:items-center");
  });

  it("짧을 때는 가운데, 길 때는 위에서부터 — 안쪽 래퍼가 my-auto로 남는 공간을 먹는다", () => {
    expect(dialog).toContain('className="relative my-auto w-full max-w-[36rem]"');
  });

  it("속보 수신함(panel 600)까지 덮는 최상단 레이어(toast)에 뜬다", () => {
    expect(dialog).toContain('zc("toast")');
    expect(dialog).not.toContain('zc("alert")');
  });

  it("속보 수신함보다 나중에 그려진다 — z가 같아도 겹치지 않게 순서까지 둔다", () => {
    const dashboard = (read("src/components/GlobeDashboard.tsx") + read("src/components/globe/DashboardMapOverlays.tsx"));
    const deskAt = dashboard.indexOf("<LiveFlashDesk");
    const dialogAt = dashboard.indexOf("<BriefingSignupDialog");
    expect(deskAt).toBeGreaterThan(0);
    expect(dialogAt).toBeGreaterThan(deskAt);
  });
});

describe("신청 창의 터미널 머리띠", () => {
  const dialog = read("src/components/globe/BriefingSignupDialog.tsx");

  it("맨 위에 CROSSCHECKGLOBE // MORNING BRIEF 다크 배지를 단다", () => {
    expect(dialog).toContain('data-briefing-signup-band');
    expect(dialog).toContain("bg-[#02040a]");
    expect(dialog).toContain(">CROSSCHECKGLOBE<");
    expect(dialog).toContain("MORNING BRIEF");
    expect(dialog).toContain("text-[#22d3ee]");
    expect(dialog).toContain("text-cv-warn");
  });
});
