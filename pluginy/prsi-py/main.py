# --- Prší v Pythonu (ukázkový plugin pro GraalPy sandbox) ---

BARVY = [
    ("KULE", "kule", "kule"),
    ("ZELENE", "zelene", "zelené"),
    ("CERVENE", "cervene", "červené"),
    ("ZALUDY", "zalud", "žaludy"),
]
BARVA_NAZEV = {kod: nazev for kod, _, nazev in BARVY}
BARVA_PREFIX = {kod: prefix for kod, prefix, _ in BARVY}

HODNOTY = ["SEDMA", "OSMA", "DEVITKA", "DESITKA", "SPODEK", "SVRSEK", "KRAL", "ESO"]


class PrsiKarta:
    def __init__(self, barva, hodnota, pravidla):
        self.barva = barva
        self.hodnota = hodnota
        self._pravidla = pravidla
        self.jmeno = f"marias/{hodnota.lower()}_{BARVA_PREFIX[barva]}"
        self.obrazek = self.jmeno

    def odehrat(self, hra, kym):
        p = self._pravidla
        if p.ceka_na_barvu:
            nastroje.nejde_zahrat(Chyba.KARTA_NEJDE_ZAHRAT, "Čeká se na výběr barvy.")
        if p.pocet_karet_na_liznuti > 0 and self.hodnota != "SEDMA":
            nastroje.nejde_zahrat(Chyba.KARTA_NEJDE_ZAHRAT, "Na sedmu musíš hrát jedině sedmu!")

        odhazovaci = hra.getOdhazovaciBalicek()
        if (
            odhazovaci.jePrazdny()
            or self.hodnota == "SVRSEK"
            or self.barva == p.aktivni_barva
            or self.hodnota == p.aktivni_hodnota
        ):
            p.aplikuj_efekt(hra, kym, self)
            return True
        return False


class PrsiBot:
    cas_mezi_tahy = 350

    def __init__(self, pravidla):
        self._pravidla = pravidla

    def na_tahu(self, hra, ja):
        for karta in ja.getKarty():
            if self._pravidla.muze_zahrat(hra, karta, ja):
                ja.odehranaKarta(str(karta.getId()))
                return
        ja.lizniKontrolovane()

    def pozadavek_na_moznosti(self, hra, ja, moznosti, nadpis):
        pocty = {kod: 0 for kod, _, _ in BARVY}
        for karta in ja.getKarty():
            info = nastroje.data(karta)
            if info is not None and getattr(info, "barva", None) in pocty:
                pocty[info.barva] += 1
        nejlepsi_index = max(range(len(BARVY)), key=lambda i: pocty[BARVY[i][0]])
        return nejlepsi_index


