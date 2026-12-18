"use client";

import type { ReactNode } from "react";

export type AgencySealKind = "dod" | "ofac" | "federal-register" | "generic";

type SealInput = {
  sourceId?: string | null;
  source?: string | null;
  agency?: string | null;
};

type SealSpec = {
  /** 바탕 잉크 — 기관을 가르는 주색 */
  primary: string;
  /** 보조 잉크 — 별·테두리·문장 장식 */
  accent: string;
  /** 위쪽 고리 문장 */
  top: string;
  /** 아래쪽 고리 문장 */
  bottom: string;
};

const SEAL_SPEC: Record<AgencySealKind, SealSpec> = {
  dod: {
    primary: "#1b365d",
    accent: "#8f6f2b",
    top: "UNITED STATES · DEPT. OF DEFENSE",
    bottom: "OFFICIAL DISPATCH · U.S.A.",
  },
  ofac: {
    primary: "#1b4d3e",
    accent: "#8f6f2b",
    top: "U.S. TREASURY · OFAC",
    bottom: "OFFICE OF FOREIGN ASSETS CONTROL",
  },
  "federal-register": {
    primary: "#6b1d2f",
    accent: "#1b365d",
    top: "FEDERAL REGISTER · U.S.A.",
    bottom: "OFFICIAL JOURNAL · U.S.A.",
  },
  generic: {
    primary: "#2e2920",
    accent: "#6b6150",
    top: "U.S. FEDERAL OFFICIAL RECORD",
    bottom: "PRIMARY SOURCE · PUBLIC COPY",
  },
};

/**
 * 발행 기관 문자열에서 문장 종류를 고른다.
 * sourceId가 세 출처 중 하나면 그대로 쓰고, 없거나 낯선 값이면 출처·기관 이름을 읽어 고른다.
 */
export function resolveAgencySealKind({ sourceId, source, agency }: SealInput): AgencySealKind {
  const id = (sourceId ?? "").trim().toLowerCase();
  if (id === "dod" || id === "ofac" || id === "federal-register") return id;

  const text = `${sourceId ?? ""} ${source ?? ""} ${agency ?? ""}`;
  if (/\b(ofac|office of foreign assets control)\b/i.test(text) || /\btreasury\b/i.test(text)) return "ofac";
  if (/\b(dod|department of defense|department of war|war\.gov|pentagon)\b/i.test(text)) return "dod";
  if (/\bfederal register\b/i.test(text)) return "federal-register";
  return "generic";
}

/** 5각 별 하나를 path 문자열로 만든다. */
function starPath(cx: number, cy: number, outer: number, inner: number): string {
  const points: string[] = [];
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? outer : inner;
    const angle = ((-90 + i * 36) * Math.PI) / 180;
    points.push(`${(cx + r * Math.cos(angle)).toFixed(2)} ${(cy + r * Math.sin(angle)).toFixed(2)}`);
  }
  return `M${points.join(" L")} Z`;
}

/** 반지름 50.5 고리 위·아래 호. 가운데 정렬한 문장을 얹는다. */
const TOP_ARC = "M 10.6 49.5 A 50.5 50.5 0 0 1 109.4 49.5";
const BOTTOM_ARC = "M 10.6 70.5 A 50.5 50.5 0 0 0 109.4 70.5";
const RING_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

function SealFrame({ spec, kind, children }: { spec: SealSpec; kind: AgencySealKind; children: ReactNode }) {
  const topId = `agency-seal-${kind}-top`;
  const bottomId = `agency-seal-${kind}-bottom`;

  return (
    <g>
      <defs>
        <path id={topId} d={TOP_ARC} />
        <path id={bottomId} d={BOTTOM_ARC} />
      </defs>

      {/* 이중 링 */}
      <circle cx={60} cy={60} r={57.5} fill="none" stroke={spec.primary} strokeWidth={1.6} />
      <circle cx={60} cy={60} r={55.3} fill="none" stroke={spec.primary} strokeWidth={0.7} />
      <circle cx={60} cy={60} r={42.5} fill="none" stroke={spec.primary} strokeWidth={1.3} />
      <circle cx={60} cy={60} r={40.5} fill="none" stroke={spec.primary} strokeWidth={0.6} />

      {/* 고리 문장 */}
      <text
        fill={spec.primary}
        fontSize={5.8}
        fontWeight={700}
        letterSpacing={0.5}
        fontFamily={RING_FONT}
        textAnchor="middle"
      >
        <textPath href={`#${topId}`} startOffset="50%">
          {spec.top}
        </textPath>
      </text>
      <text
        fill={spec.primary}
        fontSize={5.8}
        fontWeight={700}
        letterSpacing={0.5}
        fontFamily={RING_FONT}
        textAnchor="middle"
      >
        <textPath href={`#${bottomId}`} startOffset="50%">
          {spec.bottom}
        </textPath>
      </text>

      {/* 좌우 구분 별 */}
      <path d={starPath(7.1, 60, 2.2, 0.95)} fill={spec.accent} />
      <path d={starPath(112.9, 60, 2.2, 0.95)} fill={spec.accent} />

      {children}
    </g>
  );
}

