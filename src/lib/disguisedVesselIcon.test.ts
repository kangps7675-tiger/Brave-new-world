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

  it("선미 거주구와 굴뚝을 포함한다", () => {
    const svg = disguisedVesselIconSvg();
    expect(svg).toContain(`fill="${DISGUISED_DECKHOUSE_FILL}"`);
    expect(svg).toContain('fill="#334155"');
  });

  it("컨테이너 18칸 중 가운데 열 두 칸에만 가는 주황 테두리를 두른다", () => {
    const svg = disguisedVesselIconSvg();
    const tones = ["#475569", "#52627a", "#3f4d63"];
    const cells = tones
      .map((t) => svg.match(new RegExp(`<path d="([^"]+)" fill="${t}"`))![1])
      .reduce((n, d) => n + (d.match(/M[\d.]+ [\d.]+ h/g) ?? []).length, 0);
    // 18칸 모두 그려진다(발사 셀도 겉으로는 보통 컨테이너와 같다)
    expect(cells).toBe(18);
    const outline = svg.match(/<path\s+d="([^"]+)"\s+fill="none"\s+stroke="#f59e0b"\s+stroke-width="0.45"/)!;
    expect((outline[1].match(/M[\d.]+ [\d.]+ h/g) ?? []).length).toBe(2);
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
