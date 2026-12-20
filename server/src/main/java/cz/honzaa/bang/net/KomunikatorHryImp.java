/*
 * Click nbfs://nbhost/SystemFileSystem/Templates/Licenses/license-default.txt to change this license
 * Click nbfs://nbhost/SystemFileSystem/Templates/Classes/Class.java to edit this template

Toto je domácí verze souborů z programování.
 */
package cz.honzaa.bang.net;

import cz.honzaa.bang.sdk.PovolenePluginu;
import cz.honzaa.bang.sdk.Chyba;
import cz.honzaa.bang.HraImp;
import cz.honzaa.bang.HracImp;
import cz.honzaa.bang.sdk.HerniBot;
import cz.honzaa.bang.sdk.Hrac;
import cz.honzaa.bang.sdk.JsonUtils;
import cz.honzaa.bang.sdk.Karta;
import cz.honzaa.bang.sdk.ZpravoveUtils;
import cz.honzaa.bang.sdk.Efekt;
import cz.honzaa.bang.sdk.HratelnaKarta;
import cz.honzaa.bang.sdk.VylozitelnaKarta;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Timer;
import java.util.TimerTask;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Function;
import org.java_websocket.WebSocket;
import org.json.JSONArray;
import org.json.JSONObject;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 *
 * @author honza
 */
public class KomunikatorHryImp implements cz.honzaa.bang.sdk.KomunikatorHry{
    private HraImp hra;
    private SocketServer socket;
    private Map<HracImp, WebSocket> websocketPodleHracu = new ConcurrentHashMap<>();
    private Map<WebSocket, HracImp> hraciPodleWebsocketu = new ConcurrentHashMap<>();
    private Map<String, HracImp> hraciPodlIdentifikatoru = new ConcurrentHashMap<>();
    private Map<HracImp, String> posthogIdsPodleHracu = new ConcurrentHashMap<>();
    private int idHry;
    private final long SMAZAT_NEAKTIVNI_HRU_MS = 3_600_000;
    private final Map<Integer, CompletableFuture<String>> cekajiciOdpovedi = new ConcurrentHashMap<>();
    private final AtomicInteger posledniIdCekaciOdpovedi = new AtomicInteger(0);
    private HracImp admin;
    private final AtomicInteger pocetPripojenychHracu = new AtomicInteger(0);
    private Map<HracImp, Map<Integer, CustomUIButton>> customUIByPlayer = new ConcurrentHashMap<>();
    private final AtomicInteger nextUIButtonId = new AtomicInteger(1000);
    
    // Timeout pro smazání neaktivní hry
    private Timer hraCleupTimer = null;
    private TimerTask hraCleupTask = null;
    private final AtomicBoolean konecHryOdeslan = new AtomicBoolean(false);
    private volatile String posledniVysledkyJson = null;
    
    
    private static final Logger logger = LoggerFactory.getLogger(KomunikatorHryImp.class);


    
    // Třída pro reprezentaci vlastního UI prvku
    private static class CustomUIButton {
        int id;
        String text;
        boolean disabled;
        Runnable akce;
        
        CustomUIButton(int id, String text, boolean disabled,Runnable akce) {
            this.id = id;
            this.text = text;
            this.disabled = disabled;
            this.akce = akce;
        }
    }
    
    public KomunikatorHryImp(SocketServer socket,int id) {
        this.socket = socket;
        idHry = id;
    }
    public static KomunikatorHryImp vytvor(SocketServer socket,int id,int typHry){
        logger.info("Nový komunikátor se vytváří. ID:" + id + ", typHry:" + typHry);
        
        KomunikatorHryImp komunikator = new KomunikatorHryImp(socket, id);
        komunikator.hra = HraImp.vytvor(komunikator,typHry);
        return komunikator;
    }
    
