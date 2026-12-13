package cz.honzaa.bang.javascript;

import cz.honzaa.bang.sdk.Chyba;
import cz.honzaa.bang.sdk.HerniPlugin;
import cz.honzaa.bang.sdk.HerniPravidla;
import cz.honzaa.bang.sdk.Hra;
import cz.honzaa.bang.sdk.UIPrvek;
import cz.honzaa.bang.sdk.ZastupnaKarta;
import cz.honzaa.bang.sdk.konfigurace.TypKonfiguracnihoPole;
import org.graalvm.polyglot.Context;
import org.graalvm.polyglot.Source;
import org.graalvm.polyglot.Value;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Implementace {@link HerniPlugin} pro skriptované hry v JavaScriptu a Pythonu.
 *
 * @author honza
 */
public class PolyglotPlugin implements HerniPlugin {

    private static final Pattern PLATNY_KOD_JAZYKA = Pattern.compile("^[a-zA-Z0-9_-]{1,16}$");
    private static final long MAX_VELIKOST_PREKLADU = 256 * 1024; // 256 KB
    private static final String[] NAZVY_PRAVIDEL = {
            "PravidlaPluginu", "pravidla_pluginu", "Pravidla", "pravidla"
    };

    private static final EnumProxy CHYBA_PROXY = EnumProxy.zEnumu(Chyba.class);
    private static final EnumProxy UI_PRVEK_PROXY = EnumProxy.zEnumu(UIPrvek.class);
    private static final EnumProxy TYP_KONFIGURACE_PROXY = EnumProxy.zEnumu(TypKonfiguracnihoPole.class);
    private static final EnumProxy ZASTUPNA_KARTA_PROXY = vytvorZastupnaKartaProxy();

    private final String jmeno;
    private final String popis;
    private final String URLPravidel;
    private final PluginManifest manifest;
    private final Path slozkaPluginu;
    private final Source zdrojak;

    public PolyglotPlugin(PluginManifest manifest, Source zdrojak, Path slozkaPluginu) {
        this.jmeno = manifest.nazev();
        this.popis = manifest.popis();
        this.URLPravidel = manifest.URLPravidel();
        this.zdrojak = zdrojak;
        this.manifest = manifest;
        this.slozkaPluginu = slozkaPluginu;
    }

    public PolyglotPlugin(PluginManifest manifest, Source zdrojak) {
        this(manifest, zdrojak, null);
    }

    private static EnumProxy vytvorZastupnaKartaProxy() {
        Map<String, Object> mapa = new LinkedHashMap<>();
        mapa.put("nahodna", ZastupnaKarta.getNahodna());
        mapa.put("zivot", ZastupnaKarta.getZivot());
        mapa.put("smrt", ZastupnaKarta.getSmrt());
        mapa.put("NAHODNA", ZastupnaKarta.getNahodna());
        mapa.put("ZIVOT", ZastupnaKarta.getZivot());
        mapa.put("SMRT", ZastupnaKarta.getSmrt());
        return EnumProxy.zMapy(mapa);
    }

    @Override
    public String getPreklady(String jazyk) {
        if (slozkaPluginu != null) {
            Path localesSlozka = slozkaPluginu.resolve("locales");
            if (Files.isDirectory(localesSlozka)) {
                try {
                    Path realnaLocalesSlozka = localesSlozka.toRealPath();
                    String bezpecnyJazyk = (jazyk != null && PLATNY_KOD_JAZYKA.matcher(jazyk.trim()).matches())
                            ? jazyk.trim().toLowerCase()
                            : "en";
                    String[] hledaneJazyky = new String[]{bezpecnyJazyk, "en", "cs"};

                    for (String lang : hledaneJazyky) {
                        Path localeFile = realnaLocalesSlozka.resolve(lang + ".json").normalize();
                        if (!localeFile.startsWith(realnaLocalesSlozka)) {
                            continue;
                        }
                        if (Files.isRegularFile(localeFile)) {
                            Path realnySoubor = localeFile.toRealPath();
                            if (realnySoubor.startsWith(realnaLocalesSlozka)
                                    && Files.size(realnySoubor) <= MAX_VELIKOST_PREKLADU) {
                                return Files.readString(realnySoubor).trim();
                            }
                        }
                    }
                } catch (Exception ignored) {
                }
            }
        }
        return HerniPlugin.super.getPreklady(jazyk);
    }

