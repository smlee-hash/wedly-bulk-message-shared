# @wedly/bulk-message-shared

WEDLY 「문자 및 이메일 발송」 화면과 순수 규칙의 공용 부품. ERP·일루아 두 앱이 **같은 커밋을 물어** 같은 화면·같은 판정을 쓴다.

## 무엇이 들어 있나

| 경로 | 내용 |
|---|---|
| `src/screen/BulkMessageScreen.tsx` | 3단계 화면(받을 분 고르기 → 안내문 만들기 → 발송 확인) |
| `src/screen/step{1,2,3}-helpers.ts` | 단계 판정(순수 함수) |
| `src/rules/checks.ts` · `notice-category.ts` | 안내문 검사·안내 내용 분류(순수 규칙 — 서버도 쓴다) |
| `src/ui/*` | 화면이 쓰는 기본 부품 사본(WEDLY 디자인 토큰만 사용) |

## 화면이 부르는 주소

화면은 **상대 주소만** 부른다 — 어느 앱에 올려도 그 앱의 통로로 간다.

- `POST /api/bulk-message/targets` · `convert` · `test-send` · `send`
- `GET /api/bulk-message/jobs/[id]`
- `GET /api/auth/me`

앱은 이 주소들을 자기 서버에 열어 두기만 하면 된다.

## 설치

두 앱의 `package.json` 에 커밋을 못 박는다.

```json
"@wedly/bulk-message-shared": "github:smlee-hash/wedly-bulk-message-shared#<commit>"
```

`next.config.ts` 에 소스 배포 패키지를 컴파일 대상으로 넣는다.

```ts
transpilePackages: ["@wedly/detail-modal-shared", "@wedly/ui-shared", "@wedly/bulk-message-shared"],
```

ERP 는 Tailwind 가 이 패키지의 클래스를 훑도록 `src/app/globals.css` 에 한 줄 더한다.

```css
@source "../../node_modules/@wedly/bulk-message-shared/src/**/*.{ts,tsx}";
```

## 쓰는 법

```tsx
import { BulkMessageScreen } from "@wedly/bulk-message-shared";

export default function Page() {
  return <BulkMessageScreen />;
}
```

순수 규칙만 필요하면(서버 라우트 등) `@wedly/bulk-message-shared/rules` 를 쓴다.

## 새 화면 부품은 고정 입구에서 가져온다

디자인 시스템 부품은 `@wedly/ui-shared/design/<역할>` 로만 가져온다(예: `@wedly/ui-shared/design/data-table`). 디자인 키트가 바뀌어도 이 이름은 그대로다.

- 감싸개·스타일·표식은 앱이 이미 갖고 있다. 이 꾸러미에서 다시 감싸거나 스타일을 불러오지 않는다.
- 키트 내부 폴더(`@wedly/ui-shared/boardui/*`·`@wedly/ui-shared/sources/*`)는 직접 가져오지 않는다. 린트 규칙 `no-shared-deep-import`(`@wedly/eslint-plugin`)가 막는다.
- 유료(Pro) 부품은 이 꾸러미에 넣지 않는다.
- 이미 있는 화면은 그대로 둔다. 새로 만드는 화면부터 따른다.

## 개발

```bash
npm install
npm run typecheck   # tsc --noEmit
npm test            # 린트 + vitest run
```
