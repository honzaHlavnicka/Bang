/*
 * Click nbfs://nbhost/SystemFileSystem/Templates/Licenses/license-default.txt to change this license
 * Click nbfs://nbhost/SystemFileSystem/Templates/Classes/Class.java to edit this template

Toto je domácí verze souborů z programování.
 */
package cz.honzaa.bang.pluginy.bang.karty;


import cz.honzaa.bang.sdk.ZastupnaKarta;
import cz.honzaa.bang.sdk.Balicek;
import cz.honzaa.bang.sdk.Chyba;
import cz.honzaa.bang.sdk.Hra;
import cz.honzaa.bang.sdk.Hrac;
import cz.honzaa.bang.sdk.HratelnaKarta;
import cz.honzaa.bang.sdk.Karta;
import cz.honzaa.bang.sdk.ZpravoveUtils;
import cz.honzaa.bang.sdk.VylozitelnaKarta;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 *
 * @author honza
 */
public class CatBalou extends Karta implements HratelnaKarta{

    public CatBalou(Hra hra, Balicek<Karta> balicek) {
        super(hra, balicek);
    }

    @Override
    public String getObrazek() {
        return "catBalou";
    }

    @Override
    public String getJmeno() {
        return "Cat Balou";
    }

    @Override
    public boolean odehrat(Hrac kym) {
        // Zobrazit stavovou zprávu že hráč vybírá cíl
        hra.getKomunikator().posliStavovouZpravu(ZpravoveUtils.lokalizuj("bang.status.choosing_target", "name", kym.getJmeno()));
        
        hra.getKomunikator().pozadejOHrace(kym, hra.getHrajiciHraci(), "$bang.dialog.discard_target", 1, 1, true) 
            .thenAccept(odpoved -> {
                System.out.println("Hráč odpověděl: " + odpoved);
                
                Hrac naKoho;
                try{
                    naKoho = hra.getHrac(Integer.parseInt(odpoved));
                }catch(NumberFormatException ex){
                    hra.getKomunikator().posliChybu(kym, Chyba.CHYBA_PROTOKOLU);
                    return; // Nemá cenu pokračovat bez vůle hráče
                }
                
                hra.getKomunikator().posliStavovouZpravu(ZpravoveUtils.lokalizuj("bang.status.choosing_card_from", "name", kym.getJmeno(), "target", naKoho.getJmeno()));
                
                List<Karta> kartyNaVyber = new ArrayList<>();
                kartyNaVyber.addAll(naKoho.getVylozeneKarty());
                kartyNaVyber.add(ZastupnaKarta.getNahodna());

                hra.getKomunikator().pozadejOKarty(kym, kartyNaVyber, "$bang.dialog.discard_card", 1, 1, true)
                    .thenAccept(idKarty -> {
                        try {
                            int idKartyCislo = Integer.parseInt(idKarty);
                            if(ZastupnaKarta.getNahodna().getId() == idKartyCislo){
                                if (!naKoho.getKarty().isEmpty()) {
                                    Random rand = new Random();
                                    Karta nahodnaKarta = naKoho.getKarty().remove(rand.nextInt(naKoho.getKarty().size()));     
                                    hra.getOdhazovaciBalicek().vratNahoru(nahodnaKarta);
                                    hra.getKomunikator().posliSpaleniKarty(naKoho, nahodnaKarta);
                                    hra.getKomunikator().posliZmenuPoctuKaret(naKoho);
                                }
                            }else{
                                for (Karta karta : new ArrayList<>(naKoho.getVylozeneKarty())) {
                                    if(karta.getId() == idKartyCislo){
                                        naKoho.odeberVylozenouKartu((VylozitelnaKarta) karta);
                                        hra.getOdhazovaciBalicek().vratNahoru(karta);
                                        break;
                                    }
                                }
                            }
                        } catch (NumberFormatException ex) {
                            hra.getKomunikator().posliChybu(kym, Chyba.CHYBA_PROTOKOLU);
                        }
                    });
        });
        return true;
    }
    
    
}
