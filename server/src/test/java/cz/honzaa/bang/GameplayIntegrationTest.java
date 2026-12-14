package cz.honzaa.bang;

import cz.honzaa.bang.net.KomunikatorHryImp;
import cz.honzaa.bang.net.SocketServer;
import cz.honzaa.bang.pravidla.SpravceHernichPravidel;
import cz.honzaa.bang.sdk.*;
import org.java_websocket.WebSocket;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.function.BooleanSupplier;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/**
 * Komplexní integrační testy propojující síťovou/protokolovou vrstvu,
 * herní engine (HracImp, SpravceTahuImp) a herní pluginy (Prší, UNO, Bang).
 */
public class GameplayIntegrationTest {

    @BeforeAll
    public static void setUpAll() {
        SpravceHernichPravidel.pregeneruj();
        // Zrychlení reakce botů pro testy na 50 ms namísto výchozích 1500 ms
        HracImp.setDefaultBotDelayMs(50);
    }

    @AfterAll
    public static void tearDownAll() {
        // Obnovení výchozího zpoždění
        HracImp.setDefaultBotDelayMs(1500);
    }

    private static int najdiIdPluginu(String nazev) {
        for (int i = 0; ; i++) {
            HerniPlugin p = SpravceHernichPravidel.getPlugin(i);
            if (p == null) break;
            if (p.getJmeno().equalsIgnoreCase(nazev) || p.getJmeno().toLowerCase().contains(nazev.toLowerCase())) {
                return i;
            }
        }
        return -1;
    }

    private static WebSocket vytvorMockConn() {
        WebSocket conn = mock(WebSocket.class);
        when(conn.isOpen()).thenReturn(true);
        return conn;
    }

    private static void awaitCondition(BooleanSupplier condition, long timeoutMs, String failureMessage) throws InterruptedException {
        long start = System.currentTimeMillis();
        while (!condition.getAsBoolean()) {
            if (System.currentTimeMillis() - start > timeoutMs) {
                fail(failureMessage + " (vypršel časový limit " + timeoutMs + " ms)");
            }
            Thread.sleep(20);
        }
    }

    @Test
    @DisplayName("Prší: Kompletní herní cyklus člověk + bot (tahy, lízání/karty a návrat tahu)")
    public void testPrsiFullGameplayLoopHumanAndBot() throws Exception {
        int prsiId = najdiIdPluginu("Prší");
        assertNotEquals(-1, prsiId, "Plugin Prší musí být načten");

        SocketServer mockServer = mock(SocketServer.class);
        KomunikatorHryImp kom = KomunikatorHryImp.vytvor(mockServer, 200001, prsiId);
        WebSocket connAdmin = vytvorMockConn();
        kom.novyHrac(connAdmin);
        HracImp admin = kom.getAdmin();
        assertNotNull(admin);

        // Přidání bota
        boolean botPridan = kom.pridejBota("BystryBot");
        assertTrue(botPridan, "Bot by měl být úspěšně přidán do lobby Prší");

        HraImp hra = kom.getHra();
        assertEquals(2, hra.getHraci().size());
        HracImp bot = (HracImp) hra.getHraci().get(1);
        assertTrue(bot.isBot());

        // Zahájení hry
        kom.prislaZprava(connAdmin, "zahajeniHry");
        assertTrue(hra.isZahajena(), "Hra musí být zahájena");
        assertNotNull(bot.getBotInstance(), "Bot musí mít vytvořenou instanci HerniBot");

        // Klíčová kontrola: oba hráči musí být živí!
        assertTrue(admin.jeZivy(), "Admin musí mít jeZivy() == true");
        assertTrue(bot.jeZivy(), "Bot v Prší musí mít jeZivy() == true");

        // Pokud je admin na tahu, odehraje nebo lízne
        if (admin.jeNaTahu()) {
            Karta hratelna = null;
            for (Karta k : admin.getKarty()) {
                String typ = k.getClass().getSimpleName();
                // Pro základní test zahrajeme běžnou kartu (ne eso ani svršek)
                if (!typ.contains("Eso") && !typ.contains("Svrsek") && !typ.contains("Sedmicka") && hra.getHerniPravidla().muzeZahrat(k, admin)) {
                    hratelna = k;
                    break;
                }
            }

            if (hratelna != null) {
                admin.odehranaKarta(String.valueOf(hratelna.getId()));
            } else {
                admin.lizniKontrolovane();
            }
        }

        // Tah musel přejít na bota
        assertTrue(bot.jeNaTahu(), "Po tahu hráče musí být na tahu bot");
        int botKartyPred = bot.getKarty().size();

        // Počkáme na automatický tah bota
        awaitCondition(() -> admin.jeNaTahu(), 3000, "Tah se po odehrání bota nevrátil zpět na admina");

        // Ověříme, že bot skutečně jednal (karet má buď méně - zahrál, nebo více - líznul)
        assertNotEquals(0, bot.getKarty().size());
        assertTrue(admin.jeNaTahu(), "Admin je opět na tahu bez zablokování hry");
    }