    public void prislaZprava(WebSocket conn, String message) {
        synchronized (hra) {
            HracImp hrac = hraciPodleWebsocketu.get(conn);
            
            if (hrac == null) {
                if (message.startsWith("nactiPreklady")) {
                    String jazyk = "cs";
                    if (message.startsWith("nactiPreklady:")) {
                        jazyk = message.substring("nactiPreklady:".length()).trim();
                    }
                    String preklady = hra.getPreklady(jazyk);
                    conn.send("preklady:" + preklady);
                } else if (message.startsWith("getIdHry")) {
                    conn.send("setIdHry:" + idHry);
                } else {
                    logger.warn("Přišla zpráva od neznámého nebo odpojeného websocketu: {}", message);
                }
                return;
            }
            
            if(message.startsWith("noveJmeno:")){
                hrac.setJmeno(message.replace("noveJmeno:", ""));
                posliZmenuJmena(hrac);
            }
            if(message.startsWith("nactiPreklady")){
                String jazyk = "cs";
                if (message.startsWith("nactiPreklady:")) {
                    jazyk = message.substring("nactiPreklady:".length()).trim();
                }
                String preklady = hra.getPreklady(jazyk);
                conn.send("preklady:" + preklady);
            }
            if(message.startsWith("nactiHru")){
                nactiHru(conn);
            }
            if (message.startsWith("zmenaKonfigurace:")) {
                if (!hrac.equals(getAdmin())) {
                    posliChybu(hrac, Chyba.NEJSI_ADMIN_HRY);
                    return;
                }
                if (hra.isZahajena()) {
                    posliChybu(hrac, Chyba.HRA_UZ_ZAHAJENA);
                    return;
                }
                try {
                    String jsonStr = message.substring("zmenaKonfigurace:".length());
                    JSONObject json = new JSONObject(jsonStr);
                    String klic = json.getString("klic");
                    Object hodnota = json.get("hodnota");
                    zpracujZmenuKonfigurace(klic, hodnota);
                } catch (Exception ex) {
                    logger.error("Chyba při parsování zmenaKonfigurace: {}", message, ex);
                    posliChybu(hrac, Chyba.CHYBA_PROTOKOLU);
                }
                return;
            }
            if(message.startsWith("chat:")){
                String text = message.replace("chat:", "").replace("\n", " ").replace("\r", " ");
                posliVsem("chat:" + text + " [od: "+hrac.getJmeno()+"]");
            }
            if (message.startsWith("vyhodHrace:")) {
                if (!hrac.equals(getAdmin())) {
                    posliChybu(hrac, Chyba.NEJSI_ADMIN_HRY);
                    return;
                }
                if (hra.isZahajena()) {
                    posliChybu(hrac, Chyba.KARTA_NEJDE_ZAHRAT);
                    return;
                }
                try {
                    int targetId = Integer.parseInt(message.replace("vyhodHrace:", ""));
                    HracImp targetHrac = null;
                    for (cz.honzaa.bang.sdk.Hrac h : hra.getHraci()) {
                        if (h.getId() == targetId) {
                            targetHrac = (HracImp) h;
                            break;
                        }
                    }
                    if (targetHrac != null) {
                        WebSocket targetConn = websocketPodleHracu.get(targetHrac);
                        if (targetConn != null && targetConn.isOpen()) {
                            String errPayload = ZpravoveUtils.lokalizuj("error.vyhozen_ze_hry_adminem", "admin", hrac.getJmeno());
                            targetConn.send("error:{\"error\":\"" + JsonUtils.escapeJson(errPayload) + "\",\"kod\":" + Chyba.VYHOZEN_ZE_HRY.getKod() + ",\"skupina\":1}");
                            targetConn.close();
                        }
                        
                        if (targetConn != null) {
                            hraciPodleWebsocketu.remove(targetConn);
                        }
                        websocketPodleHracu.remove(targetHrac);
                        
                        String targetToken = null;
                        for (Map.Entry<String, HracImp> entry : hraciPodlIdentifikatoru.entrySet()) {
                            if (entry.getValue().equals(targetHrac)) {
                                targetToken = entry.getKey();
                                break;
                            }
                        }
                        if (targetToken != null) {
                            hraciPodlIdentifikatoru.remove(targetToken);
                        }
                        
                        hra.odeberHrace(targetHrac);
                        
                        aktualizujAdmina();
                        posliHraceVsem();
                        
                        logger.info("Admin {} vyhodil hráče {}", hrac.getJmeno(), targetHrac.getJmeno());
                    }
                } catch (Exception ex) {
                    logger.error("Chyba při vyhazování hráče: {}", message, ex);
                    PostHogTracker.trackError("KomunikatorHryImp", "Chyba při vyhazování hráče", ex);
                    posliChybu(hrac, Chyba.CHYBA_PROTOKOLU);
                }
                return;
            }

            if (message.startsWith("pridejBota")) {
                if (!hrac.equals(getAdmin())) {
                    posliChybu(hrac, Chyba.NEJSI_ADMIN_HRY);
                    return;
                }
                if (hra.isZahajena()) {
                    posliChybu(hrac, Chyba.HRA_UZ_ZAHAJENA);
                    return;
                }
                if (hra.getHerniPravidla() != null && !hra.getHerniPravidla().podporujeBoty()) {
                    posliChybu(hrac, Chyba.HRA_NEPODPORUJE, "$error.hra_nepodporuje_boty");
                    return;
                }
                long pocetBotu = hra.getHraci().stream().filter(cz.honzaa.bang.sdk.Hrac::isBot).count();
                int maxBotu = hra.getHerniPravidla() != null ? hra.getHerniPravidla().getMaximalniPocetBotu() : 5;
                if (pocetBotu >= maxBotu) {
                    posliChybu(hrac, Chyba.HRA_NEPODPORUJE, "$error.limit_botu_dosazen");
                    return;
                }
                String botJmeno = null;
                if (message.startsWith("pridejBota:")) {
                    botJmeno = message.substring("pridejBota:".length()).trim();
                }
                pridejBota(botJmeno);
                return;
            }

            if(message.startsWith("zahajeniHry")){
                // Kontrola, jestli je hráč admin (ten, který vytvořil hru)
                if (!hrac.equals(getAdmin())) {
                    posliChybu(hrac, Chyba.NEJSI_ADMIN_HRY);
                    return;
                }
                hra.setZahajena(true);
                
                String posthogId = SocketServer.getPosthogId(conn);
                if (posthogId == null) {
                    posthogId = posthogIdsPodleHracu.get(hrac);
                }
                if (posthogId != null) {
                    java.util.Map<String, Object> props = new java.util.HashMap<>();
                    props.put("gameId", idHry);
                    props.put("playerCount", pocetPripojenychHracu.get());
                    PostHogTracker.trackEvent(posthogId, "server_game_start", props);
                }
            }
            if(message.startsWith("getIdHry")){
                conn.send("setIdHry:"+idHry);
            }
            if(message.startsWith("setPostava:")){
                hrac.setPostava(message.replace("setPostava:", ""));
            }
            if(message.startsWith("odehrani:")){
                hrac.odehranaKarta(message.replace("odehrani:", ""));
            }
            if(message.startsWith("konecTahu")){
                if(hra.getHerniPravidla() == null || !hra.getHerniPravidla().hracChceUkoncitTah(hrac))
                    posliChybu(hrac,Chyba.NEMUZES_UKONCIT_TAH);
            }
            if(message.startsWith("linuti")){
                hrac.lizniKontrolovane();
            }
            if(message.startsWith("dialog:")){ //očekávaný formát: "dialog:<ID>,<DATA>"
                String[] data = message.replace("dialog:", "").split(",",2);
                try{
                    zpracujPozadanouOdpoved(Integer.valueOf(data[0]), data[1]);
                }catch(Exception ex){
                    logger.error("Chyba při zpracování dialogu: {}", message, ex);
                    PostHogTracker.trackError("KomunikatorHryImp", "Chyba při zpracování dialogu", ex);
                    posliChybu(hrac, Chyba.CHYBA_PROTOKOLU);
                }
            }
            if (message.startsWith("uiClick:")) { // očekávaný formát: "uiClick:<ID>"
                try {
                    int uiId = Integer.parseInt(message.replace("uiClick:", ""));
                    HracImp hracImp = (HracImp) hrac;
    
                    boolean akceVyresenaCallbackem = false;
    
                    Map<Integer, CustomUIButton> playerUI = customUIByPlayer.get(hracImp);
    
                    if (playerUI != null) {
                        CustomUIButton button = playerUI.get(uiId);
    
                        if (button != null && button.akce != null) {
                            button.akce.run();
                            akceVyresenaCallbackem = true;
                        }
                    }
    
                    if (!akceVyresenaCallbackem) {
                        hra.getHerniPravidla().uiButtonClicked(hrac, uiId);
                    }
    
                } catch (NumberFormatException ex) {
                    logger.error("Chyba při zpracování uiClick (neplatné ID): {}", message, ex);
                    PostHogTracker.trackError("KomunikatorHryImp", "Chyba při zpracování uiClick (neplatné ID)", ex);
                    posliChybu(hrac, Chyba.CHYBA_PROTOKOLU);
                }
            }
            if(message.startsWith("vylozeni:")){
                String[] data = message.replace("vylozeni:", "").split(",",2);
                if(data.length == 1){
                    data = new String[]{data[0],Integer.toString(hrac.getId())};
                }else if(data.length == 0){
                    posliChybu(hrac, Chyba.CHYBA_PROTOKOLU);
                    return;
                }
                hrac.vylozitKartu(data[0], data[1]);
            }
            if(message.startsWith("spaleni:")){
                hrac.spalitKartu(message.replace("spaleni:", ""));
            }
            if(message.startsWith("nahradHru:")){
                if(!hrac.equals(admin)){
                    posliChybu(hrac, Chyba.NEJSI_ADMIN_HRY);
                    return;
                }
                try {
                    int id = Integer.parseInt(message.replace("nahradHru:", ""));
                    
                    int noveId = socket.novaHra(id).getIdHry();
                    conn.send("nahradHruBezPtani:" + noveId + "," + hrac.getJmeno());
                    
                    
                    for (Map.Entry<HracImp, WebSocket> entry : websocketPodleHracu.entrySet()) {
                        if(entry.getKey() != hrac){
                            entry.getValue().send("nahradHru:" + noveId + "," + entry.getKey().getJmeno());
                        }
                    }
                    
                } catch (NumberFormatException ex) {
                    logger.error("Chyba při zpracování nahradHru (neplatné ID): {}", message, ex);
                    PostHogTracker.trackError("KomunikatorHryImp", "Chyba při zpracování nahradHru (neplatné ID)", ex);
                    posliChybu(hrac, Chyba.CHYBA_PROTOKOLU);
                }
            }
        }
    }
    
