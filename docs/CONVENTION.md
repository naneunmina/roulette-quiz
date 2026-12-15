# 팀 Git 컨벤션 & PR 템플릿 & 코드 컨벤션

## 1. 커밋 컨벤션

이모지 + 타입 + 설명 형식을 씁니다.

```
:이모지코드: 타입: 설명
```

예시:

✨ feat: 게시판 페이지 추가

```
:sparkles: feat: 프로젝트 생성
:hammer: refactor: 리팩토링
:ambulance: fix: 에러 수정
```

- 설명은 한글로, 짧고 간결하게 씁니다. (예: “로그인 API 추가”)
- 커밋 하나에 하나의 목적만 담습니다.

### 타입 목록

| 이모지 | 코드 | 타입 | 설명 |
| --- | --- | --- | --- |
| ✨ | `:sparkles:` | `feat` | 새로운 기능 추가 |
| 🔨 | `:hammer:` | `refactor` | 동작 변경 없는 코드 리팩토링 |
| 🚑 | `:ambulance:` | `fix` | 에러/버그 수정 |
| 📝 | `:memo:` | `docs` | 문서 추가/수정 |
| 💄 | `:lipstick:` | `style` | UI/스타일 변경 (로직 변경 없음) |
| ✅ | `:white_check_mark:` | `test` | 테스트 추가/수정 |
| 🔧 | `:wrench:` | `chore` | 설정, 빌드 스크립트 등 잡일 |
| 📦 | `:package:` | `deps` | 패키지/의존성 추가·업데이트 |
| ⚡️ | `:zap:` | `perf` | 성능 개선 |
| 🚚 | `:truck:` | `move` | 파일/폴더 이동, 이름 변경 |
| 🔥 | `:fire:` | `remove` | 코드/파일 삭제 |
| ⏪️ | `:rewind:` | `revert` | 이전 커밋 되돌리기 |
| 🚧 | `:construction:` | `wip` | 작업 중 (미완성 커밋) |

필요한 타입이 더 있으면 이 표에 추가해서 씁니다.

**커밋 메시지 끝에 `Co-Authored-By` 같은 트레일러를 넣지 않습니다. 도구가 자동으로 붙인 경우에는 커밋 전에 삭제합니다.**

## 2. 브랜치 전략

`main` · `dev` · `feature` 3단계로 관리합니다.

```
feature/이슈번호  →  dev (PR)  →  main (PR, dev에서만)
```

| 브랜치 | 역할 | 규칙 |
| --- | --- | --- |
| `main` | 운영 배포용 | `dev`에서 올라온 PR만 머지합니다. 직접 commit/push는 금지합니다. |
| `dev` | 개발 통합, 테스트용 | `feature` 브랜치를 PR로 머지합니다. 푸시되면 CI가 돌아 `dev` 상태를 검증합니다. (개발 서버 자동 배포는 아직 없습니다) |
| `feature/이슈번호` | 기능 단위 작업 | `dev`에서 따고, 작업이 끝나면 `dev`로 PR을 올립니다. 머지 후 삭제합니다. |
- 브랜치명 예시: `feature/37`, `feature/37-login-api`
- `main` 직접 commit/push는 husky(`pre-commit`, `pre-push`)로 로컬에서 막습니다.
- GitHub Branch protection·Rulesets는 비공개 저장소에서 유료 플랜이 필요해 쓰지 않습니다. 그래서 CI가 실패해도 머지 버튼은 막히지 않습니다. 대신 리뷰어가 PR의 CI 결과를 보고 Approve합니다(§3).
- `dev`에서 `main`으로는 정해진 주기(예: 2주)마다 올리고, 올릴 때 버전과 태그를 붙입니다.

## 3. PR 규칙

- PR 제목에는 이모지와 타입(feat 등)을 붙이지 않고, 작업 내용만 간결하게 씁니다. 예: `소셜 로그인 추가`
- PR 하나에는 하나의 목적만 담고, 가능하면 작게 유지합니다.
- 올리기 전에 셀프 리뷰를 먼저 합니다.
- 리뷰어 1명 이상의 Approve를 받아야 머지할 수 있습니다.
- CI(§5-7)가 실패한 PR은 Approve하지 않습니다. 머지는 CI가 통과한 뒤에 합니다.
- 머지 방식은 팀에서 협의해 정합니다. (Squash and merge 권장)
- 리뷰 코멘트에는 우선순위를 표시합니다.
    - `[P1]` 반드시 수정 / `[P2]` 수정 권장 / `[P3]` 의견, nit

