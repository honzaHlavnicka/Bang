/**
 * TypeScript typové definice pro Bang SDK.
 * Tento soubor lze použít pro vývoj JavaScript a TypeScript pluginů
 * pro deskoherní engine (GraalVM Polyglot sandbox).
 */

/**
 * Chyba ve hře a její kódy.
 */
interface ChybaHodnota {
    name(): string;
    getZprava(): string;
    getKod(): number;
    getSkupina(): number;
}

interface ChybaEnum {
    readonly NEPRIPOJEN_KE_HRE: ChybaHodnota;
    readonly KARTA_NEEXISTUJE: ChybaHodnota;
    readonly KARTA_NENI_HRATELNA: ChybaHodnota;
    readonly KARTA_NEJDE_ZAHRAT: ChybaHodnota;
    readonly HRA_NEEXISTUJE: ChybaHodnota;
    readonly POSTAVA_NENI_NA_VYBER: ChybaHodnota;
    readonly NEJSI_NA_TAHU: ChybaHodnota;
    readonly NEMUZES_UKONCIT_TAH: ChybaHodnota;
    readonly KARTA_NEJDE_SPALIT: ChybaHodnota;
    readonly NENI_VYLOZITELNA: ChybaHodnota;
    readonly KARTU_NEJDE_VYLOZIT: ChybaHodnota;
    readonly CHYBA_PROTOKOLU: ChybaHodnota;
    readonly NEJDE_SI_LIZNOUT: ChybaHodnota;
    readonly SPATNE_HESLO: ChybaHodnota;
    readonly UZ_PRIPOJEN: ChybaHodnota;
    readonly DOSLI_KARTY_V_BALICKU: ChybaHodnota;
    readonly NEJSI_ADMIN_HRY: ChybaHodnota;
    readonly PLNY_SERVER: ChybaHodnota;
    readonly VYHOZEN_ZE_HRY: ChybaHodnota;
    readonly HRA_UZ_ZAHAJENA: ChybaHodnota;
    readonly HRA_NEPODPORUJE: ChybaHodnota;
    readonly PRIPOJEN_V_JINE_ZALOZCE: ChybaHodnota;
}

/**
 * Prvky UI, které se mohou zobrazit nebo skrýt.
 */
interface UIPrvekHodnota {
    name(): string;
}

type UIPrvekNazev =
    | "ZIVOTY"
    | "UKONCENI_TAHU"
    | "POSTAVA"
    | "ROLE"
    | "VYLOZENE_KARTY"
    | "ODHAZOVACI_BALICEK"
    | "DOBIRACI_BALICEK"
    | "OHEN";

interface UIPrvekEnum {
    readonly ZIVOTY: UIPrvekHodnota;
    readonly UKONCENI_TAHU: UIPrvekHodnota;
    readonly POSTAVA: UIPrvekHodnota;
    readonly ROLE: UIPrvekHodnota;
    readonly VYLOZENE_KARTY: UIPrvekHodnota;
    readonly ODHAZOVACI_BALICEK: UIPrvekHodnota;
    readonly DOBIRACI_BALICEK: UIPrvekHodnota;
    readonly OHEN: UIPrvekHodnota;
}

/**
 * Podporované typy polí v předherní konfiguraci pravidel.
 */
type TypKonfiguracnihoPoleNazev = "BOOLEAN" | "SELECT" | "NUMBER" | "MULTI_SELECT" | "TEXT";

interface TypKonfiguracnihoPoleEnum {
    readonly BOOLEAN: TypKonfiguracnihoPoleNazev;
    readonly SELECT: TypKonfiguracnihoPoleNazev;
    readonly NUMBER: TypKonfiguracnihoPoleNazev;
    readonly MULTI_SELECT: TypKonfiguracnihoPoleNazev;
    readonly TEXT: TypKonfiguracnihoPoleNazev;
}

