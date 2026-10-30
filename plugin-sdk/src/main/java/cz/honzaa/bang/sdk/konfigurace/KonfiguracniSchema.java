package cz.honzaa.bang.sdk.konfigurace;

import cz.honzaa.bang.sdk.PovolenePluginu;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;

/**
 * Schéma konfigurace hry definované pluginem.
 */
@PovolenePluginu
public class KonfiguracniSchema {

    private final List<KonfiguracniSekce> sekce = new ArrayList<>();
    private final Map<String, KonfiguracniPolozka> polozkyPodleId = new HashMap<>();

    public KonfiguracniSchema() {
    }

    public KonfiguracniSchema pridejSekci(KonfiguracniSekce sekce) {
        if (sekce != null) {
            this.sekce.add(sekce);
            for (KonfiguracniPolozka p : sekce.getPolozky()) {
                this.polozkyPodleId.put(p.getId(), p);
            }
        }
        return this;
    }

    public KonfiguracniSchema pridejSekci(String id, String nazev, Consumer<KonfiguracniSekce> builder) {
        KonfiguracniSekce novaSekce = new KonfiguracniSekce(id, nazev);
        if (builder != null) {
            builder.accept(novaSekce);
        }
        return pridejSekci(novaSekce);
    }

    public List<KonfiguracniSekce> getSekce() {
        return Collections.unmodifiableList(sekce);
    }

    public KonfiguracniPolozka getPolozka(String id) {
        return polozkyPodleId.get(id);
    }

    public boolean validuj(String klic, Object hodnota) {
        KonfiguracniPolozka polozka = polozkyPodleId.get(klic);
        if (polozka == null) {
            return false;
        }
        return polozka.validuj(hodnota);
    }

    public HerniKonfigurace vytvorVychoziKonfiguraci() {
        HerniKonfigurace config = new HerniKonfigurace();
        for (KonfiguracniPolozka p : polozkyPodleId.values()) {
            config.set(p.getId(), p.getVychoziHodnota());
        }
        return config;
    }

    public String toJSON(HerniKonfigurace konfigurace) {
        StringBuilder sb = new StringBuilder();
        sb.append("{\"sekce\":[");

        for (int i = 0; i < sekce.size(); i++) {
            if (i > 0) sb.append(",");
            sb.append(sekce.get(i).toJSON(konfigurace));
        }

        sb.append("]}");
        return sb.toString();
    }
}
