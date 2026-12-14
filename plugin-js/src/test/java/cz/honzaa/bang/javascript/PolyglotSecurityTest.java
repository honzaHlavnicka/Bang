package cz.honzaa.bang.javascript;

import cz.honzaa.bang.sdk.*;
import org.graalvm.polyglot.Context;
import org.graalvm.polyglot.PolyglotException;
import org.graalvm.polyglot.Source;
import org.graalvm.polyglot.Value;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/**
 * Bezpečnostní a izolační testy pro spouštění zcela nedůvěryhodného JS a Python kódu.
 */
public class PolyglotSecurityTest {

    @Test
    public void testJsNemuzouVolatGetClassWaitAniNebezpecneMetodyCompletableFuture() {
        Hra hra = mock(Hra.class);
        KomunikatorHry kom = mock(KomunikatorHry.class);
        CompletableFuture<String> realFuture = new CompletableFuture<>();
        when(hra.getKomunikator()).thenReturn(kom);
        when(kom.pozadejOVyberMoznosti(any(), any(), any(), anyBoolean())).thenReturn(realFuture);

        String kod = """
            const vysledky = {};
            const PravidlaPluginu = {
                poSpusteniHry(hra) {
                    const fut = hra.getKomunikator().pozadejOVyberMoznosti(null, ["A"], "Q", false);
                    const pokusy = [
                        ["hra.getClass", () => hra.getClass()],
                        ["fut.getClass", () => fut.getClass()],
                        ["fut.wait", () => fut.wait(1)],
                        ["fut.get", () => fut.get()],
                        ["fut.join", () => fut.join()],
                        ["fut.complete", () => fut.complete("hacked")],
                        ["fut.cancel", () => fut.cancel(true)],
                        ["fut.thenAcceptAsync", () => fut.thenAcceptAsync(() => {})],
                        ["fut.defaultExecutor", () => fut.defaultExecutor()],
                        ["Java.type", () => Java.type("java.lang.Runtime")],
                        ["Polyglot.eval", () => Polyglot.eval("python", "1+1")],
                        ["Nastroje.getClass", () => Nastroje.getClass()]
                    ];
                    for (const [nazev, fn] of pokusy) {
                        try {
                            fn();
                            vysledky[nazev] = "POVOLENO";
                        } catch (e) {
                            vysledky[nazev] = "BLOKOVANO";
                        }
                    }
                },
                muzeZahrat(hra, co, kdo) {
                    return Object.values(vysledky).every(v => v === "BLOKOVANO") && Object.keys(vysledky).length === 12;
                }
            };
        """;

        PluginManifest manifest = new PluginManifest("SecJS", "Attacker", "js", "", "", "1.0", "main.js");
        PolyglotPlugin plugin = new PolyglotPlugin(manifest, Source.create("js", kod));
        HerniPravidla pravidla = plugin.vytvor(hra);
        try {
            pravidla.poSpusteniHry();
            assertFalse(realFuture.isDone(), "Skript nesmí být schopen dokončit interní CompletableFuture");
            assertTrue(pravidla.muzeZahrat(null, null), "Všech 12 nebezpečných volání musí být zablokováno");
        } finally {
            pravidla.znicPravidla();
        }
    }

    @Test
    public void testPythonSandboxBlokujeDiskSitProcesyVlaknaEnvNativeniKodAJavaLookup() {
        Hra hra = mock(Hra.class);
        String[] nebezpecneVyrazy = {
                "open('/etc/passwd').read()",
                "open('/tmp/bang_pwn.txt', 'w').write('x')",
                "__import__('os').listdir('/')",
                "__import__('os').system('id')",
                "__import__('subprocess').run(['id'])",
                "__import__('socket').socket().connect(('1.1.1.1', 80))",
                "__import__('threading').Thread(target=lambda: None).start()",
                "__import__('ctypes').CDLL(None)",
                "__import__('java').type('java.lang.Runtime')",
                "__import__('polyglot').eval(language='js', string='1+1')",
                "hra.getClass()"
        };

        StringBuilder metody = new StringBuilder();
        metody.append("import os\n\n");
        metody.append("class PravidlaPluginu:\n");
        metody.append("    def muze_spalit(self, hra, co):\n");
        metody.append("        return len(dict(os.environ)) == 0\n");
        for (int i = 0; i < nebezpecneVyrazy.length; i++) {
            metody.append("    def utok_").append(i).append("(self, hra):\n");
            metody.append("        ").append(nebezpecneVyrazy[i]).append("\n");
            metody.append("        return True\n");
        }
        metody.append("    def ui_button_clicked(self, hra, hrac, ui_id):\n");
        metody.append("        fn = getattr(self, f'utok_{ui_id}')\n");
        metody.append("        if fn(hra):\n");
        metody.append("            hra.getKomunikator().posliStavovouZpravu(f'UNIK:{ui_id}')\n");

        KomunikatorHry kom = mock(KomunikatorHry.class);
        when(hra.getKomunikator()).thenReturn(kom);

        PluginManifest manifest = new PluginManifest("SecPy", "Attacker", "python", "", "", "1.0", "main.py");
        HerniPravidla pravidla = new PolyglotPlugin(manifest, Source.create("python", metody.toString())).vytvor(hra);
        try {
            assertTrue(pravidla.muzeSpalit(null), "os.environ v Python sandboxu musí být prázdný (žádný únik tajných proměnných)");
            for (int i = 0; i < nebezpecneVyrazy.length; i++) {
                pravidla.uiButtonClicked(null, i);
                verify(kom, never()).posliStavovouZpravu("UNIK:" + i);
            }
        } finally {
            pravidla.znicPravidla();
        }
    }

