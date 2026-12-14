/*
 * Click nbfs://nbhost/SystemFileSystem/Templates/Licenses/license-default.txt to change this license
 * Click nbfs://nbhost/SystemFileSystem/Templates/Classes/Class.java to edit this template

Toto je domácí verze souborů z programování.
 */
package cz.honzaa.bang;

import cz.honzaa.bang.sdk.PovolenePluginu;
import cz.honzaa.bang.sdk.Efekt;
import cz.honzaa.bang.sdk.VylozitelnaKarta;
import cz.honzaa.bang.sdk.Chyba;
import cz.honzaa.bang.sdk.Hra;
import cz.honzaa.bang.sdk.Hrac;
import cz.honzaa.bang.sdk.HratelnaKarta;
import cz.honzaa.bang.sdk.JsonUtils;
import cz.honzaa.bang.sdk.Karta;
import cz.honzaa.bang.sdk.HerniBot;
import cz.honzaa.bang.sdk.KomunikatorHry;
import cz.honzaa.bang.sdk.NejdeZahratException;
import cz.honzaa.bang.sdk.Postava;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Třída reprezentující jednoho hráče.
 * @author honza
 */
public class HracImp implements cz.honzaa.bang.sdk.Hrac{
    private static final Logger logger = LoggerFactory.getLogger(HracImp.class);
    private int zivoty;
    private int  maximumZivotu;
    private cz.honzaa.bang.sdk.Postava postava = null;
    //private KartyVRuce karty;
    private List<Karta> karty = new ArrayList<>();
    private List<Karta> vylozeneKarty = new ArrayList<>();
    private List<Efekt> efekty = new ArrayList<>();
    private cz.honzaa.bang.sdk.Role role;
    private String jmeno;
    private cz.honzaa.bang.sdk.Postava[] postavyNaVyber;
    private Hra hra;
    private final int id;
    private static int nextId = 0;
    private boolean jeBot;
    private HerniBot botInstance;
 

    
    public HracImp(Hra hra){
        this(hra, false);
    }
    
    public HracImp(Hra hra, boolean jeBot){
        this.hra = hra;
        this.jeBot = jeBot;
        jmeno = "nepojmenovaný hráč";
        id = nextId;
        nextId++;
    }
    
    
    public void zajistiPostavu() {
        if (postava == null) {
            if (postavyNaVyber != null && postavyNaVyber.length > 0) {
                setPostava(postavyNaVyber[0]);
            } else {
                setPostava(PostavaImp.TESTOVACI);
            }
        }
    }

    public void poZahajeniHry(){
        hra.getKomunikator().posliZmenuPoctuZivotu(this);
        zajistiPostavu();
    }
    
    /**
     * Přiřadí roli na začátku hry.
     * @param role
     */
    @Override
    public void priraditRoliNaZacatkuHry(cz.honzaa.bang.sdk.Role role) {
        this.role = role;
        hra.getKomunikator().posli(this, "role:"+role.name());
        
    }
    
    /**
     * Nechá hráče vybrat z postav.
     * @param p1 postava na výběr
     * @param p2 postava na výběr
     */
    @Override
    public void vyberZPostav(cz.honzaa.bang.sdk.Postava p1, cz.honzaa.bang.sdk.Postava p2){
        postavyNaVyber = new cz.honzaa.bang.sdk.Postava[]{p1,p2};
        
        //vytvoří json ve formátu vyberPostavu[{"jmeno":"jmeno","popis":"popis"},..]
        StringBuilder sb = new StringBuilder("vyberPostavu:[{\"jmeno\":\"");
        sb.append(p1.getJmeno());
        sb.append("\",\"obrazek\":\"");
        sb.append(p1.name());
        sb.append("\",\"popis\":\"");
        sb.append(p1.getPopis());
        sb.append("\",\"zivoty\":\"");
        sb.append(p1.getMaximumZivotu());
        sb.append("\"},{\"jmeno\":\"");
        sb.append(p2.getJmeno());
        sb.append("\",\"obrazek\":\"");
        sb.append(p2.name());
        sb.append("\",\"popis\":\"");
        sb.append(p2.getPopis());
        sb.append("\",\"zivoty\":\"");
        sb.append(p2.getMaximumZivotu());
        sb.append("\"}]");

        hra.getKomunikator().posli(this,sb.toString());
    }
     
