#!/usr/bin/env bash
# 운영 DB를 덤프하고 공개키로 암호화해 보관한다. 사람이 없어도(타이머로) 돌 수 있게 공개키 암호화를 쓴다.
# 복호화에 필요한 비밀키는 노트북에 두지 않는다.
#
# 사용법: scripts/ops/backup-db.sh <Compose 환경 파일> <Compose 프로젝트 이름>
#   예)   scripts/ops/backup-db.sh ~/blindschool-config/production.env blindschool
#
# 환경변수
#   BACKUP_GPG_RECIPIENT  (필수) 암호화에 쓸 공개키의 지문 또는 이메일
#   BACKUP_DIR            보관 폴더. 기본 ~/blindschool-backups
#   BACKUP_KEEP_DAYS      이 일수보다 오래된 암호화 사본을 지운다. 기본 14
#   GNUPGHOME             gpg 키링 위치(기본값을 쓰면 비워 둔다)
#
# 노트북 밖으로 옮기는 일은 이 스크립트가 하지 않는다. docs/PILOT_DECISIONS.md의 '백업 보관처'를 본다.
set -euo pipefail

env_file="${1:?Compose 환경 파일 경로를 주세요}"
project="${2:?Compose 프로젝트 이름을 주세요}"
recipient="${BACKUP_GPG_RECIPIENT:?BACKUP_GPG_RECIPIENT(공개키 지문 또는 이메일)를 설정하세요}"
backup_dir="${BACKUP_DIR:-$HOME/blindschool-backups}"
keep_days="${BACKUP_KEEP_DAYS:-14}"

# compose.yaml이 있는 배포 폴더(이 스크립트의 두 단계 위)에서 실행한다.
cd "$(dirname "$(readlink -f "$0")")/../.."

umask 077
mkdir -p "$backup_dir"
stamp="$(date +%F-%H%M%S)"
plain="$backup_dir/.blindschool-$stamp.dump.partial"
out="$backup_dir/blindschool-$stamp.dump.gpg"
trap 'rm -f "$plain" "$out.partial"' EXIT

docker compose --env-file "$env_file" -p "$project" exec -T db pg_dump -U postgres -Fc blindschool > "$plain"

# 덤프가 읽히는지 확인한다(빈 파일·잘린 파일을 암호화해 두지 않도록).
docker compose --env-file "$env_file" -p "$project" exec -T db pg_restore --list < "$plain" > /dev/null

gpg --batch --yes --trust-model always --recipient "$recipient" --output "$out.partial" --encrypt "$plain"
mv "$out.partial" "$out"
rm -f "$plain"

find "$backup_dir" -maxdepth 1 -name 'blindschool-*.dump.gpg' -type f -mtime "+$keep_days" -delete

echo "백업 완료: $out ($(du -h "$out" | cut -f1))"