/**
 * Bezpečný asynchronní slib (PolyglotSlib) vracený z dialogů enginu.
 * Podporuje jak Java-styl (.thenAccept / .thenApply), tak nativní JS async/await (.then).
 */
interface PolyglotSlib<T> extends PromiseLike<T> {
    thenAccept(callback: (value: T) => void): PolyglotSlib<void>;
    thenApply<U>(callback: (value: T) => U): PolyglotSlib<U>;
    then<TResult1 = T, TResult2 = never>(
        onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | undefined | null,
        onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | undefined | null
    ): PolyglotSlib<TResult1 | TResult2>;
    catchError<TResult = never>(onrejected: (reason: any) => TResult): PolyglotSlib<T | TResult>;
    isDone(): boolean;
}

/**
 * Java List reprezentovaný v JavaScriptu.
 * Díky povolenému allowListAccess a allowIterableAccess podporuje také for..of, .length a [index].
 */
interface JavaList<T> extends Iterable<T> {
    readonly length: number;
    [index: number]: T;
    get(index: number): T;
    size(): number;
    isEmpty(): boolean;
    add(item: T): boolean;
    clear(): void;
    contains(item: T): boolean;
    indexOf(item: T): number;
    remove(index: number): T;
    remove(item: T): boolean;
}

/**
 * Java Stack reprezentovaný v JavaScriptu.
 */
interface JavaStack<T> extends JavaList<T> {
    push(item: T): T;
    pop(): T;
    peek(): T;
}

/**
 * Kontejner hodnot předherní konfigurace zvolených adminem.
 */
interface HerniKonfigurace {
    get(klic: string): any;
    has(klic: string): boolean;
    getBoolean(klic: string, defaultVal: boolean): boolean;
    getString(klic: string, defaultVal: string): string;
    getInt(klic: string, defaultVal: number): number;
    getDouble(klic: string, defaultVal: number): number;
    getKopieHodnot(): Record<string, any>;
    toJSON(): string;
}

interface KonfiguracniMoznostDef {
    hodnota: string;
    nazev?: string;
}

interface KonfiguracniPolozkaDef {
    id: string;
    typ: TypKonfiguracnihoPoleNazev | any;
    nazev: string;
    popis?: string;
    vychozi?: boolean | number | string | string[];
    moznosti?: (string | KonfiguracniMoznostDef)[];
    min?: number;
    max?: number;
    krok?: number;
    jednotka?: string;
}

interface KonfiguracniSekceDef {
    id: string;
    nazev: string;
    polozky: KonfiguracniPolozkaDef[];
}

interface KonfiguracniSchemaDef {
    sekce: KonfiguracniSekceDef[];
}

/**
 * Balíček karet nebo jiných objektů.
 */
interface Balicek<T> {
    zamichej(): void;
    lizni(): T | null;
    lizni(n: number): JavaList<T>;
    nahledni(n: number): JavaList<T>;
    nahledni(): T | null;
    vratNaSpodek(karta: T): void;
    vratNahoru(karta: T): void;
    jePrazdny(): boolean;
    pocet(): number;
    otoc(): void;
}

/**
 * Třída samotné hry (vnitřní logika).
 */
interface Hra {
    getHraci(): JavaList<Hrac>;
    getHrajiciHraci(): JavaList<Hrac>;
    getHrac(id: number): Hrac | null;
    getKomunikator(): KomunikatorHry;
    isZahajena(): boolean;
    isUkoncena(): boolean;
    getHerniPravidla(): any;
    getKonfigurace(): HerniKonfigurace | null;
    setZahajena(zahajena: boolean): void;
    ukoncit(): void;
    getBalicek(): Balicek<Karta>;
    skoncil(kdo: Hrac): void;
    vyhral(kdo: Hrac): void;
    prohodBalicky(): void;
    getSpravceTahu(): SpravceTahu;
    getOdhazovaciBalicek(): Balicek<Karta>;
    otocVrchniKartu(): Karta | null;
}

/**
 * Reprezentace jednoho hráče.
 */
