#!/bin/bash
# Builds the website and deploys it, with its share-preview functions, to Azure Static Web Apps.
#   scripts/web/deploy.sh qa|prod        needs `az login`
set -euo pipefail
cd "$(dirname "$0")/../.."
case "${1:-}" in
  qa)   APP=immerzap-ui-qa;   SITE=https://qa.immerzap.com;  API=https://immerzap-qa-api.whiteground-0801026d.uksouth.azurecontainerapps.io; NOINDEX=1 ;;
  prod) APP=immerzap-ui-prod; SITE=https://app.immerzap.com; API=https://api.immerzap.com; NOINDEX= ;;
  *) echo "usage: $0 qa|prod" >&2; exit 1 ;;
esac
OUT="dist-$1"
rm -rf "$OUT"
API_BASE_URL="$API" API_URL="$API" SITE_URL="$SITE" NOINDEX="$NOINDEX" npx expo export --clear --platform web --output-dir "$OUT"
API_URL="$API" SITE_URL="$SITE" NOINDEX="$NOINDEX" node scripts/web/seo.mjs "$OUT"
if [ "$1" = qa ]; then   # a test site must stay out of search results
  python3 - "$OUT/staticwebapp.config.json" <<'PY'
import json, sys
p = sys.argv[1]; c = json.load(open(p))
c["globalHeaders"] = {"X-Robots-Tag": "noindex, nofollow"}
json.dump(c, open(p, "w"), indent=2)
PY
fi
az staticwebapp appsettings set -n "$APP" --setting-names API_URL="$API" SITE_URL="$SITE" >/dev/null
TOKEN=$(az staticwebapp secrets list -n "$APP" --query properties.apiKey -o tsv)
npx --yes @azure/static-web-apps-cli deploy "$OUT" --api-location api --api-language node --api-version 20 --deployment-token "$TOKEN" --env production
echo "Deployed $APP"
