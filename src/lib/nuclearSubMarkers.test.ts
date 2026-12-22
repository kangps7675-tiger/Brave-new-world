import { describe, expect, it } from "vitest";
import {
  NUCLEAR_SUB_DISCLAIMER_KO,
  NUCLEAR_SUB_PALETTES,
} from "@/data/nuclearSubs";
import { nuclearSubExposure, type NuclearSubRecord, type NuclearSubWatchItem } from "@/lib/nuclearSubWatch";
import {
  NUCLEAR_SUB_MARKER_HEIGHT,
  NUCLEAR_SUB_MARKER_WIDTH,
  nuclearSubMarkerHtml,
} from "@/lib/nuclearSubMarkers";

const NOW = Date.parse("2026-12-22T10:00:00.000Z");
const HOUR = 3_600_000;

function watchItem(over: Partial<NuclearSubRecord> = {}, ageHours = 6): NuclearSubWatchItem {
  const confirmedAt = new Date(NOW - ageHours * HOUR).toISOString();
  const base: NuclearSubRecord = {
    id: "item-1",
    country: "US",
    classKo: "오하이오급 SSBN",
    classEn: "Ohio-class SSBN",
    hullName: "USS Kentucky (SSBN-737)",
    eventKind: "port-visit",
    placeId: "busan",
    placeNameKo: "부산 해군기지",
    placeNameEn: "Busan Naval Base",
    lat: 35.104,
    lng: 129.041,
    confirmedAt,
    sourceUrl: "https://www.usfk.mil/example-kentucky",
    sourceNameKo: "미국 한국군사령부(USFK)",
    sourceNameEn: "U.S. Forces Korea",
    basis: "official",
    evidenceKo: "USS Kentucky가 부산에 입항했다.",
    evidenceEn: "USS Kentucky arrived in Busan.",
    ...over,
  };
  return { ...base, exposure: nuclearSubExposure(base.confirmedAt, NOW)! };
}

describe("3대 핵잠 마커 HTML — 옆모습 v2 · 3대국 팔레트 · 필수 문구", () => {
  it("미국 마커는 스틸 블루 팔레트와 실시간 위치 아님 문구, 출처 URL을 싣는다", () => {
    const html = nuclearSubMarkerHtml(watchItem(), "ko");
    const p = NUCLEAR_SUB_PALETTES.US;
    expect(p.fill).toBe("#1d3f5e");
    expect(p.stroke).toBe("#4e83b3");
    expect(html).toContain(`fill="${p.fill}"`);
    expect(html).toContain(`stroke="${p.stroke}"`);
    expect(html).toContain('viewBox="0 0 100 26"');
    expect(html).toContain(`width="${NUCLEAR_SUB_MARKER_WIDTH}"`);
    expect(html).toContain(`height="${NUCLEAR_SUB_MARKER_HEIGHT}"`);
    // 호버 카드·클릭 상세 필수 문구
    expect(html).toContain(NUCLEAR_SUB_DISCLAIMER_KO);
    expect(html).toContain("실시간 잠항 위치 아님");
    expect(html).toContain("만료까지 남은 시간");
    expect(html).toContain("남음");
    // 출처 URL 원문
    expect(html).toContain("https://www.usfk.mil/example-kentucky");
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    // 확인 내용
    expect(html).toContain("USS Kentucky (SSBN-737)");
    expect(html).toContain("공식 기항");
    expect(html).toContain("부산 해군기지");
  });

  it("중국은 칠흑 블랙, 러시아는 다크 버건디 팔레트다", () => {
    const cn = NUCLEAR_SUB_PALETTES.CN;
    const ru = NUCLEAR_SUB_PALETTES.RU;
    expect(cn.fill).toBe("#09090b");
    expect(cn.stroke).toBe("#64748b");
    expect(ru.fill).toBe("#6b111c");
    expect(ru.stroke).toBe("#b53342");

    const cnHtml = nuclearSubMarkerHtml(
      watchItem({
        id: "cn-1",
        country: "CN",
        hullName: undefined,
        classKo: "094형(진급) SSBN",
        classEn: "Type 094 (Jin-class) SSBN",
        eventKind: "strait-transit",
        placeId: "taiwan-strait",
        placeNameKo: "대만해협",
        placeNameEn: "Taiwan Strait",
        lat: 24.0,
        lng: 118.37,
        sourceUrl: "https://www.cna.com.tw/news/aipl/202406190082.aspx",
        sourceNameKo: "대만 중앙통신사(CNA)",
        sourceNameEn: "Taiwan CNA",
        basis: "reported",
      }),
      "ko",
    );
    expect(cnHtml).toContain(`fill="${cn.fill}"`);
    expect(cnHtml).toContain(`stroke="${cn.stroke}"`);
    expect(cnHtml).toContain("중국 094형(진급) SSBN");
    expect(cnHtml).toContain("해협 부상 통과");
    expect(cnHtml).toContain("대만해협");

    const ruHtml = nuclearSubMarkerHtml(
      watchItem({
        id: "ru-1",
        country: "RU",
        hullName: undefined,
        classKo: "보레이급 SSBN",
        classEn: "Borei-class SSBN",
        eventKind: "strait-transit",
        placeId: "la-perouse-strait",
        placeNameKo: "라페루즈 해협(소야 해협)",
        placeNameEn: "La Perouse Strait (Soya Strait)",
        lat: 45.72,
        lng: 142.15,
        sourceUrl: "https://www.mod.go.jp/js/pdf/2025/p20250926_05e.pdf",
        sourceNameKo: "일본 방위성 통합막료감부 발표",
        sourceNameEn: "Japan Joint Staff Office release",
      }),
      "en",
    );
    expect(ruHtml).toContain(`fill="${ru.fill}"`);
    expect(ruHtml).toContain(`stroke="${ru.stroke}"`);
    expect(ruHtml).toContain("Official public confirmation only · not a live submerged position");
    expect(ruHtml).toContain("Time left");
    expect(ruHtml).toContain("Borei-class SSBN");
  });

  it("0~48시간 마커는 실선 링 · opacity 1, 48~72시간은 점선 링 · opacity 감소", () => {
    const full = nuclearSubMarkerHtml(watchItem({}, 10), "ko");
    expect(full).toContain("border:1px solid");
    expect(full).toContain("opacity:1.00");
    expect(full).toContain('data-phase="full"');

    const fading = nuclearSubMarkerHtml(watchItem({}, 60), "ko");
    expect(fading).toContain("border:1px dashed");
    expect(fading).toContain('data-phase="fading"');
    // opacity가 1.00이 아니다
    expect(fading).not.toContain("opacity:1.00");
    const opacityMatch = fading.match(/class="nuclear-sub-btn" style="opacity:([\d.]+)"/);
    expect(opacityMatch).not.toBeNull();
    expect(Number(opacityMatch![1])).toBeLessThan(0.8);
    expect(Number(opacityMatch![1])).toBeGreaterThanOrEqual(0.38);
  });

  it("72시간이 지난 항목은 collect에서 visible이 0 — 가짜 위치를 그리지 않는다", () => {
    const expired = watchItem({}, 80);
    expect(expired.exposure.phase).toBe("expired");
    expect(expired.exposure.opacity).toBe(0);
  });

  it("마커 문구의 HTML 특수문자를 이스케이프한다", () => {
    const html = nuclearSubMarkerHtml(
      watchItem({
        hullName: 'USS <script>alert("x")</script>',
        evidenceKo: "A & B < C",
      }),
      "ko",
    );
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("A &amp; B &lt; C");
  });
});
