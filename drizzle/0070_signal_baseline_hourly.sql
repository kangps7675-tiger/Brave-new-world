-- 0070: 전세계 10° 격자 시간별 평시 기준선(signal_baseline_hourly).
-- 크론 워커가 이미 받아 둔 D1 자료(adsb_aircraft · ais_vessels · firms_fires · navarea_features)만으로
-- 1시간에 한 번, 값이 0보다 큰 셀만 한 행씩 upsert 한다(추가 유료 API 호출 0원, 빈 셀은 저장하지 않는다).
-- 보관 35일 — 워커가 시간별 집계와 함께 오래된 시간 행을 지운다.
CREATE TABLE IF NOT EXISTS signal_baseline_hourly (
  bucket_hour TEXT NOT NULL,   -- YYYY-MM-DDTHH (UTC)
  cell_id TEXT NOT NULL,       -- g10:<lat>:<lng> (남서 모서리, 10° 격자)
  metric TEXT NOT NULL,        -- adsb_mil | tanker | ais_vessel | firms_hotspot | navarea
  value REAL NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (bucket_hour, cell_id, metric)
);

CREATE INDEX IF NOT EXISTS idx_signal_baseline_hourly_cell
  ON signal_baseline_hourly (cell_id, metric, bucket_hour);

CREATE INDEX IF NOT EXISTS idx_signal_baseline_hourly_metric
  ON signal_baseline_hourly (metric, bucket_hour);
