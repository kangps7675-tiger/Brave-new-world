import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BETA_FUNNEL } from "@/lib/betaFunnel";
import { COT_CONTRACTS } from "@/lib/cftcCot";
import { FREE_RULE_LIMIT } from "@/lib/conditionalAlertRules";
import { PRECONFLICT_AXIS_COUNT, PRECONFLICT_FLASHPOINTS } from "@/lib/preConflictConvergence";
import { SEC_FORM4_WINDOW_DAYS } from "@/lib/secForm4";
import {
  PRO_COMPARISON_BETA_NOTE,
  PRO_COMPARISON_DESK,
  PRO_COMPARISON_FREE_ROWS,
  PRO_COMPARISON_PLANNED_NOTE,
  PRO_COMPARISON_PRO_HEADING,
  PRO_COMPARISON_PRO_ROWS,
  PRO_COMPARISON_ROWS,
  PRO_COMPARISON_SOURCES,
} from "@/lib/proComparison";

const root = process.cwd();
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const byId = (id: string) => PRO_COMPARISON_ROWS.find((row) => row.id === id)!;
const idsWithState = (state: string) =>
  PRO_COMPARISON_PRO_ROWS.filter((row) => row.state === state).map((row) => row.id);

/**
 * FREE / PRO 2단 비교표(다니엘 기준) — 사실만 적는다.
 *  - 가격은 그대로: 첫 2개월 $29/월 → 이후 $49/월.
 *  - 지금 실제로 잠긴 줄(gated · limited)과 베타 기간 중 먼저 열어 둔 줄(beta-open),
 *    아직 앱에 없는 예정 줄(planned)을 상태로 갈라 적는다.
 *  - 예정 줄을 "유료 잠금 완료"처럼 적지 않는다.
 */
