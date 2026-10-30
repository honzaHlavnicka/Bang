package cz.honzaa.bang.net;

import cz.honzaa.bang.HraImp;
import cz.honzaa.bang.pravidla.SpravceHernichPravidel;
import cz.honzaa.bang.sdk.Chyba;
import cz.honzaa.bang.sdk.HerniPravidla;
import cz.honzaa.bang.sdk.HerniPlugin;
import cz.honzaa.bang.sdk.konfigurace.HerniKonfigurace;
import cz.honzaa.bang.sdk.konfigurace.KonfiguracniPolozka;
import cz.honzaa.bang.sdk.konfigurace.KonfiguracniSchema;
import org.java_websocket.WebSocket;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.net.InetSocketAddress;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

public class GameConfigProtocolTest {

    private SocketServer server;
    private int customPluginId;

    private static class TestRulesWithConfig implements HerniPravidla {
        private final cz.honzaa.bang.sdk.Hra hra;
        private HerniKonfigurace config;

        public TestRulesWithConfig(cz.honzaa.bang.sdk.Hra hra) {
            this.hra = hra;
        }

        @Override
        public KonfiguracniSchema getKonfiguracniSchema() {
            return new KonfiguracniSchema()
                    .pridejSekci("pravidla", "Pravidla", s -> s
                            .polozka(KonfiguracniPolozka.bool("pivoProDva", "Pivo ve 2").vychozi(false))
                            .polozka(KonfiguracniPolozka.vyber("limitKaret", "Limit karet")
                                    .moznost("AKTUALNI", "Aktuální")
                                    .moznost("BEZ_LIMITU", "Bez limitu")
                                    .vychozi("AKTUALNI"))
                    );
        }

        @Override
        public void aplikujKonfiguraci(HerniKonfigurace konfigurace) {
            this.config = konfigurace;
        }

        @Override public void poSpusteniHry() {}
        @Override public void pripravitHrace(cz.honzaa.bang.sdk.Hrac hrac) {}
        @Override public void poOdehrani(cz.honzaa.bang.sdk.Hrac kym) {}
        @Override public void dosliZivoty(cz.honzaa.bang.sdk.Hrac komu) {}
        @Override public boolean hracChceUkoncitTah(cz.honzaa.bang.sdk.Hrac kdo) { return true; }
        @Override public boolean hracChceLiznout(cz.honzaa.bang.sdk.Hrac kdo) { return true; }
        @Override public void pripravBalicek(cz.honzaa.bang.sdk.Balicek<cz.honzaa.bang.sdk.Karta> balicek) {}
    }

    @BeforeEach
    public void setUp() {
        server = new SocketServer(new InetSocketAddress(0));
        customPluginId = SpravceHernichPravidel.pridejPlugin(new HerniPlugin() {
            @Override public String getJmeno() { return "Test Game Config"; }
            @Override public String getPopis() { return "Test"; }
            @Override public String getURLPravidel() { return "http://example.com"; }
            @Override public HerniPravidla vytvor(cz.honzaa.bang.sdk.Hra hra) {
                return new TestRulesWithConfig(hra);
            }
        });
    }

    private String extractIdHry(WebSocket conn) {
        ArgumentCaptor<String> captor = ArgumentCaptor.forClass(String.class);
        verify(conn, atLeastOnce()).send(captor.capture());
        return captor.getAllValues().stream()
                .filter(z -> z.startsWith("novaHra:"))
                .findFirst()
                .orElseThrow()
                .replace("novaHra:", "")
                .trim();
    }

    @Test
    public void testOdeslaniSchématuPriZalozeniAPripojeni() {
        WebSocket adminConn = mock(WebSocket.class);
        when(adminConn.isOpen()).thenReturn(true);
        server.onMessage(adminConn, "novaHra:" + customPluginId);

        ArgumentCaptor<String> adminCaptor = ArgumentCaptor.forClass(String.class);
        verify(adminConn, atLeastOnce()).send(adminCaptor.capture());
        List<String> adminMsgs = adminCaptor.getAllValues();

        assertTrue(adminMsgs.stream().anyMatch(z -> z.startsWith("konfiguraceSchema:") && z.contains("pivoProDva")),
                "Admin musí obdržet konfiguraceSchema: " + adminMsgs);

        String idHry = extractIdHry(adminConn);

        WebSocket hrac2Conn = mock(WebSocket.class);
        when(hrac2Conn.isOpen()).thenReturn(true);
        server.onMessage(hrac2Conn, "pripojeniKeHre:" + idHry);

        ArgumentCaptor<String> h2Captor = ArgumentCaptor.forClass(String.class);
        verify(hrac2Conn, atLeastOnce()).send(h2Captor.capture());
        List<String> h2Msgs = h2Captor.getAllValues();

        assertTrue(h2Msgs.stream().anyMatch(z -> z.startsWith("konfiguraceSchema:") && z.contains("pivoProDva")),
                "Druhý hráč musí také obdržet konfiguraceSchema: " + h2Msgs);
    }

