/** Les trois lieux à mécanique propre (19/11/2026) : Triple-Socle, Observatoire Sud, Grandes Ruines Centrales. */
import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import extension from "../src/extensions/troupe-valeran/extension.js";
import { cartesDonjon, compositionDuJour, creerPartie, demarrerCombat, resoudre, tirage, tresor, victoire } from "../src/donjon/regles.js";
import { SPECIALES, VUE_TOUT, effetsSource } from "../src/donjon/pouvoirs.js";

const roster = JSON.parse(readFileSync(new URL("../src/extensions/troupe-valeran/roster.json", import.meta.url), "utf8"));
const POOLS = cartesDonjon([{ ...extension, roster }]);
const lieu = (id) => POOLS.lieux.find((l) => l.id.includes(id));
const source = (id, niveau = 1, etoile = false) => ({ c: lieu(id), niveau, etoile });

describe("les valeurs", () => {
  test("Triple-Socle : ×2 au niveau 1, ×3 au niveau 100, ×4 étoilé", () => {
    expect(SPECIALES.socle(1)).toBe(2);
    expect(SPECIALES.socle(100)).toBe(3);
    expect(SPECIALES.socle(100, true)).toBe(4);
  });
  test("Observatoire : 2 pas au niveau 1, tout l'étage au niveau 100", () => {
    expect(SPECIALES.vue(1)).toBe(2);
    expect(SPECIALES.vue(26)).toBe(3);
    expect(SPECIALES.vue(99)).toBe(5);
    expect(SPECIALES.vue(100)).toBe(VUE_TOUT);
    expect(effetsSource(lieu("observatoire-sud"), 1, true)[0].texte).toMatch(/la relique qu'elles cachent/);
  });
  test("Ruines : 10 % au niveau 1, 30 % au niveau 100", () => {
    expect(SPECIALES.ruines(1)).toBe(0.1);
    expect(SPECIALES.ruines(100)).toBe(0.3);
  });
});

describe("en descente", () => {
  test("Triple-Socle : le compteur compte des actions, pas des cibles", () => {
    const equipe = POOLS.allies.filter((c) => c.tier === "commun").slice(0, 4);
    const p = creerPartie({ equipe, graine: 5, jour: "x", pools: POOLS, mode: "infini", source: source("triple-socle", 100) });
    const C = demarrerCombat(p, "combat", tirage(1), POOLS);
    const ennemis = () => C.ennemis.filter((e) => !e.ko);
    expect(ennemis().length).toBeGreaterThan(1);
    const remonter = () => { for (const e of C.ennemis) { e.pv = e.pvMax = 999; e.ko = false; e.voile = 0; e.fumee = 0; } };
    const touches = (res) => res.effets.filter((e) => e.degats > 0 && e.par === "a");
    // Une vague sur plusieurs ennemis : un seul socle.
    remonter();
    const v1 = resoudre(p, C, p.equipe[0], "vague", null, tirage(11));
    expect(touches(v1).length).toBeGreaterThan(1);
    expect(p.socleVu).toBe(1);
    remonter();
    resoudre(p, C, p.equipe[1], "attaque", C.ennemis[0], tirage(12));
    expect(p.socleVu).toBe(2);
    // La troisième action, une vague : tous ses coups sont critiques.
    remonter();
    const v3 = resoudre(p, C, p.equipe[2], "vague", null, tirage(13));
    expect(p.socleVu).toBe(3);
    expect(touches(v3).length).toBeGreaterThan(1);
    expect(touches(v3).every((e) => e.cls === "crit socle")).toBe(true);
    remonter();
    resoudre(p, C, p.equipe[3], "attaque", C.ennemis[0], tirage(14));
    expect(p.socleVu).toBe(1);
  });

  test("Triple-Socle : un coup sur trois de l'équipe est critique, le compteur survit au combat", () => {
    const equipe = POOLS.allies.filter((c) => c.tier === "commun").slice(0, 4);
    const p = creerPartie({ equipe, graine: 3, jour: "x", pools: POOLS, mode: "infini", source: source("triple-socle", 100) });
    let C = demarrerCombat(p, "combat", tirage(1), POOLS);
    const crits = [], vus = [];
    for (let i = 0; i < 5; i++) {
      const m = C.ennemis[0]; m.pv = m.pvMax = 999; m.ko = false;
      const res = resoudre(p, C, p.equipe[0], "attaque", m, tirage(50 + i));
      crits.push(res.effets.some((e) => e.cls?.startsWith("crit")));
      vus.push(p.socleVu);
    }
    expect(crits.slice(0, 3)).toEqual([false, false, true]);
    // Le compteur montre 1, 2, puis 3 au coup critique, et repart à 1.
    expect(vus).toEqual([1, 2, 3, 1, 2]);
    expect(p.socle).toBe(2);
    C = demarrerCombat(p, "combat", tirage(2), POOLS);
    const m = C.ennemis[0]; m.pv = m.pvMax = 999;
    const res = resoudre(p, C, p.equipe[1], "attaque", m, tirage(90));
    expect(res.effets.some((e) => e.cls?.startsWith("crit"))).toBe(true);
  });

  test("les reliques de l'étage sont prévues, et ce sont bien elles qu'on trouve", () => {
    const equipe = POOLS.allies.slice(0, 4);
    const p = creerPartie({ equipe, graine: 11, jour: "x", pools: POOLS, mode: "infini" });
    const prevus = Object.values(p.plan.noeuds).filter((n) => Object.hasOwn(n, "relique"));
    expect(prevus.length).toBeGreaterThan(0);
    expect(p.plan.noeuds.boss.relique).toBeTruthy();
    const t = Object.values(p.plan.noeuds).find((n) => n.genre === "tresor" && n.relique);
    if (t) {
      p.plan.pos = t.id;
      const res = tresor(p, tirage(1), POOLS.artefacts);
      expect(res.relique?.id).toBe(t.relique.id);
    }
    p.plan.pos = "boss";
    expect(demarrerCombat(p, "boss", tirage(4), POOLS).relique.id).toBe(p.plan.noeuds.boss.relique.id);
  });

  test("Ruines : communes seulement, ATQ et PV gonflés ; sinon rien", () => {
    const communes = POOLS.allies.filter((c) => c.tier === "commun").slice(0, 6);
    const sans = creerPartie({ equipe: communes, graine: 1, jour: "x", pools: POOLS, mode: "infini" });
    const avec = creerPartie({ equipe: communes, graine: 1, jour: "x", pools: POOLS, mode: "infini", source: source("grandes-ruines", 100) });
    expect(avec.ruines).toBe(0.3);
    expect(avec.equipe[0].atq).toBe(Math.round(sans.equipe[0].atq * 1.3));
    const melange = [...communes.slice(0, 3), POOLS.allies.find((c) => c.tier === "rare")];
    expect(creerPartie({ equipe: melange, graine: 1, jour: "x", pools: POOLS, mode: "infini", source: source("grandes-ruines", 100) }).ruines).toBeUndefined();
  });

  test("les Ruines ne sont jamais imposées au donjon du jour", () => {
    const grc = lieu("grandes-ruines");
    for (let j = 1; j <= 28; j++) {
      expect(compositionDuJour(`2026-12-${String(j).padStart(2, "0")}`, POOLS.allies, [grc]).lieu).toBeNull();
    }
  });
});

describe("Grand Marais", () => {
  const equipe = POOLS.allies.slice(0, 4);
  const avec = (niveau, etoile) => creerPartie({ equipe, graine: 7, jour: "x", pools: POOLS, mode: "infini", source: source("grand-marais", niveau, etoile) });
  const combat = (p, genre) => { p.plan.pos = null; return demarrerCombat(p, genre, tirage(3), { ...POOLS, artefacts: [POOLS.artefacts.find((a) => a.id.includes("ecaille"))] }); };
  test("les gardiens d'abord, les mimiques au niveau 100, tous étoilé", () => {
    const n1 = avec(1, false), n100 = avec(100, false), et = avec(1, true);
    expect(combat(n1, "boss").annulee).toBe(true);
    expect(combat(n1, "elite").annulee).toBe(false);
    expect(combat(n100, "mimique").relique ? combat(avec(100, false), "mimique").annulee : true).toBe(true);
    expect(combat(et, "elite").relique ? combat(avec(1, true), "elite").annulee : true).toBe(true);
  });
  test("engloutie, la relique combat pour l'équipe, puis se garde ou se vend", () => {
    const p = avec(1, false);
    const C = combat(p, "boss");
    expect(C.relique).toBeTruthy();
    expect(C.mods.e.epines || 0).toBe(0);
    expect(C.mods.a.epines).toBeGreaterThan(0);
    expect(p.reliques.filter((x) => x.pretee)).toHaveLength(1);
    for (const m of C.ennemis) { m.pv = 0; m.ko = true; }
    victoire(p, C, tirage(1), POOLS.artefacts);
    expect(p.reliques.filter((x) => x.pretee)).toHaveLength(0);
    expect(p.reliques).toHaveLength(1);
  });
  test("une neuvième relique le temps du combat, vendue ensuite si l'équipe en a huit", () => {
    const p = avec(1, false);
    for (let i = 0; i < 8; i++) p.reliques.push({ ...POOLS.artefacts[i] });
    const C = combat(p, "boss");
    expect(p.reliques).toHaveLength(9);
    for (const m of C.ennemis) { m.pv = 0; m.ko = true; }
    const r = victoire(p, C, tirage(1), POOLS.artefacts);
    expect(p.reliques).toHaveLength(8);
    expect(r.relique.vendue).toBeGreaterThan(0);
  });
});
