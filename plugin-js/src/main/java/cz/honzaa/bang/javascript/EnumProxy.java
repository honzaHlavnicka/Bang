package cz.honzaa.bang.javascript;

import org.graalvm.polyglot.Value;
import org.graalvm.polyglot.proxy.ProxyArray;
import org.graalvm.polyglot.proxy.ProxyHashMap;
import org.graalvm.polyglot.proxy.ProxyIterator;
import org.graalvm.polyglot.proxy.ProxyObject;

import java.util.Collections;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.NoSuchElementException;

/**
 * Bezpečný read-only proxy objekt pro vystavení Java enumů (např. Chyba, UIPrvek)
 * do JavaScriptu i Pythonu. Podporuje přístup přes tečku (Chyba.NEJSI_NA_TAHU)
 * i přes indexování (Chyba["NEJSI_NA_TAHU"]) bez vystavení java.lang.Class.
 */
public final class EnumProxy implements ProxyObject, ProxyHashMap {

    private final Map<String, Object> hodnoty;
    private final String[] klice;

    private EnumProxy(Map<String, Object> hodnoty) {
        this.hodnoty = Collections.unmodifiableMap(hodnoty);
        this.klice = hodnoty.keySet().toArray(new String[0]);
    }

    public static <E extends Enum<E>> EnumProxy zEnumu(Class<E> enumTrida) {
        Map<String, Object> mapa = new LinkedHashMap<>();
        for (E konstanta : enumTrida.getEnumConstants()) {
            mapa.put(konstanta.name(), konstanta);
        }
        return new EnumProxy(mapa);
    }

    public static EnumProxy zMapy(Map<String, Object> mapa) {
        return new EnumProxy(new LinkedHashMap<>(mapa));
    }

    // --- ProxyObject (přístup přes tečku: Obj.KLIC) ---

    @Override
    public Object getMember(String key) {
        return hodnoty.get(key);
    }

    @Override
    public Object getMemberKeys() {
        return ProxyArray.fromArray((Object[]) klice);
    }

    @Override
    public boolean hasMember(String key) {
        return hodnoty.containsKey(key);
    }

    @Override
    public void putMember(String key, Value value) {
        throw new UnsupportedOperationException("Enum objekt je pouze pro čtení.");
    }

    @Override
    public boolean removeMember(String key) {
        throw new UnsupportedOperationException("Enum objekt je pouze pro čtení.");
    }

    // --- ProxyHashMap (přístup přes hranaté závorky v Pythonu: Obj["KLIC"]) ---

    @Override
    public long getHashSize() {
        return hodnoty.size();
    }

    @Override
    public boolean hasHashEntry(Value key) {
        return key != null && key.isString() && hodnoty.containsKey(key.asString());
    }

    @Override
    public Object getHashValue(Value key) {
        if (key == null || !key.isString()) {
            return null;
        }
        return hodnoty.get(key.asString());
    }

    @Override
    public void putHashEntry(Value key, Value value) {
        throw new UnsupportedOperationException("Enum objekt je pouze pro čtení.");
    }

    @Override
    public boolean removeHashEntry(Value key) {
        throw new UnsupportedOperationException("Enum objekt je pouze pro čtení.");
    }

    @Override
    public Object getHashEntriesIterator() {
        Iterator<Map.Entry<String, Object>> it = hodnoty.entrySet().iterator();
        return new ProxyIterator() {
            @Override
            public boolean hasNext() {
                return it.hasNext();
            }

            @Override
            public Object getNext() throws NoSuchElementException {
                Map.Entry<String, Object> entry = it.next();
                return ProxyArray.fromArray(entry.getKey(), entry.getValue());
            }
        };
    }
}
