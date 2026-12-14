package cz.honzaa.bang.pravidla;

import cz.honzaa.bang.sdk.HerniPlugin;
import java.net.URL;
import java.net.URLClassLoader;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Enumeration;
import java.util.List;
import java.util.jar.JarEntry;
import java.util.jar.JarFile;
import java.lang.reflect.Modifier;
import org.json.JSONObject;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import cz.honzaa.bang.javascript.PluginManifest;
import cz.honzaa.bang.javascript.PolyglotPlugin;
import org.graalvm.polyglot.Source;


/**
 *
 * @author honza
 */
public class NacitacPluginu {
    private static final Logger logger = LoggerFactory.getLogger(NacitacPluginu.class);

    /**
     * Vrátí všechny pluginy nacházející se v dané složce. Prohledá složku a najde všechny <code>HerniPlugin</code> v každěm JARu.
     * @param cestaKeSlozce cesta ke složce, ve které se nachází pluginy.
     * @return Seznam všech načetlích pluginů
     * @throws Exception
     */
    public static List<HerniPlugin> nactiPluginy(Path cestaKeSlozce) throws Exception {
        List<HerniPlugin> pluginy = new ArrayList<>();
        
        //Nemůžeme prohledávat neexistující složku, naštěstí v ní nic být ani nemůže.
        if (!Files.exists(cestaKeSlozce)) {
            logger.warn("Nenalezena složka pro pluginy: {}", cestaKeSlozce.toAbsolutePath());
            return pluginy;
        }
        logger.info("Nalezena složka pro pluginy: {}", cestaKeSlozce.toAbsolutePath());

        
        try (DirectoryStream<Path> stream = Files.newDirectoryStream(cestaKeSlozce, "*.jar")) {
            for (Path cestaKJARu : stream) {
                pluginy.addAll(nactiPluginyZJARu(cestaKJARu));
            }
        }

        try (DirectoryStream<Path> stream = Files.newDirectoryStream(cestaKeSlozce)) {
            for (Path prvek : stream) {
                
                if (Files.isDirectory(prvek)) {
                    Path potencialniManifest = prvek.resolve("plugin.json");

                    if (Files.exists(potencialniManifest)) {
                        logger.debug("Načítám plugin.json z {}", prvek);
                        pluginy.addAll(nactiPluginyZManifestu(potencialniManifest));
                    }

                    // Podpora pro vývojové prostředí (target/*.jar v podsložkách)
                    Path targetSlozka = prvek.resolve("target");
                    if (Files.exists(targetSlozka) && Files.isDirectory(targetSlozka)) {
                        try (DirectoryStream<Path> targetStream = Files.newDirectoryStream(targetSlozka, "*.jar")) {
                            for (Path jar : targetStream) {
                                String jarName = jar.getFileName().toString();
                                if (!jarName.startsWith("original-") && !jarName.endsWith("-sources.jar") && !jarName.endsWith("-javadoc.jar")) {
                                    pluginy.addAll(nactiPluginyZJARu(jar));
                                }
                            }
                        }
                    }
                }
            }
        }
        
        

        return pluginy;
        
    }
    
    public static List<HerniPlugin> nactiPluginyZJARu(Path cesta) throws Exception{
        List<HerniPlugin> pluginy = new ArrayList<>();
        
        URLClassLoader classLoader = new URLClassLoader(
            new URL[]{cesta.toUri().toURL()},
            NacitacPluginu.class.getClassLoader()
        );
        try (JarFile jar = new JarFile(cesta.toFile())) {
            Enumeration<JarEntry> entries = jar.entries();

            while (entries.hasMoreElements()) {
                JarEntry polozkaJARu = entries.nextElement();

                if (polozkaJARu.isDirectory()) {
                    continue;
                }
                if (!polozkaJARu.getName().endsWith(".class")) {
                    continue;
                }

                String nazevTridy = polozkaJARu.getName() //Název třídy odpovídá cestě, ale místo lomítek používá tečky a neobsahuije .class příponu
                        .replace("/", ".")
                        .replace(".class", "");

                Class<?> c = classLoader.loadClass(nazevTridy);

                if (HerniPlugin.class.isAssignableFrom(c)
                        && !c.isInterface()
                        && !Modifier.isAbstract(c.getModifiers())) {

                    HerniPlugin plugin = (HerniPlugin) c.getDeclaredConstructor().newInstance();
                    pluginy.add(plugin);
                }
            }
        }
        return pluginy;
    }
    
    
    