    /**
     * Odebere hráči život a upozorní na to ostatní. Obsahuje kontrolu smrti i
     * přebytku životů.
     *
     * @return odebral se život úspěšně
     */
    @Override
    @PovolenePluginu
    public boolean odeberZivot() {
        // Nejdřív kontrolujeme, jestli hráč už je mrtvý
        if (zivoty <= 0) {
            // Hráč je už mrtvý, nic se nedělá
            hra.getHerniPravidla().dosliZivoty(this);
            hra.getKomunikator().posliZmenuPoctuZivotu(this);

            return false;
        }
        
        // Odečteme jeden život
        zivoty--;
        hra.getKomunikator().posliZmenuPoctuZivotu(this);
        
        // Událost po ztrátě života pro efekty tohoto hráče
        for (Efekt e : new ArrayList<>(efekty)) {
            e.poZtrateZivota(hra, this);
        }
        
        // Pokud hráč právě zemřel (zivoty <= 0), upozorni efekty všech hráčů
        if (zivoty <= 0) {
            for (Hrac hr : hra.getHraci()) {
                for (Efekt e : hr.getEfekty()) {
                    e.poZabitiKohokoliv(hr, this);
                }
            }
            hra.getHerniPravidla().dosliZivoty(this);
        }
        
        return zivoty > 0; // vrátí true pokud je hráč ještě naživu
    }

    /**
     * Přidá hráči život a upozorní na to ostatní. Obsahuje kontrolu smrti i
     * přebytku životů.
     *
     * @return přidal se život úspěšně.
     */
    @Override
    @PovolenePluginu
    public boolean pridejZivot() {
        if (zivoty >= maximumZivotu) {
            return false; 
        } else {
            zivoty++;
            hra.getKomunikator().posliZmenuPoctuZivotu(this);
            return true;
        }
        
    }
    
    @Override
    @PovolenePluginu
    public int getZivoty() {
        return zivoty;
    }
    
    @Override
    @PovolenePluginu
    public void setZivoty(int zivoty){
        this.zivoty = zivoty;
        hra.getKomunikator().posliZmenuPoctuZivotu(this);
    }

    @Override
    @PovolenePluginu
    public int getMaximumZivotu() {
        return maximumZivotu;
    }

    @Override
    @PovolenePluginu
    public cz.honzaa.bang.sdk.Role getRole() {
        return role;
    }

    @Override
    @PovolenePluginu
    public cz.honzaa.bang.sdk.Postava getPostava() {
        return postava;
    }    

    @Override
    @PovolenePluginu
    public List<Karta> getKarty() {
        return karty;
    }

    @Override
    @PovolenePluginu
    public int getId() {
        return id;
    }

    @Override
    @PovolenePluginu
    public String getJmeno() {
        return jmeno;
    }

    @Override
    @PovolenePluginu
    public void setJmeno(String jmeno) {
        if (jmeno == null) {
            jmeno = "";
        }
        // Nahradit čárky a nové řádky, aby se nerozbil protokol v 'noveJmeno:id,jmeno'
        jmeno = jmeno.replace(",", " ").replace("\n", " ").replace("\r", "").trim();
        this.jmeno = jmeno;
        hra.getKomunikator().posliZmenuJmena(this);
    }
    
    @Override
    @PovolenePluginu
    public boolean jeNaTahu(){
        if (hra.getSpravceTahu() == null) {
            return false;
        }
        Hrac naTahu = hra.getSpravceTahu().getNaTahu();
        return naTahu != null && naTahu.equals(this);
    }
    
    @Override
    @PovolenePluginu
    public void setMaximumZivotu(int maximumZivotu) {
        this.maximumZivotu = maximumZivotu;
    }

