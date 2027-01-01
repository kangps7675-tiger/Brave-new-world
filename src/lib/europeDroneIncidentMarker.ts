/**
 * 유럽 드론·영공 침범 — 「드론 피격」 (작고 또렷한 딥 크림슨 다이아몬드, 2026-12-27).
 * 네온 리플 제거 · flyTo 금지 · 클릭하면 상세 카드.
 */

import type { EuropeDroneIncident } from "@/data/europeDroneIncursionSeed";
import { DRONE_INCIDENT_KIND_LABEL } from "@/data/europeDroneIncursionSeed";
import { createWarEventBadge } from "@/lib/warEventMarker";

export function createEuropeDroneIncidentBadge(
  incident: EuropeDroneIncident & { markerId: string },
  lang: "ko" | "en",
  handlers?: {
    onHover?: (item: (EuropeDroneIncident & { markerId: string }) | null) => void;
    onClick?: (item: EuropeDroneIncident & { markerId: string }) => void;
  },
): HTMLElement {
  const kind = DRONE_INCIDENT_KIND_LABEL[incident.kind][lang];
  const title = lang === "en" ? incident.titleEn : incident.titleKo;
  return createWarEventBadge(
    {
      markerId: incident.markerId,
      category: "drone",
      lang,
      title: `${kind} · ${title}`,
      count: 1,
    },
    {
      onHover: (active) => handlers?.onHover?.(active ? incident : null),
      onClick: () => handlers?.onClick?.(incident),
    },
  );
}
