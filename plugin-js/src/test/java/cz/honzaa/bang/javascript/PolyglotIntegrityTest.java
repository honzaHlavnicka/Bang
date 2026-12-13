package cz.honzaa.bang.javascript;

import cz.honzaa.bang.sdk.*;
import cz.honzaa.bang.sdk.konfigurace.HerniKonfigurace;
import cz.honzaa.bang.sdk.konfigurace.TypKonfiguracnihoPole;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Architektonické a integritní testy hlídající, že budoucí změny v {@code plugin-sdk}
 * (zejména přidání nových {@code default} metod, změna signatur nebo přidání enum hodnot)
 * nezpůsobí tiché rozbití JS/Python adaptérů ani zastarání typových definic.
 */
public class PolyglotIntegrityTest {

    @Test
    public void testVsechnyMetodySdkRozhraniJsouPrepsanyVPolyglotAdapterech() {
        overZeAdapterPrepisujeVsechnyMetody(HerniPravidla.class, PoligotHerniPravidla.class, Set.of());
        overZeAdapterPrepisujeVsechnyMetody(Efekt.class, PolyglotEfekt.class, Set.of());
        overZeAdapterPrepisujeVsechnyMetody(Postava.class, PolyglotPostava.class, Set.of());
        overZeAdapterPrepisujeVsechnyMetody(HerniBot.class, PolyglotBot.class, Set.of());
        overZeAdapterPrepisujeVsechnyMetody(KomunikatorHry.class, PolyglotKomunikator.class, Set.of());
        overZeAdapterPrepisujeVsechnyMetody(SpravceTahu.class, PolyglotSpravceTahu.class, Set.of());
        overZeAdapterPrepisujeVsechnyMetody(Hra.class, PolyglotHra.class, Set.of());
        overZeAdapterPrepisujeVsechnyMetody(HratelnaKarta.class, PolyglotHratelnaKarta.class, Set.of());
        overZeAdapterPrepisujeVsechnyMetody(HratelnaKarta.class, PolyglotHybridniKarta.class, Set.of());
        overZeAdapterPrepisujeVsechnyMetody(VylozitelnaKarta.class, PolyglotVylozitelnaKarta.class, Set.of());
    }

    private void overZeAdapterPrepisujeVsechnyMetody(Class<?> sdkRozhrani, Class<?> adapterTrida, Set<String> vyjimky) {
        List<String> chybejici = new ArrayList<>();
        for (Method m : sdkRozhrani.getDeclaredMethods()) {
            if (!Modifier.isPublic(m.getModifiers()) || Modifier.isStatic(m.getModifiers())
                    || m.isSynthetic() || m.isBridge()) {
                continue;
            }
            if (vyjimky.contains(m.getName())) {
                continue;
            }
            try {
                adapterTrida.getDeclaredMethod(m.getName(), m.getParameterTypes());
            } catch (NoSuchMethodException e) {
                chybejici.add(m.getName() + "(" + m.getParameterCount() + " args)");
            }
        }
        assertTrue(chybejici.isEmpty(),
                adapterTrida.getSimpleName() + " nepřepisuje všechny metody z " + sdkRozhrani.getSimpleName()
                        + " (pravděpodobně přibyla nová default metoda v SDK): " + chybejici);
    }

    @Test
    public void testTridyAnotovanePovolenePluginuMajiAnotaciNaMetodach() {
        // GraalVM HostAccess.allowAccessAnnotatedBy kontroluje anotaci na metodě, nikoli jen na třídě!
        overPovoleneMetody(HerniKonfigurace.class, Set.of("set"));
        overPovoleneMetody(Chyba.class, Set.of("values", "valueOf"));
        overPovoleneMetody(KomunikatorHry.MoznostKolaStesti.class, Set.of());
        overPovoleneMetody(Balicek.class, Set.of());
        overPovoleneMetody(SpravceTahu.class, Set.of());
        overPovoleneMetody(KomunikatorHry.class, Set.of());
    }

