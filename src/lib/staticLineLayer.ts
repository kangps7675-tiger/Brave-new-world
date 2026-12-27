/**
 * 정적 선 레이어(케이블·파이프라인 같은 인프라 선).
 *
 * 선 데이터는 한 번 받아 지도 소스에 올리고, 켜고 끄는 일은 `visibility`만 바꾼다.
 * React가 `<Source data>`를 다시 건네며 GeoJSON을 다시 읽게 하지 않는 것이 목적이다.
 * 스타일을 다시 읽어 소스·레이어가 사라졌을 때만 같은 값으로 다시 붙인다.
 * 이 파일은 DOM·React를 쓰지 않아 가짜 지도로 시험할 수 있다.
 */

/** `public/data/lite/*.json.gz`와 같은 줄 모양. `p`는 [경도, 위도] 점 목록이다. */
export type StaticLineRecord = {
  i: string;
  n?: string;
  k?: string;
  p: ReadonlyArray<readonly [number, number]>;
  m?: Record<string, unknown> | string;
};

export type StaticLineFeature = {
  type: "Feature";
  properties: { id: string; name: string; kind: string };
  geometry: { type: "MultiLineString"; coordinates: Array<Array<[number, number]>> };
};

export type StaticLineFc = { type: "FeatureCollection"; features: StaticLineFeature[] };

/**
 * 날짜변경선(경도 180°)을 넘는 선은 그 자리에서 끊는다. 끊지 않으면 지도 반대편까지
 * 가로지르는 직선이 그려진다.
 */
export function splitAtAntimeridian(
  path: ReadonlyArray<readonly [number, number]>,
): Array<Array<[number, number]>> {
  const parts: Array<Array<[number, number]>> = [];
  let cur: Array<[number, number]> = [];
  for (const pt of path) {
    const lng = pt[0];
    const lat = pt[1];
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue;
    const prev = cur[cur.length - 1];
    if (prev && Math.abs(lng - prev[0]) > 180) {
      if (cur.length >= 2) parts.push(cur);
      cur = [];
    }
    cur.push([lng, lat]);
  }
  if (cur.length >= 2) parts.push(cur);
  return parts;
}

export function buildStaticLineFc(records: readonly StaticLineRecord[]): StaticLineFc {
  const features: StaticLineFeature[] = [];
  for (const r of records) {
    if (!r || !Array.isArray(r.p)) continue;
    const coordinates = splitAtAntimeridian(r.p);
    if (coordinates.length === 0) continue;
    features.push({
      type: "Feature",
      properties: { id: String(r.i), name: String(r.n ?? ""), kind: String(r.k ?? "") },
      geometry: { type: "MultiLineString", coordinates },
    });
  }
  return { type: "FeatureCollection", features };
}

export type StaticLineStyle = {
  /** 선 색. 소스 하나에 색 하나다. */
  color: string;
  /** 번짐 층의 색. 없으면 `color`. */
  glowColor?: string;
  /** 이 줌 아래에서는 그리지 않는다(시작값). */
  minZoom?: number;
};

export type StaticLineLayerSpec = {
  id: string;
  type: "line";
  source: string;
  minzoom: number;
  layout: Record<string, unknown>;
  paint: Record<string, unknown>;
};

export function staticLineIds(id: string) {
  return { source: `${id}-source`, glow: `${id}-glow`, core: `${id}-core` } as const;
}

/**
 * 번짐 층(넓고 옅음) 아래에 가는 중심선을 깐다. 폭·불투명도는 화면으로 보지 못한 시작값이다.
 */
export function staticLineLayerSpecs(
  id: string,
  style: StaticLineStyle,
  visible: boolean,
): StaticLineLayerSpec[] {
  const ids = staticLineIds(id);
  const minzoom = style.minZoom ?? 2;
  const visibility = visible ? "visible" : "none";
  const layout = { visibility, "line-cap": "round", "line-join": "round" };
  return [
    {
      id: ids.glow,
      type: "line",
      source: ids.source,
      minzoom,
      layout,
      paint: {
        "line-color": style.glowColor ?? style.color,
        "line-width": ["interpolate", ["linear"], ["zoom"], 2, 2.5, 6, 5, 10, 9],
        "line-blur": ["interpolate", ["linear"], ["zoom"], 2, 2, 8, 5],
        "line-opacity": ["interpolate", ["linear"], ["zoom"], 2, 0.1, 6, 0.16, 10, 0.2],
      },
    },
    {
      id: ids.core,
      type: "line",
      source: ids.source,
      minzoom,
      layout,
      paint: {
        "line-color": style.color,
        "line-width": ["interpolate", ["linear"], ["zoom"], 2, 0.5, 6, 0.9, 10, 1.6],
        "line-opacity": ["interpolate", ["linear"], ["zoom"], 2, 0.55, 6, 0.8, 10, 0.95],
      },
    },
  ];
}