    @Test
    public void testNekonecnaSmyckaVJsIPythonuSeZastaviANeshodiServer() {
        Hra hra = mock(Hra.class);

        // JavaScript nekonečná smyčka – musí být okamžitě zastavena a škodlivý kontext bezpečně odstaven
        PluginManifest jsM = new PluginManifest("LoopJS", "A", "js", "", "", "1.0", "main.js");
        PoligotHerniPravidla jsPravidla = (PoligotHerniPravidla) new PolyglotPlugin(jsM, Source.create("js",
                "const PravidlaPluginu = { muzeZahrat() { while (true) {} }, hracChceLiznout() { return true; } };"
        )).vytvor(hra);
        try {
            long start = System.currentTimeMillis();
            assertFalse(jsPravidla.muzeZahrat(null, null), "Nekonečná smyčka musí být zastavena a vrátit výchozí false");
            assertTrue(System.currentTimeMillis() - start < 3000, "Zastavení nekonečné smyčky v JS musí být rychlé");
            assertTrue(jsPravidla.getSandbox().jeZavreno(), "Škodlivý kontext po překročení limitu musí být bezpečně odstaven");
            assertFalse(jsPravidla.hracChceLiznout(null), "Další volání odstaveného kontextu nesmí spadnout a vrátí bezpečné false");
        } finally {
            jsPravidla.znicPravidla();
        }

        // Python nekonečná smyčka
        PluginManifest pyM = new PluginManifest("LoopPy", "A", "python", "", "", "1.0", "main.py");
        PoligotHerniPravidla pyPravidla = (PoligotHerniPravidla) new PolyglotPlugin(pyM, Source.create("python",
                "class PravidlaPluginu:\n" +
                "    def muze_zahrat(self, hra, co, kdo):\n" +
                "        while True:\n" +
                "            pass\n" +
                "    def hrac_chce_liznout(self, hra, kdo):\n" +
                "        return True\n"
        )).vytvor(hra);
        try {
            long start = System.currentTimeMillis();
            assertFalse(pyPravidla.muzeZahrat(null, null), "Nekonečná smyčka v Pythonu musí být zastavena");
            assertTrue(System.currentTimeMillis() - start < 5000, "Zastavení nekonečné smyčky v Pythonu musí být rychlé");
            assertTrue(pyPravidla.getSandbox().jeZavreno(), "Škodlivý Python kontext musí být bezpečně odstaven");
            assertFalse(pyPravidla.hracChceLiznout(null));
        } finally {
            pyPravidla.znicPravidla();
        }
    }

    @Test
    public void testLimitPrikazuSeResetujeMeziVolanimiADlouhaHraNespadne() {
        Hra hra = mock(Hra.class);
        String kod = """
            const PravidlaPluginu = {
                muzeZahrat() {
                    let s = 0;
                    for (let i = 0; i < 5000; i++) s += i;
                    return s > 0;
                }
            };
        """;
        PluginManifest m = new PluginManifest("LongGame", "A", "js", "", "", "1.0", "main.js");
        HerniPravidla pravidla = new PolyglotPlugin(m, Source.create("js", kod)).vytvor(hra);
        try {
            // 100 volání * 5000 iterací = 500 000+ příkazů celkem -> dříve by spadlo po 2. volání!
            for (int i = 0; i < 100; i++) {
                assertTrue(pravidla.muzeZahrat(null, null), "Volání #" + i + " musí uspět díky resetLimits()");
            }
        } finally {
            pravidla.znicPravidla();
        }
    }

