/**
 * Les garde-fous de la charte : des compteurs « à cliquet ».
 *
 * Une règle décidée une fois se perd si rien ne la vérifie. En septembre, les
 * seuils d'écran avaient été ramenés à cinq ; deux mois et cinq modules plus
 * tard, il y en avait quinze, sans que personne l'ait décidé. Ce fichier
 * compte ce que la charte encadre (docs/charte-graphique.md) et retient le
 * compte du jour :
 *
 *   - le compte monte : le test échoue, et dit quoi utiliser à la place ;
 *   - le compte baisse : le test échoue aussi, pour qu'on baisse le plafond
 *     d'autant, sinon la place gagnée se reremplirait.
 *
 * Comme une clé à cliquet, le compte ne tourne que dans un sens. Il n'y a pas
 * de grand nettoyage à faire : le désordre cesse de grossir, et il se résorbe
 * au fil des retouches.
 *
 * UN PLAFOND NE SE RELÈVE PAS pour faire passer un test. On corrige (un
 * jeton, un seuil de la charte), ou on en parle à Clément : relever un
 * plafond est une décision de charte, pas une retouche.
 *
 * Le poids du paquet d'entrée a son propre garde, au build : `budgetPaquet`
 * dans vite.config.js.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, test } from "vitest";
import { PAGES, imagesDePage, vagues } from "../src/lib/prechargement.js";

/* ── Les plafonds (comptes du 13/11/2026) ───────────────────────────────── */

const PLAFONDS = {
  // Couleurs écrites en dur hors de tokens.css : utiliser un jeton
  // (`var(--lamp)`, `var(--ink)`, `var(--edge)`…) ou en créer un dans tokens.css.
  couleursHex: 687,
  couleursRgb: 575,
  // Tailles de police distinctes : reprendre une taille déjà utilisée.
  taillesPolice: 72,
  // Valeurs de z-index distinctes : reprendre un étage existant.
  zIndex: 30,
  // `prefers-reduced-motion` dans les feuilles : le site anime par défaut,
  // c'est `[data-mouvement="reduit"]` (réglage du profil) qui coupe.
  mouvementSysteme: 2,
};

/** Les seuils d'écran de la charte (« Paliers d'écran »). */
const SEUILS = {
  "max-width": [400, 720, 860, 900, 1180],
  "min-width": [721, 861, 1024],
  "max-height": [500],
  "min-height": [501, 680],
};

/**
 * Les seuils hérités, hors charte, posés avant ce garde. On n'en ajoute
 * jamais ; quand le dernier usage de l'un d'eux disparaît, il sort de la liste.
 */
const SEUILS_HERITES = {
  "max-width": [380, 480, 520, 560, 620, 640, 800, 1000, 1099, 1100],
  "min-width": [1100],
  "max-height": [560, 740],
  "min-height": [700],
};

/** Les seuls fichiers qui lisent la préférence de mouvement du système. */
const MOUVEMENT_JS = ["src/jeu/reglages.js", "src/mines/MinesDeKazim.jsx"];

/** Mémoire des images décodées, en Mo (src/lib/prechargement.js). */
const MEMOIRE = { coeur: 25, page: 20 };

/* ── Lecture ────────────────────────────────────────────────────────────── */

const racine = new URL("../", import.meta.url);
const lire = (chemin) => readFileSync(new URL(chemin, racine), "utf8");
const sansCommentaires = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");

const feuilles = Object.fromEntries(readdirSync(new URL("src/styles/", racine))
  .filter((f) => f.endsWith(".css")).sort()
  .map((f) => [f, sansCommentaires(lire(`src/styles/${f}`))]));
const tout = Object.values(feuilles).join("\n");
// Les jetons sont l'endroit où les couleurs s'écrivent : tokens.css ne compte pas.
const horsJetons = Object.entries(feuilles).filter(([f]) => f !== "tokens.css").map(([, s]) => s).join("\n");

const nombre = (motif, texte) => (texte.match(motif) || []).length;
const distinctes = (motif, texte) => new Set([...texte.matchAll(motif)].map((m) => m[1].trim().toLowerCase())).size;

/** Un compte à cliquet : ni plus (on corrige), ni moins (on baisse le plafond). */
function cliquet(compte, cle, conseil) {
  const plafond = PLAFONDS[cle];
  if (compte > plafond) {
    throw new Error(`${cle} : ${compte}, pour un plafond de ${plafond}. ${conseil} `
      + "Ne relevez pas le plafond pour faire passer le test.");
  }
  if (compte < plafond) {
    throw new Error(`${cle} : ${compte}, c'est mieux que le plafond (${plafond}). `
      + `Baissez PLAFONDS.${cle} à ${compte} dans tests/charte.test.js pour garder ce progrès.`);
  }
}

