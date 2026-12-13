package cz.honzaa.bang.javascript;

import cz.honzaa.bang.sdk.Hra;
import cz.honzaa.bang.sdk.NejdeZahratException;
import org.graalvm.polyglot.Context;
import org.graalvm.polyglot.PolyglotException;
import org.graalvm.polyglot.Value;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.locks.ReentrantLock;
import java.util.function.Supplier;

/**
 * Izolovaný a thread-safe běhový sandbox pro jednu instanci hry skriptovaného pluginu (JS/Python).
 * Zajišťuje:
 * <ul>
 *     <li>Jednovláknovou serializaci přístupu ke GraalVM Contextu (ochrana proti Multi-threaded crashi)</li>
 *     <li>Reset limitu příkazů (statementLimit) před každým top-level voláním</li>
 *     <li>Časový limit (watchdog timeout) s přerušením nekonečných smyček, ReDoS či těžkých výpočtů</li>
 *     <li>Korektní propuštění {@link NejdeZahratException} zpět do herního enginu</li>
 *     <li>Bezpečné plánování opožděných akcí s automatickým zrušením při ukončení hry</li>
 *     <li>Spolehlivý úklid paměti (zavření kontextu)</li>
 * </ul>
 */
public class PolyglotSandbox implements AutoCloseable {

    private static final Logger logger = LoggerFactory.getLogger(PolyglotSandbox.class);

    public static final long VYCHOZI_TIMEOUT_INIT_MS = 15_000L;
    public static final long VYCHOZI_TIMEOUT_VOLANI_MS = 3_000L;
    public static final long MAX_ZPOZDENI_PLANOVANI_MS = 30_000L;
    public static final int MAX_AKTIVNICH_PLANU = 16;

    private static final ScheduledExecutorService WATCHDOG_POOL = Executors.newScheduledThreadPool(2, r -> {
        Thread t = new Thread(r, "PolyglotSandbox-Watchdog");
        t.setDaemon(true);
        return t;
    });

    private static final ScheduledExecutorService TIMER_POOL = Executors.newScheduledThreadPool(2, r -> {
        Thread t = new Thread(r, "PolyglotSandbox-Timers");
        t.setDaemon(true);
        return t;
    });

    private final Context context;
    private final String jazyk;
    private final String nazevPluginu;
    private final Hra zamekHry;
    private final long timeoutVolaniMs;
    private final ReentrantLock zamek = new ReentrantLock();
    private final AtomicBoolean zavreno = new AtomicBoolean(false);
    private final AtomicInteger citacPlanu = new AtomicInteger(0);
    private final Map<Integer, ScheduledFuture<?>> aktivniPlany = new ConcurrentHashMap<>();
    private int hloubkaVnoreni = 0;

    public PolyglotSandbox(Context context, String jazyk, String nazevPluginu, Hra zamekHry) {
        this(context, jazyk, nazevPluginu, zamekHry, VYCHOZI_TIMEOUT_VOLANI_MS);
    }

    public PolyglotSandbox(Context context, String jazyk, String nazevPluginu, Hra zamekHry, long timeoutVolaniMs) {
        this.context = context;
        this.jazyk = jazyk;
        this.nazevPluginu = nazevPluginu != null ? nazevPluginu : "neznamy-plugin";
        this.zamekHry = zamekHry;
        this.timeoutVolaniMs = Math.max(50L, timeoutVolaniMs);
    }

    public Context getContext() {
        return context;
    }

    public String getJazyk() {
        return jazyk;
    }

    public String getNazevPluginu() {
        return nazevPluginu;
    }

    public boolean jeZavreno() {
        return zavreno.get();
    }

    /**
     * Spustí inicializační kód pluginu s delším timeoutem. V případě chyby ji propustí výše.
     */
    public <T> T spustInicializaci(Supplier<T> akce) {
        return spustInterni(akce, VYCHOZI_TIMEOUT_INIT_MS, true);
    }

    /**
     * Spustí volání do skriptu s výchozím timeoutem a vrácením výchozí hodnoty při chybě.
     */
    public <T> T spust(Supplier<T> akce, T vychozi) {
        return spust(akce, vychozi, timeoutVolaniMs);
    }

    /**
     * Spustí volání do skriptu s vlastním timeoutem. Výjimka {@link NejdeZahratException}
     * se vždy propustí zpět do enginu, ostatní chyby se bezpečně zalogují.
     */
    public <T> T spust(Supplier<T> akce, T vychozi, long timeoutMs) {
        if (zavreno.get()) {
            return vychozi;
        }
        try {
            return spustInterni(akce, timeoutMs, false);
        } catch (NejdeZahratException e) {
            throw e;
        } catch (Throwable t) {
            logger.error("Chyba ve skriptovaném pluginu '{}' [{}]: {}", nazevPluginu, jazyk, t.getMessage(), t);
            return vychozi;
        }
    }

    /**
     * Spustí void akci ve skriptu.
     */
    public void spustVoid(Runnable akce) {
        spust(() -> {
            akce.run();
            return null;
        }, null);
    }

