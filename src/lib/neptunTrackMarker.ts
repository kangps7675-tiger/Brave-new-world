import { getNeptunTypeMeta, type NeptunLiveThreat } from "@/lib/neptun";
import { neptunThreatIconSvg } from "@/lib/neptunThreatIcons";
import { safeColor } from "@/lib/svgSafe";

const ROOT_CLASS = "neptun-threat-marker-root";

/** 상류 NEPTUN JSON 은 런타임 검증이 없다 — 타입·숫자를 여기서 고정해 HTML 속성 삽입을 막는다. */
const THREAT_TYPE_TOKENS = new Set([
  "ballistic",
  "missile",
  "uav",
  "recon",
  "kab",
  "mig31k",
  "fpv",
  "unknown",
]);

export function neptunMarkerTypeToken(type: unknown): string {
  return typeof type === "string" && THREAT_TYPE_TOKENS.has(type) ? type : "unknown";
}

function markerHeadingDeg(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return ((Math.round(n) % 360) + 360) % 360;
}

function markerCount(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n <= 1) return 0;
  return Math.min(999, Math.floor(n));
}

export function createNeptunThreatBadge(
  threat: NeptunLiveThreat,
  handlers: {
    onHover?: (threat: NeptunLiveThreat | null) => void;
    onClick?: (threat: NeptunLiveThreat) => void;
  },
): HTMLElement {
  const typeToken = neptunMarkerTypeToken(threat.type);
  const meta = getNeptunTypeMeta(typeToken);
  const heading = markerHeadingDeg(threat.predictedHeading ?? threat.heading);
  const count = markerCount(threat.count);
  const pulse = threat.flying ? "neptun-threat-marker--flying" : "";
  const countBadge = count > 0 ? `<span class="neptun-threat-marker__count">×${count}</span>` : "";
  const color = safeColor(meta.color, "#94a3b8");

  const root = document.createElement("div");
  root.className = `${ROOT_CLASS} ${pulse}`.trim();
  root.dataset.threatId = String(threat.id ?? "");
  root.dataset.threatType = typeToken;
  root.style.cssText =
    "position:relative;width:30px;height:30px;cursor:pointer;pointer-events:auto;transform:translate(-50%,-50%);";

  const iconSize =
    typeToken === "missile" || typeToken === "ballistic" || typeToken === "mig31k"
      ? 24
      : typeToken === "kab"
        ? 22
        : 22;

  root.innerHTML = `
    <div class="neptun-threat-marker__ring" style="border-color:${color}"></div>
    <div class="neptun-threat-marker__body" data-threat-shape="${typeToken}" style="color:${color};transform:rotate(${heading}deg)">
      <svg class="neptun-threat-marker__svg" viewBox="0 0 24 24" width="${iconSize}" height="${iconSize}" aria-hidden="true" focusable="false">
        ${neptunThreatIconSvg(typeToken)}
      </svg>
    </div>
    ${countBadge}
  `;

  root.addEventListener("mouseenter", () => handlers.onHover?.(threat));
  root.addEventListener("mouseleave", () => handlers.onHover?.(null));
  root.addEventListener("click", (event) => {
    event.stopPropagation();
    handlers.onClick?.(threat);
  });

  return root;
}

export function isNeptunThreatMarkerElement(el: HTMLElement): boolean {
  return el.classList.contains(ROOT_CLASS);
}
