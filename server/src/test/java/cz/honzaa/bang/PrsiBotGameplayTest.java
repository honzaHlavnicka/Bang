package cz.honzaa.bang;

import cz.honzaa.bang.net.KomunikatorHryImp;
import cz.honzaa.bang.net.SocketServer;
import cz.honzaa.bang.pravidla.SpravceHernichPravidel;
import cz.honzaa.bang.sdk.HerniPlugin;
import cz.honzaa.bang.sdk.Hrac;
import cz.honzaa.bang.sdk.Karta;
import org.java_websocket.WebSocket;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

public class PrsiBotGameplayTest {

    private static int typHryPrsi = -1;

    @BeforeAll
    public static void init() {
        SpravceHernichPravidel.pregeneruj();
        for (int i = 0; ; i++) {
            HerniPlugin p = SpravceHernichPravidel.getPlugin(i);
            if (p == null) break;
            if ("Prší".equalsIgnoreCase(p.getJmeno())) {
                typHryPrsi = i;
                break;
            }
        }
        System.out.println("Nalezeno Prsi s ID: " + typHryPrsi);
    }

    @Test
    public void testHraPrsiSBotem() throws Exception {
        assertNotEquals(-1, typHryPrsi, "Plugin Prší musí existovat");

        SocketServer mockServer = mock(SocketServer.class);
        KomunikatorHryImp kom = KomunikatorHryImp.vytvor(mockServer, 112233, typHryPrsi);
        WebSocket mockConnAdmin = mock(WebSocket.class);
        when(mockConnAdmin.isOpen()).thenReturn(true);

        kom.novyHrac(mockConnAdmin);
        HracImp admin = kom.getAdmin();
        assertNotNull(admin);

        boolean botPridan = kom.pridejBota("TestBot");
        assertTrue(botPridan, "Bot by měl být úspěšně přidán");

        HraImp hra = kom.getHra();
        assertEquals(2, hra.getHraci().size());
        HracImp botHrac = (HracImp) hra.getHraci().get(1);
        assertTrue(botHrac.isBot());

        // Zahájit hru
        kom.prislaZprava(mockConnAdmin, "zahajeniHry");
        assertTrue(hra.isZahajena(), "Hra by měla být zahájena");
        assertNotNull(botHrac.getBotInstance(), "BotInstance by měla být vytvořena");

        System.out.println("Počet karet admina: " + admin.getKarty().size());
        System.out.println("Počet karet bota: " + botHrac.getKarty().size());
        System.out.println("Vrchní karta odhazovacího balíčku: " + hra.getOdhazovaciBalicek().nahledni());
        System.out.println("Na tahu je: " + hra.getSpravceTahu().getNaTahu().getJmeno());

        // Simulujeme tah hráče admina
        if (admin.jeNaTahu()) {
            System.out.println("Admin je na tahu, hledám hratelnou kartu...");
            Karta hratelna = null;
            for (Karta k : admin.getKarty()) {
                if (!k.getClass().getSimpleName().contains("Eso") && !k.getClass().getSimpleName().contains("Svrsek") && hra.getHerniPravidla().muzeZahrat(k, admin)) {
                    hratelna = k;
                    break;
                }
            }
            if (hratelna != null) {
                System.out.println("Admin hraje kartu: " + hratelna);
                admin.odehranaKarta(String.valueOf(hratelna.getId()));
            } else {
                System.out.println("Admin si líže...");
                admin.lizniKontrolovane();
            }
        }

        System.out.println("Po tahu admina je na tahu: " + hra.getSpravceTahu().getNaTahu().getJmeno());
        assertTrue(botHrac.jeNaTahu(), "Nyní by měl být na tahu bot");

        // Počkáme na naplánovaný tah bota (default delay je 1500 ms)
        System.out.println("Čekám na tah bota...");
        Thread.sleep(2500);

        System.out.println("Po tahu bota je na tahu: " + hra.getSpravceTahu().getNaTahu().getJmeno());
        System.out.println("Karet bota po tahu: " + botHrac.getKarty().size());
        System.out.println("Vrchní karta odhazovacího: " + hra.getOdhazovaciBalicek().nahledni());

        // Bot musel odehrát (zahrát kartu nebo líznout) -> tah se musel posunout zpět na admina!
        assertTrue(admin.jeNaTahu(), "Po tahu bota by měl být na tahu opět admin");
    }
}
