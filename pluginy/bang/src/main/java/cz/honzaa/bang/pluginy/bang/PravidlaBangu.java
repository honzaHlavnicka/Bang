/*
 * Click nbfs://nbhost/SystemFileSystem/Templates/Licenses/license-default.txt to change this license
 * Click nbfs://nbhost/SystemFileSystem/Templates/Classes/Class.java to edit this template
 */
package cz.honzaa.bang.pluginy.bang;

import cz.honzaa.bang.pluginy.bang.karty.Hledi;
import cz.honzaa.bang.pluginy.bang.karty.Panika;
import cz.honzaa.bang.pluginy.bang.karty.Pivo;
import cz.honzaa.bang.pluginy.bang.karty.CatBalou;
import cz.honzaa.bang.pluginy.bang.karty.Bang;
import cz.honzaa.bang.pluginy.bang.karty.Mustang;
import cz.honzaa.bang.pluginy.bang.karty.WellsFargo;
import cz.honzaa.bang.pluginy.bang.karty.Dostavnik;
import cz.honzaa.bang.pluginy.bang.karty.BangNaVsechny;
import cz.honzaa.bang.pluginy.bang.karty.Barel;
import cz.honzaa.bang.pluginy.bang.karty.Duel;
import cz.honzaa.bang.pluginy.bang.karty.Dynamit;
import cz.honzaa.bang.pluginy.bang.karty.Hokynarstvi;
import cz.honzaa.bang.pluginy.bang.karty.Indiani;
import cz.honzaa.bang.pluginy.bang.karty.Kulomet;
import cz.honzaa.bang.pluginy.bang.karty.OpetovnaPalba;
import cz.honzaa.bang.pluginy.bang.karty.Salon;
import cz.honzaa.bang.pluginy.bang.karty.Vedle;
import cz.honzaa.bang.pluginy.bang.karty.Vezeni;
import cz.honzaa.bang.pluginy.bang.postavy.BartCassidy;
import cz.honzaa.bang.pluginy.bang.postavy.JednoduchePostavy;
import cz.honzaa.bang.pluginy.bang.postavy.Jourdonnais;
import cz.honzaa.bang.pluginy.bang.postavy.KitCarlson;
import cz.honzaa.bang.pluginy.bang.postavy.LizaciPostava;
import cz.honzaa.bang.pluginy.bang.postavy.PaulRegret;
import cz.honzaa.bang.pluginy.bang.postavy.RoseDoolan;
import cz.honzaa.bang.pluginy.bang.postavy.SidKetchum;
import cz.honzaa.bang.pluginy.bang.postavy.WildWill;
import cz.honzaa.bang.pluginy.bang.zbrane.Remington;
import cz.honzaa.bang.pluginy.bang.zbrane.RevCarabine;
import cz.honzaa.bang.pluginy.bang.zbrane.Schofield;
import cz.honzaa.bang.pluginy.bang.zbrane.Volcanic;
import cz.honzaa.bang.pluginy.bang.zbrane.Winchester;
import cz.honzaa.bang.pluginy.bang.zbrane.Zbran;
import cz.honzaa.bang.sdk.HerniPravidla;
import cz.honzaa.bang.sdk.konfigurace.HerniKonfigurace;
import cz.honzaa.bang.sdk.konfigurace.KonfiguracniPolozka;
import cz.honzaa.bang.sdk.konfigurace.KonfiguracniSchema;
import cz.honzaa.bang.sdk.konfigurace.KonfiguracniSekce;


import cz.honzaa.bang.sdk.Balicek;
import cz.honzaa.bang.sdk.Chyba;
import cz.honzaa.bang.sdk.Hra;
import cz.honzaa.bang.sdk.Hrac;
import cz.honzaa.bang.sdk.HratelnaKarta;
import cz.honzaa.bang.sdk.Karta;
import cz.honzaa.bang.sdk.ZpravoveUtils;
import cz.honzaa.bang.sdk.SpravceTahu;
import cz.honzaa.bang.sdk.VylozitelnaKarta;
import cz.honzaa.bang.sdk.ZastupnaKarta;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Timer;
import java.util.TimerTask;
import java.util.function.BiConsumer;
import java.util.function.Consumer;

/**
 *
 * @author jan.hlavnicka.s
 */