    /**
     * Pošle zprávu všekm hráčům ve hře.
     * @param co Zpráva, která se pošle všem hráčům
     */
    @Override
    @PovolenePluginu
    public void posliVsem(String co){
        for (WebSocket conn : hraciPodleWebsocketu.keySet()) {
            if (conn != null && conn.isOpen()) {
                try {
                    conn.send(co);
                } catch (Exception ex) {
                    logger.error("Chyba při posílání zprávy všem: {}", ex.getMessage());
                }
            }
        }
    }
    
    
    
    /**
     * Pošle zprávu všem hráčům ve hře, kromě jednoho. Hodí se pro poslání podrobné informace jednomu hráči a méně podrobné informaci ostatním.
     * @param co Zpráva, která se pošle všem hráčům, kromě jednoho
     * @param komuNe Hráč, který zprávu neobdrží
     */
    @Override
    @PovolenePluginu
    public void posliVsem(String co, cz.honzaa.bang.sdk.Hrac komuNe) {
        for (WebSocket conn : hraciPodleWebsocketu.keySet()) {
            if (conn != null && conn.isOpen()) {
                if (!hraciPodleWebsocketu.get(conn).equals(komuNe)) {
                    try {
                        conn.send(co);
                    } catch (Exception ex) {
                        logger.error("Chyba při posílání zprávy všem kromě jednoho: {}", ex.getMessage());
                    }
                }
            }
        }
    }

    @Override
    @PovolenePluginu
    public void posli(cz.honzaa.bang.sdk.Hrac komu, String co) {
        WebSocket ws = websocketPodleHracu.get(komu);
        if(komu.isBot() && komu instanceof HracImp botHrac){
            HerniBot bot = botHrac.getBotInstance();
            if (bot != null) {
                bot.poslanaZprava(komu, co);
            }
        }
        if (ws != null && ws.isOpen()) {
            ws.send(co);
            logger.trace("Posílání zprávy hráči {}: {}", komu.getJmeno(), co);
        } else {
            logger.debug("Hráč {} je odpojen. Zpráva zahozena: {}", komu.getJmeno(), co);
        }
    }
    
    public synchronized boolean novyHrac(WebSocket websocket){
        if(hra.isZahajena()){
            websocket.send("error:{\"error\":\"tato hra už byla zahájena. Bohužel se už nejde připojit.\"}");
            return false;
        }

        if(pocetPripojenychHracu.get() >= 30){
            websocket.send("error:{\"error\":\"server je plný.\"}");
            return false;
        }
        
        // Zrušit timeout smazání hry - nějaký hráč se znovu připojil
        zrusitTimeoutSmezaniHry();
        
        websocket.send("pripojenKeHre");
        HracImp hrac = hra.novyHrac();
        websocketPodleHracu.put(hrac, websocket);
        hraciPodleWebsocketu.put(websocket, hrac);
        aktualizujAdmina();
        String identifikator = GeneratorTokenu.NovytokenHrace();
        websocket.send("token:" + idHry + identifikator);
        hraciPodlIdentifikatoru.put(identifikator, hrac);
        hra.hracVytvoren(hrac);
        posliNovehoHrace(hrac);

        pocetPripojenychHracu.incrementAndGet();
        
        String posthogId = SocketServer.getPosthogId(websocket);
        if (posthogId != null) {
            posthogIdsPodleHracu.put(hrac, posthogId);
            java.util.Map<String, Object> props = new java.util.HashMap<>();
            props.put("gameId", idHry);
            PostHogTracker.trackEvent(posthogId, "server_game_join", props);
        }

        return true;
    }

    public synchronized boolean pridejBota(String jmeno) {
        if (hra.isZahajena()) {
            return false;
        }
        if (pocetPripojenychHracu.get() >= 30) {
            return false;
        }
        if (hra.getHerniPravidla() != null && !hra.getHerniPravidla().podporujeBoty()) {
            return false;
        }
        long pocetBotu = hra.getHraci().stream().filter(cz.honzaa.bang.sdk.Hrac::isBot).count();
        int maxBotu = hra.getHerniPravidla() != null ? hra.getHerniPravidla().getMaximalniPocetBotu() : 5;
        if (pocetBotu >= maxBotu) {
            return false;
        }

        HracImp botHrac = hra.novyHrac();
        botHrac.setJeBot(true);
        if (jmeno != null && !jmeno.isBlank()) {
            botHrac.setJmeno(jmeno);
        } else {
            botHrac.setJmeno(generujJmenoBota());
        }

        hra.hracVytvoren(botHrac);
        posliNovehoHrace(botHrac);
        pocetPripojenychHracu.incrementAndGet();
        posliHraceVsem();

        logger.info("Do hry {} byl přidán bot: {}", idHry, botHrac.getJmeno());
        return true;
    }