    private void overPovoleneMetody(Class<?> trida, Set<String> zamerneNepovolene) {
        List<String> bezAnotace = new ArrayList<>();
        for (Method m : trida.getDeclaredMethods()) {
            if (!Modifier.isPublic(m.getModifiers()) || m.isSynthetic() || m.isBridge()) {
                continue;
            }
            if (zamerneNepovolene.contains(m.getName())) {
                continue;
            }
            if (!m.isAnnotationPresent(PovolenePluginu.class)) {
                bezAnotace.add(trida.getSimpleName() + "." + m.getName());
            }
        }
        assertTrue(bezAnotace.isEmpty(),
                "Veřejné metody nemají @PovolenePluginu (v GraalVM nebudou z JS/Pythonu přístupné): " + bezAnotace);
    }

    @Test
    public void testInterniNebezpecneMetodyNejsouOznacenyPovolenePluginu() throws Exception {
        // Hra.novyHrac a Hra.hracVytvoren nesmí být přístupné pluginům
        assertFalse(Hra.class.getMethod("novyHrac").isAnnotationPresent(PovolenePluginu.class));
        assertFalse(Hra.class.getMethod("hracVytvoren", Hrac.class).isAnnotationPresent(PovolenePluginu.class));

        // PolyglotSlib nesmí povolovat blokující nebo vláknové metody CompletableFuture
        Set<String> zakazane = Set.of("get", "join", "complete", "completeExceptionally", "cancel",
                "runAsync", "supplyAsync", "thenAcceptAsync", "thenApplyAsync", "defaultExecutor", "obtrudeValue");
        for (Method m : PolyglotSlib.class.getMethods()) {
            if (zakazane.contains(m.getName())) {
                assertFalse(m.isAnnotationPresent(PovolenePluginu.class),
                        "Nebezpečná metoda PolyglotSlib." + m.getName() + " nesmí mít @PovolenePluginu!");
            }
        }
    }

    @Test
    public void testEnumProxyObsahujeVsechnyKonstantyEnumu() {
        overEnumProxy(Chyba.class);
        overEnumProxy(UIPrvek.class);
        overEnumProxy(TypKonfiguracnihoPole.class);
    }

    private <E extends Enum<E>> void overEnumProxy(Class<E> enumTrida) {
        EnumProxy proxy = EnumProxy.zEnumu(enumTrida);
        for (E konstanta : enumTrida.getEnumConstants()) {
            assertTrue(proxy.hasMember(konstanta.name()), "Chybí enum konstanta " + konstanta.name());
            assertSame(konstanta, proxy.getMember(konstanta.name()));
        }
    }

    @Test
    public void testVygenerovaneTypoveDefiniceJsouAktualni() throws Exception {
        Path slozkaTypu = SdkTypeGenerator.najdiSlozkuTypu();
        Path tsSoubor = slozkaTypu.resolve("bang-sdk.d.ts");
        Path pySoubor = slozkaTypu.resolve("bang_sdk.pyi");

        assertTrue(Files.exists(tsSoubor), "Chybí soubor " + tsSoubor.toAbsolutePath());
        assertTrue(Files.exists(pySoubor), "Chybí soubor " + pySoubor.toAbsolutePath());

        String ocekavanyTs = SdkTypeGenerator.generujTypeScript();
        String ocekavanyPy = SdkTypeGenerator.generujPython();

        // Ověření, že kompilátor zachoval reálné názvy parametrů (-parameters)
        assertFalse(ocekavanyTs.contains("arg0:"), "Generované TS typy nesmí obsahovat 'arg0' – chybí javac -parameters!");
        assertFalse(ocekavanyPy.contains("arg0:"), "Generované Python typy nesmí obsahovat 'arg0' – chybí javac -parameters!");

        String aktualniTs = Files.readString(tsSoubor, StandardCharsets.UTF_8);
        String aktualniPy = Files.readString(pySoubor, StandardCharsets.UTF_8);

        assertEquals(ocekavanyTs, aktualniTs,
                "Soubor docs/types/bang-sdk.d.ts není aktuální s plugin-sdk! Přegeneruj jej příkazem:\n"
                        + "mvn -pl plugin-sdk,plugin-js process-classes -Pgenerate-types");
        assertEquals(ocekavanyPy, aktualniPy,
                "Soubor docs/types/bang_sdk.pyi není aktuální s plugin-sdk! Přegeneruj jej příkazem:\n"
                        + "mvn -pl plugin-sdk,plugin-js process-classes -Pgenerate-types");
    }
}
