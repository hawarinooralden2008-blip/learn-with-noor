#!/usr/bin/env bash
# Push the built site to GitHub Pages. Usage: deploy-gh.sh <token> <username>
set -uo pipefail
TOK="$1"; REPO=learn-with-noor
USER=$(curl -s -H "Authorization: Bearer $TOK" -H "Accept: application/vnd.github+json" https://api.github.com/user | python3 -c "import sys,json;d=json.load(sys.stdin);print(d.get('login',''))")
if [ -z "$USER" ]; then echo "token rejected by GET /user"; exit 1; fi
echo "account: $USER"
rm -rf /tmp/ghpush && mkdir -p /tmp/ghpush && cp -r /downloads/learnnoor/dist/. /tmp/ghpush/
cd /tmp/ghpush || exit 1
git init -q -b main
git config user.email "site@learn-with-noor.local"
git config user.name "Learn with Noor"
git add -A
git commit -qm "Learn with Noor" >/dev/null 2>&1
code=$(curl -s -o /tmp/repo.json -w "%{http_code}" -X POST https://api.github.com/user/repos \
  -H "Authorization: Bearer $TOK" -H "Accept: application/vnd.github+json" \
  -d "{\"name\":\"$REPO\",\"private\":false,\"auto_init\":false}")
echo "create repo: $code $(python3 -c "import json;d=json.load(open('/tmp/repo.json'));print(d.get('full_name') or d.get('message'))" 2>/dev/null)"
git remote add origin "https://x-access-token:$TOK@github.com/$USER/$REPO.git"
if git push -q -f -u origin main 2>/tmp/push.err; then echo "push: ok"; else echo "push: FAILED"; sed 's/x-access-token:[^@]*@/x-access-token:***@/' /tmp/push.err | tail -3; fi
code=$(curl -s -o /tmp/pages.json -w "%{http_code}" -X POST "https://api.github.com/repos/$USER/$REPO/pages" \
  -H "Authorization: Bearer $TOK" -H "Accept: application/vnd.github+json" \
  -d '{"source":{"branch":"main","path":"/"}}')
echo "enable pages: $code $(python3 -c "import json;d=json.load(open('/tmp/pages.json'));print(d.get('html_url') or d.get('message'))" 2>/dev/null)"
