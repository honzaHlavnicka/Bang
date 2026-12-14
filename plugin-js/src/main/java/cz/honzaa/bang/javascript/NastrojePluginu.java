/*
 * Click nbfs://nbhost/SystemFileSystem/Templates/Licenses/license-default.txt to change this license
 * Click nbfs://nbhost/SystemFileSystem/Templates/Classes/Class.java to edit this template

Toto je domácí verze souborů z programování.
 */
package cz.honzaa.bang.javascript;

import cz.honzaa.bang.sdk.Chyba;
import cz.honzaa.bang.sdk.Efekt;
import cz.honzaa.bang.sdk.HerniBot;
import cz.honzaa.bang.sdk.Hra;
import cz.honzaa.bang.sdk.HratelnaKarta;
import cz.honzaa.bang.sdk.Karta;
import cz.honzaa.bang.sdk.KomunikatorHry;
import cz.honzaa.bang.sdk.NejdeZahratException;
import cz.honzaa.bang.sdk.Postava;
import cz.honzaa.bang.sdk.PovolenePluginu;
import cz.honzaa.bang.sdk.Role;
import cz.honzaa.bang.sdk.VychoziBot;
import cz.honzaa.bang.sdk.VylozitelnaKarta;
import cz.honzaa.bang.sdk.ZastupnaKarta;
import cz.honzaa.bang.sdk.ZpravoveUtils;
import cz.honzaa.bang.sdk.konfigurace.KonfiguracniSchema;
import org.graalvm.polyglot.Value;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Bezpečná sada nástrojů vystavená JavaScriptovým a Python pluginům jako globální objekt {@code Nastroje} (resp. {@code nastroje}).
 * Umožňuje vytvářet objekty enginu (efekty, role, postavy, karty, konfigurace, boty, kolo štěstí),
 * pracovat s lokalizací, vlastními chybami při zahrání, rozbalovat vlastní data z karet a bezpečně plánovat akce
 * bez jakéhokoliv přístupu k Java classloaderu.
 *
 * @author honza
 */
public class NastrojePluginu {

    private static final Logger logger = LoggerFactory.getLogger("cz.honzaa.bang.plugin.script");

    private final PolyglotSandbox sandbox;
    private final Hra realnaHra;
    private final Hra polyglotHra;

    public NastrojePluginu() {
        this(null, null, null);
    }

    public NastrojePluginu(PolyglotSandbox sandbox, Hra realnaHra, Hra polyglotHra) {
        this.sandbox = sandbox;
        this.realnaHra = realnaHra;
        this.polyglotHra = polyglotHra != null ? polyglotHra : realnaHra;
    }

    // ===== Tvorba objektů SDK =====

    @PovolenePluginu
    public Efekt vytvorEfekt(Value objektEfektu) {
        if (objektEfektu == null || objektEfektu.isNull()) {
            throw new IllegalArgumentException("Objekt efektu nesmí být null.");
        }
        return new PolyglotEfekt(objektEfektu, sandbox, polyglotHra);
    }

    @PovolenePluginu
    public Efekt vytvor_efekt(Value objektEfektu) {
        return vytvorEfekt(objektEfektu);
    }

    @PovolenePluginu
    public Role vytvorRoli(String nazev) {
        return new PolyglotRole(nazev);
    }

    @PovolenePluginu
    public Role vytvor_roli(String nazev) {
        return vytvorRoli(nazev);
    }

    @PovolenePluginu
    public Postava vytvorPostavu(Value objektPostavy) {
        if (objektPostavy == null || objektPostavy.isNull()) {
            throw new IllegalArgumentException("Objekt postavy nesmí být null.");
        }
        return new PolyglotPostava(objektPostavy, sandbox);
    }

    @PovolenePluginu
    public Postava vytvor_postavu(Value objektPostavy) {
        return vytvorPostavu(objektPostavy);
    }

    @PovolenePluginu
    public Karta vytvorKartu(Value objektKarty) {
        if (objektKarty == null || objektKarty.isNull()) {
            throw new IllegalArgumentException("Objekt karty nesmí být null.");
        }
        Hra cilovaHra = realnaHra != null ? realnaHra : polyglotHra;
        return Tovarna.vytvorKartuZJs(cilovaHra, cilovaHra != null ? cilovaHra.getBalicek() : null, objektKarty, sandbox, polyglotHra);
    }

    @PovolenePluginu
    public Karta vytvor_kartu(Value objektKarty) {
        return vytvorKartu(objektKarty);
    }

    @PovolenePluginu
    public KomunikatorHry.MoznostKolaStesti vytvorMoznostKolaStesti(String nazev, String barva, int id, int velikost) {
        return new KomunikatorHry.MoznostKolaStesti(nazev, barva, id, velikost);
    }

    @PovolenePluginu
    public KomunikatorHry.MoznostKolaStesti vytvor_moznost_kola_stesti(String nazev, String barva, int id, int velikost) {
        return vytvorMoznostKolaStesti(nazev, barva, id, velikost);
    }

    @PovolenePluginu
    public KonfiguracniSchema vytvorKonfiguraci(Value schemaObjekt) {
        return KonfiguraceAdapter.zeHodnoty(schemaObjekt);
    }

    @PovolenePluginu
    public KonfiguracniSchema vytvor_konfiguraci(Value schemaObjekt) {
        return vytvorKonfiguraci(schemaObjekt);
    }

    @PovolenePluginu
    public HerniBot vytvorVychozihoBota() {
        return new VychoziBot();
    }

    @PovolenePluginu
    public HerniBot vytvor_vychoziho_bota() {
        return vytvorVychozihoBota();
    }

