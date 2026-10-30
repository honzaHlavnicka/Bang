package cz.honzaa.bang.sdk.konfigurace;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

public class KonfiguracniSchemaTest {

    @Test
    public void testTvorbaSchématuAVychozichHodnot() {
        KonfiguracniSchema schema = new KonfiguracniSchema()
                .pridejSekci("pravidla", "Pravidla hry", s -> s
                        .polozka(KonfiguracniPolozka.bool("pivoProDva", "Pivo ve 2 hráčích")
                                .popis("Povolí léčení pivem ve dvou")
                                .vychozi(false))
                        .polozka(KonfiguracniPolozka.vyber("limitKaret", "Limit karet")
                                .moznost("AKTUALNI_ZIVOTY", "Dle aktuálních")
                                .moznost("MAX_ZIVOTY", "Dle maxima")
                                .moznost("BEZ_LIMITU", "Bez limitu")
                                .vychozi("AKTUALNI_ZIVOTY"))
                        .polozka(KonfiguracniPolozka.cislo("casNaTah", "Čas na tah")
                                .rozsah(15, 120, 15)
                                .jednotka("s")
                                .vychozi(60))
                );

        assertEquals(1, schema.getSekce().size());
        assertEquals(3, schema.getSekce().get(0).getPolozky().size());

        HerniKonfigurace config = schema.vytvorVychoziKonfiguraci();
        assertFalse(config.getBoolean("pivoProDva", true));
        assertEquals("AKTUALNI_ZIVOTY", config.getString("limitKaret", ""));
        assertEquals(60, config.getInt("casNaTah", 0));
    }

    @Test
    public void testValidaceHodnot() {
        KonfiguracniSchema schema = new KonfiguracniSchema()
                .pridejSekci("s", "Sekce", s -> s
                        .polozka(KonfiguracniPolozka.bool("b", "Bool").vychozi(true))
                        .polozka(KonfiguracniPolozka.vyber("sel", "Select")
                                .moznost("A", "Moznost A")
                                .moznost("B", "Moznost B"))
                        .polozka(KonfiguracniPolozka.cislo("num", "Cislo")
                                .rozsah(10, 50, 5)
                                .vychozi(20))
                );

        // Bool validace
        assertTrue(schema.validuj("b", true));
        assertTrue(schema.validuj("b", false));
        assertFalse(schema.validuj("b", "true"));

        // Select validace
        assertTrue(schema.validuj("sel", "A"));
        assertTrue(schema.validuj("sel", "B"));
        assertFalse(schema.validuj("sel", "C"));
        assertFalse(schema.validuj("sel", 123));

        // Number validace
        assertTrue(schema.validuj("num", 10));
        assertTrue(schema.validuj("num", 35.5));
        assertTrue(schema.validuj("num", 50));
        assertFalse(schema.validuj("num", 5));
        assertFalse(schema.validuj("num", 55));
        assertFalse(schema.validuj("num", "20"));

        // Neexistující klíč
        assertFalse(schema.validuj("neexistuje", true));
    }

    @Test
    public void testJSONSerializace() {
        KonfiguracniSchema schema = new KonfiguracniSchema()
                .pridejSekci("hlavni", "Hlavní", s -> s
                        .polozka(KonfiguracniPolozka.bool("aktivni", "Aktivní").vychozi(true))
                );

        HerniKonfigurace config = schema.vytvorVychoziKonfiguraci();
        String json = schema.toJSON(config);

        assertTrue(json.contains("\"sekce\":["));
        assertTrue(json.contains("\"id\":\"hlavni\""));
        assertTrue(json.contains("\"id\":\"aktivni\""));
        assertTrue(json.contains("\"typ\":\"BOOLEAN\""));
        assertTrue(json.contains("\"hodnota\":true"));

        // Změna hodnoty v konfiguraci
        config.set("aktivni", false);
        String json2 = schema.toJSON(config);
        assertTrue(json2.contains("\"hodnota\":false"));
    }

    @Test
    public void testHerniKonfiguraceGettery() {
        HerniKonfigurace config = new HerniKonfigurace();
        config.set("boolTrue", true);
        config.set("boolFalse", false);
        config.set("str", "test");
        config.set("numInt", 42);
        config.set("numDouble", 3.14);

        assertTrue(config.getBoolean("boolTrue", false));
        assertFalse(config.getBoolean("boolFalse", true));
        assertEquals("test", config.getString("str", "def"));
        assertEquals(42, config.getInt("numInt", 0));
        assertEquals(3.14, config.getDouble("numDouble", 0.0), 0.001);

        // Fallbacky při chybějícím klíči
        assertTrue(config.getBoolean("missing", true));
        assertEquals("default", config.getString("missing", "default"));
        assertEquals(99, config.getInt("missing", 99));
    }
}
