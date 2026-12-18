"use client";

import Link from "next/link";
import { leaderPanelHref } from "@/lib/leadership/leaderIndex";
import { keyVoiceLabels, type KeyVoice } from "@/lib/leadership/keyVoices";

/**
 * 지구본 첫 화면의 「핵심 인물」 줄.
 *
 * 속보 데스크 맨 위에 서서 오늘 이름이 오간 사람과 그 사람을 전한 제목을 한눈에 보여 준다.
 * 조직도(`/leadership`)에 들어가야 보이던 사람을 첫 화면으로 끌어올리는 자리라, 목록보다
 * 위에 둔다.
 *
 * 누르는 곳은 둘로 나뉜다.
 *  - 속보가 좌표를 준 사건은 지구본이 그 자리로 날아간 뒤 사건 파일을 연다.
 *  - 좌표가 없으면 인물 칸을 새 탭으로 연다. 지구본을 엉뚱한 데로 옮기지 않는다.
 *
 * 문구는 성별이 드러나는 호칭 대신 「핵심 인물」을 쓴다. 여성 인물도 같은 자리에 같은 크기로 선다.
 */

/** 터미널 수신함(흑요석) 팔레트 — 종이색은 사건 파일 안에만 남긴다 */
const PAPER = "#090c10";
const INK = "#e6edf3";
const AMBER = "#fbbf24";
const BODY = "#aab6c3";
const MUTED = "#8b949e";
const FAINT = "#8b949e";
const RULE = "#1e2633";
const PERSON_INK = "#fbbf24";
const PERSON_BORDER = "rgba(245,158,11,0.5)";
const PERSON_BG = "rgba(245,158,11,0.10)";

function agoLabel(at: number, now: number, en: boolean): string {
  const minutes = Math.max(0, Math.round((now - at) / 60_000));
  if (minutes < 1) return en ? "just now" : "방금";
  if (minutes < 60) return en ? `${minutes}m ago` : `${minutes}분 전`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return en ? `${hours}h ago` : `${hours}시간 전`;
  return en ? `${Math.round(hours / 24)}d ago` : `${Math.round(hours / 24)}일 전`;
}