    /**
     * Spustí akci s uzamčením instance hry (pro asynchronní callbacky z jiných vláken,
     * např. odpovědi botů, časovače, dokončené CompletableFuture).
     */
    public void spustAsynchronne(Runnable akce) {
        if (zavreno.get()) {
            return;
        }
        if (zamekHry != null) {
            synchronized (zamekHry) {
                spustVoid(akce);
            }
        } else {
            spustVoid(akce);
        }
    }

    private <T> T spustInterni(Supplier<T> akce, long timeoutMs, boolean propustitVsechnyChyby) {
        zamek.lock();
        ScheduledFuture<?> watchdog = null;
        AtomicBoolean vyprselCas = new AtomicBoolean(false);
        boolean jeTopLevel = (hloubkaVnoreni == 0);
        try {
            if (zavreno.get()) {
                return null;
            }
            if (jeTopLevel) {
                context.resetLimits();
                watchdog = WATCHDOG_POOL.schedule(() -> {
                    vyprselCas.set(true);
                    try {
                        context.interrupt(Duration.ofMillis(200));
                    } catch (Throwable interruptEx) {
                        logger.error("Plugin '{}' [{}] nereaguje na přerušení po timeoutu {} ms – vynucuji ukončení kontextu.",
                                nazevPluginu, jazyk, timeoutMs);
                        zavreno.set(true);
                        try {
                            context.close(true);
                        } catch (Throwable ignored) {
                        }
                    }
                }, timeoutMs, TimeUnit.MILLISECONDS);
            }
            hloubkaVnoreni++;
            return akce.get();
        } catch (PolyglotException pe) {
            if (pe.isHostException()) {
                Throwable hostEx = pe.asHostException();
                if (hostEx instanceof NejdeZahratException nejdeZahrat) {
                    throw nejdeZahrat;
                }
            }
            if (vyprselCas.get() || pe.isInterrupted()) {
                logger.warn("Plugin '{}' [{}] překročil časový limit ({} ms) a byl přerušen.",
                        nazevPluginu, jazyk, timeoutMs);
            } else if (pe.isResourceExhausted()) {
                logger.warn("Plugin '{}' [{}] překročil limit počtu operací (možná nekonečná smyčka).",
                        nazevPluginu, jazyk);
            }
            if (pe.isCancelled()) {
                zavreno.set(true);
            }
            if (propustitVsechnyChyby) {
                throw pe;
            }
            throw pe;
        } finally {
            hloubkaVnoreni = Math.max(0, hloubkaVnoreni - 1);
            if (watchdog != null) {
                watchdog.cancel(false);
            }
            zamek.unlock();
        }
    }

    /**
     * Naplánuje bezpečné opožděné spuštění callbacku v rámci tohoto sandboxu.
     *
     * @return ID naplánované akce (lze zrušit přes {@link #zrusPlan(int)}), nebo -1 při odmítnutí.
     */
    public int naplanuj(long zpozdeniMs, Value akce) {
        if (zavreno.get() || akce == null || akce.isNull() || !akce.canExecute()) {
            return -1;
        }
        if (aktivniPlany.size() >= MAX_AKTIVNICH_PLANU) {
            logger.warn("Plugin '{}' dosáhl maxima {} souběžných naplánovaných akcí.", nazevPluginu, MAX_AKTIVNICH_PLANU);
            return -1;
        }
        long bezpecneZpozdeni = Math.max(0L, Math.min(zpozdeniMs, MAX_ZPOZDENI_PLANOVANI_MS));
        int id = citacPlanu.incrementAndGet();
        ScheduledFuture<?> future = TIMER_POOL.schedule(() -> {
            aktivniPlany.remove(id);
            if (!zavreno.get()) {
                spustAsynchronne(() -> HodnotaAdapter.spustFunkci(akce));
            }
        }, bezpecneZpozdeni, TimeUnit.MILLISECONDS);
        aktivniPlany.put(id, future);
        return id;
    }

    public boolean zrusPlan(int id) {
        ScheduledFuture<?> future = aktivniPlany.remove(id);
        if (future != null) {
            return future.cancel(false);
        }
        return false;
    }

    @Override
    public void close() {
        if (!zavreno.compareAndSet(false, true)) {
            return;
        }
        for (ScheduledFuture<?> future : aktivniPlany.values()) {
            future.cancel(false);
        }
        aktivniPlany.clear();

        if (zamek.tryLock()) {
            try {
                context.close(true);
            } catch (Throwable t) {
                logger.debug("Chyba při zavírání kontextu pluginu '{}': {}", nazevPluginu, t.getMessage());
            } finally {
                zamek.unlock();
            }
        } else {
            // Pokud právě běží dlouhý skript v jiném vlákně, vynutíme ukončení okamžitě
            try {
                context.close(true);
            } catch (Throwable t) {
                logger.debug("Chyba při vynuceném zavírání kontextu pluginu '{}': {}", nazevPluginu, t.getMessage());
            }
        }
    }
}
