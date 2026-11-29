/*
 * Click nbfs://nbhost/SystemFileSystem/Templates/Licenses/license-default.txt to change this license
 * Click nbfs://nbhost/SystemFileSystem/Templates/Classes/Class.java to edit this template

Toto je domácí verze souborů z programování.
 */
package cz.honzaa.bang.pluginy.prsi;

/**
 *
 * @author honza
 */
import cz.honzaa.bang.sdk.Balicek;
import cz.honzaa.bang.sdk.HerniBot;
import cz.honzaa.bang.sdk.UIPrvek;
import cz.honzaa.bang.sdk.HerniPravidla;
import cz.honzaa.bang.sdk.Hra;
import cz.honzaa.bang.sdk.Hrac;
import cz.honzaa.bang.sdk.Karta;
import cz.honzaa.bang.sdk.konfigurace.HerniKonfigurace;
import cz.honzaa.bang.sdk.konfigurace.KonfiguracniPolozka;
import cz.honzaa.bang.sdk.konfigurace.KonfiguracniSchema;
import java.util.ArrayList;
import java.util.List;



public class PravidlaPrsi implements HerniPravidla{
    private final Hra hra;
    private int pocetKaretNaLiznuti;
    private List<Hrac> poradiVyher = new ArrayList<>();  // Pořadí končících hráčů
    private boolean hraSkoncila = false;

    private boolean cervenaZaCtyri = true;
    private int pocetZacatecnichKaret = 4;

    public PravidlaPrsi(Hra hra) {
        this.hra = hra;
        pocetKaretNaLiznuti = 0;
    }

    @Override
    public KonfiguracniSchema getKonfiguracniSchema() {
        return (new KonfiguracniSchema()).pridejSekci("pravidla", "$prsi.config.section_rules", s -> s
                .polozka(KonfiguracniPolozka.bool("CERVENA_ZA_CTYRY", "$prsi.config.cervena_za_ctyri_nazev")
                    .popis("$prsi.config.cervena_za_ctyri_popis")
                    .vychozi(this.cervenaZaCtyri))
                .polozka(KonfiguracniPolozka.cislo("POCET_KARET", "$prsi.config.pocet_karet_nazev")
                    .popis("$prsi.config.pocet_karet_popis")
                    .vychozi(this.pocetZacatecnichKaret)
                    .jednotka("$prsi.config.unit_cards")
                    .rozsah(4, 10, 1))
        );
    }

    @Override
    public void aplikujKonfiguraci(HerniKonfigurace konfigurace) {
        if (konfigurace == null) {
            return;
        }
        this.cervenaZaCtyri = konfigurace.getBoolean("CERVENA_ZA_CTYRY", this.cervenaZaCtyri);
        this.pocetZacatecnichKaret = konfigurace.getInt("POCET_KARET", this.pocetZacatecnichKaret);
    }

    public boolean isCervenaZaCtyri() {
        return cervenaZaCtyri;
    }

    public int getPocetZacatecnichKaret() {
        return pocetZacatecnichKaret;
    }
    
    
    

    @Override
    public void poOdehrani(Hrac kym) {
        Karta vrchni = hra.getOdhazovaciBalicek().nahledni();
        if (vrchni instanceof PrsiSvrsek && ((PrsiSvrsek) vrchni).isCekaNaBarvu()) {
            // Hráč zahrál svrška a vybírá barvu. Tah posune on sám z callbacku.
        } else {
            hra.getSpravceTahu().dalsiHracSUpozornenim();
        }

        if(kym.getKarty().isEmpty()){
            // Hráč skončil - přidej ho do pořadí
            poradiVyher.add(kym);
            hra.getSpravceTahu().vyraditHrace(kym);
            
            int pocetZbyvajicichHracu = hra.getHraci().size() - poradiVyher.size();
            
            // Pokud zbyl jen jeden hráč, tak hra skončila
            if(pocetZbyvajicichHracu <= 1){
                ukoncitHru();
            }
        }
    }

    @Override
    public void dosliZivoty(Hrac komu) {
        //Nezájem, nic jako životy prší nemá
    }

    @Override
    public boolean hracChceUkoncitTah(Hrac kdo) {
        return false; //Hráč nemůže jen tak říct, že přeskakuje tah
    }

    @Override
    public boolean hracChceLiznout(Hrac kdo) {
        Karta vrchni = hra.getOdhazovaciBalicek().nahledni();
        if (vrchni instanceof PrsiSvrsek && ((PrsiSvrsek) vrchni).isCekaNaBarvu()) {
            return false; // Nikdo nemůže lízat, dokud se nevybere barva
        }
        
        System.out.println("někdo chce lízat. pocetKaretNaLiznuti="+pocetKaretNaLiznuti);
        if(kdo.jeNaTahu()){
            if(pocetKaretNaLiznuti != 0){
                for (int i = 0; i < pocetKaretNaLiznuti; i++) {
                    kdo.lizni();
                }
                pocetKaretNaLiznuti = 0;
            }else{
                kdo.lizni();
            }
            kdo.konecTahu();
            return true;
        }else{
            return false;
        }
    }
    