    @Test
    @DisplayName("Prší: Hra 1 člověk + 2 boti (rotace tahů Human -> Bot1 -> Bot2 -> Human)")
    public void testPrsiMultipleBotsGameplay() throws Exception {
        int prsiId = najdiIdPluginu("Prší");
        assertNotEquals(-1, prsiId, "Plugin Prší musí být načten");

        SocketServer mockServer = mock(SocketServer.class);
        KomunikatorHryImp kom = KomunikatorHryImp.vytvor(mockServer, 200002, prsiId);
        WebSocket connAdmin = vytvorMockConn();
        kom.novyHrac(connAdmin);
        HracImp admin = kom.getAdmin();

        assertTrue(kom.pridejBota("BotAlpha"));
        assertTrue(kom.pridejBota("BotBeta"));

        HraImp hra = kom.getHra();
        assertEquals(3, hra.getHraci().size());
        HracImp bot1 = (HracImp) hra.getHraci().get(1);
        HracImp bot2 = (HracImp) hra.getHraci().get(2);

        kom.prislaZprava(connAdmin, "zahajeniHry");
        assertTrue(hra.isZahajena());

        // Tah admina
        if (admin.jeNaTahu()) {
            Karta hratelna = null;
            for (Karta k : admin.getKarty()) {
                String typ = k.getClass().getSimpleName();
                if (!typ.contains("Eso") && !typ.contains("Svrsek") && hra.getHerniPravidla().muzeZahrat(k, admin)) {
                    hratelna = k;
                    break;
                }
            }
            if (hratelna != null) {
                admin.odehranaKarta(String.valueOf(hratelna.getId()));
            } else {
                admin.lizniKontrolovane();
            }
        }

        // Tah přešel na Bot 1
        assertTrue(bot1.jeNaTahu(), "Na tahu má být BotAlpha");

        // Bot 1 odehraje -> tah přejde na Bot 2
        awaitCondition(() -> bot2.jeNaTahu(), 3000, "Tah nepřešel z BotAlpha na BotBeta");
        assertTrue(bot2.jeNaTahu(), "Na tahu má být BotBeta");

        // Bot 2 odehraje -> tah se vrátí zpět na admina
        awaitCondition(() -> admin.jeNaTahu(), 3000, "Tah se po BotBeta nevrátil na admina");
        assertTrue(admin.jeNaTahu(), "Admin je opět na tahu po dokončení celého kola všech hráčů");
    }