function DodEmblem({ spec }: { spec: SealSpec }) {
  const { primary, accent } = spec;
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      {/* 날개 깃 */}
      <g fill="none" stroke={primary} strokeWidth={1.7}>
        <path d="M37 49 C33 46.5 29 44 25.2 41" />
        <path d="M36.5 55 C32 53.2 28 51 24.6 48.4" />
        <path d="M37 61 C32.5 60.2 28.4 58.8 25 56.8" />
        <path d="M83 49 C87 46.5 91 44 94.8 41" />
        <path d="M83.5 55 C88 53.2 92 51 95.4 48.4" />
        <path d="M83 61 C87.5 60.2 91.6 58.8 95 56.8" />
      </g>
      {/* 방패 */}
      <path
        d="M60 30 L84 38 V58 C84 72.5 73 83.5 60 90 C47 83.5 36 72.5 36 58 V38 Z"
        fill="none"
        stroke={primary}
        strokeWidth={2.2}
      />
      <path
        d="M60 34.4 L80.4 41 V58 C80.4 69.8 71.4 79.4 60 85.4 C48.6 79.4 39.6 69.8 39.6 58 V41 Z"
        fill="none"
        stroke={accent}
        strokeWidth={0.9}
      />
      <path d={starPath(60, 50, 7, 2.9)} fill={accent} />
      <path d="M50 68.5 L60 74.5 L70 68.5" fill="none" stroke={accent} strokeWidth={2} />
      <path d="M51.5 76 L60 81 L68.5 76" fill="none" stroke={accent} strokeWidth={1.5} />
    </g>
  );
}

function OfacEmblem({ spec }: { spec: SealSpec }) {
  const { primary, accent } = spec;
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      {/* 방패 */}
      <path
        d="M60 29 L84 37 V58 C84 72.5 73 83.5 60 91 C47 83.5 36 72.5 36 58 V37 Z"
        fill="none"
        stroke={primary}
        strokeWidth={2.2}
      />
      <path
        d="M60 33.4 L80.4 40 V58 C80.4 69.8 71.4 79.4 60 86.4 C48.6 79.4 39.6 69.8 39.6 58 V40 Z"
        fill="none"
        stroke={accent}
        strokeWidth={0.9}
      />
      {/* 열쇠 — 고리·자루·이빨 */}
      <circle cx={60} cy={41} r={3.4} fill="none" stroke={accent} strokeWidth={1.7} />
      <path d="M60 44.4 V75" fill="none" stroke={accent} strokeWidth={1.7} />
      <path d="M60 66.5 H64.4 V71.5 H60" fill="none" stroke={accent} strokeWidth={1.6} />
      {/* 천칭 */}
      <path d="M44 50 H76" fill="none" stroke={accent} strokeWidth={2} />
      <circle cx={60} cy={50} r={2.1} fill={accent} />
      <g fill="none" stroke={accent} strokeWidth={1.4}>
        <path d="M44 50 L39.6 58.5" />
        <path d="M44 50 L48.4 58.5" />
        <path d="M38.6 58.5 Q44 64 49.4 58.5" />
        <path d="M76 50 L71.6 58.5" />
        <path d="M76 50 L80.4 58.5" />
        <path d="M70.6 58.5 Q76 64 81.4 58.5" />
      </g>
      {/* 받침 */}
      <path d="M53.5 75 H66.5" fill="none" stroke={accent} strokeWidth={1.8} />
      <path d="M50.5 79.5 H69.5" fill="none" stroke={accent} strokeWidth={1.6} />
    </g>
  );
}

function Leaf({ x, y, rotate }: { x: number; y: number; rotate: number }) {
  return (
    <path
      d="M0 0 C1.8 -2.2 4.6 -2.2 6.4 0 C4.6 2.2 1.8 2.2 0 0 Z"
      transform={`translate(${x} ${y}) rotate(${rotate})`}
    />
  );
}

