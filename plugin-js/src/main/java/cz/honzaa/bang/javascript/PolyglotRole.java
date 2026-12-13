package cz.honzaa.bang.javascript;

import cz.honzaa.bang.sdk.PovolenePluginu;
import cz.honzaa.bang.sdk.Role;

import java.util.Objects;

/**
 * Implementace {@link Role} pro skriptované pluginy (JS/Python).
 * Rovnost se určuje podle názvu role, aby správně fungovalo porovnání
 * (např. {@code spravceTahu.dalsiHracPodleRole(role)}).
 */
public final class PolyglotRole implements Role {

    private final String nazev;

    public PolyglotRole(String nazev) {
        if (nazev == null || nazev.trim().isEmpty()) {
            throw new IllegalArgumentException("Název role nesmí být prázdný.");
        }
        this.nazev = nazev.trim();
    }

    @Override
    @PovolenePluginu
    public String name() {
        return nazev;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o instanceof Role jinaRole) {
            return Objects.equals(this.nazev, jinaRole.name());
        }
        return false;
    }

    @Override
    public int hashCode() {
        return Objects.hash(nazev);
    }

    @Override
    public String toString() {
        return nazev;
    }
}
