package cz.honzaa.bang.javascript;

import cz.honzaa.bang.sdk.Balicek;
import cz.honzaa.bang.sdk.HerniBot;
import cz.honzaa.bang.sdk.HerniPravidla;
import cz.honzaa.bang.sdk.Hra;
import cz.honzaa.bang.sdk.Hrac;
import cz.honzaa.bang.sdk.Karta;
import cz.honzaa.bang.sdk.Postava;
import cz.honzaa.bang.sdk.SpravceTahu;
import cz.honzaa.bang.sdk.UIPrvek;
import cz.honzaa.bang.sdk.VylozitelnaKarta;
import cz.honzaa.bang.sdk.konfigurace.HerniKonfigurace;
import cz.honzaa.bang.sdk.konfigurace.KonfiguracniSchema;
import org.graalvm.polyglot.Context;
import org.graalvm.polyglot.Value;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Stack;

/**
 * Adaptér napojující JavaScriptové i Python metody na rozhraní {@link HerniPravidla}.
 * Všechna volání jsou chráněna přes {@link PolyglotSandbox} (zámek vláken, časový limit, reset limitu příkazů)
 * a podporují camelCase i idiomatický Python snake_case, JS objekty, Python třídy i Python slovníky.
 *
 * @author honza
 */
public class PoligotHerniPravidla implements HerniPravidla {

    private final Hra realnaHra;
    private final Hra polyglotHra;
    private final Value jsFunkce;
    private final PolyglotSandbox sandbox;

    public PoligotHerniPravidla(Hra hra, Value jsFunkce, Context graalContext) {
        this.realnaHra = hra;
        this.sandbox = new PolyglotSandbox(graalContext, "js", "plugin", hra);
        this.polyglotHra = new PolyglotHra(hra, this.sandbox);
        this.jsFunkce = jsFunkce;
    }

    public PoligotHerniPravidla(Hra realnaHra, Hra polyglotHra, Value jsFunkce, PolyglotSandbox sandbox) {
        this.realnaHra = realnaHra;
        this.polyglotHra = polyglotHra != null ? polyglotHra : realnaHra;
        this.jsFunkce = jsFunkce;
        this.sandbox = sandbox;
    }

    @Override
    public void poSpusteniHry() {
        sandbox.spustVoid(() -> {
            if (HodnotaAdapter.maClena(jsFunkce, "poSpusteniHry")) {
                HodnotaAdapter.vyvolej(jsFunkce, new String[]{"poSpusteniHry"}, polyglotHra);
            }
        });
    }

    @Override
    public void pripravitHrace(Hrac hrac) {
        sandbox.spustVoid(() -> {
            if (HodnotaAdapter.maClena(jsFunkce, "pripravitHrace")) {
                HodnotaAdapter.vyvolej(jsFunkce, new String[]{"pripravitHrace"}, polyglotHra, hrac);
            }
        });
    }

    @Override
    public void poOdehrani(Hrac kym) {
        sandbox.spustVoid(() -> {
            if (HodnotaAdapter.maClena(jsFunkce, "poOdehrani")) {
                HodnotaAdapter.vyvolej(jsFunkce, new String[]{"poOdehrani"}, polyglotHra, kym);
            }
        });
    }

    @Override
    public void dosliZivoty(Hrac komu) {
        sandbox.spustVoid(() -> {
            if (HodnotaAdapter.maClena(jsFunkce, "dosliZivoty")) {
                HodnotaAdapter.vyvolej(jsFunkce, new String[]{"dosliZivoty"}, polyglotHra, komu);
            }
        });
    }

    @Override
    public boolean hracChceUkoncitTah(Hrac kdo) {
        return sandbox.spust(() -> {
            if (HodnotaAdapter.maClena(jsFunkce, "hracChceUkoncitTah")) {
                Value vysledek = HodnotaAdapter.vyvolej(jsFunkce, new String[]{"hracChceUkoncitTah"}, polyglotHra, kdo);
                return HodnotaAdapter.jakoBoolean(vysledek, false);
            }
            return true;
        }, false);
    }

