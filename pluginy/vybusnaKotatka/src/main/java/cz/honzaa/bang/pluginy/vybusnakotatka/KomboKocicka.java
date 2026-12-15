/*
 * Click nbfs://nbhost/SystemFileSystem/Templates/Licenses/license-default.txt to change this license
 * Click nbfs://nbhost/SystemFileSystem/Templates/Classes/Class.java to edit this template

Toto je domácí verze souborů z programování.
 */
package cz.honzaa.bang.pluginy.vybusnakotatka;

import cz.honzaa.bang.sdk.Balicek;
import cz.honzaa.bang.sdk.Hra;
import cz.honzaa.bang.sdk.Karta;

/**
 *
 * @author honza
 */
public class KomboKocicka extends Karta{
    DruhKomboKocicky druh;

    public KomboKocicka(Hra hra, Balicek<Karta> balicek, DruhKomboKocicky druh) {
        super(hra, balicek);
        this.druh = druh;
    }

    @Override
    public String getObrazek() {
        return "kotatka/" + druh.name();
    }

    @Override
    public String getJmeno() {
        return druh.getJmeno();
    }
    
}
