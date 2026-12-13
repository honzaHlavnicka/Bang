package cz.honzaa.bang.javascript;

import cz.honzaa.bang.sdk.konfigurace.KonfiguracniPolozka;
import cz.honzaa.bang.sdk.konfigurace.KonfiguracniSchema;
import cz.honzaa.bang.sdk.konfigurace.KonfiguracniSekce;
import cz.honzaa.bang.sdk.konfigurace.TypKonfiguracnihoPole;
import org.graalvm.polyglot.Value;

import java.util.ArrayList;
import java.util.List;

/**
 * Převádí deklarativní JS objekt nebo Python dict popisující předherní konfiguraci
 * na objekt {@link KonfiguracniSchema}.
 *
 * Příklad v JS i Pythonu:
 * <pre>
 * {
 *   "sekce": [
 *     {
 *       "id": "pravidla",
 *       "nazev": "Pravidla",
 *       "polozky": [
 *         { "id": "CERVENA_ZA_CTYRI", "typ": "BOOLEAN", "nazev": "Červená za 4", "vychozi": true },
 *         { "id": "POCET_KARET", "typ": "NUMBER", "nazev": "Počet karet", "vychozi": 4, "min": 4, "max": 10, "krok": 1 }
 *       ]
 *     }
 *   ]
 * }
 * </pre>
 */
public final class KonfiguraceAdapter {

    private KonfiguraceAdapter() {
    }

    public static KonfiguracniSchema zeHodnoty(Value vstup) {
        if (vstup == null || vstup.isNull()) {
            return null;
        }
        if (vstup.isHostObject() && vstup.asHostObject() instanceof KonfiguracniSchema hotoveSchema) {
            return hotoveSchema;
        }

        KonfiguracniSchema schema = new KonfiguracniSchema();
        Value sekceVal = HodnotaAdapter.ziskejClena(vstup, "sekce");
        List<Value> seznamSekci;
        if (sekceVal != null && !sekceVal.isNull()) {
            seznamSekci = HodnotaAdapter.jakoSeznam(sekceVal);
        } else if (vstup.hasArrayElements()) {
            seznamSekci = HodnotaAdapter.jakoSeznam(vstup);
        } else {
            return null;
        }

        for (Value sekceObj : seznamSekci) {
            if (sekceObj == null || sekceObj.isNull()) {
                continue;
            }
            String id = HodnotaAdapter.jakoString(HodnotaAdapter.ziskejClena(sekceObj, "id"), null);
            String nazev = HodnotaAdapter.jakoString(HodnotaAdapter.ziskejClena(sekceObj, "nazev"), id);
            if (id == null || id.trim().isEmpty()) {
                continue;
            }

            KonfiguracniSekce sekce = new KonfiguracniSekce(id, nazev);
            Value polozkyVal = HodnotaAdapter.ziskejClena(sekceObj, "polozky");
            for (Value polozkaObj : HodnotaAdapter.jakoSeznam(polozkyVal)) {
                KonfiguracniPolozka polozka = vytvorPolozku(polozkaObj);
                if (polozka != null) {
                    sekce.polozka(polozka);
                }
            }
            schema.pridejSekci(sekce);
        }

        return schema;
    }

