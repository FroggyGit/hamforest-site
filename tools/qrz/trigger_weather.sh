#!/bin/sh
# Start the "Update QRZ weather box" workflow on GitHub. Run hourly by cron on
# the Raspberry Pi, because GitHub starts its own schedule hours late.
#
# Needs a fine-grained GitHub token for FroggyGit/hamforest-site only, with
# "Actions: Read and write", saved in ~/.config/hamforest/github-token (chmod 600).
# Setup steps are in the README.
set -eu

token_file="${HAMFOREST_TOKEN_FILE:-$HOME/.config/hamforest/github-token}"
if [ ! -r "$token_file" ]; then
  echo "No readable token in $token_file" >&2
  exit 1
fi

# The token goes in through stdin, so it does not show up in the process list.
printf 'header = "Authorization: Bearer %s"\n' "$(tr -d '[:space:]' < "$token_file")" |
  curl --config - --fail --silent --show-error --max-time 30 --output /dev/null \
    --request POST \
    --header 'Accept: application/vnd.github+json' \
    --header 'Content-Type: application/json' \
    --data '{"ref":"main"}' \
    https://api.github.com/repos/FroggyGit/hamforest-site/actions/workflows/qrz-weather.yml/dispatches
