/*
 * Click nbfs://nbhost/SystemFileSystem/Templates/Licenses/license-default.txt to change this license
 * Click nbfs://nbhost/SystemFileSystem/Templates/Classes/Class.java to edit this template

Toto je domácí verze souborů z programování.
 */
package cz.honzaa.bang.javascript;

import cz.honzaa.bang.sdk.Balicek;
import cz.honzaa.bang.sdk.Hra;
import cz.honzaa.bang.sdk.Hrac;
import cz.honzaa.bang.sdk.HratelnaKarta;
import cz.honzaa.bang.sdk.Karta;
import org.graalvm.polyglot.Value;

/**
 * Hratelná karta delegující metodu {@code odehrat} do JS/Python skriptu.
 *
 * @author honza
 */
public class PolyglotHratelnaKarta extends PolyglotKarta implements HratelnaKarta {

    public PolyglotHratelnaKarta(Hra hra, Balicek<Karta> balicek, Value jsObjekt) {
        super(hra, balicek, jsObjekt);
    }

    public PolyglotHratelnaKarta(Hra hra, Balicek<Karta> balicek, Value jsObjekt, PolyglotSandbox sandbox, Hra polyglotHra) {
        super(hra, balicek, jsObjekt, sandbox, polyglotHra);
    }

    @Override
    public boolean odehrat(Hrac kym) {
        return spustBezpecne(() -> {
            if (HodnotaAdapter.maClena(jsObjektKarty, "odehrat")) {
                Value res = HodnotaAdapter.vyvolej(jsObjektKarty, new String[]{"odehrat"}, polyglotHra, kym, this);
                return HodnotaAdapter.jakoBoolean(res, false);
            }
            return false;
        }, false);
    }
}
