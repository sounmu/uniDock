# 배포 절차 및 남은 입력

## 0.8.2 GitHub 릴리스

- 대상: 닫히지 않은 태그가 많은 자막에서 패널이 멈추는 문제 수정, 플레이어 페이지가 준
  콘텐츠 ID 대신 검증한 미디어 주소의 ID 사용.
- 권한, 저장 항목, 외부 전송 대상은 0.8.1과 같습니다. 서버 선행 배포는 없습니다.
- 학교 진단 모드(`UNIDOCK_DISCOVERY`)는 개발 빌드 전용이며 이 릴리스에 포함하지 않습니다.
- 버전 원본은 `package.json`과 `package-lock.json`입니다. 개인정보처리방침은
  2026-12-30 기준으로 0.8.2를 포함합니다.
- PR의 필수 CI가 통과하면 `main`에 병합하고, 병합 커밋에서 운영 설정으로
  `npm run release`를 실행합니다.
- 같은 커밋에 `v0.8.2` 태그를 걸고 `release/uniDock-0.8.2-chrome-mv3.zip`과
  `release/inventory.json`을 GitHub 릴리스에 첨부합니다.
- Chrome Web Store 제출과 운영 서버 배포는 포함하지 않습니다.

## 0.8.1 GitHub 릴리스

- 대상: 백그라운드 재연결 후 자막 진행 표시 복구, 오래된 조회 응답에 의한 표시 되돌림 방지,
  반복 재연결 후 자막 대기열 갱신 유지, 여러 패널의 팝업 자동 닫기 설정 충돌 수정.
- 권한, 저장 항목, 외부 전송 대상은 0.8.0과 같습니다. 서버 선행 배포는 없습니다.
- 버전 원본은 `package.json`과 `package-lock.json`입니다. 개인정보처리방침은
  2026-11-28 기준으로 0.8.1을 포함하며, 스토어용 누적 업데이트 내역을 유지합니다.
- PR 리뷰와 필수 CI가 통과하면 `main`에 병합합니다.
- 병합 커밋에서 실제 자막·통계 서버 주소와 `UNIDOCK_PLAYBACK=1`,
  `UNIDOCK_AI_CAPTIONS=1`로 `npm run release`를 실행합니다.
- 같은 커밋에 `v0.8.1` 태그를 걸고 `release/uniDock-0.8.1-chrome-mv3.zip`과
  `release/inventory.json`을 GitHub 릴리스에 첨부합니다.
- Chrome Web Store 제출과 운영 서버 배포는 포함하지 않습니다.

## 0.8.0 GitHub 릴리스

- 음성 받기·분리·업로드와 여러 강의 큐를 offscreen 문서로 옮겼습니다. worker가 작업을
  접수한 뒤에는 패널을 닫아도 계속 진행하고, 다시 열면 진행 상태와 취소 버튼을 복원합니다.
  AI 자막 빌드에 `offscreen` 권한을 추가합니다. 호스트 권한과 외부 전송 대상은 같습니다.
- 대상: 여러 강의 AI 자막에서 강의마다 열린 탭의 최상위 주소가 연 강의 주소와 같고,
  음원을 읽은 플레이어 문서가 그 탭에 있으며 KU 플레이어가 하나일 때만 음성을 보내고(같은
  주소에 다른 영상 하나를 넣은 경우는 구분하지 못함) 확인되지 않은 강의는 `LECTURE_MISMATCH`로 건너뜀, 탭 열기
  제한(`RATE_LIMITED`)에 걸리면 리미터 창 하나 동안 같은 강의를 다시 엶, 상단 작업 줄·자료
  바 고정과 자막 화면 한 화면 맞춤·진행 링·패널이 열린 창의 알약 숨김, 자막 작업 중
  ‘지금 보는 강의 자막 추출’ 줄 숨김. 같은 음성의 공유 자막 재사용은 uniDock Server 1.3.0
  변경이며 확장은 바뀌지 않습니다.
- 서버 선행 조건: 없음. 확장은 1.2.0과 1.3.0 서버에서 같게 동작합니다. 1.3.0은 마이그레이션
  `00011`이 있어 broker를 멈추고 배포합니다(서버 BROKER-RUNBOOK).
- 산출물: `release/uniDock-0.8.0-chrome-mv3.zip`, `release/inventory.json`.
- 버전 원본은 `package.json`과 `package-lock.json`이며 manifest는 빌드에서 생성합니다.
- 개인정보처리방침 기준일은 2026-11-27이고 적용 버전은 0.5.8, 0.5.9, 0.6.0, 0.7.0,
  0.8.0입니다. 스토어에 0.8.0이 반영되면 0.8.0만 남깁니다. 여러 강의 AI 자막의 강의 확인을
  버전별로 적었습니다. `offscreen` 권한과 패널 종료 후 작업 지속을 안내하며, 자막 서버로
  보내는 정보는 바뀌지 않았습니다.
