import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * UKMTO 피격 알림 「예」 → 피격 해역 비행·줌인 + UKMTO 공식 공문 A4 + 양피지 사건 파일 전환.
 * 훅 자체는 지도·DOM과 붙어 있어(node 환경) 판단 규칙은 lib/ukmtoAlertFocus.test.ts 가 보고,
 * 여기서는 배선이 끊기지 않았는지 소스로 확인한다(useOfficialA4AutoPopup.test.ts 와 같은 방식).
 */

function src(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

describe("UKMTO 알림 「예」 → 비행·줌인 + 공문 A4 배선", () => {
  it("acceptMaritimeOffer 는 UKMTO 를 기존 양피지 편지가 아니라 공문 A4 열기로 보낸다", () => {
    const hook = src("./useMaritimeAlertBriefs.ts");
    const acceptBlock = hook.slice(
      hook.indexOf("const acceptMaritimeOffer"),
      hook.indexOf("const closeUkmtoBriefing"),
    );
    expect(acceptBlock).toContain("openUkmtoAlertA4(payload.ukmto)");
    expect(acceptBlock).not.toContain("openUkmtoBrief(payload.ukmto)");
    // NAVAREA 동의 수락은 예전 그대로
    expect(acceptBlock).toContain("openNavareaBrief(payload.navarea)");
  });

  it("openUkmtoAlertA4 는 planUkmtoAlertOpen → flyThenOpen(zoomIn) → 공문 A4 상태", () => {
    const hook = src("./useMaritimeAlertBriefs.ts");
    const fn = hook.slice(
      hook.indexOf("const openUkmtoAlertA4"),
      hook.indexOf("const openNavareaBrief"),
    );
    expect(fn).toContain("planUkmtoAlertOpen(");
    expect(fn).toContain("reducedMotion: prefersReducedMotion()");
    expect(fn).toContain("liteMode");
    expect(fn).toContain("zoomIn: plan.zoomIn");
    expect(fn).toContain("open: show");
    expect(fn).toContain("setUkmtoA4Incident(incident)");
    // 모션 줄이기·초경량은 즉시 이동(jump) — flyTo duration 0
    expect(fn).toContain("flyTo(plan.lat, plan.lng, plan.altitude, plan.durationMs");
    // 좌표 없음(0,0·NaN)이면 날리지 않고 공문만
    expect(fn).toMatch(/plan\.kind === "open-only"[\s\S]{0,120}show\(\);\s*return;/);
  });

  it("UKMTO 피드 · 해칭 클릭(openUkmtoBrief)은 좌표가 없으면 (0,0)으로 날리지 않고 양피지만 연다", () => {
    const hook = src("./useMaritimeAlertBriefs.ts");
    const fn = hook.slice(
      hook.indexOf("const openUkmtoBrief = useCallback"),
      hook.indexOf("const openUkmtoAlertA4"),
    );
    expect(fn).toContain("if (!isValidUkmtoAlertCoords(incident.lat, incident.lng))");
    expect(fn).toMatch(/if \(!isValidUkmtoAlertCoords\([\s\S]{0,160}show\(\);\s*return;/);
  });

  it("공문 A4 가 열려 있는 동안 다음 해상 경보 제안이 겹쳐 뜨지 않는다", () => {
    const hook = src("./useMaritimeAlertBriefs.ts");
    expect(hook).toMatch(/const busy = Boolean\([\s\S]{0,200}ukmtoA4Incident/);
    expect(hook).toMatch(/return \{[\s\S]{0,200}ukmtoA4Incident/);
    expect(hook).toContain("closeUkmtoA4");
  });
});

describe("GlobeDashboard 배선 — 비행·줌인과 사건 파일(교차검증) 전환", () => {
  it("알림 수락 훅에 초경량 모드를 넘기고, A4 모달을 지구본 화면에 마운트한다", () => {
    const page = ((src("../../GlobeDashboard.tsx") + src("../../globe/DashboardMapOverlays.tsx")) + src("../../globe/DashboardWatchers.tsx"));
    expect(page).toContain("liteMode: ultraLite,");
    expect(page).toContain("<UkmtoOfficialA4Modal");
    expect(page).toContain("onOpenDossier={() => openUkmtoDossier(ukmtoA4Incident)}");
    expect(page).toContain("onClose={closeUkmtoA4}");
  });

  it("「사건 파일(교차검증) 보기」는 A4 를 닫고 그 UKMTO 사건의 ParchmentDossier 로 연다", () => {
    const page = ((src("../../GlobeDashboard.tsx") + src("../../globe/DashboardMapOverlays.tsx")) + src("../../globe/DashboardWatchers.tsx"));
    const fn = page.slice(
      page.indexOf("const openUkmtoDossier"),
      page.indexOf("const openAlertDossier"),
    );
    expect(fn).toContain("closeUkmtoA4();");
    // 그 사건의 속보 항목 — id 가 ukmto:<id> 인 기존 사건 파일 항목
    expect(fn).toContain("stackItemFromUkmto(incident");
    expect(fn).toContain("liveDeskItems.find((x) => x.id === built.id)");
    expect(fn).toContain("if (!existing) setPinnedDeskItem(built);");
    // 지도는 이미 착지해 있으므로 다시 날지 않고 바로 사건 파일을 연다
    expect(fn).toContain("revealDeskItem(targetId)");
    expect(fn).not.toContain("flyThenOpen(");
    // LiveFlashDesk 가 그 사건을 ParchmentDossier 로 그린다
    expect(page).toMatch(/<LiveFlashDesk[\s\S]{0,700}items=\{deskItems\}[\s\S]{0,400}selectedId=\{deskOpenId\}/);
  });

  it("건드리면 안 되는 파일은 그대로 — OfficialRecordA4Modal 은 새 모달과 별개다", () => {
    const modal = src("../UkmtoOfficialA4Modal.tsx");
    expect(modal).not.toContain("from \"@/components/globe/OfficialRecordA4Modal\"");
    expect(modal).toContain("from \"@/hooks/useDialog\"");
  });
});

describe("시그널 데스크 UKMTO 항목 → 비행·줌인 + 공문 A4 배선", () => {
  it("시그널 데스크에 공문 A4 핸들러를 넘긴다", () => {
    const page = ((src("../../GlobeDashboard.tsx") + src("../../globe/DashboardMapOverlays.tsx")) + src("../../globe/DashboardWatchers.tsx"));
    expect(page).toContain("onOpenUkmtoAlertA4={openUkmtoAlertA4}");
  });

  it("selectDeskItem 은 ukmto:<id> 원본을 찾으면 공문 A4 로, 없으면 기존 ParchmentDossier 로 보낸다", () => {
    const page = ((src("../../GlobeDashboard.tsx") + src("../../globe/DashboardMapOverlays.tsx")) + src("../../globe/DashboardWatchers.tsx"));
    const fn = page.slice(
      page.indexOf("const selectDeskItem = useCallback"),
      page.indexOf("const openIndexEntry"),
    );
    expect(fn).toContain("findUkmtoIncidentForDeskItemId(id, ukmtoIncidents)");
    expect(fn).toContain("openUkmtoAlertA4(ukmtoHit)");
    // 매칭이 없으면 기존 양피지 사건 파일 경로로 내려간다
    expect(fn).toContain("const picked = deskItems.find((x) => x.id === id)");
    expect(fn).toContain("revealDeskItem(id)");
  });

  it("시그널 서랍 UKMTO 행 클릭은 공문 A4 핸들러를 먼저 넘긴다", () => {
    // 2026-12-26: UKMTO 목록은 우측 속보 창에서 하단 시그널 서랍으로 옮겼다
    const desk = src("../desk/SignalDrawerSections.tsx");
    expect(desk).toContain("onOpenUkmtoAlertA4,");
    expect(desk).toContain("openUkmtoDeskRow(row, { onOpenUkmtoAlertA4, onOpenUkmtoBrief, onFlyToCoords })");
  });
});
