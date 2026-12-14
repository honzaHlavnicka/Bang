package cz.honzaa.bang.javascript;

import cz.honzaa.bang.sdk.Chyba;
import cz.honzaa.bang.sdk.Hrac;
import cz.honzaa.bang.sdk.Karta;
import cz.honzaa.bang.sdk.KomunikatorHry;
import cz.honzaa.bang.sdk.PovolenePluginu;
import org.graalvm.polyglot.Value;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;

/**
 * Bezpečný proxy wrapper nad {@link KomunikatorHry} pro skriptované pluginy.
 * Zajišťuje:
 * <ul>
 *     <li>Všechny {@code pozadej*} metody vracejí {@link PolyglotSlib} (bezpečné zámky + podpora JS {@code await})</li>
 *     <li>Callbacky v {@code pridejUIButton} běží pod zámkem a limity {@link PolyglotSandbox}</li>
 *     <li>Omezení maximální velikosti posílaných zpráv proti zahlcení sítě a paměti</li>
 *     <li>Pohodlné volání {@code posliVysledky} z JS i Python vnořených seznamů</li>
 * </ul>
 */
public class PolyglotKomunikator implements KomunikatorHry {

    private static final int MAX_DELKA_ZPRAVY = 64 * 1024; // 64 KB

    private final KomunikatorHry cil;
    private final PolyglotSandbox sandbox;

    public PolyglotKomunikator(KomunikatorHry cil, PolyglotSandbox sandbox) {
        this.cil = cil;
        this.sandbox = sandbox;
    }

    private String omezZpravu(String zprava) {
        if (zprava == null) {
            return "";
        }
        if (zprava.length() > MAX_DELKA_ZPRAVY) {
            return zprava.substring(0, MAX_DELKA_ZPRAVY);
        }
        return zprava;
    }

    private <T> List<T> bezpecnaKopieSeznamu(List<T> vstup) {
        if (vstup == null) {
            return List.of();
        }
        return new ArrayList<>(vstup);
    }

    @Override
    @PovolenePluginu
    public void posliVsem(String co) {
        cil.posliVsem(omezZpravu(co));
    }

    @Override
    @PovolenePluginu
    public void posliVsem(String co, Hrac komuNe) {
        cil.posliVsem(omezZpravu(co), komuNe);
    }

    @Override
    @PovolenePluginu
    public void posli(Hrac komu, String co) {
        cil.posli(komu, omezZpravu(co));
    }

    @Override
    @PovolenePluginu
    public void posliZmenuPostavy(Hrac hrac) {
        cil.posliZmenuPostavy(hrac);
    }

    @Override
    @PovolenePluginu
    public void posliChybu(Hrac komu, Chyba chyba) {
        cil.posliChybu(komu, chyba);
    }

    @Override
    @PovolenePluginu
    public void posliChybu(Hrac komu, Chyba chyba, String vlastniPopis) {
        cil.posliChybu(komu, chyba, omezZpravu(vlastniPopis));
    }

    @Override
    @PovolenePluginu
    public void posliStavovouZpravu(String zprava) {
        cil.posliStavovouZpravu(omezZpravu(zprava));
    }

    @Override
    @PovolenePluginu
    public void posliZmenuPoctuKaret(Hrac hrac) {
        cil.posliZmenuPoctuKaret(hrac);
    }

    @Override
    @PovolenePluginu
    public void posliZmenuPoctuZivotu(Hrac hrac) {
        cil.posliZmenuPoctuZivotu(hrac);
    }

    @Override
    @PovolenePluginu
    public void posliZahajeniTahu(Hrac hrac) {
        cil.posliZahajeniTahu(hrac);
    }

    @Override
    @PovolenePluginu
    public void posliZmenuJmena(Hrac hrac) {
        cil.posliZmenuJmena(hrac);
    }

    @Override
    @PovolenePluginu
    public void posliNovehoHrace(Hrac hrac) {
        cil.posliNovehoHrace(hrac);
    }

    @Override
    @PovolenePluginu
    public void posliZahajeniHry() {
        cil.posliZahajeniHry();
    }

    @Override
    @PovolenePluginu
    public void posliSkonceniHrace(Hrac hrac) {
        cil.posliSkonceniHrace(hrac);
    }

    @Override
    @PovolenePluginu
    public void posliVitezstvi(Hrac hrac) {
        cil.posliVitezstvi(hrac);
    }

    @Override
    @PovolenePluginu
    public void posliOdebraniKarty(Hrac hrac, Karta karta) {
        cil.posliOdebraniKarty(hrac, karta);
    }

    @Override
    @PovolenePluginu
    public void posliSpaleniKarty(Hrac hrac, Karta karta) {
        cil.posliSpaleniKarty(hrac, karta);
    }

    @Override
    @PovolenePluginu
    public void posliNovouKartu(Hrac hrac, Karta karta) {
        cil.posliNovouKartu(hrac, karta);
    }

    @Override
    @PovolenePluginu
    public void posliSpaleniVylozenéKarty(Karta karta, Hrac odkud) {
        cil.posliSpaleniVylozenéKarty(karta, odkud);
    }