interface Hrac {
    priraditRoliNaZacatkuHry(role: Role): void;
    vyberZPostav(p1: Postava, p2: Postava): void;
    odeberZivot(): boolean;
    pridejZivot(): boolean;
    getZivoty(): number;
    setZivoty(zivoty: number): void;
    getMaximumZivotu(): number;
    getRole(): Role | null;
    getPostava(): Postava | null;
    getKarty(): JavaList<Karta>;
    getId(): number;
    getJmeno(): string;
    setJmeno(jmeno: string): void;
    jeNaTahu(): boolean;
    setMaximumZivotu(maximumZivotu: number): void;
    setPostava(postava: Postava): Postava;
    setRole(role: Role): void;
    getHra(): Hra;
    jeZivy(): boolean;
    isBot(): boolean;
    odehranaKarta(id: string): void;
    spalitKartu(id: string): void;
    vylozitKartu(id: string, idHrace: string): void;
    lizni(): void;
    lizniKontrolovane(): void;
    pridejEfekt(efekt: Efekt): void;
    fyzickaVzdalenostK(komu: Hrac): number;
    vzdalenostK(komu: Hrac): number;
    vzdalenostPod(max: number, iZpetne?: boolean): JavaList<Hrac>;
    konecTahu(): void;
    getVylozeneKarty(): JavaList<Karta>;
    getEfekty(): JavaList<Efekt>;
    toJSON(): string;
    zahajitTah(): void;
    getCelkovyBonusOdstupu(): number;
    getCelkovyBonusDosahu(): number;
    odeberVylozenouKartu(karta: VylozitelnaKarta): void;
    pridejVylozenouKartu(karta: VylozitelnaKarta, kym: Hrac): void;
}

/**
 * Obecná reprezentace karty v enginu.
 */
interface Karta<TData = any> {
    getId(): number;
    toJSON(): string;
    predSpalenim(): void;
    getObrazek(): string;
    getJmeno(): string;
    getZadniObrazek(): string;
    /** Vrátí původní JS objekt karty včetně vlastních vlastností (např. barva, hodnota). */
    getData(): TData;
}

/**
 * Karta, která je hratelná z ruky.
 */
interface HratelnaKarta<TData = any> extends Karta<TData> {
    odehrat(kym: Hrac): boolean;
}

/**
 * Karta, která se vykládá na stůl.
 */
interface VylozitelnaKarta<TData = any> extends Karta<TData> {
    vylozit(predKoho: Hrac, kym: Hrac): boolean;
    getEfekt(): Efekt;
    spalitVylozenou(): void;
}

/**
 * Karta, která má zároveň vlastnosti hratelné i vyložitelné karty.
 */
interface HybridniKarta<TData = any> extends HratelnaKarta<TData>, VylozitelnaKarta<TData> {}

/**
 * Postava s vlastním popisem a životy.
 */
interface Postava<TData = any> {
    getJmeno(): string;
    name(): string;
    getPopis(): string;
    getMaximumZivotu(): number;
    pridaniPostavy(komu: Hrac): void;
    odebraniPostavy(komu: Hrac): void;
    getData(): TData;
}

/**
 * Role hráče.
 */
interface Role {
    name(): string;
}

/**
 * Výřez do kola štěstí.
 */
interface MoznostKolaStesti {
    getName(): string;
    getBarva(): string;
    getId(): number;
    getVelikost(): number;
}

/**
 * Správce tahu hry.
 */
interface SpravceTahu {
    getHrajiciHraci(): JavaList<Hrac>;
    dalsiHrac(): Hrac;
    dalsiHracPodleRole(role: Role): Hrac;
    dalsiHracPodlePodminky(podminka: (hrac: Hrac) => boolean): Hrac;
    dalsiHracSUpozornenim(): void;
    eso(): Hrac;
    setNasobicTahu(kolik: number): void;
    getNaTahu(): Hrac;
    vyraditHrace(koho: Hrac): void;
    vratitHrace(koho: Hrac): void;
    pridatHrace(koho: Hrac): void;
    zmenaSmeru(): void;
}