## 4. PR 템플릿

기본 틀입니다. 세부 항목은 팀원과 협의해서 조정합니다. 저장소에 `.github/PULL_REQUEST_TEMPLATE.md`로 넣으면 PR을 만들 때 자동으로 채워집니다.

```markdown
## 기획 및 구현한 내용

<!-- 구현한 기능에 관련된 기획을 서술 -->

## Task url

<!-- 이슈 또는 업무 링크 -->

## 변경사항

<!-- 주요 변경점 서술 -->

## 테스트 방법

<!-- 구현된 내용을 테스트할 방법을 자세히 서술 -->

## 구현 내용 (스크린샷 or gif)

<!-- 리뷰어가 확인할 수 있도록 스크린샷, gif 등을 첨부 -->

## 체크리스트

<!-- 확인한 항목에 체크 -->

- [ ] 프로젝트의 폴더 구조와 코드 컨벤션을 따랐다.
- [ ] `npm run lint`, `npm run build`가 통과한다.
- [ ] CI가 통과한다.
- [ ] 셀프 리뷰를 마쳤다.
- [ ] 업무 상태를 업데이트했다.
```

## 5. 코드 컨벤션

### 5-1. 기본 원칙: 가독성 우선

- 짧은 코드보다 사람이 읽고 바로 이해할 수 있는 코드를 씁니다.
- 한 줄로 줄일 수 있어도 의도가 드러나지 않으면 풀어서 씁니다.
- `if`문은 한 줄이어도 반드시 `{}`로 감쌉니다.

```tsx
// 나쁜 예
if (!currentData) return;

// 좋은 예
if (!currentData) {
    return;
}
```

```tsx
// 나쁜 예: 중첩 삼항
const label = isGift ? '선물' : isGuest ? '비회원' : '회원';

// 좋은 예: 읽는 순서대로 풀어쓰기
let label = '회원';
if (isGift) {
    label = '선물';
} else if (isGuest) {
    label = '비회원';
}
```

**얼리 리턴 (Early Return)**

조건에 맞지 않는 경우를 함수 앞부분에서 먼저 처리하고 `return`합니다. 정상 흐름이 중첩 없이 위에서 아래로 읽히도록 하기 위한 규칙입니다.

- 빈 값, 권한 없음, 조건 불충족 같은 예외 케이스는 함수 맨 위에서 먼저 `return`합니다.
- `if` 중첩이 2단계 이상이면 얼리 리턴으로 풀어줍니다.
- 얼리 리턴도 한 줄이어도 `{}`로 감쌉니다.
- React 컴포넌트에서는 hooks를 모두 호출한 뒤에 얼리 리턴합니다. (hooks는 조건부로 호출할 수 없음)

```tsx
// 나쁜 예: 중첩이 깊어 정상 흐름이 안쪽에 숨음
function getShippingLabel(order) {
    if (order) {
        if (order.isPaid) {
            if (order.shipping) {
                return `${order.shipping.company} 배송`;
            }
        }
    }
    return '';
}

// 좋은 예: 예외를 먼저 처리하고 정상 흐름은 마지막에
function getShippingLabel(order) {
    if (!order) {
        return '';
    }
    if (!order.isPaid) {
        return '';
    }
    if (!order.shipping) {
        return '';
    }
    return `${order.shipping.company} 배송`;
}
```

```tsx
// React: hooks 호출 후에 얼리 리턴
function ProductCard({ product }) {
    const { addToCart } = useCart();

    if (!product) {
        return null;
    }

    return <button onClick={() => addToCart(product)}>{product.name}</button>;
}
```

### 5-2. 스타일: Prettier

띄어쓰기, 따옴표, 줄바꿈 같은 스타일은 사람이 논쟁하지 않고 Prettier로 통일합니다. 저장 시 자동 포맷을 켭니다.