describe("charte : couleurs, tailles et étages", () => {
  test("pas de nouvelle couleur écrite en dur", () => {
    const conseil = "Utilisez un jeton de src/styles/tokens.css (var(--lamp), var(--ink), var(--edge)…), ou ajoutez-en un.";
    cliquet(nombre(/#[0-9a-fA-F]{3,8}\b/g, horsJetons), "couleursHex", conseil);
    cliquet(nombre(/rgba?\([^)]*\)/g, horsJetons), "couleursRgb", conseil);
  });

  test("pas de nouvelle taille de police", () => {
    cliquet(distinctes(/font-size:\s*([^;}\n]+)/g, tout), "taillesPolice",
      "Reprenez une taille déjà utilisée dans les feuilles.");
  });

  test("pas de nouvel étage de z-index", () => {
    cliquet(distinctes(/z-index:\s*([^;}\n]+)/g, tout), "zIndex",
      "Reprenez un étage déjà utilisé dans les feuilles.");
  });
});

describe("charte : paliers d'écran", () => {
  // Les requêtes de conteneur (@container) suivent une colonne, pas l'écran : hors charte, et permises.
  const requetes = [...tout.matchAll(/@media([^{]+)\{/g)].map((m) => m[1]);
  const utilises = {};
  for (const sorte of Object.keys(SEUILS)) {
    utilises[sorte] = new Set(requetes.flatMap((q) =>
      [...q.matchAll(new RegExp(`${sorte}:\\s*(\\d+)px`, "g"))].map((m) => Number(m[1]))));
  }

  test("aucun seuil hors de la charte", () => {
    for (const sorte of Object.keys(SEUILS)) {
      const permis = new Set([...SEUILS[sorte], ...SEUILS_HERITES[sorte]]);
      const nouveaux = [...utilises[sorte]].filter((n) => !permis.has(n)).sort((a, b) => a - b);
      expect(nouveaux, `${sorte} hors charte. Les paliers permis : ${SEUILS[sorte].join(", ")} px `
        + "(docs/charte-graphique.md, « Paliers d'écran ») ; pour un composant, une requête de conteneur.").toEqual([]);
    }
  });

  test("un seuil hérité qui ne sert plus sort de la liste", () => {
    for (const sorte of Object.keys(SEUILS_HERITES)) {
      const morts = SEUILS_HERITES[sorte].filter((n) => !utilises[sorte].has(n));
      expect(morts, `${sorte} : ces seuils hérités ne servent plus, retirez-les de SEUILS_HERITES`).toEqual([]);
    }
  });
});

describe("charte : le mouvement se règle au profil", () => {
  test("pas de nouvelle requête prefers-reduced-motion dans les feuilles", () => {
    cliquet(nombre(/prefers-reduced-motion/g, tout), "mouvementSysteme",
      "Le site anime par défaut : coupez avec [data-mouvement=\"reduit\"], que règle le profil.");
  });

  test("seul le réglage lit la préférence du système en JavaScript", () => {
    const sources = [];
    const parcourir = (dossier) => {
      for (const f of readdirSync(new URL(dossier, racine), { withFileTypes: true })) {
        if (f.isDirectory()) parcourir(`${dossier}${f.name}/`);
        else if (/\.jsx?$/.test(f.name)) sources.push(`${dossier}${f.name}`);
      }
    };
    parcourir("src/");
    const lecteurs = sources.filter((f) => lire(f).includes("prefers-reduced-motion")).sort();
    expect(lecteurs, "Lisez `mouvementReduit` (useJeu) ou <html data-mouvement> au lieu de la préférence du système.")
      .toEqual([...MOUVEMENT_JS].sort());
  });
});

describe("charte : mémoire du préchargement", () => {
  const mo = async (adresses) => {
    let octets = 0;
    for (const a of adresses) {
      const { width, height } = await sharp(a).metadata();
      octets += width * height * 4;
    }
    return octets / 1048576;
  };
  const sachets = readdirSync(new URL("src/extensions/", racine), { withFileTypes: true })
    .filter((d) => d.isDirectory()).map((d) => `src/extensions/${d.name}/sachet.webp`)
    .filter((f) => existsSync(new URL(f, racine)));

  test(`le cœur gardé décodé reste sous ${MEMOIRE.coeur} Mo`, async () => {
    const [coeur] = vagues("public/", sachets);
    expect(await mo(coeur), "Ce qui reste décodé toute la séance : n'y mettez que ce qui sert sur presque chaque page.")
      .toBeLessThan(MEMOIRE.coeur);
  });

  test(`les images décodées d'une page restent sous ${MEMOIRE.page} Mo`, async () => {
    for (const page of Object.keys(PAGES)) {
      for (const ecran of [() => true, () => false]) {
        expect(await mo(imagesDePage("public/", page, ecran)), `${page} : réduisez les dimensions des images, ou déclarez une variante d'écran (VARIANTES).`)
          .toBeLessThan(MEMOIRE.page);
      }
    }
  });
});
