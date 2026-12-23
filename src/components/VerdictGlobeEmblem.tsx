"use client";

import { useId } from "react";

/**
 * CrossCheckGlobe C안 — 위성 궤도 크레스트 엠블럼(순수 벡터 SVG).
 *
 * 2026-12-21 시안 `downloads/vg-emblem-c-orbit.png`를 그대로 옮겼다.
 * 지구본 경위선 + 교차하는 위성 궤도 2개 + 네 모서리 타겟팅 브래킷 +
 * 다크 터미널 톤 — 스틸 슬레이트(#cbd5e1) · 딥 앰버(#d97706) · 브론즈(#b45309) 포인트.
 * (2026-12-21 사용자 피드백 "엠블럼 다크한게 나을 듯"으로 밝은 화이트·선명한 앰버에서
 * 한 톤 이상 눌러 어두운 배경에 묵직하게 가라앉힌다. 선 굵기와 구조는 그대로라
 * 위성 궤도·지구본·브래킷 실루엣은 유지된다.)
 *
 * - `variant="compact"` : 상단 바처럼 40~64px로 작게 놓는 자리용. 선을 굵게 하고
 *   잔가지를 덜어 작은 크기에서도 지구본·궤도·브래킷이 또렷하게 읽히게 했다.
 * - `variant="detail"`  : 큰 자리(공유 카드·포스터 등)용. 참조 이미지의 가는 선과
 *   자잘한 눈금·훅·점 노드를 모두 살린다.
 * - `VerdictGlobeEmblem` : 심볼 아래에 `CROSSCHECKGLOBE` / 괘선·앰버 눈금 / `FACT TERMINAL`
 *   각인을 붙인 전체 크레스트.
 */

const WHITE = "#cbd5e1";
const AMBER = "#d97706";
const AMBER_DEEP = "#b45309";
const SLATE = "#94a3b8";
const NODE_BG = "#0a1220";

export type VerdictGlobeEmblemVariant = "compact" | "detail";

const FONT_SANS =
  "var(--font-wanted), 'Wanted Sans Variable', 'Wanted Sans', ui-sans-serif, system-ui, sans-serif";

/** 오른쪽 위 기준 각도(도, CCW)에서 원호 위의 점. 90°가 위, 0°가 오른쪽. */
function polar(r: number, deg: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [120 + r * Math.cos(a), 120 - r * Math.sin(a)];
}

function arcPath(r: number, a0: number, a1: number): string {
  const [x0, y0] = polar(r, a0);
  const [x1, y1] = polar(r, a1);
  const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
  // 수학 각도(위 방향 CCW)가 양수 방향이면 SVG y-down 좌표에서는 sweep=0이다.
  const sweep = a1 < a0 ? 1 : 0;
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} ${sweep} ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

function radialPath(r0: number, r1: number, deg: number): string {
  const [x0, y0] = polar(r0, deg);
  const [x1, y1] = polar(r1, deg);
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} L ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

/** 4개 방위(위·아래·오른쪽·왼쪽) 대칭으로 반복할 때 쓰는 거울 변환 4종. */
const MIRROR_TRANSFORMS = [
  { key: "tl", transform: "translate(0,0) scale(1,1)" },
  { key: "tr", transform: "translate(240,0) scale(-1,1)" },
  { key: "bl", transform: "translate(0,240) scale(1,-1)" },
  { key: "br", transform: "translate(240,240) scale(-1,-1)" },
] as const;

/** 위성 궤도 타원(rx 94 · ry 19)을 rot도 돌린 자리에서 궤도 매개변수 t의 점. */
function orbitPoint(rot: number, t: number): [number, number] {
  const x = 94 * Math.cos(t);
  const y = 19 * Math.sin(t);
  const a = (rot * Math.PI) / 180;
  return [
    120 + x * Math.cos(a) - y * Math.sin(a),
    120 + x * Math.sin(a) + y * Math.cos(a),
  ];
}

const ORBIT_ROTS = [34, -34] as const;

/** 궤도 끝의 위성 점 4개(흰색 채움). */
const ORBIT_TIP_DOTS = ORBIT_ROTS.flatMap((rot) =>
  [0, Math.PI].map((t, i) => {
    const [cx, cy] = orbitPoint(rot, t);
    return { key: `${rot}-${i}`, cx, cy };
  }),
);

/** 상단 부근 작은 위성 점 2개. */
function dotOnOrbit(key: string, rot: number, t: number) {
  const [cx, cy] = orbitPoint(rot, t);
  return { key, cx, cy };
}
const ORBIT_SMALL_DOTS = [
  dotOnOrbit("up-r", 34, -Math.PI / 2 + 0.55),
  dotOnOrbit("up-l", -34, Math.PI / 2 + 0.55),
];

