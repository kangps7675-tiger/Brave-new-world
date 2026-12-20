import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { GLOBE_ENTER_HREF } from "@/lib/navExits";
import { EventShareBar } from "@/components/globe/EventShareBar";
import { brandName, BRAND_MOTIF } from "@/lib/brand";
import { flashVerdictLabel, flashVerdictNote } from "@/lib/news/flashVerdict";
import { loadPermalinkEvent } from "@/lib/eventPermalink/resolve.server";
import { eventPermalinkPath, normalizePermalinkId, utcStamp } from "@/lib/eventPermalink/permalink";
import type { PermalinkEvent } from "@/lib/eventPermalink/model";
import { absoluteUrl } from "@/lib/siteUrl";
import { GeoVerifyView, type GeoVerifyPalette } from "@/components/geoVerify/GeoVerifyView";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 메타데이터와 본문이 같은 요청에서 같은 사건을 두 번 읽지 않게 한다 */
const loadEvent = cache(async (id: string) => loadPermalinkEvent(id));

const INK = "#141310";
const MUTED = "#5B4F3D";
const RULE = "#DDD4C3";

/** 공유 페이지 종이 톤의 위치·시각 근거 배지 */
const GEO_PALETTE: GeoVerifyPalette = {
  ink: INK,
  muted: MUTED,
  rule: RULE,
  tone: {
    strong: { bg: "#1F4630", fg: "#F2EFE6" },
    ok: { bg: "#3A342A", fg: "#F2EFE6" },
    weak: { bg: "#E6DFD0", fg: "#3A342A" },
    bad: { bg: "#7A2418", fg: "#FBF3E2" },
  },
};

const VERDICT_STYLE: Record<PermalinkEvent["verdict"], { bg: string; fg: string }> = {
  confirmed: { bg: "#1F4630", fg: "#F2EFE6" },
  likely: { bg: "#8A5A12", fg: "#FBF3E2" },
  solo: { bg: "#5E4E3A", fg: "#F2EFE6" },
  nodata: { bg: "#6B6459", fg: "#F2EFE6" },
};

/** 이 사건의 미리보기 카드 주소 — 값은 서버가 이미 계산해 둔 것만 싣는다 */
function ogImageUrl(event: PermalinkEvent): string {
  const q = new URLSearchParams();
  q.set("t", event.title);
  q.set("v", event.verdict);
  if (event.at != null) q.set("at", String(event.at));
  if (event.place) q.set("p", event.place);
  q.set("n", String(Math.max(event.sources.length, event.independentCount)));
  q.set("lang", "ko");
  return absoluteUrl(`/api/og/event?${q.toString()}`);
}

function describe(event: PermalinkEvent): string {
  const parts = [
    `${flashVerdictLabel(event.verdict, "ko")}${event.independentCount > 0 ? ` (독립 매체 ${event.independentCount}곳)` : ""}`,
    event.place,
    utcStamp(event.at),
    `출처 ${event.sources.length}곳`,
  ].filter(Boolean);
  return `${parts.join(" · ")} — ${BRAND_MOTIF.ko}`;
}

