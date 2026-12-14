#!/usr/bin/env bash
set -euo pipefail

# Keep authentication in the CLI environment: vercel curl passes unknown flags to curl.
if [[ "${1:-}" != --local-session || -n "${GITHUB_ACTIONS:-}" ]]; then
  export VERCEL_TOKEN="${VERCEL_TESTNET_TOKEN:?Configure the VERCEL_TESTNET_TOKEN Actions secret}"
fi
vc() { vercel "$@" --scope dora-factory; }
: "${GITHUB_SHA:?Missing commit}"
# GitHub keeps repository IDs stable across renames. Local CLI sessions can
# resolve the same ID through the authenticated repository endpoint.
[[ "$GITHUB_REF" == refs/heads/dev && "$GITHUB_REPOSITORY" == DoraFactory/* ]] || { echo "Unexpected source repository or branch" >&2; exit 1; }
repo_id=${GITHUB_REPOSITORY_ID:-$(gh api "repos/$GITHUB_REPOSITORY" --jq '.id')}
[[ "$repo_id" == 676475694 ]] || { echo "Unexpected source repository ID" >&2; exit 1; }
[[ "$VERCEL_PROJECT_ID" == prj_DPQdUKTcjnaR4Bxu3oOTY0oX8VJD && "$VERCEL_ORG_ID" == team_ZlZUSftPr60QywKCWBYKGqib ]] || { echo "Unexpected deployment target" >&2; exit 1; }
jq -n --arg org "$VERCEL_ORG_ID" --arg project "$VERCEL_PROJECT_ID" '{orgId:$org,projectId:$project}' > .vercel/project.json
jq -e --arg sha "$GITHUB_SHA" '.commit == $sha' .vercel/output/static/release.json >/dev/null
assert_current() {
  local current
  current=$(gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/dev" --jq '.object.sha')
  [[ "$current" == "$GITHUB_SHA" ]] ||
    { echo "A newer dev revision has superseded this release."; exit 0; }
}
assert_current
# The CLI returns the deployment directly in CI and wraps it in agent mode.
result=$(vc deploy --prebuilt --archive=tgz --prod --skip-domain --yes --json)
deployment=$(jq -er '(.deployment // .) | select(.readyState == "READY") | .id | strings | select(test("^dpl_[A-Za-z0-9]+$"))' <<< "$result")
bash scripts/check-testnet-release.sh "$GITHUB_SHA" "$deployment"
assert_current
vc promote "$deployment" --yes
bash scripts/check-testnet-release.sh "$GITHUB_SHA"
