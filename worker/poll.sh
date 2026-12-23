#!/usr/bin/env bash
# The erase job's watcher. Every POLL_SECONDS (5 in the workflow, 20 by default) it asks the app whether photos are waiting (the app answers from its
# database, so the photo store is not touched). When they are, it runs one pass: pull -> erase -> push.
# Runs for POLL_MINUTES, then exits. As it starts it queues the next watcher, which waits behind this one
# (same concurrency group, never cancelled) and takes over when this one ends. The hourly schedule is the backup.
set -u
if [ -n "${GH_TOKEN:-}" ] && [ -n "${GITHUB_REPOSITORY:-}" ]; then
  if gh workflow run erase.yml --repo "$GITHUB_REPOSITORY" --ref "${GITHUB_REF_NAME:-main}"; then
    echo "next watcher queued"
  else
    echo "could not queue the next watcher; the hourly schedule is the backup"
  fi
fi
SITE="${SITE:-https://moreeb-shots.abuqamar.dev}"
END=$(( $(date +%s) + ${POLL_MINUTES:-85} * 60 ))
# Proof for the app that this is the erase job: an HMAC of the photo store token both sides already hold.
TOKEN=$(node -e 'process.stdout.write(require("crypto").createHmac("sha256", process.env.BLOB_READ_WRITE_TOKEN).update("moreeb-worker-v1").digest("hex"))')
FAILS=0
WAITED=0
while [ "$(date +%s)" -lt "$END" ]; do
  R=$(curl -fsS --max-time 10 "$SITE/api/pending" || true)
  if echo "$R" | grep -q '"pending":true'; then
    # A phone uploads a batch one photo at a time. Wait until no photo has arrived for QUIET_SECONDS (at most 40 s),
    # so the whole batch goes through one pass: shots where the plate can't be read learn the car from the others.
    # Skip the wait when the phone said its last photo of the batch is in ("done":true).
    Q=$(echo "$R" | sed -n 's/.*"quiet":\([0-9][0-9]*\).*/\1/p')
    if ! echo "$R" | grep -q '"done":true' && [ -n "$Q" ] && [ "$Q" -lt "${QUIET_SECONDS:-8}" ] && [ "$WAITED" -lt 40 ]; then
      WAITED=$((WAITED + 2)); sleep 2; continue
    fi
    WAITED=0
    START=$(date -u +%Y-%m-%dT%H:%M:%SZ)
    T0=$(date +%s)
    echo "photos waiting at $START: running a pass"
    rm -rf "${WORK_DIR:-work}"
    if node worker/pull.mjs && python worker/erase.py && node worker/push.mjs; then OK=true; FAILS=0; else OK=false; FAILS=$((FAILS + 1)); fi
    SECS=$(( $(date +%s) - T0 ))
    echo "pass done in ${SECS}s (ok=$OK)"
    curl -fsS --max-time 10 -X POST "$SITE/api/pending" -H 'content-type: application/json' \
      -d "{\"token\":\"$TOKEN\",\"started\":\"$START\",\"ok\":$OK,\"seconds\":$SECS}" > /dev/null || echo "could not report the pass"
    if [ "$OK" = false ]; then
      FAILED_STEP="pass at $START" node worker/report-failure.mjs || true
      # Don't hammer the photo store after a failure: wait 10 minutes before trying again.
      sleep 600
      continue
    fi
  fi
  sleep "${POLL_SECONDS:-20}"
done
echo "watcher finished"