public class PravidlaBangu implements HerniPravidla{
    private final Hra hra;
    private boolean pivoFungujeVzdy;
    private String limitKaret;
    private boolean rychlaHra = false;
    private long barelProdlevaMs = 10000;

    public void setBarelProdlevaMs(long barelProdlevaMs) {
        this.barelProdlevaMs = barelProdlevaMs;
    }

    public long getBarelProdlevaMs() {
        return barelProdlevaMs;
    }
    private boolean uzZahralBang = false;
    private boolean hraSkoncila = false;

    public PravidlaBangu(Hra hra, boolean jeVariantaBezLimituNaPivaAKarty) {
        this.hra = hra;
        
        if (jeVariantaBezLimituNaPivaAKarty) {
            this.limitKaret = "BEZ_LIMITU";
            this.pivoFungujeVzdy = true;
        } else {
            this.limitKaret = "AKTUALNI_ZIVOTY";
            this.pivoFungujeVzdy = false;
        }
    }

    @Override
    public KonfiguracniSchema getKonfiguracniSchema() {
        KonfiguracniSchema schema = new KonfiguracniSchema();
        KonfiguracniSekce sekce = new KonfiguracniSekce("pravidla", "$bang.config.section_rules");

        sekce.polozka(
            KonfiguracniPolozka.bool("pivoProDva", "$bang.config.beer_for_two_title")
                .popis("$bang.config.beer_for_two_desc")
                .vychozi(this.pivoFungujeVzdy)
        );

        sekce.polozka(
            KonfiguracniPolozka.vyber("limitKaret", "$bang.config.hand_limit_title")
                .popis("$bang.config.hand_limit_desc")
                .moznost("AKTUALNI_ZIVOTY", "$bang.config.hand_limit_current_lives")
                .moznost("MAX_ZIVOTY", "$bang.config.hand_limit_max_lives")
                .moznost("BEZ_LIMITU", "$bang.config.hand_limit_no_limit")
                .vychozi(this.limitKaret)
        );

        sekce.polozka(
            KonfiguracniPolozka.bool("rychlaHra", "$bang.config.quick_game_title")
                .popis("$bang.config.quick_game_desc")
                .vychozi(this.rychlaHra)
        );

        schema.pridejSekci(sekce);
        return schema;
    }

    @Override
    public void aplikujKonfiguraci(HerniKonfigurace config) {
        if (config == null) return;
        this.pivoFungujeVzdy = config.getBoolean("pivoProDva", this.pivoFungujeVzdy);
        this.limitKaret = config.getString("limitKaret", this.limitKaret);
        this.rychlaHra = config.getBoolean("rychlaHra", this.rychlaHra);
    }
    
    @Override
    public void poOdehrani(Hrac kym) {
        return; 
    }

    @Override
    public void dosliZivoty(Hrac komu) {
        
        // Kontrola piva před smrtí
        
        List<Karta> piva = new ArrayList<>();
        for (Karta karta : komu.getKarty()) {
            if(karta instanceof Pivo){
                piva.add(karta);
            }
        }
        
        if(!piva.isEmpty()){
            piva.add(ZastupnaKarta.getSmrt());
            hra.getKomunikator().pozadejOKarty(komu, piva, "$bang.dialog.out_of_lives", 1, 1, false)
                    .thenAccept(id->{
                        try{
                            int idInt = Integer.parseInt(id);
                            if(idInt == ZastupnaKarta.getSmrt().getId()){
                                smrtHrace(komu);
                                //smrt
                                return;
                            }
                            
                            for (Karta karta : piva) {
                                if(karta.getId() == idInt){
                                    komu.getKarty().remove(karta);
                                    hra.getOdhazovaciBalicek().vratNahoru(karta);
                                    ((HratelnaKarta) karta).odehrat(komu);
                                    hra.getKomunikator().posliSpaleniKarty(komu, karta);
                                    hra.getKomunikator().posliZmenuPoctuKaret(komu);
                                    
                                    if(komu.getZivoty() <= 0){
                                        // Pivo nefungovalo (Např. zbívají jen 2 hráči)
                                        smrtHrace(komu);
                                        return;
                                    }
                                    
                                    hra.getKomunikator().posliRychleOznameniVsem(ZpravoveUtils.lokalizuj("bang.notification.narrowly_saved", "name", komu.getJmeno()), komu);
                                    // nesmrt
                                    return;
                                }
                                
                                System.out.println("karta nenalezena");
                                smrtHrace(komu);
                                hra.getKomunikator().posliChybu(komu, Chyba.CHYBA_PROTOKOLU);
                            }
                        }catch(NumberFormatException ex){
                            hra.getKomunikator().posliChybu(komu, Chyba.CHYBA_PROTOKOLU);
                            smrtHrace(komu);
                            System.out.println("špatný parse: "+id);

                            // smrt
                        }
                    });
        }else{
            smrtHrace(komu);
        }
        
    }