    @Override
    public void pripravBalicek(Balicek<Karta> balicek){     
        for(PrsiBarva barva : PrsiBarva.values()){
            balicek.vratNahoru(new PrsiSedmicka(hra, balicek, barva,this));            
            balicek.vratNahoru(new PrsiEso(hra, balicek, barva, PrsiHodnota.ESO));
            balicek.vratNahoru(new PrsiKarta(hra, balicek, barva, PrsiHodnota.OSMA));
            balicek.vratNahoru(new PrsiKarta(hra, balicek, barva, PrsiHodnota.DEVITKA));
            balicek.vratNahoru(new PrsiKarta(hra, balicek, barva, PrsiHodnota.DESITKA));
            balicek.vratNahoru(new PrsiKarta(hra, balicek, barva, PrsiHodnota.KRAL));
            balicek.vratNahoru(new PrsiKarta(hra, balicek, barva, PrsiHodnota.SPODEK));
            balicek.vratNahoru(new PrsiSvrsek(hra, balicek, barva, PrsiHodnota.SVRSEK));
        }
        balicek.zamichej();
        
    }

    @Override
    public UIPrvek[] getViditelnePrvky() {
        return new UIPrvek[] {
            UIPrvek.ODHAZOVACI_BALICEK,
            UIPrvek.DOBIRACI_BALICEK,
        };
    }
    
    public void zahranaSedmicka(boolean cervena){
        if (cervena && cervenaZaCtyri) {
            pocetKaretNaLiznuti += 4;
        } else {
            pocetKaretNaLiznuti += 2;
        }
    }

    @Override
    public void poSpusteniHry() {/*
        Karta vrchni = hra.getBalicek().lizni();
        hra.getOdhazovaciBalicek().vratNahoru(vrchni);
        ((HratelnaKarta) vrchni).odehrat(hra.getSpravceTahu().getNaTahu());
        hra.getSpravceTahu().dalsiHracSUpozornenim();
        hra.getKomunikator().posliVsem("odehrat:-1|" + vrchni.toJSON());*/

        PrsiKarta karta = (PrsiKarta) hra.otocVrchniKartu();
        while (karta != null && karta.getHodnota() == PrsiHodnota.SVRSEK) {
            karta = (PrsiKarta) hra.otocVrchniKartu();
        }
    }

    private enum StavSedmicky{
        ZADNY, ZAHRANA
    }

    @Override
    public boolean muzeZahrat(Karta co, Hrac kdo) {
        Karta vrchni = hra.getOdhazovaciBalicek() != null ? hra.getOdhazovaciBalicek().nahledni() : null;
        if (vrchni instanceof PrsiSvrsek && ((PrsiSvrsek) vrchni).isCekaNaBarvu()) {
            return false; // Nikdo nemůže hrát, dokud se nevybere barva
        }
        
        //Pokud se má lízat na sedmičku, tak se nemůže hrát nic jiného.
        if (pocetKaretNaLiznuti > 0) {
            return co instanceof PrsiSedmicka;
        }

        if (co instanceof PrsiSvrsek) {
            return true;
        }

        if (vrchni instanceof PrsiKarta && co instanceof PrsiKarta) {
            PrsiKarta vrchniPrsi = (PrsiKarta) vrchni;
            PrsiKarta hranaPrsi = (PrsiKarta) co;
            return (vrchniPrsi.getBarva() != null && vrchniPrsi.getBarva().equals(hranaPrsi.getBarva())) ||
                   (vrchniPrsi.getHodnota() != null && vrchniPrsi.getHodnota().equals(hranaPrsi.getHodnota()));
        }
        return true;
    }
    
    @Override
    public void pripravitHrace(Hrac hrac){
        for (int i = 0; i < pocetZacatecnichKaret; i++) {
            hrac.lizni();
        }
    }
    
    /**
     * Ukončí hru a pošle výsledky hráčům.
     * Vytvoří 2D pole kde každá řada je jedno umístění a obsahuje hráče na tom místě. 
     */
    private void ukoncitHru(){
        if (hraSkoncila) {
            return;
        }
        hraSkoncila = true;
        List<Hrac> zbyvajici = new ArrayList<>();
        for(Hrac hrac : hra.getHraci()){
            if(!poradiVyher.contains(hrac)){
                zbyvajici.add(hrac);
            }
        }
        
        Hrac[][] vysledky = new Hrac[poradiVyher.size() + (zbyvajici.isEmpty() ? 0 : 1)][];
        
        for(int i = 0; i < poradiVyher.size(); i++){
            vysledky[i] = new Hrac[]{poradiVyher.get(i)};
        }
        
        if(zbyvajici.size() > 0){
            vysledky[poradiVyher.size()] = new Hrac[zbyvajici.size()];
            for(int i = 0; i < zbyvajici.size(); i++){
                vysledky[poradiVyher.size()][i] = zbyvajici.get(i);
            }
        }
        
        hra.getKomunikator().posliVysledky(vysledky);
        hra.getKomunikator().posliKonecHry();
        hra.ukoncit();
    }

    @Override
    public String getVychoziZadniObrazek() {
        return "marias/zezadu";
    }

    @Override
    public HerniBot vytvorBota(Hra hra, Hrac hrac) {
        return new PrsiBot();
    }

    @Override
    public boolean podporujeBoty() {
        return true;
    }

    @Override
    public int getMaximalniPocetBotu() {
        return 4;
    }
}

