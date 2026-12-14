# Vývoj Python pluginů

Tento návod vás provede tvorbou vlastního herního pluginu v jazyce **Python** (běžícím v izolovaném GraalPy sandboxu přímo na serveru).

Python pluginy podporují přirozený idiomatický zápis: **třídy i slovníky (`dict`)**, **`snake_case` i `camelCase`**, nativní iteraci nad Java kolekcemi (`for h in hra.getHraci():`, `len(...)`, `[0]`) i běžné bezpečné moduly standardní knihovny (`random`, `math`, `json`, `collections`, `itertools`, ...).

---

## I. Struktura pluginu

Vytvořte podsložku v adresáři `pluginy/` (např. `pluginy/moje-hra-py/`):

1. **`plugin.json`** – metadata pluginu.
2. **`main.py`** – hlavní Python skript (výchozí soubor, pokud v `plugin.json` neuvedete `spousteciSoubor`).
3. *(Volitelně)* **`locales/cs.json`**, **`locales/en.json`** – soubory s překlady.

### Ukázka `plugin.json`
```json
{
  "nazev": "Prší Python",
  "popis": "Tradiční česká karetní hra Prší napsaná v Pythonu.",
  "autor": "Vývojář",
  "verze": "1.0.0",
  "jazyk": "python",
  "spousteciSoubor": "main.py"
}
```
> Pole `"jazyk"` přijímá `"python"` i zkratku `"py"`.

---

## II. Definice pravidel (`PravidlaPluginu`)

V globálním prostoru `main.py` nadefinujte **třídu `PravidlaPluginu`** (engine z ní pro každou hru automaticky vytvoří instanci) nebo přímo instanci / slovník pojmenovaný `PravidlaPluginu` či `pravidla_pluginu`.

Metody můžete psát v Pythonovském **`snake_case`** (např. `get_karty_do_balicku`, `po_spusteni_hry`, `muze_zahrat`, `hrac_chce_liznout`) i v SDK `camelCase`.

```python
import random

class PrsiKarta:
    def __init__(self, barva, hodnota, pravidla):
        self.barva = barva
        self.hodnota = hodnota
        self.pravidla = pravidla
        self.jmeno = f"marias/{hodnota.lower()}_{barva.lower()}"
        self.obrazek = self.jmeno

    def odehrat(self, hra, kym):
        return self.pravidla.zahraj_kartu(hra, kym, self)


class PravidlaPluginu:
    podporuje_boty = True

    def __init__(self):
        self.aktivni_barva = None
        self.aktivni_hodnota = None
        self.pocet_karet = 4

    def get_konfiguracni_schema(self):
        return {
            "sekce": [{
                "id": "pravidla",
                "nazev": "Pravidla",
                "polozky": [
                    {
                        "id": "POCET_KARET",
                        "typ": "NUMBER",
                        "nazev": "Počet karet na začátku",
                        "vychozi": 4,
                        "min": 2,
                        "max": 8,
                        "krok": 1
                    }
                ]
            }]
        }

    def aplikuj_konfiguraci(self, hra, config):
        self.pocet_karet = config.getInt("POCET_KARET", 4)

    def get_karty_do_balicku(self):
        karty = []
        for barva in ["cervene", "zelene", "kule", "zalud"]:
            for hodnota in ["sedma", "osma", "devitka", "desitka", "spodek", "svrsek", "kral", "eso"]:
                karty.append(PrsiKarta(barva, hodnota, self))
        return karty

    def pripravit_hrace(self, hra, hrac):
        for _ in range(self.pocet_karet):
            hrac.lizni()

    def po_spusteni_hry(self, hra):
        karta = hra.otocVrchniKartu()
        if karta is not None:
            info = nastroje.data(karta)
            self.aktivni_barva = info.barva
            self.aktivni_hodnota = info.hodnota

    def muze_zahrat(self, hra, co, kdo):
        info = nastroje.data(co)
        return info.barva == self.aktivni_barva or info.hodnota == self.aktivni_hodnota

    def get_viditelne_prvky(self):
        return [UIPrvek.ODHAZOVACI_BALICEK, UIPrvek.DOBIRACI_BALICEK]

    def get_vychozi_zadni_obrazek(self):
        return "marias/zezadu"
```

---

## III. Karty, postavy, efekty a vlastní data

### Třídy i slovníky (`dict`)
Karty, postavy i efekty lze psát jako **Python třídy** i jako jednoduché **slovníky (`dict`)**:

```python
# Karta jako dict (vyložitelná karta s efektem)
barel = {
    "jmeno": "Barel",
    "obrazek": "barel",
    "vylozit": lambda pred_koho, kym: True,
    "bonus_odstupu": 1,
    "na_zacatek_tahu": lambda hra, hrac: hra.getKomunikator().posliStavovouZpravu("Barel chrání!")
}
```

### Čtení vlastních atributů z `Karta` (`nastroje.data`)
Když od enginu dostanete Java kartu (`co` v `muze_zahrat`, položku z `hrac.getKarty()`, atd.), původní Python objekt/dict získáte pomocí `nastroje.data(co)`:
```python
for karta in hrac.getKarty():
    py_karta = nastroje.data(karta)
    if py_karta.hodnota == "sedma":
        ...
```

