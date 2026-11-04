/*
 * Click nbfs://nbhost/SystemFileSystem/Templates/Licenses/license-default.txt to change this license
 * Click nbfs://nbhost/SystemFileSystem/Templates/Classes/Class.java to edit this template

Toto je domácí verze souborů z programování.
 */
package cz.honzaa.bang.pluginy.bang.karty;

import cz.honzaa.bang.pluginy.bang.Role;
import cz.honzaa.bang.pluginy.bang.postavy.LizaciPostava;
import cz.honzaa.bang.sdk.Balicek;
import cz.honzaa.bang.sdk.Efekt;
import cz.honzaa.bang.sdk.Hra;
import cz.honzaa.bang.sdk.Hrac;
import cz.honzaa.bang.sdk.Karta;
import cz.honzaa.bang.sdk.KomunikatorHry;
import cz.honzaa.bang.sdk.ZpravoveUtils;
import cz.honzaa.bang.sdk.VylozitelnaKarta;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;

/**
 *
 * @author honza
 */
public class Vezeni extends Karta implements VylozitelnaKarta, Efekt{

    public Vezeni(Hra hra, Balicek<Karta> balicek) {
        super(hra, balicek);
    }

    @Override
    public String getObrazek() {
        return "vezeni";
    }

    @Override
    public String getJmeno() {
        return "Vězení";
    }

    @Override
    public boolean vylozit(Hrac predKoho, Hrac kym) {
        if (predKoho == null || kym == null) {
            return false;
        }
        if (!predKoho.jeZivy()) {
            return false;
        }
        if (predKoho.getRole() == Role.SERIF) {
            return false;
        }
        if (predKoho.equals(kym)) {
            return false;
        }
        if (predKoho.getVylozeneKarty() != null && predKoho.getVylozeneKarty().stream().anyMatch(k -> k instanceof Vezeni)) {
            return false;
        }
        return true;
    }

    @Override
    public Efekt getEfekt() {
        return this;
        
    }

    @Override
    public void spalitVylozenou() {
        //nesmí se
    }

    @Override
    public void naZacatekTahu(Hra hra, Hrac hrac) {
        Random r = new Random();
        int cislo = r.nextInt(4);  // generuje v čísla {0,1,2, ... , n-1}, pokud n = 4, pak: {0,1,2,3}
        System.out.println("vězení vygenerovalo: " + cislo);

        List<KomunikatorHry.MoznostKolaStesti> moznosti = new ArrayList<>(0);
        moznosti.add(new KomunikatorHry.MoznostKolaStesti("$bang.dialog.wheel_prison_escape", "#58d680", 1, 1));
        moznosti.add(new KomunikatorHry.MoznostKolaStesti("$bang.dialog.wheel_prison_stay", "#fc6f03", 2, 1));
        moznosti.add(new KomunikatorHry.MoznostKolaStesti("$bang.dialog.wheel_prison_stay", "#fc6f03", 3, 1));
        moznosti.add(new KomunikatorHry.MoznostKolaStesti("$bang.dialog.wheel_prison_stay", "#fc6f03", 0, 1));
        hra.getKomunikator().posliKoloStesti(cislo, ZpravoveUtils.lokalizuj("bang.dialog.wheel_prison_heading", "name", hrac.getJmeno()), moznosti);
        hra.otocVrchniKartu();
        
        if (cislo == 1) {
            hrac.odeberVylozenouKartu(this);
            hra.getOdhazovaciBalicek().vratNahoru(this);
            // Hráč úspěšně utekl z vězení - karta je odebrána a odhozena.
            // Lízání karet na začátku tahu i schopnosti postav (např. LizaciPostava)
            // proběhnou standardně v navazujícím volání PravidlaBangu.zacalTah().
        } else {
            hrac.odeberVylozenouKartu(this);
            hra.getOdhazovaciBalicek().vratNahoru(this);
            hra.getSpravceTahu().dalsiHracSUpozornenim();
        }
    }

    @Override
    public void odebrani(Hrac odKoho) {
        // nic
    }

    @Override
    public void prirazeni(Hrac komu) {
        // nic
    }
    
}
