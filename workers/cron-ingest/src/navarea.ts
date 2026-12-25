/**
 * NAVAREA (NGA / JHOD) in-force maritime warnings → D1 snapshot replace.
 *
 * 소스는 상황이 생기면 그때 추가되는 발행물이지만 웹훅/푸시가 없어
 * conflict-view가 주기적으로 fetch해야만 지도에 반영된다.
 * Worker cron(매 10분)은 다른 레이어 때문에 자주 돌고, 이 모듈은
 * NAVAREA_POLL_MIN_INTERVAL_MINUTES(기본 30)로 자체 스로틀한다.
 *
 * 소스 세 곳
 *  · NGA Daily Memo — NAVAREA IV·XII, HYDROLANT/PAC/ARC (포털 점검 중에는 점검 원문으로 폴백)
 *  · JHOD NAVAREA XI — 공개 CGI 목록 + 본문(2026-12-08 기준, 예전 TXT는 404)
 *  · 중국 해사국(MSA) 하이난 해사국 — 航行警告 목록·본문(HTML). 발사체·로켓 공고(HNnnn/yy)만(region CN)
 *
 * TXT → parseNavareaText → region 단위 DELETE + INSERT (append-only 금지).
 * 실패해도 메인 인제스트는 깨지지 않게 try/catch로 감싼다.
 */

import type { FeatureCollection, Geometry } from "geojson";
import {
  parseNavareaText,
  type NavareaFeatureProps,
  type NavareaRegionCode,
} from "../../../src/lib/navarea/parseNavareaText";
import { navAreaRegionCode, ngaWarningsToNavareaCollection } from "../../../src/lib/navarea/ngaMsi";
import { fetchNavWarnMemos } from "../../../src/lib/navarea/msiNga";
import { fetchJhodXiSnapshot, type JhodXiExisting } from "../../../src/lib/navarea/jhodXi";
import {
  CHINA_MSA_LIST_URL,
  CHINA_MSA_REGION,
  fetchChinaMsaLaunchHazards,
  isChinaMsaWarningExpired,
} from "../../../src/lib/navarea/chinaMsa";
import type { IngestEnv } from "./env";
import { readIntVar } from "./db";

/** JHOD NAVAREA XI — 예전 공개 TXT(/TUHO/freetext/NavareaXI.txt)는 404가 되었다(2023 개편).
 *  지금은 공개 CGI 두 개에서 받는다(src/lib/navarea/jhodXi.ts). */
const JHOD_XI_SOURCE_DEFAULT = "cgi";

export type NavareaFeatureRow = {
  id: string;
  region: string;
  source: string;
  warning_date: string;
  area_hint: string | null;
  description: string;
  geometry_type: string;
  geojson: string;
  radius_nm: number | null;
  lat: number | null;
  lng: number | null;
};

function centroidOfGeometry(geometry: Geometry): { lat: number; lng: number } | null {
  if (geometry.type === "Point") {
    const [lng, lat] = geometry.coordinates;
    if (typeof lng === "number" && typeof lat === "number") return { lat, lng };
    return null;
  }
  if (geometry.type === "LineString") {
    const coords = geometry.coordinates;
    if (coords.length === 0) return null;
    let sx = 0;
    let sy = 0;
    for (const c of coords) {
      sx += c[0] ?? 0;
      sy += c[1] ?? 0;
    }
    return { lng: sx / coords.length, lat: sy / coords.length };
  }
  if (geometry.type === "Polygon") {
    const ring = geometry.coordinates[0] ?? [];
    if (ring.length === 0) return null;
    let sx = 0;
    let sy = 0;
    const n = ring.length > 1 ? ring.length - 1 : ring.length;
    for (let i = 0; i < n; i++) {
      sx += ring[i]?.[0] ?? 0;
      sy += ring[i]?.[1] ?? 0;
    }
    return { lng: sx / n, lat: sy / n };
  }
  return null;
}

