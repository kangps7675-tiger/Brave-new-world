import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

describe("Pro 버튼 클릭 추적 배선 — ProFeatureGate", () => {
  const src = read("src/components/beta/ProFeatureGate.tsx");

  it("잠금 줄의 유료 버튼 두 갈래 모두 pro_gate_click 을 남긴다 (meta: feature)", () => {
    const calls = src.match(/trackProGateClick\(feature, labelLang\)/g) ?? [];
    expect(calls.length).toBe(2);
    // 체크아웃 링크가 있을 때(EARLY BIRD)와 없을 때(얼리버드 예약) 모두
    expect(src).toContain('data-pro-earlybird-open={feature}');
    expect(src.match(/data-pro-earlybird-open=\{feature\}/g)?.length).toBe(2);
  });

  it("무료 열기 버튼은 pro_free_preview_click 을 남긴다", () => {
    expect(src).toContain("trackProFreePreviewClick(feature, labelLang)");
    expect(src.match(/trackProFreePreviewClick\(/g)?.length).toBe(1);
  });

  it("계측 호출이 본래 동작을 막지 않는다 — 추적 다음에 원래 클릭 동작을 그대로 부른다", () => {
    const gateIdx = src.indexOf("trackProGateClick(feature, labelLang);\n                openProEarlyBirdModal();");
    expect(gateIdx).toBeGreaterThan(-1);
    const reserveIdx = src.indexOf("trackProGateClick(feature, labelLang);\n                  openProEarlyBirdModal();");
    expect(reserveIdx).toBeGreaterThan(-1);
    const freeIdx = src.indexOf("trackProFreePreviewClick(feature, labelLang);\n                  unlockProPreview();");
    expect(freeIdx).toBeGreaterThan(-1);
  });

  it("컴포넌트는 /api/track 을 직접 부르지 않는다 — trackClient 경유(실패 무시)", () => {
    expect(src).not.toContain("fetch(");
    expect(src).not.toContain("sendBeacon");
  });
});

describe("Pro 버튼 클릭 추적 배선 — ProEarlyBirdModal", () => {
  const src = read("src/components/beta/ProEarlyBirdModal.tsx");

  it("창이 열릴 때 pro_earlybird_modal_open 을 남긴다 — useEffect, open 조건, 렌더 전 훅", () => {
    expect(src).toContain("trackProEarlyBirdModalOpen(mode, labelLang)");
    expect(src).toContain("}, [open, mode, labelLang]);");
    const effectIdx = src.indexOf("trackProEarlyBirdModalOpen(mode, labelLang)");
    const earlyReturnIdx = src.indexOf("if (!open) return null;");
    expect(effectIdx).toBeGreaterThan(-1);
    expect(earlyReturnIdx).toBeGreaterThan(-1);
    // 훅은 조기 return 뒤에 오면 안 된다(React hooks 규칙)
    expect(effectIdx).toBeLessThan(earlyReturnIdx);
  });

  it("Polar 결제 링크 클릭은 pro_checkout_click 을 남긴다", () => {
    expect(src).toContain("onClick={() => trackProCheckoutClick(labelLang)}");
    expect(src.indexOf("trackProCheckoutClick(labelLang)")).toBeLessThan(
      src.indexOf("data-earlybird-checkout-link") + 400,
    );
  });

  it("이메일 예약은 동의 확인 뒤 · 전송 직전에 pro_waitlist_submit 을 남긴다", () => {
    const submit = src.indexOf("trackProWaitlistSubmit(labelLang);");
    const consent = src.indexOf("if (!consent) {");
    const fetchIdx = src.indexOf('fetch("/api/email/subscribe"');
    expect(submit).toBeGreaterThan(-1);
    expect(consent).toBeGreaterThan(-1);
    expect(fetchIdx).toBeGreaterThan(-1);
    expect(submit).toBeGreaterThan(consent);
    expect(submit).toBeLessThan(fetchIdx);
  });

  it("모달도 /api/track 을 직접 부르지 않는다", () => {
    expect(src).not.toContain('fetch("/api/track"');
    expect(src).not.toContain("sendBeacon");
  });
});

describe("trackClient — 추적 실패가 UI를 막지 않는다", () => {
  const src = read("src/lib/trackClient.ts");

  it("sendBeacon → fetch keepalive, 실패는 삼킨다", () => {
    expect(src).toContain("navigator.sendBeacon");
    expect(src).toContain("/api/track");
    expect(src).toContain("keepalive: true");
    expect(src).toContain(".catch(() => {})");
    expect(src).toContain("typeof window === \"undefined\"");
  });
});

describe("서버 /api/track · 워커 화이트리스트", () => {
  const route = read("src/app/api/track/route.ts");
  const worker = read("workers/cron-ingest/src/index.ts");

  it("서버 라우트는 공용 PRO_FUNNEL_EVENTS 를 화이트리스트에 더한다", () => {
    expect(route).toContain("...PRO_FUNNEL_EVENTS");
    expect(route).toContain("isProFunnelEvent(payload.event)");
    expect(route).toContain("visitorHashFromRequest(request, resolveVisitorHashSalt())");
  });

  it("cron 워커 /track 화이트리스트에도 Pro 5종이 있다 — Vercel 폴백이 400에 막히지 않게", () => {
    const start = worker.indexOf("const ALLOWED_TRACK_EVENTS");
    const end = worker.indexOf("]);", start);
    const block = worker.slice(start, end);
    for (const ev of [
      "pro_gate_click",
      "pro_free_preview_click",
      "pro_earlybird_modal_open",
      "pro_checkout_click",
      "pro_waitlist_submit",
    ]) {
      expect(block).toContain(`"${ev}"`);
    }
  });
});
