#!/bin/bash
set -e

# Načti .env soubor pokud existuje v /app/.env
if [ -f "/app/.env" ]; then
    set -a
    source "/app/.env"
    set +a
fi

if [ -n "$ZAHRNUTE_PLUGINY" ] && [ -n "$VYRAZENE_PLUGINY" ]; then
    echo "❌ Chyba v konfiguraci: Může být nastaveno pouze ZAHRNUTE_PLUGINY nebo VYRAZENE_PLUGINY, nikoliv obojí!"
    exit 1
fi

normalize_plugin_name() {
    echo "$1" | tr '[:upper:]' '[:lower:]' | sed 's/í/i/g; s/š/s/g; s/_/-/g' | xargs
}

should_include_plugin() {
    local name="$1"
    local norm_name
    norm_name=$(normalize_plugin_name "$name")

    if [ -n "$ZAHRNUTE_PLUGINY" ]; then
        IFS=',' read -ra ADDR <<< "$ZAHRNUTE_PLUGINY"
        for p_item in "${ADDR[@]}"; do
            local clean_item
            clean_item=$(normalize_plugin_name "$p_item")
            if [ "$clean_item" = "$norm_name" ] || [ "$clean_item" = "${norm_name//-/}" ] || [ "${clean_item//-/}" = "$norm_name" ]; then
                return 0
            fi
        done
        return 1
    elif [ -n "$VYRAZENE_PLUGINY" ]; then
        IFS=',' read -ra ADDR <<< "$VYRAZENE_PLUGINY"
        for p_item in "${ADDR[@]}"; do
            local clean_item
            clean_item=$(normalize_plugin_name "$p_item")
            if [ "$clean_item" = "$norm_name" ] || [ "$clean_item" = "${norm_name//-/}" ] || [ "${clean_item//-/}" = "$norm_name" ]; then
                return 1
            fi
        done
        return 0
    else
        return 0
    fi
}

PLUGINS_DIR="/app/pluginy"
ALL_PLUGINS_DIR="/app/all_plugins"

mkdir -p "$PLUGINS_DIR"

# Pokud existuje předpřipravený zásobník všech pluginů, aplikuj filtr
if [ -d "$ALL_PLUGINS_DIR" ]; then
    echo "📦 Filtruji a připravuji pluginy pro server..."
    rm -rf "${PLUGINS_DIR:?}"/*

    for item in "$ALL_PLUGINS_DIR"/*; do
        if [ -e "$item" ]; then
            base_name=$(basename "$item")
            plugin_key="${base_name%.jar}"

            if should_include_plugin "$plugin_key"; then
                cp -r "$ALL_PLUGINS_DIR/$base_name" "$PLUGINS_DIR/"
                echo "   -> Aktivován plugin: $base_name"
            else
                echo "   -> Vyřazen plugin: $base_name"
            fi
        fi
    done
fi

export SERVER_PORT=${SERVER_PORT:-8080}
export ADMIN_PASSWORD=${ADMIN_PASSWORD:-heslo123}

echo "🎮 Spouštím Bang server na portu $SERVER_PORT..."
exec java --enable-native-access=ALL-UNNAMED -jar server.jar