### Vlastní chyba při zamítnutí karty
```python
def odehrat(self, hra, kym):
    if not self.muze_hrat():
        nastroje.nejde_zahrat(Chyba.KARTA_NEJDE_ZAHRAT, "Tuto kartu teď nelze zahrát!")
    return True
```

---

## IV. Dialogy s hráči

Dialogové metody vracejí bezpečný `PolyglotSlib`. Použijte `.then_accept(callback)` (nebo `.then_apply(mapper)`):

```python
def vyber_barvu(hra, kym):
    moznosti = ["Kule", "Zelené", "Červené", "Žaludy"]

    def po_odpovedi(odpoved):
        index = int(odpoved) if odpoved.isdigit() else 0
        hra.getKomunikator().posliStavovouZpravu(f"{kym.getJmeno()} vybral {moznosti[index]}")
        hra.getSpravceTahu().dalsiHracSUpozornenim()

    hra.getKomunikator().pozadejOVyberMoznosti(
        kym, moznosti, "Vyber barvu", False
    ).then_accept(po_odpovedi)
```

---

## V. Vlastní AI bot v Pythonu

```python
class PrsiBot:
    cas_mezi_tahy = 350

    def __init__(self, pravidla):
        self.pravidla = pravidla

    def na_tahu(self, hra, ja):
        for karta in ja.getKarty():
            if self.pravidla.muze_zahrat(hra, karta, ja):
                ja.odehranaKarta(str(karta.getId()))
                return
        ja.lizniKontrolovane()

    def pozadavek_na_moznosti(self, hra, ja, moznosti, nadpis):
        # Stačí vrátit index jako int nebo str
        return 0
```
A v `PravidlaPluginu`:
```python
class PravidlaPluginu:
    podporuje_boty = True

    def vytvor_bota(self, hra, hrac):
        return PrsiBot(self)
```

---

## VI. Globální objekty a typové stuby pro IDE

V každém Python pluginu jsou automaticky dostupné:
* **`nastroje`** (i alias **`Nastroje`**):
  * `vytvor_efekt(obj)`, `vytvor_roli(nazev)`, `vytvor_postavu(obj)`, `vytvor_kartu(obj)`
  * `vytvor_moznost_kola_stesti(nazev, barva, id, velikost)`
  * `vytvor_konfiguraci(schema_dict)`, `vytvor_vychoziho_bota()`
  * `data(obj)` / `rozbal(obj)`
  * `je_hratelna(karta)`, `je_vylozitelna(karta)`
  * `lokalizuj(klic, {"param": hodnota})`
  * `nejde_zahrat(zprava)` / `nejde_zahrat(Chyba.X, zprava)`
  * `naplanuj(ms, callback)` / `zrus_plan(plan_id)`
  * `log(zprava)` (funguje i běžné `print(...)`)
* **`Chyba`** (`Chyba.KARTA_NEJDE_ZAHRAT` i `Chyba["KARTA_NEJDE_ZAHRAT"]`)
* **`UIPrvek`** (`UIPrvek.ZIVOTY`, `UIPrvek.ODHAZOVACI_BALICEK`, ...)
* **`TypKonfiguracnihoPole`** (`BOOLEAN`, `SELECT`, `NUMBER`, `MULTI_SELECT`, `TEXT`)
* **`ZastupnaKarta`** (`ZastupnaKarta.nahodna`, `ZastupnaKarta.zivot`, `ZastupnaKarta.smrt`)

Pro plné našeptávání v PyCharm / VS Code použijte připravený typový stub:
* **[bang_sdk.pyi](../types/bang_sdk.pyi)**  
  *(generováno automaticky ze SDK: `mvn -pl plugin-sdk,plugin-js -am process-classes -Pgenerate-types`; synchronizaci hlídá `PolyglotIntegrityTest`)*

---

## VII. Bezpečnost a omezení sandboxu

* **Žádný přístup mimo hru:** `open()`, `os.listdir()`, `os.system()`, `subprocess`, `socket`, `threading`, `ctypes`, `java.type()` i `polyglot.eval()` jsou zablokovány. `os.environ` je vždy prázdný (`{}`).
* **Povolená čistá Python stdlib:** `math`, `random`, `json`, `collections`, `itertools`, `functools`, `re`, `dataclasses`, `enum` apod. fungují normálně.
* **Ochrana proti zacyklení:** každé volání má vlastní limit počtu operací a časový limit; při ukončení hry (`hra.ukoncit()`) se Python kontext uvolní z paměti.

> [!WARNING]
> **Provozovatelé serveru:** GraalPy / GraalVM Community Edition neumí omezit maximální alokovanou paměť (RAM) pro jednotlivý skriptový kontext. Před povolením veřejného nahrávání cizích pluginů je potřeba dořešit paměťovou izolaci (např. spouštění v odděleném procesu/kontejneru nebo Oracle GraalVM `MaxHeapMemory`).
