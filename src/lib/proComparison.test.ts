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
  PRO_COMPARISON_FREE_ROWS,
  PRO_COMPARISON_PRO_HEADING,
  PRO_COMPARISON_PRO_ROWS,
  PRO_COMPARISON_ROWS,
  PRO_COMPARISON_SOURCES,
} from "@/lib/proComparison";

const root = process.cwd();
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const byId = (id: string) => PRO_COMPARISON_ROWS.find((row) => row.id === id)!;

describe("무료 vs 베타 Pro 비교표 — 사실만 적는다", () => {
  it("가격은 그대로 — 첫 2개월 $29/월 → 이후 $49/월", () => {
    expect(BETA_FUNNEL.earlyBirdPriceUsd).toBe(29);
    expect(BETA_FUNNEL.earlyBirdMonths).toBe(2);
    expect(BETA_FUNNEL.regularPriceUsd).toBe(49);
  });

  it("무료 3줄 + 베타 Pro 7줄, 무료 칸이 체크인 줄은 무료 줄뿐이다", () => {
    expect(PRO_COMPARISON_ROWS.length).toBe(10);
    expect(PRO_COMPARISON_FREE_ROWS.length).toBe(3);
    expect(PRO_COMPARISON_PRO_ROWS.length).toBe(7);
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

  it("모든 줄에 근거 모듈이 저장소에 실제로 있다", () => {
    expect(Object.keys(PRO_COMPARISON_SOURCES).sort()).toEqual(
      PRO_COMPARISON_ROWS.map((row) => row.id).sort(),
    );
    for (const row of PRO_COMPARISON_ROWS) {
      const sources = PRO_COMPARISON_SOURCES[row.id];
      expect(sources.length).toBeGreaterThan(0);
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

  it("지금 잠긴 줄은 ProFeatureGate 가 붙은 두 곳뿐이고, 베타 선공개 4줄에는 그 게이트가 없다", () => {
    const gated = PRO_COMPARISON_PRO_ROWS.filter((row) => row.state === "gated").map((row) => row.id);
    expect(gated).toEqual(["liquidity-cot", "macro-regime"]);
    expect(read("src/components/globe/macro/LiquidityCotStrip.tsx")).toContain('feature="liquidity-cot"');
    expect(read("src/components/globe/macro/MacroDeskStrip.tsx")).toContain("feature={`macro-desk-${indicator.id}`}");
    expect(read("src/components/globe/ConditionalAlertsPanel.tsx")).toContain("FREE_RULE_LIMIT");

    const betaOpen = PRO_COMPARISON_PRO_ROWS.filter((row) => row.state === "beta-open");
    expect(betaOpen.map((row) => row.id)).toEqual([
      "flashpoint-radar",
      "adsb-ais",
      "sec-form4",
      "deep-report-accuracy",
    ]);
    for (const row of betaOpen) {
      for (const rel of PRO_COMPARISON_SOURCES[row.id]) {
        expect(read(rel)).not.toContain("ProFeatureGate");
      }
    }
  });

  it("각주는 베타 기간 중 먼저 열어 둔 기능과 정식 전환 시 잠금을 두 언어로 밝힌다", () => {
    expect(PRO_COMPARISON_BETA_NOTE.ko).toContain("베타 기간 중 먼저 열어 둔 Pro 기능");
    expect(PRO_COMPARISON_BETA_NOTE.ko).toContain("Polar.sh 결제가 열리면 Pro 전용으로 잠깁니다");
    expect(PRO_COMPARISON_BETA_NOTE.en).toContain("opened early during the beta");
    expect(PRO_COMPARISON_BETA_NOTE.en).toContain("lock to Pro when Polar.sh billing opens");
    expect(PRO_COMPARISON_PRO_HEADING.ko).toBe("베타 Pro에서 열리는 것");
    expect(PRO_COMPARISON_PRO_HEADING.en).toBe("Unlocked on Beta Pro");
  });

  it("영어 문구에는 한글이 없다", () => {
    for (const row of PRO_COMPARISON_ROWS) {
      expect(row.en).not.toMatch(/[가-힣]/);
      expect(row.freeEn).not.toMatch(/[가-힣]/);
      expect(row.proEn).not.toMatch(/[가-힣]/);
    }
    expect(PRO_COMPARISON_BETA_NOTE.en).not.toMatch(/[가-힣]/);
    expect(PRO_COMPARISON_PRO_HEADING.en).not.toMatch(/[가-힣]/);
  });
});
