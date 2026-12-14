package cz.honzaa.bang.javascript;

import org.graalvm.polyglot.PolyglotException;
import org.graalvm.polyglot.Value;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * Univerzální adaptér pro práci s objekty z JavaScriptu i Pythonu.
 * Podporuje JS objekty, instance Python tříd i Python slovníky (dict),
 * automaticky řeší camelCase i snake_case pojmenování a rozdílnou aritu funkcí v Pythonu.
 */
public final class HodnotaAdapter {

    private HodnotaAdapter() {
    }

    /**
     * Převede camelCase název (např. "getKartyDoBalicku") na snake_case ("get_karty_do_balicku").
     */
    public static String camelNaSnake(String camel) {
        if (camel == null || camel.isEmpty()) {
            return camel;
        }
        StringBuilder sb = new StringBuilder(camel.length() + 4);
        for (int i = 0; i < camel.length(); i++) {
            char c = camel.charAt(i);
            if (Character.isUpperCase(c)) {
                if (i > 0 && sb.charAt(sb.length() - 1) != '_') {
                    // Ošetření zkratek typu UIPrvek / uiButtonClicked
                    boolean predchoziMale = Character.isLowerCase(camel.charAt(i - 1)) || Character.isDigit(camel.charAt(i - 1));
                    boolean dalsiMale = (i + 1 < camel.length()) && Character.isLowerCase(camel.charAt(i + 1));
                    if (predchoziMale || dalsiMale) {
                        sb.append('_');
                    }
                }
                sb.append(Character.toLowerCase(c));
            } else {
                sb.append(c);
            }
        }
        return sb.toString();
    }

    private static List<String> rozsireneNazvy(String... nazvy) {
        Set<String> vysledek = new LinkedHashSet<>();
        for (String n : nazvy) {
            if (n != null && !n.isEmpty()) {
                vysledek.add(n);
                String snake = camelNaSnake(n);
                if (!snake.equals(n)) {
                    vysledek.add(snake);
                }
            }
        }
        return new ArrayList<>(vysledek);
    }

    /**
     * Zjistí, zda objekt (JS objekt, Python instance nebo Python dict) obsahuje některý ze zadaných klíčů.
     */
    public static boolean maClena(Value obj, String... nazvy) {
        if (obj == null || obj.isNull()) {
            return false;
        }
        for (String nazev : rozsireneNazvy(nazvy)) {
            if (obj.hasMember(nazev)) {
                Value val = obj.getMember(nazev);
                if (val != null && !val.isNull()) {
                    return true;
                }
            }
            if (obj.hasHashEntries() && obj.hasHashEntry(nazev)) {
                Value val = obj.getHashValue(nazev);
                if (val != null && !val.isNull()) {
                    return true;
                }
            }
        }
        return false;
    }

    /**
     * Vrátí hodnotu prvního nalezeného člena (nebo null, pokud neexistuje).
     */
    public static Value ziskejClena(Value obj, String... nazvy) {
        if (obj == null || obj.isNull()) {
            return null;
        }
        for (String nazev : rozsireneNazvy(nazvy)) {
            if (obj.hasMember(nazev)) {
                Value val = obj.getMember(nazev);
                if (val != null && !val.isNull()) {
                    return val;
                }
            }
            if (obj.hasHashEntries() && obj.hasHashEntry(nazev)) {
                Value val = obj.getHashValue(nazev);
                if (val != null && !val.isNull()) {
                    return val;
                }
            }
        }
        return null;
    }

    /**
     * Zavolá metodu (nebo přečte hodnotu vlastnosti) na JS/Python objektu či Python dictu.
     * Pokud jde o Python funkci s menším počtem parametrů (např. def get_karty_do_balicku():),
     * automaticky se pokusí zavolat ji bez nadbytečných koncových argumentů.
     */
    public static Value vyvolej(Value obj, String[] nazvy, Object... args) {
        if (obj == null || obj.isNull()) {
            return null;
        }
        for (String nazev : rozsireneNazvy(nazvy)) {
            // 1. Standardní člen objektu (JS objekt nebo Python instance)
            if (obj.hasMember(nazev)) {
                Value clen = obj.getMember(nazev);
                if (clen == null || clen.isNull()) {
                    continue;
                }
                if (obj.canInvokeMember(nazev)) {
                    return vyvolejSPodporouArity(
                            poleArgs -> obj.invokeMember(nazev, poleArgs),
                            args
                    );
                }
                if (clen.canExecute()) {
                    return vyvolejSPodporouArity(clen::execute, args);
                }
                // Obyčejná vlastnost (např. jmeno: "Eso" nebo podporujeBoty: true)
                return clen;
            }
            // 2. Python dict (hasHashEntries)
            if (obj.hasHashEntries() && obj.hasHashEntry(nazev)) {
                Value clen = obj.getHashValue(nazev);
                if (clen == null || clen.isNull()) {
                    continue;
                }
                if (clen.canExecute()) {
                    return vyvolejSPodporouArity(clen::execute, args);
                }
                return clen;
            }
        }
        return null;
    }