`.prettierrc.json`

```json
{
    "tabWidth": 4,
    "printWidth": 80,
    "semi": true,
    "singleQuote": true,
    "jsxSingleQuote": true,
    "trailingComma": "all",
    "htmlWhitespaceSensitivity": "ignore",
    "proseWrap": "preserve"
}
```

| 항목 | 값 |
| --- | --- |
| 들여쓰기 | 스페이스 4칸 |
| 한 줄 최대 길이 | 80자 |
| 세미콜론 | 사용 |
| 따옴표 | 작은따옴표 (JSX 속성도 작은따옴표) |
| 마지막 쉼표 | 항상 (`trailingComma: all`) |

### 5-3. 린트: ESLint

문법상 실수와 규칙 위반은 ESLint로 잡습니다. PR 전에 `npm run lint`를 통과해야 하고, 경고(warning)도 허용하지 않습니다(`--max-warnings 0`).

`.eslintrc.cjs`

```jsx
module.exports = {
    root: true,
    env: { browser: true, es2020: true },
    extends: [
        'eslint:recommended',
        'plugin:@typescript-eslint/recommended',
        'plugin:react-hooks/recommended',
    ],
    ignorePatterns: ['dist', '.eslintrc.cjs'],
    parser: '@typescript-eslint/parser',
    plugins: ['react-refresh'],
    rules: {
        'react-refresh/only-export-components': [
            'warn',
            { allowConstantExport: true },
        ],
        '@typescript-eslint/no-explicit-any': 'off',
        'no-unused-vars': 'off',
        '@typescript-eslint/no-unused-vars': ['error'],
        // 추가 제안: 한 줄 if도 {} 필수
        curly: ['error', 'all'],
    },
};
```

- 사용하지 않는 변수는 에러입니다.
- `any`는 허용하지만, 타입을 알 수 있으면 구체적으로 씁니다.
- hooks 규칙(`react-hooks`)을 어기면 안 됩니다.
- 위 마지막 `curly` 규칙은 “`{}` 필수” 원칙을 사람 대신 자동으로 지키기 위한 제안입니다.

### 5-4. 프론트엔드 네이밍 컨벤션

| 대상 | 규칙 | 예시 |
| --- | --- | --- |
| 변수, 함수 | camelCase | `currentData`, `getOrderList` |
| boolean 변수 | `is` / `has` / `can` 접두사 | `isGift`, `hasCoupon` |
| 상수 | UPPER_SNAKE_CASE | `PRODUCT_INQUIRY_OPTIONS` |
| React 컴포넌트 | PascalCase | `ProductCard` |
| 컴포넌트 폴더 | PascalCase, 진입 파일은 `index.tsx` | `components/Product/ProductCard/index.tsx` |
| 커스텀 훅 | `use` 접두사 + camelCase | `useCart`, `useBestSellerProductList` |
| 타입, 인터페이스 | PascalCase | `IssuableCoupon` |
| API 요청/응답 타입 | `Get~Params`, `~Request`, `~Response`, `~Data` | `GetOrderSummaryParams`, `CouponRequest` |
| 이벤트 핸들러 | 내부 `handle~`, props로 넘길 때 `on~` | `handleClick`, `onClick` |
| 일반 파일 (utils, const) | camelCase | `orderStatus.ts`, `payTypes.ts` |
- 줄임말보다 의미가 드러나는 이름을 씁니다. (`btn` 대신 `button`, `res` 대신 `response`)
- 이름만 보고 무엇인지 알 수 없으면 이름을 바꿉니다.

### 5-5. 백엔드 네이밍 컨벤션

백엔드는 Java + Spring Boot 기준으로 작성하며, 클래스의 역할과 책임이 이름에서 명확하게 드러나도록 합니다.