    private void smrtHrace(Hrac komu){
        hra.getKomunikator().posliRychleOznameniVsem(ZpravoveUtils.lokalizuj("bang.notification.died", "name", komu.getJmeno()), null);
        
        hra.getSpravceTahu().vyraditHrace(komu);
        
        if(komu.jeNaTahu()){
            hra.getSpravceTahu().dalsiHracSUpozornenim();
        }

        boolean existujeSerif = hra.getHraci().stream().anyMatch(h -> h.getRole() == Role.SERIF);
        boolean existujeBandita = hra.getHraci().stream().anyMatch(h -> h.getRole() == Role.BANDITA);
        long pocetZivychBanditu = hra.getHraci().stream().filter(h -> h.getRole() == Role.BANDITA && h.jeZivy()).count();
        long pocetZivychOdpadliku = hra.getHraci().stream().filter(h -> h.getRole() == Role.ODPADLIK && h.jeZivy()).count();
        long celkemZivych = hra.getHraci().stream().filter(Hrac::jeZivy).count();
        boolean zivySerif = hra.getHraci().stream().anyMatch(h -> h.getRole() == Role.SERIF && h.jeZivy());

        Hrac[][] poradi = null;

        if (!existujeSerif && !existujeBandita) {
            // Hra bez šerifa a bandity (např. 2 odpadlíci)
            if (celkemZivych <= 1) {
                if (celkemZivych == 1) {
                    poradi = new Hrac[2][];
                    poradi[0] = hra.getHraci().stream().filter(Hrac::jeZivy).toArray(Hrac[]::new);
                    poradi[1] = hra.getHraci().stream().filter(h -> !h.jeZivy()).toArray(Hrac[]::new);
                } else {
                    // Všichni zemřeli
                    poradi = new Hrac[1][];
                    poradi[0] = hra.getHraci().toArray(Hrac[]::new);
                }
            }
        } else if (!zivySerif) {
            // Šerif zemřel
            if (celkemZivych == 1 && pocetZivychOdpadliku == 1) {
                poradi = new Hrac[2][];
                poradi[0] = hra.getHraci().stream().filter(h -> h.getRole() == Role.ODPADLIK && h.jeZivy()).toArray(Hrac[]::new);
                poradi[1] = hra.getHraci().stream().filter(h -> !(h.getRole() == Role.ODPADLIK && h.jeZivy())).toArray(Hrac[]::new);
            } else {
                poradi = new Hrac[3][];
                poradi[0] = hra.getHraci().stream().filter(h -> h.getRole() == Role.BANDITA).toArray(Hrac[]::new);
                poradi[1] = hra.getHraci().stream().filter(h -> h.getRole() == Role.ODPADLIK).toArray(Hrac[]::new);
                poradi[2] = hra.getHraci().stream().filter(h -> h.getRole() == Role.POMOCNIK || h.getRole() == Role.SERIF).toArray(Hrac[]::new);
            }
        } else if (pocetZivychBanditu == 0 && pocetZivychOdpadliku == 0) {
            // Šerif a pomocníci vyhráli
            poradi = new Hrac[3][];
            poradi[0] = hra.getHraci().stream().filter(h -> h.getRole() == Role.SERIF || h.getRole() == Role.POMOCNIK).toArray(Hrac[]::new);
            poradi[1] = hra.getHraci().stream().filter(h -> h.getRole() == Role.ODPADLIK).toArray(Hrac[]::new);
            poradi[2] = hra.getHraci().stream().filter(h -> h.getRole() == Role.BANDITA).toArray(Hrac[]::new);
        }

        if (!hraSkoncila && poradi != null) {
            hraSkoncila = true;
            // OPRAVA: Vyčistíme pole od prázdných rolí (např. když chybí odpadlík nebo pomocník)
            Hrac[][] vycistenePoradi = Arrays.stream(poradi)
                    .filter(skupina -> skupina.length > 0)
                    .toArray(Hrac[][]::new);

            // Pošleme komunikátoru jen ty skupiny hráčů, které opravdu existují
            hra.getKomunikator().posliVysledky(vycistenePoradi);
            hra.getKomunikator().posliKonecHry();
        }
        
        Hrac vultureSam = hra.getHrajiciHraci().stream().filter(h->h.getPostava().equals(JednoduchePostavy.VULTURE_SAM)).findFirst().orElse(null);

            
        List<Karta> karty = komu.getKarty();
        for (Karta karta : karty) {
            if (vultureSam != null) {
                vultureSam.getKarty().add(karta);
                hra.getKomunikator().posliOdebraniKarty(komu, karta);
                hra.getKomunikator().posliZmenuPoctuKaret(komu);
                hra.getKomunikator().posliZmenuPoctuKaret(vultureSam);
                hra.getKomunikator().posliNovouKartu(vultureSam, karta);
            }else{
                hra.getOdhazovaciBalicek().vratNahoru(karta);
                hra.getKomunikator().posli(komu, "odehrat:" + komu.getId() + "," + karta.toJSON());
                hra.getKomunikator().posliSpaleniKarty(komu, karta);
            }
        }
        karty.clear();

        List<Karta> vylozene = new ArrayList<>(komu.getVylozeneKarty());
        for (Karta karta : vylozene) {
            if (karta instanceof VylozitelnaKarta) {
                komu.odeberVylozenouKartu((VylozitelnaKarta) karta);
            } else {
                hra.getKomunikator().posliSpaleniVylozenéKarty(karta, komu);
            }
            
            if (vultureSam != null) {
                vultureSam.getKarty().add(karta);
                hra.getKomunikator().posliZmenuPoctuKaret(vultureSam);
                hra.getKomunikator().posliNovouKartu(vultureSam, karta);
            } else {
                hra.getOdhazovaciBalicek().vratNahoru(karta);
            }
        }
        
        if (komu.getPostava() != null) {
            komu.getPostava().odebraniPostavy(komu);
        }
        komu.getEfekty().clear();
        
        hra.getKomunikator().posliZmenuPoctuKaret(komu);
                 
    }

