package cz.honzaa.bang.pluginy.bang;

import cz.honzaa.bang.pluginy.bang.karty.Barel;
import cz.honzaa.bang.pluginy.bang.postavy.Jourdonnais;
import cz.honzaa.bang.sdk.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.function.BiConsumer;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

public class BarelMultiEfektTest {

    private Hra mockHra;
    private KomunikatorHry mockKomunikator;
    private PravidlaBangu pravidla;
    private Hrac kym;
    private Hrac naKoho;
    @SuppressWarnings("unchecked")
    private BiConsumer<Hrac, Boolean> poUtoku = (BiConsumer<Hrac, Boolean>) mock(BiConsumer.class);

    @BeforeEach
    public void setUp() {
        mockHra = mock(Hra.class);
        mockKomunikator = mock(KomunikatorHry.class);
        when(mockHra.getKomunikator()).thenReturn(mockKomunikator);
        when(mockHra.getSpravceTahu()).thenReturn(mock(SpravceTahu.class));
        when(mockHra.getHrajiciHraci()).thenReturn(Collections.emptyList());

        pravidla = new PravidlaBangu(mockHra, false);
        pravidla.setBarelProdlevaMs(0); // Okamžité synchronní zpracování pro testy

        kym = mock(Hrac.class);
        when(kym.getJmeno()).thenReturn("Attacker");

        naKoho = mock(Hrac.class);
        when(naKoho.getJmeno()).thenReturn("Defender");
        when(naKoho.getKarty()).thenReturn(new ArrayList<>());
        when(naKoho.getVylozeneKarty()).thenReturn(new ArrayList<>());
    }

    @Test
    @DisplayName("Hráč bez barelu je rovnou zasažen bez aktivace jakéhokoliv barelu")
    public void testHracBezBarelu() {
        when(naKoho.getEfekty()).thenReturn(Collections.emptyList());

        pravidla.vyvolejAkciBang(kym, naKoho, poUtoku);

        verify(naKoho).odeberZivot();
        verify(poUtoku).accept(naKoho, true);
    }

    @Test
    @DisplayName("Jeden úspěšný barel zachrání hráče a neubere život")
    public void testJedenBarelUspesny() {
        BarelEfekt barel = mock(BarelEfekt.class);
        when(barel.aktivovat(mockHra, naKoho)).thenReturn(true);
        when(naKoho.getEfekty()).thenReturn(List.of(barel));

        pravidla.vyvolejAkciBang(kym, naKoho, poUtoku);

        verify(barel).aktivovat(mockHra, naKoho);
        verify(naKoho, never()).odeberZivot();
        verify(poUtoku).accept(naKoho, false);
    }

    @Test
    @DisplayName("Jeden neúspěšný barel nezachrání hráče, ten ztrácí život")
    public void testJedenBarelNeuspesny() {
        BarelEfekt barel = mock(BarelEfekt.class);
        when(barel.aktivovat(mockHra, naKoho)).thenReturn(false);
        when(naKoho.getEfekty()).thenReturn(List.of(barel));

        pravidla.vyvolejAkciBang(kym, naKoho, poUtoku);

        verify(barel).aktivovat(mockHra, naKoho);
        verify(naKoho).odeberZivot();
        verify(poUtoku).accept(naKoho, true);
    }

    @Test
    @DisplayName("Dva barely: První uspěje -> druhý barel se vůbec neaktivuje a hráč je zachráněn")
    public void testDvaBarelyPrvniUspesnyDruhySeNeaktivuje() {
        BarelEfekt barel1 = mock(BarelEfekt.class);
        BarelEfekt barel2 = mock(BarelEfekt.class);
        when(barel1.aktivovat(mockHra, naKoho)).thenReturn(true);
        when(naKoho.getEfekty()).thenReturn(List.of(barel1, barel2));

        pravidla.vyvolejAkciBang(kym, naKoho, poUtoku);

        verify(barel1).aktivovat(mockHra, naKoho);
        verify(barel2, never()).aktivovat(any(), any());
        verify(naKoho, never()).odeberZivot();
        verify(poUtoku).accept(naKoho, false);
    }

    @Test
    @DisplayName("Dva barely: První selže, druhý uspěje -> oba se aktivují v pořadí a hráč je zachráněn")
    public void testDvaBarelyPrvniSelzeDruhyUspesny() {
        BarelEfekt barel1 = mock(BarelEfekt.class);
        BarelEfekt barel2 = mock(BarelEfekt.class);
        when(barel1.aktivovat(mockHra, naKoho)).thenReturn(false);
        when(barel2.aktivovat(mockHra, naKoho)).thenReturn(true);
        when(naKoho.getEfekty()).thenReturn(List.of(barel1, barel2));

        pravidla.vyvolejAkciBang(kym, naKoho, poUtoku);

        InOrder inOrder = inOrder(barel1, barel2);
        inOrder.verify(barel1).aktivovat(mockHra, naKoho);
        inOrder.verify(barel2).aktivovat(mockHra, naKoho);

        verify(naKoho, never()).odeberZivot();
        verify(poUtoku).accept(naKoho, false);
    }

    @Test
    @DisplayName("Dva barely: Oba selžou -> oba se aktivují v pořadí a hráč ztrácí život")
    public void testDvaBarelyObaSelzou() {
        BarelEfekt barel1 = mock(BarelEfekt.class);
        BarelEfekt barel2 = mock(BarelEfekt.class);
        when(barel1.aktivovat(mockHra, naKoho)).thenReturn(false);
        when(barel2.aktivovat(mockHra, naKoho)).thenReturn(false);
        when(naKoho.getEfekty()).thenReturn(List.of(barel1, barel2));

        pravidla.vyvolejAkciBang(kym, naKoho, poUtoku);

        InOrder inOrder = inOrder(barel1, barel2);
        inOrder.verify(barel1).aktivovat(mockHra, naKoho);
        inOrder.verify(barel2).aktivovat(mockHra, naKoho);

        verify(naKoho).odeberZivot();
        verify(poUtoku).accept(naKoho, true);
    }

    @Test
    @DisplayName("Jourdonnais + vyložená karta Barel přidají 2 samostatné efekty BarelEfekt")
    public void testJourdonnaisPlusBarelKartaEfekty() {
        Hrac hrac = mock(Hrac.class);
        List<Efekt> efekty = new ArrayList<>();
        when(hrac.getEfekty()).thenReturn(efekty);
        doAnswer(invocation -> {
            efekty.add(invocation.getArgument(0));
            return null;
        }).when(hrac).pridejEfekt(any(Efekt.class));

        // Přidání postavy Jourdonnais
        Jourdonnais jourdonnais = new Jourdonnais();
        jourdonnais.pridaniPostavy(hrac);

        // Vyložení karty Barel
        Barel barelKarta = new Barel(mockHra, null);
        hrac.pridejEfekt(barelKarta.getEfekt());

        long pocetBarelu = hrac.getEfekty().stream().filter(e -> e instanceof BarelEfekt).count();
        assertEquals(2, pocetBarelu);
    }
}
