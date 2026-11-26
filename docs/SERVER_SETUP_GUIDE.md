# 블라인드 스쿨 서버 설치와 유지보수 안내

노트북에 포털을 실제로 배포할 때는 [사용자가 단계별로 할일](사용자가%20단계별로%20할일.md)의 Docker Compose 절차를 따른다. 아래에는 Ubuntu 설치와 SSH, 터널을 개별적으로 확인하는 실습 절차가 있다.

MSI Modern 14 C7M-051XKR에 Ubuntu Server 24.04 LTS를 설치하고, 집에서 운영하는 포털을 Cloudflare Tunnel로 공개하는 실습 안내다. 각 단계의 **통과 기준**을 확인한 뒤 다음 단계로 넘어간다. 명령에서 `내계정`, IP 주소, 도메인은 실제 값으로 바꾼다.

관련 문서 [기술 스택과 운영 계획](TECH_STACK.md) · [기능 구현 계획](IMPLEMENTATION_PLAN.md) · [홈페이지 구조와 디자인](HOMEPAGE_DESIGN.md)

## 진행 순서

- [ ] 현재 운영체제와 보관할 파일 확인
- [ ] Ubuntu 설치 후 노트북에서 로그인
- [ ] 평소 쓰는 PC에서 SSH로 접속
- [ ] 테스트 페이지를 Cloudflare Tunnel로 확인
- [ ] PostgreSQL 기동과 포털 연결 확인
- [ ] 첫 운영 배포 전 백업·복원과 재부팅 시험

Codex 또는 Claude Code는 SSH 접속이 된 뒤 어느 단계에서든 설치할 수 있다. 개발용 작업 폴더에서 테스트 자료로 시작한다.

## 1. 장비와 설치 USB 준비

| 준비물 | 용도 |
| --- | --- |
| MSI 노트북과 충전기 | 웹 앱, PostgreSQL, 터널을 실행한다. |
| 평소 쓰는 PC | 설치 USB를 만들고 SSH로 서버를 관리한다. |
| 비워도 되는 USB 메모리 | Ubuntu Server 설치 이미지를 기록한다. 이 과정에서 USB에 있던 파일이 지워진다. |
| 설치 USB와 별개의 백업 매체 | 현재 파일을 복사하고, 운영을 시작하면 암호화한 DB 백업을 보관한다. |
| 같은 집 네트워크 | 평소 쓰는 PC와 서버 사이의 첫 SSH 접속에 사용한다. |
| Cloudflare 계정과 도메인 | 외부 접속을 시험하는 단계에서 고정 HTTPS 주소를 연결한다. |

