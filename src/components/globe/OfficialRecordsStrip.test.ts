import { createElement } from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OfficialRecordsStrip } from "./OfficialRecordsStrip";

describe("공식 원문 A4 진입점", () => {
  it("받은 문서가 없으면 빈 줄도 그리지 않는다", () => {
    expect(renderToStaticMarkup(createElement(OfficialRecordsStrip, { en: false }))).toBe("");
    expect(renderToStaticMarkup(createElement(OfficialRecordsStrip, { en: true }))).toBe("");
  });

  it("사건 파일 머리말과 공식 문서 탭에 한 번에 여는 진입점이 붙어 있다", () => {
    const dossier = readFileSync(new URL("./ParchmentDossier.tsx", import.meta.url), "utf8");
    expect(dossier).toContain("<OfficialRecordA4Button en={en} item={item} />");
    const desk = readFileSync(new URL("./LiveFlashDesk.tsx", import.meta.url), "utf8");
    expect(desk).toContain("<OfficialRecordsStrip en={en} />");
  });

  it("처음부터 창을 자동으로 열지 않는다", () => {
    const strip = readFileSync(new URL("./OfficialRecordsStrip.tsx", import.meta.url), "utf8");
    const button = readFileSync(new URL("./OfficialRecordA4Button.tsx", import.meta.url), "utf8");
    expect(strip).toContain("useState<number | null>(null)");
    expect(button).toContain("useState(false)");
  });
});
