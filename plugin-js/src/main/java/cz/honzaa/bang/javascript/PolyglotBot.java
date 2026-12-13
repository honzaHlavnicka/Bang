package cz.honzaa.bang.javascript;

import cz.honzaa.bang.sdk.HerniBot;
import cz.honzaa.bang.sdk.Hra;
import cz.honzaa.bang.sdk.Hrac;
import cz.honzaa.bang.sdk.Karta;
import org.graalvm.polyglot.Value;

import java.util.List;
import java.util.concurrent.CompletableFuture;

/**
 * Adaptér napojující JavaScript/Python objekt na rozhraní {@link HerniBot}.
 * Všechna volání běží bezpečně v rámci {@link PolyglotSandbox}.
 * Metody požadavků (pozadavekNaKarty, pozadavekNaHrace, pozadavekNaMoznosti, pozadavekNaText)
 * mohou v JS/Pythonu vracet přímo řetězec, číslo nebo {@link CompletableFuture}/{@link PolyglotSlib}.
 */
public class PolyglotBot implements HerniBot {

    private final Value jsObjekt;
    private final PolyglotSandbox sandbox;
    private final Hra polyglotHra;

    public PolyglotBot(Value jsObjekt, PolyglotSandbox sandbox, Hra polyglotHra) {
        this.jsObjekt = jsObjekt;
        this.sandbox = sandbox;
        this.polyglotHra = polyglotHra;
    }

    private Hra efektivniHra(Hra hra) {
        return polyglotHra != null ? polyglotHra : hra;
    }

    @Override
    public void naTahu(Hra hra, Hrac ja) {
        sandbox.spustVoid(() -> {
            if (HodnotaAdapter.maClena(jsObjekt, "naTahu")) {
                HodnotaAdapter.vyvolej(jsObjekt, new String[]{"naTahu"}, efektivniHra(hra), ja);
            }
        });
    }

    @Override
    public CompletableFuture<String> pozadavekNaKarty(Hra hra, Hrac ja, List<Karta> karty, String nadpis, int min, int max) {
        if (!sandbox.spust(() -> HodnotaAdapter.maClena(jsObjekt, "pozadavekNaKarty"), false)) {
            return HerniBot.super.pozadavekNaKarty(hra, ja, karty, nadpis, min, max);
        }
        return sandbox.spust(() -> {
            Value res = HodnotaAdapter.vyvolej(jsObjekt, new String[]{"pozadavekNaKarty"},
                    efektivniHra(hra), ja, karty, nadpis, min, max);
            return prevedNaFuture(res, () -> HerniBot.super.pozadavekNaKarty(hra, ja, karty, nadpis, min, max));
        }, CompletableFuture.completedFuture(""));
    }

    @Override
    public CompletableFuture<String> pozadavekNaHrace(Hra hra, Hrac ja, List<Hrac> hraci, String nadpis, int min, int max) {
        if (!sandbox.spust(() -> HodnotaAdapter.maClena(jsObjekt, "pozadavekNaHrace"), false)) {
            return HerniBot.super.pozadavekNaHrace(hra, ja, hraci, nadpis, min, max);
        }
        return sandbox.spust(() -> {
            Value res = HodnotaAdapter.vyvolej(jsObjekt, new String[]{"pozadavekNaHrace"},
                    efektivniHra(hra), ja, hraci, nadpis, min, max);
            return prevedNaFuture(res, () -> HerniBot.super.pozadavekNaHrace(hra, ja, hraci, nadpis, min, max));
        }, CompletableFuture.completedFuture(""));
    }

    @Override
    public CompletableFuture<String> pozadavekNaMoznosti(Hra hra, Hrac ja, List<String> moznosti, String nadpis) {
        if (!sandbox.spust(() -> HodnotaAdapter.maClena(jsObjekt, "pozadavekNaMoznosti"), false)) {
            return HerniBot.super.pozadavekNaMoznosti(hra, ja, moznosti, nadpis);
        }
        return sandbox.spust(() -> {
            Value res = HodnotaAdapter.vyvolej(jsObjekt, new String[]{"pozadavekNaMoznosti"},
                    efektivniHra(hra), ja, moznosti, nadpis);
            return prevedNaFuture(res, () -> HerniBot.super.pozadavekNaMoznosti(hra, ja, moznosti, nadpis));
        }, CompletableFuture.completedFuture("0"));
    }

    @Override
    public CompletableFuture<String> pozadavekNaText(Hra hra, Hrac ja, String nadpis, String placeholder) {
        if (!sandbox.spust(() -> HodnotaAdapter.maClena(jsObjekt, "pozadavekNaText"), false)) {
            return HerniBot.super.pozadavekNaText(hra, ja, nadpis, placeholder);
        }
        return sandbox.spust(() -> {
            Value res = HodnotaAdapter.vyvolej(jsObjekt, new String[]{"pozadavekNaText"},
                    efektivniHra(hra), ja, nadpis, placeholder);
            return prevedNaFuture(res, () -> HerniBot.super.pozadavekNaText(hra, ja, nadpis, placeholder));
        }, CompletableFuture.completedFuture(""));
    }

    @Override
    public long casMeziTahy() {
        return sandbox.spust(() -> {
            if (HodnotaAdapter.maClena(jsObjekt, "casMeziTahy")) {
                Value res = HodnotaAdapter.vyvolej(jsObjekt, new String[]{"casMeziTahy"});
                long ms = HodnotaAdapter.jakoLong(res, HerniBot.super.casMeziTahy());
                return Math.max(50L, Math.min(ms, 10_000L));
            }
            return HerniBot.super.casMeziTahy();
        }, HerniBot.super.casMeziTahy());
    }

    @Override
    public void poslanaZprava(Hrac ja, String obsah) {
        sandbox.spustVoid(() -> {
            if (HodnotaAdapter.maClena(jsObjekt, "poslanaZprava")) {
                HodnotaAdapter.vyvolej(jsObjekt, new String[]{"poslanaZprava"}, ja, obsah);
            }
        });
    }

    @SuppressWarnings("unchecked")
    private CompletableFuture<String> prevedNaFuture(Value res, java.util.function.Supplier<CompletableFuture<String>> fallback) {
        if (res == null || res.isNull()) {
            return fallback.get();
        }
        if (res.isHostObject()) {
            Object host = res.asHostObject();
            if (host instanceof CompletableFuture<?> cf) {
                return cf.thenApply(v -> v != null ? String.valueOf(v) : "");
            }
        }
        if (res.isString()) {
            return CompletableFuture.completedFuture(res.asString());
        }
        if (res.isNumber()) {
            if (res.fitsInInt()) {
                return CompletableFuture.completedFuture(String.valueOf(res.asInt()));
            }
            return CompletableFuture.completedFuture(String.valueOf(res.asLong()));
        }
        // Pokud JS/Python vrátil seznam ID (např. [k1.getId(), k2.getId()]), spojíme čárkou
        if (res.hasArrayElements()) {
            StringBuilder sb = new StringBuilder();
            long size = res.getArraySize();
            for (long i = 0; i < size; i++) {
                if (i > 0) sb.append(',');
                Value el = res.getArrayElement(i);
                sb.append(HodnotaAdapter.jakoString(el, ""));
            }
            return CompletableFuture.completedFuture(sb.toString());
        }
        return CompletableFuture.completedFuture(res.toString());
    }
}