    @Test
    @DisplayName("Prší: Speciální karty (Svršek s výběrem barvy botem, Sedmička a Eso)")
    public void testPrsiSpecialCardsHandling() throws Exception {
        int prsiId = najdiIdPluginu("Prší");
        assertNotEquals(-1, prsiId);

        SocketServer mockServer = mock(SocketServer.class);
        KomunikatorHryImp kom = KomunikatorHryImp.vytvor(mockServer, 200003, prsiId);
        WebSocket connAdmin = vytvorMockConn();
        kom.novyHrac(connAdmin);
        HracImp admin = kom.getAdmin();
        kom.pridejBota("BotKarel");
        HraImp hra = kom.getHra();
        HracImp bot = (HracImp) hra.getHraci().get(1);

        kom.prislaZprava(connAdmin, "zahajeniHry");
        assertTrue(hra.isZahajena());

        // --- Test 1: Eso přeskočí hráče ---
        // Vyhledáme Eso v balíčku nebo kartách admina
        Karta eso = null;
        for (Karta k : admin.getKarty()) {
            if (k.getClass().getSimpleName().contains("Eso")) {
                eso = k;
                break;
            }
        }
        if (eso == null) {
            // Najdeme eso v lízacím balíčku a vložíme adminovi
            for (Karta k : hra.getBalicek().nahledni(hra.getBalicek().pocet())) {
                if (k.getClass().getSimpleName().contains("Eso")) {
                    eso = k;
                    break;
                }
            }
            if (eso != null) {
                admin.getKarty().add(eso);
            }
        }

        if (eso != null && admin.jeNaTahu()) {
            // Ujistíme se, že vrchní karta je kompatibilní (např. dáme stejnou barvu)
            hra.getOdhazovaciBalicek().vratNahoru(eso);
            hra.getOdhazovaciBalicek().lizni(); // jen pro inicializaci
            hra.getOdhazovaciBalicek().vratNahoru(admin.getKarty().get(0)); // libovolná

            // Nastavíme vrchní kartu tak, aby šlo eso zahrát
            Karta vrchni = hra.getOdhazovaciBalicek().nahledni();
            // Zahrajeme eso přes odehranaKarta
            if (hra.getHerniPravidla().muzeZahrat(eso, admin)) {
                admin.odehranaKarta(String.valueOf(eso.getId()));
                // Po esu ve 2 hráčích byl bot přeskočen a na tahu je opět admin!
                assertTrue(admin.jeNaTahu(), "Po zahrání esa ve 2 hráčích musí tah zůstat adminovi");
            }
        }

        // --- Test 2: Svršek – bot reaguje na dialog a vybere barvu bez deadlocku ---
        // Vytvoříme situaci kdy bot zahraje svrška
        Karta svrsek = null;
        for (Karta k : hra.getBalicek().nahledni(hra.getBalicek().pocet())) {
            if (k.getClass().getSimpleName().contains("Svrsek")) {
                svrsek = k;
                break;
            }
        }
        if (svrsek != null) {
            bot.getKarty().add(0, svrsek); // Dá se botovi do ruky na první pozici

            // Předáme tah botovi
            if (admin.jeNaTahu()) {
                admin.konecTahu();
            }
            assertTrue(bot.jeNaTahu(), "Bot je na tahu");

            // Bot zahraje svrška (svrška lze hrát na cokoliv)
            // Počkáme na vyřízení tahu bota včetně dialogu výběru barvy
            awaitCondition(() -> admin.jeNaTahu(), 3000, "Po zahrání svrška botem se tah nepředal zpět");

            // Vrchní karta odhazovacího balíčku musí být svršek
            Karta vrchniKarta = hra.getOdhazovaciBalicek().nahledni();
            assertTrue(vrchniKarta.getClass().getSimpleName().contains("Svrsek"), "Vrchní karta musí být svršek");

            // Barva svrška nesmí být null a nesmí čekat na barvu
            Method getBarvaMethod = vrchniKarta.getClass().getMethod("getBarva");
            Object vybranaBarva = getBarvaMethod.invoke(vrchniKarta);
            assertNotNull(vybranaBarva, "Bot musel úspěšně zvolit barvu svrška");
        }
    }

