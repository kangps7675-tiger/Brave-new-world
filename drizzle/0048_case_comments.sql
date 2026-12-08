-- 사안 보고서 하단 토론 — 로그인 없이 닉네임만으로 남기는 댓글과 답글.
-- 본문·닉네임은 서버에서 다듬어 저장하고, 브라우저 토큰과 접속 IP는 원문 대신 SHA-256 해시만 남긴다.
-- 삭제는 행을 지우지 않고 deleted_at만 채운다 — 답글이 달린 댓글을 지워도 스레드가 끊기지 않게.
-- parent_id는 한 단계만: 답글의 답글은 만들지 않는다(깊어지면 종이 위에서 읽기 어렵다).

CREATE TABLE IF NOT EXISTS case_comments (
  id TEXT PRIMARY KEY NOT NULL,
  case_id TEXT NOT NULL,
  parent_id TEXT,
  nickname TEXT NOT NULL,
  body TEXT NOT NULL,
  client_token_hash TEXT NOT NULL,
  client_ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  deleted_at TEXT
);

-- 사안별 시간순 조회
CREATE INDEX IF NOT EXISTS idx_case_comments_case
  ON case_comments (case_id, created_at);
-- 답글 묶기
CREATE INDEX IF NOT EXISTS idx_case_comments_parent
  ON case_comments (parent_id, created_at);
-- 도배 제한(같은 토큰·IP의 최근 작성 수) 조회
CREATE INDEX IF NOT EXISTS idx_case_comments_token
  ON case_comments (client_token_hash, created_at);
CREATE INDEX IF NOT EXISTS idx_case_comments_ip
  ON case_comments (client_ip_hash, created_at);