/** 궤도 위 앰버 점 노드 4개(참조 이미지의 둥근 앰버 표식 자리). */
const AMBER_NODES = [
  { cx: 153.5, cy: 78.2 },
  { cx: 173.4, cy: 137.2 },
  { cx: 80.4, cy: 164.8 },
  { cx: 90.2, cy: 80.1 },
] as const;

type SymbolProps = {
  variant?: VerdictGlobeEmblemVariant;
  className?: string;
  /** 주면 접근성 이름이 붙는다. 없으면 장식으로 보고 aria-hidden 처리한다. */
  title?: string;
};

function SymbolShape({ variant, clipId }: { variant: VerdictGlobeEmblemVariant; clipId: string }) {
  const compact = variant === "compact";

  if (compact) {
    return (
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        {/* 동심 원호 — 방위마다 흰 원호 1개 + 앰버 원호 2조각 */}
        {[90, 270].map((base) => (
          <g key={`arc-tb-${base}`}>
            <path d={arcPath(105, base - 36, base + 36)} stroke={WHITE} strokeWidth={4.6} />
            <path d={arcPath(86, base + 7, base + 26)} stroke={AMBER} strokeWidth={4.8} />
            <path d={arcPath(86, base - 26, base - 7)} stroke={AMBER} strokeWidth={4.8} />
          </g>
        ))}
        {[0, 180].map((base) => (
          <g key={`arc-lr-${base}`}>
            <path d={arcPath(105, base - 32, base + 32)} stroke={WHITE} strokeWidth={4.6} />
            <path d={arcPath(86, base + 7, base + 24)} stroke={AMBER} strokeWidth={4.8} />
            <path d={arcPath(86, base - 24, base - 7)} stroke={AMBER} strokeWidth={4.8} />
          </g>
        ))}

        {/* 방위 앰버 십자 눈금 */}
        {[0, 90, 180, 270].map((deg) => (
          <path key={`tick-${deg}`} d={radialPath(94, 115, deg)} stroke={AMBER} strokeWidth={4.6} />
        ))}

        {/* 네 모서리 타겟팅 브래킷 — 두꺼운 흰 L + 안쪽 앰버 L */}
        {MIRROR_TRANSFORMS.map(({ key, transform }) => (
          <g key={`corner-${key}`} transform={transform}>
            <path
              d="M 46 16 L 12 16 L 12 48"
              stroke={WHITE}
              strokeWidth={9.5}
              strokeLinecap="butt"
              strokeLinejoin="miter"
            />
            <path
              d="M 46 24 L 24 24 L 24 54"
              stroke={AMBER_DEEP}
              strokeWidth={4.2}
              strokeLinecap="butt"
              strokeLinejoin="miter"
            />
          </g>
        ))}

        {/* 지구본 경위선 */}
        <g clipPath={`url(#${clipId})`}>
          <g stroke={WHITE} strokeWidth={4.0}>
            <ellipse cx="120" cy="120" rx="32" ry="72" />
            <line x1="48" y1="120" x2="192" y2="120" />
            <line x1="120" y1="48" x2="120" y2="192" />
          </g>
          <g stroke={AMBER} strokeWidth={4.4}>
            <ellipse cx="120" cy="120" rx="54" ry="72" />
            <ellipse cx="120" cy="66" rx="60" ry="12" />
            <ellipse cx="120" cy="174" rx="60" ry="12" />
          </g>
        </g>
        <circle cx="120" cy="120" r="72" stroke={WHITE} strokeWidth={4.6} />

        {/* 교차하는 위성 궤도 2개 */}
        <g stroke={WHITE} strokeWidth={3.8}>
          {ORBIT_ROTS.map((rot) => (
            <ellipse
              key={`orbit-${rot}`}
              cx="120"
              cy="120"
              rx="94"
              ry="19"
              transform={`rotate(${rot} 120 120)`}
            />
          ))}
        </g>

        {/* 위성 점 */}
        {ORBIT_TIP_DOTS.map(({ key, cx, cy }) => (
          <circle key={`tip-${key}`} cx={cx.toFixed(2)} cy={cy.toFixed(2)} r={5.6} fill={WHITE} stroke="none" />
        ))}
        {AMBER_NODES.map(({ cx, cy }) => (
          <circle key={`node-${cx}-${cy}`} cx={cx} cy={cy} r={4.6} fill={AMBER} stroke="none" />
        ))}
      </g>
    );
  }

  // ── detail : 참조 이미지의 가는 선·눈금·훅을 모두 살린 판 ──
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      {/* 동심 원호 */}
      {[90, 270].map((base) => (
        <g key={`arc-tb-${base}`}>
          <path d={arcPath(106, base - 38, base + 38)} stroke={WHITE} strokeWidth={1.5} />
          <path d={arcPath(95, base - 31, base + 31)} stroke={WHITE} strokeWidth={1.5} />
        </g>
      ))}
      {[0, 180].map((base) => (
        <g key={`arc-lr-${base}`}>
          <path d={arcPath(106, base - 33, base + 33)} stroke={WHITE} strokeWidth={1.5} />
          <path d={arcPath(95, base - 27, base + 27)} stroke={WHITE} strokeWidth={1.5} />
        </g>
      ))}
      {[0, 90, 180, 270].map((base) => (
        <g key={`arc-amber-${base}`}>
          <path d={arcPath(85, base + 4, base + 24)} stroke={AMBER} strokeWidth={1.6} />
          <path d={arcPath(85, base - 24, base - 4)} stroke={AMBER} strokeWidth={1.6} />
        </g>
      ))}

      {/* 대각선 눈금 3개 — 오른쪽 위와 왼쪽 아래에만 */}
      {[40, 45, 50].map((deg) => (
        <g key={`diag-${deg}`}>
          <path d={radialPath(108, 114, deg)} stroke={AMBER_DEEP} strokeWidth={1.5} />
          <path d={radialPath(108, 114, deg + 180)} stroke={AMBER_DEEP} strokeWidth={1.5} />
        </g>
      ))}

      {/* 방위 앰버 십자 눈금 */}
      {[0, 90, 180, 270].map((deg) => (
        <path key={`tick-${deg}`} d={radialPath(90, 115, deg)} stroke={AMBER} strokeWidth={1.8} />
      ))}

      {/* 방위 옆 흰 훅 + 앰버 짧은 선 (4방위 대칭) */}
      {MIRROR_TRANSFORMS.map(({ key, transform }) => (
        <g key={`hook-${key}`} transform={transform}>
          <path d="M 97 17 L 112 17 L 112 8" stroke={WHITE} strokeWidth={1.5} />
          <path d="M 99 13 L 110 13" stroke={AMBER_DEEP} strokeWidth={1.4} />
        </g>
      ))}

      {/* 좌우 방위 훅 (위·아래 절반 모양) */}
      {MIRROR_TRANSFORMS.map(({ key, transform }) => (
        <g key={`side-hook-${key}`} transform={transform}>
          <path d="M 14.5 113 L 20.5 113 L 20.5 100" stroke={WHITE} strokeWidth={1.5} />
          <path d="M 16.5 113 L 16.5 104" stroke={AMBER_DEEP} strokeWidth={1.4} />
        </g>
      ))}

      {/* 모서리 타겟팅 브래킷 */}
      {MIRROR_TRANSFORMS.map(({ key, transform }) => (
        <g key={`corner-${key}`} transform={transform}>
          <path
            d="M 47 17 L 14 17 L 14 50"
            stroke={WHITE}
            strokeWidth={3.6}
            strokeLinecap="butt"
            strokeLinejoin="miter"
          />
          <path d="M 47 17 L 98 17 L 107 6" stroke={WHITE} strokeWidth={1.5} />
          <path d="M 14 50 L 14 69 L 6 80" stroke={WHITE} strokeWidth={1.5} />
          <path d="M 47 22.5 L 21.5 22.5 L 21.5 54" stroke={AMBER_DEEP} strokeWidth={1.5} />
          <path
            d="M 24.5 33.5 H 28.5 M 33.5 33.5 H 37.5 M 31 27 V 31 M 31 36 V 40"
            stroke={AMBER_DEEP}
            strokeWidth={1.5}
          />
        </g>
      ))}

      {/* 지구본 경위선 */}
      <g clipPath={`url(#${clipId})`}>
        <g stroke={WHITE} strokeWidth={1.4}>
          <ellipse cx="120" cy="120" rx="28" ry="74" />
          <ellipse cx="120" cy="120" rx="66" ry="74" />
          <ellipse cx="120" cy="90" rx="61" ry="12" />
          <ellipse cx="120" cy="150" rx="61" ry="12" />
          <ellipse cx="120" cy="55" rx="33" ry="6.5" />
          <ellipse cx="120" cy="185" rx="33" ry="6.5" />
          <line x1="46" y1="120" x2="194" y2="120" />
          <line x1="120" y1="46" x2="120" y2="194" />
        </g>
        <g stroke={AMBER} strokeWidth={1.5}>
          <ellipse cx="120" cy="120" rx="52" ry="74" />
          <ellipse cx="120" cy="66" rx="62" ry="12.5" />
          <ellipse cx="120" cy="174" rx="62" ry="12.5" />
        </g>
      </g>
      <circle cx="120" cy="120" r="74" stroke={WHITE} strokeWidth={1.9} />

      {/* 회색 점선 궤도 */}
      <ellipse
        cx="120"
        cy="120"
        rx="69"
        ry="18"
        transform="rotate(-8 120 120)"
        stroke={SLATE}
        strokeWidth={1.2}
        strokeDasharray="4.5 4.5"
        opacity={0.62}
      />

      {/* 교차하는 위성 궤도 2개 */}
      <g stroke={WHITE} strokeWidth={1.3}>
        {ORBIT_ROTS.map((rot) => (
          <ellipse
            key={`orbit-${rot}`}
            cx="120"
            cy="120"
            rx="94"
            ry="19"
            transform={`rotate(${rot} 120 120)`}
          />
        ))}
      </g>

      {/* 위성 점 */}
      {ORBIT_TIP_DOTS.map(({ key, cx, cy }) => (
        <circle key={`tip-${key}`} cx={cx.toFixed(2)} cy={cy.toFixed(2)} r={3.2} fill={WHITE} stroke="none" />
      ))}
      {ORBIT_SMALL_DOTS.map(({ key, cx, cy }) => (
        <circle key={`small-${key}`} cx={cx.toFixed(2)} cy={cy.toFixed(2)} r={2.0} fill={WHITE} stroke="none" />
      ))}
      {AMBER_NODES.map(({ cx, cy }) => (
        <circle key={`node-${cx}-${cy}`} cx={cx} cy={cy} r={2.7} fill={NODE_BG} stroke={AMBER} strokeWidth={1.5} />
      ))}
      <circle cx="92" cy="92" r="2.2" fill={WHITE} stroke="none" />
      <circle cx="146" cy="92" r="2.7" fill={NODE_BG} stroke={WHITE} strokeWidth={1.5} />
    </g>
  );
}

