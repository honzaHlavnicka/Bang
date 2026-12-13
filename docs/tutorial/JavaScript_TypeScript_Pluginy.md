# Vývoj JavaScript a TypeScript pluginů

Tento návod vás provede procesem tvorby vlastního pluginu pro herní engine v **JavaScriptu** nebo **TypeScriptu**.

Engine využívá GraalVM Polyglot v přísném sandboxu – bez přístupu k disku, síti, procesům, vláknům, proměnným prostředí ani Java classloaderu – takže lze bezpečně spouštět i nedůvěryhodné pluginy třetích stran.

---

## I. Struktura pluginu

Každý JavaScriptový plugin musí být umístěn ve své vlastní podsložce v adresáři `pluginy/` (např. `pluginy/moje-hra-js/`) a musí obsahovat minimálně dva soubory:

1. **`plugin.json`** – Soubor s metadaty pluginu (max. 64 KB).
2. **Hlavní skript** (např. `main.js` nebo zkompilovaný `dist/main.js`, max. 1 MB) – musí ležet uvnitř složky pluginu.
3. *(Volitelně)* **`locales/cs.json`**, **`locales/en.json`** – překlady pro lokalizační klíče začínající znakem `$`.

### Ukázka `plugin.json`
```json
{
  "nazev": "Prší JS",
  "popis": "Tradiční česká karetní hra Prší implementovaná v JavaScriptu.",
  "autor": "Vývojář",
  "verze": "1.0.0",
  "jazyk": "js",
  "spousteciSoubor": "main.js"
}
```

* **`nazev`**: Název hry zobrazený v nabídce.
* **`jazyk`**: `"js"` (případně `"javascript"`).
* **`spousteciSoubor`**: Relativní cesta k hlavnímu JS souboru uvnitř složky pluginu (výchozí `"main.js"`).

---

## II. Hlavní objekt `PravidlaPluginu`

Hlavní skript definuje v globálním prostoru objekt (nebo třídu) jménem **`PravidlaPluginu`**. Funguje jako adaptér na rozhraní `HerniPravidla` v Javě.

### Přirozená práce s kolekcemi
Java seznamy (`hra.getHraci()`, `hrac.getKarty()`, ...) podporují přirozený JavaScript:
```javascript
for (const hrac of hra.getHraci()) {
    const pocet = hrac.getKarty().length;
    const prvniKarta = hrac.getKarty()[0];
}
```

### Základní životní cyklus v JS
```javascript
const PravidlaPluginu = {
    // Volitelná předherní konfigurace pro admina v lobby
    getKonfiguracniSchema() {
        return {
            sekce: [{
                id: "pravidla",
                nazev: "Pravidla",
                polozky: [
                    { id: "POCET_KARET", typ: "NUMBER", nazev: "Počet karet", vychozi: 4, min: 2, max: 8, krok: 1 },
                    { id: "CERVENA_ZA_CTYRI", typ: "BOOLEAN", nazev: "Červená sedma za 4", vychozi: true }
                ]
            }]
        };
    },

    aplikujKonfiguraci(hra, config) {
        pocetKaret = config.getInt("POCET_KARET", 4);
        cervenaZaCtyri = config.getBoolean("CERVENA_ZA_CTYRI", true);
    },

    // Vrátí pole karet, které se zamíchají do balíčku (dostává parametr hra)
    getKartyDoBalicku(hra) {
        return [
            vytvorKartu("CERVENE", "ESO"),
            vytvorKartu("ZELENE", "SEDMA")
        ];
    },

    pripravitHrace(hra, hrac) {
        for (let i = 0; i < pocetKaret; i++) {
            hrac.lizni();
        }
    },

    poSpusteniHry(hra) {
        hra.otocVrchniKartu();
    },

    poOdehrani(hra, kym) {
        hra.getSpravceTahu().dalsiHracSUpozornenim();
    },

    hracChceLiznout(hra, hrac) {
        if (hrac.jeNaTahu()) {
            hrac.lizni();
            hra.getSpravceTahu().dalsiHracSUpozornenim();
            return true;
        }
        return false;
    },

    // Viditelné prvky UI (lze použít globální UIPrvek i řetězce)
    getViditelnePrvky() {
        return [UIPrvek.ODHAZOVACI_BALICEK, UIPrvek.DOBIRACI_BALICEK];
    }
};
```

