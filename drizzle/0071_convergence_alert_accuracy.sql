-- 수렴 경보 72시간 적중 채점 (convergence_alert_records)
--
-- 수렴 경보(같은 권역에서 3개 이상 독립 축이 동시에 활성)가 실제로 울린 순간을 서버에 남기고,
-- 그 뒤 72시간 안에 반경 600km 안에서 1차 공식·확인(confirmed·Tier 1) 사건이 있었는지 자동 채점한다.
--
-- 설계 원칙 (0066_verdict_accuracy 와 같은 선)
--  1) 발화 기록은 append-only. 같은 화약고·같은 6시간 버킷(`id = flashpoint_id:bucket`)은 한 번만 쌓인다.
--     브라우저마다 같은 경보를 보고해도 한 건으로 묶인다(INSERT OR IGNORE).
--  2) 중심·범위는 서버의 화약고 정의에서 채운다 — 클라이언트가 보낸 좌표를 믿지 않는다.
--  3) 채점 결과(outcome)는 처음 한 번만 적는다. 이미 적은 줄을 뒤에 덮어쓰지 않는다.
--  4) 채점 전(outcome IS NULL)은 대기다 — 적중·미적중 어느 쪽 분모에도 넣지 않는다.
--  5) 채점 완료가 10건 미만이면 적중률을 말하지 않는다. 화면·API는 「표본 N건 · 수집 중」으로 둔다.
--
-- 쓰기: POST /api/convergence-accuracy (전선 수렴 Flash 감시자가 울린 경보 보고)
-- 읽기: GET  /api/convergence-accuracy (읽을 때 대기 줄을 채점하고 확정 결과는 여기에 남긴다)
CREATE TABLE IF NOT EXISTS convergence_alert_records (
  id TEXT PRIMARY KEY NOT NULL,             -- `${flashpoint_id}:${6시간 버킷}`
  flashpoint_id TEXT NOT NULL,              -- preConflictConvergence 화약고 id
  triggered_at INTEGER NOT NULL,            -- 처음 울린 시각 (epoch ms)
  center_lat REAL NOT NULL,
  center_lng REAL NOT NULL,
  bounds_json TEXT,                         -- JSON {minLat,maxLat,minLng,maxLng} — 없으면 NULL
  axes_json TEXT NOT NULL,                  -- JSON string[] — 그때 활성이던 축 라벨
  axis_count INTEGER NOT NULL,
  tier TEXT NOT NULL,                       -- elevated | critical
  algo_version TEXT NOT NULL,
  recorded_at TEXT NOT NULL,                -- UTC ISO

  outcome TEXT,                             -- hit | miss | NULL(대기)
  outcome_event_id TEXT,                    -- 적중 근거 사건 id
  outcome_event_title TEXT,
  outcome_event_at INTEGER,                 -- 사건 시각 (epoch ms)
  outcome_distance_km REAL,
  outcome_event_source TEXT,
  outcome_event_url TEXT,
  outcome_at INTEGER                        -- 채점 확정 시각 (epoch ms)
);

CREATE INDEX IF NOT EXISTS idx_car_triggered
  ON convergence_alert_records (triggered_at);
CREATE INDEX IF NOT EXISTS idx_car_outcome
  ON convergence_alert_records (outcome, triggered_at);
CREATE INDEX IF NOT EXISTS idx_car_flashpoint
  ON convergence_alert_records (flashpoint_id, triggered_at);
