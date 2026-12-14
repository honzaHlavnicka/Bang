package cz.honzaa.bang.javascript;

import cz.honzaa.bang.sdk.Balicek;
import cz.honzaa.bang.sdk.HerniPravidla;
import cz.honzaa.bang.sdk.Hra;
import cz.honzaa.bang.sdk.Hrac;
import cz.honzaa.bang.sdk.Karta;
import cz.honzaa.bang.sdk.KomunikatorHry;
import cz.honzaa.bang.sdk.PovolenePluginu;
import cz.honzaa.bang.sdk.SpravceTahu;
import cz.honzaa.bang.sdk.konfigurace.HerniKonfigurace;

import java.util.List;

/**
 * Bezpečný proxy wrapper nad {@link Hra} předávaný do skriptovaných pluginů.
 * Zajišťuje, že {@link #getKomunikator()} a {@link #getSpravceTahu()} vrací
 * sandboxované verze s korektními zámky, timeouty a podporou JS/Python konvencí.
 */
public class PolyglotHra implements Hra {

    private final Hra cil;
    private final PolyglotSandbox sandbox;
    private PolyglotKomunikator komunikatorProxy;
    private SpravceTahu posledniSpravce;
    private PolyglotSpravceTahu spravceProxy;

    public PolyglotHra(Hra cil, PolyglotSandbox sandbox) {
        this.cil = cil;
        this.sandbox = sandbox;
    }

    Hra getCil() {
        return cil;
    }

    @Override
    public Hrac novyHrac() {
        throw new UnsupportedOperationException("Plugin nemůže přímo vytvářet nové hráče.");
    }

    @Override
    public void hracVytvoren(Hrac hrac) {
        throw new UnsupportedOperationException("Plugin nemůže přímo volat hracVytvoren.");
    }

    @Override
    @PovolenePluginu
    public List<Hrac> getHraci() {
        return cil.getHraci();
    }

    @Override
    @PovolenePluginu
    public List<Hrac> getHrajiciHraci() {
        return cil.getHrajiciHraci();
    }

    @Override
    @PovolenePluginu
    public Hrac getHrac(int id) {
        return cil.getHrac(id);
    }

    @Override
    @PovolenePluginu
    public KomunikatorHry getKomunikator() {
        KomunikatorHry realny = cil.getKomunikator();
        if (realny == null) {
            return null;
        }
        if (komunikatorProxy == null) {
            komunikatorProxy = new PolyglotKomunikator(realny, sandbox);
        }
        return komunikatorProxy;
    }

    @Override
    @PovolenePluginu
    public boolean isZahajena() {
        return cil.isZahajena();
    }

    @Override
    @PovolenePluginu
    public boolean isUkoncena() {
        return cil.isUkoncena();
    }

    @Override
    @PovolenePluginu
    public HerniPravidla getHerniPravidla() {
        return cil.getHerniPravidla();
    }

    @Override
    @PovolenePluginu
    public HerniKonfigurace getKonfigurace() {
        return cil.getKonfigurace();
    }

    @Override
    @PovolenePluginu
    public void setZahajena(boolean zahajena) {
        cil.setZahajena(zahajena);
    }

    @Override
    @PovolenePluginu
    public void ukoncit() {
        cil.ukoncit();
    }

    @Override
    @PovolenePluginu
    public Balicek<Karta> getBalicek() {
        return cil.getBalicek();
    }

    @Override
    @PovolenePluginu
    public void skoncil(Hrac kdo) {
        cil.skoncil(kdo);
    }

    @Override
    @PovolenePluginu
    public void vyhral(Hrac kdo) {
        cil.vyhral(kdo);
    }

    @Override
    @PovolenePluginu
    public void prohodBalicky() {
        cil.prohodBalicky();
    }

    @Override
    @PovolenePluginu
    public SpravceTahu getSpravceTahu() {
        SpravceTahu aktualni = cil.getSpravceTahu();
        if (aktualni == null) {
            return null;
        }
        if (aktualni != posledniSpravce) {
            posledniSpravce = aktualni;
            spravceProxy = new PolyglotSpravceTahu(aktualni, sandbox);
        }
        return spravceProxy;
    }

    @Override
    @PovolenePluginu
    public Balicek<Karta> getOdhazovaciBalicek() {
        return cil.getOdhazovaciBalicek();
    }

    @Override
    @PovolenePluginu
    public Karta otocVrchniKartu() {
        return cil.otocVrchniKartu();
    }
}
