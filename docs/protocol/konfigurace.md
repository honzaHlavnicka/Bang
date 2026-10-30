# Konfigurace před hrou

Tento dokument detailně popisuje konfigurační systém pravidel před zahájením hry. Systém umožňuje herním pluginům dynamicky definovat vlastní volitelná pravidla a parametry. Správce hry (administrátor lobby) má možnost tato pravidla interaktivně přizpůsobit, zatímco ostatní připojení hráči vidí aktuální volby v reálném čase bez možnosti úprav.

---

## 1. Architektura a princip fungování

Konfigurační systém propojuje čtyři vrstvy:

```
[ Herní Plugin (Java SDK) ]
          │
          ▼  getKonfiguracniSchema()
     [ Server ]
          │
          ├─────────────────────────┬─────────────────────────┐
          │ konfiguraceSchema       │ zmenaKonfigurace        │ zmenaKonfigurace (broadcast)
          ▼                         ▼                         ▼
   [ Klient (Admin) ]       [ Klient (Admin) ]       [ Klient (Hráč) ]
   (interaktivní formulář)  (odešle novou volbu)     (disabled náhled v reálném čase)
```

1. **Plugin** vrací přes rozhraní `HerniPravidla.getKonfiguracniSchema()` definici schématu konfiguračních položek a jejich výchozí hodnoty.
2. **Server** po vytvoření hry inicializuje `HerniKonfigurace` s těmito výchozími hodnotami a při připojení každého hráče do lobby odešle zprávu `konfiguraceSchema:<json>`.
3. **Administrátor hry** (zakladatel lobby) vidí aktivní formulářové prvky. Kdykoliv některý prvek změní, klient odešle serveru zprávu `zmenaKonfigurace:{"klic":"...","hodnota":...}`.
4. **Server** změnu zvaliduje proti schématu, uloží do konfigurace hry, aplikuje ji do pravidel (`aplikujKonfiguraci`) a rozesílá zprávu `zmenaKonfigurace:<json>` všem hráčům v místnosti.
5. **Ostatní hráči** mají ovládací prvky zobrazené jako `disabled` (pouze pro čtení), ale díky příchozím zprávám vidí každou změnu administrátora živě v reálném čase.
6. **Při spuštění hry** (`zahajeniHry`) server uzamkne možnost dalších změn a pravidla hry běží s finálně nastavenou konfigurací.

---

## 2. Podporované typy položek

Systém podporuje 5 typů položek definovaných výčtem `TypKonfiguracnihoPole`:

| Typ | Popis | Datový typ hodnoty | Reprezentace v UI |
|---|---|---|---|
| `BOOLEAN` | Dvoustavový přepínač (ano/ne) | `boolean` | Checkbox / switch |
| `SELECT` | Výběr jedné možnosti ze seznamu | `string` | Rozbalovací nabídka (select) |
| `NUMBER` | Číselná hodnota s rozsahem a krokem | `number` | Posuvník (slider) s číselnou visačkou a jednotkou |
| `MULTI_SELECT` | Výběr více možností | `string[]` | Skupina checkboxů / multi-select |
| `TEXT` | Volný textový řetězec | `string` | Textové pole (input) |

---

## 3. Síťový protokol

### 3.1 Zpráva `konfiguraceSchema:<json>` (Server → Klient)

Odesílá se automaticky při vytvoření hry a při připojení hráče do místnosti (v rámci `nactiHru`).

#### Formát JSON schématu:
```json
{
  "sekce": [
    {
      "id": "pravidla",
      "nazev": "Pravidla hry",
      "polozky": [
        {
          "id": "pivoProDva",
          "typ": "BOOLEAN",
          "nazev": "Pivo pro 2 hráče",
          "popis": "Léčení pivem funguje i v závěrečném duelu posledních dvou hráčů.",
          "vychoziHodnota": false,
          "aktualniHodnota": false
        },
        {
          "id": "limitKaret",
          "typ": "SELECT",
          "nazev": "Limit karet v ruce",
          "popis": "Maximální povolený počet karet na konci tahu.",
          "vychoziHodnota": "AKTUALNI_ZIVOTY",
          "aktualniHodnota": "AKTUALNI_ZIVOTY",
          "moznosti": [
            { "hodnota": "AKTUALNI_ZIVOTY", "nazev": "Podle aktuálních životů (standard)" },
            { "hodnota": "MAX_ZIVOTY", "nazev": "Podle maximálních životů" },
            { "hodnota": "BEZ_LIMITU", "nazev": "Bez limitu karet" }
          ]
        },
        {
          "id": "odpocetTahu",
          "typ": "NUMBER",
          "nazev": "Časový limit tahu",
          "popis": "Maximální doba trvání jednoho tahu v sekundách.",
          "vychoziHodnota": 30,
          "aktualniHodnota": 30,
          "min": 10.0,
          "max": 120.0,
          "krok": 5.0,
          "jednotka": "s"
        }
      ]
    }
  ]
}
```

### 3.2 Zpráva `zmenaKonfigurace:<json>` (Klient → Server)

Odesílá administrátor při změně kterékoliv položky.

#### Formát payloadu:
```json
{
  "klic": "pivoProDva",
  "hodnota": true
}
```

#### Validace a zabezpečení na serveru:
- **Kontrola role:** Pokud zprávu pošle jiný hráč než administrátor hry, server požadavek zamítne chybou `{"error":"$error.nejsi_admin_hry","kod":17,"skupina":1}`.
- **Kontrola stavu hry:** Pokud již byla hra zahájena, server pokus o změnu zamítne chybou `{"error":"$error.hra_uz_zahajena","kod":20,"skupina":1}`.
- **Validace hodnoty:** Server ověří platnost hodnoty proti pravidlům položky (`KonfiguracniPolozka.validuj(...)`), např. zda je číslo v povolených mezích `min`–`max` nebo zda je hodnota `SELECT` jednou z povolených možností.

