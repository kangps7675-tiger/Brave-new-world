export type LayerPanelMode = "conflict" | "economy" | "live";

/**
 * 레이어 패널 항목 id별로 체크박스를 보여 줄 모드.
 * 여기에 없는 항목은 모든 모드에 노출된다.
 *
 * `air-traffic`(민항기)은 2026-12-18부터 지정학(conflict)에서도 바로 켤 수 있다.
 * (기본 상태는 OFF — `CONFLICT_FORCE_OFF`가 끈 채로 시작한다.)
 */
export const LAYER_PANEL_MODE_ONLY: Record<string, LayerPanelMode[]> = {
  "military-bases": ["conflict"],
  "military-bases-us": ["conflict"],
  "military-bases-rok": ["conflict"],
  "military-bases-japan": ["conflict"],
  "military-bases-philippines": ["conflict"],
  "military-bases-eastern-nato": ["conflict"],
  "military-air": ["conflict", "live"],
  intel: ["conflict"],
  "recon-satellites": ["conflict"],
  "gps-interference": ["live"],
  "disguised-vessels": ["conflict"],
  "weekly-ship-moves": ["conflict"],
  "gdelt-war": ["conflict"],
  "gdelt-protest": ["conflict"],
  "telegram-osint": ["conflict"],
  neptun: ["conflict"],
  "tzeva-adom": ["conflict"],
  /** 전선·점령·타격 — 지정학 전용 */
  ukraine: ["conflict"],
  "ukraine-strikes-russia": ["conflict"],
  "conflict-events": ["conflict"],
  "war-zones": ["conflict"],
  "conflict-zones": ["conflict"],
  "ai-dc": ["economy"],
  economic: ["economy"],
  sanctions: ["economy"],
  "air-traffic": ["conflict", "economy", "live"],
  "us-dfc-supply": ["economy"],
  "bri-trade": ["economy"],
  "gta-interventions": ["economy"],
  "strategic-corridors": ["economy", "conflict"],
  "sanctions-evasion-corridors": ["conflict"],
  "ses-gauge": ["conflict"],
  "gscpi-gauge": ["economy"],
  ais: ["conflict", "economy", "live"],
  shipping: ["conflict", "economy"],
  "critical-nodes": ["conflict", "economy"],
  "logistics-stress": ["conflict", "economy"],
  "logistics-risk": ["economy"],
  ports: ["economy", "conflict"],
  airports: ["conflict", "economy"],
  cables: ["conflict", "economy"],
  "submarine-tunnels": ["conflict"],
  "lsib-boundary": ["conflict"],
};

/** 항목 id가 해당 모드의 레이어 패널에 노출되는지 */
export function isLayerItemVisibleInMode(
  itemId: string,
  mode: LayerPanelMode,
  modeOnly: Record<string, readonly LayerPanelMode[]> = LAYER_PANEL_MODE_ONLY,
): boolean {
  const modes = modeOnly[itemId];
  return !modes || modes.includes(mode);
}
