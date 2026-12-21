#!/bin/bash
set -e

# Adresář skriptu (kořen projektu)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Výchozí konfigurace cílového VPS (lze přetížit přes .env.deploy)
VPS_USER="honza"
VPS_HOST="127.0.0.1"
VPS_PATH="/opt/bang-web"

# Načtení .env.deploy pokud existuje
if [ -f "$SCRIPT_DIR/.env.deploy" ]; then
    echo "📝 Načítám nastavení z .env.deploy..."
    set -a
    source "$SCRIPT_DIR/.env.deploy"
    set +a
fi

# Ochrana před lokální expanzí tildy (~) na lokální $HOME (např. /home/honza místo vzdáleného home)
if [[ "$VPS_PATH" == "$HOME"* ]]; then
    VPS_PATH="${VPS_PATH#$HOME/}"
elif [[ "$VPS_PATH" == "~/"* ]]; then
    VPS_PATH="${VPS_PATH#~/}"
fi

# Zpracování argumentů (s = pouze server, c = pouze klient/web, sc nebo bez parametru = obojí)
ACTION="sc"
if [ $# -gt 1 ]; then
    echo "❌ Chyba: Příliš mnoho argumentů. Použití: $0 [s|c|sc]"
    exit 1
elif [ $# -eq 1 ]; then
    case "$1" in
        s|c|sc)
            ACTION="$1"
            ;;
        cs)
            ACTION="sc"
            ;;
        *)
            echo "❌ Neplatný parametr: '$1'. Použití: $0 [s|c|sc]"
            exit 1
            ;;
    esac
fi

case "$ACTION" in
    s)
        TARGET_LABEL="pouze server"
        COMPOSE_CMD="docker compose up -d --build server"
        ;;
    c)
        TARGET_LABEL="pouze klient (web + javadoc)"
        COMPOSE_CMD="docker compose up -d --build --no-deps web"
        ;;
    sc)
        TARGET_LABEL="server i klient (web + javadoc)"
        COMPOSE_CMD="docker compose up -d --build --remove-orphans"
        ;;
esac

echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "🚀 Nasazení Bang do Dockeru na VPS: $VPS_USER@$VPS_HOST ($TARGET_LABEL)"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

# 1. Kontrola SSH spojení
echo "🔍 Ověřuji SSH spojení se serverem..."
if ! ssh -o ConnectTimeout=5 -o BatchMode=yes "$VPS_USER@$VPS_HOST" "exit" >/dev/null 2>&1; then
    echo "❌ Chyba: K serveru $VPS_USER@$VPS_HOST se nelze připojit přes SSH."
    echo "   Zkontrolujte IP/doménu v .env.deploy a nastavení SSH klíčů."
    exit 1
fi
echo "✅ SSH spojení navázáno."

# 2. Vytvoření cílového adresáře na VPS
echo "📁 Příprava adresáře $VPS_PATH na VPS..."
ssh "$VPS_USER@$VPS_HOST" "mkdir -p '$VPS_PATH'"

# 3. Synchronizace souborů přes rsync
echo "📦 Synchronizuji zdrojové kódy a Docker konfiguraci..."
rsync -avz --delete \
    --exclude='.git' \
    --exclude='.github' \
    --exclude='.idea' \
    --exclude='.vscode' \
    --exclude='nbproject' \
    --exclude='*.iml' \
    --exclude='node_modules' \
    --exclude='target' \
    --exclude='dist' \
    --exclude='build' \
    --exclude='.vite' \
    --exclude='*.log' \
    --exclude='.env.deploy*' \
    --exclude='docs' \
    --exclude='o-hrach' \
    --exclude='proxy' \
    --exclude='README.md' \
    --exclude='TODO.md' \
    --exclude='LICENSE' \
    --exclude='doprodukce.sh' \
    --exclude='build.sh' \
    --exclude='test.sh' \
    "$SCRIPT_DIR/" "$VPS_USER@$VPS_HOST:$VPS_PATH/"

# 4. Spuštění Docker Compose sestavení a restartu na VPS
echo "🐳 Spouštím sestavení a start Docker kontejnerů na VPS..."
ssh "$VPS_USER@$VPS_HOST" "
    set -e
    cd '$VPS_PATH'
    if ! command -v docker &> /dev/null; then
        echo '❌ Chyba: Docker není na cílovém VPS nainstalován!'
        exit 1
    fi
    $COMPOSE_CMD
    echo '✅ Kontejnery běží:'
    docker compose ps
"

echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "✨ Nasazení na VPS bylo úspěšně dokončeno!"
echo ""
echo "💡 Nezapomeňte mít v Caddyfile na VPS nakonfigurované směrování (přes síť caddy):"
echo "   bang.honzaa.cz {"
echo "       reverse_proxy bang_web:80"
echo "   }"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
