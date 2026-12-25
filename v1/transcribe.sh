#!/usr/bin/env bash
set -euo pipefail
: "${MANNI_API_URL:?}" "${MANNI_API_KEY:?}"
[[ $MANNI_API_URL =~ ^https://[^/]+$ || $MANNI_API_URL =~ ^http://127\.0\.0\.1:[0-9]+$ ]] || exit 1
api() {
  local path="$1"
  shift
  printf 'Authorization: Bearer %s\n' "$MANNI_API_KEY" |
    curl -q -fsS --max-time 30 -H @- "$MANNI_API_URL/v1/$path" "$@"
}
upload=$(api uploads -H 'Content-Type: audio/wav' \
  --data-binary "@${1:-audio.wav}" | jq -er .upload_id)
job=$(api transcriptions -H "Idempotency-Key: $upload" \
  -H 'Content-Type: application/json' \
  -d "$(jq -nc --arg id "$upload" '{upload_id:$id}')" | jq -er .job_id)
for ((i=0; i<120; i++)); do
  status=$(api "transcriptions/$job" | jq -er .status)
  case "$status" in
    succeeded|partial)
      echo "$status" >&2
      api "transcriptions/$job/result" | jq -er .text
      exit 0 ;;
    queued|processing) sleep 5 ;;
    *) echo "$status" >&2; exit 1 ;;
  esac
done
echo "Timeout $job" >&2
exit 1
