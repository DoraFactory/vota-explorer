#!/usr/bin/env bash
set -euo pipefail

: "${VERCEL_TESTNET_TOKEN:?Configure the VERCEL_TESTNET_TOKEN Actions secret}"
: "${GITHUB_SHA:?Missing commit}"
[[ "$GITHUB_REF" == refs/heads/dev && "$GITHUB_REPOSITORY" == DoraFactory/maci-explorer ]]
[[ "$VERCEL_PROJECT_ID" == prj_DPQdUKTcjnaR4Bxu3oOTY0oX8VJD && "$VERCEL_ORG_ID" == team_ZlZUSftPr60QywKCWBYKGqib ]]
jq -e --arg sha "$GITHUB_SHA" '.commit == $sha' .vercel/output/static/release.json >/dev/null
vc() { vercel "$@" --scope dora-factory --token "$VERCEL_TESTNET_TOKEN"; }
assert_current() {
  [[ "$(gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/dev" --jq '.object.sha')" == "$GITHUB_SHA" ]] ||
    { echo "A newer dev revision has superseded this release."; exit 0; }
}
assert_current
deployment=$(vc deploy --prebuilt --prod --skip-domain --yes)
[[ "$deployment" == https://*.vercel.app ]]
bash scripts/check-testnet-release.sh "$GITHUB_SHA" "$deployment"
assert_current
vc promote "$deployment" --yes
bash scripts/check-testnet-release.sh "$GITHUB_SHA"