    @Override
    @PovolenePluginu
    public void posliVylozeniKarty(Hrac hrac, Hrac predKoho, Karta karta) {
        cil.posliVylozeniKarty(hrac, predKoho, karta);
    }

    @Override
    @PovolenePluginu
    public void posliRychleOznameniVsem(String oznameni, Hrac vyjimka) {
        cil.posliRychleOznameniVsem(omezZpravu(oznameni), vyjimka);
    }

    @Override
    @PovolenePluginu
    public void posliRychleOznameni(String oznameni, Hrac komu) {
        cil.posliRychleOznameni(omezZpravu(oznameni), komu);
    }

    @Override
    @PovolenePluginu
    public void posliKonecHry() {
        cil.posliKonecHry();
    }

    @Override
    @PovolenePluginu
    public void posliVysledky(Hrac[][] vysledky) {
        cil.posliVysledky(vysledky);
    }

    /**
     * Přetížení pro pohodlné předání vnořených JS polí nebo Python seznamů (např. {@code [[hrac1], [hrac2, hrac3]]}).
     */
    @PovolenePluginu
    public void posliVysledkySeznam(List<List<Hrac>> vysledky) {
        if (vysledky == null) {
            cil.posliVysledky(new Hrac[0][]);
            return;
        }
        Hrac[][] pole = new Hrac[vysledky.size()][];
        for (int i = 0; i < vysledky.size(); i++) {
            List<Hrac> skupina = vysledky.get(i);
            pole[i] = skupina != null ? skupina.toArray(new Hrac[0]) : new Hrac[0];
        }
        cil.posliVysledky(pole);
    }

    @Override
    @PovolenePluginu
    public void posliZadniObrazekLizacihoBalicku(String obrazek) {
        cil.posliZadniObrazekLizacihoBalicku(omezZpravu(obrazek));
    }

    @Override
    @PovolenePluginu
    public CompletableFuture<String> pozadejOVyberMoznosti(Hrac odKoho, List<String> moznosti, String nadpis, boolean closable) {
        return new PolyglotSlib<>(cil.pozadejOVyberMoznosti(odKoho, bezpecnaKopieSeznamu(moznosti), omezZpravu(nadpis), closable), sandbox);
    }

    @Override
    @PovolenePluginu
    public CompletableFuture<String> pozadejOKarty(Hrac odKoho, List<Karta> karty, String nadpis, int min, int max, boolean closable) {
        return new PolyglotSlib<>(cil.pozadejOKarty(odKoho, bezpecnaKopieSeznamu(karty), omezZpravu(nadpis), min, max, closable), sandbox);
    }

    @Override
    @PovolenePluginu
    public CompletableFuture<String> pozadejOHrace(Hrac odKoho, List<Hrac> hraci, String nadpis, int min, int max, boolean closable) {
        return new PolyglotSlib<>(cil.pozadejOHrace(odKoho, bezpecnaKopieSeznamu(hraci), omezZpravu(nadpis), min, max, closable), sandbox);
    }

    @Override
    @PovolenePluginu
    public CompletableFuture<String> pozadejOdpoved(String otazka, Hrac komu) {
        return new PolyglotSlib<>(cil.pozadejOdpoved(omezZpravu(otazka), komu), sandbox);
    }

    @Override
    @PovolenePluginu
    public CompletableFuture<String> pozadejOText(Hrac odKoho, String nadpis, String placeholder, String buttonText, boolean closable) {
        return new PolyglotSlib<>(cil.pozadejOText(odKoho, omezZpravu(nadpis), placeholder, buttonText, closable), sandbox);
    }

    @Override
    @PovolenePluginu
    public int pridejUIButton(Hrac komu, int buttonId, String text, boolean disabled, Runnable akce) {
        Runnable bezpecnaAkce = akce == null ? null : () -> sandbox.spustVoid(akce::run);
        return cil.pridejUIButton(komu, buttonId, omezZpravu(text), disabled, bezpecnaAkce);
    }

    @Override
    @PovolenePluginu
    public void smazatUI(Hrac komu, int uiId) {
        cil.smazatUI(komu, uiId);
    }

    @Override
    @PovolenePluginu
    public void posliVsechnaUITlacitka(Hrac komu) {
        cil.posliVsechnaUITlacitka(komu);
    }

    @Override
    @PovolenePluginu
    public void posliKoloStesti(int vybranaMoznost, String nadpis, List<MoznostKolaStesti> moznosti) {
        cil.posliKoloStesti(vybranaMoznost, omezZpravu(nadpis), bezpecnaKopieSeznamu(moznosti));
    }

    @Override
    @PovolenePluginu
    public int getIdHry() {
        return cil.getIdHry();
    }

    @Override
    @PovolenePluginu
    public int pocetHracu() {
        return cil.pocetHracu();
    }

    @Override
    @PovolenePluginu
    public Hrac getAdmin() {
        return cil.getAdmin();
    }

    @Override
    @PovolenePluginu
    public void setAdmin(Hrac admin) {
        cil.setAdmin(admin);
    }
}