    /**
     * Zavolá samostatnou funkci (callback) s tolerancí pro menší počet parametrů v Pythonu.
     */
    public static Value spustFunkci(Value funkce, Object... args) {
        if (funkce == null || funkce.isNull() || !funkce.canExecute()) {
            return null;
        }
        return vyvolejSPodporouArity(funkce::execute, args);
    }

    @FunctionalInterface
    private interface Volac {
        Value zavolej(Object[] args);
    }

    private static Value vyvolejSPodporouArity(Volac volac, Object[] args) {
        try {
            return volac.zavolej(args);
        } catch (PolyglotException e) {
            // V Pythonu způsobí předání více parametrů, než funkce přijímá, TypeError.
            // Pokud voláme s volitelnými argumenty (např. hra/karta), zkusíme postupně zkrátit.
            if (args.length > 0 && jeChybaPoctuArgumentuPythonu(e)) {
                for (int delka = args.length - 1; delka >= 0; delka--) {
                    Object[] zkracene = Arrays.copyOf(args, delka);
                    try {
                        return volac.zavolej(zkracene);
                    } catch (PolyglotException retryEx) {
                        if (!jeChybaPoctuArgumentuPythonu(retryEx) || delka == 0) {
                            throw retryEx;
                        }
                    }
                }
            }
            throw e;
        }
    }

    private static boolean jeChybaPoctuArgumentuPythonu(PolyglotException e) {
        if (e.isHostException() || e.isResourceExhausted() || e.isCancelled() || e.isInterrupted()) {
            return false;
        }
        String msg = e.getMessage();
        if (msg == null) {
            return false;
        }
        return msg.contains("positional argument") && msg.contains("were given");
    }

    // --- Bezpečné typové konverze ---

    public static boolean jakoBoolean(Value v, boolean vychozi) {
        if (v == null || v.isNull()) {
            return vychozi;
        }
        if (v.isBoolean()) {
            return v.asBoolean();
        }
        if (v.isNumber()) {
            return v.asDouble() != 0.0;
        }
        return vychozi;
    }

    public static String jakoString(Value v, String vychozi) {
        if (v == null || v.isNull()) {
            return vychozi;
        }
        if (v.isString()) {
            return v.asString();
        }
        return v.toString();
    }

    public static int jakoInt(Value v, int vychozi) {
        if (v == null || v.isNull()) {
            return vychozi;
        }
        if (v.fitsInInt()) {
            return v.asInt();
        }
        if (v.isNumber()) {
            return (int) v.asDouble();
        }
        return vychozi;
    }

    public static long jakoLong(Value v, long vychozi) {
        if (v == null || v.isNull()) {
            return vychozi;
        }
        if (v.fitsInLong()) {
            return v.asLong();
        }
        if (v.isNumber()) {
            return (long) v.asDouble();
        }
        return vychozi;
    }

    /**
     * Převede JS pole / Python list / iterovatelný objekt na seznam GraalVM Value prvků.
     */
    public static List<Value> jakoSeznam(Value v) {
        List<Value> vysledek = new ArrayList<>();
        if (v == null || v.isNull()) {
            return vysledek;
        }
        if (v.hasArrayElements()) {
            long velikost = v.getArraySize();
            for (long i = 0; i < velikost; i++) {
                vysledek.add(v.getArrayElement(i));
            }
        } else if (v.hasIterator()) {
            Value it = v.getIterator();
            while (it.hasIteratorNextElement()) {
                vysledek.add(it.getIteratorNextElement());
            }
        }
        return vysledek;
    }
}
