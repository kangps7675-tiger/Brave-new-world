-- 속보·급변 판정 적중 기록표 (Track record)
--
-- 급변 알림이 울린 순간의 판정(보도 확인 / 큰손 단독 / 원인 미확인)과 그때의 확률을 남기고,
-- 24시간·7일이 지난 뒤 Polymarket 시계열에서 그 시각의 값을 다시 읽어 채운다.
--
-- 설계 원칙 (0022_signal_convergence 와 같은 선)
--  1) 발화는 append-only. 고치거나 지우지 않는다. 트랙레코드가 곧 상품이다.
--  2) 판정 글자만이 아니라 **판정의 입력**(보도 시각·출처, 큰손 금액·시각, 보도 0건 여부)을 함께 둔다.
--     규칙을 바꿔도 과거를 다시 채점할 수 있어야 한다.
--  3) algo_version 을 키에 넣는다. v1 발화와 v2 발화를 섞어 적중률을 말하면 거짓말이 된다.
--  4) 채점 결과는 별도 표에 둔다. 값이 없거나 아직 때가 안 됐으면 행을 만들지 않는다 —
--     "미확인"과 "아직"을 0이나 적중으로 세지 않기 위해서다.
--  5) "추천" 컬럼은 만들지 않는다. 사실과 통계만 저장한다.

-- ─────────────────────────────────────────────────────────────
-- 1. 발화 기록 — 알림이 울린 그 순간
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS verdict_track_record (
  id TEXT PRIMARY KEY NOT NULL,          -- `${market_id}:${spike_at}:${algo_version}`
  source TEXT NOT NULL,                  -- polymarket-spike
  market_id TEXT NOT NULL,               -- gamma 마켓 id
  condition_id TEXT,                     -- 온체인 컨디션 id (없으면 NULL)
  token_id TEXT NOT NULL,                -- 확률을 읽을 Yes 토큰
  question TEXT NOT NULL,
  market_url TEXT,
  end_date TEXT,                         -- 마켓 마감(ISO 8601). 해석(resolution)을 확인할 때 쓴다

  direction TEXT NOT NULL,               -- spike | drop
  p_from REAL NOT NULL,                  -- 움직이기 전 확률 (0~1)
  p_to REAL NOT NULL,                    -- 알림 시점 확률 (0~1)
  delta_pp REAL NOT NULL,                -- (p_to - p_from) * 100, 부호 있음
  window_sec INTEGER NOT NULL,           -- 움직임을 잰 창(초)
  spike_at INTEGER NOT NULL,             -- 알림이 난 시각 (유닉스 초)

  verdict_kind TEXT NOT NULL,            -- news | whale | unknown — 입력에서 서버가 다시 뽑는다
  verdict_inputs TEXT NOT NULL,          -- JSON: { hasNews, newsAt, newsSource, pressEmpty, whaleUsd, whaleAt, whaleSide }
  algo_version TEXT NOT NULL,

  created_at TEXT NOT NULL,
  UNIQUE (market_id, spike_at, algo_version)
);

CREATE INDEX IF NOT EXISTS idx_vtr_spike_at
  ON verdict_track_record (spike_at);
CREATE INDEX IF NOT EXISTS idx_vtr_market
  ON verdict_track_record (market_id, spike_at);

-- ─────────────────────────────────────────────────────────────
-- 2. 체크포인트 채점 — 24시간·7일이 지난 뒤에만 한 행
--    status: held | partial | reverted | resolved | unknown
--    (아직 때가 안 됐거나 값을 못 읽었으면 행이 없다 = 화면에서 "대기 중"/"미확인")
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS verdict_track_checkpoint (
  record_id TEXT NOT NULL,
  horizon_hours INTEGER NOT NULL,        -- 24 | 168
  checkpoint_at INTEGER NOT NULL,        -- 채점 기준 시각 (유닉스 초) = spike_at + horizon

  status TEXT NOT NULL,
  p_at REAL,                             -- 그 시각의 확률 (0~1). 값이 없으면 NULL
  price_at INTEGER,                      -- 실제로 읽은 점의 시각 (요청한 시각과 다를 수 있다)
  delta_pp REAL,                         -- (p_at - p_from) * 100
  retention REAL,                        -- (p_at - p_from) / (p_to - p_from) — 움직임이 얼마나 남았나
  resolved_outcome TEXT,                 -- yes | no | NULL — 마켓이 해석된 경우
  source TEXT NOT NULL,                  -- data-api | gamma | none
  note TEXT,
  evaluated_at TEXT NOT NULL,

  PRIMARY KEY (record_id, horizon_hours)
);

CREATE INDEX IF NOT EXISTS idx_vtc_status
  ON verdict_track_checkpoint (status, evaluated_at);
