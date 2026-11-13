/** Le contrôle des autoclickers des Mines (1.1.0, révisé par le correctif des 04-05/11/2026). */
import { describe, expect, test } from "vitest";
import { AUTOCLIC, appuisMecaniques, autoclicSuspect, cadenceSoutenue, frappesMecaniques, garderRecentes, horlogeGrossiere, majDecote, DECOTE, noterRelachement } from "../src/mines/regles.js";
import { bloquerMine, blocageValable, finBlocage } from "../src/jeu/mine.js";
import { fusionner3 } from "../src/lib/nuage/fusion.js";
import { etatVide } from "../src/lib/storage.js";

/** Des frappes régulières à `cps` par seconde pendant `s` secondes, finissant à `fin`. */
const serie = (cps, s, fin = 100000) => Array.from({ length: Math.round(cps * s) }, (_, i) => fin - s * 1000 + (i * 1000) / cps);

describe("la cadence soutenue", () => {
  test("dix frappes par seconde pendant dix secondes : repéré", () => {
    expect(cadenceSoutenue(serie(10, 10.2), 100000)).toBe(true);
    expect(cadenceSoutenue(serie(40, 10.2), 100000)).toBe(true);
  });
  test("une rafale, même très rapide, ne suffit pas", () => {
    expect(cadenceSoutenue(serie(50, 3), 100000)).toBe(false);
    expect(cadenceSoutenue(serie(10, 9), 100000)).toBe(false);
  });
  test("un joueur rapide qui respire une seconde n'est pas repéré", () => {
    const l = [...serie(12, 5, 94000), ...serie(12, 5, 100000).filter((t) => t > 95000)];
    expect(cadenceSoutenue(l.filter((t) => t < 94000 || t > 95000), 100000)).toBe(false);
    expect(cadenceSoutenue(serie(8, 30), 100000)).toBe(false);
  });
});

/** Un générateur pseudo-aléatoire fixe, pour des mains humaines reproductibles. */
const alea = (g) => () => { g = (g * 16807) % 2147483647; return g / 2147483647; };

describe("machine ou main humaine (correctif du 04/11/2026)", () => {
  /** Un autoclicker : même point, intervalles fixes. */
  const machine = (cps, s, fin = 100000) => serie(cps, s, fin).map((t) => ({ t, x: 200, y: 300 }));
  test("un autoclicker au même point, à intervalles fixes, appuis nuls : repéré", () => {
    const appuisNuls = (l) => l.map((f) => ({ ...f, d: 0 }));
    expect(autoclicSuspect(appuisNuls(machine(10, 10.2)), 100000)).toBe(true);
    expect(autoclicSuspect(appuisNuls(machine(30, 10.2)), 100000)).toBe(true);
    // Sans appuis connus, le point et le rythme ne suffisent plus.
    expect(autoclicSuspect(machine(10, 10.2), 100000)).toBe(false);
  });
  test("deux doigts qui alternent, même à douze frappes par seconde : pas repéré", () => {
    const deuxDoigts = serie(12, 10.2).map((t, i) => ({ t, x: i % 2 ? 120 : 260, y: i % 2 ? 340 : 310 }));
    expect(cadenceSoutenue(deuxDoigts, 100000)).toBe(true);
    expect(autoclicSuspect(deuxDoigts, 100000)).toBe(false);
  });
  test("un seul doigt rapide mais humain (rythme irrégulier) : pas repéré", () => {
    const r = alea(7);
    let t = 89500;
    const l = [];
    while (t < 100000) { l.push({ t, x: 200 + r() * 8, y: 300 + r() * 8 }); t += 60 + r() * 50; }
    expect(cadenceSoutenue(l, 100000)).toBe(true);
    expect(frappesMecaniques(l, 100000)).toBe(false);
  });
  test("au clavier, sans appuis connus : jamais de fermeture, même en rythme parfait", () => {
    expect(autoclicSuspect(serie(12, 10.2).map((t) => ({ t })), 100000)).toBe(false);
    const r = alea(3);
    let t = 89500;
    const l = [];
    while (t < 100000) { l.push({ t }); t += 50 + r() * 70; }
    expect(cadenceSoutenue(l, 100000)).toBe(true);
    expect(autoclicSuspect(l, 100000)).toBe(false);
  });
});

describe("l'appui : clavier et souris immobile (05/11/2026)", () => {
  /** Un rythme parfaitement régulier, chaque frappe tenue `appui(i)` ms (la dernière pas encore relâchée). */
  const tenues = (appui, pos = {}) => {
    const l = serie(12, 10.2).map((t, i) => ({ t, ...pos, d: appui(i) }));
    delete l[l.length - 1].d;
    return l;
  };
  test("barre d'espace à la main, même en rythme : pas repéré", () => {
    const r = alea(11);
    const l = tenues(() => 45 + r() * 50);
    expect(cadenceSoutenue(l, 100000)).toBe(true);
    expect(autoclicSuspect(l, 100000)).toBe(false);
  });
  test("souris immobile, même pixel, en rythme, appuis humains : pas repéré", () => {
    const r = alea(5);
    expect(autoclicSuspect(tenues(() => 60 + r() * 40, { x: 200, y: 300 }), 100000)).toBe(false);
  });
  test("une machine relâche aussitôt, ou toujours après le même délai : repérée", () => {
    expect(autoclicSuspect(tenues(() => 0), 100000)).toBe(true);
    expect(autoclicSuspect(tenues((i) => 30 + (i % 3) * 0.5), 100000)).toBe(true);
    expect(autoclicSuspect(tenues(() => 1, { x: 200, y: 300 }), 100000)).toBe(true);
  });
  test("deux doigts restent hors de cause, même avec des appuis de machine", () => {
    const l = tenues(() => 0).map((f, i) => ({ ...f, x: i % 2 ? 120 : 260, y: 320 }));
    expect(autoclicSuspect(l, 100000)).toBe(false);
  });
  test("appuis trop peu connus : on n'en juge pas, et la mine reste ouverte", () => {
    const r = alea(9);
    const l = serie(12, 10.2).map((t, i) => (i % 3 ? { t } : { t, d: 40 + r() * 60 }));
    expect(appuisMecaniques(l)).toBeNull();
    expect(autoclicSuspect(l, 100000)).toBe(false);
  });
});