---

## III. Karty, vlastní data a chyby zahrání

Karta v JS je běžný objekt. Engine typ karty pozná podle přítomnosti metod:
* **Hratelná karta** – má metodu `odehrat(hra, kym, karta)`
* **Vyložitelná karta** – má metodu `vylozit(predKoho, kym, hra)` a volitelně metody rozhraní `Efekt` (`getBonusDosahu`, `naZacatekTahu`, ...)
* **Hybridní karta** – má obojí

Jméno a obrázek lze definovat metodami (`getJmeno()`, `getObrazek()`) nebo přímo vlastnostmi (`jmeno`, `obrazek`).

### Přístup k vlastním vlastnostem karty (`Nastroje.data`)
Když vám engine předá kartu zpět (např. v `muzeZahrat(hra, co, kdo)` nebo `hra.otocVrchniKartu()`), dostanete Java objekt `Karta`. K původnímu JS objektu s vašimi vlastnostmi (`barva`, `hodnota`, ...) se dostanete přímo přes `Nastroje.data(karta)` nebo `karta.getData()`:

```javascript
muzeZahrat(hra, co, kdo) {
    const info = Nastroje.data(co);
    if (!info) return false;
    return info.barva === aktivniBarva || info.hodnota === aktivniHodnota;
}
```

### Vlastní chybová hláška při zamítnutí karty (`Nastroje.nejdeZahrat`)
Místo obyčejného `return false` můžete hráči poslat přesný důvod (nebo překladový klíč):
```javascript
odehrat(hra, kym) {
    if (pocetNaLiznuti > 0 && this.hodnota !== "SEDMA") {
        Nastroje.nejdeZahrat(Chyba.KARTA_NEJDE_ZAHRAT, "Na sedmu musíš hrát jedině sedmu!");
    }
    return true;
}
```

---

## IV. Asynchronní dialogy (`thenAccept` i `async`/`await`)

Všechny dialogové metody na komunikátoru (`pozadejOVyberMoznosti`, `pozadejOKarty`, `pozadejOHrace`, `pozadejOText`) vracejí bezpečný `PolyglotSlib`, který podporuje jak `.thenAccept(...)`, tak nativní JS `async`/`await`:

```javascript
// Styl 1: callback
hra.getKomunikator()
    .pozadejOVyberMoznosti(kym, ["Kule", "Zelené", "Červené", "Žaludy"], "Vyber barvu", false)
    .thenAccept((odpoved) => {
        aktivniBarva = odpoved;
        hra.getSpravceTahu().dalsiHracSUpozornenim();
    });

// Styl 2: async / await (ideální pro řetězení více dialogů)
async function zahrajCatBalou(hra, kym) {
    const cilId = await hra.getKomunikator().pozadejOHrace(kym, hra.getHrajiciHraci(), "Vyber cíl", 1, 1, true);
    const cil = hra.getHrac(parseInt(cilId, 10));
    if (!cil) return;
    const kartaId = await hra.getKomunikator().pozadejOKarty(kym, cil.getKarty(), "Vyber kartu", 1, 1, false);
    // ...
}
```

---

## V. AI Boti v JavaScriptu

Pro podporu botů nastavte `podporujeBoty: true` a implementujte `vytvorBota(hra, hrac)` (pokud `vytvorBota` vynecháte, použije se výchozí bot enginu):

```javascript
podporujeBoty: true,

vytvorBota(hra, hrac) {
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
        pozadavekNaMoznosti(hra, ja, moznosti, nadpis) {
            // Můžete vrátit přímo číslo nebo řetězec s indexem
            return 0;
        }
    };
}
```