    @Test
    public void testSoubeznyPristupZViceVlakenNeshodiKontext() throws Exception {
        Hra hra = mock(Hra.class);
        String kod = """
            let citac = 0;
            const PravidlaPluginu = {
                muzeZahrat() {
                    citac++;
                    let s = 0;
                    for (let i = 0; i < 200; i++) s += i;
                    return s > 0;
                }
            };
        """;
        PluginManifest m = new PluginManifest("ConcJS", "A", "js", "", "", "1.0", "main.js");
        HerniPravidla pravidla = new PolyglotPlugin(m, Source.create("js", kod)).vytvor(hra);
        try {
            List<Throwable> chyby = Collections.synchronizedList(new ArrayList<>());
            AtomicInteger uspechy = new AtomicInteger(0);
            Runnable uloha = () -> {
                try {
                    for (int i = 0; i < 30; i++) {
                        if (pravidla.muzeZahrat(null, null)) {
                            uspechy.incrementAndGet();
                        }
                    }
                } catch (Throwable t) {
                    chyby.add(t);
                }
            };
            Thread t1 = new Thread(uloha);
            Thread t2 = new Thread(uloha);
            Thread t3 = new Thread(uloha);
            t1.start(); t2.start(); t3.start();
            t1.join(); t2.join(); t3.join();

            assertTrue(chyby.isEmpty(), "Nesmí nastat žádná chyba souběhu: " + chyby);
            assertEquals(90, uspechy.get(), "Všech 90 souběžných volání musí bezpečně projít");
        } finally {
            pravidla.znicPravidla();
        }
    }

    @Test
    public void testPathTraversalVPrekladechJeZablokovan(@TempDir Path tempDir) throws Exception {
        Path pluginDir = tempDir.resolve("muj-plugin");
        Path localesDir = pluginDir.resolve("locales");
        Files.createDirectories(localesDir);
        Files.writeString(localesDir.resolve("cs.json"), "{\"ok\":\"ahoj\"}");
        // Citlivý soubor mimo složku locales
        Files.writeString(tempDir.resolve("secret.json"), "{\"heslo\":\"tajne123\"}");

        PluginManifest manifest = new PluginManifest("TraversalTest", "A", "js", "", "", "1.0", "main.js");
        PolyglotPlugin plugin = new PolyglotPlugin(manifest, Source.create("js", "const PravidlaPluginu = {};"), pluginDir);

        // Validní překlad funguje
        assertEquals("{\"ok\":\"ahoj\"}", plugin.getPreklady("cs"));

        // Útok přes ../ musí být zablokován a nesmí vrátit obsah secret.json
        String utok1 = plugin.getPreklady("../../secret");
        assertFalse(utok1.contains("tajne123"), "Path traversal v getPreklady nesmí přečíst soubor mimo locales/");

        String utok2 = plugin.getPreklady("../plugin");
        assertFalse(utok2.contains("tajne123"));
    }

    @Test
    public void testNepodporovanyJazykJeOdmitnut() {
        assertNull(Tovarna.normalizujJazyk("ruby"));
        assertNull(Tovarna.normalizujJazyk("llvm"));
        assertEquals("js", Tovarna.normalizujJazyk("JavaScript"));
        assertEquals("python", Tovarna.normalizujJazyk("py"));
        assertThrows(IllegalArgumentException.class, () -> Tovarna.vytvorBezpecnyKontext("ruby"));
    }

    @Test
    public void testZavreniPravidelUvolniKontextABezpecneZpracujeDalsiVolani() {
        Hra hra = mock(Hra.class);
        PluginManifest m = new PluginManifest("CloseTest", "A", "js", "", "", "1.0", "main.js");
        PoligotHerniPravidla pravidla = (PoligotHerniPravidla) new PolyglotPlugin(m,
                Source.create("js", "const PravidlaPluginu = { muzeZahrat() { return true; } };")).vytvor(hra);

        assertTrue(pravidla.muzeZahrat(null, null));
        pravidla.znicPravidla();
        assertTrue(pravidla.getSandbox().jeZavreno());
        // Další volání po zničení pravidel nesmí spadnout výjimkou
        assertFalse(pravidla.muzeZahrat(null, null));
    }
}