- 실제 LMS에서 여러 강의 AI 자막으로 고른 강의, 다른 강의로 옮긴 탭, 플레이어가 여러 개인
  페이지를 확인합니다. 단위 테스트만으로 검증했으며, LMS가 모듈 항목 주소에 query를
  붙이거나 리디렉션하면 고른 강의도 건너뛸 수 있습니다.
- PR의 CI가 통과한 뒤 `main`에 병합합니다.
- 병합 커밋을 체크아웃하고 실제 자막·통계 서버 주소와 `UNIDOCK_PLAYBACK=1`,
  `UNIDOCK_AI_CAPTIONS=1`로 `npm run release`를 실행합니다. 테스트 서버 주소나
  개발용 key가 ZIP에 포함되지 않는지 패키징 검사로 확인합니다.
- 같은 병합 커밋에 `v0.8.0` 태그를 걸고, 그 커밋에서 만든 ZIP과 SHA-256
  inventory를 GitHub 릴리스에 첨부합니다.
- Chrome Web Store 제출과 운영 서버 배포는 이 GitHub 릴리스에 포함하지 않습니다.

## 0.7.0 GitHub 릴리스

- 대상: 과목·주차 강의를 여러 개 골라 AI 자막을 차례로 만드는 화면(홈 ‘자막 추출’과 녹화
  목록 자막 버튼이 함께 엶, 오늘 남은 횟수보다 많이 고를 수 없음), 하루 7회 한도와 시작 전 남은
  횟수 표시, 지금 보는 강의 자막 만들기 카드, AI 자막 음성 업로드의 chunk 2개 동시 전송과 연속
  진행률, 자막 TXT·JSON 저장 위치 `uniDock/`, 모든 로딩 빈 칸의 크기·위치 맞춤, 체크박스 누름
  표시 수정. 영어 강의 영어 전사와 반복 문장 방지는 uniDock Server 1.1.0, 하루 한도와 업로드
  속도는 uniDock Server 1.2.0 변경입니다. 구버전 서버에서도 확장은 1개씩 보내는 방식으로
  돌아가 업로드를 끝냅니다.
- 서버 선행 조건: 확장은 서버 버전을 읽지 않고 `/v1/me`의 한도 값을 그대로 보여 주므로,
  하루 한도 안내와 실제 한도가 맞으려면 uniDock Server 1.2.0이 운영 서버에 배포돼 있어야
  합니다. 0.7.0을 Chrome Web Store에 제출하거나 사용자에게 배포하기 전에 1.2.0을 배포하고
  `/v1/me`의 `resets_at`이 다음 KST 자정인지, 워커 `pipeline_version`이 `worker-0.2.0`인지
  확인합니다.
- 산출물: `release/uniDock-0.7.0-chrome-mv3.zip`, `release/inventory.json`.
- 버전 원본은 `package.json`과 `package-lock.json`이며 manifest는 빌드에서 생성합니다.
- 개인정보처리방침 기준일은 2026-11-26이고 적용 버전은 0.5.8, 0.5.9, 0.6.0,
  0.7.0입니다. 스토어에 0.7.0이 반영되면 0.7.0만 남깁니다. 자막 서버로 보내는
  정보, 권한, 저장 항목은 바뀌지 않았습니다. 자막 저장 위치 변경은 PR #53에서
  처리방침에 이미 반영했습니다.
- PR의 CI가 통과한 뒤 `main`에 병합합니다.
- 병합 커밋을 체크아웃하고 실제 자막·통계 서버 주소와 `UNIDOCK_PLAYBACK=1`,
  `UNIDOCK_AI_CAPTIONS=1`로 `npm run release`를 실행합니다. 테스트 서버 주소나
  개발용 key가 ZIP에 포함되지 않는지 패키징 검사로 확인합니다.
- 같은 병합 커밋에 `v0.7.0` 태그를 걸고, 그 커밋에서 만든 ZIP과 SHA-256
  inventory를 GitHub 릴리스에 첨부합니다.
- Chrome Web Store 제출과 운영 서버 배포는 이 GitHub 릴리스에 포함하지 않습니다.

## 0.6.0 GitHub 릴리스

- 대상: 시간 정보가 있는 공식 자막(VTT)과 AI 자막을 KU 강의 영상에 브라우저 기본
  자막 트랙으로 표시(일반 화면·전체화면), 설정의 영상 자막 켜기·끄기, AI 자막
  진행 안내 간소화.
- 산출물: `release/uniDock-0.6.0-chrome-mv3.zip`, `release/inventory.json`.
- 버전 원본은 `package.json`과 `package-lock.json`이며 manifest는 빌드에서 생성합니다.
- 개인정보처리방침 기준일은 2026-11-24이고 적용 버전은 0.5.8, 0.5.9, 0.6.0입니다.
  스토어 공개본이 아직 0.6.0이 아닐 수 있어 이전 버전을 함께 적었습니다. 스토어에
  0.6.0이 반영되면 0.6.0만 남깁니다.