| 대상 | 규칙 | 예시 |
| --- | --- | --- |
| 변수, 메서드 | camelCase | `equipmentId`, `getEquipmentList()` |
| boolean 변수 | `is` / `has` / `can` 접두사 | `isActive`, `hasPermission` |
| 상수 | UPPER_SNAKE_CASE | `MAX_RETRY_COUNT`, `DEFAULT_PAGE_SIZE` |
| 클래스 | PascalCase | `EquipmentService`, `AlarmController` |
| 인터페이스 | PascalCase, `I` 접두사 사용하지 않음 | `EquipmentRepository` |
| 패키지 | 소문자, 단어 연결 | `equipment`, `alarmhistory` |
| Controller | 도메인 + `Controller` | `EquipmentController` |
| Service | 도메인 + `Service` | `EquipmentService` |
| Repository | 도메인 + `Repository` | `EquipmentRepository` |
| Entity | 단수형 PascalCase | `Equipment`, `AlarmHistory` |
| DTO | 목적 + `Request` / `Response` | `EquipmentCreateRequest`, `EquipmentDetailResponse` |
| Enum | PascalCase | `EquipmentStatus`, `AlarmSeverity` |
| Enum 상수 | UPPER_SNAKE_CASE | `RUNNING`, `STOPPED`, `CRITICAL` |
| Exception | 상황 + `Exception` | `EquipmentNotFoundException` |
| 설정 클래스 | 목적 + `Config` | `SecurityConfig`, `JpaConfig` |
| 유틸리티 클래스 | 목적 + `Utils` | `DateTimeUtils` |
| 일반 파일 | 클래스명과 동일 (PascalCase) | `EquipmentService.java` |
| 테스트 클래스 | 대상 클래스 + `Test` | `EquipmentServiceTest` |
| DB 테이블 | snake_case, 단수형 | `equipment`, `alarm_history` |
| DB 컬럼 | snake_case | `equipment_id`, `created_at` |
- 줄임말보다 의미가 드러나는 이름을 씁니다. (`eqp` 대신 `equipment`, `msg` 대신 `message`)
- 메서드는 동사로 시작하고, 수행하는 동작이 명확하게 드러나도록 작성합니다. (`getEquipment`, `createAlarm`, `updateStatus`)
- boolean 반환 메서드는 `is` / `has` / `can` 등의 접두사를 사용합니다. (`isRunning()`, `hasActiveAlarm()`)
- Controller, Service, Repository는 각각의 역할에 맞는 접미사를 사용하여 계층을 구분합니다.
- DTO는 요청과 응답을 구분하고, 용도가 드러나는 이름을 사용합니다. (`EquipmentCreateRequest`, `EquipmentListResponse`)
- Entity와 DTO는 분리하며, API 응답에 Entity를 직접 사용하지 않는 것을 원칙으로 합니다.
- DB 테이블과 컬럼은 Java 코드의 camelCase와 구분하여 snake_case를 사용합니다.
- 이름만 보고 역할이나 의미를 파악하기 어렵다면 더 명확한 이름으로 변경합니다.

### 5-6. FastAPI 네이밍 컨벤션

백엔드는 Python + FastAPI 기준으로 작성하며, Python의 PEP 8 스타일 가이드를 따르고 클래스의 역할과 책임이 이름에서 명확하게 드러나도록 합니다.