    @Override
    public boolean hracChceLiznout(Hrac kdo) {
        return sandbox.spust(() -> {
            if (HodnotaAdapter.maClena(jsFunkce, "hracChceLiznout")) {
                Value vysledek = HodnotaAdapter.vyvolej(jsFunkce, new String[]{"hracChceLiznout"}, polyglotHra, kdo);
                return HodnotaAdapter.jakoBoolean(vysledek, false);
            }
            return true;
        }, false);
    }

    @Override
    public void pripravBalicek(Balicek<Karta> balicek) {
        sandbox.spustVoid(() -> {
            if (HodnotaAdapter.maClena(jsFunkce, "pripravBalicek")) {
                HodnotaAdapter.vyvolej(jsFunkce, new String[]{"pripravBalicek"}, polyglotHra, balicek);
                return;
            }
            if (HodnotaAdapter.maClena(jsFunkce, "getKartyDoBalicku")) {
                Value poleJsKaret = HodnotaAdapter.vyvolej(jsFunkce, new String[]{"getKartyDoBalicku"}, polyglotHra);
                List<Value> karty = HodnotaAdapter.jakoSeznam(poleJsKaret);
                for (Value jsKartaObjekt : karty) {
                    if (jsKartaObjekt == null || jsKartaObjekt.isNull()) {
                        continue;
                    }
                    Karta novaJavaKarta;
                    if (jsKartaObjekt.isHostObject() && jsKartaObjekt.asHostObject() instanceof Karta hotovaKarta) {
                        novaJavaKarta = hotovaKarta;
                    } else {
                        novaJavaKarta = Tovarna.vytvorKartuZJs(realnaHra, balicek, jsKartaObjekt, sandbox, polyglotHra);
                    }
                    balicek.vratNahoru(novaJavaKarta);
                }
                balicek.zamichej();
            }
        });
    }

    @Override
    public void pripravBalicekPostav(Stack<Postava> balicek) {
        sandbox.spustVoid(() -> {
            if (HodnotaAdapter.maClena(jsFunkce, "pripravBalicekPostav")) {
                HodnotaAdapter.vyvolej(jsFunkce, new String[]{"pripravBalicekPostav"}, polyglotHra, balicek);
                return;
            }
            if (HodnotaAdapter.maClena(jsFunkce, "getPostavy")) {
                Value postavy = HodnotaAdapter.vyvolej(jsFunkce, new String[]{"getPostavy"}, polyglotHra);
                for (Value jsObject : HodnotaAdapter.jakoSeznam(postavy)) {
                    if (jsObject == null || jsObject.isNull()) {
                        continue;
                    }
                    Postava postava;
                    if (jsObject.isHostObject() && jsObject.asHostObject() instanceof Postava hotovaPostava) {
                        postava = hotovaPostava;
                    } else {
                        postava = new PolyglotPostava(jsObject, sandbox);
                    }
                    balicek.add(postava);
                }
                Collections.shuffle(balicek);
            } else {
                HerniPravidla.super.pripravBalicekPostav(balicek);
            }
        });
    }

    @Override
    public void zacalTah(Hrac komu) {
        sandbox.spustVoid(() -> {
            if (HodnotaAdapter.maClena(jsFunkce, "zacalTah")) {
                HodnotaAdapter.vyvolej(jsFunkce, new String[]{"zacalTah"}, polyglotHra, komu);
            } else {
                HerniPravidla.super.zacalTah(komu);
            }
        });
    }

    @Override
    public void skoncilTah(Hrac komu) {
        sandbox.spustVoid(() -> {
            if (HodnotaAdapter.maClena(jsFunkce, "skoncilTah")) {
                HodnotaAdapter.vyvolej(jsFunkce, new String[]{"skoncilTah"}, polyglotHra, komu);
            } else {
                HerniPravidla.super.skoncilTah(komu);
            }
        });
    }