    private String generujJmenoBota() {
        int botCislo = 1;
        for (cz.honzaa.bang.sdk.Hrac h : hra.getHraci()) {
            if (h.isBot()) {
                botCislo++;
            }
        }
        return "Bot " + botCislo;
    }
    
    public void nactiHru(WebSocket conn){
        hra.nactiHru(conn,hraciPodleWebsocketu.get(conn));
        posliKonfiguracniSchema(conn);
        String vysledkyJson = this.posledniVysledkyJson;
        if (vysledkyJson != null) {
            conn.send("vysledkyHry:" + vysledkyJson);
        }
        if (konecHryOdeslan.get() || hra.isUkoncena()) {
            conn.send("konecHry");
        }
    }

    public void posliKonfiguracniSchema(WebSocket conn) {
        if (conn != null && conn.isOpen() && hra.getHerniPravidla() != null) {
            cz.honzaa.bang.sdk.konfigurace.KonfiguracniSchema schema = hra.getHerniPravidla().getKonfiguracniSchema();
            if (schema != null) {
                conn.send("konfiguraceSchema:" + schema.toJSON(hra.getKonfigurace()));
            }
        }
    }

    public synchronized void zpracujZmenuKonfigurace(String klic, Object hodnota) {
        if (hra.getHerniPravidla() == null) return;
        cz.honzaa.bang.sdk.konfigurace.KonfiguracniSchema schema = hra.getHerniPravidla().getKonfiguracniSchema();
        if (schema == null) return;

        if (!schema.validuj(klic, hodnota)) {
            logger.warn("Neplatná hodnota konfigurace pro klíč {}: {}", klic, hodnota);
            return;
        }

        cz.honzaa.bang.sdk.konfigurace.HerniKonfigurace config = hra.getKonfigurace();
        if (config != null) {
            config.set(klic, hodnota);
            hra.getHerniPravidla().aplikujKonfiguraci(config);

            JSONObject update = new JSONObject();
            update.put("klic", klic);
            update.put("hodnota", hodnota);
            posliVsem("zmenaKonfigurace:" + update.toString());
        }
    }
    
    public boolean jeHracPripojen(HracImp hrac) {
        WebSocket ws = websocketPodleHracu.get(hrac);
        return ws != null && ws.isOpen();
    }

    public boolean jeTokenHracePlatny(String token) {
        return hraciPodlIdentifikatoru.containsKey(token);
    }

    public synchronized void aktualizujAdmina() {
        List<cz.honzaa.bang.sdk.Hrac> hraci = hra.getHraci();
        if (hraci.isEmpty()) {
            admin = null;
            return;
        }

        HracImp novyAdmin = null;
        for (cz.honzaa.bang.sdk.Hrac h : hraci) {
            HracImp hracImp = (HracImp) h;
            if (jeHracPripojen(hracImp)) {
                novyAdmin = hracImp;
                break;
            }
        }

        if (novyAdmin == null) {
            novyAdmin = (HracImp) hraci.get(0);
        }

        if (admin != novyAdmin) {
            admin = novyAdmin;
            logger.info("Admin změněn na: {}", admin.getJmeno());
        }
    }

    public void posliHraceVsem() {
        StringBuilder sb = new StringBuilder("hraci:[");
        boolean jePrvni = true;
        for (cz.honzaa.bang.sdk.Hrac h : hra.getHraci()) {
            HracImp hracImp = (HracImp) h;
            if (!jePrvni) {
                sb.append(',');
            }
            jePrvni = false;
            sb.append(hracImp.toJSON());
        }
        sb.append(']');
        posliVsem(sb.toString());
    }

    public synchronized void hracOdpojen(WebSocket conn){
        HracImp hrac = hraciPodleWebsocketu.get(conn);
        hraciPodleWebsocketu.remove(conn);
        if (hrac != null) {
            websocketPodleHracu.remove(hrac);
            posliVsem("odpojeniHrace:" + hrac.getId());
        }
        aktualizujAdmina();
        posliHraceVsem();
        if(hraciPodleWebsocketu.isEmpty()){
            // Zrušit starý timeout pokud existuje
            zrusitTimeoutSmezaniHry();
            
            // Vytvořit nový timeout
            hraCleupTimer = new Timer("HraCleanupTimer-" + idHry, true);
            hraCleupTask = new TimerTask() {
                @Override
                public void run() {
                    socket.ukoncitHru(idHry);
                }
            };
            hraCleupTimer.schedule(hraCleupTask, SMAZAT_NEAKTIVNI_HRU_MS);
        }
    }
    
    /**
     * Pošle klientovi chybovou zprávu.
     * @param komu komu se má chyba doručit.
     * @param chyba chyba, která se posílá.
     */
    @Override
    @PovolenePluginu
    public void posliChybu(cz.honzaa.bang.sdk.Hrac komu, Chyba chyba) {
        posliChybu(komu, chyba, chyba != null ? chyba.getZprava() : "");
    }

    @Override
    @PovolenePluginu
    public void posliChybu(cz.honzaa.bang.sdk.Hrac komu, Chyba chyba, String vlastniPopis) {
        WebSocket conn = websocketPodleHracu.get(komu);
        posliChybu(conn, chyba, vlastniPopis);
    }

    public void posliChybu(WebSocket conn, Chyba chyba) {
        posliChybu(conn, chyba, chyba != null ? chyba.getZprava() : "");
    }

    public void posliChybu(WebSocket conn, Chyba chyba, String vlastniPopis) {
        if (conn != null && conn.isOpen()) {
            try {
                String popis = (vlastniPopis != null) ? vlastniPopis : (chyba != null ? chyba.getZprava() : "");
                int kod = chyba != null ? chyba.getKod() : 0;
                int skupina = chyba != null ? chyba.getSkupina() : 0;
                conn.send("error:{\"error\":\"" + JsonUtils.escapeJson(popis) + "\",\"kod\":" + kod + ",\"skupina\":" + skupina + "}");
            } catch (Exception ex) {
                logger.error("Chyba při posílání chyby socketu: {}", ex.getMessage());
            }
        }
    }
    
