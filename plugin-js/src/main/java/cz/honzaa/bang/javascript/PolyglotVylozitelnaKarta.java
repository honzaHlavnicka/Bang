package cz.honzaa.bang.javascript;

import cz.honzaa.bang.sdk.Balicek;
import cz.honzaa.bang.sdk.Efekt;
import cz.honzaa.bang.sdk.Hra;
import cz.honzaa.bang.sdk.Hrac;
import cz.honzaa.bang.sdk.Karta;
import cz.honzaa.bang.sdk.VylozitelnaKarta;
import org.graalvm.polyglot.Value;

/**
 * Vyložitelná karta delegující logiku vyložení a efektu do JS/Python skriptu.
 *
 * @author honza
 */
public class PolyglotVylozitelnaKarta extends PolyglotKarta implements VylozitelnaKarta {

    private final PolyglotEfekt jejiEfekt;

    public PolyglotVylozitelnaKarta(Hra hra, Balicek<Karta> balicek, Value jsObjekt) {
        this(hra, balicek, jsObjekt, null, hra);
    }

    public PolyglotVylozitelnaKarta(Hra hra, Balicek<Karta> balicek, Value jsObjekt, PolyglotSandbox sandbox, Hra polyglotHra) {
        super(hra, balicek, jsObjekt, sandbox, polyglotHra);
        this.jejiEfekt = new PolyglotEfekt(jsObjekt, sandbox, this.polyglotHra);
    }

    @Override
    public boolean vylozit(Hrac predKoho, Hrac kym) {
        return spustBezpecne(() -> {
            if (HodnotaAdapter.maClena(jsObjektKarty, "vylozit")) {
                Value res = HodnotaAdapter.vyvolej(jsObjektKarty, new String[]{"vylozit"}, predKoho, kym, polyglotHra);
                return HodnotaAdapter.jakoBoolean(res, false);
            }
            return true;
        }, false);
    }

    @Override
    public Efekt getEfekt() {
        return this.jejiEfekt;
    }

    @Override
    public void spalitVylozenou() {
        spustVoidBezpecne(() -> {
            if (HodnotaAdapter.maClena(jsObjektKarty, "spalitVylozenou")) {
                HodnotaAdapter.vyvolej(jsObjektKarty, new String[]{"spalitVylozenou"}, polyglotHra, this);
            }
        });
    }
}
