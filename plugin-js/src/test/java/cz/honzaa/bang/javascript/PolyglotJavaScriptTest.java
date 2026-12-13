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
 * Komplexní funkční testy JavaScript pluginů – pokrývají karty, efekty, postavy, role,
 * konfiguraci, boty, lokalizaci, vlastní chyby zahrání, asynchronní dialogy (thenAccept i async/await)
 * a přirozenou iteraci kolekcí.
 */
public class PolyglotJavaScriptTest {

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
    public void testKompletniJsPluginKartyEfektyPostavyRoleKonfiguraceBotADialogy() throws Exception {
        Hra hra = mock(Hra.class);
        KomunikatorHry kom = mock(KomunikatorHry.class);
        SpravceTahu spravce = mock(SpravceTahu.class);
        Hrac h1 = mock(Hrac.class);
        Hrac h2 = mock(Hrac.class);
        when(h1.getId()).thenReturn(1);
        when(h1.getJmeno()).thenReturn("Pepa");
        when(h2.getId()).thenReturn(2);
        when(h2.getJmeno()).thenReturn("Karel");
        when(hra.getHraci()).thenReturn(new ArrayList<>(List.of(h1, h2)));
        when(hra.getKomunikator()).thenReturn(kom);
        when(hra.getSpravceTahu()).thenReturn(spravce);

        CompletableFuture<String> dialogFuture = new CompletableFuture<>();
        when(kom.pozadejOVyberMoznosti(eq(h1), anyList(), anyString(), eq(false))).thenReturn(dialogFuture);

        String kod = """
            let pocetKaret = 4;
            let posledniVybranaBarva = null;
            let iterovanaJmena = [];

            const PravidlaPluginu = {
                getKonfiguracniSchema() {
                    return {
                        sekce: [{
                            id: "pravidla",
                            nazev: "Pravidla",
                            polozky: [
                                { id: "POCET_KARET", typ: "NUMBER", nazev: "Počet karet", vychozi: 4, min: 2, max: 8, krok: 1 },
                                { id: "SUPER_MOD", typ: TypKonfiguracnihoPole.BOOLEAN, nazev: "Super mód", vychozi: true }
                            ]
                        }]
                    };
                },

                aplikujKonfiguraci(hra, config) {
                    pocetKaret = config.getInt("POCET_KARET", 4);
                },

                getKartyDoBalicku(hra) {
                    return [
                        {
                            barva: "CERVENE",
                            hodnota: "ESO",
                            getJmeno: () => "Červené eso",
                            getObrazek: () => "eso_cervene",
                            predSpalenim: () => 123, // dříve padalo kvůli .asString()!
                            odehrat(hra, kym) {
                                if (kym.getId() === 2) {
                                    Nastroje.nejdeZahrat(Chyba.KARTA_NEJDE_ZAHRAT, "$test.error.zakazano");
                                }
                                hra.getKomunikator().posliStavovouZpravu(
                                    Nastroje.lokalizuj("test.zahral", { hrac: kym.getJmeno(), pocet: pocetKaret })
                                );
                                // Test async/await přes PolyglotSlib (Thenable)
                                (async () => {
                                    const odp = await hra.getKomunikator().pozadejOVyberMoznosti(kym, ["Kule", "Červené"], "Vyber", false);
                                    posledniVybranaBarva = odp;
                                    hra.getKomunikator().posliRychleOznameni("vybrano:" + odp, kym);
                                })();
                                return true;
                            }
                        },
                        {
                            typ: "ZBRAN",
                            jmeno: "Winchester",
                            obrazek: "winchester",
                            vylozit(predKoho, kym) { return true; },
                            getBonusDosahu: () => 4
                        }
                    ];
                },

                getPostavy() {
                    return [{
                        jmeno: "Willy",
                        name: "willy",
                        popis: "Rychlý střelec",
                        maximumZivotu: 4,
                        pridaniPostavy(komu) {
                            komu.pridejEfekt(Nastroje.vytvorEfekt({
                                getBonusOdstupu: () => 1
                            }));
                        }
                    }];
                },

                poSpusteniHry(hra) {
                    // Přirozená JS iterace nad Java Listem!
                    for (const h of hra.getHraci()) {
                        iterovanaJmena.push(h.getJmeno());
                    }
                    const prvni = hra.getHraci()[0];
                    prvni.setRole(Nastroje.vytvorRoli("SERIF"));
                    hra.getKomunikator().posliChybu(prvni, Chyba.NEJSI_NA_TAHU);
                    hra.getKomunikator().posliVysledky([[hra.getHraci()[0]], [hra.getHraci()[1]]]);
                },

                muzeZahrat(hra, co, kdo) {
                    // Přímý přístup k vlastním datům karty bez parsování řetězců!
                    const d = Nastroje.data(co);
                    return d && d.barva === "CERVENE" && Nastroje.jeHratelna(co) && iterovanaJmena.length === 2;
                },

                getViditelnePrvky() {
                    return [UIPrvek.ODHAZOVACI_BALICEK, "DOBIRACI_BALICEK"];
                },

                podporujeBoty: true,

                vytvorBota(hra, hrac) {
                    return {
                        casMeziTahy: 100,
                        naTahu(hra, ja) {
                            ja.odehranaKarta("99");
                        },
                        pozadavekNaMoznosti(hra, ja, moznosti, nadpis) {
                            return moznosti.length - 1;
                        }
                    };
                }
            };
        """;

        PluginManifest m = new PluginManifest("FullJS", "Tester", "js", "Popis", "", "1.0", "main.js");
        HerniPravidla pravidla = new PolyglotPlugin(m, Source.create("js", kod)).vytvor(hra);
        try {
            // 1. Konfigurace
            KonfiguracniSchema schema = pravidla.getKonfiguracniSchema();
            assertNotNull(schema);
            assertEquals(1, schema.getSekce().size());
            assertTrue(schema.validuj("POCET_KARET", 6));
            assertFalse(schema.validuj("POCET_KARET", 99));
            HerniKonfigurace cfg = schema.vytvorVychoziKonfiguraci();
            cfg.set("POCET_KARET", 6);
            pravidla.aplikujKonfiguraci(cfg);

            // 2. Balíček karet
            TestBalicek balicek = new TestBalicek();
            pravidla.pripravBalicek(balicek);
            assertEquals(2, balicek.pocet());
            Karta eso = balicek.karty.get(0);
            Karta zbran = balicek.karty.get(1);
            assertInstanceOf(HratelnaKarta.class, eso);
            assertInstanceOf(VylozitelnaKarta.class, zbran);
            assertEquals("Červené eso", eso.getJmeno());
            assertEquals("Winchester", zbran.getJmeno());
            assertEquals(4, ((VylozitelnaKarta) zbran).getEfekt().getBonusDosahu());
            // Regrese: predSpalenim() nesmí spadnout, když vrací číslo
            assertDoesNotThrow(eso::predSpalenim);

            // 3. Postavy + Nastroje.vytvorEfekt
            Stack<Postava> postavy = new Stack<>();
            pravidla.pripravBalicekPostav(postavy);
            assertEquals(1, postavy.size());
            Postava willy = postavy.pop();
            assertEquals("Willy", willy.getJmeno());
            assertEquals(4, willy.getMaximumZivotu());
            willy.pridaniPostavy(h1);
            ArgumentCaptor<Efekt> efektCaptor = ArgumentCaptor.forClass(Efekt.class);
            verify(h1).pridejEfekt(efektCaptor.capture());
            assertEquals(1, efektCaptor.getValue().getBonusOdstupu());

            // 4. poSpusteniHry -> iterace, role, Chyba enum, posliVysledky
            pravidla.poSpusteniHry();
            ArgumentCaptor<Role> roleCaptor = ArgumentCaptor.forClass(Role.class);
            verify(h1).setRole(roleCaptor.capture());
            assertEquals("SERIF", roleCaptor.getValue().name());
            verify(kom).posliChybu(h1, Chyba.NEJSI_NA_TAHU);
            verify(kom).posliVysledky(any(Hrac[][].class));

            // 5. muzeZahrat s Nastroje.data(co)
            assertTrue(pravidla.muzeZahrat(eso, h1));
            assertFalse(pravidla.muzeZahrat(zbran, h1));

            // 6. odehrat -> Nastroje.lokalizuj + async/await dialog dokončený z jiného vlákna!
            assertTrue(((HratelnaKarta) eso).odehrat(h1));
            verify(kom).posliStavovouZpravu("$test.zahral:{\"hrac\":\"Pepa\",\"pocet\":6}");

            CountDownLatch latch = new CountDownLatch(1);
            doAnswer(inv -> { latch.countDown(); return null; })
                    .when(kom).posliRychleOznameni("vybrano:1", h1);
            Thread bg = new Thread(() -> dialogFuture.complete("1"));
            bg.start();
            bg.join();
            assertTrue(latch.await(2, TimeUnit.SECONDS), "async/await callback z jiného vlákna se musí vykonat");

            // 7. NejdeZahratException z JS
            NejdeZahratException ex = assertThrows(NejdeZahratException.class, () -> ((HratelnaKarta) eso).odehrat(h2));
            assertEquals(Chyba.KARTA_NEJDE_ZAHRAT, ex.getChyba());
            assertEquals("$test.error.zakazano", ex.getMessage());

            // 8. UIPrvek
            assertArrayEquals(new UIPrvek[]{UIPrvek.ODHAZOVACI_BALICEK, UIPrvek.DOBIRACI_BALICEK},
                    pravidla.getViditelnePrvky());

            // 9. Bot
            assertTrue(pravidla.podporujeBoty());
            HerniBot bot = pravidla.vytvorBota(hra, h2);
            assertEquals(100L, bot.casMeziTahy());
            bot.naTahu(hra, h2);
            verify(h2).odehranaKarta("99");
            assertEquals("1", bot.pozadavekNaMoznosti(hra, h2, List.of("A", "B"), "Vyber").get(1, TimeUnit.SECONDS));
        } finally {
            pravidla.znicPravidla();
        }
    }

