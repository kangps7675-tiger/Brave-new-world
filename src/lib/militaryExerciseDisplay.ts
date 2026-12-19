/**
 * 군사훈련 표시 문구 — 호버 카드·작은 콜아웃·전보 브리프가 같은 말을 쓰게 모은다.
 *
 * 좌표는 지명·훈련장 대표점이고 실제 훈련 경계가 아니다. 기간은 원문에 적힌 날짜만
 * 보여 주며, 날짜가 없으면 발표일이나 "활성"으로 적는다 — 확인되지 않은 수치는 만들지 않는다.
 */
import {
  EXERCISE_ACTOR_LABEL,
  EXERCISE_CONFIDENCE_LABEL,
  EXERCISE_DOMAIN_LABEL,
  exerciseDomain,
  type ExerciseDomain,
  type MilitaryExercise,
} from "@/lib/militaryExercises";

export type MilitaryExerciseRow = { label: string; value: string };

/** 긴 문구를 말줄임표로 자른다 — 콜아웃 한 줄이 화면을 덮지 않게. */
export function truncateExerciseText(text: string, max: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

function toDateOnly(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * 훈련 기간 한 줄 — "2026-09-07 ~ 09-11".
 * 시작·끝이 없으면 발표일("발표 12-18") 또는 "활성"으로 적는다.
 */
export function formatExercisePeriod(
  ex: Pick<MilitaryExercise, "startsAt" | "endsAt" | "announcedAt">,
  lang: "ko" | "en",
): string {
  const start = toDateOnly(ex.startsAt);
  const end = toDateOnly(ex.endsAt);
  if (start && end) {
    if (start.slice(0, 4) === end.slice(0, 4)) {
      return `${start} ~ ${end.slice(5)}`;
    }
    return `${start} ~ ${end}`;
  }
  if (start) return `${start} ~`;
  if (end) return `~ ${end}`;
  const announced = toDateOnly(ex.announcedAt);
  if (announced) {
    const md = announced.slice(5).replace("-", "-");
    return lang === "en" ? `Reported ${md}` : `발표 ${md}`;
  }
  return lang === "en" ? "Active" : "활성";
}

/** 참여국/행위자 — "한국·미국·일본" (en: "ROK, US, Japan"). 미상이면 "미상". */
export function exerciseActorsText(
  ex: Pick<MilitaryExercise, "actors">,
  lang: "ko" | "en",
): string {
  const names = ex.actors
    .map((actor) => {
      const label = EXERCISE_ACTOR_LABEL[actor];
      return label ? (lang === "en" ? label.en : label.ko) : null;
    })
    .filter((name): name is string => Boolean(name));
  if (names.length === 0) return lang === "en" ? "Unknown" : "미상";
  return names.join(lang === "en" ? ", " : "·");
}

export function exerciseDomainLabel(domain: ExerciseDomain, lang: "ko" | "en"): string {
  return EXERCISE_DOMAIN_LABEL[domain][lang === "en" ? "en" : "ko"];
}

export function exerciseConfidenceLabel(ex: Pick<MilitaryExercise, "confidence">, lang: "ko" | "en"): string {
  return EXERCISE_CONFIDENCE_LABEL[ex.confidence][lang === "en" ? "en" : "ko"];
}

/** 원문 출처 하나 — 링크가 있는 첫 출처를 고르고, 없으면 첫 출처 이름만 남긴다. */
export function exercisePrimarySource(ex: Pick<MilitaryExercise, "sources">): {
  name: string;
  url: string | null;
} | null {
  const withUrl = ex.sources.find((source) => source.name && source.url);
  if (withUrl) return { name: withUrl.name, url: withUrl.url ?? null };
  const first = ex.sources.find((source) => source.name);
  return first ? { name: first.name, url: first.url ?? null } : null;
}

export function exerciseSourcesLine(ex: Pick<MilitaryExercise, "sources">, max = 3): string {
  const names = ex.sources
    .map((source) => source.name.trim())
    .filter(Boolean)
    .slice(0, max);
  return names.join(" · ");
}

/** 호버 카드 — 훈련명 아래 라벨 행: 국가·위치·기간·출처·확인. */
export function militaryExerciseHoverRows(
  ex: MilitaryExercise,
  lang: "ko" | "en",
): MilitaryExerciseRow[] {
  const en = lang === "en";
  const sources = exerciseSourcesLine(ex, 3) || (en ? "—" : "—");
  return [
    { label: en ? "Actors" : "국가", value: exerciseActorsText(ex, lang) },
    { label: en ? "Place" : "위치", value: ex.locationLabel?.trim() || (en ? "—" : "—") },
    { label: en ? "Period" : "기간", value: formatExercisePeriod(ex, lang) },
    { label: en ? "Source" : "출처", value: sources },
    { label: en ? "Basis" : "확인", value: exerciseConfidenceLabel(ex, lang) },
  ];
}

/** 호버·브리프가 함께 쓰는 한 줄 — 좌표의 성격을 밝힌다. */
export function exerciseApproxNote(lang: "ko" | "en"): string {
  return lang === "en"
    ? "Approximate place reference — not an official exercise boundary"
    : "지명 기준 대략 위치 · 공식 훈련 경계 아님";
}

/** 전보 브리프 본문 한 단락용 요약 — 구분·참여국·위치·기간을 한데 적는다. */
export function exerciseBriefSummaryLine(ex: MilitaryExercise, lang: "ko" | "en"): string {
  const en = lang === "en";
  const domain = exerciseDomainLabel(exerciseDomain(ex), lang);
  const actors = exerciseActorsText(ex, lang);
  const period = formatExercisePeriod(ex, lang);
  const location = ex.locationLabel?.trim() || (en ? "Unknown" : "미상");
  return en
    ? `Type: ${domain} · Actors: ${actors} · Place: ${location} · Period: ${period}`
    : `구분: ${domain} · 참여국: ${actors} · 위치: ${location} · 기간: ${period}`;
}
