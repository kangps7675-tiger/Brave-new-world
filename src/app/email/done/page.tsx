import type { Metadata } from "next";
import { EmailDoneCopy } from "./EmailDoneCopy";

export const metadata: Metadata = {
  title: "Email · conflict-view",
  robots: { index: false, follow: false },
};

/** 확인·해지 결과 쪽지 — 메일과 같은 미색 종이(#F5EFE4)·짙은 잉크(#141310). 링크를 누른 사람이 바로 읽는 화면이다. */
const PAPER = "#F5EFE4";
const INK = "#141310";
const LINE = "#DDD4C3";
const MUTE = "#665E50";

export default function EmailDonePage({
  searchParams,
}: {
  searchParams: { result?: string };
}) {
  return (
    <main className="flex min-h-[70dvh] flex-col justify-center px-4 py-14 sm:px-6" style={{ background: PAPER, color: INK }}>
      <div
        className="mx-auto w-full max-w-xl overflow-hidden rounded-[4px] border"
        style={{ borderColor: LINE, background: PAPER }}
      >
        <div
          className="flex items-baseline justify-between border-b-2 px-5 pb-2.5 pt-3.5 font-mono text-micro uppercase tracking-[0.22em]"
          style={{ borderColor: INK }}
        >
          <span>conflict-view</span>
          <span className="normal-case tracking-[0.06em]" style={{ color: MUTE }}>
            매일 아침 브리핑
          </span>
        </div>
        <div className="px-5 pb-6 pt-5 sm:px-7 sm:pb-8 sm:pt-6">
          <EmailDoneCopy result={searchParams.result} />
        </div>
      </div>
    </main>
  );
}
