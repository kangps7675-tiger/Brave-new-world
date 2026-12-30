# Audio assets (`public/sounds`)

지정학 Flash 경보 가운데 초긴급 속보에만 함께 쓰는 짧은 음원입니다.
저장소의 다른 클릭·앰비언트 음원(`public/audio/`)과 달리 화면의 「출처 ▸」 모달이
`src/lib/audioAttribution.ts`의 `FREESOUND_CC0_LINK_REQUESTS`를 읽어 여기 적힌 출처를 그대로 보여 줍니다.

## 군용 비상경보 — `military-alarm.mp3`

| 항목 | 값 |
|------|-----|
| 제목 | Military Alarm & Noise (원본 파일 `Military Alarm & Noise.flac`) |
| 업로더 | qubodup |
| 페이지 | https://freesound.org/people/qubodup/sounds/184357/ |
| 라이선스 | CC0 1.0 (Creative Commons Zero) / US Government Public Domain |
| 라이선스 원문 | https://creativecommons.org/publicdomain/zero/1.0/ |
| 업로드 | 2013-04-09 · Freesound |
| 용도 | 초긴급 지정학 Flash 경보(직접 타격·도시 함락·핵·수렴 경보 등, 전역 30분 쿨다운) — 4초 모스 전보음 `FLASH`와 **동시에** 재생 (`/sounds/military-alarm.mp3`) |
| 가공 | 원본 프리뷰 8.0초(48kHz 스테레오 190kbps) → 앞 4.0초 · 끝 1초 페이드아웃 · 모노 44.1kHz 112kbps (57KB) |

### 라이선스 근거 (2026-12-19 페이지 원문 확인)

- Freesound 페이지의 라이선스 표기는 **Creative Commons 0**이며 원문 링크는
  <http://creativecommons.org/publicdomain/zero/1.0/>입니다.
- 업로더 설명: 미 정부 기관이 녹음해 퍼블릭 도메인인 음원이라고 밝히고 있습니다
  ("recorded ... by a US Government agency, thus public domain").
- 업로더 권고: "This sound is cc0/public domain but I highly recommend that you include a link to
  this page when using it, to avoid misunderstandings."
  — CC0은 명시 의무가 없지만, 이 권고에 따라 **앱 「출처 ▸」 모달**(`MethodologySourcesPanel.tsx`)과
  이 문서, 그리고 코드 주석(`src/lib/flashAlertSound.ts` · `src/lib/militaryAlarmSound.ts`)에
  제목·업로더·페이지 링크·라이선스를 남깁니다.

### 표시 문구

> Military Alarm & Noise — qubodup (Freesound · CC0 / US Government Public Domain) — https://freesound.org/people/qubodup/sounds/184357/
