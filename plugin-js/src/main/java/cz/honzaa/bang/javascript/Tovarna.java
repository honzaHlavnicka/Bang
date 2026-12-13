package cz.honzaa.bang.javascript;

import cz.honzaa.bang.sdk.Balicek;
import cz.honzaa.bang.sdk.Hra;
import cz.honzaa.bang.sdk.Karta;
import cz.honzaa.bang.sdk.PovolenePluginu;
import org.graalvm.polyglot.Context;
import org.graalvm.polyglot.Engine;
import org.graalvm.polyglot.EnvironmentAccess;
import org.graalvm.polyglot.HostAccess;
import org.graalvm.polyglot.PolyglotAccess;
import org.graalvm.polyglot.ResourceLimits;
import org.graalvm.polyglot.Value;
import org.graalvm.polyglot.io.IOAccess;

import java.io.InputStream;
import java.io.OutputStream;
import java.lang.reflect.Method;
import java.util.Collection;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Továrna pro vytváření plně izolovaných a bezpečných GraalVM Polyglot kontextů
 * pro JavaScript i Python pluginy z nedůvěryhodných zdrojů.
 * <p>
 * <b>VAROVÁNÍ před povolením veřejného uploadu pluginů:</b> GraalVM Community Edition
 * nepodporuje tvrdý limit alokované paměti (RAM) na jednotlivý kontext ({@code MaxHeapMemory}
 * je pouze v Oracle GraalVM). Útočník může v jedné JVM vyvolat {@code OutOfMemoryError}.
 * Před otevřením uploadu neznámých pluginů je nutné dořešit paměťovou izolaci.
 *
 * @author honza
 */
public class Tovarna {

    /**
     * Limit počtu příkazů na jedno volání (před každým voláním se resetuje přes {@link Context#resetLimits()}).
     * Dostatečně velký pro složitější tahy a inicializaci v JS i Pythonu, ale okamžitě zastaví nekonečné smyčky.
     */
    public static final long VYCHOZI_LIMIT_PRIKAZU = 250_000L;

    private static final Engine SDILENY_ENGINE = Engine.newBuilder()
            .option("engine.WarnInterpreterOnly", "false")
            .build();

    private static final HostAccess MOJE_PRAVIDLA = vytvorPravidla();

    /**
     * Normalizuje název jazyka z manifestu na podporované ID GraalVM ("js" nebo "python").
     * Nepodporované jazyky vrací {@code null}.
     */
    public static String normalizujJazyk(String jazyk) {
        if (jazyk == null) {
            return null;
        }
        return switch (jazyk.trim().toLowerCase()) {
            case "js", "javascript" -> "js";
            case "py", "python" -> "python";
            default -> null;
        };
    }

    private static HostAccess vytvorPravidla() {
        HostAccess.Builder b = HostAccess.newBuilder()
                .allowAccessAnnotatedBy(PovolenePluginu.class)
                .allowAllImplementations(true)
                // Přirozená práce s Java kolekcemi, poli a mapami v JS (for..of, .length, [i]) i Pythonu (for x in, len(), [i])
                .allowListAccess(true)
                .allowIterableAccess(true)
                .allowIteratorAccess(true)
                .allowMapAccess(true)
                .allowArrayAccess(true);

        try {
            // Pouze bezpečné metody kolekcí (NIKDY java.lang.Object metody jako getClass/wait/notify!)
            povolBezpecneMetody(b, Collection.class,
                    "size", "isEmpty", "contains", "add", "remove", "clear", "iterator");
            povolBezpecneMetody(b, List.class,
                    "get", "set", "indexOf", "lastIndexOf", "subList", "size", "isEmpty", "contains", "add", "remove", "clear");
            povolBezpecneMetody(b, Set.class,
                    "size", "isEmpty", "contains", "add", "remove", "clear");
            povolBezpecneMetody(b, Map.class,
                    "get", "put", "remove", "containsKey", "containsValue", "size", "isEmpty", "keySet", "values", "clear");
            povolBezpecneMetody(b, Iterable.class, "iterator");
            povolBezpecneMetody(b, Iterator.class, "hasNext", "next");

            // Enum.name() pro bezpečnou práci s enumy (Chyba, UIPrvek, TypKonfiguracnihoPole)
            b.allowAccess(Enum.class.getMethod("name"));

            // Základní bezpečné metody Object (ZÁMĚRNĚ bez getClass, wait, notify, notifyAll!)
            b.allowAccess(Object.class.getMethod("toString"));
            b.allowAccess(Object.class.getMethod("equals", Object.class));

        } catch (NoSuchMethodException e) {
            throw new RuntimeException("Kritická chyba při nastavování bezpečnosti polyglot sandboxu", e);
        }

        return b.build();
    }