    @Override
    public boolean hracChceUkoncitTah(Hrac kdo) {
        int maxKaret = Integer.MAX_VALUE;
        if ("AKTUALNI_ZIVOTY".equals(limitKaret)) {
            maxKaret = kdo.getZivoty() > 0 ? kdo.getZivoty() : kdo.getMaximumZivotu();
        } else if ("MAX_ZIVOTY".equals(limitKaret)) {
            maxKaret = kdo.getMaximumZivotu();
        } else if ("BEZ_LIMITU".equals(limitKaret)) {
            maxKaret = Integer.MAX_VALUE;
        }

        if (kdo.getKarty().size() > maxKaret) {
            hra.getKomunikator().posliRychleOznameni("$bang.notification.too_many_cards", kdo);
            return false;
        }
        
        if (kdo.jeNaTahu()) {
            kdo.konecTahu();
            uzZahralBang = false;
            return true;
        }
        
        return false;
    }

    @Override
    public boolean hracChceLiznout(Hrac kdo) {
        if(kdo.getPostava().equals(JednoduchePostavy.SUZY_LAFAYTTE) && kdo.getKarty().isEmpty()){
            kdo.lizni();
            return true;
        }
        return false; //Hráč si při bangu nesmí lízat kdy se mu zachce.
    }

