/**
 * Préchargement des illustrations du site, pendant que le visiteur lit.
 *
 * Les pages chargées à la demande (Comptoir, Mines, Donjon, Expéditions,
 * Reliquaire) sont déjà préchargées au repos par la coque ; leurs images ne
 * l'étaient pas. Arriver sur une page lançait donc le téléchargement de son
 * bandeau et de ses portraits, puis leur décodage : un court instant sans
 * image, visible surtout sur les bandeaux en fond. GitHub Pages ne garde en
 * cache que dix minutes, si bien que le délai revenait à chaque visite.
 *
 * Trois gestes, du plus coûteux en mémoire au moins coûteux (1.1.2) :
 *
 * 1. **Le cœur** (cadres, dos, sachets) sert sur presque chaque page : il est
 *    téléchargé, décodé (`decode()`) et gardé. Un navigateur peut jeter une
 *    image décodée qu'aucune référence ne retient.
 * 2. **Le reste** est seulement téléchargé, par vagues : le fichier entre
 *    dans le cache du navigateur, rien n'est décodé ni gardé. Avant, les 64
 *    images étaient décodées et retenues toute la séance, bureau et téléphone
 *    confondus : 89 Mo de mémoire, dont un téléphone se passe mal.
 * 3. **La page visée** est décodée au moment où le joueur approche son lien
 *    (survol, appui, focus) : `preparerPage`. Elle arrive avec ses images
 *    prêtes, et seule une page à la fois occupe la mémoire.
 *
 * Les images qui n'existent que pour une largeur d'écran (`VARIANTES`) ne
 * sont demandées que sur l'écran qui les affiche.
 *
 * La liste est tenue à la main ; tests/prechargement.test.js vérifie que
 * chaque fichier existe et que chaque dossier listé l'est en entier.
 */
export const DOSSIERS = {
  expeditions: ["bandeau", "camp-vide", "maitre-route", "marqueur"],
  reliquaire: ["bandeau", "gardien", "reliquaire", "vestige"],
  missions: ["bodegue", "bodegue-billet", "bodegue-content", "bodegue-malicieux", "bodegue-semaine", "bodegue-serein",
    "decor-mur", "decor-table", "decor-tel-mur", "decor-tel-table"],
  comptoir: ["conservateur", "eloi", "gaspard", "hector", "lise", "mirko", "nassim", "oriane", "sorelle", "voren", "ysee"],
  kazim: ["benediction-filon", "contrat-courtage", "elementaire-faille", "etais-renforces", "fanal-huile",
    "foreuse-vapeur", "golem-schiste", "kobold-deserteur", "lentille-quartz", "machine-kazim", "mineur-nain",
    "pioche-acier", "pioche-fer", "pioche-kazim", "pioche-resonante", "porte-fanal", "rails-bascule",
    "serment-rookerie", "sourciere-etoile", "tamis-mailles",
    // Tafix, le Fossoyeur et sa grotte (refonte des Mines, 07/10/2026).
    "tafix", "tafix-malicieux", "tafix-panique", "tafix-ebloui", "fossoyeur", "fossoyeur-eveille",
    "faveur-fond", "faveur-fond-mobile"],
};

/** Les cadres et le dos des cartes, présents sur presque chaque page. */
export const RACINE = ["carte-cadre", "carte-dos", "carte-cadre-fullart"];

/**
 * Les images propres à une largeur d'écran. `etroit` est la requête sous
 * laquelle la page affiche `siEtroit` à la place de `sinon` : la même que
 * dans la feuille de style ou le `<picture>` qui les choisit
 * (src/styles/missions.css, src/mines/Personnages.jsx).
 */
export const VARIANTES = [
  { dossier: "missions", etroit: "(max-width: 720px)",
    siEtroit: ["decor-tel-mur", "decor-tel-table"], sinon: ["decor-mur", "decor-table"] },
  { dossier: "kazim", etroit: "(max-width: 900px)",
    siEtroit: ["faveur-fond-mobile"], sinon: ["faveur-fond"] },
];

/** Les dossiers d'images de chaque page, pour `preparerPage`. */
export const PAGES = {
  "/expeditions": ["expeditions"],
  "/reliquaire": ["reliquaire"],
  "/missions": ["missions"],
  "/comptoir": ["comptoir"],
  "/mines": ["kazim"],
};

const chemin = (base, dossier, nom) => `${base}${dossier ? `${dossier}/` : ""}${nom}.webp`;

/** L'écran répond-il à cette requête ? `null` si on ne peut pas le savoir. */
function ecran(requete) {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return null;
  return window.matchMedia(requete).matches;
}

