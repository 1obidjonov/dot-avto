#!/usr/bin/env bash
# Файлы машин живут в ветке data, отдельно от кода: она не запускает выкладку, а сайт берёт из неё свежие файлы на лету (/live/*).
# Внутри то же, что в apps/web/public: data/, rv/ и version.json. История не копится: каждый раз один коммит поверх пустоты.
#   .github/data.sh pull            разложить файлы ветки в apps/web/public
#   .github/data.sh push data/a …   заменить в ветке эти пути своими, остальное оставить
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
site=apps/web/public
# последний коммит ветки; пусто — ветки ещё нет. Любой другой сбой останавливает: иначе сборщик решил бы, что файлов нет, и стёр их
last() {
  local code=0; git ls-remote --exit-code origin refs/heads/data >/dev/null || code=$?
  [ "$code" = 2 ] && return 0; [ "$code" = 0 ] || return "$code"
  git fetch -q --depth=1 origin +refs/heads/data:refs/remotes/origin/data && git rev-parse refs/remotes/origin/data
}

case "$1" in
  pull)
    at=$(last)
    [ -n "$at" ] || { echo "ветки data ещё нет: берём файлы из main"; exit 0; }
    rm -rf "$site/rv" && git archive "$at" data rv version.json | tar -x -C "$site"
    ;;
  push)
    shift
    for try in 1 2 3 4 5; do
      at=$(last)
      index=$(mktemp -u); export GIT_INDEX_FILE=$index
      if [ -n "$at" ]; then git read-tree "$at"; else git read-tree --empty; fi
      for p in "$@"; do
        git rm -rq --cached --ignore-unmatch "$p"
        [ ! -e "$site/$p" ] || git --work-tree="$site" add -f "$p"
      done
      # Vercel читает настройки из самой ветки: эту не выкладывать
      off=$(echo '{"git":{"deploymentEnabled":false}}' | git hash-object -w --stdin)
      for a in web admin; do git update-index --add --cacheinfo "100644,$off,apps/$a/vercel.json"; done
      tree=$(git write-tree); rm -f "$index"; unset GIT_INDEX_FILE
      commit=$(git -c user.name="dot.avto bot" -c user.email=noreply@anthropic.com commit-tree "$tree" -m "Данные: $(date -u '+%F %H:%M')")
      # сборщики каналов и площадок могут закончить одновременно: кто опоздал, повторяет поверх чужого
      git push -q --force-with-lease="refs/heads/data:$at" origin "$commit:refs/heads/data" && { echo "data: $commit"; exit 0; }
      sleep $((try * 5))
    done
    echo "ветка data не приняла файлы"; exit 1
    ;;
esac
