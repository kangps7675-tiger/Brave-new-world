-- llm_result_cache: 웹에서 클릭할 때 서버 키로 만든 LLM 결과를 D1에 두고 인스턴스 사이에서 재사용한다.
--   프로세스 메모리 캐시는 워커 인스턴스마다 따로라, 같은 사건·문서를 다시 열면 다른 인스턴스가
--   같은 글을 또 사 오는 일이 있었다. 그 중복 과금을 막는 표다.
--   payload_json = 응답 본문(JSON), expires_at = epoch ms(지나면 읽지 않고 지운다).
CREATE TABLE IF NOT EXISTS llm_result_cache (
  cache_key TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL,                       -- deep-report-brief | official-doc-brief | dossier-claims
  model TEXT,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_llm_result_cache_expires ON llm_result_cache (expires_at);
CREATE INDEX IF NOT EXISTS idx_llm_result_cache_kind ON llm_result_cache (kind);