function featureCollectionToRows(fc: FeatureCollection): NavareaFeatureRow[] {
  const rows: NavareaFeatureRow[] = [];
  for (const f of fc.features) {
    const props = f.properties as NavareaFeatureProps | null;
    if (!props?.id || !f.geometry) continue;
    const center = centroidOfGeometry(f.geometry);
    rows.push({
      id: props.id,
      region: props.region,
      source: props.source,
      warning_date: props.date,
      area_hint: props.areaHint || null,
      description: props.description,
      geometry_type: f.geometry.type,
      geojson: JSON.stringify(f.geometry),
      radius_nm: props.radiusNm ?? null,
      lat: center?.lat ?? null,
      lng: center?.lng ?? null,
    });
  }
  return rows;
}

type NavareaFeed = {
  url: string;
  /** "ngaMemo" = NGA MSI Daily Memo(in-force 전체 텍스트). "jhodCgi" = JHOD XI 공개 CGI. "chinaMsa" = 중국 해사국 하이난 해사국 목록(HTML). "text" = TXT 한 파일. */
  kind?: "text" | "ngaMemo" | "jhodCgi" | "chinaMsa";
  sourceHint?: "jhod" | "nga";
  jhodRegion?: NavareaRegionCode;
  label: string;
};

function resolveFeeds(env: IngestEnv): NavareaFeed[] {
  const feeds: NavareaFeed[] = [];
  const jhodRaw = (env.NAVAREA_JHOD_XI_URL || "").trim() || JHOD_XI_SOURCE_DEFAULT;
  if (jhodRaw !== "off") {
    // TXT 주소를 직접 준 경우에만 예전 방식으로 읽고, 기본(cgi)은 CGI 수집기를 쓴다
    const isTxt = /^https?:\/\//i.test(jhodRaw) && /\.txt(\?|$)/i.test(jhodRaw);
    feeds.push(
      isTxt
        ? { url: jhodRaw, kind: "text", sourceHint: "jhod", jhodRegion: "XI", label: "JHOD XI" }
        : { url: jhodRaw, kind: "jhodCgi", sourceHint: "jhod", jhodRegion: "XI", label: "JHOD XI" },
    );
  }
  const ngaRaw = (env.NAVAREA_NGA_TXT_URLS || "").trim();
  if (ngaRaw) {
    for (const part of ngaRaw.split(",")) {
      const url = part.trim();
      if (!url) continue;
      feeds.push({ url, sourceHint: "nga", label: "NGA" });
    }
  } else {
    // 텍스트 URL을 따로 주지 않았다면 NGA MSI Daily Memo(NAVAREA IV·XII, HYDROLANT/PAC/ARC)를 쓴다.
    // 같은 지역을 텍스트와 Daily Memo로 이중 수집하면 지도에 겹쳐 그려지므로 둘 중 하나만.
    // NAVAREA_NGA_JSON_URL=off 로 끌 수 있다(이름은 예전 JSON 방식 때 것을 그대로 쓴다).
    if ((env.NAVAREA_NGA_JSON_URL || "").trim() !== "off") {
      feeds.push({ url: "https://msi.nga.mil", kind: "ngaMemo", sourceHint: "nga", label: "NGA MSI" });
    }
  }
  // 중국 해사국(MSA) 하이난 해사국 항행경고 — 발사체·로켓 낙하·탄착 위험구역 (영문 HN 공고만)
  const chinaMsaRaw = (env.NAVAREA_CHINA_MSA_URL || "").trim() || CHINA_MSA_LIST_URL;
  if (chinaMsaRaw.toLowerCase() !== "off") {
    feeds.push({ url: chinaMsaRaw, kind: "chinaMsa", label: "China MSA" });
  }
  return feeds;
}

async function shouldPoll(db: D1Database, minIntervalMinutes: number): Promise<boolean> {
  try {
    const row = await db
      .prepare(`SELECT MAX(ingested_at) AS last FROM navarea_features`)
      .first<{ last: string | null }>();
    const last = row?.last;
    if (!last) return true;
    const lastMs = new Date(last).getTime();
    if (!Number.isFinite(lastMs)) return true;
    // 틱 시각과 적재 시각이 수 초 어긋나므로 1분 여유를 둔다 — 안 그러면 15분 크론에서 한 틱씩 건너뛴다
    return Date.now() - lastMs >= minIntervalMinutes * 60 * 1000 - 60_000;
  } catch {
    return true;
  }
}