    @Test
    public void testBezpecnyPlanovacAkciAZruseniPriZniceniPravidel() throws Exception {
        Hra hra = mock(Hra.class);
        KomunikatorHry kom = mock(KomunikatorHry.class);
        when(hra.getKomunikator()).thenReturn(kom);

        CountDownLatch latch = new CountDownLatch(1);
        doAnswer(inv -> { latch.countDown(); return null; })
                .when(kom).posliStavovouZpravu("tik");

        String kod = """
            const PravidlaPluginu = {
                poSpusteniHry(hra) {
                    const zruseny = Nastroje.naplanuj(100, () => hra.getKomunikator().posliStavovouZpravu("nemelo_bezet"));
                    Nastroje.zrusPlan(zruseny);
                    Nastroje.naplanuj(30, () => hra.getKomunikator().posliStavovouZpravu("tik"));
                }
            };
        """;

        PluginManifest m = new PluginManifest("TimerJS", "T", "js", "", "", "1.0", "main.js");
        HerniPravidla pravidla = new PolyglotPlugin(m, Source.create("js", kod)).vytvor(hra);
        try {
            pravidla.poSpusteniHry();
            assertTrue(latch.await(2, TimeUnit.SECONDS));
            verify(kom, never()).posliStavovouZpravu("nemelo_bezet");
        } finally {
            pravidla.znicPravidla();
        }
    }
}