    /**
     * Pošle stavovou zprávu všem hráčům. Zpráva se zobrazí v centru obrazovky.
     * @param zprava Text zprávy, která se bude zobrazovat (např. "Hráč vybírá barvu...")
     */
    @Override
    @PovolenePluginu
    public void posliStavovouZpravu(String zprava) {
        if (zprava == null) zprava = "";
        posliVsem("stavHry:" + zprava.replace("\n", " ").replace("\r", ""));
    }
    
    // ===== IMPLEMENTACE METOD AKCÍ =====

    @Override
    @PovolenePluginu
    public void posliZmenuPostavy(Hrac hrac) {
        posliVsem("setPostava:" + hrac.getId() + "," + hrac.getPostava().name());
    }
    @Override
    @PovolenePluginu
    public void posliZmenuPoctuKaret(Hrac hrac) {
        posliVsem("zmenaPoctuKaret:" + hrac.getId() + "," + hrac.getKarty().size(), hrac);
    }
    
    @Override
    @PovolenePluginu
    public void posliZmenuPoctuZivotu(Hrac hrac) {
        posliVsem("pocetZivotu:" + hrac.getId() + "," + hrac.getZivoty());
    }
    
    @Override
    @PovolenePluginu
    public void posliZahajeniTahu(Hrac hrac) {
        posliVsem("tahZacal:" + hrac.getId(), hrac);
    }
    
    @Override
    @PovolenePluginu
    public void posliZmenuJmena(Hrac hrac) {
        posliVsem("noveJmeno:" + hrac.getId() + "," + hrac.getJmeno());
    }
    
    @Override
    @PovolenePluginu
    public void posliNovehoHrace(Hrac hrac) {
        posliVsem("novyHrac:" + hrac.toJSON());
    }
    
    @Override
    @PovolenePluginu
    public void posliZahajeniHry() {
        posliVsem("hraZacala");
    }
    
    @Override
    @PovolenePluginu
    public void posliSkonceniHrace(Hrac hrac) {
        posliVsem("hracSkoncil:" + hrac.getId());
    }
    
    @Override
    @PovolenePluginu
    public void posliVitezstvi(Hrac hrac) {
        posliVsem("vyhral:" + hrac.getId());
    }
    
    @Override
    @PovolenePluginu
    public void posliOdebraniKarty(Hrac hrac, cz.honzaa.bang.sdk.Karta karta) {
        posliVsem("odehrat:" + hrac.getId() + "|" + karta.toJSON());
    }
    
    @Override
    @PovolenePluginu
    public void posliSpaleniKarty(Hrac hrac, cz.honzaa.bang.sdk.Karta karta) {
        posliVsem("spalit:" + hrac.getId() + "|" + karta.toJSON());
    }
    
    @Override
    @PovolenePluginu
    public void posliSpaleniVylozenéKarty(cz.honzaa.bang.sdk.Karta karta, Hrac odkud) {
        posliVsem("spalenaVylozena:" + karta.getId() + "," + odkud.getId());
    }
    
    @Override
    @PovolenePluginu
    public void posliVylozeniKarty(Hrac hrac, Hrac predKoho, Karta karta) {
        String predKohoId = (predKoho != null) ? String.valueOf(predKoho.getId()) : String.valueOf(hrac.getId());
        posliVsem("vylozeni:" + hrac.getId() + "," + predKohoId + "," + karta.toJSON());
    }
    
    @Override
    @PovolenePluginu
    public void posliRychleOznameniVsem(String oznameni, Hrac vyjimka) {
        if (oznameni == null) oznameni = "";
        posliVsem("rychleOznameni:" + oznameni.replace("\n", " ").replace("\r", ""), vyjimka);
    }
    
    @Override
    @PovolenePluginu
    public void posliRychleOznameni(String oznameni, Hrac komu) {
        if (oznameni == null) oznameni = "";
        posli(komu, "rychleOznameni:" + oznameni.replace("\n", " ").replace("\r", ""));
    }

    @Override
    @PovolenePluginu
    public void posliKonecHry() {
        if (konecHryOdeslan.compareAndSet(false, true)) {
            posliVsem("konecHry");
        }
    }
    
    @Override
    @PovolenePluginu
    public void posliZadniObrazekLizacihoBalicku(String obrazek){
        if (obrazek == null) obrazek = "";
        posliVsem("obrazekDobiracihoBalicku:" + obrazek.replace("\n", "").replace("\r", ""));
    }

    
    
    @Override
    @PovolenePluginu
    public void posliKoloStesti(int vybranaMoznost, String nadpis, List<MoznostKolaStesti> moznosti) {

        JSONArray jsonMoznosti = new JSONArray();
        for (MoznostKolaStesti m : moznosti) {
            JSONObject obj = new JSONObject();
            obj.put("name", m.getName());
            obj.put("barva", m.getBarva());
            obj.put("id", m.getId());
            obj.put("velikost", m.getVelikost()); // Toto je ta "váha"
            jsonMoznosti.put(obj);
        }

        JSONObject json = new JSONObject();
        json.put("moznosti", jsonMoznosti);
        json.put("vybranaMoznost", vybranaMoznost);
        json.put("nadpis", nadpis);

        posliVsem("koloStesti:" + json.toString());
    }

    @Override
    @PovolenePluginu
    public CompletableFuture<String> pozadejOHrace(Hrac odKoho, List<Hrac> hraci,String nadpis,int min, int max, boolean closable){
        CompletableFuture<String> botOdpoved = vyridPozadaniBota(odKoho,
                bot -> bot.pozadavekNaHrace(hra, odKoho, hraci, nadpis, min, max)
        );
        if (botOdpoved != null) {
            return botOdpoved;
        }

        JSONObject json = new JSONObject();
        json.put("id", "data-id");
        json.put("nadpis", nadpis);
        json.put("min", min);
        json.put("max", max);
        json.put("notClosable", !closable);
        JSONArray hraciNaVyber = new JSONArray();
        if (hraci != null) {
            for (Hrac hrac : hraci) {
                if (hrac != null) {
                    hraciNaVyber.put(hrac.getId());
                }
            }
        }
        json.put("hraci", hraciNaVyber);
        
        return pozadejOdpoved("vyberHrace:" + json.toString(), odKoho);
    }
    
    // TODO: DRY na pozadejO*
    