    @Override
    public void pripravBalicek(Balicek<Karta> balicek) {
        // Základní časté
        for (int i = 0; i < 25; i++) {
            balicek.vratNahoru(new Bang(hra, balicek));

        }
        for (int i = 0; i < 12; i++) {
            balicek.vratNahoru(new Vedle(hra, balicek));
        }
        for (int i = 0; i < 6; i++) {
            balicek.vratNahoru(new Pivo(hra, balicek));
        }

        // Karty, které jsou v balíčku 4x 
        for (int i = 0; i < 4; i++) {
            balicek.vratNahoru(new CatBalou(hra, balicek));
            balicek.vratNahoru(new Panika(hra, balicek));
        }

        // Karty, které jsou v balíčku 3x 
        for (int i = 0; i < 3; i++) {
            balicek.vratNahoru(new Duel(hra, balicek));
            balicek.vratNahoru(new Schofield(hra, balicek));
            balicek.vratNahoru(new Vezeni(hra, balicek));
        }

        // Karty, které jsou v balíčku 2x 
        for (int i = 0; i < 2; i++) {
            balicek.vratNahoru(new Barel(hra, balicek));
            balicek.vratNahoru(new Dostavnik(hra, balicek));
            balicek.vratNahoru(new Mustang(hra, balicek));
            balicek.vratNahoru(new Volcanic(hra, balicek));
            balicek.vratNahoru(new Indiani(hra, balicek));
            balicek.vratNahoru(new Hokynarstvi(hra, balicek));
        }

        // --- Unikátní a silné karty (pouze 1x v balíčku) 
        balicek.vratNahoru(new Kulomet(hra, balicek)); 
        balicek.vratNahoru(new WellsFargo(hra, balicek));
        balicek.vratNahoru(new Remington(hra, balicek));
        balicek.vratNahoru(new RevCarabine(hra, balicek));
        balicek.vratNahoru(new Winchester(hra, balicek));
        balicek.vratNahoru(new Hledi(hra, balicek)); 
        balicek.vratNahoru(new Salon(hra, balicek));
        balicek.vratNahoru(new Dynamit(hra, balicek));

        balicek.zamichej();
    }

    @Override
    public void zacalTah(Hrac komu) {
        
        // Pokud má hráč vyložené vězení, nelízat (vyhodnocuje se na začátku tahu před lízáním)
        if (komu.getVylozeneKarty() != null && komu.getVylozeneKarty().stream().anyMatch(k -> k instanceof Vezeni)) {
            return;
        }
        
        if (komu.getPostava() instanceof LizaciPostava) {
            ((LizaciPostava) komu.getPostava()).lizniNaZacatkuTahu(komu, hra);
            return;
        }
        komu.lizni();
        komu.lizni();
    }

    @Override
    public void skoncilTah(Hrac komu) {
        //zatím nic
    }

    @Override
    public boolean muzeSpalit(Karta co) {
        if (co instanceof Vezeni) {
            return false;
        }
        return true;
    }
    
    @Override
    public void poSpusteniHry() {
        List<Role> role = new ArrayList<>(Role.poleRoliBangu(hra.getHraci().size()));
        Collections.shuffle(role);
        
        for (int i = 0; i < role.size(); i++) {
            hra.getHraci().get(i).priraditRoliNaZacatkuHry(role.get(i));
        }
        
    }

    @Override
    public void pripravitHrace(Hrac hrac) {
        int maxZivotu = hrac.getPostava().getMaximumZivotu();
        if (hrac.getRole() == Role.SERIF) {
            hra.getKomunikator().posliVsem("noveJmeno:" + hrac.getId() + ",✪ " + hrac.getJmeno() );
            maxZivotu += 1;
        }
        if (rychlaHra && maxZivotu > 1) {
            maxZivotu -= 1;
        }
        hrac.setMaximumZivotu(maxZivotu);
        
        for (int i = 0; i < maxZivotu; i++) {
            hrac.lizni();
        }
        
        hrac.setZivoty(maxZivotu);
    }

    @Override
    public boolean muzeVylozit(Hrac kdo, VylozitelnaKarta co) {
        Karta kontrolovanaKarta = (Karta) co;
        return kdo.getVylozeneKarty().stream().noneMatch(karta -> karta.getJmeno().equals(kontrolovanaKarta.getJmeno()));
    }
    