    @Test
    public void testAdminMuzeZmenitKonfiguraciARozebraniVsem() {
        WebSocket adminConn = mock(WebSocket.class);
        when(adminConn.isOpen()).thenReturn(true);
        server.onMessage(adminConn, "novaHra:" + customPluginId);
        String idHry = extractIdHry(adminConn);

        WebSocket hrac2Conn = mock(WebSocket.class);
        when(hrac2Conn.isOpen()).thenReturn(true);
        server.onMessage(hrac2Conn, "pripojeniKeHre:" + idHry);

        // Reset mocků pro čisté zachycení
        reset(adminConn);
        when(adminConn.isOpen()).thenReturn(true);
        reset(hrac2Conn);
        when(hrac2Conn.isOpen()).thenReturn(true);

        // Admin odešle změnu konfigurace
        server.onMessage(adminConn, "zmenaKonfigurace:{\"klic\":\"pivoProDva\",\"hodnota\":true}");

        // Ověříme, že oba hráči obdrželi zprávu o změně
        ArgumentCaptor<String> adminCaptor = ArgumentCaptor.forClass(String.class);
        verify(adminConn, atLeastOnce()).send(adminCaptor.capture());
        assertTrue(adminCaptor.getAllValues().stream().anyMatch(z -> z.startsWith("zmenaKonfigurace:") && z.contains("\"klic\":\"pivoProDva\"") && z.contains("true")),
                "Admin musí obdržet broadcast změny: " + adminCaptor.getAllValues());

        ArgumentCaptor<String> h2Captor = ArgumentCaptor.forClass(String.class);
        verify(hrac2Conn, atLeastOnce()).send(h2Captor.capture());
        assertTrue(h2Captor.getAllValues().stream().anyMatch(z -> z.startsWith("zmenaKonfigurace:") && z.contains("\"klic\":\"pivoProDva\"") && z.contains("true")),
                "Hráč 2 musí obdržet broadcast změny: " + h2Captor.getAllValues());
    }

    @Test
    public void testNeAdminNemuzeMenitKonfiguraci() {
        WebSocket adminConn = mock(WebSocket.class);
        when(adminConn.isOpen()).thenReturn(true);
        server.onMessage(adminConn, "novaHra:" + customPluginId);
        String idHry = extractIdHry(adminConn);

        WebSocket hrac2Conn = mock(WebSocket.class);
        when(hrac2Conn.isOpen()).thenReturn(true);
        server.onMessage(hrac2Conn, "pripojeniKeHre:" + idHry);

        reset(hrac2Conn);
        when(hrac2Conn.isOpen()).thenReturn(true);

        // Hráč 2 (ne admin) se pokusí změnit konfiguraci
        server.onMessage(hrac2Conn, "zmenaKonfigurace:{\"klic\":\"pivoProDva\",\"hodnota\":true}");

        ArgumentCaptor<String> captor = ArgumentCaptor.forClass(String.class);
        verify(hrac2Conn, atLeastOnce()).send(captor.capture());
        assertTrue(captor.getAllValues().stream().anyMatch(z -> z.startsWith("error:") && z.contains("\"kod\":" + Chyba.NEJSI_ADMIN_HRY.getKod())),
                "Ne-admin musí být odmítnut s chybou NEJSI_ADMIN_HRY: " + captor.getAllValues());
    }

    @Test
    public void testKonfiguraciNelzeMenitPoZahajeniHry() {
        WebSocket adminConn = mock(WebSocket.class);
        when(adminConn.isOpen()).thenReturn(true);
        server.onMessage(adminConn, "novaHra:" + customPluginId);
        String idHry = extractIdHry(adminConn);

        WebSocket hrac2Conn = mock(WebSocket.class);
        when(hrac2Conn.isOpen()).thenReturn(true);
        server.onMessage(hrac2Conn, "pripojeniKeHre:" + idHry);

        // Admin zahájí hru
        server.onMessage(adminConn, "zahajeniHry");

        reset(adminConn);
        when(adminConn.isOpen()).thenReturn(true);

        // Pokus o změnu konfigurace po zahájení
        server.onMessage(adminConn, "zmenaKonfigurace:{\"klic\":\"pivoProDva\",\"hodnota\":true}");

        ArgumentCaptor<String> captor = ArgumentCaptor.forClass(String.class);
        verify(adminConn, atLeastOnce()).send(captor.capture());
        assertTrue(captor.getAllValues().stream().anyMatch(z -> z.startsWith("error:") && z.contains("\"kod\":" + Chyba.HRA_UZ_ZAHAJENA.getKod())),
                "Změna po startu musí být odmítnuta s chybou HRA_UZ_ZAHAJENA: " + captor.getAllValues());
    }
}