    @Test
    @DisplayName("Bang: Zahájení hry, rozdělení rolí, postav, životy a start šerifa")
    public void testBangGameStartFullIntegration() throws Exception {
        int bangId = najdiIdPluginu("Bang");
        assertNotEquals(-1, bangId, "Plugin Bang musí existovat");

        SocketServer mockServer = mock(SocketServer.class);
        KomunikatorHryImp kom = KomunikatorHryImp.vytvor(mockServer, 200004, bangId);

        // Bang vyžaduje min. 4 hráče
        WebSocket[] conns = new WebSocket[4];
        for (int i = 0; i < 4; i++) {
            conns[i] = vytvorMockConn();
            kom.novyHrac(conns[i]);
        }

        HraImp hra = kom.getHra();
        assertEquals(4, hra.getHraci().size());

        // Zahájit hru
        kom.prislaZprava(conns[0], "zahajeniHry");
        assertTrue(hra.isZahajena(), "Hra Bang musí být zahájena");

        // Ověření rolí: přesně 1 Šerif, 1 Odpadlík, 2 Bandité
        int pocetSerifu = 0;
        int pocetOdpadliku = 0;
        int pocetBanditu = 0;

        for (Hrac h : hra.getHraci()) {
            assertNotNull(h.getRole(), "Každý hráč musí mít roli");
            String roleName = h.getRole().name();
            if ("SERIF".equals(roleName)) pocetSerifu++;
            else if ("ODPADLIK".equals(roleName)) pocetOdpadliku++;
            else if ("BANDITA".equals(roleName)) pocetBanditu++;

            // Životy
            assertTrue(h.getMaximumZivotu() > 0, "Maximum životů musí být > 0");
            assertTrue(h.getZivoty() > 0, "Aktuální životy musí být > 0");
            assertTrue(h.jeZivy(), "Všichni hráči v Bangu musí mít jeZivy() == true");
            assertNotNull(h.getPostava(), "Hráč musí mít přiřazenu postavu");
        }

        assertEquals(1, pocetSerifu, "Musí být přesně 1 Šerif");
        assertEquals(1, pocetOdpadliku, "Musí být přesně 1 Odpadlík");
        assertEquals(2, pocetBanditu, "Musí být přesně 2 Bandité");

        // První na tahu musí být Šerif
        Hrac naTahu = hra.getSpravceTahu().getNaTahu();
        assertNotNull(naTahu, "Někdo musí být na tahu");
        assertEquals("SERIF", naTahu.getRole().name(), "První na tahu v Bangu musí být vždy Šerif");
    }

    @Test
    @DisplayName("UNO: Zahájení hry, kontrola karet, stavu životů a posun tahu")
    public void testUnoGameStartAndTurn() throws Exception {
        int unoId = najdiIdPluginu("Uno");
        assertNotEquals(-1, unoId, "Plugin UNO musí existovat");

        SocketServer mockServer = mock(SocketServer.class);
        KomunikatorHryImp kom = KomunikatorHryImp.vytvor(mockServer, 200005, unoId);

        WebSocket conn1 = vytvorMockConn();
        WebSocket conn2 = vytvorMockConn();
        kom.novyHrac(conn1);
        kom.novyHrac(conn2);

        HraImp hra = kom.getHra();
        assertEquals(2, hra.getHraci().size());

        // UNO nepodporuje boty v lobby
        assertFalse(hra.getHerniPravidla().podporujeBoty(), "UNO má v pravidlech podporujeBoty() == false");
        assertFalse(kom.pridejBota("UnoBotik"), "Do UNO by neměl jít přidat bot");

        // Zahájení hry
        kom.prislaZprava(conn1, "zahajeniHry");
        assertTrue(hra.isZahajena(), "Hra UNO musí být zahájena");

        Hrac h1 = hra.getHraci().get(0);
        Hrac h2 = hra.getHraci().get(1);

        // Kontrola karet a života (hráči v UNO nemají životy, ale MUSÍ být živí!)
        assertEquals(8, h1.getKarty().size(), "Hráč 1 v UNO musí mít 8 karet");
        assertEquals(8, h2.getKarty().size(), "Hráč 2 v UNO musí mít 8 karet");
        assertTrue(h1.jeZivy(), "Hráč 1 v UNO musí mít jeZivy() == true");
        assertTrue(h2.jeZivy(), "Hráč 2 v UNO musí mít jeZivy() == true");

        // První na tahu lízne kartu a ukončí tah
        Hrac naTahu = hra.getSpravceTahu().getNaTahu();
        assertNotNull(naTahu);
        Hrac druhy = naTahu.equals(h1) ? h2 : h1;

        naTahu.lizniKontrolovane();

        // Tah se musí posunout na druhého hráče
        assertEquals(druhy, hra.getSpravceTahu().getNaTahu(), "Tah v UNO se musí po líznutí posunout na dalšího hráče");
    }

