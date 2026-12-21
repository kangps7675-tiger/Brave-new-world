-- 사건 배지 판정 적중률 (verdict_accuracy_records)
--
-- 속보에 처음 붙은 확인 배지(확인·유력·단독 보도·자료 없음)를 그 순간의 판정·시각·규칙 판·
-- 출처·제목과 함께 저장하고, 나중에 같은 사건이 다시 들어오거나 철회·정정·반박 기사가 보이면
-- 사후 채점 결과(유지 적중 / 상향 확정 / 오보·철회)를 적는다.
--
-- 설계 원칙 (0056_verdict_track_record 와 같은 선)
--  1) 초기 판정 스냅샷은 append-only. 같은 사건(cluster_id)·같은 규칙 판(algo_version)은 한 번만 쌓인다.
--  2) 채점 결과(outcome)는 처음 한 번만 적는다. 이미 채점한 줄을 뒤에 덮어쓰지 않는다.
--  3) 채점 전(outcome IS NULL)은 대기다 — 적중·오보 어느 쪽 분모에도 넣지 않는다.
--  4) 적중률은 채점 완료 건이 최소 표본(VERDICT_ACCURACY_MIN_SCORED_FOR_RATE) 이상일 때만 계산한다.
--     기록이 없거나 표본이 모자라면 화면은 「실측 누적 중 (N건 기록 · 채점 대기)」로 표시한다.
CREATE TABLE IF NOT EXISTS verdict_accuracy_records (
  id TEXT PRIMARY KEY NOT NULL,            -- `${algo_version}:${cluster_id}`
  cluster_id TEXT NOT NULL,                -- 같은 사건으로 묶는 제목 낱말 열쇠 (newsClusterKey)
  algo_version TEXT NOT NULL,
  verdict TEXT NOT NULL,                   -- 처음 배지: confirmed | likely | solo | nodata
  independent_count INTEGER NOT NULL DEFAULT 0,
  sources_json TEXT NOT NULL,              -- JSON: string[] (판정에 근거가 된 매체 이름)
  title TEXT NOT NULL,
  link TEXT,
  theater TEXT,
  first_seen_at INTEGER NOT NULL,          -- 처음 배지를 저장한 시각 (유닉스 초)
  recorded_at TEXT NOT NULL,               -- UTC ISO

  outcome TEXT,                            -- held | upgraded | retracted | NULL(대기)
  outcome_reason TEXT,                     -- same_verdict | verdict_upgraded | verdict_downgraded | retraction_text
  observed_verdict TEXT,                   -- 채점 때 본 배지
  observed_at INTEGER,                     -- 채점 근거를 본 시각 (유닉스 초)
  evaluated_at TEXT,                       -- UTC ISO

  UNIQUE (cluster_id, algo_version)
);

CREATE INDEX IF NOT EXISTS idx_var_outcome
  ON verdict_accuracy_records (outcome, evaluated_at);
CREATE INDEX IF NOT EXISTS idx_var_first_seen
  ON verdict_accuracy_records (first_seen_at);
CREATE INDEX IF NOT EXISTS idx_var_algo
  ON verdict_accuracy_records (algo_version, first_seen_at);