    @Override
    public void pripravBalicekPostav(java.util.Stack<cz.honzaa.bang.sdk.Postava> balicekPostav){

        for (int i = 0; i < 2; i++) {
            balicekPostav.add(new RoseDoolan());
            balicekPostav.add(new PaulRegret());
            balicekPostav.add(JednoduchePostavy.WILLY_THE_KID);
            balicekPostav.add(JednoduchePostavy.VULTURE_SAM);
            balicekPostav.add(JednoduchePostavy.SUZY_LAFAYTTE);
            balicekPostav.add(JednoduchePostavy.NESMRTELNY_BILL);
            balicekPostav.add(new KitCarlson());
            balicekPostav.add(new SidKetchum(hra));
            balicekPostav.add(new BartCassidy());
            balicekPostav.add(new Jourdonnais());
            balicekPostav.add(new WildWill());
            
        }

        Collections.shuffle(balicekPostav);
    }
    
    @Override
    public cz.honzaa.bang.sdk.UIPrvek[] getViditelnePrvky() {
        return cz.honzaa.bang.sdk.UIPrvek.values();
    }
    
    @Override
    public boolean muzeZahrat(Karta co, Hrac kdo) {
        return true; // V bangu lze hrát jakoukoli kartu, pokud jsou splněny specifické podmínky v samotné kartě
    }
    
    @Override
    public String getVychoziZadniObrazek() {
        return "zezadu";
    }
    
    public int vzdalenost(Hrac od, Hrac k){
        return 0;
    }

    @Override
    public void spustitPrvniTah(SpravceTahu spravceTahu) {
        boolean maSerifa = hra.getHraci().stream().anyMatch(h -> h.getRole() == Role.SERIF);
        if (maSerifa) {
            spravceTahu.dalsiHracPodleRole(Role.SERIF);
        } else {
            List<Hrac> hraci = spravceTahu.getHrajiciHraci();
            if (!hraci.isEmpty()) {
                Hrac nahodny = hraci.get(new java.util.Random().nextInt(hraci.size()));
                spravceTahu.dalsiHracPodlePodminky(h -> h.equals(nahodny));
            } else {
                spravceTahu.dalsiHracSUpozornenim();
            }
        }
    }
    
    /**
     * Pokusí se zastřelit hráče naKoho, ale nechá ho použít barel a vedle.
     * @param kym kdo ho vyvolal
     * @param naKoho kdo bude zastřelen
     * @param poUtoku co udělat po útoku <naKoho, úspěch>
     */
    public void vyvolejAkciBang(Hrac kym, Hrac naKoho, BiConsumer<Hrac, Boolean> poUtoku){
        List<BarelEfekt> barely = naKoho.getEfekty().stream()
                .filter(e -> e instanceof BarelEfekt)
                .map(e -> (BarelEfekt) e)
                .toList();

        vyresitBarely(kym, naKoho, barely, 0, poUtoku);
    }

    /**
     * Postupně vyhodnocuje efekty barelu.
     * Pokud některý barel uspěje, útok je odvrácen a další barely se nevyhodnocují.
     * Pokud všechny selžou, pokračuje se na vyžádání karty Vedle nebo zásah.
     */
    private void vyresitBarely(Hrac kym, Hrac naKoho, List<BarelEfekt> barely, int index, BiConsumer<Hrac, Boolean> poUtoku) {
        if (index >= barely.size()) {
            vyresitVedleNeboZasah(kym, naKoho, false, poUtoku);
            return;
        }

        BarelEfekt barel = barely.get(index);
        boolean zachranen = barel.aktivovat(hra, naKoho);

        Runnable pokracovani = () -> {
            synchronized (hra) {
                if (zachranen) {
                    vyresitVedleNeboZasah(kym, naKoho, true, poUtoku);
                } else {
                    vyresitBarely(kym, naKoho, barely, index + 1, poUtoku);
                }
            }
        };

        if (barelProdlevaMs <= 0) {
            pokracovani.run();
        } else {
            new Timer(true).schedule(new TimerTask() {
                @Override
                public void run() {
                    pokracovani.run();
                }
            }, barelProdlevaMs);
        }
    }
    