    /**
     * Povolí pouze vyjmenované veřejné metody daného rozhraní a nikdy metody z {@link Object}.
     */
    private static void povolBezpecneMetody(HostAccess.Builder builder, Class<?> clazz, String... povoleneNazvy) {
        Set<String> povolene = Set.of(povoleneNazvy);
        for (Method m : clazz.getMethods()) {
            if (m.getDeclaringClass() != Object.class && povolene.contains(m.getName())) {
                builder.allowAccess(m);
            }
        }
    }

    /**
     * Vytvoří a vrátí plně izolovaný sandbox kontext pro jeden z podporovaných jazyků ("js" nebo "python").
     */
    public static Context vytvorBezpecnyKontext(String... jazyky) {
        if (jazyky == null || jazyky.length == 0) {
            throw new IllegalArgumentException("Musí být zadán alespoň jeden podporovaný jazyk (js nebo python).");
        }
        String prvni = normalizujJazyk(jazyky[0]);
        if (prvni == null) {
            throw new IllegalArgumentException("Nepodporovaný jazyk sandboxu: " + jazyky[0]);
        }
        return vytvorBezpecnyKontext(
                prvni,
                new OmezenyLogStream("plugin", false),
                new OmezenyLogStream("plugin", true),
                VYCHOZI_LIMIT_PRIKAZU
        );
    }

    /**
     * Vytvoří plně izolovaný sandbox kontext s vlastním výstupem a limitem příkazů.
     */
    public static Context vytvorBezpecnyKontext(String surovyJazyk, OutputStream out, OutputStream err, long limitPrikazu) {
        String jazyk = normalizujJazyk(surovyJazyk);
        if (jazyk == null) {
            throw new IllegalArgumentException("Nepodporovaný jazyk sandboxu: " + surovyJazyk);
        }

        Context.Builder builder = Context.newBuilder(jazyk)
                // Přísná nulová práva – žádný disk, síť, vlákna, procesy, nativní kód, env proměnné ani host class lookup
                .allowAllAccess(false)
                .allowHostAccess(MOJE_PRAVIDLA)
                .allowIO(IOAccess.NONE)
                .allowCreateThread(false)
                .allowNativeAccess(false)
                .allowCreateProcess(false)
                .allowEnvironmentAccess(EnvironmentAccess.NONE)
                .allowPolyglotAccess(PolyglotAccess.NONE)
                .allowHostClassLookup(className -> false)
                .allowHostClassLoading(false)
                .allowInnerContextOptions(false)
                .allowValueSharing(false)
                .in(InputStream.nullInputStream())
                .out(out != null ? out : OutputStream.nullOutputStream())
                .err(err != null ? err : OutputStream.nullOutputStream())
                .resourceLimits(ResourceLimits.newBuilder()
                        .statementLimit(Math.max(1_000L, limitPrikazu), null)
                        .build());

        if ("js".equals(jazyk)) {
            builder.engine(SDILENY_ENGINE);
            builder.option("js.ecmascript-version", "2022");
            builder.option("js.console", "true");
        } else if ("python".equals(jazyk)) {
            // GraalPy vyžaduje samostatný Engine pro současně běžící izolované hry (a zároveň tím posiluje izolaci)
            builder.option("engine.WarnInterpreterOnly", "false");
            builder.option("python.PosixModuleBackend", "java");
            builder.option("python.ForceImportSite", "false");
            builder.option("python.DontWriteBytecodeFlag", "true");
            builder.option("python.NoUserSiteFlag", "true");
            builder.option("python.IgnoreEnvironmentFlag", "true");
        }

        return builder.build();
    }

    /**
     * Vrátí instanci {@link Karta}, která deleguje logiku na JS/Python objekt.
     */
    public static Karta vytvorKartuZJs(Hra hra, Balicek<Karta> balicek, Value jsObjekt) {
        return vytvorKartuZJs(hra, balicek, jsObjekt, null, hra);
    }

    /**
     * Vrátí instanci {@link Karta}, která deleguje logiku na JS/Python objekt pod ochranou {@link PolyglotSandbox}.
     */
    public static Karta vytvorKartuZJs(Hra hra, Balicek<Karta> balicek, Value jsObjekt, PolyglotSandbox sandbox, Hra polyglotHra) {
        boolean maOdehrat = HodnotaAdapter.maClena(jsObjekt, "odehrat");
        boolean maVylozit = HodnotaAdapter.maClena(jsObjekt, "vylozit");

        if (maOdehrat && maVylozit) {
            return new PolyglotHybridniKarta(hra, balicek, jsObjekt, sandbox, polyglotHra);
        } else if (maOdehrat) {
            return new PolyglotHratelnaKarta(hra, balicek, jsObjekt, sandbox, polyglotHra);
        } else if (maVylozit) {
            return new PolyglotVylozitelnaKarta(hra, balicek, jsObjekt, sandbox, polyglotHra);
        }

        return new PolyglotKarta(hra, balicek, jsObjekt, sandbox, polyglotHra);
    }
}
