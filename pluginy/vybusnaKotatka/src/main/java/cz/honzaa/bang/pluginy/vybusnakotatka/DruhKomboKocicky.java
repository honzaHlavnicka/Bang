/*
 * Click nbfs://nbhost/SystemFileSystem/Templates/Licenses/license-default.txt to change this license
 * Click nbfs://nbhost/SystemFileSystem/Templates/Classes/Class.java to edit this template

Toto je domácí verze souborů z programování.
 */
package cz.honzaa.bang.pluginy.vybusnakotatka;

/**
 *
 * @author honza
 */
public enum DruhKomboKocicky {
    DUHA("Duha zvracečka"), VOUSATA("Vousatá kočka");

    private DruhKomboKocicky(String jmeno) {
        this.jmeno = jmeno;
    }
    
    
    String jmeno;
    public String getJmeno(){
        return jmeno;
    }
}
