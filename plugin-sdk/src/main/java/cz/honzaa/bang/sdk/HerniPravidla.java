/*
 * Click nbfs://nbhost/SystemFileSystem/Templates/Licenses/license-default.txt to change this license
 * Click nbfs://nbhost/SystemFileSystem/Templates/Classes/Interface.java to edit this template
 */
package cz.honzaa.bang.sdk;


import java.util.Stack;

/**
 * Základní třída pluginu na ovlivnovani hry. Narozdíl od {@link HerniPlugin herního pluginu} neexistuje jeden na server,
 * ale jeden na jednu konkrétní probíhající hru. Obsahuje základní nastavení a potřebné funkčnosti a události ve hře.
 * 
 * Pokud vytváříte vlastní plugin, tak implementací metod této třídy by jste měli začít.
 * 
 * Aby se pravidla načetli do serveru, je třeba vytvořit {@link HerniPlugin}
 * 
 * Určena pro implementaci od autora pluginu.
 * @author jan.hlavnicka.s
 */
public interface HerniPravidla {    
    
    /**
     * Spustí se po spuštění hry. Může například vyložit kartu..
     * @see #pripravitHrace(cz.honzaa.bang.Hrac)
     */
    @PovolenePluginu
    public void poSpusteniHry();
    
    /**
     * Připravý hráče ke hře, například mu rozdá karty. Volá se na po zahájení hry, po volání metody {@link #poSpusteniHry() }, před zahájením prvního tahu.
     * Postupně se zavolá na každého hráče.
     */
    @PovolenePluginu
    public void pripravitHrace(Hrac hrac);

    /**
     * Volá se poté, co hráč odehraje kartu. Nemůž enic změnit, ale může nějak reagovat.
     * @param kym
     */
    @PovolenePluginu
    public void poOdehrani(Hrac kym);
    
    /**
     * Volá se, když má někdo 0 životů. Hodí se například k vyřazení hráče ze hry, nebo ukončení hry.
     * @param komu
     */
    @PovolenePluginu
    public void dosliZivoty(Hrac komu);

    /**
     * Volá se, pokud hráč CHCE ukončit tah.
     * Pokud hráč ukončit tah může, tak to MUSÍ zařídit tato metoda, ideálně pomocí {@link SpravceTahu#dalsiHracSUpozornenim() }
     * Ten kdo ji zavolal nemusí být zrovna na tahu.
     * Nemělo by se volat v kartách a podobně
     * @param kdo chce ukončit tah
     * @return
     */
    @PovolenePluginu
    public boolean hracChceUkoncitTah(Hrac kdo);

    /**
     * Volat pokud hráč klikne na lízací balíček nebo řekne, že chce lízat.
     * Nemělo by se volat v kartách a podobně.
     * 
     * Líznutí musí provést tato metoda. (hrac.lini())
     * 
     * @param kdo
     * @return true - bylo mu líznuto.
     * @return false - nebylo mu líznuto
     */
    @PovolenePluginu
    public boolean hracChceLiznout(Hrac kdo);
    
    /**
     * Nplní balíček kartami, popřípadě zamíchá.
     * 
     * Pro plugin velmi důležitá metoda, která na začátku hry dá do balíčku správný počet všech karet. Každá karta musí být vlastní instancí,
     * V balíčku nesmí být žádná karta dvakrát. Musí se na každou kartu vyttvořit vlastní objekt. Karty by měl autor pluginu vytvořit implementováním
     * {@link Karta}, {@link HratelnaKarta} a {@link VylozitelnaKarta}
     * @param balicek balíček, do kterého se vše vloží pomocí .vratitNahoru()
     */
    @PovolenePluginu
    public void pripravBalicek(Balicek<Karta> balicek);
    /**
     * Naplní balíček postavami, které se mohou rozdávat. Objekt postavy nemusí být unikátní, pokud postava v sobě nic nedělá. Pokud například přidává efekt, tak musí být na každou
     * instanci v balíčku jedna instance třídy. Na primitivní postavy stačí použít enum.
     * Mělo by je zamíchat, protože se rozdávají od vrchu.
     * @param balicekPostav Balíček co se má naplnit.
     */
    @PovolenePluginu
    default public void pripravBalicekPostav(Stack<Postava> balicekPostav){

    };
    /**
     * Volá se když hráč začíná svůj tah.
     * @param komu
     */
    @PovolenePluginu
    default public void zacalTah(Hrac komu){};
    /**
     * Volá se když hráč končí svůj tah.
     * @param komu
     */
    @PovolenePluginu
    default public void skoncilTah(Hrac komu){};
    /**
     * Může hráč spálit danou kartu?
     * Nemělo by to kartu spalovat, to řeší engine.
     * @param co
     */
    @PovolenePluginu
    default public boolean muzeSpalit(Karta co){return false;}
    /**
     * Mělo by vrátit Array UIPrvky, které by měly být viditelné pro hráče.
     * @return viditelné prvky
     */
    @PovolenePluginu
    default public UIPrvek[] getViditelnePrvky()  {
        return UIPrvek.values();
    };
    