| 대상 | 규칙 | 예시 |
| --- | --- | --- |
| 변수, 함수 | snake_case | `equipment_id`, `get_equipment_list()` |
| boolean 변수 | `is_` / `has_` / `can_` 접두사 | `is_active`, `has_permission` |
| 상수 | UPPER_SNAKE_CASE | `MAX_RETRY_COUNT`, `DEFAULT_PAGE_SIZE` |
| 클래스 | PascalCase | `EquipmentService`, `AlarmAnalyzer` |
| 인터페이스 (Protocol, ABC) | PascalCase | `EquipmentRepository`, `BaseAnalyzer` |
| 패키지 (디렉터리) | 소문자, snake_case | `equipment`, `alarm_history` |
| 모듈 (Python 파일) | snake_case | `equipment_service.py`, `alarm_router.py` |
| Router | 도메인 + `_router` | `equipment_router`, `alarm_router` |
| API 엔드포인트 함수 | 동사 + 대상, snake_case | `get_equipment()`, `create_alarm()` |
| Service 클래스 | 도메인 + `Service` | `EquipmentService` |
| Repository 클래스 | 도메인 + `Repository` | `EquipmentRepository` |
| ORM 모델 | 단수형 PascalCase | `Equipment`, `AlarmHistory` |
| Pydantic 스키마 | 목적 + `Request` / `Response` | `EquipmentCreateRequest`, `EquipmentDetailResponse` |
| Enum 클래스 | PascalCase | `EquipmentStatus`, `AlarmSeverity` |
| Enum 멤버 | UPPER_SNAKE_CASE | `RUNNING`, `STOPPED`, `CRITICAL` |
| Exception | 상황 + `Error` / `Exception` | `EquipmentNotFoundError` |
| 설정 클래스 | 목적 + `Settings` | `DatabaseSettings`, `AppSettings` |
| 유틸리티 함수 | 동사 + 대상, snake_case | `format_datetime()`, `calculate_average()` |
| 의존성 주입 함수 | `get_` + 대상 | `get_db_session()`, `get_current_user()` |
| 비동기 함수 | 일반 함수와 동일한 snake_case | `async def fetch_equipment_data()` |
| 테스트 파일 | `test_` + 대상 | `test_equipment_service.py` |
| 테스트 함수 | `test_` + 동작/조건 | `test_get_equipment_success()` |
| DB 테이블 | snake_case, 단수형 | `equipment`, `alarm_history` |
| DB 컬럼 | snake_case | `equipment_id`, `created_at` |
- Python의 PEP 8 네이밍 규칙을 기본으로 적용합니다. 변수와 함수는 snake_case, 클래스는 PascalCase, 상수는 UPPER_SNAKE_CASE를 사용합니다.
- 줄임말보다 의미가 드러나는 이름을 씁니다. (`eqp` 대신 `equipment`, `msg` 대신 `message`)
- 함수는 동사로 시작하고, 수행하는 동작이 명확하게 드러나도록 작성합니다. (`get_equipment`, `analyze_vibration`, `generate_report`)
- boolean 변수와 반환 함수는 `is_` / `has_` / `can_` 등의 접두사를 사용합니다. (`is_running`, `has_active_alarm()`)
- Router, Service, Repository는 각각의 역할에 맞게 구분하며, 파일명과 클래스명에서도 역할을 식별할 수 있도록 작성합니다.
- Pydantic 스키마는 요청과 응답을 구분하고, 용도가 드러나는 이름을 사용합니다. (`EquipmentCreateRequest`, `EquipmentListResponse`)
- ORM 모델과 Pydantic 스키마는 분리하며, API 응답에는 명시적으로 정의한 Response 스키마를 사용하는 것을 원칙으로 합니다.
- 비동기 함수는 별도의 `async_` 접두사 없이 일반 함수와 동일한 규칙을 사용하고, `async def`로 구분합니다.
- 내부 전용 변수, 함수, 메서드는 `_` 접두사를 사용합니다. (`_validate_input()`, `_internal_state`)
- DB 테이블과 컬럼은 snake_case를 사용합니다.
- 이름만 보고 역할이나 의미를 파악하기 어렵다면 더 명확한 이름으로 변경합니다.

### 5-7. 자동화와 확인 시점

| 시점 | 내용 |
| --- | --- |
| 저장 시 (에디터) | Prettier 자동 포맷 (각자 에디터에서 format on save 설정) |
| commit 전 (husky) | `main` 브랜치에서의 commit 차단 |
| commit 메시지 작성 후 (훅) | 커밋 제목 형식(§1)과 트레일러 검사. 형식이 틀리거나 `Co-Authored-By` 같은 줄이 있으면 커밋이 막힙니다. 이모지와 타입의 짝이 표와 다르면 경고만 합니다 |
| push 전 (husky) | `origin`의 `main`으로 push 차단 |
| PR (GitHub Actions) | 저장소별 CI가 자동으로 돕니다(아래 표). 실패하면 PR에 빨간불이 뜨고, 리뷰어는 Approve하지 않습니다 |
| `dev` push (GitHub Actions) | 같은 CI가 머지된 `dev`를 다시 검증합니다. infra는 `main` push |
| 시연·리허설 전 (로컬) | infra 통합 스모크로 떠 있는 전체 스택을 점검합니다: infra에서 `python3 scripts/smoke/run_smoke.py` (사용법은 스크립트 머리말) |

