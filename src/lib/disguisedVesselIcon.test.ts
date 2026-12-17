import { describe, expect, it } from "vitest";
import {
  DISGUISED_DECKHOUSE_FILL,
  DISGUISED_HULL_FILL,
  DISGUISED_HULL_PATH,
  DISGUISED_ICON_SIZE,
  DISGUISED_WARNING_STROKE,
  disguisedVesselIconSvg,
} from "@/lib/disguisedVesselIcon";

describe("disguisedVesselIconSvg", () => {
  it("어두운 헐 + 주황 경고 테두리 — 빈 외곽선이 아니다", () => {
    const svg = disguisedVesselIconSvg();
    expect(svg).toContain(`fill="${DISGUISED_HULL_FILL}"`);
    expect(svg).toContain(`stroke="${DISGUISED_WARNING_STROKE}"`);
    // 헐 자체는 채워진다 — 예전 tracker처럼 외곽선만 두지 않는다
    expect(svg).toMatch(/fill="#1e293b"[^>]*stroke="#f59e0b"/);
  });

  it("선미 거주구와 선수 점선 중앙선을 포함한다", () => {
    const svg = disguisedVesselIconSvg();
    expect(svg).toContain(`fill="${DISGUISED_DECKHOUSE_FILL}"`);
    expect(svg).toContain("stroke-dasharray=");
  });

  it("컨테이너 베이 15칸 중 가운데 열 세 칸만 주황 테두리로 찍는다", () => {
    const svg = disguisedVesselIconSvg();
    const paths = [...svg.matchAll(/<path\s+d="([^"]+)"[^>]*>/g)].map((m) => m[0]);
    const bays = paths.find((p) => p.includes('opacity="0.9"'))!;
    const cells = (bays.match(/M[\d.]+ [\d.]+ h/g) ?? []).length;
    expect(cells).toBe(12);
    const hidden = paths.find((p) => p.includes('stroke-width="0.6"') && p.includes(DISGUISED_WARNING_STROKE))!;
    expect((hidden.match(/M[\d.]+ [\d.]+ h/g) ?? []).length).toBe(3);
  });

  it("오각 화살이 아니라 俯視 상선 헐 경로를 쓴다", () => {
    const svg = disguisedVesselIconSvg();
    expect(svg).toContain(DISGUISED_HULL_PATH);
    // 뱃머리가 위(+Y) — 코 좌표가 다른 어떤 마커와도 겹치지 않는 자체 경로
    expect(svg).not.toContain("M16 1.4 L25.2 30");
  });

  it("요청한 크기로 그리고 기본은 30px", () => {
    expect(disguisedVesselIconSvg()).toContain(`width="${DISGUISED_ICON_SIZE.width}"`);
    expect(disguisedVesselIconSvg(22)).toContain('width="22"');
    expect(disguisedVesselIconSvg(22)).toContain('height="22"');
  });

  it("viewBox는 32×32 고정 — 회전해도 잘리지 않는다", () => {
    expect(disguisedVesselIconSvg(44)).toContain('viewBox="0 0 32 32"');
  });
});