/** 컨트롤러가 쓰는 지도 메서드만 뽑은 모양. 실제 MapLibre 지도와 시험용 가짜가 둘 다 맞는다. */
export type StaticLineMap = {
  getSource(id: string): unknown;
  addSource(id: string, spec: { type: "geojson"; data: StaticLineFc; tolerance?: number }): unknown;
  removeSource(id: string): unknown;
  getLayer(id: string): unknown;
  addLayer(spec: StaticLineLayerSpec): unknown;
  removeLayer(id: string): unknown;
  getLayoutProperty(id: string, name: string): unknown;
  setLayoutProperty(id: string, name: string, value: unknown): unknown;
  on(type: "styledata", fn: () => void): unknown;
  off(type: "styledata", fn: () => void): unknown;
  isStyleLoaded?(): boolean;
};

export type StaticLineController = {
  /** 켜고 끈다. 값이 같으면 지도에 아무것도 하지 않는다. */
  setVisible(visible: boolean): void;
  /** 소스와 레이어를 정리한다. */
  dispose(): void;
};

/**
 * 소스는 한 번만 붙인다. 스타일을 다시 읽어 사라졌으면 `styledata`에서 같은 데이터로 다시 붙인다.
 * `tolerance`는 geojson-vt 단순화 값이다. 선은 점이 많아도 저줌 타일에서 알아서 줄어든다.
 */
export function createStaticLineController(
  map: StaticLineMap,
  id: string,
  fc: StaticLineFc,
  style: StaticLineStyle,
  initialVisible: boolean,
): StaticLineController {
  const ids = staticLineIds(id);
  let visible = initialVisible;
  let disposed = false;

  const ensure = () => {
    if (disposed) return;
    if (map.isStyleLoaded && !map.isStyleLoaded()) return;
    if (!map.getSource(ids.source)) {
      map.addSource(ids.source, { type: "geojson", data: fc, tolerance: 0.5 });
    }
    for (const spec of staticLineLayerSpecs(id, style, visible)) {
      if (!map.getLayer(spec.id)) map.addLayer(spec);
    }
  };

  ensure();
  map.on("styledata", ensure);

  return {
    setVisible(next) {
      if (disposed || next === visible) return;
      visible = next;
      const value = next ? "visible" : "none";
      for (const layerId of [ids.glow, ids.core]) {
        if (!map.getLayer(layerId)) continue;
        if (map.getLayoutProperty(layerId, "visibility") === value) continue;
        map.setLayoutProperty(layerId, "visibility", value);
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      map.off("styledata", ensure);
      for (const layerId of [ids.core, ids.glow]) {
        if (map.getLayer(layerId)) map.removeLayer(layerId);
      }
      if (map.getSource(ids.source)) map.removeSource(ids.source);
    },
  };
}

const lineCache = new Map<string, Promise<StaticLineFc>>();

/**
 * 같은 주소는 한 번만 받는다. 진행 중인 요청은 합치고, 실패하면 기억하지 않아 다음에 다시 받는다.
 * 파일은 `StaticLineRecord[]`를 담은 평범한 JSON이어야 한다(`.gz` 파일을 직접 받지 않는다).
 */
export function loadStaticLines(
  url: string,
  fetcher: typeof fetch = fetch,
): Promise<StaticLineFc> {
  const hit = lineCache.get(url);
  if (hit) return hit;
  const pending = fetcher(url)
    .then((res) => {
      if (!res.ok) throw new Error(`static lines ${url}: HTTP ${res.status}`);
      return res.json() as Promise<StaticLineRecord[]>;
    })
    .then((records) => buildStaticLineFc(Array.isArray(records) ? records : []))
    .catch((err) => {
      lineCache.delete(url);
      throw err;
    });
  lineCache.set(url, pending);
  return pending;
}

/** 시험에서 캐시를 비운다. */
export function resetStaticLineCache(): void {
  lineCache.clear();
}
