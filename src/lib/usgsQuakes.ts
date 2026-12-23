import type { UsgsQuakeRow } from "@/lib/dossierCrossVerify";

/**
 * USGS FDSN GeoJSON → 화면이 쓰는 값만.
 *
 * 라우트 파일은 Next가 정해 둔 필드(GET 등)만 내보낼 수 있어서, 파싱은 여기로 뺐다.
 * 값이 없으면 null로 둔다. 없는 규모·깊이를 0으로 채우지 않는다.
 */
export function normalizeQuakes(raw: unknown): UsgsQuakeRow[] {
  const features = (raw as { features?: unknown } | null)?.features;
  if (!Array.isArray(features)) return [];
  const out: UsgsQuakeRow[] = [];
  for (const feature of features) {
    if (!feature || typeof feature !== "object") continue;
    const f = feature as { id?: unknown; properties?: unknown; geometry?: unknown };
    const props = (f.properties ?? {}) as Record<string, unknown>;
    const geometry = (f.geometry ?? {}) as { coordinates?: unknown };
    const coordinates = Array.isArray(geometry.coordinates) ? geometry.coordinates : [];
    const lng = num(coordinates[0]);
    const lat = num(coordinates[1]);
    const depthKm = num(coordinates[2]);
    const time = num(props.time);
    const id = str(f.id);
    if (!id || lat == null || lng == null || time == null) continue;
    out.push({
      id,
      mag: num(props.mag),
      depthKm,
      at: time,
      lat,
      lng,
      place: str(props.place) ?? "",
      url: str(props.url),
      type: str(props.type),
      title: str(props.title),
    });
  }
  return out;
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}