function FederalRegisterEmblem({ spec }: { spec: SealSpec }) {
  const { primary, accent } = spec;
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      {/* 독수리 — 펼친 날개와 머리 */}
      <path
        d="M60 43 L36 30.5 L40.5 36.5 L35 36.5 L42.5 41.5 L38 42.5 L46 46 L43.5 49 L52 48.2 L60 50 L68 48.2 L76.5 49 L74 46 L82 42.5 L77.5 41.5 L85 36.5 L79.5 36.5 L84 30.5 Z"
        fill={primary}
      />
      <path d="M58.6 38.5 L56.8 49.5 L63.2 49.5 L61.4 38.5 Z" fill={primary} />
      <circle cx={60} cy={35.6} r={2.7} fill={primary} />
      <path d="M62.2 35.5 L66 36.7 L62.2 37.9 Z" fill={primary} />

      {/* 공식 문서 */}
      <path d="M46 54 H66 L74 62 V88 H46 Z" fill="none" stroke={primary} strokeWidth={2} />
      <path d="M66 54 V62 H74" fill="none" stroke={primary} strokeWidth={1.4} />
      <g fill="none" stroke={accent} strokeWidth={1.2}>
        <path d="M50.5 67 H69.5" />
        <path d="M50.5 72 H69.5" />
        <path d="M50.5 77 H66" />
        <path d="M50.5 82 H62" />
      </g>

      {/* 월계수 가지 */}
      <g fill="none" stroke={accent} strokeWidth={1.3}>
        <path d="M44.5 86 C37 81 32 71 32.5 59" />
        <path d="M75.5 86 C83 81 88 71 87.5 59" />
      </g>
      <g fill={accent}>
        <Leaf x={42} y={83} rotate={140} />
        <Leaf x={38.5} y={77.5} rotate={165} />
        <Leaf x={35} y={71} rotate={195} />
        <Leaf x={33} y={64.5} rotate={220} />
        <Leaf x={78} y={83} rotate={40} />
        <Leaf x={81.5} y={77.5} rotate={15} />
        <Leaf x={85} y={71} rotate={-15} />
        <Leaf x={87} y={64.5} rotate={-40} />
      </g>
    </g>
  );
}

function GenericEmblem({ spec }: { spec: SealSpec }) {
  const { primary, accent } = spec;
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      <path d="M44 31 H68 L78 41 V89 H44 Z" fill="none" stroke={primary} strokeWidth={2} />
      <path d="M68 31 V41 H78" fill="none" stroke={primary} strokeWidth={1.4} />
      <g fill="none" stroke={accent} strokeWidth={1.2}>
        <path d="M49 49 H70" />
        <path d="M49 54 H70" />
        <path d="M49 77 H68" />
        <path d="M49 82 H62" />
      </g>
      <circle cx={60} cy={65} r={11} fill="none" stroke={accent} strokeWidth={1.3} />
      <path d={starPath(60, 65, 8, 3.3)} fill={primary} />
    </g>
  );
}

const EMBLEM: Record<AgencySealKind, (props: { spec: SealSpec }) => JSX.Element> = {
  dod: DodEmblem,
  ofac: OfacEmblem,
  "federal-register": FederalRegisterEmblem,
  generic: GenericEmblem,
};

export type OfficialAgencySealProps = SealInput & {
  className?: string;
};

/**
 * A4 공식 전보 머리말에 찍는 기관별 인쇄 문장.
 *
 * 발행 기관마다 다른 잉크색과 그림(국방부 방패·별·날개, OFAC 천칭·열쇠·방패,
 * 연방관보 문서·독수리·월계수, 그 밖의 기관은 기본 공문서 문장)을 쓴다.
 * 미색 종이에 스며든 공문서 인쇄처럼 opacity 90%와 multiply 혼합으로 얹는다.
 */
export function OfficialAgencySeal({ sourceId, source, agency, className }: OfficialAgencySealProps) {
  const kind = resolveAgencySealKind({ sourceId, source, agency });
  const spec = SEAL_SPEC[kind];
  const Emblem = EMBLEM[kind];

  return (
    <svg
      viewBox="0 0 120 120"
      className={className}
      data-agency-seal={kind}
      focusable="false"
      aria-hidden="true"
      style={{ opacity: 0.9, mixBlendMode: "multiply" }}
    >
      <SealFrame spec={spec} kind={kind}>
        <Emblem spec={spec} />
      </SealFrame>
    </svg>
  );
}