    // ===== Práce s vlastními daty a typy karet =====

    /**
     * Rozbalí Java wrapper ({@link PolyglotKarta}, {@link PolyglotPostava}, {@link PolyglotEfekt})
     * zpět na původní JS/Python objekt se všemi vlastními vlastnostmi (např. barva, hodnota).
     */
    @PovolenePluginu
    public Object data(Object obj) {
        if (obj instanceof PolyglotKarta pk) {
            return pk.getData();
        }
        if (obj instanceof PolyglotPostava pp) {
            return pp.getData();
        }
        if (obj instanceof PolyglotEfekt pe) {
            return pe.getData();
        }
        return obj;
    }

    @PovolenePluginu
    public Object rozbal(Object obj) {
        return data(obj);
    }

    @PovolenePluginu
    public boolean jeHratelna(Object karta) {
        return karta instanceof HratelnaKarta;
    }

    @PovolenePluginu
    public boolean je_hratelna(Object karta) {
        return jeHratelna(karta);
    }

    @PovolenePluginu
    public boolean jeVylozitelna(Object karta) {
        return karta instanceof VylozitelnaKarta;
    }

    @PovolenePluginu
    public boolean je_vylozitelna(Object karta) {
        return jeVylozitelna(karta);
    }

    // ===== Zástupné karty =====

    @PovolenePluginu
    public ZastupnaKarta zastupnaNahodna() {
        return ZastupnaKarta.getNahodna();
    }

    @PovolenePluginu
    public ZastupnaKarta zastupna_nahodna() {
        return zastupnaNahodna();
    }

    @PovolenePluginu
    public ZastupnaKarta zastupnaZivot() {
        return ZastupnaKarta.getZivot();
    }

    @PovolenePluginu
    public ZastupnaKarta zastupna_zivot() {
        return zastupnaZivot();
    }

    @PovolenePluginu
    public ZastupnaKarta zastupnaSmrt() {
        return ZastupnaKarta.getSmrt();
    }

    @PovolenePluginu
    public ZastupnaKarta zastupna_smrt() {
        return zastupnaSmrt();
    }

    // ===== Lokalizace a chyby zahrání =====

    @PovolenePluginu
    public String lokalizuj(String klic) {
        return ZpravoveUtils.lokalizuj(klic);
    }

    /**
     * Formátuje lokalizační řetězec s parametry předanými jako JS objekt nebo Python dict.
     * Příklad: {@code Nastroje.lokalizuj("bang.notification.died", { name: hrac.getJmeno() })}.
     */
    @PovolenePluginu
    public String lokalizuj(String klic, Value parametry) {
        if (parametry == null || parametry.isNull()) {
            return ZpravoveUtils.lokalizuj(klic);
        }
        Map<String, Object> mapa = new LinkedHashMap<>();
        if (parametry.hasHashEntries()) {
            Value it = parametry.getHashKeysIterator();
            while (it.hasIteratorNextElement()) {
                Value k = it.getIteratorNextElement();
                Value v = parametry.getHashValue(k);
                mapa.put(HodnotaAdapter.jakoString(k, ""), prevedJednoduchouHodnotu(v));
            }
        } else if (parametry.hasMembers()) {
            for (String k : parametry.getMemberKeys()) {
                Value v = parametry.getMember(k);
                mapa.put(k, prevedJednoduchouHodnotu(v));
            }
        }
        return ZpravoveUtils.lokalizuj(klic, mapa);
    }

    private Object prevedJednoduchouHodnotu(Value v) {
        if (v == null || v.isNull()) return "";
        if (v.isBoolean()) return v.asBoolean();
        if (v.fitsInLong()) return v.asLong();
        if (v.fitsInDouble()) return v.asDouble();
        if (v.isString()) return v.asString();
        return v.toString();
    }

    /**
     * Vyhodí {@link NejdeZahratException} s vlastním popisem nebo lokalizačním klíčem (např. {@code "$mojeHra.error.zakazano"}).
     * Herní engine výjimku zachytí a doručí hráči přímo zadanou zprávu.
     */
    @PovolenePluginu
    public void nejdeZahrat(String zprava) {
        throw new NejdeZahratException(zprava);
    }

    @PovolenePluginu
    public void nejdeZahrat(Chyba chyba, String zprava) {
        throw new NejdeZahratException(chyba, zprava);
    }

    @PovolenePluginu
    public void nejde_zahrat(String zprava) {
        nejdeZahrat(zprava);
    }

    @PovolenePluginu
    public void nejde_zahrat(Chyba chyba, String zprava) {
        nejdeZahrat(chyba, zprava);
    }

    // ===== Bezpečné časovače a logování =====

    @PovolenePluginu
    public int naplanuj(long zpozdeniMs, Value akce) {
        if (sandbox == null) {
            return -1;
        }
        return sandbox.naplanuj(zpozdeniMs, akce);
    }

    @PovolenePluginu
    public boolean zrusPlan(int id) {
        if (sandbox == null) {
            return false;
        }
        return sandbox.zrusPlan(id);
    }

    @PovolenePluginu
    public boolean zrus_plan(int id) {
        return zrusPlan(id);
    }

    @PovolenePluginu
    public void log(String zprava) {
        if (zprava == null) {
            return;
        }
        String cista = zprava.replace('\n', ' ').replace('\r', ' ');
        if (cista.length() > 1000) {
            cista = cista.substring(0, 1000) + "...";
        }
        String prefix = sandbox != null ? sandbox.getNazevPluginu() : "plugin";
        logger.info("[{}] {}", prefix, cista);
    }
}