    @Override
    @PovolenePluginu
    public Postava setPostava(cz.honzaa.bang.sdk.Postava postava) {
        Postava stara = this.postava;
        if(postava != null){
            postava.odebraniPostavy(this);
        }
        this.postava = postava;
        postava.pridaniPostavy(this);
        hra.getKomunikator().posliZmenuPostavy(this);
        
        return stara;
    }

    @Override
    @PovolenePluginu
    public void setRole(cz.honzaa.bang.sdk.Role role) {
        this.role = role;
        hra.getKomunikator().posli(this, "role:" + role.name());
    }

    @Override
    @PovolenePluginu
    public Hra getHra() {
        return hra;
    }
    
    /**
     * Nastaví hráčovu postavu.
     * @param jmeno name() postavy.
     */
    public void setPostava(String jmeno){
        for (cz.honzaa.bang.sdk.Postava postava : postavyNaVyber) {
            if(postava.name().equals(jmeno)){
                setPostava(postava);
                return;
            }
        }
        hra.getKomunikator().posliChybu(this, Chyba.POSTAVA_NENI_NA_VYBER);
    }

    public void posliVyberPostav() {
        if (postavyNaVyber == null || postavyNaVyber.length < 2) return;
        cz.honzaa.bang.sdk.Postava p1 = postavyNaVyber[0];
        cz.honzaa.bang.sdk.Postava p2 = postavyNaVyber[1];
        StringBuilder sb = new StringBuilder("vyberPostavu:[{\"jmeno\":\"");
        sb.append(p1.getJmeno());
        sb.append("\",\"obrazek\":\"");
        sb.append(p1.name());
        sb.append("\",\"popis\":\"");
        sb.append(p1.getPopis());
        sb.append("\",\"zivoty\":\"");
        sb.append(p1.getMaximumZivotu());
        sb.append("\"},{\"jmeno\":\"");
        sb.append(p2.getJmeno());
        sb.append("\",\"obrazek\":\"");
        sb.append(p2.name());
        sb.append("\",\"popis\":\"");
        sb.append(p2.getPopis());
        sb.append("\",\"zivoty\":\"");
        sb.append(p2.getMaximumZivotu());
        sb.append("\"}]");

        hra.getKomunikator().posli(this, sb.toString());
    }

    /**
     *  Upozorní hráče na změnu zahájení tahu. Nemělo by se volat jinde, než ve společnosti správce tahů, jinak by mohli být klienti zmatení.
     */
    @Override
    public void zahajitTah() {
        logger.info("Zahájen tah pro hráče: {}", getJmeno());
        hra.getKomunikator().posli(this, "tvujTahZacal");
        hra.getKomunikator().posliZahajeniTahu(this);
        // Spuštění efektů na začátku tahu
        
        for (Efekt e : new ArrayList<>(efekty)) {
            e.naZacatekTahu(hra, this);
            if (!jeNaTahu() || !jeZivy()) {
                return;
            }
        }
        if (!jeNaTahu() || !jeZivy()) {
            return;
        }
        if (hra.getHerniPravidla() != null) {
            hra.getHerniPravidla().zacalTah(this);
        }

        if (jeBot && botInstance != null) {
            naplanujTahBota();
        }
    }

    private static long defaultBotDelayMs = Long.getLong("bang.bot.delay", 1500);

    public static void setDefaultBotDelayMs(long delay) {
        defaultBotDelayMs = delay;
    }

    public static long getDefaultBotDelayMs() {
        return defaultBotDelayMs;
    }

    public void naplanujTahBota() {
        naplanujTahBota(defaultBotDelayMs);
    }

    public void naplanujTahBota(long delayMs) {
        if (botInstance == null || !jeBot) {
            return;
        }
        CompletableFuture.delayedExecutor(delayMs, TimeUnit.MILLISECONDS).execute(() -> {
            try {
                if (jeNaTahu()) {
                    botInstance.naTahu(hra, this);
                }
            } catch (Exception ex) {
                logger.error("Chyba při vykonávání tahu bota {}: {}", getJmeno(), ex.getMessage(), ex);
            }
        });
    }
    
