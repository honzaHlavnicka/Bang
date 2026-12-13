package cz.honzaa.bang.sdk.konfigurace;

import cz.honzaa.bang.sdk.JsonUtils;
import cz.honzaa.bang.sdk.PovolenePluginu;

import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

/**
 * Kontejner pro konkrétní nastavené hodnoty konfigurace dané hry.
 */
@PovolenePluginu
public class HerniKonfigurace {

    private final Map<String, Object> hodnoty = new HashMap<>();

    public HerniKonfigurace() {
    }

    public HerniKonfigurace(Map<String, Object> vychoziHodnoty) {
        if (vychoziHodnoty != null) {
            this.hodnoty.putAll(vychoziHodnoty);
        }
    }

    public synchronized void set(String klic, Object hodnota) {
        if (klic != null) {
            hodnoty.put(klic, hodnota);
        }
    }

    @PovolenePluginu
    public synchronized Object get(String klic) {
        return hodnoty.get(klic);
    }

    @PovolenePluginu
    public synchronized boolean has(String klic) {
        return hodnoty.containsKey(klic);
    }

    @PovolenePluginu
    public synchronized boolean getBoolean(String klic, boolean defaultVal) {
        Object val = hodnoty.get(klic);
        if (val instanceof Boolean) {
            return (Boolean) val;
        }
        if (val instanceof String) {
            return Boolean.parseBoolean((String) val);
        }
        return defaultVal;
    }

    @PovolenePluginu
    public synchronized String getString(String klic, String defaultVal) {
        Object val = hodnoty.get(klic);
        if (val != null) {
            return val.toString();
        }
        return defaultVal;
    }

    @PovolenePluginu
    public synchronized int getInt(String klic, int defaultVal) {
        Object val = hodnoty.get(klic);
        if (val instanceof Number) {
            return ((Number) val).intValue();
        }
        if (val instanceof String) {
            try {
                return Integer.parseInt((String) val);
            } catch (NumberFormatException ignored) {
            }
        }
        return defaultVal;
    }

    @PovolenePluginu
    public synchronized double getDouble(String klic, double defaultVal) {
        Object val = hodnoty.get(klic);
        if (val instanceof Number) {
            return ((Number) val).doubleValue();
        }
        if (val instanceof String) {
            try {
                return Double.parseDouble((String) val);
            } catch (NumberFormatException ignored) {
            }
        }
        return defaultVal;
    }

    @PovolenePluginu
    public synchronized Map<String, Object> getKopieHodnot() {
        return Collections.unmodifiableMap(new HashMap<>(hodnoty));
    }

    @PovolenePluginu
    public synchronized String toJSON() {
        StringBuilder sb = new StringBuilder("{");
        boolean first = true;
        for (Map.Entry<String, Object> entry : hodnoty.entrySet()) {
            if (!first) sb.append(",");
            first = false;
            sb.append("\"").append(JsonUtils.escapeJson(entry.getKey())).append("\":");
            Object val = entry.getValue();
            if (val == null) {
                sb.append("null");
            } else if (val instanceof Boolean) {
                sb.append(((Boolean) val) ? "true" : "false");
            } else if (val instanceof Number) {
                sb.append(val);
            } else {
                sb.append("\"").append(JsonUtils.escapeJson(val.toString())).append("\"");
            }
        }
        sb.append("}");
        return sb.toString();
    }
}
