package cz.honzaa.bang.sdk.konfigurace;

import cz.honzaa.bang.sdk.JsonUtils;
import cz.honzaa.bang.sdk.PovolenePluginu;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Jednotlivé konfigurační pole (volba) definované pluginem.
 */
@PovolenePluginu
public class KonfiguracniPolozka {

    @PovolenePluginu
    public static class Moznost {
        private final String hodnota;
        private final String nazev;

        public Moznost(String hodnota, String nazev) {
            this.hodnota = hodnota;
            this.nazev = nazev;
        }

        public String getHodnota() {
            return hodnota;
        }

        public String getNazev() {
            return nazev;
        }

        public String toJSON() {
            return "{\"hodnota\":\"" + JsonUtils.escapeJson(hodnota) + "\",\"nazev\":\"" + JsonUtils.escapeJson(nazev) + "\"}";
        }
    }

    private final String id;
    private final TypKonfiguracnihoPole typ;
    private final String nazev;
    private String popis = "";
    private Object vychoziHodnota;
    private final List<Moznost> moznosti = new ArrayList<>();
    private Double min;
    private Double max;
    private Double krok;
    private String jednotka;

    public KonfiguracniPolozka(String id, TypKonfiguracnihoPole typ, String nazev) {
        if (id == null || id.trim().isEmpty()) {
            throw new IllegalArgumentException("ID konfigurační položky nesmí být prázdné");
        }
        this.id = id;
        this.typ = typ;
        this.nazev = nazev != null ? nazev : id;
    }

    public static KonfiguracniPolozka bool(String id, String nazev) {
        KonfiguracniPolozka p = new KonfiguracniPolozka(id, TypKonfiguracnihoPole.BOOLEAN, nazev);
        p.vychoziHodnota = Boolean.FALSE;
        return p;
    }

    public static KonfiguracniPolozka vyber(String id, String nazev) {
        return new KonfiguracniPolozka(id, TypKonfiguracnihoPole.SELECT, nazev);
    }

    public static KonfiguracniPolozka cislo(String id, String nazev) {
        KonfiguracniPolozka p = new KonfiguracniPolozka(id, TypKonfiguracnihoPole.NUMBER, nazev);
        p.vychoziHodnota = 0;
        return p;
    }

    public static KonfiguracniPolozka text(String id, String nazev) {
        KonfiguracniPolozka p = new KonfiguracniPolozka(id, TypKonfiguracnihoPole.TEXT, nazev);
        p.vychoziHodnota = "";
        return p;
    }

    public static KonfiguracniPolozka viceVyber(String id, String nazev) {
        KonfiguracniPolozka p = new KonfiguracniPolozka(id, TypKonfiguracnihoPole.MULTI_SELECT, nazev);
        p.vychoziHodnota = new ArrayList<String>();
        return p;
    }

    public KonfiguracniPolozka popis(String popis) {
        this.popis = popis != null ? popis : "";
        return this;
    }

    public KonfiguracniPolozka vychozi(Object vychoziHodnota) {
        this.vychoziHodnota = vychoziHodnota;
        return this;
    }

    public KonfiguracniPolozka moznost(String hodnota, String nazev) {
        this.moznosti.add(new Moznost(hodnota, nazev));
        if (this.vychoziHodnota == null && !this.moznosti.isEmpty()) {
            this.vychoziHodnota = hodnota;
        }
        return this;
    }

    public KonfiguracniPolozka rozsah(double min, double max, double krok) {
        this.min = min;
        this.max = max;
        this.krok = krok;
        return this;
    }

    public KonfiguracniPolozka jednotka(String jednotka) {
        this.jednotka = jednotka;
        return this;
    }

    public String getId() {
        return id;
    }

    public TypKonfiguracnihoPole getTyp() {
        return typ;
    }

    public String getNazev() {
        return nazev;
    }

    public String getPopis() {
        return popis;
    }

    public Object getVychoziHodnota() {
        return vychoziHodnota;
    }

    public List<Moznost> getMoznosti() {
        return Collections.unmodifiableList(moznosti);
    }

    public Double getMin() {
        return min;
    }

    public Double getMax() {
        return max;
    }

    public Double getKrok() {
        return krok;
    }

    public String getJednotka() {
        return jednotka;
    }

    public boolean validuj(Object hodnota) {
        if (hodnota == null) {
            return false;
        }
        switch (typ) {
            case BOOLEAN:
                return hodnota instanceof Boolean;
            case SELECT:
                if (!(hodnota instanceof String)) return false;
                for (Moznost m : moznosti) {
                    if (m.getHodnota().equals(hodnota)) {
                        return true;
                    }
                }
                return false;
            case NUMBER:
                if (!(hodnota instanceof Number)) return false;
                double val = ((Number) hodnota).doubleValue();
                if (min != null && val < min) return false;
                if (max != null && val > max) return false;
                return true;
            case TEXT:
                return hodnota instanceof String;
            case MULTI_SELECT:
                return hodnota instanceof List;
            default:
                return true;
        }
    }

    public String toJSON(Object aktualniHodnota) {
        Object val = aktualniHodnota != null ? aktualniHodnota : vychoziHodnota;

        StringBuilder sb = new StringBuilder();
        sb.append("{");
        sb.append("\"id\":\"").append(JsonUtils.escapeJson(id)).append("\",");
        sb.append("\"typ\":\"").append(typ.name()).append("\",");
        sb.append("\"nazev\":\"").append(JsonUtils.escapeJson(nazev)).append("\",");
        sb.append("\"popis\":\"").append(JsonUtils.escapeJson(popis)).append("\",");

        // Hodnota a výchozí hodnota (podpora krátkých i dlouhých názvů pro plnou kompatibilitu)
        sb.append("\"vychozi\":").append(formatValueJson(vychoziHodnota)).append(",");
        sb.append("\"hodnota\":").append(formatValueJson(val)).append(",");
        sb.append("\"vychoziHodnota\":").append(formatValueJson(vychoziHodnota)).append(",");
        sb.append("\"aktualniHodnota\":").append(formatValueJson(val));

        if (!moznosti.isEmpty()) {
            sb.append(",\"moznosti\":[");
            for (int i = 0; i < moznosti.size(); i++) {
                if (i > 0) sb.append(",");
                sb.append(moznosti.get(i).toJSON());
            }
            sb.append("]");
        }

        if (min != null) sb.append(",\"min\":").append(min);
        if (max != null) sb.append(",\"max\":").append(max);
        if (krok != null) sb.append(",\"krok\":").append(krok);
        if (jednotka != null) sb.append(",\"jednotka\":\"").append(JsonUtils.escapeJson(jednotka)).append("\"");

        sb.append("}");
        return sb.toString();
    }

    private String formatValueJson(Object value) {
        if (value == null) {
            return "null";
        }
        if (value instanceof Boolean) {
            return ((Boolean) value) ? "true" : "false";
        }
        if (value instanceof Number) {
            return value.toString();
        }
        if (value instanceof List) {
            List<?> list = (List<?>) value;
            StringBuilder sb = new StringBuilder("[");
            for (int i = 0; i < list.size(); i++) {
                if (i > 0) sb.append(",");
                sb.append(formatValueJson(list.get(i)));
            }
            sb.append("]");
            return sb.toString();
        }
        return "\"" + JsonUtils.escapeJson(value.toString()) + "\"";
    }
}
