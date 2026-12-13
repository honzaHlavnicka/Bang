package cz.honzaa.bang.pravidla;

import cz.honzaa.bang.sdk.HerniPlugin;
import cz.honzaa.bang.HraImp;
import cz.honzaa.bang.sdk.HerniPravidla;
import java.nio.file.Paths;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 *
 * @author honza
 */



public class SpravceHernichPravidel {
    private static final Logger logger = LoggerFactory.getLogger(SpravceHernichPravidel.class);

    private static final List<HerniPlugin> pluginy = new ArrayList<>();

    static {
        //pregeneruj();
    }

    public static String getJSONVytvoritelneHry() {
        return IntStream.range(0, pluginy.size())
                .mapToObj(i -> {
                    HerniPlugin p = pluginy.get(i);
                    return String.format(
                            "{\"id\":%d,\"jmeno\":\"%s\",\"popis\":\"%s\",\"url\":\"%s\"}",
                            i, escapeJSON(p.getJmeno()), escapeJSON(p.getPopis()), escapeJSON(p.getURLPravidel())
                    );
                })
                .collect(Collectors.joining(", ", "[", "]"));
    }

    public static HerniPlugin getPlugin(int id) {
        if (id >= 0 && id < pluginy.size()) {
            return pluginy.get(id);
        }
        return null;
    }

    public static int pridejPlugin(HerniPlugin plugin) {
        pluginy.add(plugin);
        return pluginy.size() - 1;
    }

    public static HerniPravidla vytvorHerniPravidla(int id, HraImp hra) {
        HerniPlugin p = getPlugin(id);
        if (p != null) {
            return p.vytvor(hra);
        }
        throw new IllegalArgumentException("Plugin s ID " + id + " neexistuje");
    }

    private static String escapeJSON(String text) {
        return cz.honzaa.bang.sdk.JsonUtils.escapeJson(text);
    }
    
    public static void pregeneruj(){
        try {
            pluginy.clear();
            
            // Zkus hledat pluginy v různých cestách
            Path[] cesty = {
                Paths.get("pluginy"),           // Relativní vůči pracovnímu adresáři
                Paths.get("./pluginy"),         // Explicitní aktuální složka
                Paths.get("../pluginy"),        // Nadřazená složka (pro build/)
                Paths.get("build/pluginy"),
                Paths.get("../build/pluginy"),
            };
            
            for (Path cesta : cesty) {
                if (java.nio.file.Files.exists(cesta)) {
                    List<HerniPlugin> nactene = NacitacPluginu.nactiPluginy(cesta);
                    if (!nactene.isEmpty()) {
                        pluginy.addAll(nactene);
                        // Seřazení pluginů abecedně podle jména
                        pluginy.sort((p1, p2) -> p1.getJmeno().compareToIgnoreCase(p2.getJmeno()));
                        logger.info("Pluginy načteny z: {}, počet: {}", cesta.toAbsolutePath(), pluginy.size());
                        break;
                    }
                }
            }
            
            if (pluginy.isEmpty()) {
                logger.warn("Žádné pluginy nenalezeny! Prohledávané cesty:");
                for (Path cesta : cesty) {
                    logger.warn("  - {}", cesta.toAbsolutePath());
                }
            }
        } catch (Exception e) {
            logger.error("Chyba při přegenerování pluginů", e);
        }
    }
}