    @Override
    public boolean muzeSpalit(Karta co) {
        return sandbox.spust(() -> {
            if (HodnotaAdapter.maClena(jsFunkce, "muzeSpalit")) {
                Value vysledek = HodnotaAdapter.vyvolej(jsFunkce, new String[]{"muzeSpalit"}, polyglotHra, co);
                return HodnotaAdapter.jakoBoolean(vysledek, false);
            }
            return HerniPravidla.super.muzeSpalit(co);
        }, false);
    }

    @Override
    public UIPrvek[] getViditelnePrvky() {
        return sandbox.spust(() -> {
            if (HodnotaAdapter.maClena(jsFunkce, "getViditelnePrvky", "viditelnePrvky")) {
                Value vysledek = HodnotaAdapter.vyvolej(jsFunkce, new String[]{"getViditelnePrvky", "viditelnePrvky"}, polyglotHra);
                List<Value> elementy = HodnotaAdapter.jakoSeznam(vysledek);
                List<UIPrvek> prvky = new ArrayList<>(elementy.size());
                for (Value element : elementy) {
                    if (element == null || element.isNull()) continue;
                    if (element.isHostObject() && element.asHostObject() instanceof UIPrvek prvek) {
                        prvky.add(prvek);
                    } else if (element.isString()) {
                        prvky.add(UIPrvek.valueOf(element.asString().trim().toUpperCase()));
                    }
                }
                return prvky.toArray(new UIPrvek[0]);
            }
            return HerniPravidla.super.getViditelnePrvky();
        }, HerniPravidla.super.getViditelnePrvky());
    }

    @Override
    public boolean muzeZahrat(Karta co, Hrac kdo) {
        return sandbox.spust(() -> {
            if (HodnotaAdapter.maClena(jsFunkce, "muzeZahrat")) {
                Value vysledek = HodnotaAdapter.vyvolej(jsFunkce, new String[]{"muzeZahrat"}, polyglotHra, co, kdo);
                return HodnotaAdapter.jakoBoolean(vysledek, false);
            }
            return HerniPravidla.super.muzeZahrat(co, kdo);
        }, false);
    }

    @Override
    public String getVychoziZadniObrazek() {
        return sandbox.spust(() -> {
            if (HodnotaAdapter.maClena(jsFunkce, "getVychoziZadniObrazek", "vychoziZadniObrazek")) {
                Value vysledek = HodnotaAdapter.vyvolej(jsFunkce,
                        new String[]{"getVychoziZadniObrazek", "vychoziZadniObrazek"}, polyglotHra);
                return HodnotaAdapter.jakoString(vysledek, HerniPravidla.super.getVychoziZadniObrazek());
            }
            return HerniPravidla.super.getVychoziZadniObrazek();
        }, HerniPravidla.super.getVychoziZadniObrazek());
    }

    @Override
    public boolean muzeVylozit(Hrac kdo, VylozitelnaKarta co) {
        return sandbox.spust(() -> {
            if (HodnotaAdapter.maClena(jsFunkce, "muzeVylozit")) {
                Value vysledek = HodnotaAdapter.vyvolej(jsFunkce, new String[]{"muzeVylozit"}, polyglotHra, kdo, co);
                return HodnotaAdapter.jakoBoolean(vysledek, false);
            }
            return HerniPravidla.super.muzeVylozit(kdo, co);
        }, false);
    }

    @Override
    public void spustitPrvniTah(SpravceTahu spravceTahu) {
        sandbox.spustVoid(() -> {
            if (HodnotaAdapter.maClena(jsFunkce, "spustitPrvniTah")) {
                SpravceTahu proxy = polyglotHra.getSpravceTahu() != null ? polyglotHra.getSpravceTahu() : spravceTahu;
                HodnotaAdapter.vyvolej(jsFunkce, new String[]{"spustitPrvniTah"}, polyglotHra, proxy);
            } else {
                HerniPravidla.super.spustitPrvniTah(spravceTahu);
            }
        });
    }

