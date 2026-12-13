/*
 * Click nbfs://nbhost/SystemFileSystem/Templates/Licenses/license-default.txt to change this license
 * Click nbfs://nbhost/SystemFileSystem/Templates/Classes/Class.java to edit this template

Toto je domácí verze souborů z programování.
 */
package cz.honzaa.bang.javascript;

import cz.honzaa.bang.sdk.Efekt;
import cz.honzaa.bang.sdk.Hra;
import cz.honzaa.bang.sdk.Hrac;
import cz.honzaa.bang.sdk.Karta;
import cz.honzaa.bang.sdk.PovolenePluginu;
import org.graalvm.polyglot.Value;

/**
 * Adaptér napojující JS/Python objekt (nebo dict) na rozhraní {@link Efekt}.
 *
 * @author honza
 */
public class PolyglotEfekt implements Efekt {

    private final Value jsObjekt;
    private final PolyglotSandbox sandbox;
    private final Hra polyglotHra;

    public PolyglotEfekt(Value jsObjekt) {
        this(jsObjekt, null, null);
    }

    public PolyglotEfekt(Value jsObjekt, PolyglotSandbox sandbox, Hra polyglotHra) {
        this.jsObjekt = jsObjekt;
        this.sandbox = sandbox;
        this.polyglotHra = polyglotHra;
    }

    /**
     * Vrátí původní skriptový objekt (JS objekt / Python objekt či dict), ze kterého byl efekt vytvořen.
     */
    @PovolenePluginu
    public Value getData() {
        return jsObjekt;
    }

    private Hra efektivniHra(Hra hra) {
        return polyglotHra != null ? polyglotHra : hra;
    }

    private <T> T spustBezpecne(java.util.function.Supplier<T> akce, T vychozi) {
        if (sandbox != null) {
            return sandbox.spust(akce, vychozi);
        }
        return akce.get();
    }

    private void spustVoidBezpecne(Runnable akce) {
        if (sandbox != null) {
            sandbox.spustVoid(akce);
        } else {
            akce.run();
        }
    }

    @Override
    @PovolenePluginu
    public int getBonusDosahu() {
        return spustBezpecne(() -> {
            if (HodnotaAdapter.maClena(jsObjekt, "getBonusDosahu", "bonusDosahu")) {
                return HodnotaAdapter.jakoInt(
                        HodnotaAdapter.vyvolej(jsObjekt, new String[]{"getBonusDosahu", "bonusDosahu"}),
                        Efekt.super.getBonusDosahu()
                );
            }
            return Efekt.super.getBonusDosahu();
        }, Efekt.super.getBonusDosahu());
    }

    @Override
    @PovolenePluginu
    public int getBonusOdstupu() {
        return spustBezpecne(() -> {
            if (HodnotaAdapter.maClena(jsObjekt, "getBonusOdstupu", "bonusOdstupu")) {
                return HodnotaAdapter.jakoInt(
                        HodnotaAdapter.vyvolej(jsObjekt, new String[]{"getBonusOdstupu", "bonusOdstupu"}),
                        Efekt.super.getBonusOdstupu()
                );
            }
            return Efekt.super.getBonusOdstupu();
        }, Efekt.super.getBonusOdstupu());
    }

    @Override
    public void naZacatekTahu(Hra hra, Hrac hrac) {
        spustVoidBezpecne(() -> {
            if (HodnotaAdapter.maClena(jsObjekt, "naZacatekTahu")) {
                HodnotaAdapter.vyvolej(jsObjekt, new String[]{"naZacatekTahu"}, efektivniHra(hra), hrac);
            }
        });
    }

    @Override
    public void naKonecTahu(Hra hra, Hrac hrac) {
        spustVoidBezpecne(() -> {
            if (HodnotaAdapter.maClena(jsObjekt, "naKonecTahu")) {
                HodnotaAdapter.vyvolej(jsObjekt, new String[]{"naKonecTahu"}, efektivniHra(hra), hrac);
            }
        });
    }

    @Override
    public void poZtrateZivota(Hra hra, Hrac hrac) {
        spustVoidBezpecne(() -> {
            if (HodnotaAdapter.maClena(jsObjekt, "poZtrateZivota")) {
                HodnotaAdapter.vyvolej(jsObjekt, new String[]{"poZtrateZivota"}, efektivniHra(hra), hrac);
            }
        });
    }

    @Override
    public void poOdehraniKarty(Hra hra, Hrac hrac, Hrac kym, Karta karta) {
        spustVoidBezpecne(() -> {
            if (HodnotaAdapter.maClena(jsObjekt, "poOdehraniKarty")) {
                HodnotaAdapter.vyvolej(jsObjekt, new String[]{"poOdehraniKarty"}, efektivniHra(hra), hrac, kym, karta);
            }
        });
    }

    @Override
    public void kdyzNemaKarty(Hra hra, Hrac hrac) {
        spustVoidBezpecne(() -> {
            if (HodnotaAdapter.maClena(jsObjekt, "kdyzNemaKarty")) {
                HodnotaAdapter.vyvolej(jsObjekt, new String[]{"kdyzNemaKarty"}, efektivniHra(hra), hrac);
            }
        });
    }

    @Override
    public void poZabitiKohokoliv(Hrac ja, Hrac zabity) {
        spustVoidBezpecne(() -> {
            if (HodnotaAdapter.maClena(jsObjekt, "poZabitiKohokoliv")) {
                HodnotaAdapter.vyvolej(jsObjekt, new String[]{"poZabitiKohokoliv"}, ja, zabity);
            }
        });
    }

    @Override
    public void odebrani(Hrac odKoho) {
        spustVoidBezpecne(() -> {
            if (HodnotaAdapter.maClena(jsObjekt, "odebrani")) {
                HodnotaAdapter.vyvolej(jsObjekt, new String[]{"odebrani"}, odKoho);
            }
        });
    }

    @Override
    public void prirazeni(Hrac komu) {
        spustVoidBezpecne(() -> {
            if (HodnotaAdapter.maClena(jsObjekt, "prirazeni")) {
                HodnotaAdapter.vyvolej(jsObjekt, new String[]{"prirazeni"}, komu);
            }
        });
    }
}
