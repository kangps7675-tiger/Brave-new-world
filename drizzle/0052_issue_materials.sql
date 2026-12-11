-- 장기 사안 자료 — 심층 보고서가 속보 한 건이 아니라 몇 달~몇 해 이어지는 사안을 읽게 한다.
--
-- issue_materials: 사안(src/lib/issues/registry.ts) 하나에 걸린 공식 문서·연구기관 글. 추가만 하고 지우지 않는다.
--   official_doc_feed(180일 뒤 삭제)와 연구기관 RSS(최근 60일)가 지워져도 사안의 기록은 남는다.
--   원문은 옮기지 않는다. 제목·링크·짧은 인용(연구기관 요약의 문장 그대로) 또는 공식 문서 요약만 둔다.
--   id = 사안 id + ':' + 원문 URL 해시. 같은 글은 한 사안에 한 번만 들어간다(INSERT OR IGNORE).
--
-- issue_collect_runs: /api/issues/collect 실행 기록. 90분 안에 다시 부르면 건너뛴다.

CREATE TABLE IF NOT EXISTS issue_materials (
  id TEXT PRIMARY KEY NOT NULL,
  issue_id TEXT NOT NULL,
  kind TEXT NOT NULL,                       -- official | research
  source_id TEXT NOT NULL,                  -- issuer id 또는 연구기관 org id
  source TEXT NOT NULL,                     -- 화면에 쓰는 발행처 이름
  title TEXT NOT NULL,
  title_ko TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL,
  published_at TEXT NOT NULL DEFAULT '',
  first_seen_at TEXT NOT NULL,
  quote TEXT NOT NULL DEFAULT '',
  doc_kind TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_issue_materials_issue_pub ON issue_materials (issue_id, published_at);
CREATE INDEX IF NOT EXISTS idx_issue_materials_issue_seen ON issue_materials (issue_id, first_seen_at);

CREATE TABLE IF NOT EXISTS issue_collect_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  started_at TEXT NOT NULL,
  official_seen INTEGER NOT NULL DEFAULT 0,
  research_seen INTEGER NOT NULL DEFAULT 0,
  inserted INTEGER NOT NULL DEFAULT 0,
  error TEXT
);

-- issue_summaries: 사안 짧은 요약(AI, 서버 키). 사안·언어마다 한 줄. 화면은 「AI 요약」으로 밝힌다.
--   읽은 자료 묶음(basis_key)이 바뀌어도 6시간 안에는 다시 쓰지 않는다(호출 비용).
CREATE TABLE IF NOT EXISTS issue_summaries (
  issue_id TEXT NOT NULL,
  lang TEXT NOT NULL,                       -- ko | en
  basis_key TEXT NOT NULL,
  sentences TEXT NOT NULL,                  -- JSON [{text, refs}]
  sources TEXT NOT NULL,                    -- JSON 읽은 자료
  model TEXT NOT NULL DEFAULT '',
  generated_at TEXT NOT NULL,
  PRIMARY KEY (issue_id, lang)
);
