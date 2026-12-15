import type { Metadata } from "next";
import Link from "next/link";
import { CORRECTIONS, CORRECTION_STATUS_LABEL } from "@/data/corrections";
import { BRAND_NAME } from "@/lib/brand";
import { absoluteUrl } from "@/lib/siteUrl";

type Props = { searchParams?: { lang?: string } };

function pickLang(searchParams: Props["searchParams"]): "ko" | "en" {
  return searchParams?.lang === "en" ? "en" : "ko";
}

export function generateMetadata({ searchParams }: Props): Metadata {
  const lang = pickLang(searchParams);
  return {
    title: lang === "en" ? `${BRAND_NAME.en} — Corrections` : `${BRAND_NAME.ko} — 정정 기록`,
    description:
      lang === "en"
        ? "Where a grade or label on this site was wrong, what went wrong, and what was changed."
        : "화면에 낸 판정이나 표시가 틀렸을 때 무엇이 왜 틀렸는지, 어떻게 고쳤는지 적어 둔 곳입니다.",
    alternates: { canonical: absoluteUrl("/corrections") },
  };
}

/** 정정 기록 — 지우지 않고 남기는 목록. 데이터는 `src/data/corrections.ts`. */
export default function CorrectionsPage({ searchParams }: Props) {
  const lang = pickLang(searchParams);
  const en = lang === "en";
  return (
    <main className="min-h-screen bg-cv-void text-cv-text">
      <div className="mx-auto max-w-[760px] px-5 py-10 sm:px-8">
        <Link
          href={en ? "/landing?lang=en" : "/landing"}
          className="font-mono text-micro uppercase tracking-[0.14em] text-cv-text/45 no-underline hover:text-cv-text"
        >
          ← {BRAND_NAME[lang]}
        </Link>
        <h1 className="mt-6 text-2xl font-semibold sm:text-3xl">{en ? "Corrections" : "정정 기록"}</h1>
        <p className="mt-3 text-body text-cv-text/70">
          {en
            ? "When a grade or label on this site turns out to be wrong, it is listed here with the day it was found, why it was wrong and what changed. Entries stay after they are fixed."
            : "이 사이트의 판정이나 표시가 틀렸다는 걸 알게 되면, 알게 된 날과 틀린 이유, 바꾼 것을 여기에 적습니다. 고친 뒤에도 지우지 않습니다."}
        </p>
        <p className="mt-2 text-caption text-cv-text/45">
          {en
            ? "Only grades, alert classification, and numbers or sources shown on screen are listed. Typos and layout bugs are not."
            : "판정, 속보 분류, 화면에 적힌 숫자·출처가 틀린 경우만 올립니다. 오탈자와 화면 깨짐은 여기에 없습니다."}
        </p>

        <ol className="mt-8 space-y-6">
          {CORRECTIONS.map((entry) => (
            <li key={entry.id} id={entry.id} className="border border-cv-hairline bg-white/[0.02] p-5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-micro uppercase tracking-[0.12em]">
                <span className="text-cv-text/50">{entry.foundOn}</span>
                <span
                  className={
                    entry.status === "fixed" ? "border border-cv-ok/45 px-1.5 py-0.5 text-cv-ok" : "border border-cv-warn/45 px-1.5 py-0.5 text-cv-warn"
                  }
                >
                  {CORRECTION_STATUS_LABEL[entry.status][lang]}
                </span>
                {entry.fixedOn ? <span className="text-cv-text/40">{en ? `fixed ${entry.fixedOn}` : `${entry.fixedOn} 고침`}</span> : null}
              </div>
              <h2 className="mt-3 text-lg font-semibold">{entry.title[lang]}</h2>
              <dl className="mt-3 space-y-3 text-body text-cv-text/80">
                <div>
                  <dt className="font-mono text-micro uppercase tracking-[0.12em] text-cv-text/40">{en ? "What was shown" : "화면에 나간 것"}</dt>
                  <dd className="mt-1">{entry.whatShown[lang]}</dd>
                </div>
                <div>
                  <dt className="font-mono text-micro uppercase tracking-[0.12em] text-cv-text/40">{en ? "Why it was wrong" : "틀린 이유"}</dt>
                  <dd className="mt-1">{entry.why[lang]}</dd>
                </div>
                <div>
                  <dt className="font-mono text-micro uppercase tracking-[0.12em] text-cv-text/40">{en ? "What changed" : "바꾼 것"}</dt>
                  <dd className="mt-1">{entry.action[lang]}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ol>
      </div>
    </main>
  );
}
