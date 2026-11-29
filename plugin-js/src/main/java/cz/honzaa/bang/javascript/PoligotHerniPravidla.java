package cz.honzaa.bang.javascript;

import cz.honzaa.bang.sdk.Balicek;
import cz.honzaa.bang.sdk.HerniPravidla;
import cz.honzaa.bang.sdk.Hra;
import cz.honzaa.bang.sdk.Hrac;
import cz.honzaa.bang.sdk.Karta;
import cz.honzaa.bang.sdk.Postava;
import cz.honzaa.bang.sdk.SpravceTahu;
import cz.honzaa.bang.sdk.UIPrvek;
import cz.honzaa.bang.sdk.VylozitelnaKarta;
import java.util.Stack;
import org.graalvm.polyglot.Context;
import org.graalvm.polyglot.Value;

/**
 * Adaptér napojující JavaScriptové metody na Java HerniPravidla.
 *
 * @author honza
 */
public class PoligotHerniPravidla implements HerniPravidla {
    
    private final Hra hra;
    private final Value jsFunkce;
    private final Context graalContext;

    public PoligotHerniPravidla(Hra hra, Value jsFunkce, Context graalContext) {
        this.hra = hra;
        this.jsFunkce = jsFunkce;
        this.graalContext = graalContext;
    }

    @Override
    public void poSpusteniHry() {
        if (jsFunkce.hasMember("poSpusteniHry")) {
            jsFunkce.invokeMember("poSpusteniHry", hra);
        }
        // Pokud metoda není implementována, prostě neděláme nic.
    }

    @Override
    public void pripravitHrace(Hrac hrac) {
        if (jsFunkce.hasMember("pripravitHrace")) {
            jsFunkce.invokeMember("pripravitHrace", hra, hrac);
        }
        // Pokud chybí, hráč se nepřipraví. To může být problém pro běh hry,
        // plugin by TUTO metodu měl ideálně implementovat.
    }

    @Override
    public void poOdehrani(Hrac kym) {
        if (jsFunkce.hasMember("poOdehrani")) {
            jsFunkce.invokeMember("poOdehrani", hra, kym);
        }
    }

    @Override
    public void dosliZivoty(Hrac komu) {
        if (jsFunkce.hasMember("dosliZivoty")) {
            jsFunkce.invokeMember("dosliZivoty", hra, komu);
        }
    }

    @Override
    public boolean hracChceUkoncitTah(Hrac kdo) {
        if (jsFunkce.hasMember("hracChceUkoncitTah")) {
            Value vysledek = jsFunkce.invokeMember("hracChceUkoncitTah", hra, kdo);
            if (vysledek.isBoolean()) {
                return vysledek.asBoolean();
            }
        }
        // Výchozí bezpečnostní chování, pokud plugin mlčí
        return true;
    }

    @Override
    public boolean hracChceLiznout(Hrac kdo) {
        if (jsFunkce.hasMember("hracChceLiznout")) {
            Value vysledek = jsFunkce.invokeMember("hracChceLiznout", hra, kdo);
            if (vysledek.isBoolean()) {
                return vysledek.asBoolean();
            }
        }
        return true;
    }

    @Override
    public void pripravBalicek(Balicek<Karta> balicek) {
        
        if (jsFunkce.hasMember("getKartyDoBalicku")) {
            
            Value poleJsKaret = jsFunkce.invokeMember("getKartyDoBalicku");
            
            if (poleJsKaret.hasArrayElements()) {

                for (int i = 0; i < poleJsKaret.getArraySize(); i++) {
                    
                    Value jsKartaObjekt = poleJsKaret.getArrayElement(i);
                    Karta novaJavaKarta = Tovarna.vytvorKartuZJs(hra, balicek, jsKartaObjekt);
                    balicek.vratNahoru(novaJavaKarta);
                }
                
                balicek.zamichej();
            }
        } else {
            //Nemá funkci, tak asi nemá karty.
        }
    }

    @Override
    public void pripravBalicekPostav(Stack<Postava> balicek) {
        if (jsFunkce.hasMember("getPostavy")) {

            Value postavy = jsFunkce.invokeMember("getPostavy");

            if (postavy.hasArrayElements()) {
                for (int i = 0; i < postavy.getArraySize(); i++) {

                    Value jsObject = postavy.getArrayElement(i);
                    Postava postava = new PolyglotPostava(jsObject);
                    balicek.add(postava);
                }
            }
        } else {
            HerniPravidla.super.pripravBalicekPostav(balicek);
        }
    }

