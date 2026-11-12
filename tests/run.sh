#!/bin/bash
# Roda as suítes de ponta a ponta sobre um banco novo, como seria o primeiro
# uso do ambiente. Cada suíte sobe o seu próprio servidor, para que uma não
# herde o estado que a outra deixou.
#
#   bash tests/run.sh              # todas as suítes de tests/e2e
#   bash tests/run.sh reset.mjs    # só a indicada
set -u
cd "$(dirname "$0")/.." || exit 1

PORTA=${PORTA:-3344}
export SEED_SENHA_INICIAL=${SEED_SENHA_INICIAL:-'Pl4taforma#Teste'}
PGDATA=server/.pgdata-e2e
LOG=$(mktemp)
falhas=0

suites=("$@")
if [ ${#suites[@]} -eq 0 ]; then
  mapfile -t suites < <(cd tests/e2e && ls *.mjs 2>/dev/null)
fi
if [ ${#suites[@]} -eq 0 ]; then echo "nenhuma suíte em tests/e2e"; exit 1; fi

if [ ! -d web/dist ]; then
  echo "web/dist não existe — rodando o build antes das suítes"
  npm --prefix web run build >/dev/null || exit 1
fi

for suite in "${suites[@]}"; do
  pkill -f 'server/src/index.js' 2>/dev/null; sleep 3
  rm -rf "$PGDATA"
  PGLITE_DIR="$PGDATA" PORT="$PORTA" node server/src/index.js > "$LOG" 2>&1 &
  sleep 2
  for _ in $(seq 1 90); do curl -sf "http://localhost:$PORTA/api/health" >/dev/null && break; sleep 1; done
  echo "──── $suite ────"
  if ! node "tests/e2e/$suite"; then falhas=$((falhas + 1)); fi
done

pkill -f 'server/src/index.js' 2>/dev/null
rm -rf "$PGDATA"; rm -f "$LOG"
[ "$falhas" -eq 0 ] || echo "suítes com erro: $falhas"
exit "$falhas"
