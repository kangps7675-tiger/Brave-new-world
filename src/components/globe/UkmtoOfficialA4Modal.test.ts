import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { UkmtoOfficialA4Modal } from "./UkmtoOfficialA4Modal";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";

function incident(over: Partial<UkmtoIncidentPoint> = {}): UkmtoIncidentPoint {
  return {
    id: "sitecore-abc-123",
    incidentNumber: 248,
    incidentTypeName: "Attack",
    pinColour: "Red",
    lat: 12.6,
    lng: 43.4,
    region: "Gulf of Aden",
    place: "Southern Red Sea",
    vesselName: null,
    vesselType: "Tanker",
    detail:
      "A merchant vessel was attacked by a small craft 15NM southwest of the reported position. Vessel and crew are safe.",
    utcDateOfIncident: "2026-12-21T09:30:00Z",
    utcDateCreated: "2026-12-21T09:55:00Z",
    firstSeenAt: null,
    ingestedAt: "2026-12-21T10:05:00Z",
    ...over,
  };
}

function render(
  value: UkmtoIncidentPoint,
  lang: "ko" | "en" = "ko",
  onOpenDossier: () => void = () => {},
): string {
  return renderToStaticMarkup(
    createElement(UkmtoOfficialA4Modal, {
      incident: value,
      lang,
      onClose: () => {},
      onOpenDossier,
    }),
  );
}

describe("UKMTO 공식 공문 A4 모달", () => {
  it("공문 머리말에 UKMTO · 사건 번호 · 유형(피드 원문 값) · 발행/발생 UTC 를 찍는다", () => {
    const html = render(incident());
    expect(html).toContain("data-ukmto-official-a4");
    expect(html).toContain('data-ukmto-incident-id="sitecore-abc-123"');
    expect(html).toContain("UKMTO // 공식 해상 경보");
    expect(html).toContain("사건 No. 248");
    expect(html).toContain("유형: Attack");
    expect(html).toContain("발행: 2026-12-21 09:55 UTC");
    expect(html).toContain("발생: 2026-12-21 09:30 UTC");
  });

  it("제원 표: 해역 · 좌표 · 선박/상태 · 표식 · 기준 시각 · 출처", () => {
    const html = render(incident());
    expect(html).toContain('data-ukmto-a4-spec-row="area"');
    expect(html).toContain("홍해 남부");
    expect(html).toContain("12.6000, 43.4000");
    expect(html).toContain("미확인 · Tanker");
    expect(html).toContain("Tanker");
    expect(html).toContain("Red");
    expect(html).toContain("2026-12-21 10:05 UTC");
    expect(html).toContain("UKMTO (UK Royal Navy)");
  });

  it("원문 본문은 가공 없이 그대로 싣고, 한국어 번역 토글을 붙인다", () => {
    const detail =
      "A merchant vessel was attacked by a small craft 15NM southwest of the reported position.";
    const html = render(incident({ detail }));
    expect(html).toContain(`&gt;&gt; ${detail}`);
    expect(html).toContain("data-ukmto-a4-lang-toggle");
    expect(html).toContain("한국어 번역 보기");
  });

  it("없는 필드는 지어내지 않고 「미확인」으로 적는다", () => {
    const html = render(
      incident({
        incidentNumber: null,
        utcDateOfIncident: null,
        utcDateCreated: null,
        vesselName: null,
        vesselType: null,
        pinColour: null,
        detail: null,
        ingestedAt: null,
        firstSeenAt: null,
        lat: Number.NaN,
        lng: Number.NaN,
      }),
    );
    expect(html).toContain("사건 No. 미확인");
    expect(html).toContain("발행: 미확인");
    expect(html).toContain("발생: 미확인");
    expect(html).toContain("미확인 — 이 피드에 원문 본문이 담기지 않았습니다.");
    expect(html).toContain("미확인 — UKMTO는 선박명을 공개하지 않습니다");
    expect(html).not.toContain("data-ukmto-a4-lang-toggle");
    // 좌표 자리에도 숫자를 지어내지 않는다
    expect(html).toContain('data-ukmto-a4-spec-row="position"');
    expect(html).not.toContain("NaN");
  });

  it("원문 링크: 실제 http(s) URL 이 있을 때만 걸고, 없거나 javascript: 면 그리지 않는다", () => {
    const noUrl = render(incident());
    expect(noUrl).not.toContain("data-ukmto-a4-source-link");
    expect(noUrl).toContain("UKMTO 피드에 건별 원문 URL이 없어 외부 링크를 걸지 않았습니다.");

    const withUrl = render(
      incident({ url: "https://www.ukmto.org/advisory/248" } as Partial<UkmtoIncidentPoint>),
    );
    expect(withUrl).toContain('data-ukmto-a4-source-link');
    expect(withUrl).toContain('href="https://www.ukmto.org/advisory/248"');
    expect(withUrl).toContain('rel="noopener noreferrer"');
    expect(withUrl).toContain("UKMTO 원문 보기");

    const badUrl = render(
      incident({ url: "javascript:alert(1)" } as Partial<UkmtoIncidentPoint>),
    );
    expect(badUrl).not.toContain("data-ukmto-a4-source-link");
  });

  it("하단 「사건 파일(교차검증) 보기」 버튼과 닫기 버튼을 둔다", () => {
    const html = render(incident());
    expect(html).toContain("data-ukmto-a4-open-dossier");
    expect(html).toContain("사건 파일(교차검증) 보기");
    expect(html).toContain("data-ukmto-a4-close");
  });

  it("영어 화면에는 한국어가 남지 않는다", () => {
    const html = render(incident(), "en");
    expect(html).toContain("UKMTO // OFFICIAL MARITIME ALERT");
    expect(html).toContain("TYPE: Attack");
    expect(html).toContain("CASE FILE (CROSS-CHECK)");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("useDialog 접근성(포커스 트랩·Escape)과 aria-modal 을 쓴다", () => {
    const source = readFileSync(new URL("./UkmtoOfficialA4Modal.tsx", import.meta.url), "utf8");
    expect(source).toContain("useDialog");
    expect(source).toContain('aria-modal="true"');
    expect(source).toContain('role="dialog"');
    // OfficialRecordA4Modal 은 건드리지 않고 토큰만 재사용한다(가져다 쓰지 않는다)
    expect(source).not.toContain("from \"@/components/globe/OfficialRecordA4Modal\"");
  });
});