describe("FREE / PRO 2단 비교표 — 다니엘 기준, 사실만 적는다", () => {
  it("가격은 그대로 — 첫 2개월 $29/월 → 이후 $49/월", () => {
    expect(BETA_FUNNEL.earlyBirdPriceUsd).toBe(29);
    expect(BETA_FUNNEL.earlyBirdMonths).toBe(2);
    expect(BETA_FUNNEL.regularPriceUsd).toBe(49);
  });

  it("FREE 5줄 + PRO 17줄, 무료 칸이 체크인 줄은 free 줄뿐이다", () => {
    expect(PRO_COMPARISON_ROWS.length).toBe(22);
    expect(PRO_COMPARISON_FREE_ROWS.length).toBe(5);
    expect(PRO_COMPARISON_PRO_ROWS.length).toBe(17);
    expect(PRO_COMPARISON_ROWS).toEqual([...PRO_COMPARISON_FREE_ROWS, ...PRO_COMPARISON_PRO_ROWS]);
    for (const row of PRO_COMPARISON_FREE_ROWS) {
      expect(row.state).toBe("free");
      expect(row.freeKo).toBe("✓");
      expect(row.freeEn).toBe("✓");
      expect(row.proKo).toBe("✓");
    }
    for (const row of PRO_COMPARISON_PRO_ROWS) {
      expect(row.state).not.toBe("free");
      expect(row.freeKo).not.toBe("✓");
      expect(row.freeEn).not.toBe("✓");
      expect(row.proKo).not.toBe("—");
    }
  });

  it("FREE 경계 — 1 관측 지구본 · 기본 속보/수렴 배너 · 원문 링크 · 1줄 요약이 무료 줄에 있다", () => {
    expect(byId("observe-globe").ko).toContain("1 관측");
    expect(byId("observe-globe").en).toContain("1 Observe");
    expect(byId("feed-banners").ko).toContain("속보");
    expect(byId("feed-banners").ko).toContain("수렴 배너");
    expect(byId("feed-banners").ko).toContain("1줄 요약");
    expect(byId("source-links").ko).toContain("원문 링크");
    expect(byId("source-links").en).toContain("Source links");
  });

  it("PRO 경계 — 트레이더 상황판 · Nx 기준선 · 급유기 궤적 · A4 · 72h · 브리프 카드가 PRO 줄에 있다", () => {
    expect(byId("trader-board").ko).toContain("3 트레이더 상황판");
    expect(byId("trader-board").en).toContain("3 Trader");
    expect(byId("baseline-nx").ko).toContain("Nx");
    expect(byId("tanker-trails").ko).toContain("급유기 보라색 궤적");
    expect(byId("racetrack-airspace").ko).toContain("레이스트랙");
    expect(byId("racetrack-airspace").ko).toContain("공역 텅 빔");
    expect(byId("dark-ais-bgp").ko).toContain("AIS 끄기");
    expect(byId("dark-ais-bgp").ko).toContain("BGP 선행 신호");
    expect(byId("bell-alerts").ko).toContain("Level 4 철수");
    expect(byId("bell-alerts").ko).toContain("3축 수렴");
    expect(byId("a4-fulltext").ko).toContain("A4 전문 읽기");
    expect(byId("a4-pdf-citations").ko).toContain("PDF 다운로드");
    expect(byId("a4-pdf-citations").ko).toContain("본문 인용 자료");
    expect(byId("timeline-72h").ko).toContain("72h 타임스크러버");
    expect(byId("brief-card").ko).toContain("16:9 브리프 카드");
    expect(byId("brief-card").freeKo).toContain("워터마크 포함");
    expect(byId("brief-card").proKo).toContain("워터마크 없음");
    // 무료·PRO 줄 어디에도 없는 기능을 PRO 칸 체크로 적지 않는다 — 예정 줄은 노트로 밝힌다
    for (const planned of PRO_COMPARISON_PRO_ROWS.filter((row) => row.state === "planned")) {
      expect(PRO_COMPARISON_PLANNED_NOTE.ko).toContain("아직 앱에 없는 예정");
      expect(planned.proEn.length).toBeGreaterThan(0);
    }
  });

  it("상태 분포 — gated 2 · limited 1 · beta-open 10 · planned 4", () => {
    expect(idsWithState("gated")).toEqual(["liquidity-cot", "macro-regime"]);
    expect(idsWithState("limited")).toEqual(["conditional-alerts"]);
    expect(idsWithState("beta-open")).toEqual([
      "trader-board",
      "baseline-nx",
      "tanker-trails",
      "dark-ais-bgp",
      "a4-fulltext",
      "brief-card",
      "flashpoint-radar",
      "adsb-ais",
      "sec-form4",
      "deep-report-accuracy",
    ]);
    expect(idsWithState("planned")).toEqual([
      "racetrack-airspace",
      "bell-alerts",
      "a4-pdf-citations",
      "timeline-72h",
    ]);
  });

  it("모든 줄에 근거 모듈이 있고, 저장소에 실제로 있다 — 잠금·공개 줄은 최소 한 개", () => {
    expect(Object.keys(PRO_COMPARISON_SOURCES).sort()).toEqual(
      PRO_COMPARISON_ROWS.map((row) => row.id).sort(),
    );
    for (const row of PRO_COMPARISON_ROWS) {
      const sources = PRO_COMPARISON_SOURCES[row.id];
      if (row.state !== "planned") expect(sources.length, row.id).toBeGreaterThan(0);
      for (const rel of sources) {
        expect(existsSync(join(root, rel)), rel).toBe(true);
      }
    }
  });

  it("숫자는 코드 상수와 같다 — 화약고 21곳 · 6축 · COT 6개 시장 · Form 4 90일 · 무료 규칙 2개", () => {
    expect(PRECONFLICT_FLASHPOINTS.length).toBe(21);
    expect(PRECONFLICT_AXIS_COUNT).toBe(6);
    const radar = byId("flashpoint-radar");
    expect(radar.ko).toContain(`${PRECONFLICT_AXIS_COUNT}축`);
    expect(radar.ko).toContain(`${PRECONFLICT_FLASHPOINTS.length}곳`);
    expect(radar.en).toContain(`${PRECONFLICT_AXIS_COUNT} axes`);
    expect(radar.en).toContain(`${PRECONFLICT_FLASHPOINTS.length} latent flashpoints`);

    expect(COT_CONTRACTS.length).toBe(6);
    expect(byId("liquidity-cot").ko).toContain(`COT ${COT_CONTRACTS.length}개 시장`);
    expect(byId("liquidity-cot").en).toContain(`COT for ${COT_CONTRACTS.length} markets`);

    expect(SEC_FORM4_WINDOW_DAYS).toBe(90);
    expect(byId("sec-form4").ko).toContain(`${SEC_FORM4_WINDOW_DAYS}일`);
    expect(byId("sec-form4").en).toContain(`${SEC_FORM4_WINDOW_DAYS}-day`);

    expect(FREE_RULE_LIMIT).toBe(2);
    expect(byId("conditional-alerts").freeKo).toBe(`${FREE_RULE_LIMIT}개`);
    expect(byId("conditional-alerts").freeEn).toBe(String(FREE_RULE_LIMIT));
    expect(byId("conditional-alerts").state).toBe("limited");
  });

  it("지금 잠긴 줄은 ProFeatureGate 가 붙은 두 곳뿐이고, 베타 선공개 9줄에는 직접 게이트가 없다", () => {
    expect(read("src/components/globe/macro/LiquidityCotStrip.tsx")).toContain('feature="liquidity-cot"');
    expect(read("src/components/globe/macro/MacroDeskStrip.tsx")).toContain("feature={`macro-desk-${indicator.id}`}");
    expect(read("src/components/globe/ConditionalAlertsPanel.tsx")).toContain("FREE_RULE_LIMIT");

    for (const row of PRO_COMPARISON_PRO_ROWS.filter((r) => r.state === "beta-open" || r.state === "planned")) {
      for (const rel of PRO_COMPARISON_SOURCES[row.id]) {
        expect(read(rel), `${row.id}: ${rel}`).not.toContain("ProFeatureGate");
      }
    }
  });

  it("각주는 † 베타 선공개 · ◇ 예정 · 정식 출시 때 Pro 전환을 두 언어로 밝힌다", () => {
    expect(PRO_COMPARISON_BETA_NOTE.ko).toContain("베타 기간 중 먼저 열어 둔 Pro 기능");
    expect(PRO_COMPARISON_BETA_NOTE.ko).toContain("Polar.sh 결제가 열리면 Pro 전용으로 잠깁니다");
    expect(PRO_COMPARISON_BETA_NOTE.en).toContain("opened early during the beta");
    expect(PRO_COMPARISON_BETA_NOTE.en).toContain("lock to Pro when Polar.sh billing opens");

    expect(PRO_COMPARISON_PLANNED_NOTE.ko).toContain("아직 앱에 없는 예정 기능");
    expect(PRO_COMPARISON_PLANNED_NOTE.ko).toContain("베타 기간 중 무료로 공개");
    expect(PRO_COMPARISON_PLANNED_NOTE.ko).toContain("정식 출시 때 Pro 전용으로 전환");
    expect(PRO_COMPARISON_PLANNED_NOTE.en).toContain("planned features not in the app yet");
    expect(PRO_COMPARISON_PLANNED_NOTE.en).toContain("open free during the beta");
    expect(PRO_COMPARISON_PLANNED_NOTE.en).toContain("move to Pro at general release");

    expect(PRO_COMPARISON_PRO_HEADING.ko).toBe("PRO에서 열리는 것");
    expect(PRO_COMPARISON_PRO_HEADING.en).toBe("Unlocked on Pro");
  });

  it("DESK 는 문의만 받는다 — 월 $199~, 결제창 없음, 연락처는 공개 문의 주소", () => {
    expect(PRO_COMPARISON_DESK.ko).toContain("$199");
    expect(PRO_COMPARISON_DESK.ko).toContain("문의만");
    expect(PRO_COMPARISON_DESK.en).toContain("$199");
    expect(PRO_COMPARISON_DESK.en).toContain("inquiries only");
    expect(PRO_COMPARISON_DESK.contactEmail).toBe("contact@crosscheckglobe.com");
  });

  it("영어 문구에는 한글이 없다", () => {
    for (const row of PRO_COMPARISON_ROWS) {
      expect(row.en).not.toMatch(/[가-힣]/);
      expect(row.freeEn).not.toMatch(/[가-힣]/);
      expect(row.proEn).not.toMatch(/[가-힣]/);
    }
    expect(PRO_COMPARISON_BETA_NOTE.en).not.toMatch(/[가-힣]/);
    expect(PRO_COMPARISON_PLANNED_NOTE.en).not.toMatch(/[가-힣]/);
    expect(PRO_COMPARISON_PRO_HEADING.en).not.toMatch(/[가-힣]/);
    expect(PRO_COMPARISON_DESK.en).not.toMatch(/[가-힣]/);
  });
});
