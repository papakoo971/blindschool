# 블라인드 스쿨 기술 스택과 운영 계획

**블라인드 스쿨은 MSI Modern 14 C7M-051XKR 한 대에서 자체 운영한다.** 노트북의 Ubuntu에는 **Docker Engine·Compose와 `cloudflared`만 설치**하고, Next.js 웹 앱과 PostgreSQL은 Docker Compose 컨테이너로 실행한다(2026-11-26 결정, `compose.yaml`·`Dockerfile`). 학교 데이터 갱신·정리 작업은 앱 컨테이너 안에서 실행하고, 호스트의 `systemd` 타이머가 이를 부른다. 방문자는 Cloudflare Tunnel이 연결된 고정 HTTPS 주소로 접속한다. 한 지역에서 시작하는 [블라인드 스쿨 구현 계획](IMPLEMENTATION_PLAN.md)의 파일럿을 기준으로 한다.

`사용자 → Cloudflare HTTPS → cloudflared(호스트) → 127.0.0.1:3000 → app 컨테이너(Next.js) → Compose 내부망 → db 컨테이너(PostgreSQL 16)`

설치·운영 절차는 [사용자가 단계별로 할일](사용자가%20단계별로%20할일.md)을 따른다.

## 1. 기술 스택

| 영역 | 기술 | 역할 |
| --- | --- | --- |
| 운영체제와 서비스 관리 | Ubuntu Server 24.04 LTS amd64, Docker Engine·Compose 플러그인, `systemd` | 앱과 DB는 Compose의 `restart: unless-stopped`로, `cloudflared`와 예약 작업은 `systemd`로 부팅 시 시작한다. 화면 없이 운영하는 구성을 기준으로 한다. 실제 설치 전에 기존 운영체제와 장비 호환성을 확인한다. 부팅 후 로그인하지 않아도 필수 프로세스가 시작되도록 한다. [Ubuntu Server 요구 사항](https://ubuntu.com/server/docs/reference/installation/system-requirements/) · [systemd 서비스 문서](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html) |
| 화면과 서버 | Next.js App Router, TypeScript, 지원 중인 Node.js LTS | 학교 검색, 게시판, 업무 문서, 운영 화면을 한 앱에서 제공한다. 배포용 빌드를 만들어 프로덕션 서버로 실행한다. [Next.js 자체 호스팅](https://nextjs.org/docs/app/guides/self-hosting) · [Node.js 릴리스](https://nodejs.org/en/about/previous-releases) |
| 데이터와 검색 | PostgreSQL 16(Compose `db` 컨테이너, 데이터는 `db-data` 볼륨), Drizzle SQL 마이그레이션 | 학교, 회원과 세션, 승인 상태, 게시글·댓글·신고·알림, 업무 문서 버전과 근거를 저장한다. 지역·직위·학교급 필터와 학교명·업무명 검색을 제공한다. 한글 부분 검색은 실제 데이터로 확인하고 필요하면 `pg_trgm`을 검증한다. [PostgreSQL pg_trgm](https://www.postgresql.org/docs/current/pgtrgm.html) |
| 로그인과 권한 | Better Auth, Next.js 서버 권한 검사 | Better Auth와 PostgreSQL로 계정과 세션을 운영한다. 교원 자격 승인, 이용 제한, 게시판·운영 화면 접근 권한은 서비스에서 관리한다. [Better Auth PostgreSQL 연동](https://better-auth.com/docs/adapters/postgresql) · [이메일 인증](https://better-auth.com/docs/concepts/email) |
| 인증 메일 | 외부 SMTP 릴레이(기본), 노트북의 Postfix는 릴레이로 넘기는 송신 구성 | 이메일 소유 확인과 계정 복구에 쓸 메일을 발송한다. 가정용 회선에서 직접 발송하면 차단되거나 스팸함으로 가기 쉬우므로 릴레이를 기본으로 한다. 직접 발송은 아래 조건을 모두 확인한 경우에만 검토한다. [Postfix 기본 설정](https://www.postfix.org/BASIC_CONFIGURATION_README.html) |
| 남용 방지 | 앱 내부 요청 횟수 제한, Cloudflare Turnstile, Cloudflare 보안 규칙 | 로그인·회원가입·인증 메일 재발송·글쓰기·신고의 반복 요청을 계정별·IP별로 제한한다. 회원가입과 메일 재발송에는 자동 요청 확인을 붙인다. Cloudflare Tunnel 뒤에서는 접속 IP를 `CF-Connecting-IP` 헤더로 읽는다. [Better Auth 요청 제한](https://better-auth.com/docs/concepts/rate-limit) · [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/) |
| 외부 접속 | Cloudflare Tunnel, `cloudflared`, Cloudflare에 연결한 도메인 | 고정 HTTPS 주소를 노트북의 웹 앱에 연결한다. 포트 포워딩과 고정 공인 IP 없이 웹 서비스를 제공할 수 있다. [Cloudflare Tunnel 설정](https://developers.cloudflare.com/tunnel/get-started/) · [터널 방화벽 설정](https://developers.cloudflare.com/tunnel/configuration/) |
| 학교 데이터와 예약 작업 | 나이스 학교기본정보 Open API, `systemd` 타이머 | 파일럿 지역 학교 데이터를 가져와 PostgreSQL에 저장한다. 학교 데이터는 주간 갱신을 시작점으로 삼고, 같은 방식으로 백업 작업을 예약한다. [나이스 학교기본정보](https://open.neis.go.kr/portal/data/service/selectServicePage.do?infId=OPEN17020190531110010104913&infSeq=2) · [systemd 타이머](https://www.freedesktop.org/software/systemd/man/latest/systemd.timer.html) |
| 검증 | 타입 검사·빌드, Playwright, 별도 테스트 DB | 게시판 권한과 모바일 접속, 글 작성·답변·신고, 가상 계정을 이용한 데이터 복구를 확인한다. [Next.js와 Playwright](https://nextjs.org/docs/app/guides/testing/playwright) |

## 2. 노트북에서 서비스 실행

MSI 공식 출고 사양은 **Ryzen 5 7530U(6코어·12스레드), 온보드 DDR4-3200 8GB, 512GB NVMe SSD 1개, FreeDOS**다. M.2 SSD 슬롯은 1개다. 내장 유선 LAN 포트는 공식 사양에 기재되어 있지 않다. 이 사양이면 학교 검색, 게시판, 업무 문서 중심의 소규모 파일럿을 한 대에서 시작할 수 있을 것으로 판단한다. 8GB 메모리를 기준으로 실제 부하를 측정하고, 로컬 AI 모델은 파일럿 기본 구성에 포함하지 않는다. [MSI 모델별 공식 사양표](https://storage-asset.msi.com/specSheet/kr/bnp/Modern%2014%20C7M-051XKR.pdf) · [AMD CPU 사양](https://www.amd.com/en/products/processors/laptop/ryzen/7000-series/amd-ryzen-5-7530u.html)

1. **실제 장비를 확인한다.** 현재 운영체제, RAM, SSD 상태와 여유 공간을 확인한다. Ubuntu 설치를 선택하면 디스크 변경 전에 부팅과 네트워크를 시험한다. 무선 연결이 불안정하면 USB 유선 LAN 어댑터 연결을 검토한다. 운영 빌드와 DB를 띄우고 파일럿의 예상 동시 접속에서 응답 시간, 메모리, 발열을 측정해 실제 운영 범위를 정한다. [Ubuntu Server 요구 사항](https://ubuntu.com/server/docs/reference/installation/system-requirements/) · [Next.js 설치 요구 사항](https://nextjs.org/docs/app/getting-started/installation) · [Cloudflare Tunnel 시스템 요구 사항](https://developers.cloudflare.com/tunnel/platform/system-requirements/)
2. **Compose로 서비스를 시작한다.** 앱 포트는 호스트 루프백(`127.0.0.1:3000`)에만 열고, PostgreSQL은 Compose 내부망에서만 접근한다. DB 계정은 마이그레이션용(`blindschool_migrator`, `migrate` 컨테이너)과 앱 실행용(`blindschool_app`, 데이터 읽기·쓰기만)으로 나눈다(`docker/postgres-init.sql`). 비밀값은 저장소 밖의 Compose 환경 파일(`~/blindschool-config/*.env`, 권한 600)에 둔다. 재직증명서 파일과 개발 메일함은 `app-storage` 볼륨에 저장한다.
3. **Cloudflare Tunnel에 앱만 연결한다.** Cloudflare에 연결한 도메인의 서브도메인을 만들고, 서비스 주소를 `http://127.0.0.1:3000`으로 설정한다. DB와 관리 도구는 노트북 내부에 둔다. 방화벽이 외부 연결을 제한하는 경우 Cloudflare로 나가는 `7844` 연결을 확인한다. 임시 주소는 연결 시험에 사용할 수 있고, 실제 회원은 고정 주소로 초대한다. [공개 애플리케이션 설정](https://developers.cloudflare.com/tunnel/get-started/) · [Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)
4. **재부팅과 장애 복구를 시험한다.** 전원 연결 중 절전과 덮개 닫기 동작을 점검한다. 재부팅 후 로그인 없이 DB·앱·터널이 시작되는지 확인하고, 인터넷을 다시 연결한 뒤 휴대폰 데이터망에서도 같은 주소로 접속할 수 있는지 확인한다. 노트북 전원이나 가정 인터넷에 문제가 생기면 복구될 때까지 포털 접속이 중단된다.

## 3. 포털 기능과 데이터 운영

### 학교 데이터 수집

나이스 인증키는 서버에서 관리한다. 교육청 코드와 학교 코드의 조합을 샘플 자료로 검증하고, 같은 자료를 다시 적재해도 중복이 생기지 않게 한다. 기준일과 포털이 마지막으로 가져온 시각을 따로 기록한다. 적재량이 비정상적으로 줄거나 작업이 실패하면 마지막 정상 자료를 유지한다. 주간 실행이 재부팅이나 정전으로 빠진 경우 예약 작업이 보완하는지 확인한다. [나이스 개발자 가이드](https://open.neis.go.kr/portal/guide/apiGuidePage.do) · [systemd 예약 작업](https://www.freedesktop.org/software/systemd/man/latest/systemd.timer.html)

### 교원 로그인과 게시판

- **로그인과 교원 자격은 각각 확인한다.** Better Auth는 계정과 세션을 처리한다. 교원은 시도교육청 메일로 소속을 확인하고, 메일을 쓸 수 없는 예외만 수동 검토한다. 기간제 교사는 계약 종료일을 인증 만료일로 저장하고, 예약 작업이 만료를 처리하고 사전 알림을 보낸다. 세부 기준은 [구현 계획의 교원 인증](IMPLEMENTATION_PLAN.md#교원-인증과-운영)을 따른다. 승인 취소나 이용 제한은 접속 중인 계정에도 반영되도록 게시판과 운영 API에서 현재 상태를 검사한다.
- **인증 메일은 외부 SMTP 릴레이로 보낸다.** 가정용 회선은 25번 포트 차단, 역방향 DNS(PTR) 설정 불가, 동적 IP 평판 때문에 직접 발송한 메일이 기관 메일함에 도착하지 않는 경우가 많다. 웹용 Cloudflare Tunnel은 메일 전달을 처리하지 않는다. 릴레이 서비스를 정하고 발송 도메인에 SPF·DKIM·DMARC를 설정한 뒤, 참여 기관 메일함(교육청 메일 포함)에서 받은편지함 도착을 확인하고 실제 이메일 인증을 연다. 릴레이 업체는 개인정보 처리 위탁 대상이므로 [개인정보 처리방침](PRIVACY_POLICY_DRAFT.md)에 적는다. 검증 전에는 테스트 계정으로 로그인 흐름을 확인한다. [Postfix 발송 설정](https://www.postfix.org/BASIC_CONFIGURATION_README.html) · [Gmail 발신자 가이드](https://support.google.com/mail/answer/81126) · [Cloudflare의 이메일 DNS 안내](https://developers.cloudflare.com/dns/troubleshooting/email-issues/)
- **별칭과 접근 권한을 보호한다.** 학교 프로필은 공개하고 게시판과 업무 문서는 권한을 충족한 회원에게 제공한다. 게시판에는 별칭과 인증 표시만 작성자 정보로 제공한다. 로그인·게시판·운영 화면의 응답은 공유 캐시에서 제외하고, 이메일·인증 자료·게시글 본문은 서비스 로그에 남기지 않는다. [Next.js 캐시 동작](https://nextjs.org/docs/app/guides/self-hosting#automatic-caching) · [Cloudflare 캐시 기본 동작](https://developers.cloudflare.com/cache/concepts/default-cache-behavior/)

### 업무 문서와 요약

작성자가 문서화에 동의한 게시글과 댓글을 골라 준비물·처리 순서·주의사항과 근거가 담긴 초안을 작성하고, 담당자가 검토한 뒤 게시한다. 로컬 PostgreSQL에 문서 버전과 근거를 연결한다. 글 삭제·숨김·동의 철회가 발생하면 근거가 연결된 문서의 공개를 중단하고 재검토한다. 첫 적용은 담당자가 작성하는 양식으로 진행한다. 자동 요약은 포털과 DB를 동시에 운영한 뒤 노트북에서 한국어 모델의 품질과 자원 사용량을 확인할 수 있을 때 검토한다.

## 4. 비용과 백업 운영

- **비용.** 웹 앱·DB·인증의 관리형 호스팅 월 구독료는 발생하지 않는다. 도메인 등록·갱신, 상시 가동 전기료, 백업 매체, 메일 릴레이가 비용 항목이다. 메일 릴레이는 파일럿 발송량이면 무료 구간으로 시작할 수 있는지 확인한다. 유료 Cloudflare 부가 기능을 선택하면 해당 비용을 추가한다. [Cloudflare Tunnel 공개 호스트명 안내](https://developers.cloudflare.com/changelog/post/2025-09-18-tunnel-hostname-routing/)
- **백업.** 파일럿의 시작점으로 하루 한 번 PostgreSQL을 덤프하고 암호화된 백업을 노트북과 별개인 매체에 보관한다. 복구에 필요한 DB 역할과 설정, 앱 설정과 비밀값, 업로드 파일이 생기면 그 파일도 관리한다. 하루 한 번 백업하면 장애 시 마지막 백업 이후의 변경분이 손실될 수 있다. [PostgreSQL 백업과 복원](https://www.postgresql.org/docs/current/backup.html) · [pg_dump의 백업 범위](https://www.postgresql.org/docs/current/app-pgdump.html)
- **복원 시험.** 파일럿 시작 전 백업 사본을 별도 DB나 다른 장비에 복원한다. 로그인, 게시글과 댓글, 업무 문서의 근거 연결을 확인한다. 운영 데이터에 복구본을 연결하기 전 삭제 요청이나 숨김 조치가 되돌아가 공개되지 않도록 조치 기록을 대조한다.
- **장애 확인.** 서비스 상태, 디스크 여유, 백업과 학교 자료 갱신의 마지막 성공 시각, 메일 반송을 운영자가 확인한다. 업데이트 전에는 백업을 확인하고, 배포 실패 시 이전 앱 빌드로 되돌리는 절차와 DB 변경을 복구하는 절차를 각각 시험한다.

## 5. 설치와 파일럿 순서

1. **연습용 Compose 구동.** 노트북에 Docker를 설치하고 연습용 프로젝트(`blindschool-preview`)로 샘플 자료와 연습용 재직증명서(`npm run sample:certificate`)를 써서 학교 검색, 가입, 교원 인증, 권한을 검증한다. 예상 동시 접속에서 응답 시간, 메모리, 발열, 디스크 여유를 확인한다.
2. **외부 접속.** 고정 도메인과 터널을 연결하고 휴대폰 데이터망에서 포털에 접속한다. 비회원은 학교 프로필을 볼 수 있고 게시판에 직접 접근할 때는 로그인이 필요한지 확인한다.
3. **인증과 재시작.** 참여 기관의 메일 수신과 직위별 교원 승인 절차를 시험한다. 재부팅 후에도 같은 URL로 접속하고, 미인증 계정과 인증이 취소된 계정의 게시판 접근이 차단되는지 확인한다.
4. **복구 후 모집.** 테스트 백업 복원을 완료한 뒤, 두 계정으로 질문·답변·댓글 알림과 신고 처리를 확인한다. 장비 가동, 도메인 연결, 인증 메일의 발송 경로와 참여 기관 수신이 확인되면 실제 교원을 초대한다.
