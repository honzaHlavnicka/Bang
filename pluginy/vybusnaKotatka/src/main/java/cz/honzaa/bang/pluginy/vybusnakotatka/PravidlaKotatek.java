package cz.honzaa.bang.pluginy.vybusnakotatka;

import cz.honzaa.bang.sdk.Balicek;
import cz.honzaa.bang.sdk.HerniPravidla;
import cz.honzaa.bang.sdk.Hra;
import cz.honzaa.bang.sdk.Hrac;
import cz.honzaa.bang.sdk.Karta;

/**
 *
 * @author honza
 */
public class PravidlaKotatek implements HerniPravidla{
    private Hra hra;
    
    
    public PravidlaKotatek(Hra hra) {
        this.hra = hra;
    }
    
    

    @Override
    public void poSpusteniHry() {
        throw new UnsupportedOperationException("Not supported yet."); // Generated from nbfs://nbhost/SystemFileSystem/Templates/Classes/Code/GeneratedMethodBody
    }

    @Override
    public void pripravitHrace(Hrac hrac) {
        // TODO: přidání zneškodni
        
        for (int i = 0; i < 7; i++) {
            hrac.lizni();
        }
    }

    @Override
    public void poOdehrani(Hrac kym) {
        throw new UnsupportedOperationException("Not supported yet."); // Generated from nbfs://nbhost/SystemFileSystem/Templates/Classes/Code/GeneratedMethodBody
    }

    @Override
    public void dosliZivoty(Hrac komu) {
        throw new UnsupportedOperationException("Not supported yet."); // Generated from nbfs://nbhost/SystemFileSystem/Templates/Classes/Code/GeneratedMethodBody
    }

    @Override
    public boolean hracChceUkoncitTah(Hrac kdo) {
        throw new UnsupportedOperationException("Not supported yet."); // Generated from nbfs://nbhost/SystemFileSystem/Templates/Classes/Code/GeneratedMethodBody
    }

    @Override
    public boolean hracChceLiznout(Hrac kdo) {
        if(kdo.jeNaTahu()){
            kdo.lizni();
            hra.getSpravceTahu().dalsiHrac();
        }
        return false;
    }

    @Override
    public void pripravBalicek(Balicek<Karta> balicek) {
        throw new UnsupportedOperationException("Not supported yet."); // Generated from nbfs://nbhost/SystemFileSystem/Templates/Classes/Code/GeneratedMethodBody
    }
    
}
