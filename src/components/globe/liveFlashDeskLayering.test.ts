import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { readFileSync } from "node:fs";
import { LiveFlashDesk } from "@/components/globe/LiveFlashDesk";
import { Z } from "@/lib/uiStack";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
const src = read("./LiveFlashDesk.tsx");
const sheetSrc = read("./DeskFullscreenSheet.tsx");

function deskHtml() {
  return renderToString(
    createElement(LiveFlashDesk, {
      lang: "ko",
      items: [],
      shipIds: new Set<string>(),
      selectedId: null,
      onSelect: () => {},
      onClose: () => {},
      onBackToInbox: () => {},
      onGoToLocation: () => {},
      onOpenBriefingSignup: () => {},
    }),
  );
}

describe("속보 데스크의 층위", () => {
  it("데스크 창은 패널 층(panel 600)에 서서 몰입·게이트 창 아래다", () => {
    expect(Z.panel).toBeLessThan(Z.immersive);
    expect(Z.immersive).toBeLessThan(Z.gate);
    expect(Z.gate).toBeLessThan(Z.alert);
    const html = deskHtml();
    const start = html.indexOf("<aside");
    expect(start).toBeGreaterThanOrEqual(0);
    const tag = html.slice(start, html.indexOf(">", start));
    expect(tag).toContain("data-live-flash-desk");
    expect(tag).toContain(`z-[${Z.panel}]`);
    expect(tag).not.toContain(`z-[${Z.alert}]`);
  });

  it("접힌 데스크 단추도 같은 패널 층이다 — 게이트 창 위로 떠서 가리지 않는다", () => {
    const start = src.indexOf("if (minimized && item)");
    const end = src.indexOf("const visibleList", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    const block = src.slice(start, end);
    expect(block).toContain('zc("panel")');
    expect(block).not.toContain('zc("alert")');
  });

  it("데스크에서 여는 노트 보고서·전체 화면 사건 파일 창은 게이트 위 alert(900)에 남는다", () => {
    const at = src.indexOf("data-desk-briefing\n");
    expect(at).toBeGreaterThanOrEqual(0);
    expect(src.slice(Math.max(0, at - 1200), at)).toContain('zc("alert")');
    // 노트 보고서 창도 같은 alert(900) 층이다
    const noteSrc = read("./FlashNoteReportModal.tsx");
    expect(noteSrc).toContain('zc("alert")');
    expect(sheetSrc).toContain('zc("alert")');
    expect(Z.panel).toBeLessThan(Z.alert);
  });

  it("상황실·첩보전 게이트와 인물 조직도가 데스크보다 위에 선다", () => {
    expect(read("./CrinkWatchWindow.tsx")).toContain('zc("gate")');
    expect(read("./espionage/EspionageModal.tsx")).toContain('zc("gate")');
    expect(read("../leadership/LeadershipOverlay.tsx")).toContain(`z-[${Z.immersive}]`);
  });
});