type PageProps = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id: raw } = await params;
  const id = normalizePermalinkId(raw);
  const event = id ? await loadEvent(id) : null;
  if (!id || !event) {
    return {
      title: `사건을 찾지 못함 · ${brandName("ko")}`,
      alternates: { canonical: absoluteUrl(id ? eventPermalinkPath(id) : "/") },
      robots: { index: false, follow: true },
    };
  }
  const title = `${flashVerdictLabel(event.verdict, "ko")} · ${event.title}`;
  const description = describe(event);
  const image = ogImageUrl(event);
  return {
    title: `${title} · ${brandName("ko")}`,
    description,
    alternates: { canonical: event.url },
    openGraph: {
      type: "article",
      title,
      description,
      url: event.url,
      siteName: brandName("ko"),
      locale: "ko_KR",
      alternateLocale: ["en_US"],
      images: [{ url: image, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

function NotFoundCard({ id }: { id: string }) {
  return (
    <main className="min-h-screen px-4 py-12 sm:px-6" style={{ background: "#F5EFE4", color: INK }}>
      <div className="mx-auto max-w-2xl">
        <p className="font-mono text-micro uppercase tracking-[0.18em]" style={{ color: MUTED }}>
          CASE FILE · 사건 파일
        </p>
        <h1 className="mt-2 font-parchment text-2xl font-semibold leading-snug">
          이 사건은 지금 서버 기록에 없습니다
        </h1>
        <p className="mt-3 max-w-[52ch] text-body leading-relaxed" style={{ color: MUTED }}>
          공유 링크의 사건은 속보 보관함(최근 48시간)과 사건 파일에서 찾습니다. 보관 기간이
          지났거나 주소가 잘린 경우에는 여기에 없습니다. 지구본에서 오늘 속보를 직접 보세요.
        </p>
        <p className="mt-2 font-mono text-micro" style={{ color: MUTED }}>
          id · {id}
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link
            href={GLOBE_ENTER_HREF}
            className="inline-flex items-center rounded-sm border px-3 py-1.5 text-meta font-semibold"
            style={{ borderColor: INK, color: INK }}
          >
            지구본 열기 →
          </Link>
          <Link
            href="/investigate"
            className="inline-flex items-center rounded-sm border px-3 py-1.5 text-meta"
            style={{ borderColor: RULE, color: MUTED }}
          >
            기사 교차검증하기
          </Link>
        </div>
      </div>
    </main>
  );
}

function SourceRow({
  index,
  publisher,
  title,
  url,
  at,
  kind,
}: {
  index: number;
  publisher: string;
  title: string;
  url: string;
  at: number | null;
  kind: "origin" | "report" | "document";
}) {
  const kindLabel = kind === "origin" ? "원 게시물" : kind === "document" ? "1차 문서" : "보도";
  return (
    <li className="border-t py-2 first:border-t-0 first:pt-0" style={{ borderColor: RULE }}>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="font-mono text-micro tabular-nums" style={{ color: MUTED }}>
          {index}.
        </span>
        <span className="text-meta font-semibold" style={{ color: INK }}>
          {publisher}
        </span>
        <span className="text-micro" style={{ color: MUTED }}>
          {kindLabel}
          {utcStamp(at) !== "—" ? ` · ${utcStamp(at)}` : ""}
        </span>
      </div>
      {title ? (
        <p className="mt-0.5 text-meta leading-snug" style={{ color: INK }}>
          {title}
        </p>
      ) : null}
      {/^https?:\/\//i.test(url) ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-0.5 inline-flex text-micro font-semibold underline decoration-1 underline-offset-2"
          style={{ color: MUTED }}
        >
          원문 열기 ↗
        </a>
      ) : null}
    </li>
  );
}

export default async function EventPermalinkPage({ params }: PageProps) {
  const { id: raw } = await params;
  const id = normalizePermalinkId(raw);
  const event = id ? await loadEvent(id) : null;
  if (!id || !event) return <NotFoundCard id={raw} />;

  const badge = VERDICT_STYLE[event.verdict];
  const globeHref = `/?event=${encodeURIComponent(event.id)}`;
  const originSource = event.sources.find((s) => s.kind === "origin" && /^https?:\/\//i.test(s.url));

  return (
    <main
      className="min-h-screen px-4 py-10 sm:px-6"
      style={{ background: "#F5EFE4", color: INK }}
      data-event-permalink
    >
      <div className="mx-auto max-w-2xl">
        <div className="flex items-center justify-between gap-3">
          <Link
            href={GLOBE_ENTER_HREF}
            className="min-w-0 truncate font-mono text-micro uppercase tracking-[0.18em]"
            style={{ color: MUTED }}
          >
            {brandName("ko")} · 사건 파일
          </Link>
          <Link
            href={globeHref}
            className="shrink-0 whitespace-nowrap text-micro font-semibold underline underline-offset-2"
            style={{ color: MUTED }}
          >
            지구본에서 이 사건 보기 →
          </Link>
        </div>

        <header className="mt-7 border-t pt-5" style={{ borderColor: RULE }}>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center rounded-sm px-2 py-0.5 text-meta font-semibold"
              style={{ background: badge.bg, color: badge.fg }}
              data-event-verdict={event.verdict}
            >
              {flashVerdictLabel(event.verdict, "ko")}
            </span>
            <span className="text-micro" style={{ color: MUTED }}>
              {event.independentCount > 0
                ? `독립 매체 ${event.independentCount}곳이 보도`
                : "독립 보도 없음 · 당사자·국영 발표만"}
            </span>
          </div>

          <h1 className="mt-3 font-parchment text-2xl font-semibold leading-snug sm:text-3xl">
            {event.title || "제목 없는 사건"}
          </h1>

          <p className="mt-2 font-mono text-micro tabular-nums" style={{ color: MUTED }}>
            {[event.place, utcStamp(event.at), `출처 ${event.sources.length}곳`]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </header>

        <div className="mt-4">
          <EventShareBar
            eventId={event.id}
            title={event.title}
            at={event.at}
            verdict={event.verdict}
            independentCount={event.independentCount}
            sourceNames={event.sourceNames}
            place={event.place}
            originLabel={originSource?.publisher ?? null}
            originUrl={originSource?.url ?? null}
            sources={event.sources}
            url={event.url}
            tone="paper"
          />
          <p className="mt-1.5 text-micro leading-relaxed" style={{ color: MUTED }}>
            「출처 묶음 복사」는 제목·시각·판정·이 링크·출처 목록을 마크다운 한 덩어리로 복사합니다.
            기사·보고서에 그대로 붙일 수 있습니다.
          </p>
        </div>

        <section className="mt-7">
          <h2 className="font-mono text-micro uppercase tracking-[0.14em]" style={{ color: MUTED }}>
            출처 {event.sources.length}곳
          </h2>
          {event.sources.length > 0 ? (
            <ul className="mt-2">
              {event.sources.map((source, i) => (
                <SourceRow
                  key={`${source.kind}-${source.url || source.title}-${i}`}
                  index={i + 1}
                  publisher={source.publisher}
                  title={source.title}
                  url={source.url}
                  at={source.at}
                  kind={source.kind}
                />
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-meta leading-relaxed" style={{ color: MUTED }}>
              아직 붙은 출처가 없습니다. 원 게시물만 있는 사건이라 「자료 없음」으로 둡니다 —
              없는 출처를 채우지 않습니다.
            </p>
          )}
        </section>

        {event.physicalNote ? (
          <p className="mt-6 text-meta leading-relaxed" style={{ color: MUTED }} data-event-physical>
            {event.physicalNote}
          </p>
        ) : null}

        {event.geoVerify ? (
          <div className="mt-6 border-t pt-3" style={{ borderColor: RULE }}>
            <GeoVerifyView v={event.geoVerify} sourceName={event.geoSourceName} lang="ko" palette={GEO_PALETTE} />
          </div>
        ) : null}

        <p className="mt-6 border-t pt-3 text-micro leading-relaxed" style={{ borderColor: RULE, color: MUTED }}>
          {flashVerdictNote("ko")}
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-2">
          <Link
            href={globeHref}
            className="inline-flex items-center rounded-sm border px-3 py-1.5 text-meta font-semibold"
            style={{ borderColor: INK, color: INK }}
          >
            지구본에서 이 사건 보기 →
          </Link>
          {originSource ? (
            <a
              href={originSource.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center rounded-sm border px-3 py-1.5 text-meta"
              style={{ borderColor: RULE, color: MUTED }}
            >
              원 게시물 열기 ↗
            </a>
          ) : null}
        </div>
        <p className="mt-2 text-micro leading-relaxed" style={{ color: MUTED }}>
          「지구본에서 이 사건 보기」를 누르면 지구본이 그 사건으로 날아가 이 사건 파일을 바로
          엽니다. 기록이 지난 사건은 지구본에 남아 있지 않을 수 있습니다.
        </p>

        <footer className="mt-10 border-t pt-4 text-micro leading-relaxed" style={{ borderColor: RULE, color: MUTED }}>
          <p>{BRAND_MOTIF.ko} · {brandName("ko")}</p>
          <p className="mt-1">공개 출처만 씁니다. 사진·본문의 권리는 원 발행처에 있습니다.</p>
        </footer>
      </div>
    </main>
  );
}
