/** La boutique des collections côté site : adresse d'achat, retour de Stripe, lecture des achats, dos. */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { afterEach, describe, expect, test, vi } from "vitest";
import {
  COLLECTIONS, CONSENTEMENT, adresseAchat, equiperCollection, lireAchats, prixAffiche, sessionRetour,
} from "../src/config/boutique.js";
import { assainirLigne, ensemblesGagnes, ligneClassement, ornementsPortes, ornementsPossedes } from "../src/succes/classement.js";
import { COSMETIQUES } from "../src/config/saisons.js";
import { CATALOGUE } from "../src/succes/catalogue.js";
import { DOS, DOS_DEFAUT, DOS_PAR_ID, choisirDos, dosChoisi, dosDisponibles } from "../src/config/dos.js";
import { BORDURES, TYPOS, estBordure, estTypo } from "../src/config/bordures.js";
import { achatsRetenus, memesAchats, oublierAchats, retenirAchats } from "../src/jeu/achats.js";
import { CLE_COMPTE } from "../src/lib/nuage/firebase.js";

const JOUEUR = "Kq3xJoueurDeTest0123456789ab";
const lire = (chemin) => readFileSync(new URL(chemin, import.meta.url), "utf8");

describe("adresse d'achat", () => {
  test("le lien de la collection, avec l'UID du joueur", () => {
    for (const [cle, fiche] of Object.entries(COLLECTIONS)) {
      expect(adresseAchat(cle, JOUEUR, { test: true })).toBe(`${fiche.lienTest}?client_reference_id=${JOUEUR}`);
      // En réel, seulement une fois le lien inscrit au catalogue.
      expect(adresseAchat(cle, JOUEUR)).toBe(fiche.lien ? `${fiche.lien}?client_reference_id=${JOUEUR}` : null);
    }
  });

  test("pas d'adresse sans joueur connecté, ni pour une collection inconnue", () => {
    for (const uid of [null, undefined, "", "abc", "a/b/../../joueurs", `${JOUEUR}&prefilled_email=x`]) {
      expect(adresseAchat("salamangre", uid, { test: true })).toBeNull();
    }
    expect(adresseAchat("constructor", JOUEUR, { test: true })).toBeNull();
    expect(adresseAchat("inconnue", JOUEUR, { test: true })).toBeNull();
  });

  test("le prix s'affiche en euros, à la française", () => {
    expect(prixAffiche("salamangre")).toBe("2,99 €");
  });
});

describe("retour de la page de paiement", () => {
  test("la session est lue dans l'adresse", () => {
    expect(sessionRetour("?achat=cs_test_a0FxTHaWVheXDB6oBMp19RAY")).toBe("cs_test_a0FxTHaWVheXDB6oBMp19RAY");
    expect(sessionRetour("?x=1&achat=cs_live_a1B2c3D4e5")).toBe("cs_live_a1B2c3D4e5");
  });

  test("tout le reste est ignoré", () => {
    for (const recherche of ["", null, "?achat=", "?achat=ok", "?achat=cs_test_", "?achat=cs_test_<script>", "?autre=cs_test_a1B2c3D4e5"]) {
      expect(sessionRetour(recherche)).toBeNull();
    }
  });
});

describe("lecture de achats/{uid}", () => {
  test("seules les collections connues et livrées sont gardées, dans l'ordre du catalogue", () => {
    const achats = lireAchats({
      collections: {
        "chaines-infernales": { session: "cs_live_b", reel: true, montant: 299 },
        inconnue: { session: "cs_live_x", reel: true },
        salamangre: { session: "cs_test_a", reel: false },
        "voute-celeste": null,
      },
    }, { test: true });
    expect(achats).toEqual({
      salamangre: { session: "cs_test_a", reel: false },
      "chaines-infernales": { session: "cs_live_b", reel: true },
    });
    expect(Object.keys(achats)).toEqual(["salamangre", "chaines-infernales"]);
  });

  test("le site publié ignore les achats de test", () => {
    const doc = { collections: { salamangre: { session: "cs_test_a", reel: false }, "voute-celeste": { session: "cs_live_b", reel: true } } };
    expect(lireAchats(doc)).toEqual({ "voute-celeste": { session: "cs_live_b", reel: true } });
    expect(Object.keys(lireAchats(doc, { test: true }))).toEqual(["salamangre", "voute-celeste"]);
  });

  test("un document absent ou mal formé ne donne rien", () => {
    for (const doc of [null, undefined, {}, { collections: null }, { collections: "salamangre" }, { collections: [] }]) {
      expect(lireAchats(doc)).toEqual({});
    }
    expect(lireAchats({ collections: { salamangre: "oui" } }, { test: true })).toEqual({});
  });
});

