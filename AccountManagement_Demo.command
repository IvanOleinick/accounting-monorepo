#!/bin/zsh -f
# Run the portfolio demo with no access to the normal application's settings.
emulate -L zsh
setopt ERR_EXIT NO_UNSET PIPE_FAIL
unsetopt BG_NICE
umask 077
export PATH="/opt/homebrew/bin:/usr/local/bin:/Applications/Docker.app/Contents/Resources/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"
unset DOCKER_HOST DOCKER_CONTEXT DOCKER_TLS_VERIFY DOCKER_CERT_PATH NODE_OPTIONS NODE_PATH
unset MONGO_URI DB_NAME DEMO_MONGO_URI CLIENT_ORIGIN HOST NODE_ENV RENDER RENDER_EXTERNAL_URL VITE_API_URL
root="${0:A:h}"
work=""
api_pid=""
mode="${1:-preview}"
desktop() { command docker --context desktop-linux "$@"; }
fail_demo() { print -ru2 -- "$*"; exit 1; }
stop_demo() {
    local result=$? cid owner
    trap - EXIT
    trap '' INT TERM HUP
    unsetopt ERR_EXIT
    if [[ -n "$api_pid" ]]; then
        kill -TERM "$api_pid" 2>/dev/null
        wait "$api_pid" 2>/dev/null
    fi
    if [[ -n "$work" && -f "$work/mongo.cid" ]]; then
        cid=$(<"$work/mongo.cid")
        owner=$(desktop inspect --type container --format '{{index .Config.Labels "portfolio.demo"}}' "$cid" 2>/dev/null)
        if [[ -n "$owner" && "$owner" == "${work:t}" ]]; then
            desktop rm -f -v "$cid" >/dev/null || print -ru2 -- "Check Docker Desktop for ${work:t}"
        fi
    fi
    [[ -n "$work" && -d "$work" ]] && rm -rf -- "$work"
    exit "$result"
}
trap stop_demo EXIT
trap 'exit 130' INT TERM HUP
[[ "$mode" == preview || "$mode" == --check ]] || fail_demo "Use preview or --check."
command -v node >/dev/null && command -v npm >/dev/null || fail_demo "Install Node.js 22.20+ and npm."
desktop info >/dev/null 2>&1 || fail_demo "Start Docker Desktop and try again."
work=$(mktemp -d /tmp/account-preview.XXXXXXXX)
export PORT=5180
if [[ "$mode" == preview ]] && lsof -n -iTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1; then
    fail_demo "Port $PORT is in use. Close the previous demo before restarting."
fi
print 'Building the demo from locked dependencies in a temporary folder…'
for part in backend frontend; do
    mkdir "$work/$part"
    cp "$root/$part/package.json" "$root/$part/package-lock.json" "$work/$part/"
    cp -R "$root/$part/src" "$work/$part/"
done
cp -R "$root/backend/qa" "$work/backend/"
cp "$root/frontend/"{index.html,tsconfig*.json,vite.config.ts} "$work/frontend/"
cd "$work/frontend"
npm ci --include=dev --no-audit --no-fund --ignore-scripts --prefer-offline
npm run build:demo
cd "$work/backend"
if [[ "$mode" == --check ]]; then
    npm ci --include=dev --no-audit --no-fund --ignore-scripts --prefer-offline
else
    npm ci --omit=dev --no-audit --no-fund --ignore-scripts --prefer-offline
fi
print "Starting temporary MongoDB on the loopback interface (${work:t})…"
desktop run --rm --detach --name "${work:t}" --label "portfolio.demo=${work:t}" \
    --cidfile "$work/mongo.cid" --publish 127.0.0.1::27017 \
    --tmpfs /data/db:rw,nosuid,nodev,size=512m --tmpfs /data/configdb:rw,nosuid,nodev,size=32m \
    mongo:8.0 --wiredTigerCacheSizeGB 0.25 >/dev/null
addr=$(desktop port "$(<"$work/mongo.cid")" 27017/tcp)
[[ "$addr" == 127.0.0.1:<-> ]] || fail_demo 'Expected a local-only MongoDB port.'
export DEMO_MONGO_URI="mongodb://$addr/account_portfolio_demo"
if [[ "$mode" == --check ]]; then
    VERIFY_TTL=true node qa/demo.mjs
    exit 0
fi
node src/demo/server.js &
api_pid=$!
for tick in {1..80}; do
    kill -0 "$api_pid" 2>/dev/null || fail_demo 'Could not start demo.'
    if curl --noproxy '*' -fsS --max-time 2 "http://127.0.0.1:$PORT/health/ready" >/dev/null 2>&1; then
        print "Open http://127.0.0.1:$PORT/ and choose Try demo."
        print 'Use fictional data only. Press Ctrl+C here to stop and remove the temporary database.'
        wait "$api_pid"
        exit 0
    fi
    sleep 0.25
done
fail_demo 'Demo did not become ready.'