/**
 * NGA MSI Daily Memo → 행. 점검·WAF 차단(HTML)이면 throw — 기존 스냅샷은 건드리지 않는다.
 * 크론에서는 한 번만 시도하고(재시도로 몇 분 세워 두지 않는다) 파일 사이에 짧은 간격만 둔다.
 */
async function fetchNgaMemoRows(
  feed: NavareaFeed,
): Promise<{ rows: NavareaFeatureRow[]; regions: string[]; error?: string }> {
  try {
    const { warnings } = await fetchNavWarnMemos(undefined, { tries: 1, gapMs: 1_500 });
    const fc = ngaWarningsToNavareaCollection(warnings);
    // 좌표가 없거나 이미 종료된 경보만 남은 리전도 교체 대상 — 안 그러면 죽은 지오메트리가 남는다
    const regions = [...new Set(warnings.map((w) => navAreaRegionCode(w.navArea)))];
    // 0건은 정상일 수 없는데 오류도 아니면 코드가 점검 페이지를 원문으로 착각한 것이다 — 숨기지 않는다
    if (warnings.length === 0) {
      return { rows: [], regions: [], error: `${feed.label}: in-force 경보 0건(포털 응답 확인 필요)` };
    }
    return { rows: featureCollectionToRows(fc), regions };
  } catch (error) {
    return {
      rows: [],
      regions: [],
      error: `${feed.label}: ${error instanceof Error ? error.message : "fetch failed"}`,
    };
  }
}

/** D1에 있는 한 리전의 행 — JHOD 본문 재사용·교체 판정에 쓴다 */
async function readRegionRows(db: D1Database, region: string): Promise<NavareaFeatureRow[]> {
  try {
    const { results } = await db
      .prepare(
        `SELECT id, region, source, warning_date, area_hint, description,
                geometry_type, geojson, radius_nm, lat, lng
           FROM navarea_features WHERE region = ?1`,
      )
      .bind(region)
      .all<NavareaFeatureRow>();
    return results ?? [];
  } catch {
    return [];
  }
}

/**
 * JHOD NAVAREA XI → 행. 새로 받은 본문만 파서에 돌리고,
 * D1에 이미 있는 경보는 다시 받지 않고 그대로 재사용한다(경보 본문은 발행 뒤 바뀌지 않는다).
 * replace=false면 호출부가 그 리전을 지우지 않는다(빈 목록·오류로 죽은 데이터가 남지 않게).
 */
async function fetchJhodXiRows(
  feed: NavareaFeed,
  db: D1Database,
): Promise<{ rows: NavareaFeatureRow[]; replace: boolean; error?: string }> {
  const region = feed.jhodRegion ?? "XI";
  try {
    const stored = await readRegionRows(db, region);
    const storedById = new Map<string, NavareaFeatureRow>();
    const existing = new Map<string, JhodXiExisting>();
    for (const row of stored) {
      storedById.set(row.id, row);
      existing.set(row.id, { description: row.description, dateIso: row.warning_date });
    }

    const snap = await fetchJhodXiSnapshot(existing, {
      tries: 1,
      gapMs: 1_200,
      maxNewMessages: 24,
    });
    const fresh = new Map(featureCollectionToRows({ type: "FeatureCollection", features: snap.newFeatures }).map((r) => [r.id, r]));
    const rows: NavareaFeatureRow[] = [];
    for (const id of snap.activeIds) {
      const row = fresh.get(id) ?? storedById.get(id);
      if (row) rows.push(row);
    }

    const messages: string[] = [];
    if (snap.missingBulletin) messages.push("유효목록(有効一覧)을 찾지 못함");
    messages.push(...snap.errors);

    // 유효 경보가 0건이면 지우지 않는다 — 목록·본문이 반쯤 들어온 경우가 있다
    const replace = rows.length > 0;
    if (!replace) messages.push("JHOD XI 유효 경보 0건(기존 스냅샷 유지)");

    return {
      rows: replace ? rows : [],
      replace,
      error: messages.length ? `${feed.label}: ${messages.slice(0, 4).join("; ")}` : undefined,
    };
  } catch (error) {
    return {
      rows: [],
      replace: false,
      error: `${feed.label}: ${error instanceof Error ? error.message : "fetch failed"}`,
    };
  }
}