describe("dos des collections", () => {
  test("chaque collection a son dos, et son image est dans le site", () => {
    for (const [cle, fiche] of Object.entries(COLLECTIONS)) {
      const dos = DOS_PAR_ID[fiche.dos];
      expect(dos, cle).toBeTruthy();
      expect(dos.collection).toBe(cle);
      expect(existsSync(new URL(`../public/${dos.fichier}`, import.meta.url)), dos.fichier).toBe(true);
    }
    // Et aucun dos ne se réclame d'une collection qui n'existe pas.
    for (const dos of DOS.filter((d) => d.collection)) expect(COLLECTIONS[dos.collection]?.dos).toBe(dos.id);
  });

  test("le dos appartient à qui possède la collection, pas à qui l'inscrit dans sa sauvegarde", () => {
    const triche = { dos: { gagnes: ["salamangre", "eclaireur"], choisi: "salamangre" } };
    expect(dosDisponibles(triche).map((d) => d.id)).toEqual([DOS_DEFAUT, "eclaireur"]);
    expect(dosChoisi(triche).id).toBe(DOS_DEFAUT);
    expect(dosDisponibles(triche, ["salamangre"]).map((d) => d.id)).toEqual([DOS_DEFAUT, "eclaireur", "salamangre"]);
    expect(dosChoisi(triche, ["salamangre"]).id).toBe("salamangre");
  });

  test("le choix reste dans la sauvegarde, et retombe sur le dos commun si la collection manque", () => {
    const etat = choisirDos({ bourse: 1, dos: { gagnes: ["eclaireur"], choisi: null } }, "voute-celeste");
    expect(etat).toEqual({ bourse: 1, dos: { gagnes: ["eclaireur"], choisi: "voute-celeste" } });
    expect(dosChoisi(etat, ["voute-celeste"]).id).toBe("voute-celeste");
    expect(dosChoisi(etat, []).id).toBe(DOS_DEFAUT);
    expect(choisirDos({}, "eclaireur").dos).toEqual({ gagnes: [], choisi: "eclaireur" });
  });
});

describe("souvenir des achats sur l'appareil", () => {
  afterEach(() => vi.unstubAllGlobals());
  const stockage = (contenu = {}) => {
    const m = new Map(Object.entries(contenu));
    vi.stubGlobal("localStorage", {
      getItem: (k) => (m.has(k) ? m.get(k) : null),
      setItem: (k, v) => { m.set(k, String(v)); },
      removeItem: (k) => { m.delete(k); },
    });
    return m;
  };

  test("il ne vaut que pour le compte que suit l'appareil", () => {
    stockage({ [CLE_COMPTE]: JSON.stringify({ uid: JOUEUR, revision: 3 }) });
    retenirAchats(JOUEUR, { salamangre: { session: "cs_test_a", reel: false } });
    expect(achatsRetenus()).toEqual({ salamangre: { session: "cs_test_a", reel: false } });
    retenirAchats("UnAutreCompte0123456789", { salamangre: { session: "cs_test_a", reel: false } });
    expect(achatsRetenus()).toEqual({});
  });

  test("sans compte suivi, sans souvenir ou sans stockage : rien", () => {
    const m = stockage();
    retenirAchats(JOUEUR, { salamangre: { session: "cs_test_a", reel: false } });
    expect(achatsRetenus()).toEqual({});
    m.set(CLE_COMPTE, JSON.stringify({ uid: JOUEUR }));
    expect(Object.keys(achatsRetenus())).toEqual(["salamangre"]);
    oublierAchats();
    expect(achatsRetenus()).toEqual({});
    vi.unstubAllGlobals();
    expect(achatsRetenus()).toEqual({});
  });

  test("un souvenir retouché ne garde que les collections du catalogue", () => {
    stockage({
      [CLE_COMPTE]: JSON.stringify({ uid: JOUEUR }),
      "brume-thalazur:achats": JSON.stringify({ uid: JOUEUR, collections: { inconnue: {}, salamangre: {} } }),
    });
    expect(achatsRetenus()).toEqual({ salamangre: { session: null, reel: false } });
  });

  test("deux lectures identiques se reconnaissent", () => {
    const a = lireAchats({ collections: { salamangre: { session: "s", reel: true } } });
    expect(a).toEqual({ salamangre: { session: "s", reel: true } });
    const b = lireAchats({ collections: { salamangre: { session: "s", reel: true, date: 1 } } });
    expect(memesAchats(a, b)).toBe(true);
    expect(memesAchats(a, {})).toBe(false);
  });
});

