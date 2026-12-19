#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

json_array() {
  local dir="$1"
  local pattern="$2"
  local first=1
  printf "["
  if [ -d "$dir" ]; then
    while IFS= read -r -d '' file; do
      local base
      base="$(basename "$file")"
      local esc
      esc="$(printf '%s' "$dir/$base" | sed 's/\\/\\\\/g; s/"/\\"/g')"
      if [ "$first" -eq 0 ]; then
        printf ",\n"
      else
        printf "\n"
        first=0
      fi
      printf '    "%s"' "$esc"
    done < <(find "$dir" -maxdepth 1 -type f -regextype posix-extended -iregex "$pattern" -print0 | sort -z)
  fi
  if [ "$first" -eq 0 ]; then
    printf "\n  ]"
  else
    printf "]"
  fi
}

BGS_JSON="$(json_array "bgs" '.*\.(jpg|jpeg|png|webp|gif|bmp|avif)$')"
FGS_JSON="$(json_array "fgs" '.*\.(png|webp|gif|svg|avif)$')"

cat > assets.js <<EOF
window.LOADSCREEN_ASSETS = {
  bgs: ${BGS_JSON},
  fgs: ${FGS_JSON}
};
EOF

echo "assets.js updated."
