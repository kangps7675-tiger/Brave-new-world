-- 0069: 외국 항모·러시아 키로프급 기함 공개 위치 D1 오버라이드 표.
-- `src/data/foreignCarriers.ts` 시드가 기본값이다. 읽을 때 3요소(HTTPS 출처 URL · 유효 as_of · 유효 좌표, (0,0) 제외)와
-- 출처 등급(tier1_official · tier2_verified_media · tier3_osint_sat, unverified 제외)을 모두 통과한 행만 시드에 덮어쓴다.
-- 쓰기는 `/api/naval-positions/update`(INGEST_CRON_SECRET Bearer)와 `/api/naval-positions/warm`만 한다.
CREATE TABLE IF NOT EXISTS naval_position_overrides (
  ship_id TEXT PRIMARY KEY NOT NULL,
  status TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  location_ko TEXT NOT NULL DEFAULT '',
  location_en TEXT NOT NULL DEFAULT '',
  status_label_ko TEXT NOT NULL DEFAULT '',
  status_label_en TEXT NOT NULL DEFAULT '',
  note_ko TEXT NOT NULL DEFAULT '',
  as_of TEXT NOT NULL,
  evidence_url TEXT NOT NULL,
  source_tier TEXT NOT NULL,
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_naval_position_overrides_updated
  ON naval_position_overrides (updated_at);
