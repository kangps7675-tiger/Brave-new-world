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

  it("함교 블록과 점선 중앙선을 포함한다", () => {
    const svg = disguisedVesselIconSvg();
    expect(svg).toContain(`fill="${DISGUISED_DECKHOUSE_FILL}"`);
    expect(svg).toContain("stroke-dasharray=");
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