- 개인정보처리방침에 영상 자막 표시를 추가했습니다. 자막 문장은 백그라운드를 거쳐
  재생 중인 KU 플레이어 문서로만 가고 외부 서버로는 가지 않습니다. 새 저장 항목은
  `unidock.video-captions.v1`(local, boolean)과 `unidock.video-caption-targets.v1`
  (session, 탭·문서 번호)입니다. 권한과 외부 전송 범위는 바뀌지 않았습니다.
- PR의 CI가 통과한 뒤 `main`에 병합합니다.
- 병합 커밋을 체크아웃하고 실제 자막·통계 서버 주소와 `UNIDOCK_PLAYBACK=1`,
  `UNIDOCK_AI_CAPTIONS=1`로 `npm run release`를 실행합니다. 테스트 서버 주소나
  개발용 key가 ZIP에 포함되지 않는지 패키징 검사로 확인합니다.
- 같은 병합 커밋에 `v0.6.0` 태그를 걸고, 그 커밋에서 만든 ZIP과 SHA-256
  inventory를 GitHub 릴리스에 첨부합니다.
- Chrome Web Store 제출과 운영 서버 배포는 이 GitHub 릴리스에 포함하지 않습니다.

## 0.5.9 GitHub 릴리스

- 대상: 학습 모듈 항목 강의의 자동 재생(시작 단계 이어보기 확인창 수락과
  저장 위치 기반 완료 판정)과 AI 자막 생성, 자막이 없는 일부 모듈 강의가 읽기 실패로
  표시되던 문제 수정, 자동 재생 시작 속도 개선, 홈의 전체 할 일 버튼 제거, AI 자막 카드 위치 조정.
- 산출물: `release/uniDock-0.5.9-chrome-mv3.zip`, `release/inventory.json`.
- 버전 원본은 `package.json`과 `package-lock.json`이며 manifest는 빌드에서 생성합니다.
- 개인정보처리방침 기준일은 2026-11-23이고 적용 버전은 0.5.8, 0.5.9입니다.
  Pages가 머지 시점에 먼저 갱신되고 스토어 공개본은 아직 0.5.8이라 두 버전을
  함께 적었습니다. 스토어에 0.5.9가 반영되면 0.5.9만 남깁니다.
  데이터 처리 범위는 바뀌지 않았습니다.
- 실제 자막·통계 서버 주소와 `UNIDOCK_PLAYBACK=1`, `UNIDOCK_AI_CAPTIONS=1`로
  `npm run release`를 실행합니다. 테스트 서버 주소나 개발용 key가 ZIP에
  포함되지 않는지 패키징 검사로 확인합니다.
- PR의 CI가 통과한 뒤 `main`에 병합하고 해당 커밋에 `v0.5.9` 태그를 겁니다.
  ZIP과 SHA-256 inventory를 GitHub 릴리스에 첨부합니다.
- Chrome Web Store 제출과 운영 서버 배포는 이 GitHub 릴리스에 포함하지 않습니다.

## 0.5.8 GitHub 릴리스

- 대상: 홈·내 과목·일정·설정 탐색 구조, 강의 상세의 재생·자막 진입,
  메뉴 전환 중 작업 유지, 실제 일시정지 안내와 기존 강의 탭 재개,
  자동 재생 차단 뒤 직접 재생 복구, 진행 알약 그림자 제거.
- 산출물: `release/uniDock-0.5.8-chrome-mv3.zip`, `release/inventory.json`.
- 버전 원본은 `package.json`과 `package-lock.json`이며 manifest는 빌드에서 생성합니다.
- 개인정보처리방침 기준일과 적용 버전은 2026-11-12, 0.5.8입니다.
  데이터 처리 범위는 그대로이며 LMS 일시정지와 권한 확인 후 재개 안내를 명확히 했습니다.
- 기능 빌드별 E2E 조건과 실제 탭 전환 진단을 보강했습니다. 원래의 간헐적
  visibility 실패 원인은 확정하지 않았으며, CI 작업 전체의 제한만 30분으로 늘렸습니다.
- 실제 자막·통계 서버 주소와 `UNIDOCK_PLAYBACK=1`, `UNIDOCK_AI_CAPTIONS=1`로
  `npm run release`를 실행합니다. 테스트 서버 주소나 개발용 key가 ZIP에
  포함되지 않는지 패키징 검사로 확인합니다.
- PR의 CI가 통과한 뒤 `main`에 병합하고 해당 커밋에 `v0.5.8` 태그를 겁니다.
  ZIP과 SHA-256 inventory를 GitHub 릴리스에 첨부합니다.
- Chrome Web Store 제출과 운영 서버 배포는 이 GitHub 릴리스에 포함하지 않습니다.

## 0.5.7 GitHub 릴리스

- 대상: 사이드 패널·재생목록·영상 선택 화면 개선, 탭 전환 중 재생 유지,
  네이티브 일시정지·재개 동기화, 안내 및 로컬 데이터 삭제 화면 정리.