/**
 * Les images qu'on ne demande pas sur cet écran (« dossier/nom »).
 * `correspond(requete)` dit si l'écran y répond ; `null` (inconnu) ne retire
 * rien : mieux vaut une image de trop qu'une image qui manque.
 */
export function ecartees(correspond = ecran) {
  const hors = new Set();
  for (const v of VARIANTES) {
    const etroit = correspond(v.etroit);
    if (etroit === null || etroit === undefined) continue;
    for (const n of etroit ? v.sinon : v.siEtroit) hors.add(`${v.dossier}/${n}`);
  }
  return hors;
}

/**
 * Les vagues, dans l'ordre : ce qui se voit en arrivant d'abord, les effets
 * en dernier. La première est le cœur (décodé et gardé), les suivantes sont
 * seulement téléchargées. Sans `correspond`, rien n'est écarté.
 */
export function vagues(base, extra = [], correspond = () => null) {
  const hors = ecartees(correspond);
  const d = (k, noms = DOSSIERS[k]) => noms.filter((n) => !hors.has(`${k}/${n}`)).map((n) => chemin(base, k, n));
  return [
    [...RACINE.map((n) => chemin(base, "", n)), ...extra],
    [...d("expeditions", ["bandeau", "maitre-route", "camp-vide"]), ...d("reliquaire", ["bandeau", "gardien", "reliquaire", "vestige"])],
    [...d("comptoir"), ...d("missions")],
    [...d("kazim"), ...d("expeditions", ["marqueur"])],
  ];
}

/** Les images d'une page, pour cet écran. Vide si la page n'en précharge pas. */
export function imagesDePage(base, page, correspond = ecran) {
  const hors = ecartees(correspond);
  return (PAGES[page] || []).flatMap((k) => DOSSIERS[k]
    .filter((n) => !hors.has(`${k}/${n}`)).map((n) => chemin(base, k, n)));
}

/** Données restreintes ou connexion lente : on laisse le navigateur faire à la demande. */
function economie() {
  const c = typeof navigator !== "undefined" ? navigator.connection : null;
  return !!(c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || "")));
}

/** Le cœur : décodé, et gardé pour que le navigateur ne le jette pas. */
const gardees = [];

/** Télécharge, décode et range l'image dans `ou`. */
function decoder(url, ou) {
  const img = new Image();
  img.decoding = "async";
  img.src = url;
  ou.push(img);
  return (img.decode ? img.decode() : Promise.resolve()).catch(() => {});
}

/** Les téléchargements en cours : tenus jusqu'à leur fin, puis relâchés. */
const enCours = new Set();

/**
 * Télécharge sans décoder ni garder : une fois le fichier arrivé, il est dans
 * le cache du navigateur et l'objet est relâché. Une image, et non `fetch` :
 * la requête est exactement celle que fera la page.
 */
function telecharger(url) {
  return new Promise((fini) => {
    const img = new Image();
    img.fetchPriority = "low";
    enCours.add(img);
    img.onload = img.onerror = () => { enCours.delete(img); fini(); };
    img.src = url;
  });
}

/**
 * Lance le préchargement. Une vague attend la précédente, pour ne pas
 * disputer la bande passante à ce que la page en cours demande elle-même.
 * `extra` : d'autres adresses du cœur (les visuels des sachets).
 */
export async function precharger(base, extra = [], { annule = () => false } = {}) {
  if (economie()) return;
  const [coeur, ...reste] = vagues(base, extra, ecran);
  if (annule()) return;
  await Promise.all(coeur.map((url) => decoder(url, gardees)));
  for (const v of reste) {
    if (annule()) return;
    await Promise.all(v.map(telecharger));
  }
}

/** La page dont les images sont décodées en ce moment : une seule à la fois. */
let prete = { page: null, images: [] };

/**
 * Le joueur approche le lien d'une page (survol, appui, focus) : ses images
 * sont décodées maintenant, pour qu'elle s'affiche complète. Celles de la
 * page préparée avant sont relâchées. Sans effet pour une page qui n'a pas
 * d'images listées, déjà préparée, ou en données restreintes.
 */
export function preparerPage(base, page) {
  if (!PAGES[page] || prete.page === page || economie()) return;
  if (typeof Image !== "function") return;
  const images = [];
  prete = { page, images };
  for (const url of imagesDePage(base, page)) decoder(url, images);
}

/** Pour les tests : la page préparée et le nombre d'images qu'elle tient. */
export const _prete = () => ({ page: prete.page, n: prete.images.length });