    /**
     * Pomocná metoda pro vyvolejAkciBang, která se volá po kontrole barelu.
     * @param kym
     * @param naKoho
     * @param zachranenBarelem
     * @param poUtoku 
     */
    private void vyresitVedleNeboZasah(Hrac kym, Hrac naKoho, boolean zachranenBarelem, BiConsumer<Hrac, Boolean> poUtoku) {
        if (!zachranenBarelem) {
            List<Karta> vedleNaKoho = naKoho.getKarty().stream()
                    .filter(k -> k instanceof Vedle)
                    .collect(java.util.stream.Collectors.toList());

            if (!vedleNaKoho.isEmpty()) {
                vedleNaKoho.add(ZastupnaKarta.getZivot());
                hra.getKomunikator().posliStavovouZpravu(ZpravoveUtils.lokalizuj("bang.status.can_play_missed", "target", naKoho.getJmeno()));
                
                hra.getKomunikator().pozadejOKarty(naKoho, vedleNaKoho, ZpravoveUtils.lokalizuj("bang.dialog.missed_choice", "attacker", kym.getJmeno()), 1, 1, false)
                        .thenAccept(id -> {
                            int idInt;
                            try {
                                idInt = Integer.parseInt(id);
                            } catch (NumberFormatException ex) {
                                hra.getKomunikator().posliChybu(kym, Chyba.CHYBA_PROTOKOLU);
                                
                                // Při špatně napsané odpovědi (může nastat jen ručním zásahem do protokolu) se vedle nepočítá.
                                naKoho.odeberZivot();
                                poUtoku.accept(naKoho,true);
                                return;
                            }

                            if (idInt == ZastupnaKarta.getZivot().getId()) {
                                hra.getKomunikator().posliRychleOznameniVsem("$bang.notification.hit", null);
                                naKoho.odeberZivot();
                            } else {
                                for (Karta karta : vedleNaKoho) {
                                    if (karta.getId() == idInt) {
                                        naKoho.getKarty().remove(karta);
                                        hra.getOdhazovaciBalicek().vratNahoru(karta);
                                        hra.getKomunikator().posliOdebraniKarty(naKoho, karta);
                                        hra.getKomunikator().posliZmenuPoctuKaret(naKoho);
                                        hra.getKomunikator().posliRychleOznameniVsem("$bang.notification.missed", null);
                                        
                                        if(karta instanceof OpetovnaPalba){
                                            vyvolejAkciBang(naKoho, kym, poUtoku);
                                            return;
                                        }
                                        break;
                                    }
                                }
                            }
                            
                            // Využil vedle
                            poUtoku.accept(naKoho, false);
                            hra.getKomunikator().posliStavovouZpravu("");
                        });
            } else {
                // Nemá ani barel, ani Vedle, přichází o život
                hra.getKomunikator().posliRychleOznameniVsem("$bang.notification.hit", null);
                naKoho.odeberZivot();
                poUtoku.accept(naKoho, true);
            }
        } else {
            // Byl zachráněn barelem
            poUtoku.accept(naKoho, false);
        }
    }
    
    
    public boolean fungujePivoVzdy() {
        return pivoFungujeVzdy;
    }

    public boolean jeOmezenyPocetKaret() {
        return !"BEZ_LIMITU".equals(limitKaret);
    }

    public String getLimitKaret() {
        return limitKaret;
    }

    public boolean isRychlaHra() {
        return rychlaHra;
    }
    
    public void setUzZahralBang(boolean uzZahralBang) {
        this.uzZahralBang = uzZahralBang;
    }

    public boolean UzZahralBang() {
        return uzZahralBang;
    }
    
    
    /**
     * Mělo by se volat pokud hráč chce hrát kartu, která se počítá do limitu počtu zahraných
     * karet Bang na kolo. Pokud má hráč kartu, která mu umožní tento limit překonat, tak se
     * ho nechá hrát vždy zahrát (vrátí true), pokud ještě žádný Bang nezahrál tak také vrátí
     * true a příště ve stejném kole už vrátí false. Řeší vymazání limitu po zkončení tahu i
     * speciální karty.
     * 
     * @param kym kým je karta zahraná
     * @return zda se karta má povolit zahrát
     */
    public boolean pokusZahratKartuDoLimituKaretBang(Hrac kym){
        boolean maVolcanic = kym.getEfekty().stream()
                .filter(e -> e instanceof Zbran)
                .anyMatch(e -> ((Zbran) e).umoznujeBangBezLimitu());

        if (!maVolcanic && kym.getPostava() != JednoduchePostavy.WILLY_THE_KID) {
            if (UzZahralBang()) {
                return false; //Nemůže zahrát 2 bangy
            }
            setUzZahralBang(true);
        }
        return true;
    }

    
}
