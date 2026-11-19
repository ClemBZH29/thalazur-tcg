import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";

/**
 * Le compte lit Firebase par `F.xxx` (Firestore) et `A.xxx` (Auth), à travers
 * deux fichiers qui ne réexportent que les fonctions utilisées. Une fonction
 * appelée mais pas réexportée vaudrait `undefined` : le build passerait, et la
 * connexion ou la synchronisation casserait chez le joueur.
 */
const lire = (chemin) => readFileSync(new URL(chemin, import.meta.url), "utf8");
const exportes = (source) => new Set(
  source.match(/export \{([^}]*)\}/)[1].split(",").map((n) => n.trim()).filter(Boolean));
const appeles = (source, lettre) => [...new Set(
  [...source.matchAll(new RegExp(`\\b${lettre}\\.([A-Za-z]+)`, "g"))].map((m) => m[1]))].sort();

describe("réexports du SDK Firebase", () => {
  // Le compte, et l'écoute des achats de la boutique, qui lit Firestore de la même façon.
  const compte = lire("../src/jeu/Compte.jsx") + lire("../src/jeu/EcouteAchats.jsx") + lire("../src/jeu/EcouteCommunaute.jsx");
  const nuage = lire("../src/lib/nuage/firebase.js");

  test("chaque fonction Firestore lue par F.xxx est réexportée", () => {
    const dispo = exportes(lire("../src/lib/nuage/sdk-firestore.js"));
    const lues = appeles(compte, "F");
    expect(lues.length).toBeGreaterThan(5);
    expect(lues.filter((n) => !dispo.has(n))).toEqual([]);
    expect(dispo.has("getFirestore")).toBe(true); // lue dans firebase.js
  });

  test("chaque fonction Auth lue par A.xxx est réexportée", () => {
    const dispo = exportes(lire("../src/lib/nuage/sdk-auth.js"));
    const lues = appeles(compte, "A");
    expect(lues.length).toBeGreaterThan(3);
    expect(lues.filter((n) => !dispo.has(n))).toEqual([]);
    expect(dispo.has("getAuth")).toBe(true); // lue dans firebase.js
  });

  test("le SDK entier n'est plus importé", () => {
    expect(nuage).not.toMatch(/import\("firebase\/(auth|firestore)"\)/);
    expect(nuage).toMatch(/import\("\.\/sdk-auth\.js"\)/);
    expect(nuage).toMatch(/import\("\.\/sdk-firestore\.js"\)/);
  });
});
