import { describe, expect, it } from "vitest";
import {
  SURFACE_COMBATANT_TACTICAL_BRIDGE_BAR,
  SURFACE_COMBATANT_TACTICAL_BRIDGE_CUTOUT,
  SURFACE_COMBATANT_TACTICAL_HEADING_LINE,
  SURFACE_COMBATANT_TACTICAL_HULL,
  SURFACE_COMBATANT_TACTICAL_PALETTE,
  SURFACE_COMBATANT_TACTICAL_SIZE,
} from "@/data/surfaceCombatantSilhouette";
import { surfaceCombatantTacticalIconSvg } from "@/lib/surfaceCombatantDeckIcon";

describe("surfaceCombatantTacticalIconSvg — B안 전술 화살표형", () => {
  it("기본은 승인 시안 그대로 36×36 박스·64×64 viewBox", () => {
    expect(SURFACE_COMBATANT_TACTICAL_SIZE).toEqual({ width: 36, height: 36 });
    const svg = surfaceCombatantTacticalIconSvg();
    expect(svg).toContain('width="36" height="36"');
    expect(svg).toContain('viewBox="0 0 64 64"');
  });

  it("크림슨 전술 링(지름 48)과 화살촉 헐·함교 컷아웃·함교 꺾쇠를 승인 시안 좌표 그대로 그린다", () => {
    const svg = surfaceCombatantTacticalIconSvg();
    expect(svg).toContain(
      `<circle cx="32" cy="32" r="24" fill="none" stroke="${SURFACE_COMBATANT_TACTICAL_PALETTE.ring}" stroke-width="2" opacity="0.96"/>`,
    );
    // 스틸 화살촉 헐은 같은 path를 두 번(마스크 채움 + 크림슨 외곽) 쓰고, 컷아웃은 마스크로 뚫는다
    expect(svg.split(SURFACE_COMBATANT_TACTICAL_HULL).length - 1).toBe(2);
    expect(svg).toContain(`fill="${SURFACE_COMBATANT_TACTICAL_PALETTE.hull}"`);
    expect(svg).toContain(SURFACE_COMBATANT_TACTICAL_BRIDGE_CUTOUT);
    expect(svg).toContain(SURFACE_COMBATANT_TACTICAL_BRIDGE_BAR);
  });

  it("침로선은 흰 선으로 선수 앞(위쪽)에 그린다", () => {
    const svg = surfaceCombatantTacticalIconSvg();
    const line = SURFACE_COMBATANT_TACTICAL_HEADING_LINE;
    expect(svg).toContain(
      `<line x1="${line.x1}" y1="${line.y1}" x2="${line.x2}" y2="${line.y2}" stroke="${SURFACE_COMBATANT_TACTICAL_PALETTE.headingLine}"`,
    );
  });

  it("침로를 모르면 headingLine:false로 침로선을 뺀다 — 없는 방향을 그리지 않는다", () => {
    const svg = surfaceCombatantTacticalIconSvg(SURFACE_COMBATANT_TACTICAL_SIZE, {
      headingLine: false,
    });
    expect(svg).not.toContain("<line ");
    expect(svg).not.toContain(SURFACE_COMBATANT_TACTICAL_PALETTE.headingLine);
    // 나머지(링·화살촉·컷아웃)는 그대로 남는다
    expect(svg).toContain(SURFACE_COMBATANT_TACTICAL_HULL);
    expect(svg).toContain(SURFACE_COMBATANT_TACTICAL_BRIDGE_CUTOUT);
  });

  it("인스턴스마다 마스크 id가 달라 같은 문서에 여러 장을 꽂아도 겹치지 않는다", () => {
    const a = surfaceCombatantTacticalIconSvg();
    const b = surfaceCombatantTacticalIconSvg();
    const maskOf = (svg: string) => /<mask id="([^"]+)"/.exec(svg)?.[1];
    const maskA = maskOf(a);
    const maskB = maskOf(b);
    expect(maskA).toBeTruthy();
    expect(maskB).toBeTruthy();
    expect(maskA).not.toBe(maskB);
    expect(a).toContain(`mask="url(#${maskA})"`);
    expect(b).toContain(`mask="url(#${maskB})"`);
  });

  it("강조색은 검증을 거친다 — 알 수 없는 문자열은 크림슨으로 떨어진다", () => {
    const svg = surfaceCombatantTacticalIconSvg(SURFACE_COMBATANT_TACTICAL_SIZE, {
      accentColor: '"><script>alert(1)</script>',
    });
    expect(svg).not.toContain("<script>");
    expect(svg).toContain(`stroke="${SURFACE_COMBATANT_TACTICAL_PALETTE.ring}"`);
  });

  it("정적 SVG 하나뿐 — 필터·블러·그림자·애니메이션이 없다(저사양 모드 안전)", () => {
    const svg = surfaceCombatantTacticalIconSvg();
    expect(svg).not.toMatch(/filter|drop-shadow|blur|animate|animation|<style/i);
  });

  it("요청한 크기로 그린다", () => {
    const svg = surfaceCombatantTacticalIconSvg({ width: 28, height: 28 });
    expect(svg).toContain('width="28" height="28"');
    expect(svg).toContain('viewBox="0 0 64 64"');
  });
});