    @Override
    @PovolenePluginu
    public CompletableFuture<String> pozadejOKarty(Hrac odKoho, List<Karta> karty, String nadpis, int min, int max, boolean closable){
        CompletableFuture<String> botOdpoved = vyridPozadaniBota(odKoho,
                bot -> bot.pozadavekNaKarty(hra, odKoho, karty, nadpis, min, max)
        );
        if (botOdpoved != null) {
            return botOdpoved;
        }

        JSONObject json = new JSONObject();
        json.put("id", "data-id");
        json.put("nadpis", nadpis);
        json.put("min", min);
        json.put("max", max);
        json.put("notClosable", !closable);
        JSONArray kartyNaVyber = new JSONArray();
        if (karty != null) {
            for (Karta karta : karty) {
                if (karta != null) {
                    JSONObject kartaJson = new JSONObject();
                    kartaJson.put("id", karta.getId());
                    kartaJson.put("obrazek", karta.getObrazek());
                    kartaJson.put("jmeno", karta.getJmeno());
                    kartyNaVyber.put(kartaJson);
                }
            }
        }
        json.put("karty", kartyNaVyber);
        
        return pozadejOdpoved("vyberKartu:" + json.toString(), odKoho);
    }
    
    @Override
    @PovolenePluginu
    public CompletableFuture<String> pozadejOVyberMoznosti(Hrac odKoho, List<String> moznosti, String nadpis, boolean closable){
        CompletableFuture<String> botOdpoved = vyridPozadaniBota(odKoho,
                bot -> bot.pozadavekNaMoznosti(hra, odKoho, moznosti, nadpis)
        );
        if (botOdpoved != null) {
            return botOdpoved;
        }

        JSONObject json = new JSONObject();
        json.put("id", "data-id");
        json.put("notClosable", !closable);
        json.put("nadpis", nadpis);
        JSONArray akce = new JSONArray();
        for (int i = 0; i < moznosti.size(); i++) {
            JSONObject akceObj = new JSONObject();
            akceObj.put("id", i);
            akceObj.put("nazev", moznosti.get(i));
            akce.put(akceObj);
        }
        json.put("akce", akce); 

        return pozadejOdpoved("vyberAkci:" + json.toString(), odKoho);
    }

    @Override
    @PovolenePluginu
    public CompletableFuture<String> pozadejOText(Hrac odKoho, String nadpis, String placeholder, String buttonText, boolean closable){
        CompletableFuture<String> botOdpoved = vyridPozadaniBota(odKoho,
                bot -> bot.pozadavekNaText(hra, odKoho,nadpis, placeholder)
        );
        if (botOdpoved != null) {
            return botOdpoved;
        }

        JSONObject json = new JSONObject();
        json.put("id", "data-id");
        json.put("title", nadpis);
        json.put("notClosable", !closable);
        if(placeholder != null) json.put("placeholder", placeholder);
        if(buttonText != null) json.put("buttonText", buttonText);
        
        return pozadejOdpoved("vyberText:" + json.toString(), odKoho);
    }
    
    private <T> CompletableFuture<T> vyridPozadaniBota(Hrac odKoho, Function<HerniBot, CompletableFuture<T>> botAkce) {
        if (odKoho instanceof HracImp botHrac && botHrac.isBot()) {
            HerniBot bot = botHrac.getBotInstance();
            if (bot != null) {
                long delayMs = bot.casMeziTahy();
                return CompletableFuture.supplyAsync(() -> null, CompletableFuture.delayedExecutor(delayMs, TimeUnit.MILLISECONDS))
                        .thenCompose(ignored -> botAkce.apply(bot));
            }
        }
        return null;
    }

    @Override
    @PovolenePluginu
    public void posliVysledky(Hrac[][] vysledky) {
        int radky = vysledky.length;
        int[][] idPole = new int[radky][];

        for (int i = 0; i < radky; i++) {
            int pocetHracuVeSkupine = vysledky[i].length;
            idPole[i] = new int[pocetHracuVeSkupine];
            boolean isWinner = (i == 0);

            for (int j = 0; j < pocetHracuVeSkupine; j++) {
                HracImp hrac = (HracImp) vysledky[i][j];
                idPole[i][j] = hrac.getId();
                
                String posthogId = posthogIdsPodleHracu.get(hrac);
                if (posthogId != null) {
                    java.util.Map<String, Object> props = new java.util.HashMap<>();
                    props.put("gameId", idHry);
                    props.put("isWinner", isWinner);
                    props.put("rank", i + 1);
                    PostHogTracker.trackEvent(posthogId, "server_game_end", props);
                }
            }
        }

        String json = new JSONArray(idPole).toString();
        this.posledniVysledkyJson = json;
        posliVsem("vysledkyHry:" + json);
    }

    
    /**
     *
     * @param conn kdo se připojuje
     * @param token token který hráč používá aby se připojil
     * 
     * @return úspěch akce
     */
    public synchronized boolean vraciSeHrac(WebSocket conn, String token){
        HracImp hrac = hraciPodlIdentifikatoru.get(token);
        if(hrac == null){
            conn.send("error:{\"error\":\"hráč v této hře nenalezen\"}");
            return false;
        }
        
        WebSocket puvodniHrac = websocketPodleHracu.get(hrac);    
        if(puvodniHrac != null && puvodniHrac != conn){
            //hráč už je připojen. je potřeba ho odpojit a nahradit novým pripojenim
            posliChybu(puvodniHrac, Chyba.PRIPOJEN_V_JINE_ZALOZCE);
            puvodniHrac.close();
            hraciPodleWebsocketu.remove(puvodniHrac);
        }
        
        hraciPodleWebsocketu.put(conn, hrac);
        websocketPodleHracu.put(hrac, conn);
        
        // Zrušit timeout smazání hry - hráč se znovu připojil
        zrusitTimeoutSmezaniHry();
        
        posliVsem("pripojeniHrace:" + hrac.getId());
        
        aktualizujAdmina();
        posliHraceVsem();
        
        conn.send("pripojenKeHre");
        
        if(hra.isZahajena()){
            conn.send("hraObnovena");
        }
        
        nactiHru(conn);
        posliVsechnaUITlacitka(hrac);
        
        String posthogId = SocketServer.getPosthogId(conn);
        if (posthogId != null) {
            posthogIdsPodleHracu.put((HracImp) hrac, posthogId);
            java.util.Map<String, Object> props = new java.util.HashMap<>();
            props.put("gameId", idHry);
            PostHogTracker.trackEvent(posthogId, "server_game_rejoin", props);
        }
        
        return true;
    }
    
