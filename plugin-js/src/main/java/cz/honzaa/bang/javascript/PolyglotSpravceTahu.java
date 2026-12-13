package cz.honzaa.bang.javascript;

import cz.honzaa.bang.sdk.Hrac;
import cz.honzaa.bang.sdk.PovolenePluginu;
import cz.honzaa.bang.sdk.Role;
import cz.honzaa.bang.sdk.SpravceTahu;

import java.util.List;
import java.util.function.Predicate;

/**
 * Bezpečný proxy wrapper nad {@link SpravceTahu}, který zajišťuje,
 * že predikát v {@link #dalsiHracPodlePodminky(Predicate)} běží bezpečně v rámci sandboxu.
 */
public class PolyglotSpravceTahu implements SpravceTahu {

    private final SpravceTahu cil;
    private final PolyglotSandbox sandbox;

    public PolyglotSpravceTahu(SpravceTahu cil, PolyglotSandbox sandbox) {
        this.cil = cil;
        this.sandbox = sandbox;
    }

    @Override
    @PovolenePluginu
    public List<Hrac> getHrajiciHraci() {
        return cil.getHrajiciHraci();
    }

    @Override
    @PovolenePluginu
    public Hrac dalsiHrac() {
        return cil.dalsiHrac();
    }

    @Override
    @PovolenePluginu
    public Hrac dalsiHracPodleRole(Role role) {
        return cil.dalsiHracPodleRole(role);
    }

    @Override
    @PovolenePluginu
    public Hrac dalsiHracPodlePodminky(Predicate<Hrac> podminka) {
        if (podminka == null) {
            return cil.getNaTahu();
        }
        return cil.dalsiHracPodlePodminky(hrac ->
                sandbox.spust(() -> podminka.test(hrac), false)
        );
    }

    @Override
    @PovolenePluginu
    public void dalsiHracSUpozornenim() {
        cil.dalsiHracSUpozornenim();
    }

    @Override
    @PovolenePluginu
    public Hrac eso() {
        return cil.eso();
    }

    @Override
    @PovolenePluginu
    public void setNasobicTahu(int kolik) {
        cil.setNasobicTahu(kolik);
    }

    @Override
    @PovolenePluginu
    public Hrac getNaTahu() {
        return cil.getNaTahu();
    }

    @Override
    @PovolenePluginu
    public void vyraditHrace(Hrac koho) {
        cil.vyraditHrace(koho);
    }

    @Override
    @PovolenePluginu
    public void vratitHrace(Hrac koho) {
        cil.vratitHrace(koho);
    }

    @Override
    @PovolenePluginu
    public void pridatHrace(Hrac koho) {
        cil.pridatHrace(koho);
    }

    @Override
    @PovolenePluginu
    public void zmenaSmeru() {
        cil.zmenaSmeru();
    }
}