    @Override
    public void uiButtonClicked(Hrac hrac, int uiId) {
        sandbox.spustVoid(() -> {
            if (HodnotaAdapter.maClena(jsFunkce, "uiButtonClicked")) {
                HodnotaAdapter.vyvolej(jsFunkce, new String[]{"uiButtonClicked"}, polyglotHra, hrac, uiId);
            } else {
                HerniPravidla.super.uiButtonClicked(hrac, uiId);
            }
        });
    }

    @Override
    public boolean podporujeBoty() {
        return sandbox.spust(() -> {
            if (HodnotaAdapter.maClena(jsFunkce, "podporujeBoty")) {
                Value vysledek = HodnotaAdapter.vyvolej(jsFunkce, new String[]{"podporujeBoty"}, polyglotHra);
                return HodnotaAdapter.jakoBoolean(vysledek, false);
            }
            // Pokud plugin definuje vytvorBota, automaticky boty podporuje
            return HodnotaAdapter.maClena(jsFunkce, "vytvorBota");
        }, false);
    }

    @Override
    public HerniBot vytvorBota(Hra hra, Hrac hrac) {
        return sandbox.spust(() -> {
            if (HodnotaAdapter.maClena(jsFunkce, "vytvorBota")) {
                Value botVal = HodnotaAdapter.vyvolej(jsFunkce, new String[]{"vytvorBota"}, polyglotHra, hrac);
                if (botVal == null || botVal.isNull()) {
                    return HerniPravidla.super.vytvorBota(hra, hrac);
                }
                if (botVal.isHostObject() && botVal.asHostObject() instanceof HerniBot hotovyBot) {
                    return hotovyBot;
                }
                return new PolyglotBot(botVal, sandbox, polyglotHra);
            }
            return HerniPravidla.super.vytvorBota(hra, hrac);
        }, HerniPravidla.super.vytvorBota(hra, hrac));
    }

    @Override
    public KonfiguracniSchema getKonfiguracniSchema() {
        return sandbox.spust(() -> {
            if (HodnotaAdapter.maClena(jsFunkce, "getKonfiguracniSchema", "konfiguracniSchema")) {
                Value schemaVal = HodnotaAdapter.vyvolej(jsFunkce,
                        new String[]{"getKonfiguracniSchema", "konfiguracniSchema"}, polyglotHra);
                return KonfiguraceAdapter.zeHodnoty(schemaVal);
            }
            return HerniPravidla.super.getKonfiguracniSchema();
        }, null);
    }

    @Override
    public void aplikujKonfiguraci(HerniKonfigurace konfigurace) {
        sandbox.spustVoid(() -> {
            if (HodnotaAdapter.maClena(jsFunkce, "aplikujKonfiguraci")) {
                HodnotaAdapter.vyvolej(jsFunkce, new String[]{"aplikujKonfiguraci"}, polyglotHra, konfigurace);
            }
        });
    }

    @Override
    public int getMaximalniPocetBotu() {
        return sandbox.spust(() -> {
            if (HodnotaAdapter.maClena(jsFunkce, "getMaximalniPocetBotu", "maximalniPocetBotu")) {
                Value vysledek = HodnotaAdapter.vyvolej(jsFunkce,
                        new String[]{"getMaximalniPocetBotu", "maximalniPocetBotu"}, polyglotHra);
                return HodnotaAdapter.jakoInt(vysledek, HerniPravidla.super.getMaximalniPocetBotu());
            }
            return HerniPravidla.super.getMaximalniPocetBotu();
        }, HerniPravidla.super.getMaximalniPocetBotu());
    }

    // --- Úklid paměti ---
    @Override
    public void znicPravidla() {
        if (this.sandbox != null) {
            this.sandbox.close();
        }
    }

    PolyglotSandbox getSandbox() {
        return sandbox;
    }
}
