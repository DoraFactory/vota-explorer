#!/usr/bin/env bash
set -euo pipefail
commit=${1:?Expected release commit}
deployment=${2:-}
public=https://vota-testnet-explorer.dorafactory.org
get() {
  local path=$1
  shift
  if [[ -n "$deployment" ]]; then
    set -- -- --fail --silent --show-error --max-time 30 "$@"
    vercel curl "$path" --yes --scope dora-factory --deployment "$deployment" "$@"
  else
    curl --fail --silent --show-error --max-time 30 "$@" "$public$path"
  fi
}
# The public alias can briefly serve its previous build after promotion succeeds.
attempts=1
[[ -n "$deployment" ]] || attempts=10
for ((attempt=1; attempt<=attempts; attempt++)); do
  if get "/release.json?revision=$commit&probe=$attempt" | jq -e --arg sha "$commit" '.commit == $sha' >/dev/null; then
    break
  fi
  if ((attempt == attempts)); then
    echo "Expected Explorer revision $commit is not visible after $attempt probe(s)." >&2
    exit 1
  fi
  sleep 3
done
html=$(get /doravotatestnet/pqcauth)
[[ "$html" == *'id="app"'* && "$html" == *'type="module"'* ]] || { echo 'Missing Explorer application HTML' >&2; exit 1; }
ranking=$(get '/api/delegators?network=doravotatestnet&validator=doravaloper1q8sgeajxemz2rawe7rr6ln4lfvvxpqwn3prvcp')
jq -e '(.height | test("^[1-9][0-9]*$")) and (.rows | type == "array" and length <= 10) and (.total >= (.rows | length))' <<< "$ranking" >/dev/null
status=$(get /pqc-rpc/status)
height=$(jq -er 'select(.result.node_info.network == "vota-testnet") | .result.sync_info.latest_block_height | select(test("^[1-9][0-9]*$"))' <<< "$status")
headers=$(mktemp)
trap 'rm -f "$headers"' EXIT
get /pqc-rest/doravota/pqcauth/v1/params -H "x-cosmos-block-height: $height" -D "$headers" | jq -e '.params | type == "object"' >/dev/null
tr -d '\r' < "$headers" | grep -Eiq "^x-cosmos-block-height: *$height *$"
echo "Verified testnet revision $commit and PQCAuth parameters at block $height."