- 산출물: `release/uniDock-0.5.7-chrome-mv3.zip`, `release/inventory.json`.
- 버전 원본은 `package.json`과 `package-lock.json`이며 manifest는 빌드에서 생성합니다.
- 개인정보처리방침 기준일과 적용 버전은 2026-11-11, 0.5.7입니다.
  실제 탭 전환·수동 재생 동작에 맞춘 안내를 포함합니다.
- 실제 자막·통계 서버 주소와 `UNIDOCK_PLAYBACK=1`, `UNIDOCK_AI_CAPTIONS=1`로
  `npm run release`를 실행합니다. 테스트 서버 주소나 확장 개발용 key가
  ZIP에 들어가지 않는지 패키징 검사로 확인합니다.
- PR의 CI가 통과한 뒤 `main`에 병합하고 해당 커밋에 `v0.5.7` 태그를 겁니다.
  ZIP과 SHA-256 inventory를 GitHub 릴리스에 첨부합니다.
- Chrome Web Store 제출과 운영 서버 배포는 이 GitHub 릴리스에 포함하지 않습니다.

## 0.5.2 GitHub 릴리스

- 대상: 0.5.1 배포 ZIP(`main`의 `37af29c`)에 빠진 사이드 패널 UI 개편과 다중 대학 연동 문서.
- 산출물: `release/uniDock-0.5.2-chrome-mv3.zip`, `release/inventory.json`.
- 개인정보처리방침 본문은 바뀌지 않았습니다. 기준일은 2026-11-03 그대로 두고 적용 버전만 0.5.2로 올렸습니다.
- 0.5.1과 같은 구성으로 `npm run release`를 실행합니다. `.env.local`에 `UNIDOCK_PLAYBACK=1`,
  `UNIDOCK_AI_CAPTIONS=1`, `UNIDOCK_CAPTION_SERVER`, `UNIDOCK_STATS_SERVER`가 모두 있어야 합니다.
- 태그는 UI 개편이 들어간 `main` 머지 커밋에 겁니다. 이미 게시된 `v0.5.1` 태그와 첨부물은 바꾸지 않습니다.

## 0.5.1 GitHub 릴리스

- 대상: 서버 계약 1.0.0 고정, 집계 통계 전환과 끄기·삭제 처리 보강, 로그인 복구 E2E 동기화.
- 산출물: `release/uniDock-0.5.1-chrome-mv3.zip`, `release/inventory.json`.
- 버전 원본은 `package.json`과 `package-lock.json`이며 manifest는 빌드에서 생성합니다.
- 개인정보처리방침 기준일은 2026-11-03, 적용 버전은 0.5.1입니다.
- `UNIDOCK_PLAYBACK=1`, `UNIDOCK_AI_CAPTIONS=1`, 실제 `UNIDOCK_CAPTION_SERVER`와
  `UNIDOCK_STATS_SERVER`를 제공해 `npm run release`를 실행합니다.
- 개발 도구의 minimatch는 GHSA-g3hv-75wg-m249 대응을 위해 11.0.1로 고정했습니다.
  릴리스 감사는 기존처럼 moderate 이상을 허용하지 않습니다.
- 이번 GitHub 릴리스는 Chrome Web Store 제출이나 운영 서버 배포를 뜻하지 않습니다.
  아래의 실제 LMS·계정·스토어 확인 항목은 확인된 것만 별도로 완료 처리합니다.

## 이전 릴리스 기록과 공통 출시 점검

상태(2026-10-28): 0.4.0 배포 준비 중. 0.4.0부터 배포 ZIP에 순차 자동 재생과 AI 자막 생성을 포함합니다. Chrome Web Store에는 아직 등록·제출하지 않았으므로 첫 등록 기준으로 정리합니다. 0.3.0은 `main`에 병합됐고(PR 6), 0.2.0·0.2.1은 GitHub 릴리스로만 배포했습니다.

## 준비된 산출물

- release/uniDock-0.4.0-chrome-mv3.zip: 자동 재생·AI 자막을 포함한 배포 후보 (`npm run release`로 생성, 저장소에는 포함하지 않음)
- release/inventory.json: ZIP 및 포함 파일 SHA-256
- public/privacy.html: 앱 내 개인정보 페이지 및 공개 게시용 원본 (기준일 2026-10-28, 적용 버전 0.4.0. 확인되지 않은 서버 처리 항목은 본문에서 빠져 있음)
- docs/privacy.html, docs/index.html: GitHub Pages 배포용 사본 (`npm run pages:sync`로 갱신, `pages:check`로 일치 확인)
- public/icons, store/assets: 새 유리 효과 로고 아이콘과 홍보(promo.png)·샘플 화면(assignments.png, recordings.png, schedule.png)
- LISTING.md: 등록 설명, 권한 사유, 데이터 처리 고지 초안 (0.4.0 범위 반영, 배포자 TODO 포함)
- ../SECURITY-REVIEW.md: 범위, 수정 사항, 잔여 위험 (0.4.0은 2026-10-28 절)

