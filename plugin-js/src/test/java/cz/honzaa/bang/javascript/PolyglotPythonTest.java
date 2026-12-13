package cz.honzaa.bang.javascript;

import cz.honzaa.bang.sdk.*;
import cz.honzaa.bang.sdk.konfigurace.HerniKonfigurace;
import cz.honzaa.bang.sdk.konfigurace.KonfiguracniSchema;
import org.graalvm.polyglot.Source;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.util.*;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/**
 * Komplexní funkční testy Python (GraalPy) pluginů – třídy, dicty, snake_case,
 * boti, konfigurace, lokalizace, vlastní chyby zahrání, dialogy i standardní knihovna (random/math/json).
 */
public class PolyglotPythonTest {

    private static class TestBalicek implements Balicek<Karta> {
        final List<Karta> karty = new ArrayList<>();
        @Override public void zamichej() {}
        @Override public Karta lizni() { return karty.isEmpty() ? null : karty.remove(karty.size() - 1); }
        @Override public List<Karta> lizni(int n) { return List.of(); }
        @Override public List<Karta> nahledni(int n) { return List.copyOf(karty); }
        @Override public Karta nahledni() { return karty.isEmpty() ? null : karty.get(karty.size() - 1); }
        @Override public void vratNaSpodek(Karta karta) { karty.add(0, karta); }
        @Override public void vratNahoru(Karta karta) { karty.add(karta); }
        @Override public boolean jePrazdny() { return karty.isEmpty(); }
        @Override public int pocet() { return karty.size(); }
        @Override public void otoc() { Collections.reverse(karty); }
    }

