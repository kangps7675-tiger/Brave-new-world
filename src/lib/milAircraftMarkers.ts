import type { MilitaryAircraft } from "@/data/geoTypes";
import { MIL_AIRCRAFT_MARKER_ICON_SIZE } from "@/data/milAircraftSilhouettes";
import {
  classifyMilAircraft,
  milAircraftRoleLabel,
  type MilAircraftKindInfo,
} from "@/lib/milAircraftKind";
import { strategicReconById } from "@/lib/globalMissileWatch";
import { milAircraftIconSvg } from "@/lib/milAircraftIcon";
import { MARKER_DOC_HIDDEN_ATTR, bindMarkerDocumentHidden } from "@/lib/markerDocumentHidden";

export const MIL_AIRCRAFT_MARKER_ROOT_CLASS = "mil-aircraft-marker-root";

let stylesReady = false;

function ensureMilMarkerStyles() {
  if (stylesReady || typeof document === "undefined") return;
  stylesReady = true;
  bindMarkerDocumentHidden();
  const style = document.createElement("style");
  style.setAttribute("data-mil-aircraft-markers", "1");
  style.textContent = `
    .${MIL_AIRCRAFT_MARKER_ROOT_CLASS} .mil-aircraft-icon-wrap {
      line-height: 0;
    }
    .${MIL_AIRCRAFT_MARKER_ROOT_CLASS} .mil-aircraft-icon {
      display: block;
      transform-origin: 50% 50%;
      filter: drop-shadow(0 1px 2px rgba(0,0,0,0.3));
    }
    .${MIL_AIRCRAFT_MARKER_ROOT_CLASS} button:hover .mil-aircraft-icon {
      filter: drop-shadow(0 2px 4px rgba(0,0,0,0.45));
    }
    .${MIL_AIRCRAFT_MARKER_ROOT_CLASS}[data-strategic-recon] .mil-aircraft-icon-wrap {
      position: relative;
      border-radius: 50%;
      box-shadow: 0 0 0 2px rgba(251, 146, 60, 0.9), 0 0 12px 3px rgba(251, 146, 60, 0.55);
      background: rgba(251, 146, 60, 0.12);
    }
    /* 호흡 글로우는 opacity·transform 만 움직인다 — box-shadow 키프레임은 매 프레임 페인트를 부른다 */
    .${MIL_AIRCRAFT_MARKER_ROOT_CLASS}[data-strategic-recon] .mil-aircraft-icon-wrap::after {
      content: "";
      position: absolute;
      inset: -6px;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(251, 146, 60, 0.45) 0%, transparent 70%);
      opacity: 0.4;
      transform: scale(0.92);
      animation: mil-strategic-recon-glow 2.4s ease-in-out infinite;
      pointer-events: none;
    }
    @keyframes mil-strategic-recon-glow {
      0%, 100% { opacity: 0.35; transform: scale(0.92); }
      50% { opacity: 1; transform: scale(1.08); }
    }
    @media (prefers-reduced-motion: reduce) {
      .${MIL_AIRCRAFT_MARKER_ROOT_CLASS}[data-strategic-recon] .mil-aircraft-icon-wrap::after {
        animation: none;
        opacity: 0.65;
        transform: scale(1);
      }
    }
    [data-landing-covered="true"] .${MIL_AIRCRAFT_MARKER_ROOT_CLASS}[data-strategic-recon] .mil-aircraft-icon-wrap::after,
    html[${MARKER_DOC_HIDDEN_ATTR}="true"] .${MIL_AIRCRAFT_MARKER_ROOT_CLASS}[data-strategic-recon] .mil-aircraft-icon-wrap::after {
      animation-play-state: paused;
    }
  `;
  document.head.appendChild(style);
}

function headingDeg(aircraft: MilitaryAircraft): number | null {
  const raw = aircraft.track ?? aircraft.trueHeading ?? aircraft.magHeading;
  if (raw == null || !Number.isFinite(raw)) return null;
  return ((raw % 360) + 360) % 360;
}

/** MapLibre Marker rotation (map-aligned). 코가 위쪽인 실루엣 기준. */
export function milAircraftMarkerRotationDeg(aircraft: MilitaryAircraft): number {
  return headingDeg(aircraft) ?? 0;
}