    @Override
    @PovolenePluginu
    public CompletableFuture<String> pozadejOdpoved(String otazka,cz.honzaa.bang.sdk.Hrac komu) {
        //připravý si id:
        Integer id = posledniIdCekaciOdpovedi.incrementAndGet();
        
        
        CompletableFuture<String> future = new CompletableFuture<>();
        cekajiciOdpovedi.put(id, future);

        posli(komu, otazka.replace("data-id", id.toString()));
        

        return future;
    }
    
    private void zpracujPozadanouOdpoved(Integer id, String odpoved) {
        CompletableFuture<String> future = cekajiciOdpovedi.remove(id);
        if (future != null) {
            future.complete(odpoved);
        } else {
            logger.warn("Nepodařilo se najít čekající odpověď pro id: {} (Hra: {})", id, idHry);
        }
    }

    

    @Override
    @PovolenePluginu
    public int getIdHry() {
        return idHry;
    }
    @Override
    @PovolenePluginu
    public int pocetHracu(){
        return hraciPodlIdentifikatoru.size();
    }

    @Override
    @PovolenePluginu
    public HracImp getAdmin() {
        return admin;
    }

    @Override
    @PovolenePluginu
    public void setAdmin(cz.honzaa.bang.sdk.Hrac admin) {
        this.admin = (HracImp) admin;
    }

    @Deprecated
    private void smazatHruAVyrobytNovou(int id){
        hra = HraImp.vytvor(this,id);
        Map<WebSocket, HracImp> novyHraciPodleWebsocketu = new ConcurrentHashMap<>();
        Map<HracImp,WebSocket> novyWebsocketPodleHracu = new ConcurrentHashMap<>();
        Map<String, HracImp> novyHraciPodlIdentifikatoru = new ConcurrentHashMap<>();
        for (Map.Entry<WebSocket, HracImp> entry : hraciPodleWebsocketu.entrySet()) {
            WebSocket conn = entry.getKey();
            Hrac staryHrac = entry.getValue();
            HracImp novyHrac = hra.novyHrac();
            
            novyHraciPodleWebsocketu.put(conn, novyHrac);
            novyWebsocketPodleHracu.put(novyHrac,conn);
            
            
            String identifikator = GeneratorTokenu.NovytokenHrace();
            conn.send("token:" + idHry + identifikator);
            hraciPodlIdentifikatoru.put(identifikator, novyHrac);
            
            
            if(admin.equals(staryHrac)){
                setAdmin(novyHrac);
            }
        }
        
        hraciPodleWebsocketu = novyHraciPodleWebsocketu;
        websocketPodleHracu = novyWebsocketPodleHracu;
        
        cekajiciOdpovedi.clear();
        
                
        
        // zavolat hráč vytvořen na hru   
        for (Map.Entry<String, HracImp> entry : hraciPodlIdentifikatoru.entrySet()) {
            Hrac hrac = entry.getValue();
            hra.hracVytvoren(hrac);
        }
            
       //poslat informace o změně hráčům
       
        //<s>zahájit hru</s>, nebo přesunout všechny do čekací místnosti.        
    }

    @Override
    @PovolenePluginu
    public void posliNovouKartu(Hrac hrac, Karta karta) {
        posli(hrac,"novaKarta:"+karta.toJSON());
        posliZmenuPoctuKaret(hrac);
    }

    @Override
    @PovolenePluginu
    public int pridejUIButton(Hrac komu, int buttonId, String text, boolean disabled, Runnable akce) {
        HracImp hracImp = (HracImp) komu;
        customUIByPlayer.computeIfAbsent(hracImp, k -> new ConcurrentHashMap<>());
        Map<Integer, CustomUIButton> playerUI = customUIByPlayer.get(hracImp);
        
        // Pokud je buttonId 0 nebo záporné, přidělíme nový ID
        if (buttonId <= 0) {
            buttonId = nextUIButtonId.getAndIncrement();
        }
        
        CustomUIButton button = new CustomUIButton(buttonId, text, disabled, akce);
        playerUI.put(buttonId, button);
        
        // Pošli zprávu klientovi
        JSONObject json = new JSONObject();
        json.put("id", buttonId);
        json.put("text", text);
        json.put("disabled", disabled);
        
        posli(komu, "noveUI:" + json.toString());
        
        return buttonId;
    }

    @Override
    @PovolenePluginu
    public void smazatUI(Hrac komu, int uiId) {
        HracImp hracImp = (HracImp) komu;
        Map<Integer, CustomUIButton> playerUI = customUIByPlayer.get(hracImp);
        
        if (playerUI != null) {
            playerUI.remove(uiId);
            posli(komu, "odebratUI:" + uiId);
        }
    }

    /**
     * Pošle všechna UI tlačítka pro hráče. Volá se při reconnectu.
     * @param komu hráč kterému se mají poslat tlačítka
     */
    public void posliVsechnaUITlacitka(cz.honzaa.bang.sdk.Hrac komu) {
        HracImp hracImp = (HracImp) komu;
        Map<Integer, CustomUIButton> playerUI = customUIByPlayer.get(hracImp);
        
        if (playerUI != null && !playerUI.isEmpty()) {
            for (CustomUIButton button : playerUI.values()) {
                JSONObject json = new JSONObject();
                json.put("id", button.id);
                json.put("text", button.text);
                json.put("disabled", button.disabled);
                posli(komu, "noveUI:" + json.toString());
            }
        }
    }

    /**
     * Zruší timeout smazání hry. Volá se při reconnectu hráče.
     */
    private synchronized void zrusitTimeoutSmezaniHry() {
        if (hraCleupTask != null) {
            hraCleupTask.cancel();
            hraCleupTask = null;
        }
        if (hraCleupTimer != null) {
            hraCleupTimer.cancel();
            hraCleupTimer = null;
        }
    }
    
    /**
     * Čistí všechny zdroje hry. Volá se při zrušení hry.
     */
    public void cleanup() {
        zrusitTimeoutSmezaniHry();
        if (hra != null) {
            hra.ukoncit();
        }
    }