    @Test
    public void testKompletniIdiomatickyPythonPlugin() throws Exception {
        Hra hra = mock(Hra.class);
        KomunikatorHry kom = mock(KomunikatorHry.class);
        SpravceTahu spravce = mock(SpravceTahu.class);
        Hrac h1 = mock(Hrac.class);
        Hrac h2 = mock(Hrac.class);
        when(h1.getId()).thenReturn(10);
        when(h1.getJmeno()).thenReturn("Anna");
        when(h2.getId()).thenReturn(20);
        when(h2.getJmeno()).thenReturn("Bob");
        when(hra.getHraci()).thenReturn(new ArrayList<>(List.of(h1, h2)));
        when(hra.getKomunikator()).thenReturn(kom);
        when(hra.getSpravceTahu()).thenReturn(spravce);

        CompletableFuture<String> dialogFuture = new CompletableFuture<>();
        when(kom.pozadejOVyberMoznosti(eq(h1), anyList(), anyString(), eq(false))).thenReturn(dialogFuture);

        String pythonKod = """
            import math
            import json
            import random

            class MojeKarta:
                def __init__(self, barva, hodnota):
                    self.barva = barva
                    self.hodnota = hodnota
                    self.jmeno = f"{hodnota} {barva}"
                    self.obrazek = f"marias/{hodnota.lower()}_{barva.lower()}"

                def odehrat(self, hra, kym):
                    if kym.getId() == 20:
                        nastroje.nejde_zahrat(Chyba.KARTA_NEJDE_ZAHRAT, "$py.error.bob_nesmi")
                    zprava = nastroje.lokalizuj("py.zahral", {"hrac": kym.getJmeno(), "sila": int(math.sqrt(16))})
                    hra.getKomunikator().posliStavovouZpravu(zprava)

                    def po_vyberu(odpoved):
                        hra.getKomunikator().posliRychleOznameni(f"py_vyber:{odpoved}", kym)

                    hra.getKomunikator().pozadejOVyberMoznosti(
                        kym, ["Kule", "Červené"], "Vyber barvu", False
                    ).then_accept(po_vyberu)
                    return True

            class MujBot:
                cas_mezi_tahy = 120

                def na_tahu(self, hra, ja):
                    ja.odehranaKarta("42")

                def pozadavek_na_moznosti(self, hra, ja, moznosti, nadpis):
                    return len(moznosti) - 1

            class PravidlaPluginu:
                podporuje_boty = True

                def __init__(self):
                    self.pocet_karet = 4
                    self.jmena_hracu = []

                def get_konfiguracni_schema(self):
                    return {
                        "sekce": [{
                            "id": "pravidla",
                            "nazev": "Pravidla Python",
                            "polozky": [
                                {"id": "POCET", "typ": "NUMBER", "nazev": "Počet", "vychozi": 4, "min": 1, "max": 10},
                                {"id": "MOD", "typ": "SELECT", "nazev": "Mód", "vychozi": "KLASIK",
                                 "moznosti": [{"hodnota": "KLASIK", "nazev": "Klasický"}, {"hodnota": "TURBO", "nazev": "Turbo"}]}
                            ]
                        }]
                    }

                def aplikuj_konfiguraci(self, hra, config):
                    self.pocet_karet = config.getInt("POCET", 4)

                def get_karty_do_balicku(self):
                    # Mícháme Python třídu i Python dict v jednom balíčku!
                    return [
                        MojeKarta("CERVENE", "ESO"),
                        {
                            "jmeno": "Štít",
                            "obrazek": "barel",
                            "vylozit": lambda pred_koho, kym: True,
                            "get_bonus_odstupu": lambda: 2,
                        }
                    ]

                def get_postavy(self):
                    return [{
                        "jmeno": "Python Hrdina",
                        "name": "py_hero",
                        "popis": "Má +1 dosah",
                        "maximum_zivotu": 5,
                        "pridani_postavy": lambda komu: komu.pridejEfekt(
                            nastroje.vytvor_efekt({"bonus_dosahu": 3})
                        )
                    }]

                def po_spusteni_hry(self, hra):
                    # Přirozená Python iterace a len() nad Java Listem
                    self.jmena_hracu = [h.getJmeno() for h in hra.getHraci()]
                    prvni = hra.getHraci()[0]
                    prvni.setRole(nastroje.vytvor_roli("PSANEC"))
                    # Test obou způsobů přístupu k Chyba enumu v Pythonu
                    assert Chyba.NEJSI_NA_TAHU == Chyba["NEJSI_NA_TAHU"]
                    hra.getKomunikator().posliChybu(prvni, Chyba.NEJSI_NA_TAHU)
                    hra.getKomunikator().posliVysledky([[hra.getHraci()[0]], [hra.getHraci()[1]]])

                def muze_zahrat(self, hra, co, kdo):
                    d = nastroje.data(co)
                    return hasattr(d, "barva") and d.barva == "CERVENE" and len(self.jmena_hracu) == 2

                def get_viditelne_prvky(self):
                    return [UIPrvek.DOBIRACI_BALICEK, UIPrvek.ODHAZOVACI_BALICEK]

                def vytvor_bota(self, hra, hrac):
                    return MujBot()
            """;

        PluginManifest manifest = new PluginManifest("FullPy", "Tester", "python", "Popis", "", "1.0", "main.py");
        HerniPravidla pravidla = new PolyglotPlugin(manifest, Source.create("python", pythonKod)).vytvor(hra);
        try {
            // 1. Konfigurace
            KonfiguracniSchema schema = pravidla.getKonfiguracniSchema();
            assertNotNull(schema);
            assertTrue(schema.validuj("MOD", "TURBO"));
            assertFalse(schema.validuj("MOD", "NEPLATNY"));
            HerniKonfigurace cfg = schema.vytvorVychoziKonfiguraci();
            cfg.set("POCET", 7);
            pravidla.aplikujKonfiguraci(cfg);

            // 2. Balíček karet (třída + dict)
            TestBalicek balicek = new TestBalicek();
            pravidla.pripravBalicek(balicek);
            assertEquals(2, balicek.pocet());
            Karta eso = balicek.karty.get(0);
            Karta stit = balicek.karty.get(1);
            assertInstanceOf(HratelnaKarta.class, eso);
            assertInstanceOf(VylozitelnaKarta.class, stit);
            assertEquals("ESO CERVENE", eso.getJmeno());
            assertEquals("Štít", stit.getJmeno());
            assertEquals(2, ((VylozitelnaKarta) stit).getEfekt().getBonusOdstupu());

            // 3. Postavy z Python dictu + nastroje.vytvor_efekt
            Stack<Postava> postavy = new Stack<>();
            pravidla.pripravBalicekPostav(postavy);
            assertEquals(1, postavy.size());
            Postava hrdina = postavy.pop();
            assertEquals("Python Hrdina", hrdina.getJmeno());
            assertEquals(5, hrdina.getMaximumZivotu());
            hrdina.pridaniPostavy(h1);
            ArgumentCaptor<Efekt> efektCaptor = ArgumentCaptor.forClass(Efekt.class);
            verify(h1).pridejEfekt(efektCaptor.capture());
            assertEquals(3, efektCaptor.getValue().getBonusDosahu());

            // 4. po_spusteni_hry -> list comprehension, role, Chyba, posliVysledky
            pravidla.poSpusteniHry();
            ArgumentCaptor<Role> roleCaptor = ArgumentCaptor.forClass(Role.class);
            verify(h1).setRole(roleCaptor.capture());
            assertEquals("PSANEC", roleCaptor.getValue().name());
            verify(kom).posliChybu(h1, Chyba.NEJSI_NA_TAHU);
            verify(kom).posliVysledky(any(Hrac[][].class));

            // 5. muze_zahrat s nastroje.data(co)
            assertTrue(pravidla.muzeZahrat(eso, h1));
            assertFalse(pravidla.muzeZahrat(stit, h1));

            // 6. odehrat -> lokalizuj + dialog callback dokončený z jiného vlákna!
            assertTrue(((HratelnaKarta) eso).odehrat(h1));
            verify(kom).posliStavovouZpravu("$py.zahral:{\"hrac\":\"Anna\",\"sila\":4}");

            CountDownLatch latch = new CountDownLatch(1);
            doAnswer(inv -> { latch.countDown(); return null; })
                    .when(kom).posliRychleOznameni("py_vyber:0", h1);
            Thread bg = new Thread(() -> dialogFuture.complete("0"));
            bg.start();
            bg.join();
            assertTrue(latch.await(2, TimeUnit.SECONDS), "Python dialog callback z jiného vlákna musí proběhnout");

            // 7. NejdeZahratException z Pythonu
            NejdeZahratException ex = assertThrows(NejdeZahratException.class, () -> ((HratelnaKarta) eso).odehrat(h2));
            assertEquals(Chyba.KARTA_NEJDE_ZAHRAT, ex.getChyba());
            assertEquals("$py.error.bob_nesmi", ex.getMessage());

            // 8. UI prvky
            assertArrayEquals(new UIPrvek[]{UIPrvek.DOBIRACI_BALICEK, UIPrvek.ODHAZOVACI_BALICEK},
                    pravidla.getViditelnePrvky());

            // 9. Python Bot
            assertTrue(pravidla.podporujeBoty());
            HerniBot bot = pravidla.vytvorBota(hra, h2);
            assertEquals(120L, bot.casMeziTahy());
            bot.naTahu(hra, h2);
            verify(h2).odehranaKarta("42");
            assertEquals("2", bot.pozadavekNaMoznosti(hra, h2, List.of("X", "Y", "Z"), "Q").get(1, TimeUnit.SECONDS));
        } finally {
            pravidla.znicPravidla();
        }
    }

    @Test
    public void testDveSoucasneBezciciPythonHryJsouIzolovane() {
        String kod = """
            class PravidlaPluginu:
                def __init__(self):
                    self.pocet = 0
                def po_spusteni_hry(self, hra):
                    self.pocet += 1
                def muze_zahrat(self, hra, co, kdo):
                    return self.pocet == 1
            """;
        PluginManifest manifest = new PluginManifest("IsoPy", "T", "python", "", "", "1.0", "main.py");
        PolyglotPlugin plugin = new PolyglotPlugin(manifest, Source.create("python", kod));

        HerniPravidla hra1 = plugin.vytvor(mock(Hra.class));
        HerniPravidla hra2 = plugin.vytvor(mock(Hra.class));
        try {
            hra1.poSpusteniHry();
            assertTrue(hra1.muzeZahrat(null, null), "Hra 1 musí mít vlastní stav pocet=1");
            assertFalse(hra2.muzeZahrat(null, null), "Hra 2 nesmí sdílet stav s Hrou 1");
            hra2.poSpusteniHry();
            assertTrue(hra2.muzeZahrat(null, null));
        } finally {
            hra1.znicPravidla();
            hra2.znicPravidla();
        }
    }
}