    @Override
    public void zacalTah(Hrac komu) {
        if (jsFunkce.hasMember("zacalTah")) {
            jsFunkce.invokeMember("zacalTah", hra, komu);
        } else {
            HerniPravidla.super.zacalTah(komu);
        }
    }

    @Override
    public void skoncilTah(Hrac komu) {
        if (jsFunkce.hasMember("skoncilTah")) {
            jsFunkce.invokeMember("skoncilTah", hra, komu);
        } else {
            HerniPravidla.super.skoncilTah(komu);
        }
    }

    @Override
    public boolean muzeSpalit(Karta co) {
        if (jsFunkce.hasMember("muzeSpalit")) {
            Value vysledek = jsFunkce.invokeMember("muzeSpalit", hra, co);
            if (vysledek.isBoolean()) {
                return vysledek.asBoolean();
            }
        }
        return HerniPravidla.super.muzeSpalit(co);
    }

    @Override
    public UIPrvek[] getViditelnePrvky() {
        if (jsFunkce.hasMember("getViditelnePrvky")) {
            Value vysledek = jsFunkce.invokeMember("getViditelnePrvky", hra);
            if (vysledek.hasArrayElements()) {
                int size = (int) vysledek.getArraySize();
                UIPrvek[] prvky = new UIPrvek[size];
                for (int i = 0; i < size; i++) {
                    Value element = vysledek.getArrayElement(i);
                    if (element.isString()) {
                        prvky[i] = UIPrvek.valueOf(element.asString());
                    } else {
                        prvky[i] = element.as(UIPrvek.class);
                    }
                }
                return prvky;
            }
        }
        return HerniPravidla.super.getViditelnePrvky();
    }

    @Override
    public boolean muzeZahrat(Karta co, Hrac kdo) {
        if (jsFunkce.hasMember("muzeZahrat")) {
            Value vysledek = jsFunkce.invokeMember("muzeZahrat", hra, co, kdo);
            if (vysledek.isBoolean()) {
                return vysledek.asBoolean();
            }
        }
        return HerniPravidla.super.muzeZahrat(co, kdo);
    }

    @Override
    public String getVychoziZadniObrazek() {
        if (jsFunkce.hasMember("getVychoziZadniObrazek")) {
            Value vysledek = jsFunkce.invokeMember("getVychoziZadniObrazek", hra);
            if (vysledek.isString()) {
                return vysledek.asString();
            }
        }
        return HerniPravidla.super.getVychoziZadniObrazek();
    }

    @Override
    public boolean muzeVylozit(Hrac kdo, VylozitelnaKarta co) {
        if (jsFunkce.hasMember("muzeVylozit")) {
            Value vysledek = jsFunkce.invokeMember("muzeVylozit", hra, kdo, co);
            if (vysledek.isBoolean()) {
                return vysledek.asBoolean();
            }
        }
        return HerniPravidla.super.muzeVylozit(kdo, co);
    }

    @Override
    public void spustitPrvniTah(SpravceTahu spravceTahu) {
        if (jsFunkce.hasMember("spustitPrvniTah")) {
            jsFunkce.invokeMember("spustitPrvniTah", hra, spravceTahu);
        } else {
            HerniPravidla.super.spustitPrvniTah(spravceTahu);
        }
    }

    @Override
    public void uiButtonClicked(Hrac hrac, int uiId) {
        if (jsFunkce.hasMember("uiButtonClicked")) {
            jsFunkce.invokeMember("uiButtonClicked", hra, hrac, uiId);
        } else {
            HerniPravidla.super.uiButtonClicked(hrac, uiId);
        }
    }

    @Override
    public boolean podporujeBoty() {
        if (jsFunkce.hasMember("podporujeBoty")) {
            Value vysledek = jsFunkce.invokeMember("podporujeBoty");
            if (vysledek.isBoolean()) {
                return vysledek.asBoolean();
            }
        }
        return HerniPravidla.super.podporujeBoty();
    }

    @Override
    public int getMaximalniPocetBotu() {
        if (jsFunkce.hasMember("getMaximalniPocetBotu")) {
            Value vysledek = jsFunkce.invokeMember("getMaximalniPocetBotu");
            if (vysledek.isNumber()) {
                return vysledek.asInt();
            }
        }
        return HerniPravidla.super.getMaximalniPocetBotu();
    }

    // --- Úklid paměti ---
    public void znicPravidla() {
        // TODO: zavolat
        if (this.graalContext != null) {
            this.graalContext.close();
        }
    }
}