class PravidlaPluginu:
    podporuje_boty = True

    def __init__(self):
        self.pocet_karet_na_liznuti = 0
        self.aktivni_barva = "CERVENE"
        self.aktivni_hodnota = "DEVITKA"
        self.ceka_na_barvu = False
        self.poradi_vyher = []
        self.hra_skoncila = False
        self.cervena_za_ctyri = True
        self.pocet_zacatecnich_karet = 4

    def get_konfiguracni_schema(self):
        return {
            "sekce": [
                {
                    "id": "pravidla",
                    "nazev": "Pravidla Prší (Python)",
                    "polozky": [
                        {
                            "id": "CERVENA_ZA_CTYRI",
                            "typ": "BOOLEAN",
                            "nazev": "Červená sedma za 4",
                            "popis": "Červená sedma přičítá 4 karty místo 2.",
                            "vychozi": self.cervena_za_ctyri,
                        },
                        {
                            "id": "POCET_KARET",
                            "typ": "NUMBER",
                            "nazev": "Počet karet na začátku",
                            "vychozi": self.pocet_zacatecnich_karet,
                            "min": 3,
                            "max": 8,
                            "krok": 1,
                        },
                    ],
                }
            ]
        }

    def aplikuj_konfiguraci(self, hra, config):
        if config is None:
            return
        self.cervena_za_ctyri = config.getBoolean("CERVENA_ZA_CTYRI", self.cervena_za_ctyri)
        self.pocet_zacatecnich_karet = config.getInt("POCET_KARET", self.pocet_zacatecnich_karet)

    def get_karty_do_balicku(self):
        return [
            PrsiKarta(kod, hodnota, self)
            for kod, _, _ in BARVY
            for hodnota in HODNOTY
        ]

    def pripravit_hrace(self, hra, hrac):
        for _ in range(self.pocet_zacatecnich_karet):
            hrac.lizni()

    def po_spusteni_hry(self, hra):
        self.pocet_karet_na_liznuti = 0
        self.ceka_na_barvu = False
        self.poradi_vyher = []
        self.hra_skoncila = False

        info = None
        for _ in range(32):
            karta = hra.otocVrchniKartu()
            if karta is None:
                break
            info = nastroje.data(karta)
            if info is not None and info.hodnota != "SVRSEK":
                break

        if info is not None:
            self.aktivni_barva = info.barva
            self.aktivni_hodnota = info.hodnota

    def aplikuj_efekt(self, hra, kym, karta):
        self.aktivni_barva = karta.barva
        self.aktivni_hodnota = karta.hodnota

        if karta.hodnota == "SEDMA":
            self.pocet_karet_na_liznuti += 4 if (karta.barva == "CERVENE" and self.cervena_za_ctyri) else 2
        elif karta.hodnota == "ESO":
            hra.getSpravceTahu().eso()
        elif karta.hodnota == "SVRSEK":
            self.ceka_na_barvu = True
            moznosti = [nazev.capitalize() for _, _, nazev in BARVY]
            hra.getKomunikator().posliStavovouZpravu(f"{kym.getJmeno()} vybírá barvu...")

            def po_vyberu(odpoved):
                try:
                    idx = int(odpoved)
                except (ValueError, TypeError):
                    idx = 2
                if not (0 <= idx < len(BARVY)):
                    idx = 2
                vybrana = BARVY[idx][0]
                self.aktivni_barva = vybrana
                self.ceka_na_barvu = False
                hra.getKomunikator().posliStavovouZpravu(
                    f"{kym.getJmeno()} si vybral barvu: {BARVA_NAZEV[vybrana]}"
                )
                hra.getKomunikator().posliRychleOznameniVsem(BARVA_NAZEV[vybrana], kym)
                if not self.hra_skoncila:
                    hra.getSpravceTahu().dalsiHracSUpozornenim()

            hra.getKomunikator().pozadejOVyberMoznosti(
                kym, moznosti, "Na co chceš změnit?", False
            ).then_accept(po_vyberu)

    def po_odehrani(self, hra, kym):
        if not self.ceka_na_barvu:
            hra.getSpravceTahu().dalsiHracSUpozornenim()

        if kym.getKarty().isEmpty():
            hrac_id = kym.getId()
            if not any(h.getId() == hrac_id for h in self.poradi_vyher):
                self.poradi_vyher.append(kym)
                hra.getSpravceTahu().vyraditHrace(kym)
                zbyvajici = [
                    h for h in hra.getHraci()
                    if not any(v.getId() == h.getId() for v in self.poradi_vyher)
                ]
                if len(zbyvajici) <= 1:
                    self._ukoncit_hru(hra, zbyvajici)

    def hrac_chce_liznout(self, hra, hrac):
        if self.ceka_na_barvu or not hrac.jeNaTahu():
            return False
        pocet = self.pocet_karet_na_liznuti if self.pocet_karet_na_liznuti > 0 else 1
        for _ in range(pocet):
            hrac.lizni()
        self.pocet_karet_na_liznuti = 0
        hra.getSpravceTahu().dalsiHracSUpozornenim()
        return True

    def hrac_chce_ukoncit_tah(self, hra, hrac):
        return False

    def muze_zahrat(self, hra, co, kdo):
        if self.ceka_na_barvu:
            return False
        info = nastroje.data(co)
        if info is None:
            return False
        if self.pocet_karet_na_liznuti > 0:
            return info.hodnota == "SEDMA"
        if info.hodnota == "SVRSEK":
            return True
        return info.barva == self.aktivni_barva or info.hodnota == self.aktivni_hodnota

    def get_viditelne_prvky(self):
        return [UIPrvek.ODHAZOVACI_BALICEK, UIPrvek.DOBIRACI_BALICEK]

    def get_vychozi_zadni_obrazek(self):
        return "marias/zezadu"

    def vytvor_bota(self, hra, hrac):
        return PrsiBot(self)

    def _ukoncit_hru(self, hra, zbyvajici):
        if self.hra_skoncila:
            return
        self.hra_skoncila = True
        vysledky = [[h] for h in self.poradi_vyher]
        if zbyvajici:
            vysledky.append(zbyvajici)
        hra.getKomunikator().posliVysledky(vysledky)
        hra.getKomunikator().posliKonecHry()
        hra.ukoncit()