    /**
     * Spustit, pokud hráč odehraje kartu. najde kartu, dá jí na odhazovací balíček a provede její efekt.
     * @param id id karty
     */
    @Override
    public void odehranaKarta(String id) {
        int idKarty;
        try{
            idKarty = Integer.parseInt(id);
        }catch(NumberFormatException ex){
            hra.getKomunikator().posliChybu(this, Chyba.KARTA_NEEXISTUJE);
            return;
        }
        Hrac naTahu = hra.getSpravceTahu() != null ? hra.getSpravceTahu().getNaTahu() : null;
        if(naTahu == null || !naTahu.equals(this)){
            hra.getKomunikator().posliChybu(this, Chyba.NEJSI_NA_TAHU);
            return;
        }
        for (Karta karta  : karty) {
            if(karta.getId() == idKarty){
                if (karta instanceof HratelnaKarta ) {
                    HratelnaKarta hratelna = (HratelnaKarta) karta;
                    try {
                        if(hra.getHerniPravidla().muzeZahrat(karta, this)){
                            if(hratelna.odehrat(this)){ //provede efekt karty, karta zkontroluje jestli je hratelna v tomto kontextu.

                                hra.getOdhazovaciBalicek().vratNahoru(karta);
                                karty.remove(karta);

                                hra.getKomunikator().posliOdebraniKarty(this, karta);
                                hra.getKomunikator().posliZmenuPoctuKaret(this);

                                // Událost po odehrání karty pro všechny efekty hráče
                                for (Hrac hrac : hra.getHraci()){
                                    for (Efekt e : new ArrayList<>(hrac.getEfekty())) {
                                        e.poOdehraniKarty(hra, hrac, this, karta);
                                    }
                                }

                                // Pokud už nemá karty v ruce, vyvolej příslušnou událost
                                if (karty.isEmpty()) {
                                    for (Efekt e : new ArrayList<>(efekty)) {
                                        e.kdyzNemaKarty(hra, this);
                                    }
                                }

                                hra.getHerniPravidla().poOdehrani(this);
                                return;
                            }else{
                                hra.getKomunikator().posliChybu(this, Chyba.KARTA_NEJDE_ZAHRAT);
                                return;
                            }
                        }else{
                            hra.getKomunikator().posliChybu(this, Chyba.KARTA_NEJDE_ZAHRAT);
                            return;
                        }
                    } catch (NejdeZahratException ex) {
                        Chyba typChyby = ex.getChyba() != null ? ex.getChyba() : Chyba.KARTA_NEJDE_ZAHRAT;
                        hra.getKomunikator().posliChybu(this, typChyby, ex.getMessage());
                        return;
                    }
                } else {
                    hra.getKomunikator().posliChybu(this, Chyba.KARTA_NENI_HRATELNA);
                    return;
                }
                
            }
        }
        hra.getKomunikator().posliChybu(this, Chyba.KARTA_NEEXISTUJE);
    }
    
