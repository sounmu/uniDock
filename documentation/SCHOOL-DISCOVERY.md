# 다른 학교 지원을 위한 진단 모드 설계

2026-11-30 작성. 설계 문서이며 아직 구현하지 않았다. 다중 대학 원칙은 [MULTI-UNIVERSITY.md](MULTI-UNIVERSITY.md)를 따른다.

## 목적

지원하지 않는 학교의 학생이 자기 브라우저에서 진단 모드를 실행하면, 그 학교 LMS가 어떤 제품인지와 응답 구조가 어떤지를 개인정보 없이 모아 개발 측에 전달한다. 개발 측은 이 보고서로 학교 설정과 어댑터를 만들고 테스트한 뒤 배포한다.

진단 모드가 하는 일은 조사 자동화까지다. 학교 지원 코드는 사람이 검토한 PR로만 들어간다.

## 원칙

- 비밀번호를 받지 않는다. 학생이 평소처럼 로그인한 탭에서 그 세션으로만 읽는다.
- 사용자가 버튼을 눌렀을 때만 실행한다. 자동 실행이나 백그라운드 수집은 없다.
- 값은 버리고 구조만 남긴다. 제외할 항목을 고르는 방식(블랙리스트)이 아니라 남길 항목만 허용하는 방식(화이트리스트)으로 비식별화한다.
- 보내기 전에 보낼 내용을 전부 보여주고 동의를 받는다.
- 새 상시 권한을 추가하지 않는다. 지금 있는 `activeTab`과 `scripting`을 쓴다.
- 기존 보안 규칙을 그대로 지킨다. 범용 fetch나 proxy는 만들지 않고, 요청 URL은 내부에서 만들며 제품별 허용 목록으로 검증한다. 패널은 URL을 넘기지 않는다. 로그에는 고정 코드만 남긴다(`AGENTS.md`, `src/AGENTS.md`).

## 조사 결과

### 참고할 오픈소스와 제품

학교를 자동으로 조사해 어댑터까지 만들어 주는 오픈소스는 찾지 못했다. 대신 부분적으로 참고할 것은 있다.

