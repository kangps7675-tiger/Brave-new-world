import type { Metadata } from "next";
import { EmailDoneCopy } from "./EmailDoneCopy";

export const metadata: Metadata = {
  title: "Email · CrossCheckGlobe",
  robots: { index: false, follow: false },
};

/**
 * 확인·해지 결과 쪽지 — 메일과 같은 1번 시안: 맨 위 #02040a 터미널 다크바, 아래는 깔끔한 라이트 카드
 * (#ffffff 바탕 · #0f172a 잉크 · #e2e8f0 테두리). 링크를 누른 사람이 바로 읽는 화면이다.
 */
const PAPER = "#FFFFFF";
const INK = "#0F172A";
const LINE = "#E2E8F0";
const MUTE = "#64748B";
const HEAD = "#02040A";

export default function EmailDonePage({
  searchParams,
}: {
  searchParams: { result?: string };
}) {
  return (
    <main className="flex min-h-[70dvh] flex-col justify-center px-4 py-14 sm:px-6" style={{ background: "#EEF2F7", color: INK }}>
      <div
        className="mx-auto w-full max-w-xl overflow-hidden rounded-[6px] border"
        style={{ borderColor: LINE, background: PAPER }}
      >
        <div
          className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b px-5 py-3 font-mono text-micro uppercase tracking-[0.12em]"
          style={{ borderColor: "#334155", background: HEAD, color: "#F8FAFC" }}
        >
          <span className="border px-1.5 py-0.5 font-bold" style={{ borderColor: "#334155" }}>
            CROSSCHECKGLOBE
          </span>
          <span aria-hidden style={{ color: "#22D3EE" }}>
            {"//"}
          </span>
          <span className="font-bold tracking-[0.14em]" style={{ color: "#F59E0B" }}>
            MORNING BRIEF
          </span>
          <span className="ml-auto text-micro normal-case tracking-[0.04em]" style={{ color: "#94A3B8" }}>
            매일 아침 브리핑
          </span>
        </div>
        <div className="px-5 pb-6 pt-5 sm:px-7 sm:pb-8 sm:pt-6">
          <EmailDoneCopy result={searchParams.result} />
        </div>
      </div>
      <p className="mx-auto mt-4 w-full max-w-xl px-1 font-mono text-micro uppercase tracking-[0.12em]" style={{ color: MUTE }}>
        CrossCheckGlobe · 매일 아침 한 통
      </p>
    </main>
  );
}