    /**
     * Pokud je hráč na tahu, tak spálí kartu, tzn. přesune ji na vyhazovací baliček, ale neprovede její efekt.
     * Dává možnost kartě na spálení reagovat.
     * @param id karty
     */
    @Override
    public void spalitKartu(String id){
        int idKarty;
        try{
            idKarty = Integer.parseInt(id);
        }catch(NumberFormatException ex){
            hra.getKomunikator().posliChybu(this, Chyba.KARTA_NEEXISTUJE);
            return;
        }
        Hrac naTahu = hra.getSpravceTahu() != null ? hra.getSpravceTahu().getNaTahu() : null;
        if (naTahu == null || !naTahu.equals(this)) {
            hra.getKomunikator().posliChybu(this, Chyba.NEJSI_NA_TAHU);
            return;
        }
        for (Karta karta : karty) {
            if(karta.getId() == idKarty){
                try {
                    if (hra.getHerniPravidla().muzeSpalit(karta)){
                        karty.remove(karta);
                        hra.getOdhazovaciBalicek().vratNahoru(karta);
                        // Pokud po spálení nemám žádné karty, vyvolej událost
                        if (karty.isEmpty()) {
                            for (Efekt e : new ArrayList<>(efekty)) {
                                e.kdyzNemaKarty(hra, this);
                            }
                        }
                        hra.getKomunikator().posliZmenuPoctuKaret(this);
                        hra.getKomunikator().posliSpaleniKarty(this, karta);

                    }else{
                        hra.getKomunikator().posliChybu(this, Chyba.KARTA_NEJDE_SPALIT);
                    }
                } catch (NejdeZahratException ex) {
                    Chyba typChyby = ex.getChyba() != null ? ex.getChyba() : Chyba.KARTA_NEJDE_SPALIT;
                    hra.getKomunikator().posliChybu(this, typChyby, ex.getMessage());
                }
                return;
            }
        }
        
        for (Karta karta : vylozeneKarty) { //TODO: DRY
            if (karta.getId() == idKarty) {
                try {
                    if (hra.getHerniPravidla().muzeSpalit(karta)) {
                        // Odebrání efektu vyložené karty z hráče
                        Efekt e = ((VylozitelnaKarta) karta).getEfekt();
                        if (e != null) {
                            e.odebrani(this);
                            efekty.remove(e);
                        }
                        ((VylozitelnaKarta) karta).spalitVylozenou();
                        vylozeneKarty.remove(karta);
                        hra.getOdhazovaciBalicek().vratNahoru(karta);

                        hra.getKomunikator().posliSpaleniVylozenéKarty(karta, this);
                    } else {
                        hra.getKomunikator().posliChybu(this, Chyba.KARTA_NEJDE_SPALIT);
                    }
                } catch (NejdeZahratException ex) {
                    Chyba typChyby = ex.getChyba() != null ? ex.getChyba() : Chyba.KARTA_NEJDE_SPALIT;
                    hra.getKomunikator().posliChybu(this, typChyby, ex.getMessage());
                }
                return;
            }
        }
        hra.getKomunikator().posliChybu(this, Chyba.KARTA_NEEXISTUJE);
    }
    
    @Override
    public void vylozitKartu(String id, String idHrace){ 
        int idKarty;
        int idPredKoho;
        try{
            idKarty = Integer.parseInt(id);
            idPredKoho = Integer.parseInt(idHrace);
        }catch(NumberFormatException ex){
            hra.getKomunikator().posliChybu(this, Chyba.KARTA_NEEXISTUJE);
            return;
        }
        Hrac naTahu = hra.getSpravceTahu() != null ? hra.getSpravceTahu().getNaTahu() : null;
        if (naTahu == null || !naTahu.equals(this)) {
            hra.getKomunikator().posliChybu(this, Chyba.NEJSI_NA_TAHU);
            return;
        }
        for (Karta karta : karty) {
            if (karta.getId() == idKarty) {
                if(karta instanceof VylozitelnaKarta ){
                    VylozitelnaKarta vylozena = (VylozitelnaKarta) karta;
                     Hrac predKoho = (HracImp) hra.getHrac(idPredKoho); 

                     try {
                         if(hra.getHerniPravidla().muzeVylozit(this,vylozena)){
                             if(vylozena.vylozit(predKoho, this)){ // Správné pořadí: (ten kdo má na stole, ten kdo vylozuje)
                                karty.remove(karta);
                                predKoho.pridejEfekt(vylozena.getEfekt());
                                predKoho.getVylozeneKarty().add(karta);
                                // pokud po vyložení nezůstaly v ruce žádné karty, upozorni efekty
                                if (karty.isEmpty()) {
                                    for (Efekt e : new ArrayList<>(efekty)) {
                                        e.kdyzNemaKarty(hra, this);
                                    }
                                }
                                hra.getKomunikator().posliVylozeniKarty(this, predKoho, karta);
                                return;
                            }else{
                                hra.getKomunikator().posliChybu(this, Chyba.KARTU_NEJDE_VYLOZIT);
                                return;
                            }
                         }else{
                                hra.getKomunikator().posliChybu(this, Chyba.KARTU_NEJDE_VYLOZIT);
                                return;
                         }
                     } catch (NejdeZahratException ex) {
                         Chyba typChyby = ex.getChyba() != null ? ex.getChyba() : Chyba.KARTU_NEJDE_VYLOZIT;
                         hra.getKomunikator().posliChybu(this, typChyby, ex.getMessage());
                         return;
                     }
                    
                }else{
                    hra.getKomunikator().posliChybu(this, Chyba.NENI_VYLOZITELNA);
                    return;
                }
            }
        }
        hra.getKomunikator().posliChybu(this, Chyba.KARTA_NEEXISTUJE);
    }
    
