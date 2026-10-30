package cz.honzaa.bang.sdk.konfigurace;

import cz.honzaa.bang.sdk.JsonUtils;
import cz.honzaa.bang.sdk.PovolenePluginu;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Sekce sdružující související konfigurační položky.
 */
@PovolenePluginu
public class KonfiguracniSekce {

    private final String id;
    private final String nazev;
    private final List<KonfiguracniPolozka> polozky = new ArrayList<>();

    public KonfiguracniSekce(String id, String nazev) {
        if (id == null || id.trim().isEmpty()) {
            throw new IllegalArgumentException("ID sekce nesmí být prázdné");
        }
        this.id = id;
        this.nazev = nazev != null ? nazev : id;
    }

    public KonfiguracniSekce polozka(KonfiguracniPolozka polozka) {
        if (polozka != null) {
            this.polozky.add(polozka);
        }
        return this;
    }

    public String getId() {
        return id;
    }

    public String getNazev() {
        return nazev;
    }

    public List<KonfiguracniPolozka> getPolozky() {
        return Collections.unmodifiableList(polozky);
    }

    public String toJSON(HerniKonfigurace konfigurace) {
        StringBuilder sb = new StringBuilder();
        sb.append("{");
        sb.append("\"id\":\"").append(JsonUtils.escapeJson(id)).append("\",");
        sb.append("\"nazev\":\"").append(JsonUtils.escapeJson(nazev)).append("\",");
        sb.append("\"polozky\":[");

        for (int i = 0; i < polozky.size(); i++) {
            if (i > 0) sb.append(",");
            KonfiguracniPolozka p = polozky.get(i);
            Object val = konfigurace != null ? konfigurace.get(p.getId()) : p.getVychoziHodnota();
            sb.append(p.toJSON(val));
        }

        sb.append("]}");
        return sb.toString();
    }
}
