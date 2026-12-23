"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { landingCopy, VERDICT_CHIP } from "@/components/landing/landingCopy";
import { Icon } from "@/components/landing/LandingIcons";
import { LandingProofCard } from "@/components/landing/LandingProofCard";
import { useLandingLanguage } from "@/lib/landingLanguage";
import { GLOBE_ENTER_HREF } from "@/lib/navExits";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { FLASH_VERDICT_TONE, flashVerdictLabel } from "@/lib/news/flashVerdict";
import type { NewsStreamPayload } from "@/lib/news/types";
import {
  exampleLandingCase,
  formatCaseTime,
  pickLandingCase,
  type LandingCaseCard as LandingCaseCardData,
} from "@/lib/landingLiveCase";
import { fetchSettledNewsStream } from "@/lib/news/newsPendingRetry";
import { LANDING_FLY_ALTITUDE, landingFlyHref, type LandingFlyTarget } from "@/lib/landingFly";

/**
 * 히어로 아래 한 줄 — 오늘 실제로 판정이 끝난 사건.
 *
 * 2026-12-15 랜딩 개편으로 큰 카드에서 한 줄 띠로 줄었다. 히어로 오른쪽은 짜임을 보여 주는
 * 사건 파일 예시 카드가 맡고, 실제 사건은 이 줄이 맡는다. 제목·확인 상태·매체 수는
 * `/api/news-stream`이 계산한 값을 그대로 옮기고, 아직 못 받았으면 「예시」라고 적는다.
 *
 * 2026-12-15 같은 날: 카드를 눌러도 카메라가 기본 자리에 서던 것을 고쳤다. 사건에 자리
 * 좌표가 있으면(`withFlashPlace`가 제목·요약의 지명으로 붙인 값) 그 자리로 간다 —
 * `/landing`에서는 장면 링크(`landingFlyHref`), 소개 막 위에서는 `onOpen`에 좌표를 실어
 * 막을 걷으며 그 자리로 날아간다. 좌표가 없는 사건은 지구본 첫 화면으로만 간다.
 */

/** 막이 갈아 끼우는 단추 — 세 번째 인자가 그 사건의 좌표다 */
export type RenderOpen = (
  className: string,
  children: ReactNode,
  target: LandingFlyTarget | null,
) => ReactNode;

/** 줄 전체가 누르는 자리다 — 안에 또 다른 링크를 두지 않는다 */
const ROW_CLASS =
  "flex w-full flex-wrap items-center gap-x-3 gap-y-2 border border-cv-hairline bg-white/[0.02] px-3 py-2.5 text-left no-underline transition-colors hover:border-cv-neon/40 hover:bg-white/[0.04] motion-reduce:transition-none";

const OPEN_CHIP =
  "inline-flex shrink-0 items-center gap-1 border border-cv-neon/45 px-2.5 py-1 font-mono text-micro uppercase tracking-[0.12em] text-cv-neon";

/** 사건 좌표 → 지구본이 받는 목표. 좌표가 없으면 null */
function targetOf(card: LandingCaseCardData): LandingFlyTarget | null {
  if (card.kind === "example") return null;
  if (card.lat == null || card.lng == null) return null;
  return { lat: card.lat, lng: card.lng, altitude: LANDING_FLY_ALTITUDE, label: card.title };
}

function LiveCaseRow({
  card,
  lang,
  loaded = true,
  renderOpen,
}: {
  card: LandingCaseCardData;
  lang: LabelLanguage;
  loaded?: boolean;
  renderOpen?: RenderOpen;
}) {
  const copy = landingCopy(lang).liveCase;
  const isExample = card.kind === "example";
  // 예시일 때는 자리 이름만 쓰고, 「예시」 표시는 칩 하나로만 한다 — 같은 말이 세 번 나오면 읽히지 않는다
  const label = isExample ? copy.aria : card.todayKst ? copy.label : copy.recent;
  const status = isExample
    ? ""
    : card.verdict === "nodata"
      ? copy.noIndependent
      : copy.sources(card.independentCount);
  const timeText = isExample ? null : formatCaseTime(card.at, lang);
  const target = targetOf(card);

  const body = (
    <>
      <span className="font-mono text-micro uppercase tracking-[0.14em] text-cv-neon/70">{label}</span>
      <span
        className={`border px-1.5 py-0.5 font-mono text-micro uppercase tracking-[0.12em] ${
          isExample ? "border-cv-hairline text-cv-text/55" : VERDICT_CHIP[FLASH_VERDICT_TONE[card.verdict]]
        }`}
      >
        {isExample ? copy.example : flashVerdictLabel(card.verdict, lang)}
      </span>
      <span className="min-w-0 flex-1 truncate text-caption text-cv-text/80">
        {isExample ? copy.exampleTitle : card.title}
      </span>
      <span className="shrink-0 font-mono text-micro text-cv-text/55">
        {[status, timeText].filter(Boolean).join(" · ")}
      </span>
      <span className={OPEN_CHIP}>
        {copy.open}
        <Icon name="arrowUpRight" className="h-3 w-3" width={2} />
      </span>
    </>
  );

  return (
    <aside aria-label={copy.aria} aria-busy={!loaded} className="mt-7">
      {renderOpen ? (
        renderOpen(ROW_CLASS, body, target)
      ) : (
        <Link
          href={target ? landingFlyHref(target) : GLOBE_ENTER_HREF}
          className={ROW_CLASS}
          title={target ? copy.openPointHint : copy.open}
        >
          {body}
        </Link>
      )}
    </aside>
  );
}

export function LandingLiveCaseCard({ renderOpen }: { renderOpen?: RenderOpen }) {
  const lang = useLandingLanguage();
  const [payload, setPayload] = useState<NewsStreamPayload | null>(null);
  const [loaded, setLoaded] = useState(false);

  // 언어가 바뀌면 그 언어의 제목·요약을 다시 받는다(번역은 서버가 한다).
  useEffect(() => {
    const ctrl = new AbortController();
    let alive = true;
    // 「모으는 중」이면 사본이 찰 때까지 다시 묻는다. 그동안은 예시 줄이 서 있다
    fetchSettledNewsStream<NewsStreamPayload>(`/api/news-stream?lang=${lang}`, { signal: ctrl.signal })
      .then((json: NewsStreamPayload | null) => {
        if (!alive) return;
        setPayload(json);
        setLoaded(true);
      })
      .catch(() => {
        if (!alive) return;
        setLoaded(true);
      });
    return () => {
      alive = false;
      ctrl.abort();
    };
  }, [lang]);

  const card = useMemo(() => pickLandingCase(payload, lang) ?? exampleLandingCase(lang), [payload, lang]);
  return (
    <>
      <LiveCaseRow card={card} lang={lang} loaded={loaded} renderOpen={renderOpen} />
      <LandingProofCard card={card} lang={lang} />
    </>
  );
}