    /**
     * Volá se před zahráním karty, mělo by vrátit zda se karta může zahrát.
     * Nemělo by nahrazovat logiku v kartě, ale může se hodit na nějaká všeobecná omezení.
     * @param co 
     * @param kdo
     * @return může zahrát
     */
    @PovolenePluginu
    default public boolean muzeZahrat(Karta co,Hrac kdo){
        return true;
    }
    
    /**
     * Vrátí vzhled karty zezadu. To může každá karta přepsat.
     * Poze označení bez přípony souboru a absolutní cesty.
     * @return 
     */
    @PovolenePluginu
    default public String getVychoziZadniObrazek(){
        return "zezadu";
    }

    /**
     * Může hráč kartu vyložit? Nemělo by nahrazovat logiku v kartě.
     * @param kdo
     * @param co
     * @return 
     * @see #muzeSpalit(cz.honzaa.bang.sdk.Karta) 
     * @see #muzeZahrat(cz.honzaa.bang.sdk.Karta, cz.honzaa.bang.sdk.Hrac) 
     */
    @PovolenePluginu
    default public  boolean muzeVylozit(Hrac kdo, VylozitelnaKarta co){
        return true;
    }
    
    
    /**
     * Spustí první tah. Je někdo konrétní kdo má hrát, je to náhodně apod.
     * 
     * Ve výchozím chování to je hráč, který založil hru.
     * @param spravceTahu 
     */
    @PovolenePluginu
    default public  void spustitPrvniTah(SpravceTahu spravceTahu){
        // Výchozí chování: získej prvního hráče a zahaj jeho tah
        Hrac prvniHrac = spravceTahu.dalsiHrac();
        prvniHrac.zahajitTah();
    }

    /**
     * Volá se když hráč klikne na vlastní UI prvek.
     * 
     * Volá se pouze pokud byl callback nastaven na null, jinak se volá callback.
     * @param hrac Hráč, který klikl
     * @param uiId ID prvku, na který hráč klikl
     * @see cz.honzaa.bang.sdk.KomunikatorHry#pridejUIButton(cz.honzaa.bang.sdk.Hrac, int, java.lang.String, boolean, java.lang.Runnable)
     */
    @PovolenePluginu
    default public void uiButtonClicked(Hrac hrac, int uiId){
        // Výchozí chování - nic se neděje
    }

    /**
     * Vytvoří instanci bota pro daného hráče.
     * @param hrac hráč reprezentující bota
     * @return instance bota implementující HerniBot
     */
    @PovolenePluginu
    default public HerniBot vytvorBota(Hra hra,Hrac hrac) {
        return new VychoziBot();
    }

    /**
     * Indikuje, zda tato hra podporuje boty.
     * @return true pokud hra podporuje přidání botů
     */
    @PovolenePluginu
    default public boolean podporujeBoty() {
        return false;
    }

    /**
     * Vrátí maximální počet botů, které lze do této hry přidat.
     * Výchozí implementace vrací 5.
     * @return maximální počet botů
     */
    @PovolenePluginu
    default public int getMaximalniPocetBotu() {
        return 5;
    }

    /**
     * Vrátí schéma konfigurace pravidel pro tuto hru, které si admin může před startem v lobby přizpůsobit.
     * Výchozí implementace vrací null (hra nemá volitelná pravidla).
     * @return schéma konfigurace nebo null
     */
    @PovolenePluginu
    default public cz.honzaa.bang.sdk.konfigurace.KonfiguracniSchema getKonfiguracniSchema() {
        return null;
    }

    /**
     * Aplikuje konfiguraci zvolenou adminem. Volá se před zahájením hry a kdykoliv admin hodnotu změní.
     * @param konfigurace naplněná konfigurace hry
     */
    @PovolenePluginu
    default public void aplikujKonfiguraci(cz.honzaa.bang.sdk.konfigurace.HerniKonfigurace konfigurace) {
    }

    /**
     * Volá se při ukončení nebo úklidu hry pro uvolnění zdrojů pravidel (např. sandbox kontextu, časovačů).
     */
    default public void znicPravidla() {
    }
}
