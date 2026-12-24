#!/usr/bin/env bash
# Apaga os backups antigos do banco na VPS, mantendo os mais recentes.
# Só considera arquivos agrocomm-AAAAMMDD-HHMMSS.db na raiz do diretório de
# backups; logs de deploy e subpastas (ex.: rescue-*) não são tocados.
# Se algum dos backups mantidos estiver corrompido, nada é apagado.
#
# Uso, na sua máquina (conecta por SSH):
#   scripts/prune-backups.sh             # apaga, mantendo o mais recente
#   scripts/prune-backups.sh --dry-run   # só mostra o que seria apagado
#
# Na VPS roda com --local, pelo agrocomm-backup-prune.timer. O Ansible instala
# este arquivo em /usr/local/bin/agrocomm-prune-backups.
#
# Variáveis: HOST (root@psique), BACKUP_DIR (/var/backups/agrocomm), KEEP (1)

set -euo pipefail

HOST=${HOST:-root@psique}
BACKUP_DIR=${BACKUP_DIR:-/var/backups/agrocomm}
KEEP=${KEEP:-1}
LOCAL=0
DRY_RUN=0

for arg in "$@"; do
  case "$arg" in
    --local) LOCAL=1 ;;
    --dry-run) DRY_RUN=1 ;;
    *) echo "Uso: $0 [--local] [--dry-run]" >&2; exit 1 ;;
  esac
done

if ! [[ $KEEP =~ ^[1-9][0-9]*$ ]]; then
  echo "KEEP deve ser um inteiro maior que zero." >&2
  exit 1
fi

if ((!LOCAL)); then
  remote=$(printf '%q ' env "BACKUP_DIR=$BACKUP_DIR" "KEEP=$KEEP" bash -s -- --local)
  ((!DRY_RUN)) || remote+=--dry-run
  # shellcheck disable=SC2029
  exec ssh "$HOST" "$remote" <"$0"
fi

cd "$BACKUP_DIR"

# A data no nome ordena os arquivos do mais novo para o mais antigo.
list=$(find "$PWD" -maxdepth 1 -type f -regextype posix-extended \
  -regex '.*/agrocomm-[0-9]{8}-[0-9]{6}\.db' | sort -r)
files=()
[[ -z $list ]] || mapfile -t files <<<"$list"
kept=("${files[@]:0:KEEP}")
old=("${files[@]:KEEP}")

if ((${#old[@]} == 0)); then
  echo "Nada a apagar (${#files[@]} backup(s))."
  exit 0
fi

for file in "${kept[@]}"; do
  # immutable=1: só leitura, sem criar arquivos -wal/-shm ao lado do backup
  result=$(sqlite3 "file:$file?immutable=1" 'PRAGMA integrity_check;' 2>&1 | head -n 1) || true
  if [[ $result != ok || ! -s $file ]]; then
    echo "ERRO: $file falhou na verificação ($result). Nada foi apagado." >&2
    exit 1
  fi
done

echo "Mantidos:"
printf '  %s\n' "${kept[@]}"

if ((DRY_RUN)); then
  echo "Seriam apagados (${#old[@]}):"
  printf '  %s\n' "${old[@]}"
  exit 0
fi

echo "Apagando (${#old[@]}):"
rm -fv -- "${old[@]}"
