#!/usr/bin/env bash
# Report changes to core's default settings files that may need copying into this site's own settings.
#
# Composer runs this after every `composer update` (post-update-cmd), so a core update shows what changed in
# sites/default/default.settings.php and default.services.yml before it is committed. It only reports: it never edits
# settings.php or services.yml, and it always exits 0 so it cannot stop Composer.
#
# 1. Active (uncommented) lines of the default files that differ from the last commit.
# 2. Active settings in default.settings.php that none of this site's settings*.php files set.
#
# Settings files are not in git and differ per environment, so check production's too when something is reported.
#
# To review an update that is already committed, pass the commit to compare with, e.g.
# `scripts/check-default-settings.sh HEAD~1`.

cd "$(dirname "$0")/.." || exit 0
dir=sites/default
defaults=("$dir/default.settings.php" "$dir/default.services.yml")
base=${1:-HEAD}

# Drop blank lines and comment lines (#, //, /*, * and */).
code_only() {
  grep -v -E '^[[:space:]]*($|#|//|/?\*)' || true
}

echo
echo "Checking core's default settings files..."

# 1. Changed active lines since the last commit.
changed=""
for file in "${defaults[@]}"; do
  [ -f "$file" ] || continue
  lines=$(git diff --no-color -U0 "$base" -- "$file" 2>/dev/null | grep -E '^[+-]' | grep -v -E '^(\+\+\+|---) ' \
    | while IFS= read -r line; do
        printf '%s\n' "${line:1}" | code_only | sed "s/^/${line:0:1} /"
      done)
  if [ -n "$lines" ]; then
    changed+="$file:"$'\n'"$lines"$'\n'
  fi
done
if [ -n "$changed" ]; then
  echo "Active lines changed since $base. Copy any that matter into settings.php or services.yml:"
  printf '%s' "$changed"
else
  echo "No active lines changed in the default files since $base."
fi

# 2. Active settings in default.settings.php that the site's settings files do not set.
site_files=()
for file in "$dir"/settings*.php; do
  site_files+=("$file")
done
if [ ${#site_files[@]} -gt 0 ] && [ -f "$dir/default.settings.php" ]; then
  missing=""
  while IFS= read -r key; do
    grep -q -F "$key" "${site_files[@]}" || missing+="  $key"$'\n'
  done < <(code_only < "$dir/default.settings.php" | grep -o -E '^\$[a-z_]+(\[[^]]+\])?' | sort -u)
  if [ -n "$missing" ]; then
    echo "Set in default.settings.php but in none of ${site_files[*]}:"
    printf '%s' "$missing"
  else
    echo "Every active setting in default.settings.php is set in this site's settings files."
  fi
fi
echo

exit 0
