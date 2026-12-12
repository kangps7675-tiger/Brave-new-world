/**
 * 텔레그램 공개 채널 글에서 "전선 속보"로 올릴 것만 골라낸다.
 *
 * 채널마다 언어가 다르다(영어·우크라이나어·러시아어·한국어). 그래서 무기 단어와
 * 움직임 단어를 언어별로 함께 두고, 둘 다 걸릴 때만 통과시킨다. 무기 이야기만 하는
 * 정치 논평("드론 지원을 논의했다")이나, 움직임만 있는 일상 글은 여기서 걸러진다.
 *
 * 무기 이름이 여러 개 걸리면 미사일 > 유도폭탄 > 드론 순으로 센다.
 * 우크라이나 공군 발표처럼 한 문장에 "미사일 2발, 드론 30대"가 같이 오면
 * 더 큰 위협인 미사일로 묶는 편이 지도에서 읽기 쉽다.
 */

export type FrontlineKind = "missile" | "bomb" | "drone" | "shelling" | "front" | "alert";

export type FrontlineClassification = {
  kind: FrontlineKind;
  /** 화면서 근거로 보여 줄 표현 (원문 그대로) */
  cues: string[];
};

const MISSILE_RE =
  /\b(?:missiles?|ballistic|cruise missiles?|kalibrs?|kinzhals?|iskanders?|daggers?|s-300|s-400|atacms|himars|rockets?)\b|ракет|крилат|баліст|кинжал|калібр|искандер|іскандер|미사일|탄도|순항\s*미사일|극초음속/i;

/** 유도·활공폭탄과 항공 공습. 단독 "bomb"은 폭탄 테러와 섞여 넣지 않는다. */
const BOMB_RE =
  /\b(?:guided bombs?|glide bombs?|gliding bombs?|kabs?|umpk|fab-?\d{3,4}|airstrikes?|air strikes?|aerial bombs?)\b|(?<![\p{L}])каб[а-яіїєґ]*(?![\p{L}])|авіабомб|авиабомб|керован\w*\s*бомб|공습|항공\s*폭탄|유도\s*폭탄|활공\s*폭탄/iu;

const DRONE_RE =
  /\b(?:drones?|uavs?|shaheds?|gerans?|geran-\d+|fpv|loitering munitions?|unmanned (?:aerial|combat) vehicles?)\b|дрон|бпла|шахед|герань|безпілотн|беспилотн|무인기|드론|자폭\s*드론/i;

const SHELLING_RE =
  /\b(?:shell(?:ing|ed|s)?|artillery|mortar fire|grad|mlrs)\b|обстріл|обстрел|артилер|міномет|포격|방사포|다연장/i;

const FRONT_RE =
  /\b(?:front ?line|frontline|assault|offensive|clashes?|fighting|battles?|storming)\b|наступ|штурм|бої|бои|позиції|전선|교전|전투|돌격|진격/i;

/**
 * 움직임·위협 단어. 발사(launch)와 요격(intercept)·경보(alert)도 포함한다.
 * 이 단어가 없으면 "드론"이라는 낱말이 스쳐 간 글이라 올리지 않는다.
 */
const ACTION_RE =
  /\b(?:attack(?:s|ed|ing)?|strikes?|struck|hit|hits|impact(?:s|ed)?|explos\w*|damag\w*|destr\w*|launch(?:es|ed)?|fired|intercept\w*|shot down|downed|air[- ]?raid|siren|alert|heading|course|approach\w*|target\w*|shell\w*|bombard\w*|advance\w*|assault\w*|repel\w*|threat\w*)\b|атак|удар|вибух|пожеж|пошкодж|руйнуван|збит|перехоп|пуск|запуск|курс|руха|загроз|тривог|обстріл|наступ|공습|공격|타격|피격|폭발|화재|피해|격추|요격|발사|경보|진격|돌격/i;

/** 맞았거나 피해가 확인된 표현 — 있으면 "경보"가 아니라 타격 속보로 본다 */
const IMPACT_RE =
  /\b(?:struck|strikes?|hit|impact(?:s|ed)?|explos\w*|damag\w*|destroy\w*|ablaze|on fire|intercept\w*|shot down|downed|shell(?:ing|ed)?|bombard\w*)\b|удар|вибух|пожеж|пошкодж|руйнуван|збит|перехоп|ураз|атакован|обстріл|підірван|타격|피격|명중|폭발|화재|파손|파괴|격추|요격/i;

