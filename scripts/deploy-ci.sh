#!/usr/bin/env bash
# Usado pelo GitHub Actions (.github/workflows/deploy.yml).
#
# O `next build` roda no runner do GitHub (a VPS de 1,7 GB é morta por OOM) e o
# código + .next chegam prontos em STAGING. Este script:
#
#   1. Prepara STAGING (dependências, .env) sem parar nada na produção.
#   2. Pausa os timers e o app, faz backup do banco REAL e MOVE (rename no
#      mesmo disco, sem cópia) o banco e os uploads da produção para STAGING.
#   3. Troca os diretórios, aplica o schema no banco real e sobe o app.
#   4. Em qualquer falha nos passos 2–3, devolve código e dados ao estado
#      anterior e religa o app.
#
# Como os dados são movidos — nunca copiados — nenhuma escrita feita na
# produção durante o deploy é perdida. O app só fica fora do ar entre o
# backup e a subida (segundos).

set -Eeuo pipefail

export PATH=$PATH:/home/nginx/.local/share/pnpm/bin

NAME=agrocomm
SERVICE=$NAME.service
TIMERS=(agrocomm-scraper.timer agrocomm-bulletins.timer agrocomm-backup.timer)
JOBS=(agrocomm-scraper.service agrocomm-bulletins.service agrocomm-whatsapp.service agrocomm-backup.service)
# Para onde o GitHub Actions envia o código (o scp-action apaga esta pasta a
# cada envio, por isso nenhum dado da produção passa por aqui).
UPLOAD_DIR=${UPLOAD_DIR:-/tmp/$NAME-ci}
# Release em preparação: mesmo disco da produção, fora do alcance do scp.
STAGING=${STAGING:-/var/www/$NAME.next}
PROJECT_DIR=${PROJECT_DIR:-/var/www/$NAME}
BACKUP_DIR=${BACKUP_DIR:-/var/backups/$NAME}
RESCUE_DIR=$BACKUP_DIR/rescue-$(date +%Y%m%d-%H%M%S)
OLD_DIR=${OLD_DIR:-/var/www/$NAME.old}
LOCK_FILE=${LOCK_FILE:-/tmp/$NAME-deploy.lock}
HEALTH_URL=${HEALTH_URL:-http://localhost:4000/api/health}
# Sobrescrevíveis apenas para testar o script fora da produção
SYSTEMCTL=${SYSTEMCTL:-sudo /usr/bin/systemctl}
SYSTEMCTL_QUERY=${SYSTEMCTL_QUERY:-systemctl}

# Dados da produção (não versionados), relativos à raiz do projeto.
# No repositório essas pastas só contêm arquivos .gitkeep.
PERSISTENT=(
  drizzle
  public/images/posts
  public/images/classifieds
  public/images/avatars
)

mkdir -p "$BACKUP_DIR"
LOG_FILE="$BACKUP_DIR/deploy-$(date +%Y%m%d-%H%M%S).log"
# O log vai para arquivo mesmo se a conexão SSH cair (tee -p ignora pipe quebrado)
exec > >(tee -p -a "$LOG_FILE") 2>&1
# Uma queda da sessão SSH não pode interromper a troca no meio
trap '' HUP PIPE

log() { printf '[deploy] %s\n' "$*"; }
fail() {
  log "ERRO: $*"
  exit 1
}

# Retorna 0 se o diretório tiver algum arquivo de dados (além de .gitkeep)
has_data() {
  local dir="$1" p
  for p in "${PERSISTENT[@]}"; do
    [[ -e "$dir/$p" ]] || continue
    if find "$dir/$p" -type f ! -name .gitkeep -print -quit | grep -q .; then
      return 0
    fi
  done
  return 1
}

env_signature_names() {
  grep -oE '^(NEXT_PUBLIC_[A-Z0-9_]+|NEXT_SERVER_ACTIONS_ENCRYPTION_KEY)=' "$1" |
    tr -d '=' | sort
}

env_signature_hash() {
  grep -E '^(NEXT_PUBLIC_[A-Z0-9_]+|NEXT_SERVER_ACTIONS_ENCRYPTION_KEY)=' "$1" |
    tr -d '\r' | sort | sha256sum | cut -d' ' -f1
}

job_busy() {
  local state
  state="$($SYSTEMCTL_QUERY show -p ActiveState --value "$1" 2>/dev/null || true)"
  [[ "$state" == "active" || "$state" == "activating" || "$state" == "deactivating" ]]
}

exec 9>"$LOCK_FILE"
flock -n 9 || fail "Outro deploy está em andamento."

# ── 1. Preparação (produção intacta) ─────────────────────────────────────────

[[ -d "$UPLOAD_DIR" ]] || fail "Upload $UPLOAD_DIR não encontrado."
if [[ -e "$STAGING" ]]; then
  has_data "$STAGING" && fail "$STAGING contém dados (deploy anterior interrompido?). Verifique manualmente antes de continuar."
  rm -rf "$STAGING"
fi
mv "$UPLOAD_DIR" "$STAGING"
cd "$STAGING"
[[ -f .next/BUILD_ID ]] || fail "Build (.next) ausente em STAGING — o build deve vir do GitHub Actions."

[[ "$(stat -c %d "$STAGING")" == "$(stat -c %d "$(dirname "$PROJECT_DIR")")" ]] ||
  fail "STAGING e $PROJECT_DIR estão em discos diferentes; mover dados não seria atômico."

for p in "${PERSISTENT[@]}"; do
  if [[ -e "$STAGING/$p" ]] && find "$STAGING/$p" -type f ! -name .gitkeep -print -quit | grep -q .; then
    fail "STAGING/$p contém arquivos além de .gitkeep; abortando para não sobrescrever nada."
  fi
done

if [[ -e "$OLD_DIR" ]]; then
  has_data "$OLD_DIR" && fail "$OLD_DIR contém dados (deploy anterior interrompido?). Verifique manualmente antes de continuar."
  log "Removendo release antiga $OLD_DIR"
  rm -rf "$OLD_DIR"
fi

cp -f "$PROJECT_DIR/.env" .env || fail "Arquivo .env não encontrado em $PROJECT_DIR"
cp -f .env .env.production

# O build foi feito com as variáveis NEXT_PUBLIC_* e a chave de server actions
# do secret BUILD_ENV; elas precisam ser idênticas às da produção.
if [[ -f .next/build-env.sha256 ]]; then
  if [[ "$(cat .next/build-env.sha256)" != "$(env_signature_hash .env)" ]]; then
    log "Variáveis NEXT_PUBLIC_*/NEXT_SERVER_ACTIONS_ENCRYPTION_KEY do build diferem da produção."
    log "Só na produção:  $(comm -13 .next/build-env.names <(env_signature_names .env) | tr '\n' ' ')"
    log "Só no build:     $(comm -23 .next/build-env.names <(env_signature_names .env) | tr '\n' ' ')"
    fail "Atualize o secret BUILD_ENV do GitHub com os valores do .env da produção."
  fi
else
  fail "Assinatura do ambiente de build ausente (.next/build-env.sha256)."
fi

log "Instalando dependências em STAGING"
pnpm install --frozen-lockfile

# ── 2–3. Troca (seção crítica) ───────────────────────────────────────────────

MOVED=()
SWAPPED=0
APP_STOPPED=0
TIMERS_STOPPED=0

start_everything() {
  $SYSTEMCTL start "$SERVICE" || log "ATENÇÃO: falha ao iniciar $SERVICE"
  if ((TIMERS_STOPPED)); then
    $SYSTEMCTL start "${TIMERS[@]}" || log "ATENÇÃO: falha ao religar timers"
  fi
}

rollback() {
  set +e
  trap - ERR
  log "Revertendo para a versão anterior…"
  if ((SWAPPED)); then
    $SYSTEMCTL stop "$SERVICE"
    mv "$PROJECT_DIR" "$STAGING" && mv "$OLD_DIR" "$PROJECT_DIR" && SWAPPED=0
  fi
  if ((SWAPPED)); then
    log "ATENÇÃO: não foi possível restaurar o diretório. Código novo em $PROJECT_DIR, antigo em $OLD_DIR."
  else
    local i p
    for ((i = ${#MOVED[@]} - 1; i >= 0; i--)); do
      p="${MOVED[$i]}"
      mkdir -p "$(dirname "$PROJECT_DIR/$p")"
      if [[ ! -e "$PROJECT_DIR/$p" ]] && mv "$STAGING/$p" "$PROJECT_DIR/$p"; then
        log "Dados devolvidos: $p"
      else
        # Nunca apaga nada: guarda em local seguro para recuperação manual
        mkdir -p "$(dirname "$RESCUE_DIR/$p")"
        if mv "$STAGING/$p" "$RESCUE_DIR/$p"; then
          log "ATENÇÃO: não foi possível devolver $p — dados guardados em $RESCUE_DIR/$p"
        else
          log "ATENÇÃO: não foi possível devolver $p — dados continuam em $STAGING/$p"
        fi
      fi
    done
  fi
  if ((APP_STOPPED || TIMERS_STOPPED)); then
    start_everything
  fi
  log "Se o schema chegou a ser alterado, o backup do banco está em $BACKUP_DIR."
}

trap 'log "Falha na linha $LINENO"; rollback; exit 1' ERR

log "Pausando timers e aguardando jobs em execução"
$SYSTEMCTL stop "${TIMERS[@]}"
TIMERS_STOPPED=1
for job in "${JOBS[@]}"; do
  waited=0
  while job_busy "$job"; do
    if ((waited >= 600)); then
      log "$job continua rodando após 10 min"
      false
    fi
    sleep 5
    waited=$((waited + 5))
  done
done

log "Parando $SERVICE"
$SYSTEMCTL stop "$SERVICE"
APP_STOPPED=1

log "Verificando integridade e criando backup do banco de produção"
PROJECT_DIR="$PROJECT_DIR" \
  ENV_FILE="$PROJECT_DIR/.env" \
  BACKUP_DIR="$BACKUP_DIR" \
  bash "$STAGING/scripts/prepare-legacy-database.sh"

log "Movendo dados da produção para a nova release"
for p in "${PERSISTENT[@]}"; do
  [[ -e "$PROJECT_DIR/$p" ]] || continue
  rm -rf "${STAGING:?}/$p"
  mkdir -p "$(dirname "$STAGING/$p")"
  mv "$PROJECT_DIR/$p" "$STAGING/$p"
  MOVED+=("$p")
done

log "Trocando diretórios"
mv "$PROJECT_DIR" "$OLD_DIR"
mv "$STAGING" "$PROJECT_DIR"
SWAPPED=1
cd "$PROJECT_DIR"

log "Aplicando schema no banco de produção"
timeout 300 pnpm run push </dev/null

log "Iniciando $SERVICE"
$SYSTEMCTL start "$SERVICE"
healthy=0
for i in $(seq 1 6); do
  if curl -s -f "$HEALTH_URL" >/dev/null 2>&1; then
    healthy=1
    break
  fi
  log "Aguardando serviço… (tentativa $i/6)"
  sleep 5
done
if ((healthy == 0)); then
  log "Serviço não respondeu após 30s"
  false
fi

$SYSTEMCTL start "${TIMERS[@]}"
TIMERS_STOPPED=0
APP_STOPPED=0
trap - ERR
log "Release no ar."

# ── 4. Pós-deploy (app já no ar; falhas aqui não revertem nada) ──────────────

set +e
if [[ "${RUN_SEED:-1}" == "1" ]]; then
  log "Executando seed (idempotente)"
  timeout 600 pnpm run seed </dev/null || log "AVISO: seed terminou com falhas."
fi

log "Disparando scraper em segundo plano (logs: journalctl -u agrocomm-scraper)"
$SYSTEMCTL start --no-block agrocomm-scraper.service ||
  log "AVISO: não foi possível disparar o scraper."

if has_data "$OLD_DIR"; then
  log "ATENÇÃO: $OLD_DIR ainda contém dados; não será removido."
else
  rm -rf "$OLD_DIR"
fi

log "Deploy concluído. Log: $LOG_FILE"
exit 0