| 대상                                                                                                                            | 참고할 점                                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [BetterCampus(구 BetterCanvas)](https://github.com/UseBetterCanvas/)                                                            | 오픈소스 확장. 학교마다 다른 Canvas 도메인에서 동작하고 Moodle, Blackboard, Brightspace로 넓혔다. 학교 도메인 위에서 사용자 세션으로 Canvas API를 부르는 방식이 uniDock과 같다       |
| [Better Canvas (Sideband)](https://github.com/sidebandstudio/Better-Canvas/)                                                    | "Canvas API 호출은 학교 도메인에 머물고 기존 세션을 쓴다"는 원칙을 명시한다. 스토어 설명 문구의 참고 자료로 쓸 수 있다                                                               |
| [Tasks for Canvas](https://chromewebstore.google.com/detail/tasks-for-canvas-%E2%80%93-now-su/kabafodfnabokkkddjbnkgbcbmipdlmb) | 한 확장에서 Canvas, Blackboard, D2L을 함께 지원한다. LMS 제품을 기준으로 어댑터를 나누는 구조의 사례다                                                                               |
| [LintLearn](https://github.com/lintware/LintLearn)                                                                              | MV3 확장이 Canvas와 Blackboard에서 영상, 자막, 파일을 읽는다. 플레이어 쪽 구조를 비교할 자료다                                                                                       |
| [SigTools 이슈 #49](https://github.com/msramalho/SigTools/issues/49)                                                            | Moodle에서 `M.cfg.sesskey`로 세션 키를 얻어 AJAX 웹서비스를 부르는 실제 사례다                                                                                                       |
| [google/har-sanitizer](https://github.com/google/har-sanitizer), [har-scrub](https://github.com/aamirtechs/har-scrub)           | 비식별화 사례. har-scrub은 Chrome의 "sanitized" HAR가 Cookie, Set-Cookie, Authorization 헤더만 지우고 URL, 쿼리, 본문의 토큰은 그대로 둔다고 지적한다. 블랙리스트 방식이 새는 이유다 |
| [quicktype](https://github.com/glideapps/quicktype)                                                                             | 샘플 JSON에서 스키마와 TypeScript 타입을 만든다. 확장에 넣기에는 크므로 개발 측 도구(보고서를 타입과 fixture로 변환)에서만 쓴다                                                      |

정리하면 수집과 비식별화는 직접 작게 만들고, 보고서를 개발용 타입으로 바꾸는 단계에 quicktype을 쓰는 것이 맞다.

### 국내 LMS 지형

| 계열                                  | 확인된 사례                                                                                                                                                                                                                               | 의미                                                                                          |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Canvas 기반 (자이닉스 LearningX 포함) | 고려대, [한양대](https://unisquads.io/w/%ED%95%99%EC%8A%B5%20%EA%B4%80%EB%A6%AC%20%EC%8B%9C%EC%8A%A4%ED%85%9C), [중앙대, 부산외대](https://www.newsworks.co.kr/news/articleView.html?idxno=308612), [수원대](https://canvas.suwon.ac.kr/) | 지금의 Canvas 어댑터를 재사용할 가능성이 크다. 학교별 차이는 LearningX 확장 경로와 플레이어다 |
| Moodle 기반 (유비온 Coursemos 포함)   | [세종대, KAIST KLMS](https://unisquads.io/w/%ED%95%99%EC%8A%B5%20%EA%B4%80%EB%A6%AC%20%EC%8B%9C%EC%8A%A4%ED%85%9C), [인하대](https://www.dhnews.co.kr/news/view/179521842404232)                                                          | 두 번째 어댑터 후보다. 학교가 자체 운영하는 경우가 많아 버전 차이가 크다                      |

이 표는 공개 기사와 위키를 근거로 했으며 학교별로 직접 확인하지 않았다. 실제 제품은 진단 보고서로 확정한다.

### 다른 제품을 지원할 때 신경 쓸 부분

**권한과 스토어**

- 새 학교 도메인을 `host_permissions`에 넣으면 업데이트할 때 기존 사용자 전원에게 권한 재승인 창이 뜬다. 학교 도메인은 `optional_host_permissions`에 넣고 사용자가 그 학교를 고를 때 요청한다. 포털 팝업 권한이 이미 이 방식이다(`wxt.config.ts`). 근거: [Declare permissions](https://developer.chrome.com/docs/extensions/develop/concepts/declare-permissions)
- 실행할 때 알게 되는 호스트는 `optional_host_permissions`에 `https://*/*`를 넣어 요청할 수 있다([chrome.permissions](https://chrome.jscn.org/docs/extensions/reference/permissions/)). 다만 범위가 넓어 심사 부담이 커진다. 진단은 `activeTab`으로 하고, 학교 도메인은 확인된 것만 릴리스마다 목록에 추가한다.
- `activeTab` 권한은 사용자 동작 직후 그 탭에만 임시로 주어지고, 페이지를 이동하면 사라진다. 진단은 한 번의 클릭 안에서 끝나야 한다.
- [Limited Use 정책](https://developer.chrome.com/docs/webstore/program-policies/limited-use/): 단일 목적에 필요한 데이터만 모으고, 공개한 용도로만 쓰며, 화면 안에서 고지하고 동의를 받아야 한다. 진단 보고서를 전송하기 전에 개인정보처리방침과 스토어 고지를 고친다.

**비식별화**

- 토큰은 헤더뿐 아니라 URL 쿼리, 응답 본문, HTML 속성에도 있다. Canvas의 `_csrf_token`, Moodle의 `sesskey`, LearningX 토큰이 그 예다. 남길 필드를 정해 두고 나머지는 전부 버린다.
- 과목 수나 과제 수 같은 메타데이터도 사람을 특정하는 단서가 될 수 있다. 개수는 구간(`1`, `2-5`, `6+`)으로만 남긴다.
- 날짜 값은 형식만 남긴다(`iso8601`, `epoch`, `local-string`). 실제 날짜는 남기지 않는다.

**제품별 차이**

- Canvas: 학교마다 버전과 플러그인이 다르다. 페이지네이션은 `Link` 헤더를 쓰고, 학교에 따라 `per_page` 상한이 다르다.
- LearningX: 학교마다 별도 경로와 토큰 방식이 있을 수 있다. 고려대 구현을 일반화하지 말고 보고서로 확인한다.
- Moodle: 읽기도 `lib/ajax/service.php`에 POST로 요청하고 `sesskey`가 필요하다. AJAX를 허용한 함수만 부를 수 있다([Moodle AJAX](https://moodledev.io/docs/4.5/guides/javascript/ajax)). "GET만 허용" 규칙에 Moodle 전용 예외(읽기 함수 이름 허용 목록)가 필요하다. `M.cfg.sesskey`는 페이지 MAIN world에 있어서, 격리된 content script에서 읽으려면 별도 방법이 필요하다(열린 결정 1).
- 로그인: SSO 때문에 LMS, 포털, 플레이어 도메인이 서로 다른 경우가 많다. 진단 중에 보인 출처를 모두 기록한다.
- 플레이어: Kollus, 자이닉스 Commons, 자체 플레이어처럼 학교마다 다르다. DRM이 걸린 플레이어는 자막과 AI 자막을 지원하지 못할 수 있다. 이런 경우는 빈 결과로 감추지 말고 "미지원"으로 표시한다.
- 시간대와 언어: 마감 시각이 UTC인지 KST 문자열인지 학교마다 다르다. 시간대가 없는 시각은 추측하지 않는다. 값은 남기지 않고, 형식(`local-string`)과 시간대가 없다는 사실만 보고서에 표시한다.
- LMS 부하와 약관: 요청 수를 작게 묶고(아래 상한), 사용자가 직접 실행한 경우에만 요청한다.

## 파이프라인

```
학생 브라우저: 시작 → 탐지 → 구조 수집 → 비식별화 → 미리보기·동의 → 파일 저장 또는 전송
서버:         접수 → 보관(기한 있음)
개발 측:      이슈 생성 → 타입·fixture 생성 → 학교 프로필 PR → 리뷰 → 배포
```

### 1. 시작

학생이 자기 학교 LMS 탭에서 도구 모음의 uniDock 아이콘을 눌러 패널을 연다. 이때 그 탭에 `activeTab` 임시 권한이 생긴다(패널 안의 버튼만으로는 생기지 않는다). 이어서 설정 화면의 "우리 학교 추가 요청" 버튼을 눌러 시작한다. 패널은 "현재 탭 진단 시작"만 요청하고 URL이나 출처는 넘기지 않는다. worker가 `activeTab`으로 받은 탭에 진단 content script를 주입한다.

### 2. 탐지

제품 탐지기는 정해진 순서로 동작하고, 탐지기마다 확인할 경로와 DOM 신호가 고정되어 있다.

| 제품               | 신호                                                    |
| ------------------ | ------------------------------------------------------- |
| Canvas / LearningX | `/api/v1/users/self` JSON 응답, `/learningx/` 경로 존재 |
| Moodle             | 페이지 HTML의 Moodle 표식, `lib/ajax/service.php`       |
| Blackboard         | `/learn/api/public/v1`                                  |
| Brightspace        | `/d2l/api/versions/`                                    |
| 알 수 없음         | 위 신호 없음. 출처 목록과 HTML 메타 정보만 기록         |

### 3. 구조 수집

제품별 허용 목록의 읽기 요청만 보낸다. 상한은 과목 2개, 요청 20개, 요청당 5초, 전체 30초다. 요청 URL은 탐지 결과와 고정 경로 템플릿으로 진단 모듈 안에서 만들고, 진단 전용 검증 함수(`src/discovery/collect.ts` `collectionUrl`)를 통과해야 한다. `security/policy.ts`의 `readUrl`은 넓히지 않는다.

### 4. 비식별화

응답 JSON을 타입 골격으로 바꾼다.

- 문자열: `string`과 길이 구간
- 숫자: `int` 또는 `float`
- 날짜처럼 보이는 문자열: 형식 이름만
- URL: 출처를 뺀 경로 템플릿(`/courses/:id/assignments`)
- 배열: 첫 3개 원소의 골격을 합친 것과 길이 구간
- 키 이름: 알려진 구조 필드 이름 목록(Canvas, Moodle, Blackboard, Brightspace의 공개 API 필드)에 있을 때만 그대로 두고, 나머지는 모두 `<key>`로 합친다. 학번, 아이디, 토큰을 키로 쓰는 응답도 있어서 문자 종류 검사로는 막지 못한다. 목록에 없는 실제 필드 이름은 같이 하는 세션에서 확인한다

이 변환은 순수 함수로 만들고, 입력에 넣은 무작위 문자열이 출력에 절대 나타나지 않는다는 테스트로 고정한다.

### 5. 미리보기와 동의

보고서 전체를 화면에 보여준다. "파일로 저장"과 "보내기" 중에서 고르고, 둘 다 사용자가 눌러야만 동작한다.

### 6. 접수 (서버)

`POST /v1/discovery-reports`. stats와 같은 원칙으로 별도 DB와 role을 쓰고, 계정과 연결하지 않으며, 90일 뒤 삭제하고, IP별 rate limit을 둔다. 운영 서버 출처가 이미 CSP `connect-src`에 있어서 확장 CSP는 바꾸지 않는다. API 계약은 서버 `contracts/` 절차를 따른다.

### 7. 개발 측 처리

관리 도구가 새 보고서를 가져와 GitHub 이슈를 만든다. 같은 학교 출처의 보고서는 한 이슈로 묶고 요청 수를 센다. GitHub 토큰을 운영 서버에 두지 않기 위해 이슈 생성은 개발 측 스크립트가 맡는다.

이어서 보고서를 quicktype으로 TypeScript 타입과 합성 fixture로 바꾼다. 이미 지원하는 제품이면 학교 프로필 PR을 만들고 계약 테스트를 돌린다. 모르는 제품이거나 구조가 크게 다르면 "실시간 세션 필요"로 분류한다.

## 보고서 형식 초안

```json
{
  "schemaVersion": 1,
  "extensionVersion": "0.9.0",
  "createdOn": "2026-12-01",
  "product": {
    "guess": "canvas",
    "evidence": ["api-v1-users-self", "learningx-path"]
  },
  "origins": ["https://lms.example.ac.kr", "https://player.example.ac.kr"],
  "endpoints": [
    {
      "template": "/api/v1/courses/:id/assignments",
      "method": "GET",
      "status": 200,
      "contentType": "application/json",
      "pagination": "link-header",
      "count": "2-5",
      "shape": { "id": "int", "name": "string(1-50)", "due_at": "iso8601|null" }
    }
  ],
  "player": { "hosts": ["player.example.ac.kr"], "kind": "unknown" }
}
```

과목명, 과제명, 사람 이름, 학번, 실제 ID, 실제 날짜, 쿼리 문자열은 어떤 필드에도 들어가지 않는다.

## PR 단위 개발 순서

E는 확장 저장소, S는 서버 저장소다. 각 PR은 앞 PR이 병합된 뒤에 시작한다.

| PR         | 저장소   | 내용                                                                                                                                                                                                 | 완료 기준                                                                                                                       |
| ---------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| 1          | E        | 정책 문서 갱신. `AGENTS.md`, `src/AGENTS.md`, `SECURITY-REVIEW.md`에 진단 모드 예외(사용자 실행, activeTab 탭 한정, 구조만 수집)를 명시하고 ROADMAP에 항목 추가                                      | 리뷰 통과. 코드 변경 없음                                                                                                       |
| 2          | E        | 학교 프로필 모델 도입. `KOREA_ORIGINS`를 학교 프로필 레지스트리(출처, LMS 제품, 플레이어 종류)로 옮긴다                                                                                              | 기존 테스트, 타입체크, E2E 통과. 고려대 동작과 manifest 변경 없음                                                               |
| 3          | E        | 학교 프로필에 접근 방식(`install`/`optional`)을 두고 manifest의 `host_permissions`와 `optional_host_permissions`를 프로필에서 만든다. 학교 선택 화면과 권한 요청은 사용처가 생기는 PR 9에서 추가한다 | 설치 권한 목록이 이전과 같음, 선택 권한 학교가 설치 권한에 들어가지 않음을 테스트. manifest 비교로 재승인 창이 뜨지 않음을 확인 |
| 4          | E        | 보고서 스키마와 비식별화 순수 함수                                                                                                                                                                   | 무작위 문자열 누출 0건 테스트, 키 치환과 구간화 테스트                                                                          |
| 5          | E        | 제품 탐지(P0). `UNIDOCK_DISCOVERY` 빌드 플래그 추가(`wxt.config.ts` `buildFlags()`, 분기는 `entrypoints/`에서만), activeTab 주입 content script, 탐지기, 설정 화면에 결과 표시                       | 고려대에서 Canvas/LearningX로 탐지. 가짜 페이지 fixture로 Moodle, Blackboard, Brightspace, 알 수 없음 탐지 테스트               |
| 6          | E        | Canvas 계열 구조 수집. 진단 전용 경로 템플릿 목록과 검증 함수(`readUrl`은 넓히지 않음), 요청 상한                                                                                                    | 허용 목록 밖 URL 거부 테스트, 상한 초과 시 중단 테스트                                                                          |
| 7          | E        | 미리보기와 파일 저장(P1 완료)                                                                                                                                                                        | 화면을 390px, 1440px에서 확인. 저장 파일이 스키마를 통과                                                                        |
| 테스트 1차 | 사람     | 다른 학교 친구들이 개발 빌드로 진단을 실행하고 파일을 전달                                                                                                                                           | 학교별 보고서 확보                                                                                                              |
| 8          | E (도구) | 보고서를 타입과 합성 fixture로 바꾸는 스크립트(quicktype), 어댑터 계약 테스트 틀                                                                                                                     | 1차 보고서로 fixture 생성 성공                                                                                                  |
| 9          | E        | 첫 신규 학교(Canvas 계열) 프로필 추가. 선택 권한, 어댑터 차이 반영                                                                                                                                   | 해당 학교 친구가 실제 계정으로 과제, 일정, 자료 조회 확인                                                                       |
| 10         | S        | 진단 보고서 접수 API, 계약, DB 마이그레이션, 보관 기한 삭제, rate limit                                                                                                                              | 서버 테스트와 계약 검사 통과                                                                                                    |
| 11         | E        | "보내기" 연결, 개인정보처리방침과 스토어 고지 갱신(P2)                                                                                                                                               | 개발 서버로 전송 확인. `privacy.html`과 `LISTING.md` 반영                                                                       |
| 12         | 도구     | 새 보고서를 GitHub 이슈로 만드는 스크립트, 같은 학교 묶기                                                                                                                                            | 중복 보고서가 한 이슈로 합쳐짐                                                                                                  |
| 13         | E        | Moodle 어댑터 시작. 열린 결정 1을 정한 뒤 진행                                                                                                                                                       | Moodle 학교 보고서 기준 계약 테스트 통과                                                                                        |
| 14         | 도구     | Canvas 계열 학교 프로필 PR 자동 생성(P3)                                                                                                                                                             | 보고서 하나로 PR 초안이 생성되고 사람이 검토                                                                                    |

PR 2와 3은 진단 모드가 없어도 다른 학교를 추가하려면 반드시 필요하다. 그래서 가장 앞에 둔다. 테스트 1차는 서버 없이 PR 7까지만으로 시작할 수 있다.

## PR 8~14 상세

PR 1~7은 진행하면서 코드와 함께 구체화한다. 아래는 그 뒤 단계의 범위, 변경 위치, 테스트, 주의점이다.

### PR 8. 보고서를 타입과 fixture로 바꾸는 도구

- 위치: `scripts/discovery-fixture.mjs`, `tests/fixtures/discovery/`.
- 입력은 PR 4 스키마를 통과한 보고서 파일이다. 스키마 검사를 통과하지 못하면 아무것도 쓰지 않는다.
- 각 endpoint의 `shape`을 합성 JSON으로 펼친다. 문자열은 `placeholder-<길이>`, 날짜는 고정 기준일, ID는 1부터 증가하는 값이다. 실제 값은 애초에 보고서에 없다.
- quicktype은 devDependency로만 넣고 합성 JSON에서 TypeScript 타입을 만든다. 출시 번들에는 들어가지 않아야 하므로 `scripts/package-release.mjs` 검사로 확인한다.
- 어댑터 계약 테스트 틀: 합성 fixture를 학교 프로필의 파서(`src/domain.ts` 계열)에 넣어 과목, 과제, 일정 투영이 예외 없이 나오는지 확인한다. 파서가 모르는 필드는 무시하고, 필수 필드가 없으면 빈 목록 대신 오류를 낸다.
- 테스트: 잘못된 보고서는 거부한다. 같은 보고서는 항상 같은 fixture가 된다(결정적 생성). 합성 fixture는 고려대 파서를 통과한다.

### PR 9. 첫 신규 학교 추가 (Canvas 계열)

- 친구 테스트 1차 보고서 중 Canvas/LearningX로 판별된 학교 하나를 고른다.
- `src/schools.ts`에 프로필을 추가하고, 그 학교의 LMS 출처는 `optional_host_permissions`에만 넣는다. 필수 권한과 CSP는 바뀜지 않아야 한다.
- 학교 선택 화면을 추가한다. 사용자가 학교를 고르면 클릭 안에서 그 학교의 선택 권한(`schoolHostPermissions().optional` 중 해당 학교 패턴)을 요청하고, 거부하거나 반납하면 그 학교 기능을 끈다. 팝업 자동 닫기의 권한 요청과 직렬화(`runPopupChange`) 방식을 재사용한다.
- LMS content script는 권한을 받은 뒤 런타임에 등록한다(팝업 자동 닫기와 같은 방식).
- `security/policy.ts`의 경로 허용 목록은 학교 프로필의 LMS 제품별로 고른다. 출처 검사는 선택한 학교 프로필의 출처로 넣힌다.
- 저장되는 식별자(재생 목록, 자막 캐시, 통계)에 학교 ID를 붙여 학교 간 충돌을 막는다. 기존 고려대 데이터는 학교 ID `korea`로 간주해 그대로 읽힌다.
- 플레이어가 다르면 자막, AI 자막, 순차 재생은 그 학교에서 "미지원"으로 표시한다. 조회 기능부터 연다.
- 검증: 친구가 실제 계정으로 과제, 일정, 자료 조회를 확인한다. 고려대 전체 E2E가 그대로 통과한다.

### PR 10. 진단 보고서 접수 API (서버)

- 위치: 서버 저장소에 `discovery/` 서비스를 두거나 stats 바이너리에 별도 핸들러와 별도 DB role로 둔다. stats의 "로그인 토큰, 사용자 ID 미사용" 원칙을 그대로 따른다.
- `POST /v1/discovery-reports`: 본문 크기 상한(예: 64KiB), 스키마 검사(PR 4와 같은 JSON Schema를 `contracts/`에 고정), IP별 rate limit, 응답은 `202`와 접수 번호만.
- 저장: 보고서 본문, 접수일(날짜 단위), 학교 출처. IP는 저장하지 않는다. 90일 지난 행은 정기 작업으로 삭제한다.
- 관리용 조회: 기존 관리 도구의 인증 방식으로만 열고 공개 API 문서에는 넣지 않는다.
- 계약: 서버 `contracts/` 절차로 새 계약을 추가하고, 확장의 `documentation/api/` 고정본은 스크립트로 다시 만든다(직접 수정 금지).
- 배포 순서: 서버 배포가 먼저고 확장 PR 11이 나중이다.

### PR 11. "보내기" 연결과 고지 갱신

- 미리보기 화면의 "보내기" 버튼이 PR 10 API로 보고서를 보낸다. 전송은 worker가 맡고, 패널은 보고서 핸들만 넘긴다.
- 전송 대상 출처는 이미 CSP에 있는 stats 서버 출처다. CSP가 바뀌지 않았는지 manifest 비교로 확인한다.
- `public/privacy.html`을 갱신하고 `npm run pages:sync`를 실행한다. `documentation/store/LISTING.md`의 데이터 고지와 단일 목적 문구도 갱신한다.
- 이 PR에서 `UNIDOCK_DISCOVERY`를 출시 빌드에 켜고, `scripts/package-release.mjs`의 허용 목록과 검사를 함께 갱신한다.
- 테스트: 전송 실패(네트워크, 4xx, 5xx) 시 파일 저장을 안내한다. 동의 전에는 수집 서버로 보고서가 나가지 않는다(네트워크 기록으로 확인). 진단 단계의 같은 출처 LMS 요청은 이 검사 대상이 아니다.

### PR 12. 보고서를 GitHub 이슈로 만드는 스크립트

- 개발 측 스크립트가 관리 조회 API에서 새 보고서를 가져와 `gh`로 이슈를 만든다. GitHub 토큰은 운영 서버에 두지 않는다.
- 같은 학교 출처는 한 이슈로 묶고, 이슈에 요청 수와 최근 보고서 요약(제품 추정, endpoint 수, 플레이어 호스트)을 갱신한다.
- 보고서 본문은 공개 이슈에 붙이지 않는다. 구조만 있어도 공개 저장소에 쌓일 이유가 없다. 요약만 올리고 본문은 접수 번호로 참조한다.
- 스크립트는 여러 번 실행해도 같은 결과가 나와야 한다(이미 처리한 접수 번호는 건너뜀).

### PR 13. Moodle 어댑터 시작

- 선행 조건: Moodle 학교의 보고서와 열린 결정 1(sesskey 읽는 방법)의 결정.
- 요청은 `lib/ajax/service.php`에 대한 POST지만 읽기 함수만 허용한다. 후보는 `core_course_get_enrolled_courses_by_timeline_classification`, `core_calendar_get_action_events_by_timesort`, `core_course_get_contents`다. 함수 이름 허용 목록과 인자 형식을 `security/policy.ts`에 둔다.
- Moodle의 의미를 공통 계약으로 맞춘다. 제출 상태, 마감 없음, 잠김을 Canvas 의미에 억지로 끌어다 붙이지 않고, 맞지 않는 항목은 미지원으로 표시한다([MULTI-UNIVERSITY.md](MULTI-UNIVERSITY.md)의 공통 계약 원칙).
- 테스트: 허용 목록 밖 함수 거부, sesskey가 로그와 보고서에 나타나지 않음, 합성 fixture 계약 테스트.

### PR 14. 학교 프로필 PR 자동 생성

- PR 12의 이슈에서 Canvas 계열로 판별된 학교는 에이전트가 PR 초안을 만든다. 내용은 학교 프로필, 선택 권한 목록 추가, PR 8의 합성 fixture, 계약 테스트다.
- 초안은 항상 draft PR로 열고, CodeRabbit과 agy 리뷰, 해당 학교 학생의 실계정 확인을 거친 뒤 사람이 병합한다.
- 자동화가 하지 않는 일: 필수 권한 변경, CSP 변경, 출시, 태그. 이 중 하나라도 필요한 학교는 사람이 직접 맡는다.

## 친구 테스트 절차

1. 개발 빌드 ZIP을 받아 `chrome://extensions`에서 압축 해제한 확장으로 설치한다.
2. 자기 학교 LMS에 평소처럼 로그인한다.
3. LMS 탭에서 도구 모음의 uniDock 아이콘을 눌러 패널을 열고, 설정에서 "우리 학교 추가 요청"을 누른다.
4. 미리보기에서 과목명이나 이름 같은 개인정보가 없는지 직접 확인한다.
5. "파일로 저장"한 JSON 파일을 개발자에게 보낸다.
6. 학교 이름, 사용하는 강의 영상 플레이어 화면 캡처(개인정보 가림), 이상했던 점을 함께 적어 보낸다.

## 열린 결정

1. Moodle `sesskey`를 읽는 방법: 페이지 HTML의 로그아웃 링크에서 파싱하는 방법을 우선 검토한다. 지금 규칙(`AGENTS.md`, `SECURITY-REVIEW.md`)은 플레이어 호출뿐 아니라 진단 모드에서도 MAIN world 주입을 금지한다. MAIN world 주입이 필요하다고 결론 나면 착수 전에 정책과 보안 검토 문서를 먼저 갱신한다.
2. 선택 권한의 범위: 확인된 학교만 목록에 넣을지, `https://*/*`를 선택 권한으로 둘지 정해야 한다. 이 문서는 전자를 권장한다.
3. 보고서 보관 기간: 90일을 제안한다.
4. 진단 모드를 출시 빌드에 넣을 시점: `AGENTS.md`는 출시 빌드에 미출시 기능의 흔적을 남기지 말라고 한다. 그래서 P1까지는 `UNIDOCK_DISCOVERY` 플래그를 켠 개발 빌드에만 두고, PR 11에서 고지를 갱신한 뒤 출시 빌드에 넣는 것을 권장한다. 이때 `scripts/package-release.mjs`의 검사도 함께 갱신한다.