commit 메시지 훅은 모든 저장소에 같은 파일로 들어 있습니다. frontend는 `npm install` 때 husky가 자동으로 켭니다(`.husky/commit-msg`). 나머지 저장소(backend·ai-agent·ml-service·infra)는 clone한 뒤 처음 한 번 아래 명령으로 켭니다. backend는 같은 명령으로 push 전 키 유출 스캔(`.githooks/pre-push`)도 함께 켜지며, 이 스캔은 `gitleaks` 설치가 필요합니다.

```
git config core.hooksPath .githooks
```

훅을 켜지 않았거나 `--no-verify`로 넘긴 커밋은 PR에서 한 번 더 걸립니다. 모든 저장소의 `.github/workflows/commit-message.yml`이 PR에 담긴 커밋 메시지를 같은 훅 파일로 검사하고, 하나라도 어기면 `Commit Message` 체크가 실패합니다. 검사 규칙은 PR이 아니라 대상 브랜치(`dev`, infra는 `main`)의 훅 파일에서 가져옵니다. 이미 올린 커밋 메시지는 `git rebase -i`의 `reword`로 고친 뒤 `git push --force-with-lease`로 다시 올립니다.

저장소별 CI(`.github/workflows/ci.yml`)가 확인하는 것과, PR 전에 로컬에서 같은 검사를 돌리는 명령입니다.

| 저장소 | CI가 확인하는 것 | 로컬 명령 |
| --- | --- | --- |
| frontend | 서식(Prettier), 린트(경고 0), 빌드, 테스트 | `npm run format:check && npm run lint && npm run build && npm run test:agent` |
| backend | 전체 테스트. DB 통합 테스트는 일회용 PostgreSQL에서 실제로 돌고, 건너뛰면 실패 | `./gradlew test` (DB 통합 테스트는 `TEST_DB_URL` 필요, backend README 참고) |
| ai-agent | 세 프로젝트 각각 린트(ruff), 테스트(pytest) | 각 프로젝트 폴더에서 `uv run ruff check src tests && uv run pytest` |
| ml-service | 회귀 테스트(unittest) | `python -m unittest discover -s tests` |
| infra | 스크립트 문법, JSON 형식, 스모크 스크립트 로딩 | `python3 -m compileall -q scripts` |

## 6. 주석 컨벤션

```jsx
# ---------------------------------------------------------------
#
# 작성목적 : 실습 2. 파일 I/O, 예외 처리, Pydantic 검증 파이프라인
# 작성일 : 2026-08-03
# 작성자 : 윤신혜
#
# 변경사항 내역(날짜, 변경목적, 변경내용 순으로 기입)
# 2026-08-03 : 실습 과제 제출을 위한 실습코드 작성
#
# ---------------------------------------------------------------

```
## 7. 프론트엔드 폴더 구조

```
src/
├── api/             # API 요청 함수 (도메인별 파일/폴더)
│   └── core/        # axios 인스턴스 등 공통 요청 설정
├── assets/          # 컴포넌트에서 import하는 이미지, 폰트 (예: logo.png)
├── components/
│   ├── ui/          # shadcn/ui에서 받아 디자인 시트에 맞게 수정한 범용 UI (예외 규칙, 아래 참고)
│   └── Chip/        # 직접 만든 컴포넌트: PascalCase 폴더 + index.tsx
├── const/           # 상수 (UPPER_SNAKE_CASE), 파일명은 camelCase (예: file.ts)
├── hooks/           # 커스텀 훅 (API와 무관한 일반 훅은 바로 아래에, 예: useWindowWidth.ts)
│   ├── queryKeys/   # 쿼리키 팩토리 (도메인별 xxxKeys.ts + index.ts)
│   ├── query/       # useQuery 훅
│   └── mutations/   # useMutation 훅
├── layouts/         # 라우터에 등록해 페이지를 감싸는 레이아웃 (<Outlet /> 사용): PascalCase 폴더 + index.tsx
├── lib/             # 라이브러리 설정·유틸 (cn, queryClient, echarts)
├── mocks/           # API 연동 전 목업 데이터 (연동 후 삭제)
├── models/          # API 요청/응답 데이터 타입 (Get~Params, ~Request, ~Response, ~Data)
├── pages/           # 페이지 컴포넌트: PascalCase 폴더 + index.tsx
├── router/          # 라우트 등록
└── stores/          # Zustand 스토어 (useXxxStore.ts)

public/              # 경로 그대로 쓰는 정적 파일 (favicon.ico 등), 빌드 시 dist로 복사
```