describe("revue du 05/11/2026", () => {
  test("Espace et Entrée qui se chevauchent gardent chacune leur appui", () => {
    const l = [];
    let t = 0;
    for (let i = 0; i < 20; i++, t += 90) {
      const k = i % 2 ? "Enter" : "Space";
      l.push({ t, k, a: t });
      // La touche précédente se relâche après l'enfoncement de la suivante.
      if (i) noterRelachement(l, i % 2 ? "Space" : "Enter", t + 20);
    }
    noterRelachement(l, "Enter", t + 20);
    expect(l.every((f) => f.d === 110)).toBe(true);
  });
  test("deux doigts : chaque relâchement va à son doigt", () => {
    const l = [{ t: 0, k: 1, a: 0 }, { t: 30, k: 2, a: 30 }];
    noterRelachement(l, 1, 80);
    noterRelachement(l, 2, 95);
    expect(l.map((f) => f.d)).toEqual([80, 65]);
  });
  test("horloge arrondie (Firefox protégé, Tor) : les appuis ne sont pas jugés", () => {
    const grille = 1000 / 60;
    expect(horlogeGrossiere([grille * 3, grille * 4, grille * 3, grille * 5])).toBe(true);
    expect(horlogeGrossiere([100, 0, 100, 200])).toBe(true);
    expect(horlogeGrossiere([52.3, 71.8, 64.1])).toBe(false);
    expect(horlogeGrossiere([0, 0, 0])).toBe(false);
    // Un humain dont les appuis tombent tous sur 50 ms une fois arrondis.
    const l = serie(12, 10.2).map((t) => ({ t: Math.round(t / grille) * grille, d: grille * 3 }));
    delete l[l.length - 1].d;
    expect(appuisMecaniques(l)).toBeNull();
    expect(autoclicSuspect(l, 100000)).toBe(false);
  });
  test("le journal tient dix secondes, même à 50 frappes par seconde", () => {
    const l = [];
    for (const t of serie(50, 12)) { l.push({ t, x: 200, y: 300, d: 0 }); garderRecentes(l, t); }
    expect(l.length).toBeGreaterThan(500);
    expect(autoclicSuspect(l, 100000)).toBe(true);
  });
});

describe("la fermeture de la mine", () => {
  test("vingt-quatre heures, sans prolongation par un second signalement", () => {
    const e = bloquerMine(etatVide(), 1000);
    expect(finBlocage(e, 2000)).toBe(1000 + AUTOCLIC.blocage);
    expect(bloquerMine(e, 5000)).toBe(e);
    expect(finBlocage(e, 1000 + AUTOCLIC.blocage + 1)).toBeNull();
  });
  test("les fermetures de la première règle sont levées", () => {
    const ancienne = { ...etatVide(), mine: { blocage: { le: 1000, jusqua: 1000 + AUTOCLIC.blocage } } };
    expect(blocageValable(ancienne)).toBe(false);
    expect(finBlocage(ancienne, 2000)).toBeNull();
    // Un nouveau signalement ferme bien la mine, malgré l'ancienne fermeture.
    expect(finBlocage(bloquerMine(ancienne, 5000), 6000)).toBe(5000 + AUTOCLIC.blocage);
  });
  test("elle suit le compte : la plus tardive l'emporte à la fusion", () => {
    const base = etatVide();
    const ici = bloquerMine(base, 1000);
    const fusion = fusionner3(base, ici, base, etatVide());
    expect(fusion.mine.blocage.jusqua).toBe(1000 + AUTOCLIC.blocage);
  });
});

describe("la décote (05/11/2026)", () => {
  /** `x` après `s` secondes suspectes, frappé dix fois par seconde. */
  const apres = (s, suspect = true, x = 1) => { for (let i = 0; i < s * 10; i++) x = majDecote(x, suspect, 100); return x; };
  test("chaque frappe rend 1/x : moitié après 10 s, un septième après une minute", () => {
    expect(1 / apres(10)).toBeCloseTo(1 / 2, 5);
    expect(1 / apres(60)).toBeCloseTo(1 / 7, 5);
    expect(1 / apres(600)).toBeCloseTo(1 / 61, 5);
  });
  test("un rythme redevenu humain revient à plein rendement, cinq fois plus vite", () => {
    const x = apres(60);
    expect(apres(10, false, x)).toBeCloseTo(2, 5);
    expect(apres(12, false, x)).toBe(1);
    expect(majDecote(1, false, 5000)).toBe(1);
  });
  test("une longue pause compte pour le retour, pas pour la montée", () => {
    expect(majDecote(1, true, 3600000)).toBeCloseTo(1 + DECOTE.pasMax / 1000 / DECOTE.montee, 5);
    expect(majDecote(7, false, 3600000)).toBe(1);
  });
});