    @Override
    public String getJmeno() {
        return jmeno;
    }

    @Override
    public String getPopis() {
        return popis;
    }

    @Override
    public String getURLPravidel() {
        return URLPravidel;
    }

    public PluginManifest getManifest() {
        return manifest;
    }

    @Override
    public HerniPravidla vytvor(Hra hra) {
        String jazyk = Tovarna.normalizujJazyk(manifest.jazyk());
        if (jazyk == null) {
            throw new IllegalArgumentException("Nepodporovaný jazyk pluginu: " + manifest.jazyk());
        }

        OmezenyLogStream outStream = new OmezenyLogStream(jmeno, false);
        OmezenyLogStream errStream = new OmezenyLogStream(jmeno, true);
        Context kontext = Tovarna.vytvorBezpecnyKontext(jazyk, outStream, errStream, Tovarna.VYCHOZI_LIMIT_PRIKAZU);
        PolyglotSandbox sandbox = new PolyglotSandbox(kontext, jazyk, jmeno, hra);

        try {
            PolyglotHra polyglotHra = new PolyglotHra(hra, sandbox);
            NastrojePluginu nastroje = new NastrojePluginu(sandbox, hra, polyglotHra);

            Value objektPravidel = sandbox.spustInicializaci(() -> {
                Value bindings = kontext.getBindings(jazyk);
                bindings.putMember("Nastroje", nastroje);
                bindings.putMember("nastroje", nastroje);
                bindings.putMember("Chyba", CHYBA_PROXY);
                bindings.putMember("UIPrvek", UI_PRVEK_PROXY);
                bindings.putMember("TypKonfiguracnihoPole", TYP_KONFIGURACE_PROXY);
                bindings.putMember("ZastupnaKarta", ZASTUPNA_KARTA_PROXY);

                kontext.eval(zdrojak);

                Value nalezene = najdiObjektPravidel(bindings, polyglotHra);
                if (nalezene == null || nalezene.isNull()) {
                    throw new RuntimeException(
                            "Kritická chyba pluginu '" + jmeno + "': Ve skriptu chybí hlavní objekt 'PravidlaPluginu' (nebo 'pravidla_pluginu')!"
                    );
                }
                return nalezene;
            });

            return new PoligotHerniPravidla(hra, polyglotHra, objektPravidel, sandbox);
        } catch (Throwable t) {
            sandbox.close();
            if (t instanceof RuntimeException re) {
                throw re;
            }
            throw new RuntimeException("Nepodařilo se inicializovat plugin '" + jmeno + "': " + t.getMessage(), t);
        }
    }

    /**
     * Najde hlavní objekt pravidel v globálním prostoru skriptu.
     * Pokud autor v Pythonu nebo JS nadefinoval třídu (např. {@code class PravidlaPluginu:}),
     * automaticky vytvoří její instanci.
     */
    private Value najdiObjektPravidel(Value bindings, Hra polyglotHra) {
        for (String nazev : NAZVY_PRAVIDEL) {
            if (bindings.hasMember(nazev)) {
                Value kandidat = bindings.getMember(nazev);
                if (kandidat == null || kandidat.isNull()) {
                    continue;
                }
                if (kandidat.canInstantiate() && !jeHotovaInstancePravidel(kandidat)) {
                    try {
                        return kandidat.newInstance(polyglotHra);
                    } catch (Exception e) {
                        return kandidat.newInstance();
                    }
                }
                return kandidat;
            }
        }
        return null;
    }

    private boolean jeHotovaInstancePravidel(Value kandidat) {
        // V JS i Pythonu rozlišíme třídu (typ) od již vytvořené instance nebo dictu.
        // Python dict nemá canInstantiate(); JS object literal nemá canInstantiate().
        // Funkce / třídy mají canInstantiate() == true.
        if (kandidat.isMetaObject()) {
            return false;
        }
        return !kandidat.canExecute();
    }
}