    private static KonfiguracniPolozka vytvorPolozku(Value obj) {
        if (obj == null || obj.isNull()) {
            return null;
        }
        if (obj.isHostObject() && obj.asHostObject() instanceof KonfiguracniPolozka hotova) {
            return hotova;
        }

        String id = HodnotaAdapter.jakoString(HodnotaAdapter.ziskejClena(obj, "id"), null);
        if (id == null || id.trim().isEmpty()) {
            return null;
        }
        String nazev = HodnotaAdapter.jakoString(HodnotaAdapter.ziskejClena(obj, "nazev"), id);
        TypKonfiguracnihoPole typ = urciTyp(HodnotaAdapter.ziskejClena(obj, "typ"));

        KonfiguracniPolozka polozka = switch (typ) {
            case BOOLEAN -> KonfiguracniPolozka.bool(id, nazev);
            case SELECT -> KonfiguracniPolozka.vyber(id, nazev);
            case NUMBER -> KonfiguracniPolozka.cislo(id, nazev);
            case MULTI_SELECT -> KonfiguracniPolozka.viceVyber(id, nazev);
            case TEXT -> KonfiguracniPolozka.text(id, nazev);
        };

        Value popisVal = HodnotaAdapter.ziskejClena(obj, "popis");
        if (popisVal != null && !popisVal.isNull()) {
            polozka.popis(HodnotaAdapter.jakoString(popisVal, ""));
        }

        Value moznostiVal = HodnotaAdapter.ziskejClena(obj, "moznosti");
        if (moznostiVal != null && !moznostiVal.isNull()) {
            for (Value m : HodnotaAdapter.jakoSeznam(moznostiVal)) {
                if (m == null || m.isNull()) continue;
                if (m.isString()) {
                    String s = m.asString();
                    polozka.moznost(s, s);
                } else {
                    String hodnota = HodnotaAdapter.jakoString(HodnotaAdapter.ziskejClena(m, "hodnota", "id", "value"), null);
                    String popisek = HodnotaAdapter.jakoString(HodnotaAdapter.ziskejClena(m, "nazev", "label"), hodnota);
                    if (hodnota != null) {
                        polozka.moznost(hodnota, popisek);
                    }
                }
            }
        }

        Value vychoziVal = HodnotaAdapter.ziskejClena(obj, "vychozi", "vychoziHodnota", "default");
        if (vychoziVal != null && !vychoziVal.isNull()) {
            polozka.vychozi(prevedVychoziHodnotu(typ, vychoziVal));
        }

        Value minVal = HodnotaAdapter.ziskejClena(obj, "min");
        Value maxVal = HodnotaAdapter.ziskejClena(obj, "max");
        Value krokVal = HodnotaAdapter.ziskejClena(obj, "krok", "step");
        if (minVal != null && maxVal != null && minVal.isNumber() && maxVal.isNumber()) {
            double krok = (krokVal != null && krokVal.isNumber()) ? krokVal.asDouble() : 1.0;
            polozka.rozsah(minVal.asDouble(), maxVal.asDouble(), krok);
        }

        Value jednotkaVal = HodnotaAdapter.ziskejClena(obj, "jednotka", "unit");
        if (jednotkaVal != null && !jednotkaVal.isNull()) {
            polozka.jednotka(HodnotaAdapter.jakoString(jednotkaVal, null));
        }

        return polozka;
    }

    private static TypKonfiguracnihoPole urciTyp(Value typVal) {
        if (typVal == null || typVal.isNull()) {
            return TypKonfiguracnihoPole.TEXT;
        }
        if (typVal.isHostObject() && typVal.asHostObject() instanceof TypKonfiguracnihoPole enumTyp) {
            return enumTyp;
        }
        String text = HodnotaAdapter.jakoString(typVal, "TEXT").trim().toUpperCase();
        return switch (text) {
            case "BOOL", "BOOLEAN" -> TypKonfiguracnihoPole.BOOLEAN;
            case "SELECT", "VYBER" -> TypKonfiguracnihoPole.SELECT;
            case "NUMBER", "INT", "FLOAT", "CISLO" -> TypKonfiguracnihoPole.NUMBER;
            case "MULTI_SELECT", "MULTISELECT", "VICE_VYBER" -> TypKonfiguracnihoPole.MULTI_SELECT;
            default -> TypKonfiguracnihoPole.TEXT;
        };
    }

    private static Object prevedVychoziHodnotu(TypKonfiguracnihoPole typ, Value val) {
        return switch (typ) {
            case BOOLEAN -> HodnotaAdapter.jakoBoolean(val, false);
            case NUMBER -> {
                if (val.fitsInInt()) yield val.asInt();
                if (val.fitsInDouble()) yield val.asDouble();
                yield 0;
            }
            case MULTI_SELECT -> {
                List<String> list = new ArrayList<>();
                for (Value el : HodnotaAdapter.jakoSeznam(val)) {
                    list.add(HodnotaAdapter.jakoString(el, ""));
                }
                yield list;
            }
            case SELECT, TEXT -> HodnotaAdapter.jakoString(val, "");
        };
    }
}
