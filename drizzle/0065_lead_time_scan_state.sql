-- 5분 크론이 선행신호 대기열을 마지막으로 훑은 시각.
--
-- 대기열(retroactive_followup_watches)이 비어 있으면 크론이 아무것도 쓰지 않아
-- 「추적 루프가 지금 돌고 있는지」를 밖에서 볼 수 없었다. 크론(runRetroactiveFollowups)이
-- 실행할 때마다 id='retro_followup' 한 줄의 last_scan_at 을 덮어쓴다.
--
-- 표가 없으면(마이그레이션 전) 읽는 쪽은 null 로 두고 「스캔 시각 미기록」이라고 적는다.
CREATE TABLE IF NOT EXISTS lead_time_scan_state (
  id TEXT PRIMARY KEY NOT NULL,
  last_scan_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
