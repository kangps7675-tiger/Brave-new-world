import type { Metadata } from "next";
import { UkraineLiveSections } from "@/components/regionChannel/UkraineLiveSections";
import { RegionChannelFrame } from "@/components/regionChannel/RegionChannelFrame";
import { UkraineEventMaps } from "@/components/deepReport/UkraineEventMaps";
import { UKRAINE_CHANNEL } from "@/lib/regionChannel/ukraine";
import { loadUkraineEventSummary } from "@/lib/ukraineEvents/store";
import { ukraineEventText } from "@/lib/ukraineEvents/summary";
import { absoluteUrl } from "@/lib/siteUrl";

/**
 * 우크라이나 전선 채널 — `/ukraine`
 *
 * 지도는 PNG만 공개 경로로 나간다. 숫자 문단은 서버가 요약 파일을 읽어 문장으로 만든 뒤 그 문장만 내려보낸다
 * (VIINA는 제작물만 내보내는 정책이라 `summary.json` 자체는 어디에도 없다).
 */

export const revalidate = 1800;

const DESCRIPTION = "전쟁이 시작된 뒤 우크라이나에서 보도된 사건을 위치별로 찍은 지도와, 최근 하루·7일·누적 건수.";

export const metadata: Metadata = {
  title: UKRAINE_CHANNEL.title,
  description: DESCRIPTION,
  alternates: { canonical: absoluteUrl("/ukraine") },
};

const TONE = { ink: "#FFFFFF", muted: "rgba(255,255,255,0.6)", faint: "rgba(255,255,255,0.4)", rule: "rgba(255,255,255,0.15)" };

export default async function UkraineChannelPage() {
  const summary = await loadUkraineEventSummary({ log: (m) => console.warn(`[ukraine-channel] ${m}`) });
  const text = summary ? ukraineEventText(summary, "ko") : null;

  return (
    <RegionChannelFrame config={UKRAINE_CHANNEL}>
      <UkraineEventMaps en={false} tone={TONE} headingClassName="text-lg font-semibold" />
      {text ? (
        <section className="mt-8 space-y-4 text-sm leading-relaxed text-white/70">
          <p className="text-white/55">{text.lead}</p>
          {text.paragraphs.map((p) => (
            <p key={p}>{p}</p>
          ))}
          <p className="text-xs text-white/40">{text.credit}</p>
        </section>
      ) : (
        <p className="mt-8 text-sm text-white/50">지도와 숫자를 아직 읽지 못했습니다. 하루 한 번 새로 만들어 올리는 자료라, 잠시 뒤에 다시 열어 보세요.</p>
      )}
      <UkraineLiveSections />
    </RegionChannelFrame>
  );
}
