package cz.honzaa.bang;

import cz.honzaa.bang.javascript.PoligotHerniPravidla;
import cz.honzaa.bang.net.KomunikatorHryImp;
import cz.honzaa.bang.net.SocketServer;
import cz.honzaa.bang.pravidla.NacitacPluginu;
import cz.honzaa.bang.pravidla.SpravceHernichPravidel;
import cz.honzaa.bang.sdk.HerniPlugin;
import cz.honzaa.bang.sdk.Hrac;
import cz.honzaa.bang.sdk.konfigurace.KonfiguracniSchema;
import org.java_websocket.WebSocket;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/**
 * Integrační testy načítání, bezpečnosti a plného životního cyklu JS i Python pluginů na serveru.
 */
public class PolyglotServerIntegrationTest {

    @Test
    public void testNacitacPluginuBlokujePathTraversalANepodporovaneJazyky(@TempDir Path tempDir) throws Exception {
        // Citlivý soubor mimo složku pluginu
        Files.writeString(tempDir.resolve("tajne.js"), "const PravidlaPluginu = {};");

        // 1. Path traversal v spousteciSoubor
        Path zlyPlugin = tempDir.resolve("zly-plugin");
        Files.createDirectories(zlyPlugin);
        Path zlyManifest = zlyPlugin.resolve("plugin.json");
        Files.writeString(zlyManifest, """
                {
                  "nazev": "Zlý plugin",
                  "jazyk": "js",
                  "spousteciSoubor": "../tajne.js"
                }
                """);
        assertTrue(NacitacPluginu.nactiPluginyZManifestu(zlyManifest).isEmpty(),
                "Path traversal přes ../ musí být odmítnut");

        // 2. Nepodporovaný jazyk
        Path rubyPlugin = tempDir.resolve("ruby-plugin");
        Files.createDirectories(rubyPlugin);
        Files.writeString(rubyPlugin.resolve("main.rb"), "puts 'hi'");
        Path rubyManifest = rubyPlugin.resolve("plugin.json");
        Files.writeString(rubyManifest, """
                {
                  "nazev": "Ruby hra",
                  "jazyk": "ruby",
                  "spousteciSoubor": "main.rb"
                }
                """);
        assertTrue(NacitacPluginu.nactiPluginyZManifestu(rubyManifest).isEmpty(),
                "Nepodporovaný jazyk musí být odmítnut");

        // 3. Validní Python plugin se zkratkou "py" a výchozím souborem main.py
        Path pyPlugin = tempDir.resolve("py-hra");
        Files.createDirectories(pyPlugin);
        Files.writeString(pyPlugin.resolve("main.py"), "class PravidlaPluginu:\n    pass\n");
        Path pyManifest = pyPlugin.resolve("plugin.json");
        Files.writeString(pyManifest, """
                {
                  "nazev": "PyTest",
                  "jazyk": "py"
                }
                """);
        List<HerniPlugin> nactene = NacitacPluginu.nactiPluginyZManifestu(pyManifest);
        assertEquals(1, nactene.size(), "Python plugin se zkratkou 'py' a výchozím main.py se musí načíst");
        assertEquals("PyTest", nactene.get(0).getJmeno());
    }

    @Test
    public void testPlnyBehHryPrsiJsAPrsiPythonVcetneBotuKonfiguraceAUklidu() {
        SpravceHernichPravidel.pregeneruj();

        int idJs = najdiPluginPodleJmena("Prší JS");
        int idPy = najdiPluginPodleJmena("Prší Python");
        assertTrue(idJs >= 0, "Plugin 'Prší JS' musí být načten");
        assertTrue(idPy >= 0, "Plugin 'Prší Python' musí být načten");

        overPrsiPlugin(idJs, "Prší JS");
        overPrsiPlugin(idPy, "Prší Python");
    }

    private int najdiPluginPodleJmena(String jmeno) {
        for (int i = 0; SpravceHernichPravidel.getPlugin(i) != null; i++) {
            if (jmeno.equals(SpravceHernichPravidel.getPlugin(i).getJmeno())) {
                return i;
            }
        }
        return -1;
    }

    private void overPrsiPlugin(int pluginId, String nazev) {
        SocketServer mockServer = mock(SocketServer.class);
        KomunikatorHryImp kom = KomunikatorHryImp.vytvor(mockServer, 555000 + pluginId, pluginId);
        HraImp hra = kom.getHra();

        assertInstanceOf(PoligotHerniPravidla.class, hra.getHerniPravidla());
        assertEquals(32, hra.getBalicek().pocet(), nazev + " musí mít 32 karet v balíčku");
        assertTrue(hra.getHerniPravidla().podporujeBoty(), nazev + " musí podporovat boty");

        // Konfigurace před startem hry
        KonfiguracniSchema schema = hra.getHerniPravidla().getKonfiguracniSchema();
        assertNotNull(schema, nazev + " musí mít konfigurační schéma");
        kom.zpracujZmenuKonfigurace("POCET_KARET", 5);

        // Připojení člověka + bota
        WebSocket conn = mock(WebSocket.class);
        when(conn.isOpen()).thenReturn(true);
        assertTrue(kom.novyHrac(conn));
        assertTrue(kom.pridejBota("Bot " + nazev));

        // Zahájení hry
        hra.setZahajena(true);
        assertTrue(hra.isZahajena());
        assertFalse(hra.getOdhazovaciBalicek().jePrazdny(), nazev + " musí otočit vrchní kartu");

        List<Hrac> hraci = hra.getHraci();
        assertEquals(2, hraci.size());
        assertEquals(5, hraci.get(0).getKarty().size(), nazev + " musí respektovat konfiguraci POCET_KARET=5");
        assertEquals(5, hraci.get(1).getKarty().size());

        // Hráč na tahu si zkusí líznout kontrolovaně
        Hrac naTahu = hra.getSpravceTahu().getNaTahu();
        int predLiznutim = naTahu.getKarty().size();
        naTahu.lizniKontrolovane();
        assertEquals(predLiznutim + 1, naTahu.getKarty().size(), nazev + " musí dovolit hráči na tahu líznout");

        // Úklid hry musí korektně ukončit hru i sandbox
        kom.cleanup();
        assertTrue(hra.isUkoncena(), nazev + " musí být po cleanup() ukončena");
    }
}
