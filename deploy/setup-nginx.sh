#!/usr/bin/env bash
#
# Generate + install the host-nginx reverse-proxy site for this app, driven by
# .env so it reproduces for any domain. Run once on the server (needs sudo for
# the nginx dirs):
#
#   ./deploy/setup-nginx.sh
#
# It derives the domain from AUTH_URL and proxies HTTPS → 127.0.0.1:<APP_PORT>.
# Configure (all optional except a real AUTH_URL) in .env:
#   AUTH_URL=https://schedule.yourclub.com   # required — domain comes from here
#   SSL_CERT_PATH=/etc/ssl/yourclub/origin.pem      # your TLS/Cloudflare-origin cert
#   SSL_KEY_PATH=/etc/ssl/yourclub/origin.key       # its private key
#   APP_PORT=3000                                    # host port the app binds to
#   NGINX_SITE_NAME=tournament-scheduler            # config filename
#
set -euo pipefail
cd "$(dirname "$0")/.."

[ -f .env ] || { echo "ERROR: .env not found (run ./deploy/deploy.sh first)." >&2; exit 1; }
set -a; . ./.env; set +a

# Domain ← AUTH_URL (strip scheme + any path/port).
DOMAIN="$(printf '%s' "${AUTH_URL:-}" | sed -E 's#^[a-z]+://##; s#[:/].*$##')"
[ -n "$DOMAIN" ] || { echo "ERROR: set AUTH_URL=https://your-domain in .env first." >&2; exit 1; }

PORT="${APP_PORT:-3000}"
SITE="${NGINX_SITE_NAME:-tournament-scheduler}"
CERT="${SSL_CERT_PATH:-/etc/ssl/${DOMAIN}/fullchain.pem}"
KEY="${SSL_KEY_PATH:-/etc/ssl/${DOMAIN}/privkey.pem}"

# Where this distro keeps vhosts: Debian/Ubuntu use sites-available + a symlink;
# others (RHEL/Alpine) use conf.d directly.
if [ -d /etc/nginx/sites-available ]; then
  AVAIL="/etc/nginx/sites-available/${SITE}"
  ENABLED="/etc/nginx/sites-enabled/${SITE}"
else
  AVAIL="/etc/nginx/conf.d/${SITE}.conf"
  ENABLED=""
fi

echo "==> Domain:     ${DOMAIN}"
echo "==> Proxy to:   127.0.0.1:${PORT}"
echo "==> Cert / key: ${CERT}"
echo "                ${KEY}"
echo "==> Writing:    ${AVAIL}"

[ -f "$CERT" ] || echo "    WARNING: cert not found at ${CERT} — nginx -t will fail until it exists."
[ -f "$KEY" ]  || echo "    WARNING: key not found at ${KEY} — set SSL_CERT_PATH/SSL_KEY_PATH in .env."

conf="$(cat <<NGINX
# Managed by deploy/setup-nginx.sh — regenerated from .env. Edit .env, not this.
server {
    listen 80;
    listen [::]:80;
    server_name ${DOMAIN};
    location / { return 301 https://\$host\$request_uri; }
}

server {
    # `listen ... http2` works across nginx versions (the separate `http2 on;`
    # directive only exists in nginx ≥ 1.25.1).
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name ${DOMAIN};

    ssl_certificate     ${CERT};
    ssl_certificate_key ${KEY};

    # Logo uploads go through a Server Action (the app caps at 8 MB).
    client_max_body_size 10m;

    location / {
        proxy_pass http://127.0.0.1:${PORT};
        proxy_http_version 1.1;
        proxy_set_header Host              \$host;
        proxy_set_header X-Real-IP         \$remote_addr;
        proxy_set_header X-Forwarded-For   \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header Upgrade           \$http_upgrade;
        proxy_set_header Connection        "upgrade";
        proxy_read_timeout 60s;
    }
}
NGINX
)"

printf '%s\n' "$conf" | sudo tee "$AVAIL" > /dev/null
[ -n "$ENABLED" ] && sudo ln -sf "$AVAIL" "$ENABLED"

echo "==> Testing nginx config"
sudo nginx -t
echo "==> Reloading nginx"
sudo systemctl reload nginx 2>/dev/null || sudo nginx -s reload
echo "==> Done. ${DOMAIN} → 127.0.0.1:${PORT}"
