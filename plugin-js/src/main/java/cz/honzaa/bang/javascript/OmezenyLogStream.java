package cz.honzaa.bang.javascript;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.ByteArrayOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Omezený výstupní proud pro stdout/stderr skriptovaných pluginů.
 * Brání zahlcení logů (log-flooding DoS) a odstraňuje řídicí znaky (log injection).
 */
public class OmezenyLogStream extends OutputStream {

    private static final Logger logger = LoggerFactory.getLogger("cz.honzaa.bang.plugin.script");
    private static final int MAX_DELKA_RADKU = 2048;
    private static final int MAX_RADKU_NA_HRU = 500;

    private final String nazevPluginu;
    private final boolean jeChybovy;
    private final ByteArrayOutputStream buffer = new ByteArrayOutputStream(256);
    private final AtomicInteger pocetRadku = new AtomicInteger(0);
    private boolean limitHlasen = false;

    public OmezenyLogStream(String nazevPluginu, boolean jeChybovy) {
        this.nazevPluginu = nazevPluginu != null ? nazevPluginu : "neznamy-plugin";
        this.jeChybovy = jeChybovy;
    }

    @Override
    public synchronized void write(int b) {
        if (b == '\n') {
            vypisBuffer();
            return;
        }
        if (b == '\r') {
            return;
        }
        if (buffer.size() < MAX_DELKA_RADKU) {
            // Nahrazení nebezpečných řídicích znaků (mimo tabulátor)
            if (b >= 0 && b < 0x20 && b != '\t') {
                buffer.write(' ');
            } else {
                buffer.write(b);
            }
        }
    }

    @Override
    public synchronized void flush() {
        if (buffer.size() > 0) {
            vypisBuffer();
        }
    }

    private void vypisBuffer() {
        String radek = buffer.toString(StandardCharsets.UTF_8);
        buffer.reset();
        if (radek.isEmpty()) {
            return;
        }
        int cislo = pocetRadku.incrementAndGet();
        if (cislo > MAX_RADKU_NA_HRU) {
            if (!limitHlasen) {
                limitHlasen = true;
                logger.warn("[{}] Překročen limit výpisů do konzole ({} řádků), další výstup je potlačen.",
                        nazevPluginu, MAX_RADKU_NA_HRU);
            }
            return;
        }
        if (jeChybovy) {
            logger.warn("[{}][stderr] {}", nazevPluginu, radek);
        } else {
            logger.info("[{}] {}", nazevPluginu, radek);
        }
    }
}