export function createMilAircraftBadge(
  aircraft: MilitaryAircraft,
  handlers: {
    onHover: (aircraft: MilitaryAircraft | null) => void;
    onClick: (aircraft: MilitaryAircraft) => void;
  },
  options?: {
    lang?: "ko" | "en";
    kind?: MilAircraftKindInfo;
    /** military=지정학 군용, civil=지경학 민간 운항 */
    palette?: "military" | "civil";
  },
): HTMLElement {
  ensureMilMarkerStyles();
  const lang = options?.lang ?? "ko";
  const palette = options?.palette ?? "military";
  // 민간 운항은 여객기(수송기) 실루엣으로 통일
  const kind =
    options?.kind ??
    (palette === "civil"
      ? {
          role: "transport" as const,
          labelKo: "여객기",
          labelEn: "Airliner",
        }
      : classifyMilAircraft(aircraft));
  const roleLabel =
    palette === "civil"
      ? lang === "en"
        ? "Airliner"
        : "여객기"
      : milAircraftRoleLabel(kind, lang);
  // 전략 정찰 · 핵지휘기(RC-135S · WC-135R · E-6B) — 전역에서도 별도 하이라이트
  const recon =
    palette === "military" && aircraft.strategicRecon
      ? strategicReconById(aircraft.strategicRecon)
      : null;
  const reconLabel = recon ? (lang === "en" ? recon.labelEn : recon.labelKo) : null;
  const reconMission = recon ? (lang === "en" ? recon.missionEn : recon.missionKo) : null;
  const track = headingDeg(aircraft);
  // B-52 / Tu-95 급은 전투기보다 확실히 크게 (장폭 전략폭격기)
  const iconSize =
    recon
      ? { width: 40, height: 40 }
      : kind.role === "bomber"
      ? { width: 46, height: 46 }
      : kind.role === "transport" || kind.role === "tanker" || kind.role === "awacs"
        ? { width: 34, height: 34 }
        : kind.role === "helicopter" || kind.role === "gunship"
          ? { width: 30, height: 30 }
          : MIL_AIRCRAFT_MARKER_ICON_SIZE;

  const titleBits = [
    aircraft.callsign || aircraft.hex.toUpperCase(),
    reconLabel,
    reconMission,
    roleLabel,
    aircraft.type,
    aircraft.altitude != null ? `${aircraft.altitude} ft` : null,
    aircraft.groundSpeed != null ? `${aircraft.groundSpeed} kn` : null,
    track != null ? `${Math.round(track)}°` : null,
  ].filter(Boolean);

  const outer = document.createElement("div");
  outer.className = MIL_AIRCRAFT_MARKER_ROOT_CLASS;
  outer.dataset.milRole = kind.role;
  outer.dataset.milHex = aircraft.hex;
  if (recon) outer.dataset.strategicRecon = recon.id;
  if (track != null) outer.dataset.milTrack = String(Math.round(track));

  const inner = document.createElement("button");
  inner.type = "button";
  inner.className = "mil-aircraft-marker";
  inner.setAttribute("role", "img");
  inner.setAttribute(
    "aria-label",
    `${reconLabel ? `${reconLabel} ` : ""}${roleLabel} ${aircraft.callsign || aircraft.hex}`,
  );
  inner.title = titleBits.join(" · ");

  inner.style.display = "flex";
  inner.style.flexDirection = "column";
  inner.style.alignItems = "center";
  inner.style.gap = "1px";
  inner.style.margin = "0";
  inner.style.padding = "0";
  inner.style.background = "transparent";
  inner.style.border = "none";
  inner.style.cursor = "pointer";
  inner.style.pointerEvents = "auto";
  inner.style.transition = "transform 0.15s ease";

  const iconWrap = document.createElement("span");
  iconWrap.className = "mil-aircraft-icon-wrap";
  iconWrap.style.display = "block";
  iconWrap.style.width = `${iconSize.width}px`;
  iconWrap.style.height = `${iconSize.height}px`;

  const icon = document.createElement("span");
  icon.className = "mil-aircraft-icon";
  icon.style.display = "block";
  icon.style.width = `${iconSize.width}px`;
  icon.style.height = `${iconSize.height}px`;
  // 회전은 MapLibre Marker.rotation + rotationAlignment="map" 가 담당 (코=위)
  if (track == null) {
    icon.style.transform = "rotate(-18deg)";
    icon.style.opacity = "0.8";
  }
  icon.innerHTML = milAircraftIconSvg(kind.role, iconSize, { palette, cssSize: iconSize.width });
  iconWrap.appendChild(icon);

  // 캐릭터(역할 배지·콜사인) 없이 실루엣만
  inner.append(iconWrap);
  outer.append(inner);

  inner.addEventListener("mouseenter", () => {
    inner.style.transform = "scale(1.1)";
    handlers.onHover(aircraft);
  });
  inner.addEventListener("mouseleave", () => {
    inner.style.transform = "scale(1)";
    handlers.onHover(null);
  });
  inner.addEventListener("click", (event) => {
    event.stopPropagation();
    handlers.onClick(aircraft);
  });

  return outer;
}
