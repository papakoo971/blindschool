# 블라인드 스쿨 (가칭)

교원이 학교를 찾고, 같은 지역 동료 교원에게 별칭으로 묻고 답하는 포털이다. 학교 기본 정보는 누구나 볼 수 있고, 게시판과 업무 문서는 인증한 교원만 쓴다.

> **서비스 이름은 확정 전이다.** ‘블라인드 스쿨’은 임시 이름이며, 이름이 정해지면 문서와 화면 문구를 함께 바꾼다.

## 대상

교사(정규·기간제), 수석교사, 교감, 교장, 장학사. 행정실 직원, 교육공무직, 강사는 첫 버전의 대상이 아니다.

## 주요 기능

- **학교 찾기.** 학교명·지역·학교급으로 검색하고 학교 프로필을 본다. 로그인 없이 쓸 수 있다.
- **지역 게시판.** 인증한 교원이 지역·직위·학교급별로 질문하고, 정보를 나누고, 경험담을 쓴다.
- **업무 문서.** 게시판에서 자주 나온 질문과 답을 담당자가 검토해 업무별 절차 문서로 정리한다.

## 기술 구성

Next.js(App Router)·TypeScript 웹 앱, PostgreSQL, Better Auth를 쓴다. MSI 노트북 한 대에서 Ubuntu Server로 직접 운영하고, Cloudflare Tunnel로 외부에 공개한다. 학교 정보는 나이스 교육정보 개방 포털 API에서 가져온다.

## 문서

| 문서 | 내용 |
| --- | --- |
| [제품 요구사항(PRD)](docs/PRD.md) | **기준 문서.** 목표와 비목표, 대상 사용자, 출시 범위(P0·P1·P2), 기능·비기능 요구사항, 지표, 남은 결정 |
| [구현 계획](docs/IMPLEMENTATION_PLAN.md) | 화면별 완료 기준, 데이터와 권한, 교원 인증, 단계별 작업 순서, 확정이 필요한 결정 |
| [홈페이지 구조와 디자인](docs/HOMEPAGE_DESIGN.md) | 메뉴와 경로, 첫 화면 구성, 상태별 화면, 색상·글꼴·컴포넌트 기준 |
| [기술 스택과 운영 계획](docs/TECH_STACK.md) | 기술 선택, 메일 발송, 남용 방지, 비용과 백업 |
| [서버 설치와 유지보수 안내](docs/SERVER_SETUP_GUIDE.md) | Ubuntu 설치부터 터널·DB·코딩 에이전트까지의 실습 순서 |
| [개인정보 처리방침 초안](docs/PRIVACY_POLICY_DRAFT.md) | 수집 항목, 보유 기간, 위탁과 국외 이전. `［확인 필요］` 항목을 채워야 한다. |

## 현재 상태

- **P0(공개 학교 탐색)를 로컬 개발 환경에서 완성했다.** 홈 검색, 학교 결과, 학교 프로필, 하단 안내 페이지가 샘플 자료 30건으로 동작한다.
- 나이스 실제 자료 적재 스크립트는 준비되어 있고, 인증키를 받으면 실행한다.
- 다음: 나이스 키로 실제 학교 적재 → 서버 준비([PRD 13절](docs/PRD.md#13-마일스톤) 마일스톤 2) → 서비스 이름(D1) 결정

## 개발 환경

필요한 것: Node.js 22, PostgreSQL 16(로컬).

```bash
npm install
cp .env.example .env.local      # DB 주소와 나이스 키를 채운다
npm run db:migrate              # 개발 DB에 표 만들기
npm run db:migrate -- --test    # 테스트 DB에 표 만들기
npm run schools:seed            # 샘플 학교 30건 넣기 (나이스 키가 없을 때)
npm run dev                     # http://localhost:3000
```

| 명령 | 하는 일 |
| --- | --- |
| `npm run schools:import` | 나이스에서 경북 학교를 받아 구미·김천·경산·칠곡만 반영한다. `-- --dry-run`은 건수만 확인한다. |
| `npm run schools:seed` | 개발용 샘플 학교를 넣는다. 같은 명령을 다시 실행해도 중복되지 않는다. |
| `npm run db:generate` | `src/db/schema.ts`를 바꾼 뒤 마이그레이션 파일을 만든다. |
| `npm run typecheck` · `npm run lint` | 타입 검사와 린트 |
| `npm test` | 단위 테스트와 테스트 DB 통합 테스트(Vitest) |
| `npm run test:e2e` | 테스트 DB 준비 → 빌드 → 화면 테스트(Playwright, 데스크톱과 360px 모바일) |

이 저장소는 Next.js 16을 쓴다. 이전 버전과 다른 점이 많으므로 코드를 고치기 전에 `node_modules/next/dist/docs/`의 해당 문서를 읽는다([AGENTS.md](AGENTS.md)).
