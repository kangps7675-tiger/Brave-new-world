import type { Metadata } from "next";
import { LeadRecordView } from "@/app/lead-record/LeadRecordView";
import { BRAND_NAME } from "@/lib/brand";
import { absoluteUrl } from "@/lib/siteUrl";

type Props = { searchParams?: { lang?: string } };

export function generateMetadata({ searchParams }: Props): Metadata {
  const en = searchParams?.lang === "en";
  return {
    title: en ? `${BRAND_NAME.en} — Market vs news lead` : `${BRAND_NAME.ko} — 시장·뉴스 시차 기록`,
    description: en
      ? "For each alert on this browser: was a matching news item already out when the market moved?"
      : "이 브라우저에서 울린 급변 알림마다, 확률이 움직인 순간 맞는 보도가 이미 있었는지 적어 둔 기록입니다.",
    alternates: { canonical: absoluteUrl("/lead-record") },
  };
}

export default function LeadRecordPage({ searchParams }: Props) {
  return <LeadRecordView lang={searchParams?.lang === "en" ? "en" : "ko"} />;
}