---

## VI. Globální objekty a `Nastroje`

Každý skript má v globálním prostoru k dispozici:
* **`Nastroje`**:
  * `vytvorEfekt(obj)`, `vytvorRoli(nazev)`, `vytvorPostavu(obj)`, `vytvorKartu(obj)`
  * `vytvorMoznostKolaStesti(nazev, barva, id, velikost)`
  * `vytvorKonfiguraci(schemaObj)`, `vytvorVychozihoBota()`
  * `data(kartaNeboPostavaNeboEfekt)` / `rozbal(...)` – přístup k původnímu JS objektu
  * `jeHratelna(karta)`, `jeVylozitelna(karta)`
  * `lokalizuj(klic, { param: hodnota })` – bezpečné sestavení lokalizačního řetězce
  * `nejdeZahrat(zprava)` / `nejdeZahrat(Chyba.X, zprava)`
  * `naplanuj(ms, () => ...)` / `zrusPlan(id)` – bezpečný časovač (max. 30 s, ruší se při ukončení hry)
  * `log(zprava)` (stejně jako `console.log(...)`)
* **`Chyba`** – enum chyb (`Chyba.KARTA_NEJDE_ZAHRAT`, `Chyba.NEJSI_NA_TAHU`, ...)
* **`UIPrvek`** – enum UI prvků (`UIPrvek.ZIVOTY`, `UIPrvek.ODHAZOVACI_BALICEK`, ...)
* **`TypKonfiguracnihoPole`** – `BOOLEAN`, `SELECT`, `NUMBER`, `MULTI_SELECT`, `TEXT`
* **`ZastupnaKarta`** – `ZastupnaKarta.nahodna`, `ZastupnaKarta.zivot`, `ZastupnaKarta.smrt`

---

## VII. Vývoj v TypeScriptu

Pro našeptávání (IntelliSense) a kontrolu typů doporučujeme TypeScript a typové definice:
* **[bang-sdk.d.ts](../types/bang-sdk.d.ts)**  
  *(generováno automaticky ze SDK: `mvn -pl plugin-sdk,plugin-js -am process-classes -Pgenerate-types`; synchronizaci hlídá `PolyglotIntegrityTest`)*

### `tsconfig.json`
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "None",
    "strict": true,
    "skipLibCheck": true,
    "outDir": "./dist"
  },
  "include": ["src/**/*", "types/**/*"]
}
```

> [!IMPORTANT]
> GraalVM sandbox spouští skript v globálním režimu bez přístupu k souborovému systému, proto nastavte `"module": "None"` (nebo zkompilujte bundlerem do jednoho souboru `dist/main.js`).

### Kompilace
```bash
npm install --save-dev typescript
npx tsc
```
V `plugin.json` poté uveďte `"spousteciSoubor": "dist/main.js"`.

---

## VIII. Omezení sandboxu (bezpečnost)

Aby server mohl bezpečně spouštět libovolný cizí plugin:
* Skript nemá přístup k souborům, síti, procesům, vláknům, proměnným prostředí ani k `Java.type` / `getClass()`.
* Každé volání má vlastní limit počtu operací (resetuje se před každým tahem/událostí) i časový limit – nekonečné smyčky jsou okamžitě přerušeny a škodlivý kontext odstaven.
* Výstup `console.log` a velikost síťových zpráv jsou omezeny proti zahlcení serveru.
* Při ukončení hry (`hra.ukoncit()`) se sandbox i všechny naplánované časovače automaticky uvolní.

> [!WARNING]
> **Provozovatelé serveru:** GraalVM Community Edition neumí omezit maximální alokovanou paměť (RAM) pro jednotlivý skriptový kontext. Před povolením veřejného nahrávání cizích pluginů je potřeba dořešit paměťovou izolaci (např. spouštění v odděleném procesu/kontejneru nebo Oracle GraalVM `MaxHeapMemory`).