/**
 * Rozhraní pro komunikaci s klienty.
 */
interface KomunikatorHry {
    posliVsem(co: string): void;
    posliVsem(co: string, komuNe: Hrac): void;
    posli(komu: Hrac, co: string): void;
    posliZmenuPostavy(hrac: Hrac): void;
    posliChybu(komu: Hrac, chyba: ChybaHodnota): void;
    posliChybu(komu: Hrac, chyba: ChybaHodnota, vlastniPopis: string): void;
    posliStavovouZpravu(zprava: string): void;
    posliZmenuPoctuKaret(hrac: Hrac): void;
    posliZmenuPoctuZivotu(hrac: Hrac): void;
    posliZahajeniTahu(hrac: Hrac): void;
    posliZmenuJmena(hrac: Hrac): void;
    posliNovehoHrace(hrac: Hrac): void;
    posliZahajeniHry(): void;
    posliSkonceniHrace(hrac: Hrac): void;
    posliVitezstvi(hrac: Hrac): void;
    posliOdebraniKarty(hrac: Hrac, karta: Karta): void;
    posliSpaleniKarty(hrac: Hrac, karta: Karta): void;
    posliNovouKartu(hrac: Hrac, karta: Karta): void;
    posliSpaleniVylozenéKarty(karta: Karta, odkud: Hrac): void;
    posliVylozeniKarty(hrac: Hrac, predKoho: Hrac, karta: Karta): void;
    posliRychleOznameniVsem(oznameni: string, vyjimka: Hrac | null): void;
    posliRychleOznameni(oznameni: string, komu: Hrac): void;
    posliKonecHry(): void;
    posliVysledky(vysledky: Hrac[][]): void;
    posliVysledkySeznam(vysledky: Hrac[][]): void;
    posliZadniObrazekLizacihoBalicku(obrazek: string): void;
    pozadejOVyberMoznosti(odKoho: Hrac, moznosti: JavaList<string> | string[], nadpis: string, closable: boolean): PolyglotSlib<string>;
    pozadejOKarty(odKoho: Hrac, karty: JavaList<Karta> | Karta[], nadpis: string, min: number, max: number, closable: boolean): PolyglotSlib<string>;
    pozadejOHrace(odKoho: Hrac, hraci: JavaList<Hrac> | Hrac[], nadpis: string, min: number, max: number, closable: boolean): PolyglotSlib<string>;
    pozadejOdpoved(otazka: string, komu: Hrac): PolyglotSlib<string>;
    pozadejOText(odKoho: Hrac, nadpis: string, placeholder: string | null, buttonText: string | null, closable: boolean): PolyglotSlib<string>;
    pridejUIButton(komu: Hrac, buttonId: number, text: string, disabled: boolean, akce: (() => void) | null): number;
    smazatUI(komu: Hrac, uiId: number): void;
    posliVsechnaUITlacitka(komu: Hrac): void;
    posliKoloStesti(vybranaMoznost: number, nadpis: string, moznosti: JavaList<MoznostKolaStesti> | MoznostKolaStesti[]): void;
    getIdHry(): number;
    pocetHracu(): number;
    getAdmin(): Hrac;
    setAdmin(admin: Hrac): void;
}

/**
 * Efekt vyložené karty nebo postavy.
 */
interface Efekt {
    getBonusDosahu?(): number;
    getBonusOdstupu?(): number;
    naZacatekTahu?(hra: Hra, hrac: Hrac): void;
    naKonecTahu?(hra: Hra, hrac: Hrac): void;
    poZtrateZivota?(hra: Hra, hrac: Hrac): void;
    poOdehraniKarty?(hra: Hra, hrac: Hrac, kym: Hrac, karta: Karta): void;
    kdyzNemaKarty?(hra: Hra, hrac: Hrac): void;
    poZabitiKohokoliv?(ja: Hrac, zabity: Hrac): void;
    odebrani?(odKoho: Hrac): void;
    prirazeni?(komu: Hrac): void;
}

