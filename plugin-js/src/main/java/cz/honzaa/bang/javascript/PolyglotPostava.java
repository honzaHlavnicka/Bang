/*
 * Click nbfs://nbhost/SystemFileSystem/Templates/Licenses/license-default.txt to change this license
 * Click nbfs://nbhost/SystemFileSystem/Templates/Classes/Class.java to edit this template

Toto je domácí verze souborů z programování.
 */
package cz.honzaa.bang.javascript;

import cz.honzaa.bang.sdk.Hrac;
import cz.honzaa.bang.sdk.Postava;
import cz.honzaa.bang.sdk.PovolenePluginu;
import org.graalvm.polyglot.Value;

/**
 * Adaptér napojující JS/Python objekt (nebo dict) na rozhraní {@link Postava}.
 *
 * @author honza
 */
public class PolyglotPostava implements Postava {

    private final Value jsObjekt;
    private final PolyglotSandbox sandbox;

    public PolyglotPostava(Value jsObjekt) {
        this(jsObjekt, null);
    }

    public PolyglotPostava(Value jsObjekt, PolyglotSandbox sandbox) {
        this.jsObjekt = jsObjekt;
        this.sandbox = sandbox;
    }

    /**
     * Vrátí původní skriptový objekt (JS objekt / Python objekt či dict) postavy.
     */
    @PovolenePluginu
    public Value getData() {
        return jsObjekt;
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
    public String getJmeno() {
        return spustBezpecne(() -> {
            if (HodnotaAdapter.maClena(jsObjekt, "getJmeno", "jmeno")) {
                return HodnotaAdapter.jakoString(
                        HodnotaAdapter.vyvolej(jsObjekt, new String[]{"getJmeno", "jmeno"}),
                        "Nepojmenovaná postava"
                );
            }
            return "Nepojmenovaná postava";
        }, "Nepojmenovaná postava");
    }

    @Override
    @PovolenePluginu
    public String name() {
        return spustBezpecne(() -> {
            if (HodnotaAdapter.maClena(jsObjekt, "name", "id", "obrazek")) {
                return HodnotaAdapter.jakoString(
                        HodnotaAdapter.vyvolej(jsObjekt, new String[]{"name", "id", "obrazek"}),
                        "vychozi"
                );
            }
            return "vychozi";
        }, "vychozi");
    }

    @Override
    @PovolenePluginu
    public String getPopis() {
        return spustBezpecne(() -> {
            if (HodnotaAdapter.maClena(jsObjekt, "getPopis", "popis")) {
                return HodnotaAdapter.jakoString(
                        HodnotaAdapter.vyvolej(jsObjekt, new String[]{"getPopis", "popis"}),
                        "Žádný popis"
                );
            }
            return "Žádný popis";
        }, "Žádný popis");
    }

    @Override
    @PovolenePluginu
    public int getMaximumZivotu() {
        return spustBezpecne(() -> {
            if (HodnotaAdapter.maClena(jsObjekt, "getMaximumZivotu", "maximumZivotu", "zivoty")) {
                return HodnotaAdapter.jakoInt(
                        HodnotaAdapter.vyvolej(jsObjekt, new String[]{"getMaximumZivotu", "maximumZivotu", "zivoty"}),
                        1
                );
            }
            return 1;
        }, 1);
    }

    @Override
    @PovolenePluginu
    public void pridaniPostavy(Hrac komu) {
        spustVoidBezpecne(() -> {
            if (HodnotaAdapter.maClena(jsObjekt, "pridaniPostavy")) {
                HodnotaAdapter.vyvolej(jsObjekt, new String[]{"pridaniPostavy"}, komu);
            }
        });
    }

    @Override
    @PovolenePluginu
    public void odebraniPostavy(Hrac komu) {
        spustVoidBezpecne(() -> {
            if (HodnotaAdapter.maClena(jsObjekt, "odebraniPostavy")) {
                HodnotaAdapter.vyvolej(jsObjekt, new String[]{"odebraniPostavy"}, komu);
            }
        });
    }
}
