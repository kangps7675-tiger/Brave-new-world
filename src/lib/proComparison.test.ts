import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BETA_FUNNEL } from "@/lib/betaFunnel";
import { ANNUAL_REPORTS } from "@/data/annualReports";
import { OBSERVE_LEGEND_ITEMS } from "@/lib/observeLegend";
import {
  PRO_COMPARISON_BETA_NOTE,
  PRO_COMPARISON_DESK,
  PRO_COMPARISON_FREE_ROWS,
  PRO_COMPARISON_PAYMENT_STATUS,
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
 * FREE / PRO 2단 비교표 — 2026-12-27 필성 님 확정 임시 경계, 사실만 적는다.
 *  - 가격은 그대로: 첫 2개월 $29/월 → 이후 $49/월.
 *  - 결제(Polar.sh)는 아직 열리지 않았다 — 가짜 결제 버튼·링크 없이 「출시 준비 중 · Polar.sh 연동 대기」.
 *  - 베타 기간 중 먼저 열어 둔 Pro 기능(beta-open)과 아직 앱에 없는 예정 기능(planned)을 갈라 적는다.
 */
describe("FREE / PRO 2단 비교표 — 2026-12-27 임시 확정 경계, 사실만 적는다", () => {
  it("가격은 그대로 — 첫 2개월 $29/월 → 이후 $49/월", () => {
    expect(BETA_FUNNEL.earlyBirdPriceUsd).toBe(29);
    expect(BETA_FUNNEL.earlyBirdMonths).toBe(2);
    expect(BETA_FUNNEL.regularPriceUsd).toBe(49);
  });

  it("결제는 아직 열리지 않았다 — 「출시 준비 중 · Polar.sh 연동 대기」로 정직하게 적는다", () => {
    expect(PRO_COMPARISON_PAYMENT_STATUS.ko).toContain("출시 준비 중");
    expect(PRO_COMPARISON_PAYMENT_STATUS.ko).toContain("Polar.sh 연동 대기");
    expect(PRO_COMPARISON_PAYMENT_STATUS.ko).toContain("청구 없음");
    expect(PRO_COMPARISON_PAYMENT_STATUS.en).toContain("awaiting Polar.sh billing");
    expect(PRO_COMPARISON_PAYMENT_STATUS.en).toContain("no charge");
    // 가짜 체크아웃 주소를 만들지 않는다 — 비교표 모듈은 결제 링크를 들고 있지 않다
    const src = read("src/lib/proComparison.ts");
    expect(src).not.toMatch(/https?:\/\//);
  });

  it("FREE 5줄 + PRO 6줄, 무료 칸이 체크인 줄은 free 줄뿐이다", () => {
    expect(PRO_COMPARISON_ROWS.length).toBe(11);
    expect(PRO_COMPARISON_FREE_ROWS.length).toBe(5);
    expect(PRO_COMPARISON_PRO_ROWS.length).toBe(6);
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

  it("FREE 경계 — 1 키 인프라 지구본(11/11) · 공식 LIVE 방송 · 속보 헤드라인 · 원문 링크 · A4 브리프 3줄 요약", () => {
    const observe = byId("observe-globe");
    expect(observe.ko).toContain("1");
    expect(observe.ko).toContain("인프라");
    expect(observe.ko).toContain("11개 핵심 인프라");
    expect(observe.en).toContain("Infra");
    // 관측창 핵심 인프라 11개와 숫자가 같다
    expect(OBSERVE_LEGEND_ITEMS.length).toBe(11);
    expect(observe.ko).toContain(`${OBSERVE_LEGEND_ITEMS.length}/${OBSERVE_LEGEND_ITEMS.length}`);

    const liveTv = byId("live-tv");
    expect(liveTv.ko).toContain("LIVE");
    expect(liveTv.ko).toContain("방송");
    expect(liveTv.ko).toContain("스피커");
    expect(liveTv.ko).toContain("무료");
    expect(liveTv.ko).toContain("유료 잠금 없음");
    // 방송은 무료로 남고 Pro 로 잠그지 않는다
    expect(liveTv.freeKo).toBe("✓");
    expect(liveTv.proKo).toBe("✓");

    expect(byId("flash-headlines").ko).toContain("속보 헤드라인");
    expect(byId("source-links").ko).toContain("원문 링크");
    expect(byId("a4-brief").ko).toContain("A4");
    expect(byId("a4-brief").ko).toContain("3줄");
  });

  it("PRO 경계 — 3 키 풀스크린 시장 보드 · 교차확인 · 수렴 FLASH 즉시 알림 · A4 심층+PDF · 72h 타임라인 · 연례보고서", () => {
    const wall = byId("trader-wall");
    expect(wall.ko).toContain("3");
    expect(wall.ko).toContain("풀스크린 시장 보드");
    for (const piece of ["글로벌 8국 지수", "4분할 차트", "실시간 색 전환 히트맵", "자동 갱신", "관심종목"]) {
      expect(wall.ko, piece).toContain(piece);
    }
    // 무료에는 맛보기만 — 수동·제한 표기
    expect(wall.freeKo).toContain("맛보기");
    expect(wall.freeKo).toContain("수동");
    expect(wall.freeKo).toContain("제한");
    expect(wall.proKo).toBe("✓");

    const cross = byId("crosscheck");
    expect(cross.ko).toContain("교차확인");
    expect(cross.ko).toContain("FIRMS");
    expect(cross.ko).toContain("25km");
    expect(cross.ko).toContain("24h");

    const flash = byId("flash-alerts");
    expect(flash.ko).toContain("FLASH");
    expect(flash.ko).toContain("텔레그램");
    expect(flash.ko).toContain("메일");

    const deep = byId("a4-deep-report");
    expect(deep.ko).toContain("A4 심층 보고서");
    expect(deep.ko).toContain("PDF 다운로드");

    expect(byId("timeline-72h").ko).toContain("72h");
    expect(byId("timeline-72h").ko).toContain("타임라인 리플레이");

    const annual = byId("annual-report");
    expect(annual.ko).toContain("연례·기획보고서");
    expect(annual.ko).toContain(`${ANNUAL_REPORTS.length}종`);
    expect(ANNUAL_REPORTS.length).toBeGreaterThanOrEqual(6);
  });

  it("상태 분포 — beta-open 4 · planned 2, 잠금(gated) 줄은 없다", () => {
    expect(idsWithState("beta-open")).toEqual([
      "trader-wall",
      "a4-deep-report",
      "timeline-72h",
      "annual-report",
    ]);
    expect(idsWithState("planned")).toEqual(["crosscheck", "flash-alerts"]);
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

  it("베타 선공개·예정 줄의 근거 모듈에는 ProFeatureGate 잠금이 없다 — 먼저 열어 둔 기능이다", () => {
    for (const row of PRO_COMPARISON_PRO_ROWS) {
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
    expect(PRO_COMPARISON_PAYMENT_STATUS.en).not.toMatch(/[가-힣]/);
    expect(PRO_COMPARISON_BETA_NOTE.en).not.toMatch(/[가-힣]/);
    expect(PRO_COMPARISON_PLANNED_NOTE.en).not.toMatch(/[가-힣]/);
    expect(PRO_COMPARISON_PRO_HEADING.en).not.toMatch(/[가-힣]/);
    expect(PRO_COMPARISON_DESK.en).not.toMatch(/[가-힣]/);
  });
});