/**
 * 중국 해사국 하이난 해사국 목록(HTML) → 행.
 * 목록에서 발사체·로켓 문구가 있는 영문 공고(HNnnn/yy)만 골라 본문을 받는다.
 * D1 에 이미 있는 CN 행은 본문을 다시 받지 않고 재사용하되, 발효 구간이 지났으면 내린다.
 * 목록을 한 번이라도 받았으면 성공 — 0건이면 region CN 을 비워 오래된 경고를 지운다.
 */
async function fetchChinaMsaRows(
  feed: NavareaFeed,
  db: D1Database,
): Promise<{ rows: NavareaFeatureRow[]; replace: boolean; error?: string }> {
  try {
    const stored = await readRegionRows(db, CHINA_MSA_REGION);
    const storedById = new Map(stored.map((r) => [r.id, r] as const));
    const res = await fetchChinaMsaLaunchHazards({
      listUrl: feed.url,
      pages: 2,
      existing: new Set(storedById.keys()),
      gapMs: 1_200,
      tries: 1,
    });
    const freshById = new Map(
      featureCollectionToRows({ type: "FeatureCollection", features: res.newFeatures }).map(
        (r) => [r.id, r] as const,
      ),
    );
    const now = Date.now();
    const rows: NavareaFeatureRow[] = [];
    for (const id of res.activeIds) {
      const row = freshById.get(id) ?? storedById.get(id);
      if (!row) continue;
      // D1 에서 재사용한 행은 발효 구간을 지났으면 내린다(새 본문은 파서가 이미 걸렀다)
      if (
        !freshById.has(id) &&
        isChinaMsaWarningExpired(row.description, row.warning_date, now) === true
      ) {
        continue;
      }
      rows.push(row);
    }
    const messages = [...res.errors];
    return {
      rows,
      replace: res.listPages > 0,
      error: messages.length ? `${feed.label}: ${messages.slice(0, 4).join("; ")}` : undefined,
    };
  } catch (error) {
    return {
      rows: [],
      replace: false,
      error: `${feed.label}: ${error instanceof Error ? error.message : "fetch failed"}`,
    };
  }
}

async function fetchFeedText(
  feed: NavareaFeed,
): Promise<{ text: string; error?: string }> {
  try {
    const res = await fetch(feed.url, {
      headers: {
        Accept: "text/plain, text/*, */*",
        "User-Agent":
          "StraitDesk-Ingest/1.0 (+contact: kangps7675@gmail.com; NAVAREA situational dashboard)",
      },
    });
    if (!res.ok) return { text: "", error: `${feed.label} HTTP ${res.status}` };
    return { text: await res.text() };
  } catch (error) {
    return {
      text: "",
      error: error instanceof Error ? error.message : `${feed.label} fetch failed`,
    };
  }
}

/** 스냅샷 원자 교체 — region 단위 DELETE 후 INSERT */
export async function replaceNavareaSnapshot(
  db: D1Database,
  rows: NavareaFeatureRow[],
  regions: string[],
): Promise<number> {
  const ingestedAt = new Date().toISOString();
  const stmts: D1PreparedStatement[] = [];

  for (const region of regions) {
    stmts.push(db.prepare(`DELETE FROM navarea_features WHERE region = ?1`).bind(region));
  }

  for (const row of rows) {
    stmts.push(
      db
        .prepare(
          `INSERT INTO navarea_features (
             id, region, source, warning_date, area_hint, description,
             geometry_type, geojson, radius_nm, lat, lng, ingested_at
           ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)`,
        )
        .bind(
          row.id,
          row.region,
          row.source,
          row.warning_date,
          row.area_hint,
          row.description,
          row.geometry_type,
          row.geojson,
          row.radius_nm,
          row.lat,
          row.lng,
          ingestedAt,
        ),
    );
  }

  if (stmts.length === 0) return 0;
  await db.batch(stmts);
  return rows.length;
}