export function KeyVoiceRow({
  voice,
  en,
  now,
  onOpenEvent,
}: {
  voice: KeyVoice;
  en: boolean;
  now: number;
  onOpenEvent: (voice: KeyVoice) => void;
}) {
  const t = keyVoiceLabels(en);
  const role = en ? voice.titleEn : voice.titleKo;
  const country = en ? voice.countryEn : voice.countryKo;
  const canFly = voice.lat != null && voice.lng != null;
  const kindLabel = voice.kind === "said" ? t.said : t.mentioned;
  const meta = [role, country].filter(Boolean).join(" · ");

  const inner = (
    <>
      <span className="flex items-baseline gap-1.5">
        <span className="min-w-0 truncate font-sans text-caption font-bold leading-tight" style={{ color: INK }}>
          {en ? voice.nameEn : voice.nameKo}
        </span>
        {voice.surge ? (
          <span
            className="shrink-0 border px-1 font-mono text-micro font-bold leading-[1.4]"
            style={{ borderColor: PERSON_BORDER, color: PERSON_INK, background: PERSON_BG }}
            data-key-voice-surge
          >
            {t.surge} {voice.mentions}
          </span>
        ) : voice.mentions > 1 ? (
          <span className="ml-auto shrink-0 font-mono text-micro tabular-nums" style={{ color: FAINT }}>
            {t.mentions(voice.mentions)}
          </span>
        ) : null}
      </span>
      <span className="mt-0.5 block truncate font-mono text-micro leading-tight" style={{ color: MUTED }}>
        {meta}
      </span>
      <span className="mt-1 block font-sans text-caption font-medium leading-[1.5]" style={{ color: BODY }}>
        <span className="line-clamp-2">{voice.headline}</span>
      </span>
      <span className="mt-1 flex flex-wrap items-baseline gap-1.5 font-mono text-micro leading-none" style={{ color: FAINT }}>
        <span
          className="border px-1 font-bold"
          style={{ borderColor: RULE, color: voice.kind === "said" ? PERSON_INK : MUTED }}
          title={voice.kind === "said" ? t.saidHint : t.mentionedHint}
        >
          {kindLabel}
        </span>
        {voice.source ? <span className="min-w-0 truncate">{voice.source}</span> : null}
        <span className="tabular-nums">{agoLabel(voice.at, now, en)}</span>
      </span>
    </>
  );

  const box = "block min-w-0 flex-1 py-2 pl-2.5 pr-1.5 text-left transition-colors hover:bg-[#0e141c]";

  return (
    <div className="flex items-start gap-1 border-t" style={{ borderColor: RULE }}>
      {canFly ? (
        <button
          type="button"
          onClick={() => onOpenEvent(voice)}
          title={t.flyHint}
          aria-label={`${en ? voice.nameEn : voice.nameKo} · ${t.flyHint}`}
          className={box}
          data-key-voice-row
          data-key-voice-rank={voice.rank}
        >
          {inner}
        </button>
      ) : (
        <Link
          href={leaderPanelHref(voice.leaderId)}
          target="_blank"
          rel="noopener noreferrer"
          title={t.openPerson}
          aria-label={`${en ? voice.nameEn : voice.nameKo} · ${t.openPerson}`}
          className={box}
          data-key-voice-row
          data-key-voice-rank={voice.rank}
        >
          {inner}
        </Link>
      )}
      {voice.url ? (
        <a
          href={voice.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={en ? "Open the original in a new tab" : "원문을 새 탭으로 열기"}
          title={en ? "Original source" : "원문"}
          className="mt-2 flex h-5 w-5 shrink-0 items-center justify-center border font-mono text-micro leading-none transition-colors hover:border-cv-amber/55 hover:text-cv-amberText"
          style={{ borderColor: RULE, color: MUTED, marginRight: 4 }}
          data-key-voice-source
        >
          <span aria-hidden>↗</span>
        </a>
      ) : null}
    </div>
  );
}

export function KeyVoiceStrip({
  voices,
  total,
  en,
  now,
  onOpenEvent,
}: {
  /** 이미 지역·나라가 겹치지 않게 고른 목록 */
  voices: readonly KeyVoice[];
  /** 이번 창에 이름이 잡힌 사람 전체. 줄에 다 못 들어간 수를 알린다 */
  total: number;
  en: boolean;
  now: number;
  onOpenEvent: (voice: KeyVoice) => void;
}) {
  const t = keyVoiceLabels(en);
  if (voices.length === 0) return null;

  return (
    <section
      className="shrink-0 border-b"
      style={{ borderColor: RULE, background: PAPER }}
      aria-label={t.eyebrow}
      data-key-voices
    >
      <div className="flex items-baseline gap-1.5 px-3 pt-2">
        <span aria-hidden className="h-[6px] w-[6px] shrink-0 self-center" style={{ background: AMBER }} />
        <p className="font-mono text-micro font-bold uppercase tracking-[0.14em]" style={{ color: AMBER }}>
          {t.eyebrow}
        </p>
        <span className="font-mono text-micro tabular-nums" style={{ color: FAINT }}>
          {total}
        </span>
        <Link
          href="/leadership"
          className="ml-auto shrink-0 font-mono text-micro leading-none underline decoration-dotted underline-offset-2"
          style={{ color: MUTED }}
          title={en ? "Full org chart" : "조직도 전체 보기"}
        >
          {en ? "Org chart" : "조직도"}
        </Link>
      </div>
      <div className="pb-1">
        {voices.map((voice) => (
          <KeyVoiceRow key={voice.leaderId} voice={voice} en={en} now={now} onOpenEvent={onOpenEvent} />
        ))}
      </div>
    </section>
  );
}

export default KeyVoiceStrip;