    /**
     * Přidá hráči karu z balíčku hry. Pošle o tom upozornění všem hráčům, nekontroluje zda hráč může lízat.
     */
    @Override
    @PovolenePluginu
    public void lizni(){
        Karta karta = hra.getBalicek().lizni();
        if(karta == null){
            if(hra.getBalicek().jePrazdny() && hra.getOdhazovaciBalicek().jePrazdny()){
                hra.getKomunikator().posliChybu(this, Chyba.DOSLI_KARTY_V_BALICKU); 
                //TODO: možnost pravidel reagovat
                return;
            }
            hra.prohodBalicky();
            karta = hra.getBalicek().lizni();
            // Kontrola po prohozu - pokud stále není karta, oba balíčky jsou prázdné
            if(karta == null){
                hra.getKomunikator().posliChybu(this, Chyba.DOSLI_KARTY_V_BALICKU); 
                return;
            }
        }
        karty.add(karta);
        logger.debug("Hráč {} si lízl kartu: {}", getJmeno(), karta.getJmeno());
        hra.getKomunikator().posliNovouKartu(this,karta);

    }
    
    /**
     * Lízne si kartu, ale pouze pokud hráč má právo na to si líznout.
     * Mělo by se volat pokud hráč zažádá o líznutí.
     */
    @Override
    @PovolenePluginu
    public void lizniKontrolovane(){
        if(hra.getHerniPravidla() == null || !hra.getHerniPravidla().hracChceLiznout(this)){
            Hrac naTahu = hra.getSpravceTahu() != null ? hra.getSpravceTahu().getNaTahu() : null;
            if (naTahu != null && naTahu.equals(this)) {
                hra.getKomunikator().posliChybu(this, Chyba.NEJDE_SI_LIZNOUT);
            }else{
                hra.getKomunikator().posliChybu(this, Chyba.NEJSI_NA_TAHU);
            }
        }
    }
    
    @Override
    @PovolenePluginu
    public void pridejEfekt(Efekt efekt){
        if (efekt != null) {
            efekt.prirazeni(this);
        }
        efekty.add(efekt);
    }
    
    @Override
    @PovolenePluginu
    public void odeberVylozenouKartu(VylozitelnaKarta karta){
        Efekt efekt = karta.getEfekt();
        efekty.remove(efekt);
        efekt.odebrani(this);
        vylozeneKarty.remove(karta);
        karta.spalitVylozenou();
        hra.getKomunikator().posliSpaleniVylozenéKarty((Karta) karta, this);
    }
    
    @Override
    @PovolenePluginu
    public void pridejVylozenouKartu(VylozitelnaKarta karta, Hrac kym){
        hra.getKomunikator().posliVylozeniKarty(this, kym, (Karta) karta);
        pridejEfekt(karta.getEfekt());
        vylozeneKarty.add((Karta) karta);
    }
    
