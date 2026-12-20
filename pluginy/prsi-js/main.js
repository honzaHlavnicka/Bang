// --- Prší JS Implementation ---

const PrsiBarva = {
    CERVENE: "CERVENE",
    ZELENE: "ZELENE",
    KULE: "KULE",
    ZALUDY: "ZALUDY"
};

const PrsiBarvaInfo = {
    CERVENE: { imagePrefix: "cervene", nazev: "červené" },
    ZELENE: { imagePrefix: "zelene", nazev: "zelené" },
    KULE: { imagePrefix: "kule", nazev: "kule" },
    ZALUDY: { imagePrefix: "zalud", nazev: "žaludy" }
};

const PrsiHodnota = {
    SEDMA: "SEDMA",
    OSMA: "OSMA",
    DEVITKA: "DEVITKA",
    DESITKA: "DESITKA",
    KRAL: "KRAL",
    ESO: "ESO",
    SVRSEK: "SVRSEK",
    SPODEK: "SPODEK"
};

// Stav konkrétní hry (každá hra má svůj izolovaný sandbox kontext)
let pocetKaretNaLiznuti = 0;
let aktivniBarva = null;
let aktivniHodnota = null;
let cekaNaVyberBarvy = false;
let poradiVyher = [];
let hraSkoncila = false;

// Nastavení z předherní konfigurace
let cervenaZaCtyri = true;
let pocetZacatecnichKaret = 4;

function vytvorKartu(barva, hodnota) {
    const jmeno = "marias/" + hodnota.toLowerCase() + "_" + PrsiBarvaInfo[barva].imagePrefix;
    return {
        barva,
        hodnota,
        jmeno,
        obrazek: jmeno,

        odehrat(hra, kym) {
            if (cekaNaVyberBarvy) {
                Nastroje.nejdeZahrat(Chyba.KARTA_NEJDE_ZAHRAT, "Čeká se na výběr barvy.");
            }
            if (pocetKaretNaLiznuti > 0 && hodnota !== PrsiHodnota.SEDMA) {
                Nastroje.nejdeZahrat(Chyba.KARTA_NEJDE_ZAHRAT, "Na sedmu musíš hrát jedině sedmu!");
            }

            const odhazovaci = hra.getOdhazovaciBalicek();
            if (odhazovaci.jePrazdny() || hodnota === PrsiHodnota.SVRSEK ||
                barva === aktivniBarva || hodnota === aktivniHodnota) {
                this.aplikujEfekt(hra, kym);
                return true;
            }
            return false;
        },

        aplikujEfekt(hra, kym) {
            aktivniBarva = barva;
            aktivniHodnota = hodnota;

            if (hodnota === PrsiHodnota.SEDMA) {
                pocetKaretNaLiznuti += (barva === PrsiBarva.CERVENE && cervenaZaCtyri) ? 4 : 2;
            } else if (hodnota === PrsiHodnota.ESO) {
                hra.getSpravceTahu().eso();
            } else if (hodnota === PrsiHodnota.SVRSEK) {
                cekaNaVyberBarvy = true;
                const moznosti = ["Kule", "Zelené", "Červené", "Žaludy"];
                const poradiBarev = [PrsiBarva.KULE, PrsiBarva.ZELENE, PrsiBarva.CERVENE, PrsiBarva.ZALUDY];
                hra.getKomunikator().posliStavovouZpravu(kym.getJmeno() + " vybírá barvu...");

                hra.getKomunikator()
                    .pozadejOVyberMoznosti(kym, moznosti, "Na co chceš změnit?", false)
                    .thenAccept((odpoved) => {
                        const idx = parseInt(odpoved, 10);
                        const vybranaBarva = (!isNaN(idx) && idx >= 0 && idx < poradiBarev.length)
                            ? poradiBarev[idx]
                            : PrsiBarva.CERVENE;

                        aktivniBarva = vybranaBarva;
                        cekaNaVyberBarvy = false;
                        hra.getKomunikator().posliStavovouZpravu(
                            kym.getJmeno() + " si vybral barvu: " + PrsiBarvaInfo[vybranaBarva].nazev
                        );
                        hra.getKomunikator().posliRychleOznameniVsem(PrsiBarvaInfo[vybranaBarva].nazev, kym);
                        if (!hraSkoncila) {
                            hra.getSpravceTahu().dalsiHracSUpozornenim();
                        }
                    });
            }
        }
    };
}

