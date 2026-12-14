package cz.honzaa.bang.javascript;

import cz.honzaa.bang.sdk.PovolenePluginu;
import org.graalvm.polyglot.Value;

import java.util.concurrent.CompletableFuture;

/**
 * Bezpečný obal nad {@link CompletableFuture} pro JavaScript a Python pluginy.
 * <ul>
 *     <li>Vystavuje POUZE bezpečné metody přes {@link PovolenePluginu} – nikdy neblokuje vlákno (žádné get/join),
 *         nedovoluje spouštět vlastní vlákna (runAsync/thenAcceptAsync) ani přepisovat cizí future (complete/cancel).</li>
 *     <li>Všechny callbacky automaticky vykonává pod zámkem hry a sandboxu ({@link PolyglotSandbox}),
 *         takže nehrozí pád kvůli souběžnému přístupu z vláken botů.</li>
 *     <li>V JavaScriptu funguje zároveň jako standardní Thenable (lze použít {@code await} i {@code .then()}).</li>
 *     <li>V Pythonu podporuje jak {@code thenAccept}/{@code thenApply}, tak idiomatické {@code then_accept}/{@code then_apply}.</li>
 * </ul>
 */
public class PolyglotSlib<T> extends CompletableFuture<T> {

    private final CompletableFuture<T> zdroj;
    private final PolyglotSandbox sandbox;

    public PolyglotSlib(CompletableFuture<T> zdroj, PolyglotSandbox sandbox) {
        this.zdroj = zdroj != null ? zdroj : CompletableFuture.completedFuture(null);
        this.sandbox = sandbox;
        this.zdroj.whenComplete((hodnota, chyba) -> {
            if (chyba != null) {
                super.completeExceptionally(chyba);
            } else {
                super.complete(hodnota);
            }
        });
    }

    @PovolenePluginu
    public PolyglotSlib<Void> thenAccept(Value callback) {
        CompletableFuture<Void> dalsi = new CompletableFuture<>();
        this.zdroj.whenComplete((hodnota, chyba) -> {
            if (chyba != null) {
                dalsi.completeExceptionally(chyba);
                return;
            }
            if (callback == null || callback.isNull() || !callback.canExecute() || sandbox.jeZavreno()) {
                dalsi.complete(null);
                return;
            }
            sandbox.spustAsynchronne(() -> {
                try {
                    HodnotaAdapter.spustFunkci(callback, hodnota);
                    dalsi.complete(null);
                } catch (Throwable t) {
                    dalsi.completeExceptionally(t);
                    throw t;
                }
            });
        });
        return new PolyglotSlib<>(dalsi, sandbox);
    }

    @PovolenePluginu
    public PolyglotSlib<Void> then_accept(Value callback) {
        return thenAccept(callback);
    }

    @PovolenePluginu
    public PolyglotSlib<Object> thenApply(Value mapper) {
        CompletableFuture<Object> dalsi = new CompletableFuture<>();
        this.zdroj.whenComplete((hodnota, chyba) -> {
            if (chyba != null) {
                dalsi.completeExceptionally(chyba);
                return;
            }
            if (mapper == null || mapper.isNull() || !mapper.canExecute() || sandbox.jeZavreno()) {
                dalsi.complete(hodnota);
                return;
            }
            sandbox.spustAsynchronne(() -> {
                try {
                    Value vysledek = HodnotaAdapter.spustFunkci(mapper, hodnota);
                    dalsi.complete(vysledek != null ? vysledek.as(Object.class) : null);
                } catch (Throwable t) {
                    dalsi.completeExceptionally(t);
                    throw t;
                }
            });
        });
        return new PolyglotSlib<>(dalsi, sandbox);
    }

    @PovolenePluginu
    public PolyglotSlib<Object> then_apply(Value mapper) {
        return thenApply(mapper);
    }

    /**
     * Podpora pro JavaScript Promise / {@code await} (Thenable rozhraní).
     */
    @PovolenePluginu
    public PolyglotSlib<Object> then(Value onFulfilled) {
        return then(onFulfilled, null);
    }

    /**
     * Podpora pro JavaScript Promise / {@code await} (Thenable rozhraní s obsluhou chyby).
     */
    @PovolenePluginu
    public PolyglotSlib<Object> then(Value onFulfilled, Value onRejected) {
        CompletableFuture<Object> dalsi = new CompletableFuture<>();
        this.zdroj.whenComplete((hodnota, chyba) -> {
            if (sandbox.jeZavreno()) {
                dalsi.complete(null);
                return;
            }
            if (chyba != null) {
                if (onRejected != null && !onRejected.isNull() && onRejected.canExecute()) {
                    sandbox.spustAsynchronne(() -> {
                        try {
                            Value res = HodnotaAdapter.spustFunkci(onRejected, chyba.getMessage());
                            dalsi.complete(res != null ? res.as(Object.class) : null);
                        } catch (Throwable t) {
                            dalsi.completeExceptionally(t);
                            throw t;
                        }
                    });
                } else {
                    dalsi.completeExceptionally(chyba);
                }
                return;
            }
            if (onFulfilled == null || onFulfilled.isNull() || !onFulfilled.canExecute()) {
                dalsi.complete(hodnota);
                return;
            }
            sandbox.spustAsynchronne(() -> {
                try {
                    Value res = HodnotaAdapter.spustFunkci(onFulfilled, hodnota);
                    dalsi.complete(res != null ? res.as(Object.class) : null);
                } catch (Throwable t) {
                    dalsi.completeExceptionally(t);
                    throw t;
                }
            });
        });
        return new PolyglotSlib<>(dalsi, sandbox);
    }

    @PovolenePluginu
    public PolyglotSlib<Object> catchError(Value onRejected) {
        return then(null, onRejected);
    }

    @PovolenePluginu
    public PolyglotSlib<Object> na_chybu(Value onRejected) {
        return catchError(onRejected);
    }

    @Override
    @PovolenePluginu
    public boolean isDone() {
        return this.zdroj.isDone();
    }

    @PovolenePluginu
    public boolean is_done() {
        return isDone();
    }
}
