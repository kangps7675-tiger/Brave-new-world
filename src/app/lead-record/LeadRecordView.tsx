"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BRAND_NAME } from "@/lib/brand";
import { readLeadRecords, summarizeLeadRecords, type LeadRecord } from "@/lib/polymarket/leadRecord";

function kindText(row: LeadRecord, en: boolean): string {
  if (row.kind === "news-first") {
    const gap = row.gapMinutes ?? 0;
    const src = row.source ? ` · ${row.source}` : "";
    return en ? `News was out ${gap} min before the alert${src}` : `보도가 알림보다 ${gap}분 앞섰음${src}`;
  }
  if (row.kind === "market-first") return en ? "No matching news at alert time. The market moved first." : "알림 시점에 맞는 보도 0건. 확률이 먼저 움직였음";
  return en ? "Could not tell. No usable news response." : "판단 못 함. 쓸 수 있는 보도 응답이 없었음";
}

export function LeadRecordView({ lang }: { lang: "ko" | "en" }) {
  const en = lang === "en";
  const [rows, setRows] = useState<LeadRecord[] | null>(null);
  useEffect(() => setRows(readLeadRecords()), []);
  const summary = rows ? summarizeLeadRecords(rows) : null;

  return (
    <main className="min-h-screen bg-cv-void text-cv-text">
      <div className="mx-auto max-w-[760px] px-5 py-10 sm:px-8">
        <Link
          href={en ? "/landing?lang=en" : "/landing"}
          className="font-mono text-micro uppercase tracking-[0.14em] text-cv-text/45 no-underline hover:text-cv-text"
        >
          ← {BRAND_NAME[lang]}
        </Link>
        <h1 className="mt-6 text-2xl font-semibold sm:text-3xl">{en ? "Market vs news lead" : "시장·뉴스 시차 기록"}</h1>
        <p className="mt-3 text-body text-cv-text/70">
          {en
            ? "Each time a spike alert fired on this browser, this lists whether a matching news item was already out. It is judged at alert time, and later news is not added."
            : "이 브라우저에서 급변 알림이 울릴 때마다, 그 순간 맞는 보도가 이미 나와 있었는지 남깁니다. 알림 시점 기준이라 그 뒤에 나온 보도는 더하지 않습니다."}
        </p>
        <p className="mt-2 text-caption text-cv-text/45">
          {en
            ? "Stored only in this browser, up to 100 entries. Clearing site data erases it."
            : "이 브라우저에만 저장하고 최대 100건입니다. 사이트 데이터를 지우면 함께 사라집니다."}
        </p>

        {rows === null ? null : rows.length === 0 ? (
          <p className="mt-8 border border-cv-hairline p-5 text-body text-cv-text/70">
            {en
              ? "Nothing yet. A row appears after the first spike alert."
              : "아직 기록이 없습니다. 급변 알림이 처음 울리면 한 줄이 생깁니다."}
          </p>
        ) : (
          <>
            {summary ? (
              <p className="mt-8 text-body text-cv-text/80" data-lead-summary>
                {en
                  ? `${summary.total} alerts: news first ${summary.newsFirst}, market first ${summary.marketFirst}, undetermined ${summary.unknown}.${summary.medianGapMinutes != null ? ` Median news lead ${summary.medianGapMinutes} min.` : ""}`
                  : `알림 ${summary.total}건: 보도가 먼저 ${summary.newsFirst}, 확률이 먼저 ${summary.marketFirst}, 판단 못 함 ${summary.unknown}.${summary.medianGapMinutes != null ? ` 보도가 앞선 시간의 중앙값은 ${summary.medianGapMinutes}분입니다.` : ""}`}
              </p>
            ) : null}
            <ol className="mt-4 space-y-3">
              {rows.map((row) => (
                <li key={row.id} className="border border-cv-hairline bg-white/[0.02] p-4">
                  <div className="font-mono text-micro uppercase tracking-[0.12em] text-cv-text/50">
                    {new Date(row.spikeAt).toLocaleString(en ? "en-GB" : "ko-KR")} · {row.deltaPp > 0 ? "+" : ""}
                    {row.deltaPp}%p
                  </div>
                  <div className="mt-2 text-body">{row.question}</div>
                  <div className="mt-1 text-caption text-cv-text/70">{kindText(row, en)}</div>
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    </main>
  );
}