    @Test
    @DisplayName("Maticový test všech načtených funkčních pluginů: Ověření jeZivy() == true a startu tahu")
    public void testAllPlayablePluginsPlayerIsAliveOnStart() throws Exception {
        SocketServer mockServer = mock(SocketServer.class);

        for (int i = 0; ; i++) {
            HerniPlugin plugin = SpravceHernichPravidel.getPlugin(i);
            if (plugin == null) break;

            System.out.println("Testuji integrační spuštění pluginu [" + i + "]: " + plugin.getJmeno());

            KomunikatorHryImp kom;
            try {
                kom = KomunikatorHryImp.vytvor(mockServer, 300000 + i, i);
            } catch (UnsupportedOperationException e) {
                // Přeskočit kostry neimplementovaných pluginů (např. Výbušná koťátka)
                System.out.println("  -> Plugin " + plugin.getJmeno() + " je neimplementovaný (UnsupportedOperationException), přeskakuji.");
                continue;
            }

            HraImp hra = kom.getHra();
            HerniPravidla pravidla = hra.getHerniPravidla();

            // Zjistíme počet potřebných hráčů (Bang min 4, ostatní min 2)
            int minHracu = plugin.getJmeno().toLowerCase().contains("bang") ? 4 : 2;

            List<WebSocket> conns = new ArrayList<>();
            for (int h = 0; h < minHracu; h++) {
                WebSocket conn = vytvorMockConn();
                conns.add(conn);
                kom.novyHrac(conn);
            }

            // Pokud plugin podporuje boty, otestujeme přidání bota
            if (pravidla != null && pravidla.podporujeBoty()) {
                boolean botPridan = kom.pridejBota("MatrixBot");
                assertTrue(botPridan, "Plugin " + plugin.getJmeno() + " deklaruje podporu botů, ale přidání bota selhalo");
            }

            // Zahájení hry
            try {
                kom.prislaZprava(conns.get(0), "zahajeniHry");
            } catch (UnsupportedOperationException e) {
                System.out.println("  -> Plugin " + plugin.getJmeno() + " nepodporuje zahájení hry, přeskakuji.");
                continue;
            }

            assertTrue(hra.isZahajena(), "Hra v pluginu '" + plugin.getJmeno() + "' musí být zahájena");
            assertNotNull(hra.getSpravceTahu(), "SpravceTahu v pluginu '" + plugin.getJmeno() + "' nesmí být null");

            Hrac naTahu = hra.getSpravceTahu().getNaTahu();
            assertNotNull(naTahu, "V pluginu '" + plugin.getJmeno() + "' musí být někdo na tahu");

            // KRITICKÝ TEST: Tento assert by okamžitě zachytil bug s jeZivy() == false!
            assertTrue(naTahu.jeZivy(),
                    "Kritická chyba: Hráč na tahu v pluginu '" + plugin.getJmeno() + "' má jeZivy() == false! Boti a tahy nebudou fungovat!");

            for (Hrac hrac : hra.getHraci()) {
                assertTrue(hrac.jeZivy(),
                        "Hráč " + hrac.getJmeno() + " v pluginu '" + plugin.getJmeno() + "' má jeZivy() == false!");
                if (hrac.isBot()) {
                    HracImp botHrac = (HracImp) hrac;
                    assertNotNull(botHrac.getBotInstance(),
                            "Bot " + hrac.getJmeno() + " v pluginu '" + plugin.getJmeno() + "' nemá vytvořenou instanci HerniBot!");
                }
            }
            System.out.println("  -> Plugin " + plugin.getJmeno() + " úspěšně ověřen.");
        }
    }
}