## 재현

```sh
npm ci
npm run release        # .env.local에 UNIDOCK_PLAYBACK=1, UNIDOCK_AI_CAPTIONS=1, UNIDOCK_CAPTION_SERVER=<자막 서버 origin> 필요
npm run contract:check  # Python 3.10+ 및 읽기 전용 ../ku-lms-cli가 있을 때
npm run store:assets   # 개발용: macOS Chrome, sips 필요. 개인 프로필 미사용
```

`npm run release`는 `notices` 재생성 → `UNIDOCK_RELEASE=1`로 `check`(pages 검사·lint·typecheck·테스트·빌드) → `npm audit` → `scripts/package-release.mjs`(manifest·ZIP allowlist 검사, ZIP·inventory 생성) 순서로 실행합니다. `UNIDOCK_RELEASE=1`은 개발용 manifest `key`를 넣지 않게 합니다. 패키징은 두 기능 플래그가 켜져 있지 않거나, 자막 서버가 E2E용 테스트 origin이거나, 번들에 그 테스트 origin이 남아 있으면 실패합니다. 자막 서버 origin은 공개 문서·UI·이슈에 적지 않고 `.env.local`에만 둡니다.

`npm run`은 `~/.npmrc` 등의 npm 설정을 `npm_config_*` 환경변수로 하위 명령에 넘깁니다. 전역 `allow-scripts` 설정이 있으면 npm 11이 하위 `npm audit`을 `EALLOWSCRIPTS`로 중단하므로, `release` 스크립트는 audit 단계에서만 `env -u npm_config_allow_scripts`로 이 변수를 제거합니다. 전역 설정은 바꾸지 않습니다.

통계 수집 서버 origin은 루트 `.env.local` 등의 `UNIDOCK_STATS_SERVER`를 빌드 시 읽습니다. 이 파일은 CI/다른 개발 환경에 자동 전달되지 않습니다. `npm run release`는 이 값이 없거나 `https://stats.test`이면 실패하고, 번들에서 GA 비밀값·엔드포인트·PostHog·`client_id`를 검사합니다. `npm run build`는 `.output/`만 갱신하므로 값을 바꾼 뒤 배포 ZIP은 `npm run release`로 다시 생성합니다.

ZIP 업로드 후 파일을 수정했다면 반드시 release를 다시 실행하고 해시를 갱신합니다. ZIP 루트에 manifest.json이 있어야 합니다. 소스 프로젝트 전체를 업로드하지 않습니다.

## 0.4.0 manifest와 권한

- 기능 권한: `sidePanel`, `activeTab`, `scripting`, `downloads`, `storage`에 `alarms`(자동 재생), `declarativeNetRequestWithHostAccess`·`identity`(AI 자막)를 추가. 이후 `offscreen`(AI 자막 준비를 패널 밖에서 진행)을 추가. 정확한 목록은 `package-release.mjs`가 강제합니다.
- 상시 호스트: `mylms.korea.ac.kr`, `canvas.korea.ac.kr`, `kucom.korea.ac.kr` (0.3.0과 동일).
- 선택 호스트(`optional_host_permissions`): `https://lms.korea.ac.kr/*`(팝업 자동 닫기), `https://korea-cms-object.cdn.gov-ntruss.com/*`(AI 자막의 음성 취득, ‘음성 보내기’를 누를 때만 요청). 설치·업데이트 때 묻지 않습니다.
- CSP `connect-src`: 통계 수집 서버, 강의 영상 CDN, 자막 서버 origin 하나씩.
- 콘텐츠 스크립트 선언: `content-scripts/lms.js`와 `content-scripts/player.js`(모든 프레임, LMS 두 호스트와 `kucom.korea.ac.kr/em/*`). `content-scripts/lms-popup.js`는 ZIP에 포함되지만 manifest에 선언하지 않고 opt-in 후 런타임 등록합니다.
- manifest `key`, `oauth2`는 없어야 합니다(`package-release.mjs`가 강제).
- 상시 권한과 콘텐츠 스크립트가 늘어 기존 설치에 업데이트 권한 경고가 뜰 수 있습니다. 첫 스토어 등록에는 해당하지 않지만 GitHub 릴리스 사용자에게는 안내가 필요합니다.
- 대시보드 권한 사유에 `alarms`, `declarativeNetRequestWithHostAccess`, `identity`, 선택 CDN 호스트 줄과 `storage`의 재생·자막 세션 용도가 추가됐습니다(LISTING.md 표). `offscreen` 줄도 대시보드에 넣어야 합니다.

## 0.4.0 확인

아래 항목은 아직 하지 않았습니다. 합성 E2E(`npm run test:e2e:full`, `test:e2e:playback`, `test:e2e:ai-captions`)는 실제 LMS·CDN·자막 서버·Google 로그인을 대신하지 않습니다.

