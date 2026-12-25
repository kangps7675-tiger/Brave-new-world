# `.agents/skills` 스킬 목록

AI 에이전트(Claude Code, Codex, Cursor)가 읽는 스킬을 모아 두는 자리다. 2026-12-19에 공개 스킬 팩 4종을 각 원본 저장소에서 가져왔고, 원래 있던 `humanizer`는 그대로 둔다. 스킬 폴더 안의 내용은 원본 그대로이며 이 저장소 문구 규칙에 맞게 고치지 않았다.

| 출처 | 스킬 | 위치 | 라이선스 |
| --- | --- | --- | --- |
| [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) | 9개 | `.agents/skills/<이름>/` | 원본에 LICENSE 파일 없음 |
| [anthropics/skills](https://github.com/anthropics/skills) | 19개 | `.agents/skills/<이름>/` | 스킬마다 `LICENSE.txt`(Apache 2.0 등), `doc-coauthoring`만 없음 |
| [trailofbits/skills](https://github.com/trailofbits/skills) | 플러그인 48개, 스킬 98개 | `.agents/skills/trailofbits/<플러그인>/` | CC BY-SA 4.0 (`trailofbits/LICENSE`) |
| [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills) | 53개 | `.agents/skills/<이름>/` | MIT (스킬마다 `LICENSE`) |
| [tradermonty/claude-trading-skills](https://github.com/tradermonty/claude-trading-skills) | 7개 | `.agents/skills/<이름>/` | MIT (스킬마다 `LICENSE`) |
| [agamm/claude-code-owasp](https://github.com/agamm/claude-code-owasp) | 1개 | `.agents/skills/owasp-security/` | MIT (`owasp-security/LICENSE`) |
| blader/humanizer (기존) | 1개 | `.agents/skills/humanizer/` | 원본 `humanizer/LICENSE` |
| 저장소 자체 | 3개 | `.agents/skills/verification-before-completion/`, `.agents/skills/extreme-fact-insight/`, `.agents/skills/premium-terminal-landing/` | 해당 없음(이 저장소 자작, extreme-fact-insight·premium-terminal-landing은 공개 스킬 원칙을 가져와 고침) |

trailofbits만 플러그인 폴더 구조를 그대로 둔다. 스킬 여러 개가 플러그인 루트의 `scripts/`, `workflows/`, `agents/`, `references/`를 `../../` 상대 경로로 읽기 때문이다. 나머지 세 팩은 원본 `skills/<이름>/` 폴더를 `.agents/skills/<이름>/`로 바로 옮겼다.

## vercel-labs/agent-skills

Next.js·React 성능, Vercel 배포·비용 최적화, 웹 UI·문서 검수 스킬.

- `composition-patterns`
- `deploy-to-vercel`
- `react-best-practices`
- `react-native-skills`
- `react-view-transitions`
- `vercel-cli-with-tokens`
- `vercel-optimize`
- `web-design-guidelines`
- `writing-guidelines`

## anthropics/skills

Anthropic이 공개한 스킬. 프런트엔드 디자인, 문서(docx·pdf·pptx·xlsx), 스킬 제작, 아티팩트·프로토타입 제작 등.

- `academy-guide`
- `algorithmic-art`
- `brand-guidelines`
- `canvas-design`
- `claude-api`
- `discernment-nudge`
- `doc-coauthoring`
- `docx`
- `frontend-design`
- `internal-comms`
- `mcp-builder`
- `pdf`
- `pptx`
- `skill-creator`
- `slack-gif-creator`
- `theme-factory`
- `web-artifacts-builder`
- `webapp-testing`
- `xlsx`

원본의 `template/`(빈 스킬 템플릿)과 `spec/`(외부 규격 링크 한 줄)은 스킬이 아니라서 넣지 않았다.

## coreyhaines31/marketingskills

해외 런칭, 랜딩 전환(CRO), 카피라이팅, SEO, 가격·수익화, 유료 광고 스킬.

- `ab-testing`
- `ad-creative`
- `ads`
- `ai-seo`
- `analytics`
- `aso`
- `attribution`
- `churn-prevention`
- `co-marketing`
- `cold-email`
- `community-marketing`
- `competitor-profiling`
- `competitors`
- `content-strategy`
- `conversion-tracking`
- `copy-editing`
- `copywriting`
- `cro`
- `customer-research`
- `directory-submissions`
- `emails`
- `events`
- `free-tools`
- `image`
- `influencer-marketing`
- `launch`
- `lead-magnets`
- `link-building`
- `marketing-council`
- `marketing-ideas`
- `marketing-loops`
- `marketing-plan`
- `marketing-psychology`
- `offers`
- `onboarding`
- `paywalls`
- `popups`
- `pricing`
- `product-marketing`
- `programmatic-seo`
- `prospecting`
- `public-relations`
- `referrals`
- `reverse-engineer-marketing`
- `revops`
- `sales-enablement`
- `schema`
- `seo-audit`
- `signup`
- `site-architecture`
- `sms`
- `social`
- `video`

원본 레포 루트의 `tools/`, `docs/`, `evals/`, `tests/`는 스킬 폴더 밖이라 넣지 않았다. `link-building`, `reverse-engineer-marketing`, `social`, `conversion-tracking`의 일부 문서가 `../../tools/...`를 가리키는 링크는 이 저장소 구조에서 열리지 않는다.

## tradermonty/claude-trading-skills

미국 주식 트레이더용 스킬 팩이다. 원본에는 스킬이 70개 넘게 있고, 그중 CrossCheckGlobe 컨셉과 닿는 7개만 가져왔다(2026-12-25, 원본 커밋 `3c75788`). 폴더는 원본 그대로이고 원본 루트의 MIT `LICENSE`를 폴더마다 함께 두었다.

- `signal-postmortem`: 신호를 낸 뒤 결과로 채점하는 틀. 사건 배지 적중률 기록(`/api/verdict-accuracy`)과 채점 방식을 견줄 때 읽는다.
- `pre-trade-discipline-gate`: 진입 전에 규칙을 점검하는 틀. 판정을 내리기 전 검사 순서를 짤 때 참고한다.
- `market-breadth-analyzer`: 시장 폭 분석. 공개 CSV를 읽어서 API 키가 없어도 돈다.
- `economic-calendar-fetcher`: 경제 일정 수집. FMP 키가 필요하다. 매크로 일정 경보와 견줄 때 읽는다.
- `technical-analyst`: 주간 차트 분석.
- `backtest-expert`: 백테스트 검증 방법론.
- `exposure-coach`: 시장 환경에서 주식 비중 상한을 잡는 틀.

쓸 때 알아 둘 것:

- `SKILL.md`의 명령은 `skills/<이름>/scripts/...` 경로로 적혀 있다. 이 저장소에서는 `.agents/skills/<이름>/scripts/...`로 읽는다.
- `pre-trade-discipline-gate`가 가리키는 `trader-memory-core` 같은 연동 스킬은 가져오지 않았다. 해당 문서의 링크는 열리지 않는다.
- 이 스킬은 참고 자료다. 사건과 이어지지 않는 시세판이나 매매 신호 화면을 만들라는 뜻이 아니고, 화면 문구에 사라·팔라는 말을 쓰지 않는 규칙도 그대로다.
- 이 저장소에서 스킬 스크립트를 실제로 돌려 보지는 않았다. FMP 키도 넣지 않았다.

## agamm/claude-code-owasp

코드 보안 리뷰 스킬 `owasp-security` 하나다. OWASP Top 10:2025, ASVS 5.0, LLM 앱 Top 10(2026), 에이전트 앱 Top 10(2026)을 기준으로 진입점과 신뢰 경계를 짚고, 찾은 후보를 하나씩 걸러 보고한다. CrossCheckGlobe의 LLM 요약·판정 코드에서 프롬프트 인젝션, LLM 출력 처리, 도구 권한을 볼 때 쓴다. 2026-12-23에 원본 `.claude/skills/owasp-security/`를 그대로 옮겼고, 원본 레포 루트의 MIT `LICENSE`를 폴더 안에 함께 두었다.

## trailofbits/skills

보안 코드 리뷰, 정적 분석, 공급망 점검, 퍼징, 스마트컨트랙트 감사, 버그 패치·회귀 검증 스킬. 플러그인 루트의 `.claude-plugin/plugin.json`, `commands/`, `workflows/`, `scripts/`, `tests/`까지 한 묶음으로 들어 있다.

`git-cleanup`과 `insecure-defaults` 플러그인은 `SKILL.md` 없이 `commands/`만 있는 플러그인이다.

| 플러그인 | 스킬 |
| --- | --- |
| `agentic-actions-auditor` | `agentic-actions-auditor` |
| `audit-context-building` | `audit-context-building` |
| `building-secure-contracts` | `algorand-vulnerability-scanner`, `audit-prep-assistant`, `cairo-vulnerability-scanner`, `code-maturity-assessor`, `cosmos-vulnerability-scanner`, `guidelines-advisor`, `secure-workflow-guide`, `solana-vulnerability-scanner`, `substrate-vulnerability-scanner`, `token-integration-analyzer`, `ton-vulnerability-scanner` |
| `burpsuite-project-parser` | `burpsuite-project-parser` |
| `c-review` | `c-review` |
| `chrome-mcp-troubleshooting` | `chrome-mcp-troubleshooting` |
| `code-improver` | `code-improver`, `pr-improver`, `skill-improver` |
| `constant-time-analysis` | `constant-time-analysis` |
| `culture-index` | `interpreting-culture-index` |
| `cvss-scoring` | `cvss-scoring` |
| `devcontainer-setup` | `devcontainer-setup` |
| `differential-review` | `differential-review` |
| `dimensional-analysis` | `dimensional-analysis` |
| `dwarf-expert` | `dwarf-expert` |
| `entry-point-analyzer` | `entry-point-analyzer` |
| `firebase-apk-scanner` | `firebase-apk-scanner` |
| `fp-check` | `fp-check` |
| `gh-cli` | `gh-cli` |
| `git-cleanup` | (SKILL.md 없음, commands만) |
| `github-triage` | `github-triage` |
| `goal-prompt` | `goal-prompt` |
| `insecure-defaults` | (SKILL.md 없음, commands만) |
| `let-fate-decide` | `let-fate-decide` |
| `migrate-orjson-to-meteorjson` | `migrate-orjson-to-meteorjson` |
| `modern-cpp` | `modern-cpp` |
| `modern-python` | `modern-python` |
| `mutation-testing` | `mutation-testing` |
| `open-sourcing` | `open-sourcing` |
| `patching-bugs` | `implement-patch`, `patching-bugs`, `prove-patch`, `reproduce-bug`, `validate-bug` |
| `post-patch-validation` | `post-patch-validation` |
| `property-based-testing` | `property-based-testing` |
| `regression-hunt` | `adjudicate-regression`, `hunt-regressions`, `prepare-regression`, `regression-hunt`, `replay-regression`, `report-regressions`, `reproduce-regression` |
| `review-walkthrough` | `review-walkthrough` |
| `rust-review` | `rust-review` |
| `second-opinion` | `second-opinion` |
| `semgrep-rule-creator` | `semgrep-rule-creator` |
| `semgrep-rule-variant-creator` | `semgrep-rule-variant-creator` |
| `sharp-edges` | `sharp-edges` |
| `spec-to-code-compliance` | `spec-to-code-compliance` |
| `static-analysis` | `codeql`, `sarif-parsing`, `semgrep` |
| `supply-chain-risk-auditor` | `supply-chain-risk-auditor` |
| `testing-handbook-skills` | `address-sanitizer`, `aflpp`, `atheris`, `cargo-fuzz`, `constant-time-testing`, `coverage-analysis`, `fuzzing-dictionary`, `fuzzing-obstacles`, `harness-writing`, `libafl`, `libfuzzer`, `ossfuzz`, `ruzzy`, `testing-handbook-generator`, `wycheproof` |
| `trailmark` | `audit-augmentation`, `crypto-protocol-diagram`, `diagramming-code`, `genotoxic`, `graph-evolution`, `mermaid-to-proverif`, `slicing-code-context`, `taint-trace`, `trailmark`, `trailmark-finding-triage`, `trailmark-review-gate`, `trailmark-structural`, `trailmark-summary`, `trailmark-variant-neighborhood`, `vector-forge` |
| `variant-analysis` | `variant-analysis` |
| `vulnerability-triage-brocards` | `vulnerability-triage-brocards` |
| `writing-lean-proofs` | `writing-lean-proofs` |
| `yara-authoring` | `yara-rule-authoring` |
| `zeroize-audit` | `zeroize-audit` |

`code-improver/tests/fixtures/` 안의 `panel-review`, `review-pr`는 테스트 픽스처라 스킬로 세지 않았다.

## 저장소 자체 스킬

공개 팩에서 온 것이 아니라 이 저장소가 직접 쓰려고 둔 스킬이다.

- `verification-before-completion` (`.agents/skills/verification-before-completion/SKILL.md`) — 작업 완료·사실 보고 전에 실제 도구 출력, 테스트 결과, 파일 원문으로 주장을 확인하는 절차. `AGENTS.md`와 `CLAUDE.md`가 이 스킬을 가리킨다.
- `extreme-fact-insight` (`.agents/skills/extreme-fact-insight/SKILL.md`) — 관측·주장·추론·미확인 4분류, 경쟁가설분석(ACH), 단정·수식어 금지 문체. [liberty91ltd/cti-skills](https://github.com/liberty91ltd/cti-skills)의 `ach`·`quality-of-information-check`(MIT)와 [KhademOHAli1/investigate-and-fact-check](https://github.com/KhademOHAli1/investigate-and-fact-check)(MIT) 원칙을 CrossCheckGlobe의 물리 센서·예측시장·1차 원문에 맞게 묶었다. 짧은 규칙 네 줄로 `src/lib/llm/deskStyle.ts`에 들어가 모든 AI 분석·요약·인사이트 프롬프트에 실리고, 추가 LLM 호출은 없다. `AGENTS.md`와 `CLAUDE.md`가 이 스킬을 가리킨다.
- `premium-terminal-landing` (`.agents/skills/premium-terminal-landing/SKILL.md`) — 랜딩 히어로·스크롤 스토리를 위한 프리미엄 터미널 디자인 스킬. AI 양산형 슬롭 금지, 상단 1px sheen 조명, 다크 베이스 + 앰버 한 점(5% 이하), 투명도 기반 텍스트 계층, `transform`·`opacity` GPU 합성 스크롤 연동과 `prefers-reduced-motion` 대응. [anthropics/skills](https://github.com/anthropics/skills) `frontend-design`(Apache-2.0), [MengTo/Skills](https://github.com/MengTo/Skills) `cinematic-scroll-storytelling`(MIT), [MiddleSugar7000/premium-saas-web-skill](https://github.com/MiddleSugar7000/premium-saas-web-skill)(MIT)의 원칙을 CrossCheckGlobe `LanguageGateOverlay`(스크롤 커튼·텍스트 필·고정 카드 스택)에 맞게 묶었다. `AGENTS.md`와 `CLAUDE.md`가 이 스킬을 가리킨다.

