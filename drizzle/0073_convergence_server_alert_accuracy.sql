-- 서버가 직접 판정한 수렴 경보. 기존 브라우저 보고는 convergence_alert_records에 보존한다.
CREATE TABLE IF NOT EXISTS convergence_server_alert_records (
  id TEXT PRIMARY KEY NOT NULL,
  flashpoint_id TEXT NOT NULL,
  triggered_at INTEGER NOT NULL,
  center_lat REAL NOT NULL,
  center_lng REAL NOT NULL,
  bounds_json TEXT,
  axes_json TEXT NOT NULL,
  axis_count INTEGER NOT NULL,
  tier TEXT NOT NULL,
  algo_version TEXT NOT NULL,
  recorded_at TEXT NOT NULL,
  outcome TEXT,
  outcome_event_id TEXT,
  outcome_event_title TEXT,
  outcome_event_at INTEGER,
  outcome_distance_km REAL,
  outcome_event_source TEXT,
  outcome_event_url TEXT,
  outcome_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_csar_triggered ON convergence_server_alert_records (triggered_at);
CREATE INDEX IF NOT EXISTS idx_csar_outcome ON convergence_server_alert_records (outcome, triggered_at);
CREATE INDEX IF NOT EXISTS idx_csar_flashpoint ON convergence_server_alert_records (flashpoint_id, triggered_at);
