import type { Metadata } from "next";
import Link from "next/link";
import {
  NOT_SUBSCRIBED,
  SOURCE_LIMITS,
  SOURCE_LIMITS_CHECKED_ON,
  SOURCE_LIMIT_STATUS_LABEL,
  type SourceLimitStatus,
} from "@/data/sourceLimits";
import { BRAND_NAME } from "@/lib/brand";
import { absoluteUrl } from "@/lib/siteUrl";

type Props = { searchParams?: { lang?: string } };

function pickLang(searchParams: Props["searchParams"]): "ko" | "en" {
  return searchParams?.lang === "en" ? "en" : "ko";
}

export function generateMetadata({ searchParams }: Props): Metadata {
  const lang = pickLang(searchParams);
  return {
    title: lang === "en" ? `${BRAND_NAME.en} — Sources and limits` : `${BRAND_NAME.ko} — 출처와 한계`,
    description:
      lang === "en"
        ? "Where each data feed on this site comes from, how often it refreshes, and what it cannot show."
        : "이 사이트의 자료를 어디서 얼마 간격으로 받는지, 무엇이 늦고 무엇이 비는지 적어 둔 곳입니다.",
    alternates: { canonical: absoluteUrl("/sources") },
  };
}

const STATUS_CLASS: Record<SourceLimitStatus, string> = {
  live: "border-cv-ok/45 text-cv-ok",
  partial: "border-cv-warn/45 text-cv-warn",
  off: "border-cv-hairline text-cv-text/50",
};

const labelClass = "font-mono text-micro uppercase tracking-[0.12em] text-cv-text/40";

/** 출처와 한계 — 원천별 수신 경로·주기·한계. 데이터는 `src/data/sourceLimits.ts`. */
export default function SourcesPage({ searchParams }: Props) {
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
        <h1 className="mt-6 text-2xl font-semibold sm:text-3xl">{en ? "Sources and limits" : "출처와 한계"}</h1>
        <p className="mt-3 text-body text-cv-text/70">
          {en
            ? `${BRAND_NAME.en} is built on public material and free or low-cost data sources. This page lists, for each feed, where it comes from, how often it refreshes, and what it cannot show.`
            : `${BRAND_NAME.ko}는 공개 자료와 무료·저가 원천으로 만듭니다. 원천마다 어디서 받는지, 얼마 간격으로 새로 받는지, 무엇이 늦고 무엇이 비는지 적습니다.`}
        </p>
        <p className="mt-2 font-mono text-micro uppercase tracking-[0.12em] text-cv-text/40">
          {en ? `Checked against code and live responses · ${SOURCE_LIMITS_CHECKED_ON}` : `코드·운영 응답 기준 · ${SOURCE_LIMITS_CHECKED_ON}`}
        </p>

        <section aria-labelledby="not-subscribed" className="mt-8 border border-cv-hairline bg-white/[0.02] p-5">
          <h2 id="not-subscribed" className={labelClass}>
            {en ? "Not subscribed" : "계약하지 않은 원천"}
          </h2>
          <ul className="mt-3 space-y-1.5 text-body text-cv-text/80">
            {NOT_SUBSCRIBED.map((item) => (
              <li key={item.en} className="flex gap-2">
                <span aria-hidden className="text-cv-text/35">
                  ·
                </span>
                <span>{item[lang]}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-caption text-cv-text/50">
            {en
              ? "Prices on screen are delayed, news can trail the original report, and some sea areas show no ships. The entries below say where and by how much."
              : "그래서 화면의 시세는 지연 시세이고, 뉴스는 원래 보도보다 늦을 수 있으며, 일부 해역은 배가 비어 보입니다. 어디가 얼마나 그런지는 아래에 적습니다."}
          </p>
        </section>

        <nav aria-label={en ? "Feeds on this page" : "이 페이지의 원천"} className="mt-6 flex flex-wrap gap-1.5">
          {SOURCE_LIMITS.map((entry) => (
            <a
              key={entry.id}
              href={`#${entry.id}`}
              className="border border-cv-hairline px-2 py-1 font-mono text-micro text-cv-text/55 no-underline transition-colors hover:border-cv-text/40 hover:text-cv-text motion-reduce:transition-none"
            >
              {entry.name[lang]}
            </a>
          ))}
        </nav>

        <ol className="mt-6 space-y-6">
          {SOURCE_LIMITS.map((entry) => (
            <li key={entry.id} id={entry.id} className="scroll-mt-6 border border-cv-hairline bg-white/[0.02] p-5">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <h2 className="text-lg font-semibold">{entry.name[lang]}</h2>
                <span
                  className={`border px-1.5 py-0.5 font-mono text-micro uppercase tracking-[0.12em] ${STATUS_CLASS[entry.status]}`}
                >
                  {SOURCE_LIMIT_STATUS_LABEL[entry.status][lang]}
                </span>
              </div>
              <dl className="mt-3 space-y-3 text-body text-cv-text/80">
                <div>
                  <dt className={labelClass}>{en ? "Where it comes from" : "받는 곳"}</dt>
                  <dd className="mt-1">{entry.origin[lang]}</dd>
                </div>
                <div>
                  <dt className={labelClass}>{en ? "Refresh" : "갱신"}</dt>
                  <dd className="mt-1">{entry.cadence[lang]}</dd>
                </div>
                <div>
                  <dt className={labelClass}>{en ? "Limits" : "한계"}</dt>
                  <dd className="mt-1">
                    <ul className="space-y-1.5">
                      {entry.limits.map((limit) => (
                        <li key={limit.en}>{limit[lang]}</li>
                      ))}
                    </ul>
                  </dd>
                </div>
              </dl>
            </li>
          ))}
        </ol>

        <p className="mt-8 text-caption text-cv-text/45">
          {en ? "When a grade or a number on screen turns out to be wrong, it is recorded in the " : "화면의 판정이나 숫자가 틀렸던 경우는 "}
          <Link href={en ? "/corrections?lang=en" : "/corrections"} className="text-cv-text/70 underline-offset-2 hover:text-cv-text">
            {en ? "corrections log" : "정정 기록"}
          </Link>
          {en ? "." : "에 남깁니다."}
        </p>
      </div>
    </main>
  );
}