/**
 * Struktura JS/TS objektu reprezentujícího kartu.
 * Jméno a obrázek lze definovat jako metody (getJmeno/getObrazek) nebo přímo jako vlastnosti (jmeno/obrazek).
 */
interface JSKarta {
    getJmeno?(): string;
    jmeno?: string;
    getObrazek?(): string;
    obrazek?: string;
    getZadniObrazek?(): string;
    zadniObrazek?: string;
    predSpalenim?(hra?: Hra, karta?: Karta): void;
    /** Hratelná karta: volá se při zahrání z ruky. Třetí parametr je Java wrapper karty. */
    odehrat?(hra: Hra, kym: Hrac, karta?: Karta): boolean;
    /** Vyložitelná karta: volá se při vyložení před hráče. */
    vylozit?(predKoho: Hrac, kym: Hrac, hra?: Hra): boolean;
    spalitVylozenou?(hra?: Hra, karta?: Karta): void;
    // Metody rozhraní Efekt (pro vyložitelné karty)
    getBonusDosahu?(): number;
    bonusDosahu?: number;
    getBonusOdstupu?(): number;
    bonusOdstupu?: number;
    naZacatekTahu?(hra: Hra, hrac: Hrac): void;
    naKonecTahu?(hra: Hra, hrac: Hrac): void;
    poZtrateZivota?(hra: Hra, hrac: Hrac): void;
    poOdehraniKarty?(hra: Hra, hrac: Hrac, kym: Hrac, karta: Karta): void;
    kdyzNemaKarty?(hra: Hra, hrac: Hrac): void;
    poZabitiKohokoliv?(ja: Hrac, zabity: Hrac): void;
    odebrani?(odKoho: Hrac): void;
    prirazeni?(komu: Hrac): void;
    [vlastniKlic: string]: any;
}

/**
 * Struktura JS/TS objektu reprezentujícího postavu.
 */
interface JSPostava {
    getJmeno?(): string;
    jmeno?: string;
    name?: string | (() => string);
    getPopis?(): string;
    popis?: string;
    getMaximumZivotu?(): number;
    maximumZivotu?: number;
    pridaniPostavy?(komu: Hrac): void;
    odebraniPostavy?(komu: Hrac): void;
    [vlastniKlic: string]: any;
}

/**
 * Struktura JS/TS objektu reprezentujícího vlastního AI bota.
 */
interface JSBot {
    naTahu(hra: Hra, ja: Hrac): void;
    pozadavekNaKarty?(hra: Hra, ja: Hrac, karty: JavaList<Karta>, nadpis: string, min: number, max: number): string | number | (string | number)[];
    pozadavekNaHrace?(hra: Hra, ja: Hrac, hraci: JavaList<Hrac>, nadpis: string, min: number, max: number): string | number | (string | number)[];
    pozadavekNaMoznosti?(hra: Hra, ja: Hrac, moznosti: JavaList<string>, nadpis: string): string | number;
    pozadavekNaText?(hra: Hra, ja: Hrac, nadpis: string, placeholder: string | null): string;
    casMeziTahy?: number | (() => number);
    poslanaZprava?(ja: Hrac, obsah: string): void;
}

/**
 * Globální nástroje poskytované sandboxem.
 */