- import는 항상 절대경로(`@/`)로 씁니다. 예: `import Chip from '@/components/Chip'`
- `layouts/`에는 라우터에 등록하는 레이아웃만 둡니다. 레이아웃이 가져다 쓰는 메뉴바(`AppHeader`), 챗봇 패널(`Agent/AgentPanel`) 같은 부품은 `components/`에 둡니다.
- 특정 도메인에서만 쓰는 컴포넌트는 도메인 폴더로 묶습니다. 예: `components/Dashboard/SummaryCards/index.tsx`
- API와 무관한 작은 타입은 쓰는 곳 가까이에 둡니다. 예: 테마 타입은 `const/theme.ts`

### 7-1. API 연동 흐름

```
models (타입) → api (요청 함수) → hooks/queryKeys (키) → hooks/query · mutations (훅) → 페이지
```

- `models/`와 `api/`는 같은 도메인 이름으로 맞춥니다. 예: `models/equipment.ts` ↔ `api/equipment.ts`
- 쿼리키는 개별 파일이 아니라 `index.ts`에서만 import합니다. 예: `import { equipmentKeys } from '@/hooks/queryKeys'`
- 페이지·컴포넌트에서는 `api/` 함수를 직접 부르지 않고 `hooks/query`, `hooks/mutations`의 훅을 씁니다.
    - 화면에서도 쓰는 변환 함수·상수는 `api/`가 아니라 `lib/`·`const/`에 둡니다. 예: `toSiteDate` → `lib/date.ts`, `TREND_WINDOW` → `const/monitoring.ts`
    - ESLint가 `pages/`·`components/`·`layouts/`에서 `@/api` 값 import를 막습니다(`npm run lint`). 타입만 가져오는 `import type`은 허용합니다.
- 훅 위치: API 조회 훅은 `hooks/query/`, API 변경 훅은 `hooks/mutations/`, API와 무관한 일반 훅(창 크기, 차트 색 등)은 `hooks/` 바로 아래에 둡니다.

### 7-2. `components/ui/` 예외 규칙

- shadcn/ui CLI로 받은 컴포넌트는 `components/ui/`에 **shadcn 형식(소문자 파일명, named export)** 그대로 둡니다. 예: `components/ui/button.tsx`
- 받은 뒤에는 디자인 시트(와이어프레임 「공통 컴포넌트」)에 맞게 스타일을 수정해서 씁니다.
- 직접 만드는 컴포넌트는 기존 규칙(`components/PascalCase/index.tsx`)을 따릅니다.
- 새 shadcn 컴포넌트 추가: `npx shadcn@latest add 컴포넌트명` (전역 npm 설정 때문에 `EALLOWSCRIPTS` 오류가 나면 `./node_modules/.bin/shadcn add 컴포넌트명`)

### 7-3. 디자인 토큰

- 색, 타이포그래피, radius, 그림자는 `src/index.css` 한 파일에서만 정의합니다. 컴포넌트에 색 코드(`#2F4BDB`)를 직접 쓰지 않습니다.
- 색 이름은 shadcn 규칙을 따릅니다. 시트 이름과 다른 것은 `index.css` 상단 표를 봅니다. (예: 시트 Muted 글자색 → `text-muted-foreground`, 시트 Surface 2 → `bg-muted`)
- 타이포그래피는 `text-h1`, `text-body`처럼 클래스 하나로 씁니다. 새 타이포를 추가하면 `src/lib/utils.ts`의 `TYPOGRAPHY_TOKENS`에도 이름을 추가합니다.
- 다크 모드는 `<html class="dark">`로 전환하며, 상태는 `useThemeStore`(Zustand + localStorage)로 관리합니다.