- [ ] `package.json`·manifest 버전 0.4.0, 업데이트 안내(`entrypoints/updates/index.html`)를 0.4.0 변경으로 갱신
- [x] 개인정보처리방침 적용 버전 0.4.0으로 갱신하고 Pages 사본 동기화(`pages:check` 통과)
- [ ] 서버의 계정 정보·사용 기록 보관 기간, 계정 삭제·자막 삭제 요청 절차, 운영자 접근 통제, 모델 학습 미사용 확약, 처리 위탁 업체·저장 지역을 확정해 개인정보처리방침에 추가하고 LISTING의 배포자 TODO를 채운 뒤 `npm run pages:sync` (0.4.0 GitHub 릴리스는 이 항목 없이 배포)
- [x] LISTING의 0.4.0 범위, 기능 목록, 권한 사유, 음성·Google 계정 데이터 공개 반영
- [ ] 실제 `.env.local`로 `npm run release`를 끝까지 실행하고 manifest에 `key`가 없는지, CSP의 자막 서버 origin이 운영 서버인지 확인
- [ ] 0.3.0 설치본 위에 0.4.0을 올려 Chrome의 권한 경고 문구와 재승인 흐름 확인

AI 자막 (실제 Chrome, 압축 해제한 `.output/chrome-mv3`):

- [ ] 설정의 ‘AI 자막 서버’에서 실제 Google 계정 로그인 → 표시 이메일·오늘 남은 횟수 → 로그아웃 → 다시 로그인 → 모든 기기에서 로그아웃
- [ ] 자막 없는 실제 KU 강의에서 ‘AI 자막 생성’ → 확인 화면 문구 → ‘음성 보내기’ 때 CDN 권한 프롬프트 허용·거절(거절 시 요청 없음) → 업로드 → 대기 → ‘AI 생성’ 자막 표시 → TXT·JSON 다운로드
- [ ] 네트워크 탭에서 CDN 요청이 음성 범위만 받는지, 자막 서버 요청에 LMS 쿠키·URL·과목 ID·강의 제목·KU 콘텐츠 ID가 없는지 확인
- [ ] 음성 받기·업로드 중 패널을 닫아도 계속 진행되고 다시 열면 진행 상태가 보이는지, 다시 연 패널에서 취소가 되는지, 탭 이동·닫기 취소, 같은 강의 재요청 시 기존 작업 표시, 작업 종료 후 `chrome.declarativeNetRequest` 세션 규칙이 남지 않는지 확인
- [ ] 하루 7회 초과 시 안내와 초기화 시각, 처리 서버 꺼짐 안내
- [ ] ‘로컬 데이터 모두 삭제’ 후 `unidock.caption-session.v1`·`unidock.caption-install-salt.v1`·`unidock.caption-active-job.v1`이 없고 다시 로그인을 요구하는지 확인
- [ ] UI·콘솔·오류 문구 어디에도 자막 서버 hostname이 보이지 않는지 확인

순차 자동 재생 (실제 Chrome, 선택한 검증 강의에서만):

- [ ] 기본 꺼짐, 영상 체크 순서대로 전용 탭에서 1x 재생, `ended` 후 다음 영상 이동, 체크하지 않은 영상은 재생하지 않음
- [ ] 다른 탭으로 이동해도 확장이 재생을 멈추지 않는지, 같은 세션의 플레이어 수동 일시정지·재생이 패널과 동기화되는지
- [ ] 확장의 명시적 중지나 로그인 만료 뒤에는 네이티브 재생만으로 복구하지 않고 명시적 재개가 필요한지
- [ ] 브라우저·service worker 재시작 후 자동 재개하지 않는지, 패널의 재생 상태 삭제와 ‘로컬 데이터 모두 삭제’ 후 `unidock.playback.v2`·`unidock.playback.salt`가 없는지
- [ ] 기능을 켜지 않은 상태에서 `player.js`가 LMS·kucom 프레임에 주입돼도 재생·탐색을 바꾸지 않는지, 콘솔 오류가 없는지
- [ ] 실제 LMS의 시청·출석 기록 반영 여부를 확인하고, 확장이 완료·출석 API를 호출하지 않는지 네트워크 탭으로 확인
- [ ] Chrome 114와 현재 안정 버전에서 두 기능 로드와 위 핵심 흐름 확인
- [ ] 스토어 이미지에 AI 자막·자동 재생 화면이 필요한지 결정하고, 넣는다면 가상 데이터로 다시 생성

## 0.3.0 확인 (남은 항목은 0.4.0에도 적용)

2026-10-23 로컬 검증: `npm run check`(771 tests), 커버리지 80% 기준, production Chromium E2E 25 passed / 자동 재생 전용 8 skipped, PR 6 CI `verify` 통과. `scripts/package-release.mjs`의 manifest·ZIP allowlist 검사를 통과했고, `npm run release` 전체(notices·audit 포함)는 최종 ZIP을 만들 때 다시 실행합니다. 아래 실제 LMS·실제 Chrome 확인은 아직 하지 않았습니다. E2E는 합성 HTTPS LMS를 쓰며, 선택 권한은 headless에서 프롬프트에 응답할 수 없어 `chrome://extensions`의 developerPrivate API로 부여합니다.