interface NastrojeAPI {
    vytvorEfekt(objektEfektu: Efekt): Efekt;
    vytvorRoli(nazev: string): Role;
    vytvorPostavu(objektPostavy: JSPostava): Postava;
    vytvorKartu(objektKarty: JSKarta): Karta;
    vytvorMoznostKolaStesti(nazev: string, barva: string, id: number, velikost: number): MoznostKolaStesti;
    vytvorKonfiguraci(schemaObjekt: KonfiguracniSchemaDef): any;
    vytvorVychozihoBota(): any;
    /** Rozbalí Java wrapper (Karta/Postava/Efekt) na původní JS objekt s vlastními daty. */
    data<T = any>(obj: Karta<T> | Postava<T> | Efekt | any): T;
    rozbal<T = any>(obj: Karta<T> | Postava<T> | Efekt | any): T;
    jeHratelna(karta: Karta): boolean;
    jeVylozitelna(karta: Karta): boolean;
    zastupnaNahodna(): Karta;
    zastupnaZivot(): Karta;
    zastupnaSmrt(): Karta;
    lokalizuj(klic: string, parametry?: Record<string, string | number | boolean | null>): string;
    /** Vyhodí NejdeZahratException s vlastní chybovou zprávou / lokalizačním klíčem. */
    nejdeZahrat(zprava: string): never;
    nejdeZahrat(chyba: ChybaHodnota, zprava: string): never;
    /** Bezpečně naplánuje opožděnou akci (max 30 s, max 16 aktivních na hru, ruší se při konci hry). */
    naplanuj(zpozdeniMs: number, akce: () => void): number;
    zrusPlan(id: number): boolean;
    log(zprava: string): void;
}

interface ZastupnaKartaEnum {
    readonly nahodna: Karta;
    readonly zivot: Karta;
    readonly smrt: Karta;
    readonly NAHODNA: Karta;
    readonly ZIVOT: Karta;
    readonly SMRT: Karta;
}

/**
 * Hlavní objekt pravidel, který musí JS/TS plugin nadefinovat v globálním prostoru jako `PravidlaPluginu`.
 */
interface PravidlaPluginu {
    getKartyDoBalicku?(hra: Hra): JSKarta[];
    pripravBalicek?(hra: Hra, balicek: Balicek<Karta>): void;
    pripravitHrace(hra: Hra, hrac: Hrac): void;
    poSpusteniHry(hra: Hra): void;
    poOdehrani(hra: Hra, kym: Hrac): void;
    dosliZivoty?(hra: Hra, komu: Hrac): void;
    hracChceUkoncitTah?(hra: Hra, kdo: Hrac): boolean;
    hracChceLiznout?(hra: Hra, kdo: Hrac): boolean;
    getPostavy?(hra: Hra): JSPostava[];
    pripravBalicekPostav?(hra: Hra, balicekPostav: JavaStack<Postava>): void;
    zacalTah?(hra: Hra, komu: Hrac): void;
    skoncilTah?(hra: Hra, komu: Hrac): void;
    muzeSpalit?(hra: Hra, co: Karta): boolean;
    getViditelnePrvky?(hra: Hra): (UIPrvekHodnota | UIPrvekNazev)[];
    muzeZahrat?(hra: Hra, co: Karta, kdo: Hrac): boolean;
    getVychoziZadniObrazek?(hra: Hra): string;
    muzeVylozit?(hra: Hra, kdo: Hrac, co: VylozitelnaKarta): boolean;
    spustitPrvniTah?(hra: Hra, spravceTahu: SpravceTahu): void;
    uiButtonClicked?(hra: Hra, hrac: Hrac, uiId: number): void;
    podporujeBoty?: boolean | ((hra: Hra) => boolean);
    vytvorBota?(hra: Hra, hrac: Hrac): JSBot | any;
    getKonfiguracniSchema?(hra: Hra): KonfiguracniSchemaDef | null;
    aplikujKonfiguraci?(hra: Hra, konfigurace: HerniKonfigurace): void;
}

declare global {
    const Nastroje: NastrojeAPI;
    const Chyba: ChybaEnum;
    const UIPrvek: UIPrvekEnum;
    const TypKonfiguracnihoPole: TypKonfiguracnihoPoleEnum;
    const ZastupnaKarta: ZastupnaKartaEnum;
    const PravidlaPluginu: PravidlaPluginu;
}
export {};
