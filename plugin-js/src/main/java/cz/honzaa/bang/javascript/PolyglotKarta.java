package cz.honzaa.bang.javascript;

import cz.honzaa.bang.sdk.Balicek;
import cz.honzaa.bang.sdk.Hra;
import cz.honzaa.bang.sdk.Karta;
import cz.honzaa.bang.sdk.PovolenePluginu;
import org.graalvm.polyglot.Value;

/**
 * Univerzální karta, která veškerou logiku deleguje do skriptu (JS/Python).
 * Podporuje přístup k původním vlastnostem karty přes {@link #getData()}.
 *
 * @author honza
 */
public class PolyglotKarta extends Karta {

    protected final Value jsObjektKarty;
    protected final PolyglotSandbox sandbox;
    protected final Hra polyglotHra;

    public PolyglotKarta(Hra hra, Balicek<Karta> balicek, Value jsObjektKarty) {
        this(hra, balicek, jsObjektKarty, null, hra);
    }

    public PolyglotKarta(Hra hra, Balicek<Karta> balicek, Value jsObjektKarty, PolyglotSandbox sandbox, Hra polyglotHra) {
        super(hra, balicek);
        this.jsObjektKarty = jsObjektKarty;
        this.sandbox = sandbox;
        this.polyglotHra = polyglotHra != null ? polyglotHra : hra;
    }

    /**
     * Vrátí původní JS/Python objekt (nebo dict) karty se všemi vlastními vlastnostmi (např. barva, hodnota).
     */
    @PovolenePluginu
    public Value getData() {
        return jsObjektKarty;
    }

    protected <T> T spustBezpecne(java.util.function.Supplier<T> akce, T vychozi) {
        if (sandbox != null) {
            return sandbox.spust(akce, vychozi);
        }
        return akce.get();
    }

    protected void spustVoidBezpecne(Runnable akce) {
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
            if (HodnotaAdapter.maClena(jsObjektKarty, "getJmeno", "jmeno")) {
                return HodnotaAdapter.jakoString(
                        HodnotaAdapter.vyvolej(jsObjektKarty, new String[]{"getJmeno", "jmeno"}),
                        "Neznámá karta"
                );
            }
            return "Neznámá karta";
        }, "Neznámá karta");
    }

    @Override
    @PovolenePluginu
    public String getObrazek() {
        return spustBezpecne(() -> {
            if (HodnotaAdapter.maClena(jsObjektKarty, "getObrazek", "obrazek")) {
                return HodnotaAdapter.jakoString(
                        HodnotaAdapter.vyvolej(jsObjektKarty, new String[]{"getObrazek", "obrazek"}),
                        "vychozi"
                );
            }
            return "vychozi";
        }, "vychozi");
    }

    @Override
    @PovolenePluginu
    public String getZadniObrazek() {
        return spustBezpecne(() -> {
            if (HodnotaAdapter.maClena(jsObjektKarty, "getZadniObrazek", "zadniObrazek")) {
                return HodnotaAdapter.jakoString(
                        HodnotaAdapter.vyvolej(jsObjektKarty, new String[]{"getZadniObrazek", "zadniObrazek"}),
                        super.getZadniObrazek()
                );
            }
            return super.getZadniObrazek();
        }, super.getZadniObrazek());
    }

    @Override
    @PovolenePluginu
    public void predSpalenim() {
        spustVoidBezpecne(() -> {
            if (HodnotaAdapter.maClena(jsObjektKarty, "predSpalenim")) {
                HodnotaAdapter.vyvolej(jsObjektKarty, new String[]{"predSpalenim"}, polyglotHra, this);
            }
        });
        super.predSpalenim();
    }
}