노트북을 먼저 켜서 실제 운영체제와 보관할 파일을 확인한다. 필요한 파일을 다른 매체로 복사하고 복사본에서 열어 본다. 기존 운영체제를 유지할지, 이 노트북을 Ubuntu 전용 서버로 바꿀지 정한다. 전용 서버로 바꾸는 경우에만 백업 확인 후 전체 디스크 설치를 선택한다. [Ubuntu Server 설치 준비](https://ubuntu.com/server/docs/basic-installation/)

**통과 기준**은 기존 파일의 복사본을 열 수 있고, 설치에 사용할 USB와 노트북의 SSD를 구분할 수 있는 상태다.

## 2. Ubuntu Server 설치와 첫 로그인

1. 평소 쓰는 PC에서 Ubuntu Server 24.04 LTS의 `amd64` 설치 이미지를 받는다. Windows라면 Rufus로 이미지 파일을 USB에 기록한다. 시작 전에 선택한 USB의 이름과 용량을 확인한다.
2. MSI에 USB를 꽂고 전원을 켠 뒤 `F11`을 반복해서 눌러 부팅 메뉴를 연다. 설치 USB를 선택한다.
3. 설치 화면에서 네트워크 연결을 확인한다. 서버 이름은 `blindschool-server`처럼 정하고, 사용할 사용자 계정을 만든다. `Install OpenSSH server`를 선택한다.
4. 저장장치 단계에서 대상 SSD를 확인한다. 기존 운영체제나 데이터를 보존해야 한다면 전체 디스크 설치 화면에서 멈춰 설치 방식을 다시 확인한다.
5. 설치가 끝나면 USB를 빼고 재부팅한다. 설치 때 만든 계정으로 로그인한 뒤 아래 명령을 한 줄씩 실행한다. [Ubuntu 설치 절차](https://ubuntu.com/server/docs/basic-installation/) · [Rufus 사용 안내](https://documentation.ubuntu.com/desktop/en/latest/how-to/create-a-bootable-usb-stick/) · [MSI 부팅 메뉴](https://www.msi.com/support/technical_details/NB_OS_USB_Device_Detection)

```bash
hostname
cat /etc/os-release
free -h
lsblk
ip -br addr
```

`hostname`으로 서버 이름, `free -h`로 메모리, `lsblk`로 디스크, `ip -br addr`로 네트워크 주소를 확인한다. `192.168.x.x`처럼 집 네트워크에 할당된 서버 주소를 적어 둔다.

**통과 기준**은 설치 USB 없이 부팅하고, 노트북에서 로그인하고, 서버의 내부 IP를 확인하는 것이다.

## 3. SSH 접속과 기본 업데이트

평소 쓰는 PC의 PowerShell에서 아래처럼 접속한다. 접속한 뒤 `hostname`이 MSI 서버 이름을 보여주는지 확인한다. `exit`를 입력하면 내 PC의 셸로 돌아온다.

```powershell
ssh 내계정@192.168.0.50
```

접속에 실패하면 MSI 노트북 화면에서 `ip -br addr`과 `systemctl status ssh --no-pager`를 확인한다. OpenSSH가 아직 설치되지 않았다면 노트북의 콘솔에서 먼저 설치한다. 아래는 노트북 콘솔이나 SSH로 들어간 **Ubuntu 셸**에서 실행한다.

```bash
sudo apt update
sudo apt upgrade
sudo apt install git curl openssh-server python3
```

`apt update`는 패키지 목록을 갱신하고 `apt upgrade`는 설치된 패키지를 업데이트한다. 첫 접속이 안정되면 평소 쓰는 PC에서 `ssh-keygen -t ed25519`로 키를 만들고, 공개키를 서버에 등록한다. 기존 SSH 창을 열어 둔 채 새 창에서 키로 접속한 다음 비밀번호 로그인을 제한할지 결정한다. SSH는 집 네트워크에서 관리하고, 공개 터널에는 웹 앱을 연결한다. [OpenSSH와 공개키 설정](https://ubuntu.com/server/docs/how-to/security/openssh-server/) · [Ubuntu 자동 보안 업데이트](https://ubuntu.com/server/docs/how-to/software/automatic-updates/)

**통과 기준**은 평소 쓰는 PC에서 서버에 접속하고, 서버 이름과 상태를 조회할 수 있는 것이다.

## 4. 테스트 페이지와 Cloudflare Tunnel

Ubuntu의 첫 번째 SSH 창에서 전용 폴더에 테스트 페이지를 만든다. 마지막 명령을 실행하면 첫 번째 창은 웹서버가 사용한다.

```bash
mkdir -p ~/blindschool-smoke
printf 'Blindschool test OK\n' > ~/blindschool-smoke/index.html
python3 -m http.server 3000 --bind 127.0.0.1 --directory ~/blindschool-smoke
```

두 번째 SSH 창에서 아래 명령 결과가 `Blindschool test OK`인지 확인한다.

```bash
curl http://127.0.0.1:3000/
```

1. Cloudflare에 도메인을 연결하고 대시보드에서 터널을 만든다.
2. 대시보드에 표시된 Linux 명령을 Ubuntu에서 실행해 `cloudflared`를 설치하고 서비스로 등록한다. 명령에 포함된 터널 토큰은 비밀번호처럼 관리한다.
3. 공개 호스트명은 예를 들어 `portal.example.com`, 내부 서비스 주소는 `http://127.0.0.1:3000`으로 넣는다.
4. 휴대폰의 Wi-Fi를 끄고 모바일 데이터에서 공개 HTTPS 주소를 연다. 테스트 문구가 보이면 첫 번째 SSH 창에서 `Ctrl+C`로 테스트 서버를 종료한다. 포털이 설치되기 전까지는 이 임시 웹서버가 점유한 포트를 비워 둔다. [Cloudflare Tunnel과 공개 주소 설정](https://developers.cloudflare.com/tunnel/get-started/)

**통과 기준**은 동일한 테스트 문구를 노트북 안의 `curl`과 휴대폰의 모바일 데이터에서 각각 읽는 것이다. 실패하면 **로컬 웹 응답 → 터널 실행 상태 → 도메인과 외부 주소** 순서로 확인한다. [터널 문제 해결](https://developers.cloudflare.com/tunnel/troubleshooting/)

## 5. PostgreSQL과 포털 배포 준비

```bash
sudo apt install postgresql
pg_isready
sudo -u postgres psql -c "SELECT current_database(), version();"
```

`pg_isready`에 `accepting connections`가 나오고 SQL 결과가 한 줄 출력되면 DB가 실행 중이다. 앱을 만들면 포털 전용 DB와 계정을 만든다. 개발용과 운영용 DB를 구분하고, 앱이 쓰는 계정에는 필요한 권한만 부여한다. DB는 로컬에 두고 Cloudflare Tunnel의 서비스 대상은 웹 앱으로 둔다. [Ubuntu PostgreSQL 설치](https://ubuntu.com/server/docs/how-to/databases/install-postgresql/)

기능은 **샘플 학교 검색 → 로그인과 교원 승인 → 질문과 댓글 → 업무 문서** 순서로 붙인다. 실제 인증 메일은 참여 기관 메일함으로 테스트한 뒤 사용한다. 앱의 운영 빌드가 준비되면 `systemd` 서비스로 등록해 같은 포트에서 시작하고, DB·앱·터널이 재부팅 후 로그인 없이 실행되는지 확인한다. [Next.js 자체 호스팅](https://nextjs.org/docs/app/guides/self-hosting) · [systemd 서비스](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html)

**통과 기준**은 샘플 학교를 검색할 수 있고, 두 테스트 계정으로 질문과 답변을 확인하고, 재부팅 후에도 같은 공개 주소에서 포털을 열 수 있는 것이다.

## 6. SSH 터미널에서 코딩 에이전트 사용

SSH로 Ubuntu에 접속한 후 일반 사용자 계정의 개발 폴더에서 Codex나 Claude Code를 실행한다. 설치한 도구의 터미널 창에 한국어로 지시할 수 있다. 개발 폴더에는 프로젝트 소스와 테스트 자료를 두고, 실사용 교원 정보, 운영용 비밀값, 터널 토큰과 DB 백업은 분리한다.

### Codex

```bash
curl -fsSL https://chatgpt.com/codex/install.sh | sh
codex --version
codex login --device-auth
```

터미널에 나온 URL을 평소 쓰는 PC의 브라우저에서 열고 일회용 코드를 사용한다. 필요하면 ChatGPT 보안 설정에서 기기 코드 로그인을 켠다. 프로젝트 폴더를 처음 검토할 때는 아래처럼 읽기 위주로 시작한다. [Codex CLI](https://learn.chatgpt.com/docs/codex/cli) · [브라우저 없는 서버 로그인](https://learn.chatgpt.com/docs/auth#login-on-headless-devices) · [권한 설정](https://learn.chatgpt.com/docs/agent-approvals-security)

```bash
codex --sandbox read-only --ask-for-approval on-request
```

### Claude Code

```bash
curl -fsSL https://claude.ai/install.sh | bash
claude --version
claude auth login
claude --permission-mode plan
```

터미널 안내에 따라 브라우저에서 로그인한다. 프로젝트 폴더에서 `plan` 모드로 변경 계획을 먼저 읽는다. 설치 직후 명령을 찾을 수 없다면 SSH를 다시 연결하고 버전을 확인한다. [Claude Code 설치](https://code.claude.com/docs/en/setup) · [로그인](https://code.claude.com/docs/en/authentication) · [권한 설정](https://code.claude.com/docs/en/permissions)

### 첫 명령 예시

> 구현 계획과 기술 스택을 읽어줘. 오늘 목표는 샘플 학교 한 건을 검색해 결과 화면에서 확인하는 거야. 먼저 작업 순서와 완료 기준을 설명해줘. 수정할 파일이 있다면 변경 전에 알려줘.

파일을 수정하게 한 뒤에는 `git diff`로 변경을 보고, 어떤 테스트를 했고 결과가 어땠는지 확인한다. 운영 명령은 개발 환경에서 결과를 먼저 확인한 다음 직접 실행한다.

## 7. 운영할 때 반복해서 확인하는 일

| 상황 | 확인하는 법 |
| --- | --- |
| 외부에서 사이트가 열리지 않음 | 서버에서 `curl http://127.0.0.1:3000/`을 실행한다. 로컬 서버가 응답하면 `systemctl status cloudflared --no-pager`를 보고 터널과 도메인을 확인한다. |
| 서비스가 중단되거나 느려짐 | `journalctl -u cloudflared -n 30 --no-pager`로 최근 터널 로그를 본다. 앱 서비스 이름으로도 같은 방법을 쓴다. `free -h`, `df -h`, `pg_isready`로 메모리·디스크·DB를 확인한다. |
| 보안 업데이트와 앱 배포 | 패키지 변경과 재부팅 필요 여부를 확인한다. 앱은 빌드 검증을 거쳐 교체하고, 이전 앱 빌드로 돌아가는 방법과 DB 변경 복구 방법을 각각 연습한다. |
| 백업 확인 | 파일럿 기준으로 매일 DB를 백업하고 암호화 사본을 노트북 밖에 보관한다. 마지막 성공 시각, 복구에 필요한 설정과 업로드 파일을 함께 확인한다. |
| 복원 연습 | 운영 DB와 분리된 DB에 복원해 로그인, 글, 댓글과 업무 문서의 근거를 열어 본다. 복원 후 이전에 숨기거나 삭제한 자료가 다시 노출되는지도 확인한다. |
| 재부팅 시험 | 노트북에 로그인하기 전에 앱·DB·터널이 올라오는지 확인하고, 휴대폰 데이터망에서 학교 검색과 로그인 화면을 확인한다. |

실제 교원을 초대하기 전에 **복원 시험, 재부팅 시험, 인증 메일 수신 확인**을 마친다. [PostgreSQL 백업과 복원](https://www.postgresql.org/docs/current/backup.html)