    /**
     * Vrátí fyickou vzdálenost k dalšímu hráči. Nebere v potaz žádné efekty. Funguje
     * zpětně. Pokud hráči sedí vedle sebe, tak je vzdálenst 1.
     * @param komu vůči komu se vzdálenost počítá
     * @return vzdálenost k požadovnému hráči
     * @throws IllegalArgumentException
     * @see #vzdalenostPod(int)
     * @see #vzdalenostKCista(cz.honzaa.bang.Hrac) 
     */
    @Override
    @PovolenePluginu
    public int fyzickaVzdalenostK(Hrac komu)throws IllegalArgumentException{
        List<Hrac> hraci = hra.getSpravceTahu() != null ? hra.getSpravceTahu().getHrajiciHraci() : hra.getHrajiciHraci();
        
        int velikost = hraci.size();
        int i1 = hraci.indexOf(this);
        int i2 = hraci.indexOf(komu);

        if (i1 == -1 || i2 == -1) {
            throw new IllegalArgumentException("Hráč nebyl nalezen v seznamu");
        }

        int rozdil = Math.abs(i1 - i2);
        int zpetnaVzdalenost = velikost - rozdil;

        int rozdilPodleMist = Math.min(rozdil, zpetnaVzdalenost);
        return rozdilPodleMist;
    }
    
    @Override
    @PovolenePluginu
    public int vzdalenostK(Hrac komu) {
        int fyzickaVzdalenost = fyzickaVzdalenostK(komu);

        // efekty z enginu
        int mujDosah = this.getCelkovyBonusDosahu();
        int odstupCile = komu.getCelkovyBonusOdstupu();

        // výpočet (s pojistkou, že vzdálenost neklesne pod 1)
        int efektivniVzdalenost = fyzickaVzdalenost + odstupCile - mujDosah;
        return Math.max(1, efektivniVzdalenost);
    }
    
    /**
     * Vrací List hráčů, jejichš vzdálenost je větší než <code>max</code>.
     * Mezi tyto hráče se nepočítá <code>this</code>.
     * @param max jaká maximální vzdálenost má být akceptovaná (včetně)
     * @param iZpetne má se prohledávat vzdálenost i nazpět, nebo pouze po směru hry.
     * @return List hráčů, kteří spn
     * @see #fyzickaVzdalenostK(cz.honzaa.bang.Hrac) 
     */
    @Override
    @PovolenePluginu
    public List<Hrac> vzdalenostPod(int max, boolean iZpetne) {
        List<Hrac> hraci = hra.getSpravceTahu() != null ? hra.getSpravceTahu().getHrajiciHraci() : hra.getHrajiciHraci();
        List<Hrac> vysledniHraci = new ArrayList<>();

        int velikost = hraci.size();
        int i1 = hraci.indexOf(this);

        if (i1 == -1) {
            throw new IllegalArgumentException("Hráč nebyl nalezen v seznamu");
        }

        int mujDosah = this.getCelkovyBonusDosahu();

        for (int i = 0; i < hraci.size(); i++) {
            // na sebe nestřílíme
            if (i == i1) {
                continue;
            }

            Hrac cil = hraci.get(i);
            int rozdil = Math.abs(i1 - i);
            int fyzickaVzdalenost;

            // Logika pro výpočet u kulatého stolu vs. v řadě
            if (iZpetne) {
                int zpetnaVzdalenost = velikost - rozdil;
                fyzickaVzdalenost = Math.min(rozdil, zpetnaVzdalenost);
            } else {
                fyzickaVzdalenost = rozdil;
            }

            // Aplikace efektů pro konkrétní cíl
            int odstupCile = cil.getCelkovyBonusOdstupu();
            int efektivniVzdalenost = fyzickaVzdalenost + odstupCile - mujDosah;

            // Ošetření minimální vzdálenosti (1)
            efektivniVzdalenost = Math.max(1, efektivniVzdalenost);

            // Pokud je cíl v dostřelu (včetně), přidáme ho do seznamu
            if (efektivniVzdalenost <= max) {
                vysledniHraci.add(cil);
            }
        }

        return vysledniHraci;
    }
    
    /**
     * Vrací List hráčů, jejichš vzdálenost je větší než <code>max</code>. Mezi
     * tyto hráče se nepočítá <code>this</code>.
     *
     * @param max jaká maximální vzdálenost má být akceptovaná (včetně)
     * @return List hráčů, kteří spn
     * @see #fyzickaVzdalenostK(cz.honzaa.bang.Hrac)
     */
    @Override
    @PovolenePluginu
    public List<Hrac> vzdalenostPod(int max){
        return vzdalenostPod(max,true);
    }

    