    /**
     * Vrátí JSON s aktuálním stavem hry pro admin debug stránku
     * @return JSON string s informacemi o hře
     */
    public String getGameStateJSON() {
        JSONObject json = new JSONObject();
        
        // Základní informace o hře
        json.put("kodHry", idHry);
        json.put("typPravidel", hra.getHerniPravidla().getClass().getName());
        json.put("jeZahajena", hra.isZahajena() ? "Zahájena" : "čekání");
        List<Hrac> hraciList = new ArrayList<>(hra.getHraci());
        List<Hrac> hrajiciHraci = new ArrayList<>(hra.getHrajiciHraci());
        json.put("pocetHracuRealne", hraciList.size());
        json.put("pocetHracuPodleKomunikatoru", pocetPripojenychHracu.get());
        json.put("pocetHrajiichHracu", hrajiciHraci.size());

        // Informace o hráčích
        JSONArray seznamHracu = new JSONArray();
        int pocetKaretVRuce = 0;
        int pocetKaretVeHre = 0;
        List<Karta> lizaciKopie = hra.getBalicek().nahledni(hra.getBalicek().pocet());
        List<Karta> odhazovaciKopie = hra.getOdhazovaciBalicek().nahledni(hra.getOdhazovaciBalicek().pocet());
        int pocetKaretVBalicku = lizaciKopie.size();
        int pocetKaretVOdhazovacimBalicku = odhazovaciKopie.size();
        
        
        for (Hrac hrac : hraciList) {
            JSONObject hracJson = new JSONObject();
            hracJson.put("id", hrac.getId());
            hracJson.put("name", hrac.getJmeno());
            hracJson.put("role", hrac.getRole() != null ? hrac.getRole().name() : "neví se");
            hracJson.put("zivoty", hrac.getZivoty());
            hracJson.put("maxZivoty", hrac.getMaximumZivotu());
            hracJson.put("zijePodleZivotu", hrac.getZivoty() > 0);
            hracJson.put("hrajiciHraciIndex",hrajiciHraci.indexOf(hrac));
            hracJson.put("postava", hrac.getPostava() != null ? hrac.getPostava().getJmeno() : "žádná postava");
            hracJson.put("jeNaTahu", hrac.jeNaTahu());
            hracJson.put("jeAdmin", admin.equals(hrac));

            // Karty v ruce
            JSONArray kartyVRuce = new JSONArray();
            for (Karta karta : new ArrayList<>(hrac.getKarty())) {
                kartyVRuce.put(kartaToJSON(karta));
            }
            hracJson.put("pocetKaret", kartyVRuce.length());
            hracJson.put("karty", kartyVRuce);
            pocetKaretVRuce += kartyVRuce.length();

            // Vyložené karty
            JSONArray vylozeneKarty = new JSONArray();
            for (Karta karta : new ArrayList<>(hrac.getVylozeneKarty())) {
                vylozeneKarty.put(kartaToJSON(karta));
            }
            hracJson.put("vylozeneKarty", vylozeneKarty);
            pocetKaretVeHre += vylozeneKarty.length();

            // Efekty
            JSONArray effectsArray = new JSONArray();
            for (Efekt efekt : new ArrayList<>(hrac.getEfekty())) {
                effectsArray.put(efekt.getClass().getSimpleName());
            }
            hracJson.put("efekty", effectsArray);

            seznamHracu.put(hracJson);
        }
        json.put("hraci", seznamHracu);

        // Informace o správci tahu
        if (hra.getSpravceTahu() != null) {
            JSONObject spravceTahu = new JSONObject();
            Hrac naTahu = hra.getSpravceTahu().getNaTahu();
            spravceTahu.put("naTahu", naTahu != null ? naTahu.getJmeno() : "N/A");
            JSONArray poradiHrajicichHracu = new JSONArray();
            for (Hrac hrac : hrajiciHraci) {
                poradiHrajicichHracu.put(hrac.getJmeno());
            }
            spravceTahu.put("poradiHrajicichHracu", poradiHrajicichHracu);
            
            json.put("spravceTahu",spravceTahu);
        }

        // Balíčky
        JSONObject balicky = new JSONObject();
        JSONArray lizaci = new JSONArray();
        for (Karta karta : lizaciKopie){ // nahoře v balíčku = první 
            lizaci.put(kartaToJSON(karta));
        }
        balicky.put("lizaci", lizaci);
        JSONArray odhazovaci = new JSONArray();
        for (Karta karta : odhazovaciKopie) { // nahoře v balíčku = první 
            odhazovaci.put(kartaToJSON(karta));
        }
        balicky.put("odhazovaci",odhazovaci);
        json.put("baliceks", balicky);

        // Shrnutí karet
        JSONObject shrnutiKaret = new JSONObject();
        shrnutiKaret.put("vRuce", pocetKaretVRuce);
        shrnutiKaret.put("vylozene", pocetKaretVeHre);
        shrnutiKaret.put("vBalicku", pocetKaretVBalicku);
        shrnutiKaret.put("vOdhazovacimBalicku", pocetKaretVOdhazovacimBalicku);
        int celkemKaret = pocetKaretVRuce + pocetKaretVeHre + pocetKaretVBalicku + pocetKaretVOdhazovacimBalicku;
        shrnutiKaret.put("celkem", celkemKaret);
        json.put("shrnutiKaret", shrnutiKaret);
        
        
        // Čekající dialogy
        JSONArray cekajiciOdpovediJson  = new JSONArray();
        cekajiciOdpovedi.forEach((id,cekajiciOdpoved)->{
            JSONObject cekajiciOdpovedJson = new JSONObject();
            cekajiciOdpovedJson.put("id",id);
            cekajiciOdpovedJson.put("jeHotova", cekajiciOdpoved.isDone());
            cekajiciOdpovediJson.put(cekajiciOdpovedJson);
        });
        
        json.put("cekajiciOdpovedi", cekajiciOdpovediJson);
        
        return json.toString();
    }

    /**
     * Konvertuje Kartu do JSON objektu
     */
    private JSONObject kartaToJSON(Karta karta) {
        JSONObject kartaObj = new JSONObject();
        kartaObj.put("id", karta.getId());
        kartaObj.put("nazev", karta.getJmeno());
        kartaObj.put("obrazek", karta.getObrazek());
        kartaObj.put("zadniObrazek", karta.getZadniObrazek());
        kartaObj.put("jeHratelna", karta instanceof HratelnaKarta);
        kartaObj.put("jeVylozitelna", karta instanceof VylozitelnaKarta);
        kartaObj.put("jeEfekt", karta instanceof Efekt);
        return kartaObj;
    }

    public HraImp getHra() {
        return hra;
    }
    
}