/** 아직 맞지 않았고 다가오는 중이라는 표현 — 드론·미사일 경보에 쓴다 */
const THREAT_RE =
  /\b(?:over|above|toward|towards|heading|course|approach\w*|incoming|air[- ]?raid|siren|alert|warning)\b|(?<![\p{L}])над(?![\p{L}])|(?<![\p{L}])повз(?![\p{L}])|курс|напрям|руха|тривог|загроз|наближ|경보|접근|진입|비행|향해/iu;

/**
 * 하루 전선 전체를 요약한 글은 한 지점 사건이 아니다 — 올리지 않는다.
 * (예: "Оперативна інформація станом на 08:00 ..." — 여러 방향의 교전을 묶은 발표)
 */
const ROUNDUP_RE =
  /Оперативна\s+інформація|Operational\s+information|Загальні\s+бойові\s+втрати|Total\s+combat\s+losses|збито\s*\/\s*подавлено|Збито\s*\/\s*подавлено|протягом\s+доби/i;

function hits(re: RegExp, text: string): string[] {
  const global = new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`);
  return [...new Set([...text.matchAll(global)].map((m) => m[0].trim()).filter(Boolean))].slice(0, 3);
}

/** 하루치 정리 발표인가 — 한 지점 사건이 아니므로 전선 속보 목록에 올리지 않는다 */
export function isFrontlineRoundup(text: string): boolean {
  return ROUNDUP_RE.test(text ?? "");
}

/**
 * 이 글을 전선 속보로 올릴지, 올린다면 어느 갈래인지.
 * 무기 단어와 움직임 단어가 둘 다 있어야 통과한다.
 * 피해·명중 표현이 없고 "다가오는 중"만 있으면 `alert`(경보)로 묶는다 —
 * 우크라이나 공군의 "БпЛА над містом" 같은 글이 여기 들어간다. 맞은 곳으로 읽으면 안 된다.
 */
export function classifyFrontlineText(text: string): FrontlineClassification | null {
  const blob = text?.trim();
  if (!blob || blob.length < 12) return null;
  if (isFrontlineRoundup(blob)) return null;

  const missile = hits(MISSILE_RE, blob);
  const bomb = hits(BOMB_RE, blob);
  const drone = hits(DRONE_RE, blob);
  const shelling = hits(SHELLING_RE, blob);
  const front = hits(FRONT_RE, blob);

  const weapon = missile.length
    ? { kind: "missile" as const, cues: missile }
    : bomb.length
      ? { kind: "bomb" as const, cues: bomb }
      : drone.length
        ? { kind: "drone" as const, cues: drone }
        : shelling.length
          ? { kind: "shelling" as const, cues: shelling }
          : front.length
            ? { kind: "front" as const, cues: front }
            : null;
  if (!weapon) return null;

  const impact = hits(IMPACT_RE, blob);
  if (impact.length > 0) return { kind: weapon.kind, cues: [...weapon.cues, ...impact].slice(0, 4) };

  const action = hits(ACTION_RE, blob);
  // 포격·전선 교전은 "경보"로 읽을 자리가 없다 — 움직임 단어가 있을 때만 통과
  if (weapon.kind === "shelling" || weapon.kind === "front") {
    return action.length > 0 ? { kind: weapon.kind, cues: [...weapon.cues, ...action].slice(0, 4) } : null;
  }

  // 아직 맞지 않았고 다가오는 중 — 어떤 무기인지보다 "경보"라는 사실이 중요하다
  const threat = hits(THREAT_RE, blob);
  if (threat.length === 0 && action.length === 0) return null;
  return { kind: "alert", cues: [...weapon.cues, ...threat, ...action].slice(0, 4) };
}

/** 채널 글에서 제목 한 줄을 만든다 — 첫 줄, 없으면 앞부분. */
export function frontlineTitle(text: string, max = 140): string {
  const lines = text
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const first = lines[0] ?? "";
  if (first.length <= max) return first;
  const cut = first.slice(0, max);
  const boundary = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "), cut.lastIndexOf(" "));
  return `${(boundary > max * 0.6 ? cut.slice(0, boundary) : cut).trim()}…`;
}