/** 상단 바·모바일 게이트에 놓는 심볼 단독 SVG (viewBox 0 0 240 240). */
export function VerdictGlobeEmblemSymbol({
  variant = "compact",
  className,
  title,
}: SymbolProps) {
  const clipId = `${useId().replace(/[^a-zA-Z0-9_-]/g, "")}-vg-globe`;
  return (
    <svg
      viewBox="0 0 240 240"
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      data-vg-emblem-symbol={variant}
    >
      <defs>
        <clipPath id={clipId}>
          <circle cx="120" cy="120" r={variant === "compact" ? 72 : 74} />
        </clipPath>
      </defs>
      <SymbolShape variant={variant} clipId={clipId} />
    </svg>
  );
}

/**
 * 전체 크레스트 — 심볼 아래에 `CROSSCHECKGLOBE`, 앰버 눈금이 달린 괘선,
 * 그리고 앰버 `FACT TERMINAL` 각인을 얹은 순수 벡터 엠블럼.
 */
export function VerdictGlobeEmblem({
  variant = "detail",
  className,
  title = "CrossCheckGlobe — FACT TERMINAL",
}: {
  variant?: VerdictGlobeEmblemVariant;
  className?: string;
  title?: string;
}) {
  const clipId = `${useId().replace(/[^a-zA-Z0-9_-]/g, "")}-vg-globe`;
  return (
    <svg
      viewBox="0 0 280 344"
      className={className}
      role="img"
      aria-label={title}
      data-vg-emblem-crest={variant}
    >
      <title>{title}</title>
      <defs>
        <clipPath id={clipId}>
          <circle cx="120" cy="120" r={variant === "compact" ? 72 : 74} />
        </clipPath>
      </defs>
      <g transform="translate(20,0)">
        <SymbolShape variant={variant} clipId={clipId} />
      </g>
      <text
        x="140"
        y="284"
        textAnchor="middle"
        fill={WHITE}
        style={{ fontFamily: FONT_SANS }}
        fontSize="22"
        fontWeight="800"
        letterSpacing="1.6"
      >
        CROSSCHECKGLOBE
      </text>
      <g aria-hidden="true">
        <line x1="20" y1="296" x2="260" y2="296" stroke={WHITE} strokeOpacity="0.45" strokeWidth="1.2" />
        <line x1="70" y1="296" x2="70" y2="304" stroke={AMBER} strokeWidth="1.6" />
        <line x1="210" y1="296" x2="210" y2="304" stroke={AMBER} strokeWidth="1.6" />
      </g>
      <text
        x="140"
        y="326"
        textAnchor="middle"
        fill={AMBER}
        style={{ fontFamily: FONT_SANS }}
        fontSize="14"
        fontWeight="600"
        letterSpacing="6"
      >
        FACT TERMINAL
      </text>
    </svg>
  );
}