- [x] 업데이트 안내(`entrypoints/updates/index.html`)를 0.3.0 변경으로 갱신하고 E2E 제목 확인
- [x] 개인정보처리방침 적용 버전 0.3.0, Pages 사본 동기화(`pages:check` 통과)
- [x] LISTING의 0.3.0 범위, 기능 목록, 권한 사유(선택 호스트·팝업 설정 저장) 반영
- [ ] `.output/chrome-mv3`를 압축 해제 상태로 로드한 실제 Chrome에서 팝업 자동 닫기: 기본 꺼짐, 켤 때 권한 프롬프트 허용·거절, 빠른 끄기→켜기 후 켜짐 유지, 이미 열린 포털 탭에 즉시 적용, `chrome://extensions`에서 권한 회수 시 꺼짐, 브라우저 재시작 후 등록 유지, 로컬 데이터 삭제 후 권한 반납
- [ ] 실제 `lms.korea.ac.kr`에서 공지 팝업과 미참여 설문 안내만 닫히고 ‘로그아웃’, ‘오늘 하루 보지 않기’, 다른 컨트롤은 건드리지 않는지, ‘설문 나가기’ 이후 LMS 동작
- [ ] 실제 과목의 게시판 영상: 녹화 강의 목록 표시, ‘강의 열기’로 KU 플레이어 탭이 열리는지, 그 탭에서 자막 감지, ‘LMS 게시판에서 보기’ 경로, 글이 많은 과목에서 20초 안에 완료되는지와 실패 시 ‘게시판 영상을 불러오지 못해…’ 안내
- [ ] 플레이어를 LMS 밖에서 열었을 때 시청 기록 처리 차이 확인(게시판 백업 영상은 출석 항목이 아니라는 가정)
- [ ] 실제 Planner 응답에서 일정 과제·공지·기타 구분(토론은 과제로 분류)
- [ ] Chrome 114와 현재 안정 버전에서 위 항목 중 선택 권한·런타임 등록 경로 확인
- [x] 샘플 화면을 실제 패널 구성요소로 다시 생성: 과제, 주차학습·게시판 녹화 강의, 일정 과제·공지 구분 (`node scripts/store-assets.mjs`)
- [ ] 스토어 이미지(promo.png, assignments.png, recordings.png, schedule.png)와 새 아이콘이 실제 0.3.0 패널과 일치하는지 실제 Chrome에서 비교

## 제출 전 필수 (아직 완료되지 않음)

계정·공개 정책:

- [ ] 배포자 표시명, 공개 지원 이메일/지원 URL 결정 및 스토어 계정 연락처 등록 (LISTING의 ‘미정’ 항목). 개인정보처리방침은 문의처를 스토어 등록 페이지의 지원 연락처로 안내하므로 본문 수정은 필요 없음
- [ ] GitHub Pages를 `main`의 `/docs`로 설정하여 공개 HTTPS URL에 게시하고, 비로그인 브라우저에서 `/privacy.html`이 ‘적용 버전: 0.4.0’으로 보이는지 확인한 뒤 LISTING과 대시보드에 URL 입력 ([배포 안내](../../README.md#개인정보처리방침-github-pages-배포))
- [ ] Chrome Web Store 개발자 등록 및 계정 보안/2단계 인증 요구 충족. 비용 지급·계정 설정은 배포자 수행

GA4 집계 사용 통계 (공개 정책의 약속과 일치해야 함, 지표 정의는 [ANALYTICS.md](../ANALYTICS.md)):

- [ ] `unidock-server/stats/README.md`에 따라 별도 통계 컨테이너·DB role 배포, Cloudflare Tunnel 연결과 접근 로그·Logpush 비활성 확인
- [ ] 전용 GA4 속성: 시간대 Asia/Seoul, 데이터 보관 2개월, Google 신호 끄기, 서버 저장소의 관리 도구로 맞춤 정의 등록
- [ ] 테스트 속성에서 수집 서버 관리자 export `?validate=1`로 Measurement Protocol 검증
- [ ] 운영 전에 테스트 속성에서 Data API로 맞춤 측정항목 실제 값 확인(서버 저장소의 보고서 도구 사용). HTTP 2xx는 수신 증거가 아님
- [ ] 최종 배포 ZIP을 실제 `UNIDOCK_STATS_SERVER`로 재생성하고 재로드하여 수신 확인
- [ ] 첫 안내 표시 전 전송 없음, 업데이트 시 거절 유지·변경 안내·이전 설치 UUID 삭제, 끄기 후 즉시 중단·미전송 삭제, 로컬 데이터 삭제 후 켜짐/꺼짐 유지 확인

실제 LMS·브라우저 (이전 버전부터 남은 항목):

- [ ] 실제 LMS의 로그인 전/후, 403·세션 만료, 과제·일정·강의 여러 페이지, 안전한 탭 열기 확인
- [ ] 실제 주차학습·게시판/공지에서 PDF·PPTX·PPT 첨부파일이 하나의 강의 자료 목록에 표시되는지 확인. 학교 전용 외부 도구·본문 링크·답글 첨부는 Canvas 첨부 메타데이터 범위와 구분
- [ ] 실제 LTI 자막/다운로드·권한 미승인·자막 없음·cross-origin iframe·파일 내용 검증
- [ ] Chrome 114와 현재 안정 버전의 Side Panel, activeTab, MAIN/documentIds, 다운로드 동작 확인
- [ ] 기관/강의 자료 이용 조건과 자막 저장 권한 확인. 대학 공식 제품으로 오인시키는 이름·로고·설명 사용 금지

대시보드 입력:

- [ ] LISTING의 짧은 설명·상세 설명·단일 목적·권한 사유·데이터 공개 항목을 그대로 입력하고, 음성 전송과 Google 계정 정보를 데이터 공개 항목에 빠짐없이 신고했는지 확인
- [ ] 배포자가 LISTING의 데이터 항목·Limited Use 선언·국가/배포 대상·지원 연락처를 확인
- [ ] 아래 심사용 로그인 제한 설명을 제출하고, 심사에서 요구하는 접근 수단을 확보

## 승인 후

- [ ] 스토어 설치본에서 설정 화면 버전 0.4.0, 개인정보처리방침 링크, 자동 재생·팝업 닫기 기본 꺼짐, 사용 통계는 첫 안내 표시 후 기본 켜짐, AI 자막 로그아웃 상태 확인
- [ ] 첫 등록이므로 설치 사용자에게 `NEW` 배지·업데이트 안내가 뜨지 않는 것이 정상. 다음 버전부터 스토어 업데이트 후 새 탭 없이 배지와 패널 알림이 한 번 표시되고 열린 LMS 탭이 새로고침 없이 조회되는지 확인
- [ ] GitHub 릴리스 `v0.4.0`에 같은 ZIP과 `inventory.json`을 첨부하고 해시가 스토어 업로드본과 같은지 확인

## 심사자 안내 초안

이 제품은 로그인된 고려대 LMS 세션을 사용합니다. 개발자에게 비밀번호를 보내거나 확장에 자격 증명을 입력하지 않습니다. 회원 가입은 대학의 권한 관리에 따르므로 공개 테스트 계정이 현재 없습니다. 실제 LMS 접근 없이는 핵심 조회 기능을 완전히 검증할 수 없습니다. 배포 전 기관 정책에 맞는 심사용 접근 방법 또는 심사팀과 합의한 검증 자료가 필요합니다. 대학 사용자 비밀번호·쿠키를 ZIP/설명/영상에 넣지 않습니다.

오프라인 샘플 이미지는 실제 사이드 패널 구성요소와 가상 데이터로 만든 것이며 production에 숨겨진 심사 전용 동작이나 원격 데모 모드는 없습니다. 자막은 사용자가 직접 연 플레이어에서 감지합니다. 순차 자동 재생은 사용자가 체크한 영상만 전용 탭에서 정상(1x) 속도로 재생하며, 다른 탭으로 이동해도 확장이 재생을 멈추지 않습니다. 같은 세션의 플레이어 수동 일시정지·재생 상태를 추적합니다. 배속·완료/출석 API 호출·keepalive는 없습니다. AI 자막은 자막이 없는 강의에서 사용자가 Google 계정으로 로그인하고 확인한 경우에만 현재 강의의 음성을 개발자의 자막 서버로 보냅니다. LMS 쿠키·URL·과목 ID·강의 제목은 보내지 않습니다. 심사에서 AI 자막을 확인하려면 자막 서버에 로그인할 수 있는 Google 계정이 필요합니다. **TODO(배포자): 심사용 Google 계정 허용 방법(허용 목록 등)을 정하고 여기에 적기.**

## 실제 제출 (이 작업에서는 수행하지 않음)

Developer Dashboard에서 새 항목 생성 → 위 ZIP 업로드 → 등록 설명/아이콘/홍보 이미지/화면 입력 → 권한 사유/데이터 고지/공개 정책 URL 입력 → 테스트 안내 및 배포 대상 확인 → 배포자가 최종 내용 검토 후 심사 제출. 승인 전에는 배포 완료로 공지하지 않습니다.

공식 참고 (2026-09-11 확인):

- https://developer.chrome.com/docs/webstore/publish
- https://developer.chrome.com/docs/webstore/images
- https://developer.chrome.com/docs/webstore/cws-dashboard-privacy
- https://developer.chrome.com/docs/webstore/program-policies/user-data-faq
- https://developer.chrome.com/docs/webstore/program-policies/limited-use
- https://developer.chrome.com/docs/webstore/program-policies/mv3-requirements
