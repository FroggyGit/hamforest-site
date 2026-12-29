#!/bin/sh
# Hourly on the Raspberry Pi (cron, user pi): rebuild qrz/weather.html from the
# readings on the Pi and push it. GitHub starts its own schedule hours late.
# Uses a deploy key that can only write to this repo.
set -eu

base="$HOME/hamforest-weather"
site="$base/site"
export GIT_SSH_COMMAND="ssh -i $HOME/.ssh/hamforest_site_deploy -o IdentitiesOnly=yes -o BatchMode=yes"

if [ ! -d "$site/.git" ]; then
  git clone -q --depth 1 git@github.com:FroggyGit/hamforest-site.git "$site"
fi
cd "$site"

# Try twice, in case something else is pushed to main in between.
for try in 1 2; do
  git fetch -q --depth 1 origin main
  git reset -q --hard FETCH_HEAD
  python3 tools/qrz/build_weather.py --json "$base/repo/weather.json"
  git add qrz/weather.html
  if git diff --cached --quiet; then
    echo "$(date '+%F %T') no new reading"
    exit 0
  fi
  git -c user.name=hamforest-bot -c user.email=41898282+github-actions[bot]@users.noreply.github.com \
    commit -q -m "Update QRZ weather box"
  if git push -q origin HEAD:main; then
    echo "$(date '+%F %T') published"
    exit 0
  fi
done
echo "$(date '+%F %T') push failed"
exit 1
