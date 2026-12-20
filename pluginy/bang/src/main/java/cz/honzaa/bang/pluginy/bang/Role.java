/*
 * Click nbfs://nbhost/SystemFileSystem/Templates/Licenses/license-default.txt to change this license
 * Click nbfs://nbhost/SystemFileSystem/Templates/Classes/Enum.java to edit this template

Toto je domácí verze souborů z programování.
 */
package cz.honzaa.bang.pluginy.bang;

import java.util.ArrayList;
import java.util.List;

/**
 *
 * @author honza
 */
public enum Role implements cz.honzaa.bang.sdk.Role {
    SERIF,BANDITA,ODPADLIK,POMOCNIK;
    private static final Role[] poradiZiskavaniRoli = new Role[]{
        Role.SERIF, Role.BANDITA, Role.ODPADLIK, Role.BANDITA, Role.POMOCNIK, Role.BANDITA, Role.POMOCNIK, Role.ODPADLIK
    };
    private static final Role[] dalsiRole = new Role[]{
        Role.BANDITA, Role.POMOCNIK, Role.BANDITA, Role.POMOCNIK, Role.ODPADLIK
    };
    
    /**
     * Vytvoří pole obsahující role pro určitý počet hráčů v bangu 
     * @param kolik hráčů hraje = kolik rolí je potřeba
     * @return pole rolí.
     */
    public static List<Role> poleRoliBangu(int kolik){
        List<Role> role = new ArrayList<>(Math.max(0, kolik));
        if (kolik == 2) {
            role.add(Role.ODPADLIK);
            role.add(Role.ODPADLIK);
            System.out.println(role.toString());
            return role;
        }
        for (int i = 0; i < kolik; i++) {
            if (i < poradiZiskavaniRoli.length) {
                role.add(poradiZiskavaniRoli[i]);
            } else {
                role.add(dalsiRole[(i - poradiZiskavaniRoli.length) % dalsiRole.length]);
            }
        }
        
        System.out.println(role.toString());
        
        return role;
    }
}