const PravidlaPluginu = {
    podporujeBoty: true,

    getKonfiguracniSchema() {
        return {
            sekce: [{
                id: "pravidla",
                nazev: "Pravidla Prší",
                polozky: [
                    {
                        id: "CERVENA_ZA_CTYRI",
                        typ: TypKonfiguracnihoPole.BOOLEAN,
                        nazev: "Červená sedma za 4",
                        popis: "Červená sedma přičítá 4 karty místo 2.",
                        vychozi: cervenaZaCtyri
                    },
                    {
                        id: "POCET_KARET",
                        typ: TypKonfiguracnihoPole.NUMBER,
                        nazev: "Počet karet na začátku",
                        vychozi: pocetZacatecnichKaret,
                        min: 3,
                        max: 8,
                        krok: 1
                    }
                ]
            }]
        };
    },

    aplikujKonfiguraci(hra, config) {
        if (!config) return;
        cervenaZaCtyri = config.getBoolean("CERVENA_ZA_CTYRI", cervenaZaCtyri);
        pocetZacatecnichKaret = config.getInt("POCET_KARET", pocetZacatecnichKaret);
    },

    getKartyDoBalicku() {
        const balicek = [];
        for (const barva of Object.values(PrsiBarva)) {
            for (const hodnota of Object.values(PrsiHodnota)) {
                balicek.push(vytvorKartu(barva, hodnota));
            }
        }
        return balicek;
    },

    pripravitHrace(hra, hrac) {
        for (let i = 0; i < pocetZacatecnichKaret; i++) {
            hrac.lizni();
        }
    },

    poSpusteniHry(hra) {
        pocetKaretNaLiznuti = 0;
        cekaNaVyberBarvy = false;
        poradiVyher = [];
        hraSkoncila = false;

        let info = null;
        for (let pokusu = 0; pokusu < 32; pokusu++) {
            const karta = hra.otocVrchniKartu();
            if (!karta) break;

            // Přímý přístup k datům karty bez parsování řetězců!
            info = Nastroje.data(karta);
            if (info && info.hodnota !== PrsiHodnota.SVRSEK) {
                break;
            }
        }

        if (info) {
            aktivniBarva = info.barva;
            aktivniHodnota = info.hodnota;
        } else {
            aktivniBarva = PrsiBarva.CERVENE;
            aktivniHodnota = PrsiHodnota.DEVITKA;
        }
    },

    poOdehrani(hra, kym) {
        if (!cekaNaVyberBarvy) {
            hra.getSpravceTahu().dalsiHracSUpozornenim();
        }

        if (kym.getKarty().length === 0) {
            const hracId = kym.getId();
            if (!poradiVyher.some((h) => h.getId() === hracId)) {
                poradiVyher.push(kym);
                hra.getSpravceTahu().vyraditHrace(kym);

                let pocetZbyvajicich = 0;
                for (const h of hra.getHraci()) {
                    if (!poradiVyher.some((v) => v.getId() === h.getId())) {
                        pocetZbyvajicich++;
                    }
                }
                if (pocetZbyvajicich <= 1) {
                    this.ukoncitHru(hra);
                }
            }
        }
    },

    hracChceLiznout(hra, hrac) {
        if (cekaNaVyberBarvy || !hrac.jeNaTahu()) {
            return false;
        }
        const pocet = pocetKaretNaLiznuti > 0 ? pocetKaretNaLiznuti : 1;
        for (let i = 0; i < pocet; i++) {
            hrac.lizni();
        }
        pocetKaretNaLiznuti = 0;
        hra.getSpravceTahu().dalsiHracSUpozornenim();
        return true;
    },

    hracChceUkoncitTah() {
        return false;
    },

    muzeZahrat(hra, co) {
        if (cekaNaVyberBarvy) return false;
        const info = Nastroje.data(co);
        if (!info) return false;
        if (pocetKaretNaLiznuti > 0) {
            return info.hodnota === PrsiHodnota.SEDMA;
        }
        if (info.hodnota === PrsiHodnota.SVRSEK) {
            return true;
        }
        return info.barva === aktivniBarva || info.hodnota === aktivniHodnota;
    },

    getViditelnePrvky() {
        return [UIPrvek.ODHAZOVACI_BALICEK, UIPrvek.DOBIRACI_BALICEK];
    },

    getVychoziZadniObrazek() {
        return "marias/zezadu";
    },

    vytvorBota() {
        return {
            casMeziTahy: 350,
            naTahu(hra, ja) {
                for (const karta of ja.getKarty()) {
                    if (PravidlaPluginu.muzeZahrat(hra, karta, ja)) {
                        ja.odehranaKarta(String(karta.getId()));
                        return;
                    }
                }
                ja.lizniKontrolovane();
            },
            pozadavekNaMoznosti(hra, ja) {
                const pocty = { KULE: 0, ZELENE: 0, CERVENE: 0, ZALUDY: 0 };
                for (const karta of ja.getKarty()) {
                    const info = Nastroje.data(karta);
                    if (info && info.barva in pocty) {
                        pocty[info.barva]++;
                    }
                }
                const poradi = [PrsiBarva.KULE, PrsiBarva.ZELENE, PrsiBarva.CERVENE, PrsiBarva.ZALUDY];
                let nejlepsi = 0;
                for (let i = 1; i < poradi.length; i++) {
                    if (pocty[poradi[i]] > pocty[poradi[nejlepsi]]) {
                        nejlepsi = i;
                    }
                }
                return nejlepsi;
            }
        };
    },

    ukoncitHru(hra) {
        if (hraSkoncila) return;
        hraSkoncila = true;

        const zbyvajici = [];
        for (const h of hra.getHraci()) {
            if (!poradiVyher.some((v) => v.getId() === h.getId())) {
                zbyvajici.push(h);
            }
        }

        const vysledky = poradiVyher.map((h) => [h]);
        if (zbyvajici.length > 0) {
            vysledky.push(zbyvajici);
        }

        hra.getKomunikator().posliVysledky(vysledky);
        hra.getKomunikator().posliKonecHry();
        hra.ukoncit();
    }
};