    /**
     * Provede akce před koncem tahu a ukončí tah. Upozorní na to všechny.
     * Měl by volat pouze správce tahu, nebo pokud se ví, že je tento hráč vážně na tahu.
     */
    @Override
    public void konecTahu() {
        // Události na konci tahu pro efekty tohoto hráče
        for (Efekt e : new ArrayList<>(efekty)) {
            e.naKonecTahu(hra, this);
        }
        // zachovat původní pořadí: nejdříve další hráč, pak pravidla.skoncilTah
        if (hra.getSpravceTahu() != null) {
            Hrac dalsi = hra.getSpravceTahu().dalsiHrac();
            if (dalsi != null) {
                dalsi.zahajitTah();
            }
        }
        if (hra.getHerniPravidla() != null) {
            hra.getHerniPravidla().skoncilTah(this);
        }
    }

    @Override
    @PovolenePluginu
    public List<Karta> getVylozeneKarty() {
        return vylozeneKarty;
    }

    @Override
    @PovolenePluginu
    public List<Efekt> getEfekty() {
        return efekty;
    }
    
    
    /**
     * vrátí všechny veřejné informace o hráči ve formátu JSON
     * @return json ve formátu: {"jmeno":jmeno,"zivoty",pocetZivotu,"pocetKaret":pocetKaret,"postava":postava.name(),"maximumZivotu",maximumZivotu}
     */
    @Override
    @PovolenePluginu
    public String toJSON(){
        StringBuilder sb = new StringBuilder("{\"id\":");
        sb.append(id);
        sb.append(", \"jmeno\":\"");
        sb.append(JsonUtils.escapeJson(jmeno));
        sb.append("\",\"zivoty\":");
        sb.append(zivoty);
        sb.append(",\"pocetKaret\":");
        sb.append(karty.size());

        if(postava != null){
            sb.append(",\"postava\":\"");
            sb.append(postava.name());
            sb.append("\"");
        }
        sb.append(",\"maximumZivotu\":");
        sb.append(maximumZivotu);
        sb.append(",\"isAdmin\":");
        sb.append(this.equals(hra.getKomunikator().getAdmin()));

        boolean isOnline = jeBot;
        if (!jeBot && hra != null && hra.getKomunikator() instanceof cz.honzaa.bang.net.KomunikatorHryImp) {
            cz.honzaa.bang.net.KomunikatorHryImp kom = (cz.honzaa.bang.net.KomunikatorHryImp) hra.getKomunikator();
            isOnline = kom.jeHracPripojen(this);
        }
        sb.append(",\"isOnline\":");
        sb.append(isOnline);
        sb.append(",\"isBot\":");
        sb.append(jeBot);

        sb.append(",\"vylozeneKarty\":[");
        boolean prvniKarta = true;
        for (Karta k : vylozeneKarty) {
            if (!prvniKarta) {
                sb.append(',');
            }
            prvniKarta = false;
            sb.append(k.toJSON());
        }
        sb.append(']');

        sb.append('}');
        return sb.toString();
    }

    @Override
    @PovolenePluginu
    public boolean jeZivy() {
        return maximumZivotu > 0 ? zivoty > 0 : true;
    }

    @Override
    @PovolenePluginu
    public int getCelkovyBonusOdstupu() {
        return this.getEfekty().stream().mapToInt(Efekt::getBonusOdstupu).sum();
    }

    @Override
    @PovolenePluginu
    public int getCelkovyBonusDosahu() {
        return this.getEfekty().stream().mapToInt(Efekt::getBonusDosahu).sum();
    }

    @Override
    @PovolenePluginu
    public boolean isBot() {
        return jeBot;
    }

    public boolean isJeBot() {
        return jeBot;
    }

    public void setJeBot(boolean jeBot) {
        this.jeBot = jeBot;
    }

    public HerniBot getBotInstance() {
        return botInstance;
    }

    public void setBotInstance(HerniBot botInstance) {
        this.botInstance = botInstance;
        if (botInstance != null) {
            this.jeBot = true;
        }
    }
}