    private static final long MAX_VELIKOST_MANIFESTU = 64 * 1024;      // 64 KB
    private static final long MAX_VELIKOST_SKRIPTU = 1024 * 1024;      // 1 MB

    public static List<HerniPlugin> nactiPluginyZManifestu(Path cesta) {
        List<HerniPlugin> pluginy = new ArrayList<>();

        try {
            if (!Files.isRegularFile(cesta) || Files.size(cesta) > MAX_VELIKOST_MANIFESTU) {
                logger.error("Manifest {} neexistuje nebo překračuje povolenou velikost!", cesta);
                return pluginy;
            }

            // otevření souboru
            String jsonText = Files.readString(cesta);

            // kontrola, zda je plugin.json validní JSON
            JSONObject json = new JSONObject(jsonText);

            String nazev = json.getString("nazev").trim();
            if (nazev.isEmpty()) {
                logger.error("Manifest {} má prázdný název pluginu!", cesta);
                return pluginy;
            }

            String surovyJazyk = json.optString("jazyk", "js");
            String normalizovanyJazyk = cz.honzaa.bang.javascript.Tovarna.normalizujJazyk(surovyJazyk);
            if (normalizovanyJazyk == null) {
                logger.error("Nepodporovaný jazyk '{}' v manifestu {} pro plugin {} (povoleno: js, python).",
                        surovyJazyk, cesta, nazev);
                return pluginy;
            }

            String vychoziSoubor = "python".equals(normalizovanyJazyk) ? "main.py" : "main.js";
            String spousteciSoubor = json.optString("spousteciSoubor", vychoziSoubor).trim();
            if (spousteciSoubor.isEmpty()) {
                spousteciSoubor = vychoziSoubor;
            }

            // načtení do record
            PluginManifest manifest = new PluginManifest(
                nazev,
                json.optString("autor", "Neznámý autor"),
                normalizovanyJazyk,
                json.optString("popis", nazev),
                json.optString("URLPravidel", ""),
                json.optString("verze", "1.0.0"),
                spousteciSoubor
            );

            Path slozkaPluginu = cesta.getParent().toRealPath();
            Path cestaKSkriptu = slozkaPluginu.resolve(manifest.spousteciSoubor()).normalize();

            if (!cestaKSkriptu.startsWith(slozkaPluginu)) {
                logger.error("Bezpečnostní chyba: Vstupní skript '{}' pluginu '{}' směřuje mimo složku pluginu!",
                        manifest.spousteciSoubor(), manifest.nazev());
                return pluginy;
            }

            if (!Files.exists(cestaKSkriptu) || !Files.isRegularFile(cestaKSkriptu)) {
                logger.error("Vstupní skript {} pro plugin {} nebyl nalezen vedle manifestu!",
                             manifest.spousteciSoubor(), manifest.nazev());
                return pluginy;
            }

            // Kontrola reálné cesty po vyhodnocení případných symlinků
            Path realnaCestaKSkriptu = cestaKSkriptu.toRealPath();
            if (!realnaCestaKSkriptu.startsWith(slozkaPluginu)) {
                logger.error("Bezpečnostní chyba: Symlink vstupního skriptu '{}' pluginu '{}' směřuje mimo složku pluginu!",
                        manifest.spousteciSoubor(), manifest.nazev());
                return pluginy;
            }

            if (Files.size(realnaCestaKSkriptu) > MAX_VELIKOST_SKRIPTU) {
                logger.error("Skript {} pluginu {} překračuje maximální povolenou velikost ({} B)!",
                        manifest.spousteciSoubor(), manifest.nazev(), MAX_VELIKOST_SKRIPTU);
                return pluginy;
            }

            String zdrojovyKod = Files.readString(realnaCestaKSkriptu);

            Source zdroj = Source.newBuilder(
                    manifest.jazyk(),
                    zdrojovyKod,
                    manifest.spousteciSoubor()
            ).build();

            // Instancování polyglot pluginu
            HerniPlugin plugin = new PolyglotPlugin(manifest, zdroj, slozkaPluginu);
            pluginy.add(plugin);

            logger.info("Načten skriptovaný plugin: {} [{}] (v{})", manifest.nazev(), manifest.jazyk(), manifest.verze());

        } catch (Exception e) {
            logger.error("Chyba při načítání pluginu z manifestu {}: {}", cesta.getFileName(), e.getMessage());
        }

        return pluginy;
    }
    
}