export async function fetchAndReplaceNavarea(env: IngestEnv): Promise<{
  count: number;
  fetched: number;
  errors: string[];
  skipped: boolean;
}> {
  const enabled = (env.NAVAREA_INGEST_ENABLED ?? "true").trim().toLowerCase();
  if (enabled === "0" || enabled === "false" || enabled === "off") {
    return { count: 0, fetched: 0, errors: [], skipped: true };
  }

  const minInterval = Math.max(15, readIntVar(env, "NAVAREA_POLL_MIN_INTERVAL_MINUTES", 30));
  if (!(await shouldPoll(env.DB, minInterval))) {
    return { count: 0, fetched: 0, errors: [], skipped: true };
  }

  const feeds = resolveFeeds(env);
  if (feeds.length === 0) {
    return { count: 0, fetched: 0, errors: ["no NAVAREA feed URLs configured"], skipped: false };
  }

  const errors: string[] = [];
  const allRows: NavareaFeatureRow[] = [];
  const regions = new Set<string>();
  let fetched = 0;

  for (const feed of feeds) {
    if (feed.kind === "ngaMemo") {
      const json = await fetchNgaMemoRows(feed);
      if (json.error) {
        errors.push(json.error);
        continue;
      }
      fetched += 1;
      for (const region of json.regions) regions.add(region);
      for (const row of json.rows) {
        regions.add(row.region);
        allRows.push(row);
      }
      continue;
    }
    if (feed.kind === "jhodCgi") {
      const jhod = await fetchJhodXiRows(feed, env.DB);
      if (jhod.error) errors.push(jhod.error);
      if (!jhod.replace) continue;
      fetched += 1;
      // 유효 경보가 있던 리전은 feature 0건이어도 교체 대상에 넣는다
      if (feed.jhodRegion) regions.add(feed.jhodRegion);
      for (const row of jhod.rows) {
        regions.add(row.region);
        allRows.push(row);
      }
      continue;
    }
    if (feed.kind === "chinaMsa") {
      const cm = await fetchChinaMsaRows(feed, env.DB);
      if (cm.error) errors.push(cm.error);
      if (!cm.replace) continue;
      fetched += 1;
      // 목록을 받았으면 0건이어도 region CN 교체 — 오래된 중국 경고가 남지 않게
      regions.add(CHINA_MSA_REGION);
      for (const row of cm.rows) {
        regions.add(row.region);
        allRows.push(row);
      }
      continue;
    }
    const { text, error } = await fetchFeedText(feed);
    if (error || !text) {
      if (error) errors.push(error);
      continue;
    }
    fetched += 1;
    try {
      const fc = parseNavareaText(text, {
        source: feed.sourceHint,
        jhodRegion: feed.jhodRegion,
      });
      const rows = featureCollectionToRows(fc);
      // 성공한 피드의 리전은 feature 0건이어도 DELETE 대상에 넣는다
      // (안 그러면 전부 CANCEL된 스냅샷에서 죽은 지오메트리가 남음)
      if (feed.jhodRegion) regions.add(feed.jhodRegion);
      for (const row of rows) {
        regions.add(row.region);
        allRows.push(row);
      }
      if (rows.length === 0 && !feed.jhodRegion) {
        const fromText = text.match(/NAVAREA\s+([IVXLCDM]+)\s+(?:IN FORCE|IV|XII|\d)/i);
        if (fromText?.[1]) regions.add(fromText[1].toUpperCase());
      }
    } catch (err) {
      errors.push(
        `${feed.label} parse: ${err instanceof Error ? err.message : "parse failed"}`,
      );
    }
  }

  // 동일 id 중복 시 마지막 피드 승
  const byId = new Map<string, NavareaFeatureRow>();
  for (const row of allRows) byId.set(row.id, row);
  const deduped = [...byId.values()];

  try {
    const count = await replaceNavareaSnapshot(env.DB, deduped, [...regions]);
    return { count, fetched, errors, skipped: false };
  } catch (err) {
    return {
      count: 0,
      fetched,
      errors: [
        ...errors,
        err instanceof Error ? err.message : "navarea D1 replace failed",
      ],
      skipped: false,
    };
  }
}