describe("bordures et typographies du classement", () => {
  const css = lire("../src/styles/bordures.css");

  test("chaque collection apporte une bordure et une typographie, sous sa clé", () => {
    for (const cle of Object.keys(COLLECTIONS)) {
      expect(estBordure(cle), cle).toBe(true);
      expect(estTypo(cle), cle).toBe(true);
      expect(css, cle).toContain(`.cl-ligne.bord-${cle}`);
      expect(css, cle).toContain(`.cl-ligne.typo-${cle} .joueur`);
      for (const image of [BORDURES[cle].coin, BORDURES[cle].fond].filter(Boolean)) {
        expect(existsSync(new URL(`../public/${image}`, import.meta.url)), image).toBe(true);
      }
    }
    expect(estBordure("constructor")).toBe(false);
    expect(estTypo(undefined)).toBe(false);
  });

  test("chaque ensemble de saison apporte sa bordure et sa typographie, dessinées", () => {
    for (const [id, ens] of Object.entries(COSMETIQUES)) {
      expect(estBordure(ens.bordure), id).toBe(true);
      expect(estTypo(ens.typo), id).toBe(true);
      expect(css, id).toContain(`.cl-ligne.bord-${ens.bordure}`);
      expect(css, id).toContain(`.cl-ligne.typo-${ens.typo} .joueur`);
      expect(existsSync(new URL(`../public/${BORDURES[ens.bordure].coin}`, import.meta.url)), id).toBe(true);
    }
  });

  test("les polices sont servies par le site, sous licence SIL Open Font License", () => {
    const paquets = [...css.matchAll(/@import "(@fontsource\/[a-z-]+)\//g)].map((m) => m[1]);
    expect(new Set(paquets).size).toBeGreaterThanOrEqual(5);
    for (const paquet of new Set(paquets)) {
      const fiche = JSON.parse(lire(`../node_modules/${paquet}/package.json`));
      expect(fiche.license, paquet).toBe("OFL-1.1");
      expect(JSON.parse(lire("../package.json")).dependencies[paquet], paquet).toBeTruthy();
    }
    // Aucune police ni image d'un autre domaine.
    expect(css).not.toMatch(/https?:\/\//);
    // Chaque police annoncée au catalogue est bien chargée par la feuille.
    for (const [cle, typo] of Object.entries(TYPOS)) {
      for (const police of typo.polices.split(", ")) {
        expect(css, `${cle} : ${police}`).toContain(`"${police}"`);
        expect(css, police).toContain(`@fontsource/${police.toLowerCase().replace(/ /g, "-")}/`);
      }
    }
  });

  test("les images d'une bordure sont posées par la ligne, pas par une variable lue dans la feuille", () => {
    // Une adresse relative dans une variable se résout par rapport au fichier CSS : elle casserait une fois le site construit.
    expect(css).not.toMatch(/url\(/);
    expect(lire("../src/succes/LigneClassement.jsx")).toMatch(/backgroundImage: `url\(\$\{BASE\}/);
  });
});

describe("bordure et typographie portées au classement", () => {
  const etat = { profil: { pseudo: "Mira", bordure: "salamangre", typo: "voute-celeste" } };

  test("seulement d'une collection possédée", () => {
    expect(ornementsPortes(etat.profil, ["salamangre", "voute-celeste"])).toEqual({ bordure: "salamangre", typo: "voute-celeste" });
    expect(ornementsPortes(etat.profil, ["salamangre"])).toEqual({ bordure: "salamangre", typo: null });
    expect(ornementsPortes(etat.profil, [])).toEqual({ bordure: null, typo: null });
    expect(ornementsPortes({ bordure: "constructor" }, ["constructor"])).toEqual({ bordure: null, typo: null });
  });

  test("un ensemble de saison gagné se porte comme une collection, et seulement s'il est gagné", () => {
    const profil = { pseudo: "Mira", bordure: "solstice-noir", typo: "solstice-noir" };
    expect(ensemblesGagnes({ saisons: {} })).toEqual([]);
    expect(ligneClassement(CATALOGUE, { profil }, null, [])).not.toHaveProperty("bordure");
    const gagne = { profil, saisons: { "solstice-noir-2026": { ensembles: ["solstice-noir"] } } };
    expect(ensemblesGagnes(gagne)).toEqual(["solstice-noir"]);
    expect(ligneClassement(CATALOGUE, gagne, null, [])).toMatchObject({ bordure: "solstice-noir", typo: "solstice-noir" });
    expect(ornementsPossedes(gagne, ["salamangre"])).toEqual(["salamangre", "solstice-noir"]);
  });

  test("la ligne publiée ne porte que ce qui est possédé, et garde sa forme sans ornement", () => {
    const sans = ligneClassement(CATALOGUE, etat, null, []);
    expect(sans).not.toHaveProperty("bordure");
    expect(sans).not.toHaveProperty("typo");
    const avec = ligneClassement(CATALOGUE, etat, null, [], ["salamangre"]);
    expect(avec.bordure).toBe("salamangre");
    expect(avec).not.toHaveProperty("typo");
  });

  test("la lecture d'une ligne n'accepte que des clés connues", () => {
    expect(assainirLigne({ pseudo: "Mira", bordure: "salamangre", typo: "chaines-infernales" }))
      .toMatchObject({ bordure: "salamangre", typo: "chaines-infernales" });
    const l = assainirLigne({ pseudo: "Mira", bordure: "<b>", typo: { x: 1 } });
    expect(l).not.toHaveProperty("bordure");
    expect(l).not.toHaveProperty("typo");
  });

  test("équiper une collection pose son dos, sa bordure et sa typographie", () => {
    const avant = { bourse: 3, dos: { gagnes: ["eclaireur"], choisi: "eclaireur" }, profil: { pseudo: "Mira", titre: "t" } };
    expect(equiperCollection(avant, "chaines-infernales")).toEqual({
      bourse: 3,
      dos: { gagnes: ["eclaireur"], choisi: "chaines-infernales" },
      profil: { pseudo: "Mira", titre: "t", bordure: "chaines-infernales", typo: "chaines-infernales" },
    });
    expect(equiperCollection(avant, "inconnue")).toBe(avant);
  });

  test("les règles Firestore vérifient bordure et typographie contre les achats", () => {
    const regles = lire("../firestore.rules");
    expect(regles).toMatch(/'bordure', 'typo'\]/);
    expect(regles).toMatch(/ornementValide\(d, 'bordure', uid\) && ornementValide\(d, 'typo', uid\)/);
    expect(regles).toMatch(/d\[champ\] in get\(\/databases\/\$\(database\)\/documents\/achats\/\$\(uid\)\)\.data\.collections/);
    expect(regles).toMatch(/\.data\.collections\[d\[champ\]\]\.reel == true/);
  });
});

describe("le rayon dans le site", () => {
  const sources = (dossier) => readdirSync(new URL(dossier, import.meta.url), { recursive: true })
    .filter((f) => /\.jsx?$/.test(String(f))).map((f) => [String(f), lire(`${dossier}/${f}`)]);

  test("le rayon et le retour de paiement se chargent à la demande, jamais avec le site", () => {
    expect(lire("../src/components/Etagere.jsx")).toMatch(/lazy\(\(\) => import\("\.\.\/boutique\/RayonCollections\.jsx"\)\)/);
    expect(lire("../src/App.jsx")).toMatch(/lazy\(\(\) => import\("\.\/boutique\/RetourAchat\.jsx"\)\)/);
    for (const [fichier, source] of sources("../src")) {
      if (fichier.replace(/\\/g, "/").startsWith("boutique/")) continue;
      expect(source, fichier).not.toMatch(/^import .*["'][./]*\/?boutique\/[A-Z]/m);
      expect(source, fichier).not.toMatch(/styles\/collections\.css/);
    }
  });

  test("la case du site porte le texte de consentement, et l'achat ne part pas sans elle", () => {
    const rayon = lire("../src/boutique/RayonCollections.jsx");
    expect(rayon).toContain("{CONSENTEMENT.site}");
    expect(rayon).toMatch(/role="switch" aria-checked=\{accord\}/);
    expect(rayon).toMatch(/disabled=\{!accord \|\| !adresse\}/);
    expect(rayon).toMatch(/if \(!accord \|\| !adresse\) return;/);
    // La case n'est jamais précochée : la demande doit être expresse.
    expect(rayon).toMatch(/useState\(false\);\s*\n\s*\/\/ En développement/);
    expect(rayon).toContain("conditions-de-vente.html");
    expect(CONSENTEMENT.site.length).toBeGreaterThan(60);
  });

  test("la remise à zéro des collections n'existe qu'en essai, et jamais avec un achat réel", () => {
    const rayon = lire("../src/boutique/RayonCollections.jsx");
    expect(rayon).toMatch(/if \(!PAIEMENT_DE_TEST \|\| statut !== "connecte"/);
    expect(rayon).toMatch(/const reel = Object\.values\(achats\)\.some\(\(a\) => a\.reel\);/);
    expect(rayon).toMatch(/\{reel \? \(/);
    // Seul le document des achats est effacé : jamais la partie, où vivent les dos gratuits.
    expect(rayon.match(/deleteDoc\(/g)).toHaveLength(1);
    expect(rayon).toContain(`F.deleteDoc(F.doc(db, "achats", utilisateur.uid))`);
  });

  test("aucun script ni adresse de Stripe dans le site, hors les liens du catalogue", () => {
    for (const [fichier, source] of sources("../src")) {
      if (fichier.replace(/\\/g, "/") === "config/boutique.js") continue;
      expect(source, fichier).not.toMatch(/js\.stripe\.com|buy\.stripe\.com|api\.stripe\.com/);
    }
  });
});