### 3.3 Zpráva `zmenaKonfigurace:<json>` (Server → Všichni Klienti)

Pokud je změna validní a přijata, server rozešle aktualizovaný klíč a hodnotu všem připojeným klientům v místnosti:

```
zmenaKonfigurace:{"klic":"pivoProDva","hodnota":true}
```

Klienti si okamžitě aktualizují lokální stav `gameConfigValues[klic] = hodnota`.

---

## 4. Implementace v pluginu (Java Plugin SDK)

Každý herní plugin může přepsat dvě metody rozhraní `HerniPravidla`:

### 4.1 Definice schématu v `HerniPravidla`

```java
package cz.honzaa.bang.pluginy.mojehry;

import cz.honzaa.bang.sdk.HerniPravidla;
import cz.honzaa.bang.sdk.konfigurace.*;

public class PravidlaMojeHry implements HerniPravidla {

    private boolean pivoProDva = false;
    private String limitKaret = "AKTUALNI_ZIVOTY";

    @Override
    public KonfiguracniSchema getKonfiguracniSchema() {
        KonfiguracniSchema schema = new KonfiguracniSchema();
        KonfiguracniSekce sekce = new KonfiguracniSekce("pravidla", "Pravidla hry");

        // 1. Přepínač (Boolean)
        sekce.polozka(
            KonfiguracniPolozka.bool("pivoProDva", "Pivo pro 2 hráče")
                .popis("Léčení pivem funguje i v závěrečném duelu.")
                .vychozi(this.pivoProDva)
        );

        // 2. Výběr z možností (Select)
        sekce.polozka(
            KonfiguracniPolozka.vyber("limitKaret", "Limit karet v ruce")
                .popis("Maximální povolený počet karet na konci tahu.")
                .moznost("AKTUALNI_ZIVOTY", "Podle aktuálních životů")
                .moznost("MAX_ZIVOTY", "Podle maximálních životů")
                .moznost("BEZ_LIMITU", "Bez limitu karet")
                .vychozi(this.limitKaret)
        );

        // 3. Číslo s rozsahem (Number slider)
        sekce.polozka(
            KonfiguracniPolozka.cislo("odpocetTahu", "Časový limit tahu")
                .popis("Maximální délka tahu hráče.")
                .rozsah(10, 120, 5)
                .jednotka("s")
                .vychozi(30)
        );

        schema.pridejSekci(sekce);
        return schema;
    }

    @Override
    public void aplikujKonfiguraci(HerniKonfigurace config) {
        if (config == null) return;
        this.pivoProDva = config.getBoolean("pivoProDva", this.pivoProDva);
        this.limitKaret = config.getString("limitKaret", this.limitKaret);
    }
}
```

### 4.2 Fluent Builder metody `KonfiguracniPolozka`

- `KonfiguracniPolozka.bool(id, nazev)`: vytvoří položku typu `BOOLEAN` s výchozí hodnotou `false`.
- `KonfiguracniPolozka.vyber(id, nazev)`: vytvoří položku typu `SELECT`.
- `KonfiguracniPolozka.cislo(id, nazev)`: vytvoří položku typu `NUMBER`.
- `KonfiguracniPolozka.text(id, nazev)`: vytvoří položku typu `TEXT`.
- `KonfiguracniPolozka.viceVyber(id, nazev)`: vytvoří položku typu `MULTI_SELECT`.
- `.popis(String)`: doplňující vysvětlující text zobrazený pod názvem položky.
- `.vychozi(Object)`: nastaví výchozí hodnotu.
- `.moznost(hodnota, nazev)`: přidá povolenou možnost pro `SELECT` a `MULTI_SELECT`.
- `.rozsah(double min, double max, double krok)`: nastaví limity pro `NUMBER`.
- `.jednotka(String)`: popisek jednotky (např. `"s"`, `"karet"`, `"životů"`).

---

## 5. Implementace na frontendu (React)

### 5.1 Datové typy v `GameContext.ts`

```typescript
export type ConfigValue = string | number | boolean | string[];

export type ConfigOption = {
    hodnota: string;
    nazev: string;
};

export type GameConfigItem = {
    id: string;
    typ: "BOOLEAN" | "SELECT" | "NUMBER" | "MULTI_SELECT" | "TEXT";
    nazev: string;
    popis?: string;
    vychoziHodnota?: ConfigValue;
    aktualniHodnota?: ConfigValue;
    moznosti?: ConfigOption[];
    min?: number;
    max?: number;
    krok?: number;
    jednotka?: string;
};

export type GameConfigSection = {
    id: string;
    nazev: string;
    polozky: GameConfigItem[];
};

export type GameConfigSchema = {
    sekce: GameConfigSection[];
};
```

### 5.2 Komponenta `GameConfigSettings.tsx`
- Vykresluje se v čekací místnosti lobby (`BeforeGameWaiting.tsx`).
- Pokud plugin žádné schéma nedefinuje (`gameConfigSchema == null`), komponenta se automaticky nevykresluje (vrací `null`).
- Pokud je hráč **administrátor** (`gameState.isAdmin === true`), ovládací prvky jsou povolené a změny volají `setGameConfigValue(key, value)`, což odešle zprávu `zmenaKonfigurace` na server.
- Pokud hráč **není administrátor**, ovládací prvky mají atribut `disabled`, zobrazuje se štítek *„Pouze pro čtení“* a vysvětlující text *„Pravidla může měnit pouze správce hry.“*.
- Podporuje lokalizaci textů i dark mode design.
