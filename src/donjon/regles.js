/**
 * Le Donjon : les règles du donjon, sans React ni navigateur.
 *
 * Tout ce qui décide — la carte d'un étage, les unités, l'ordre
 * d'initiative, les dégâts, l'intelligence des adversaires, les stratégies
 * du combat automatique, les rencontres et le butin — vit ici, en fonctions
 * qu'on appelle avec un tirage (`rng`) en paramètre. L'interface
 * (`Donjon.jsx`) ne fait qu'afficher et animer ; les tests rejouent des
 * descentes entières sans navigateur.
 *
 * La partie est un objet simple, sérialisable tel quel : elle part dans la
 * sauvegarde du jeu entre deux salles, pour qu'un onglet fermé ne coûte pas
 * la tentative du jour. Le combat, lui, n'est pas sauvé en cours de route :
 * rechargé au milieu, il reprend à son premier tour, équipe comprise.
 */
import { DONJON } from "../config/tiers.js";
import { construirePool, deduireGrades } from "../lib/roster.js";
import { bonusNiveau } from "./experience.js";
import { cleArtefact, cumuler, effetsArtefact, effetsSource, sourceDe } from "./pouvoirs.js";
import ROLES_CARTES from "./roles-cartes.json" with { type: "json" };

/* ── Tirage reproductible ────────────────────────────────────────────── */

export function tirage(graine) {
  let a = graine >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return r;
}
export const hacher = (s) => {
  let h = 2166136261;
  for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
};
/** Le donjon du jour : même carte pour tous les joueurs, tirée de la date locale. */
// Le préfixe garde l'ancien nom du module : le changer changerait le donjon
// de tous les joueurs au milieu de la journée. Il n'apparaît nulle part.
export const graineDuJour = (jour) => hacher(`profondeurs-${jour}`);

/**
 * Deux donjons :
 *
 * - **le donjon du jour** : trois étages, la même carte pour tous, une
 *   descente par jour. C'est lui qui paie le mieux ;
 * - **le donjon infini** : une graine neuve à chaque descente, des étages sans
 *   fin, de plus en plus durs (les adversaires montent avec l'étage, sans
 *   plafond). On y revient autant qu'on veut, mais il paie moins, en butin
 *   comme en expérience. Le plus profond étage nettoyé fait le record.
 */
export const MODES = {
  jour: { nom: "Donjon du jour", etages: 3 },
  infini: { nom: "Donjon infini", etages: Infinity },
};
export const etagesDe = (partie) => (MODES[partie.mode] || MODES.jour).etages;
/** Une graine pour une descente infinie : jamais deux fois la même. */
export const graineInfinie = (t = Date.now(), r = Math.random) => hacher(`infini-${t}-${Math.floor(r() * 1e9)}`);

const choisir = (r, l) => l[Math.floor(r() * l.length)];
const entre = (r, a, b) => a + Math.floor(r() * (b - a + 1));
function tirer(r, poids) {
  const e = Object.entries(poids).filter(([, v]) => v > 0);
  let x = r() * e.reduce((s, [, v]) => s + v, 0);
  for (const [k, v] of e) { x -= v; if (x <= 0) return k; }
  return e[e.length - 1][0];
}
const parmiPalier = (r, l, tier) => { const f = l.filter((c) => c.tier === tier); return choisir(r, f.length ? f : l); };

/* ── Les cartes ─────────────────────────────────────────────────────── */

/** Repères qui font d'un PNJ un adversaire : le bestiaire et la pègre. */
export const HOSTILES = new Set(["Créature", "Animal", "Criminel"]);

/**
 * Factions qui ne se battent jamais contre l'équipe : celles de la
 * campagne, du côté des joueurs. Les PNJ des autres factions peuvent se
 * dresser en travers du chemin, avec le rôle et la capacité de leur
 * archétype — un médecin ennemi soigne les siens, un sorcier balaie
 * l'équipe. À ajuster ici si une faction change de camp.
 */
export const FACTIONS_AMIES = new Set(["Troupe", "Caravane", "Aventurier"]);

/**
 * Les cartes des extensions ouvertes, rangées pour le donjon : les alliés
 * possibles, les adversaires, les lieux (les salles) et les artéfacts
 * (les reliques). Chaque carte garde son extension : c'est elle qui dit où
 * chercher le portrait.
 */
export function cartesDonjon(extensions) {
  const toutes = [], promos = [];
  for (const ext of extensions) {
    if (!["ouvert", "promo"].includes(ext.statut) || !ext.roster) continue;
    const pool = construirePool(ext.roster.lignes, deduireGrades(ext.roster.lignes));
    const dest = ext.statut === "promo" ? promos : toutes;
    for (const t of ["commun", "peucommun", "rare", "legendaire"]) {
      for (const c of pool[t] || []) dest.push({ ...c, ext: ext.id });
    }
  }
  // Les cartes promo (extension Saison) ne servent qu'à qui les possède :
  // compagnons, source de pouvoir, relique de ses propres descentes. Elles
  // restent hors des listes communes, d'où viennent adversaires, rivaux,
  // recrues, lieux des étages et reliques de tout le monde.
  const promo = {
    toutes: promos,
    allies: promos.filter((c) => c.type === "pnj" && !HOSTILES.has(c.rep1)),
    lieux: promos.filter((c) => c.type === "lieu"),
    artefacts: promos.filter((c) => c.type === "artefact"),
  };
  return {
    promo,
    toutes,
    allies: toutes.filter((c) => c.type === "pnj" && !HOSTILES.has(c.rep1)),
    monstres: toutes.filter((c) => c.type === "pnj" && HOSTILES.has(c.rep1)),
    rivaux: toutes.filter((c) => c.type === "pnj" && !HOSTILES.has(c.rep1) && !FACTIONS_AMIES.has(c.rep3)),
    lieux: toutes.filter((c) => c.type === "lieu"),
    artefacts: toutes.filter((c) => c.type === "artefact"),
  };
}

/* ── Rôles et unités ─────────────────────────────────────────────────── */

const BASE = { commun: { pv: 10, atq: 3 }, peucommun: { pv: 13, atq: 4 }, rare: { pv: 17, atq: 5 }, legendaire: { pv: 23, atq: 7 } };
const INI_PALIER = { commun: 0, peucommun: 1, rare: 2, legendaire: 3 };

/**
 * Les rôles. Chacun donne un passif, une initiative de base et sa technique
 * d'origine (`tech`, une clé de COMPETENCES). Le geste d'origine est
 * l'attaque, pour tous.
 */
export const ROLES = {
  garde: { nom: "Garde", ini: 2, passif: "Armure 1", tech: "provoc" },
  frappeur: { nom: "Frappeur", ini: 5, passif: "+1 ATQ", tech: "lourde" },
  tireur: { nom: "Tireur", ini: 7, passif: "Agit tôt", tech: "vise" },
  soigneur: { nom: "Soigneur", ini: 3, passif: "", tech: "soin" },
  mage: { nom: "Mage", ini: 4, passif: "", tech: "vague" },
  meneur: { nom: "Meneur", ini: 4, passif: "", tech: "galva" },
  debrouillard: { nom: "Débrouillard", ini: 5, passif: "+10 % de butin", tech: "coupbas" },
  artificier: { nom: "Artificier", ini: 3, passif: "Ouvrage solide : ses remparts tiennent un tour de plus", tech: "rempart" },
  intendant: { nom: "Intendant", ini: 3, passif: "Repos +25 %", tech: "ravit" },
};

/**
 * Les compétences. Une carte en porte deux : un **geste** (compétence 1, sans
 * recharge, ce qu'elle fait quand elle ne fait rien d'autre) et une
 * **technique** (compétence 2, avec sa recharge). Les deux se changent contre
 * des vestiges depuis la bibliothèque (voir fiches.js).
 *
 * - `cd` : tours de l'unité à attendre avant de la rejouer ;
 * - `cible` : "e" un adversaire, "a" un allié, null personne à désigner ;
 * - `roles` : ceux pour qui elle est naturelle, à moitié prix ;
 * - `reservee` : elle n'est ouverte qu'à ces rôles-là. Ce sont les soins :
 *   ouverts à tous, chaque équipe prenait trois soigneurs, et un soin donné
 *   à la meilleure carte faisait passer les trois gardiens de 29 % à 56 %
 *   (scripts/audit-donjon.mjs) ;
 * - `etoile` : ce qu'elle devient une fois étoilée (voir ETOILE).
 *
 * Les neuf techniques d'origine gardent leurs chiffres d'avant : une carte
 * qu'on ne touche pas se bat exactement comme avant.
 */
export const COMPETENCES = {
  /* Gestes */
  attaque: { place: "geste", nom: "Attaquer", cd: 0, cible: "e", roles: [],
    aide: "Dégâts ×1 sur une cible", etoile: "Dégâts ×1,45" },
  estoc: { place: "geste", nom: "Estoc", cd: 0, cible: "e", roles: ["tireur", "debrouillard", "frappeur"],
    aide: "Dégâts ×0,85 qui ignorent l'armure", etoile: "Dégâts ×1,25 qui ignorent l'armure" },
  entaille: { place: "geste", nom: "Entaille", cd: 0, cible: "e", roles: ["debrouillard", "frappeur"],
    aide: "Dégâts ×0,6, et la cible saigne deux tours (40 % de l'ATQ à chacun de ses tours)", etoile: "Dégâts ×0,85, saignement de trois tours à 65 %" },
  bouclier: { place: "geste", nom: "Coup de bouclier", cd: 0, cible: "e", roles: ["garde", "artificier"],
    aide: "Dégâts ×0,7, et armure +2 jusqu'à son prochain tour", etoile: "Dégâts ×1, et armure +4" },
  double: { place: "geste", nom: "Double frappe", cd: 0, cible: "e", roles: ["frappeur", "tireur"],
    aide: "Deux coups ×0,55 sur la même cible", etoile: "Deux coups ×0,8" },
  secours: { place: "geste", nom: "Main secourable", cd: 0, cible: "e", roles: ["soigneur", "intendant", "meneur"], reservee: true,
    aide: "Dégâts ×0,5, et l'allié le plus blessé reprend le tiers de l'ATQ en PV", etoile: "Dégâts ×0,7, et soin de la moitié de l'ATQ" },
  ripostee: { place: "geste", nom: "Garde haute", cd: 0, cible: "e", roles: ["garde", "frappeur"],
    aide: "Dégâts ×0,8 ; jusqu'à son prochain tour, rend son ATQ à qui le frappe", etoile: "Dégâts ×1,15, et rend 1,5 fois son ATQ" },
  trait: { place: "geste", nom: "Trait de brume", cd: 0, cible: "e", roles: ["mage", "tireur"],
    aide: "Dégâts ×0,7 sur la cible et sur un autre adversaire", etoile: "Dégâts ×1 sur les deux" },

  /* Techniques d'origine */
  provoc: { place: "tech", nom: "Provocation", cd: 3, cible: null, roles: ["garde"],
    aide: "Attire tous les coups jusqu'à son prochain tour, armure +2", etoile: "Armure +5, recharge 2" },
  lourde: { place: "tech", nom: "Frappe lourde", cd: 2, cible: "e", roles: ["frappeur"],
    aide: "Dégâts ×1,9 sur une cible", etoile: "Dégâts ×2,75, recharge 1" },
  vise: { place: "tech", nom: "Tir visé", cd: 2, cible: "e", roles: ["tireur"],
    aide: "Dégâts ×1,6, ignore l'armure", etoile: "Dégâts ×2,3, ignore l'armure, recharge 1" },
  soin: { place: "tech", nom: "Soin", cd: 0, cible: "a", roles: ["soigneur"], reservee: true,
    aide: "Rend ATQ + 2 PV à un allié", etoile: "Rend 1,45 × (ATQ + 2) PV" },
  vague: { place: "tech", nom: "Vague de brume", cd: 1, cible: null, roles: ["mage"],
    aide: "Frappe tous les adversaires", etoile: "Dégâts ×1,45 sur tous, sans recharge" },
  galva: { place: "tech", nom: "Galvaniser", cd: 2, cible: null, roles: ["meneur"],
    aide: "+3 ATQ à toute l'équipe pendant trois tours", etoile: "+5 ATQ, recharge 1" },
  coupbas: { place: "tech", nom: "Coup bas", cd: 2, cible: "e", roles: ["debrouillard"],
    aide: "Dégâts ×1,4, et chaparde quelques PO", etoile: "Dégâts ×2, butin doublé, recharge 1" },
  rempart: { place: "tech", nom: "Rempart", cd: 2, cible: null, roles: ["artificier"],
    aide: "Armure +3 à toute l'équipe pendant deux tours", etoile: "Armure +5, recharge 1" },
  ravit: { place: "tech", nom: "Ravitaillement", cd: 2, cible: null, roles: ["intendant"], reservee: true,
    aide: "Rend ATQ PV à toute l'équipe", etoile: "Rend 1,45 × ATQ PV, recharge 1" },

  /* Techniques nouvelles */
  execution: { place: "tech", nom: "Exécution", cd: 3, cible: "e", roles: ["frappeur", "debrouillard"],
    aide: "Dégâts ×1,4, triplés si la cible a moins de 35 % de ses PV", etoile: "Dégâts ×2 (×6 sous 35 %), recharge 2" },
  marque: { place: "tech", nom: "Marque du chasseur", cd: 3, cible: "e", roles: ["tireur", "meneur"],
    aide: "Dégâts ×1 ; la cible prend +60 % de dégâts pendant deux tours", etoile: "Dégâts ×1,45, +90 % de dégâts subis, recharge 2" },
  souffle: { place: "tech", nom: "Second souffle", cd: 4, cible: null, roles: ["soigneur", "intendant"], reservee: true,
    aide: "Relève le compagnon à terre le plus solide à 40 % de ses PV ; sinon, soigne le plus blessé de 40 %", etoile: "65 % au lieu de 40 %, recharge 3" },
  tempete: { place: "tech", nom: "Tempête", cd: 4, cible: null, roles: ["mage"],
    aide: "Dégâts ×1,25 sur tous les adversaires", etoile: "Dégâts ×1,8 sur tous, recharge 3" },
  ralliement: { place: "tech", nom: "Cri de ralliement", cd: 3, cible: null, roles: ["meneur"],
    aide: "+2 ATQ à toute l'équipe pendant deux tours, et les recharges des autres baissent de deux tours", etoile: "+3 ATQ, et toutes les recharges remises à zéro, recharge 2" },
  piege: { place: "tech", nom: "Piège à mâchoires", cd: 3, cible: "e", roles: ["artificier", "debrouillard"],
    aide: "Dégâts ×0,8 ; la cible perd son prochain tour (un gardien y résiste)", etoile: "Dégâts ×1,15, recharge 2" },
  voile: { place: "tech", nom: "Voile de brume", cd: 3, cible: "a", roles: ["mage", "garde"],
    aide: "Un allié ne peut plus être touché jusqu'à son prochain tour", etoile: "Le voile soigne aussi 30 % des PV, recharge 2" },
  /* Les remparts de l'artificier (1.1.1), réservés à son rôle : l'armure
     (Rempart, ci-dessus), l'esquive et le renvoi. Chiffres : REMPARTS. */
  fumigene: { place: "tech", nom: "Boule fumigène", cd: 2, cible: null, roles: ["artificier"], reservee: true,
    aide: "L'esquive de toute l'équipe passe à 50 % pendant deux tours (sans s'ajouter à une autre esquive)", etoile: "60 % d'esquive, recharge 1" },
  epines: { place: "tech", nom: "Mur d'épines", cd: 3, cible: null, roles: ["artificier"], reservee: true,
    aide: "Armure +2 à toute l'équipe pendant deux tours, et qui la frappe se prend autant de dégâts qu'il en fait", etoile: "Armure +3, renvoie 150 % des dégâts, recharge 2" },
  drain: { place: "tech", nom: "Lame vampire", cd: 2, cible: "e", roles: ["frappeur", "mage"],
    aide: "Dégâts ×1,3, et rend la moitié des dégâts en PV", etoile: "Dégâts ×1,9, recharge 1" },
};
for (const [id, k] of Object.entries(COMPETENCES)) k.id = id;
// `cap` : la technique d'origine, telle que l'appelaient les versions d'avant.
for (const R of Object.values(ROLES)) R.cap = COMPETENCES[R.tech];

/**
 * L'étoile. Une ligne étoilée est figée — on ne la modifie plus — et gagne :
 * ATQ ×1,35 ; INI +3 et un tour de plus au premier tour de chaque combat ;
 * une compétence ×1,45 en puissance (dégâts, soins) et un tour de recharge en
 * moins. Mesuré (audit du Donjon) : une étoile seule porte les trois gardiens
 * de 29 % à 35-40 % ; quatre sur la même carte, autour de 60 %. Elle coûte un exemplaire rainbow en trop de la carte (voir fiches.js).
 */
export const ETOILE = { puissance: 1.45, atq: 1.35, ini: 3 };

/** Le geste et la technique d'une unité ; les parties d'avant n'en portaient pas. */
export const gesteDe = (u) => (COMPETENCES[u.geste]?.place === "geste" ? u.geste : "attaque");
export const techDe = (u) => (COMPETENCES[u.tech]?.place === "tech" ? u.tech : ROLES[u.role]?.tech || null);
const etoileSur = (u, id) => (id === gesteDe(u) && !!u.etoiles?.geste) || (id === techDe(u) && !!u.etoiles?.tech);
/** La recharge réelle d'une technique pour cette unité, étoile comprise. */
/**
 * Les remparts de l'artificier (Rempart, Boule fumigène, Mur d'épines) :
 * ce qu'ils valent, et combien de tours ils tiennent. Décomptés à chaque
 * nouveau tour : 2, c'est la fin du tour en cours et le suivant. Le passif
 * de l'artificier (« Ouvrage solide ») ajoute un tour à ceux qu'il pose ;
 * posé par une autre carte, le Rempart garde ses deux tours.
 *
 * Mesuré (1.1.1, trois peu communes + un artificier peu commun, 2 000
 * descentes) : 16 % de descentes complètes avant ; avec le passif, 23-24 %
 * au Rempart, 22 % à la Boule fumigène, 23 % au Mur d'épines. L'esquive ne
 * s'use pas en profondeur, l'armure si : la fumée est le rempart de l'infini.
 */
export const REMPARTS = {
  fumigene: { esquive: 0.5, esquiveEtoile: 0.6 },
  epines: { armure: 2, armureEtoile: 3, renvoi: 1, renvoiEtoile: 1.5 },
};
export const tenueRempart = (u) => (u.role === "artificier" ? 3 : 2);
export const rechargeDe = (u, id) => Math.max(0, (COMPETENCES[id]?.cd || 0) - (etoileSur(u, id) ? 1 : 0));

export const TRAITS = {
  rapide: { nom: "Rapide", aide: "Agit tôt dans le tour" },
  fourbe: { nom: "Fourbe", aide: "25 % de coup critique, achève le plus faible" },
  brute: { nom: "Coriace", aide: "PV augmentés de 20 %" },
};

/**
 * Le rôle d'un allié vient de son premier repère (l'archétype du roster).
 * Les classes de D&D gardent leur emploi : le moine se bat à mains nues, il
 * frappe ; il ne soigne pas.
 */
export function roleDe(rep1) {
  const s = String(rep1 || "").toLowerCase();
  if (/infantrie|infanterie|paladin|lancier|chef de clan/.test(s)) return "garde";
  if (/guerrier|combattant|barbare|champion|cavalerie|assassin|roublard|sportif|mineur|moine/.test(s)) return "frappeur";
  if (/archer|archère|éclaireur|rodeur|rôdeur|explorateur|coursi/.test(s)) return "tireur";
  if (/médecin|clerc|infirm|herbor|shaman|chaman|druide/.test(s)) return "soigneur";
  if (/sorcier|magicien|scorceleur|enchanteresse/.test(s)) return "mage";
  if (/souverain|prince|noble|conseiller|ambassadeur|barde/.test(s)) return "meneur";
  // Ceux qui bâtissent protègent ; ceux qui nourrissent requinquent.
  if (/forgeron|ingénieur|ingenieur|bricol|charpentier|architecte|artisan|géologue|geologue/.test(s)) return "artificier";
  if (/cuisini|aubergiste|intendant|brasseu|porteu/.test(s)) return "intendant";
  return "debrouillard";
}

/**
 * Le rôle d'une carte : celui que `roles-cartes.json` lui impose, sinon celui
 * de son archétype. Le fichier se modifie à la main ; le roster, lui, est
 * produit par `npm run roster` et serait écrasé.
 */
export const IMPOSES = ROLES_CARTES.roles || {};
export const roleCarte = (c) => {
  const r = c && IMPOSES[`${c.ext}:${c.id}`];
  return r && ROLES[r] ? r : roleDe(c?.rep1);
};
/**
 * Le geste et la technique d'origine d'une carte : ceux que
 * `roles-cartes.json` lui donne (`competences`, les cartes promo du Solstice),
 * sinon l'attaque et la technique de son rôle.
 */
const ORIGINES = ROLES_CARTES.competences || {};
export const origineCarte = (c, place) => {
  const id = c && ORIGINES[`${c.ext}:${c.id}`]?.[place];
  if (id && COMPETENCES[id]?.place === place) return id;
  return place === "geste" ? "attaque" : ROLES[roleCarte(c)].tech;
};

/** Une carte, sans ce dont le donjon n'a pas besoin : c'est ce qui part dans la sauvegarde. */
const legere = (c) => ({ id: c.id, num: c.num, nom: c.nom, type: c.type, tier: c.tier, rep1: c.rep1, race: c.race, rep3: c.rep3, citation: c.citation, ext: c.ext });

/** Les états qu'un combat pose sur une unité, remis à zéro au suivant. */
const ETATS = { provoque: 0, galva: 0, galvaVal: 0, rempart: 0, rempartVal: 0, fumee: 0, fumeeVal: 0, epines: 0, epinesVal: 0, epinesArm: 0, armureProvoc: 0, parade: 0, riposte: 0,
  voile: 0, marque: 0, marqueVal: 0, marqueDe: -1, galvaDe: -1, saigne: 0, saigneD: 0, etourdi: 0, vengeance: 0, elan: 0 };

/**
 * Un compagnon. `niveau` vient de son expérience (voir experience.js) ;
 * `fiche`, de ce que le joueur a acheté pour la carte (voir fiches.js) :
 * rangs d'ATQ et d'INI, geste et technique choisis, lignes étoilées.
 */
export function allie(partie, c, niveau = 1, fiche = null) {
  const b = BASE[c.tier] || BASE.commun, role = roleCarte(c);
  const bn = bonusNiveau(niveau);
  const f = fiche || {}, et = f.etoiles || {};
  let pv = b.pv + bn.pv, atq = b.atq + bn.atq;
  if (role === "garde") pv = Math.round(pv * 1.3);
  if (role === "frappeur") atq += 1;
  if (["soigneur", "debrouillard", "mage", "intendant"].includes(role)) pv = Math.round(pv * 0.9);
  atq += f.atq || 0;
  if (et.atq) atq = Math.round(atq * ETOILE.atq);
  let ini = ROLES[role].ini + (INI_PALIER[c.tier] || 0) + (f.ini || 0);
  if (et.ini) ini += ETOILE.ini;
  const u = { uid: partie.uid++, c: legere(c), camp: "a", role, pvMax: pv, pv, atq, niveau, xp: 0,
    ini, ko: false, cd: 0, ...ETATS };
  // Ce que la fiche a choisi, sinon l'origine de la carte (celle du rôle, sauf exception).
  const geste = COMPETENCES[f.geste]?.place === "geste" ? f.geste : origineCarte(c, "geste");
  const tech = COMPETENCES[f.tech]?.place === "tech" ? f.tech : origineCarte(c, "tech");
  if (geste !== "attaque") u.geste = geste;
  if (tech !== ROLES[role].tech) u.tech = tech;
  const etoiles = Object.fromEntries(Object.entries(et).filter(([, v]) => v));
  if (Object.keys(etoiles).length) u.etoiles = etoiles;
  return u;
}
/**
 * Un adversaire. Le bestiaire et la pègre portent un trait (rapide, fourbe,
 * coriace) ; un PNJ d'une faction rivale porte le rôle de son archétype, et
 * sa capacité, comme un compagnon.
 */
export function monstre(partie, c, etage, mult = 1) {
  const dif = partie.difficulte ?? 1;
  const b = BASE[c.tier] || BASE.commun;
  const hostile = HOSTILES.has(c.rep1);
  const role = hostile ? (c.rep1 === "Animal" ? "rapide" : c.rep1 === "Criminel" ? "fourbe" : "brute") : roleCarte(c);
  let pvMax = Math.round(b.pv * (0.9 + 0.4 * etage) * (role === "brute" || role === "garde" ? 1.2 : 1) * mult * dif);
  if (!hostile && ["soigneur", "mage", "debrouillard", "intendant"].includes(role)) pvMax = Math.round(pvMax * 0.9);
  const atq = Math.max(1, Math.round((Math.round(b.atq * 0.85) + Math.round((etage - 1) * 1.4) + (mult > 1.5 ? 2 : mult > 1 ? 1 : 0) + (role === "frappeur" ? 1 : 0)) * dif));
  const ini = (hostile ? { rapide: 7, fourbe: 5, brute: 3 }[role] : ROLES[role].ini) + (INI_PALIER[c.tier] || 0);
  return { uid: partie.uid++, c: legere(c), camp: "e", role, pvMax, pv: pvMax, atq, ini, ko: false, cd: 0, ...ETATS };
}

export const vivants = (l) => l.filter((u) => !u.ko);

/** Ce que les artéfacts, les reliques et l'autel donnent à toute l'équipe. */
export const BONUS_ARTEFACT = { commun: { pv: 2, atq: 0 }, peucommun: { pv: 0, atq: 1 }, rare: { pv: 3, atq: 1 }, legendaire: { pv: 5, atq: 2 } };
export function bonusEquipe(partie) {
  let atq = partie.benediction || 0, pv = 0;
  for (const a of [partie.artefact, ...partie.reliques].filter(Boolean)) {
    const b = BONUS_ARTEFACT[a.tier] || BONUS_ARTEFACT.commun;
    atq += b.atq; pv += b.pv;
  }
  return { atq, pv };
}
/* ── Pouvoirs : source de pouvoir et artéfacts (voir pouvoirs.js) ─────── */

/** Les effets d'un camp : l'équipe a sa source et ses reliques ; l'adversaire, la relique qu'il porte. */
export function effetsCamp(partie, C, camp) {
  if (camp === "a") return [...(partie.source?.effets || []), ...[partie.artefact, ...partie.reliques].filter(Boolean).flatMap(effetsArtefact)];
  return C?.relique && !C.annulee ? effetsArtefact(C.relique) : [];
}
/*
 * Les reliques s'additionnent entre elles, doublons compris, sous les
 * plafonds des mécaniques (19/11/2026, Clément : « seule la plus forte »
 * gâchait les doublons). Ce qui borne : huit reliques au plus (RELIQUES_MAX)
 * et les plafonds (src/donjon/pouvoirs.js). Mesure à 120 descentes infinies :
 * un gardien de plus en médiane chez les meilleurs, 5 à 12 % de PO.
 */
// L'équipe change de pouvoirs quand elle trouve une relique, pas plus souvent :
// on garde la somme tant que la liste des reliques n'a pas bougé.
const memoEquipe = new WeakMap();
export function modsEquipe(partie) {
  const cle = `${partie.reliques.length}|${partie.artefact?.id || ""}|${partie.source?.c?.id || ""}`;
  const m = memoEquipe.get(partie);
  if (m && m.cle === cle) return m.val;
  const val = cumuler(effetsCamp(partie, null, "a"), "a");
  memoEquipe.set(partie, { cle, val });
  return val;
}
/**
 * Les pouvoirs qui jouent, pour l'interface (animations) : chacun est un
 * événement { mec, camp, origine, uid, cible?, valeur? }. `origine` dit d'où
 * vient le pouvoir : « source » (le lieu de l'équipe) ou « relique ». Ils
 * s'accumulent dans `C.pouvoirs` pendant un geste, et `resoudre` les rend.
 */
export function origineDe(partie, camp, mec) {
  return camp === "a" && (partie.source?.effets || []).some((e) => e.mec === mec) ? "source" : "relique";
}
function signaler(partie, C, camp, mec, e) {
  if (C) (C.pouvoirs ||= []).push({ mec, camp, origine: origineDe(partie, camp, mec), ...e });
}

/** Les pouvoirs d'un camp en combat ; hors combat, ceux de l'équipe. */
export const mods = (partie, C, camp) => (camp === "a" ? modsEquipe(partie) : C?.mods?.e || {});

/**
 * Ce qui vaut pour toute la descente se pose sur l'unité à son arrivée : PV
 * des reliques et de la source, INI de la source. Une recrue ramassée en
 * route le reçoit aussi.
 */
function equiper(partie, u) {
  const m = modsEquipe(partie);
  u.pvMax += bonusEquipe(partie).pv + (m.pv || 0);
  u.pv = u.pvMax;
  u.ini += m.ini || 0;
}

export const atqDe = (partie, u) =>
  u.atq + (u.camp === "a" ? bonusEquipe(partie).atq + (modsEquipe(partie).atq || 0) : 0) + (u.galva > 0 ? u.galvaVal || 3 : 0) + (u.vengeance || 0);
const multButin = (partie) => (1 + 0.1 * partie.equipe.filter((u) => u.role === "debrouillard").length) * (partie.gain ?? 1) * (1 + (modsEquipe(partie).butin || 0));
/**
 * L'étage tel que le butin le voit. Au donjon infini, depuis la 1.1.0, sa
 * racine : le frein qu'appliquait la conversion finale est mis à la source
 * (voir `DONJON`, src/config/tiers.js). Une descente d'avant (sans `taux`)
 * garde l'étage jusqu'au bout.
 */
export const echelle = (partie) =>
  (partie.taux != null && DONJON.modes[partie.mode]?.racine ? Math.sqrt(partie.etage) : partie.etage);

/**
 * Ajoute un gain au sac et rend ce qui y entre, en PO : c'est ce nombre que
 * les textes annoncent (« +N PO »), et la somme des annonces fait le sac.
 * `po` est un montant de barème, multiplié par `taux` (PO par pièce de
 * barème, selon le mode) ; une descente d'avant la 1.1.0 compte en pièces.
 */
export const montantGain = (partie, po) => Math.round(po * multButin(partie) * (partie.taux ?? 1));
export function gagner(partie, po) {
  const n = montantGain(partie, po);
  partie.sac += n;
  return n;
}

/** Le prix des onguents de Mirko, en PO du sac. */
export const prixOnguents = (p) => Math.round(6 * echelle(p) * (p.taux ?? 1));

/* ── La carte d'un étage ─────────────────────────────────────────────── */

export const ETAGES = 3;
export const RANGS = 7;
const COLONNES = 4;

export const GENRES = {
  combat: { nom: "Combat", aide: "Des adversaires. Du butin." },
  elite: { nom: "Élite", aide: "Adversaires redoutables : butin plus gros, relique probable." },
  tresor: { nom: "Trésor", aide: "Un butin sans garde… en apparence." },
  evenement: { nom: "Rencontre", aide: "Quelque chose bouge dans la brume." },
  repos: { nom: "Repos", aide: "Soins, et les tombés se relèvent." },
  boss: { nom: "Gardien", aide: "Le gardien de l'étage. Il n'y a pas d'autre chemin." },
};

/**
 * Quatre sentiers descendent du haut de l'étage, en dérivant d'une colonne au
 * plus à chaque rang ; là où ils se croisent, les chemins se rejoignent. Le
 * premier rang est un combat, le quatrième une halte (trésor surtout), le
 * dernier un repos avant le gardien. Les coordonnées sont celles du dessin,
 * dans un repère de 400 de large.
 */
export function genererEtage(etage, r, lieux) {
  const noeuds = {};
  const cle = (rg, c) => `${rg}:${c}`;
  const ajouter = (rg, c) => (noeuds[cle(rg, c)] ||= { id: cle(rg, c), r: rg, c, vers: [] });
  const departs = [0, 1, 2, 3].map((c) => [c, r()]).sort((a, b) => a[1] - b[1]).slice(0, 3).map(([c]) => c);
  departs.push(entre(r, 0, COLONNES - 1));
  for (const d of departs) {
    let c = d;
    for (let rg = 0; rg < RANGS; rg++) {
      const n = ajouter(rg, c);
      if (rg < RANGS - 1) {
        const suiv = Math.max(0, Math.min(COLONNES - 1, c + choisir(r, [-1, 0, 1])));
        if (!n.vers.includes(cle(rg + 1, suiv))) n.vers.push(cle(rg + 1, suiv));
        c = suiv;
      } else if (!n.vers.includes("boss")) n.vers.push("boss");
    }
  }
  for (const n of Object.values(noeuds)) {
    n.genre = n.r === 0 ? "combat"
      : n.r === RANGS - 1 ? "repos"
      : n.r === 3 ? choisir(r, ["tresor", "tresor", "evenement"])
      : tirer(r, { combat: 44, evenement: 24, elite: n.r >= 2 ? 12 + Math.min(etage, 12) * 2 : 0, repos: n.r >= 2 ? SOINS.poidsRepos : 0, tresor: 8 });
    n.lieu = legere(choisir(r, lieux));
    n.x = Math.round(62 + n.c * 92 + (r() * 22 - 11));
    n.y = Math.round(60 + n.r * 84 + (r() * 14 - 7));
  }
  noeuds.boss = { id: "boss", r: RANGS, c: 1.5, genre: "boss", vers: [], x: 200, y: 60 + RANGS * 84 + 20, lieu: legere(choisir(r, lieux)) };
  return { noeuds, pos: null, pris: [] };
}
/** Les salles où l'on peut aller : le premier rang au départ, puis les suites de la salle actuelle. */
export function ouverts(plan) {
  if (!plan.pos) return Object.values(plan.noeuds).filter((n) => n.r === 0).map((n) => n.id);
  return [...plan.noeuds[plan.pos].vers];
}

/* ── La partie ───────────────────────────────────────────────────────── */

export function creerPartie({ equipe, artefact = null, source = null, graine, jour, pools, niveaux = {}, fiches = {}, apprenti = null, mode = "jour", gainMode = 1, xpMode = 1, kobold = null }) {
  // `apprenti` : l'adoucissement des débuts (voir `apprentissage`). Il est
  // figé pour toute la descente : la difficulté ne bouge pas en chemin.
  // `gainMode` et `xpMode` : ce que le mode ajoute ou retire au butin et à
  // l'expérience (`DONJON.modes`, src/config/tiers.js).
  const partie = { jour, graine, mode, uid: 1, etage: 1, sac: 0, benediction: 0, reliques: [], perdus: [], xpPerdus: {},
    difficulte: apprenti?.difficulte ?? 1, gain: (apprenti?.gain ?? 1) * gainMode, xpMode, combat: null, rencontre: null,
    // Le sac est en PO (1.1.0) : `taux` PO par pièce de barème, selon le mode.
    taux: DONJON.modes[mode]?.taux ?? DONJON.modes.jour.taux,
    artefact: artefact ? legere(artefact) : null, equipe: [], ecran: "carte", noeud: null,
    // La source de pouvoir : un lieu, ses effets figés pour la descente (niveau et étoile du départ).
    source: source?.c ? { c: legere(source.c), niveau: source.niveau || 1, etoile: !!source.etoile,
      effets: effetsSource(source.c, source.niveau || 1, !!source.etoile) } : null,
    stats: { salles: 0, combats: 0, ennemis: 0, gardiens: 0, kobolds: 0 } };
  // La chasse de la saison (src/config/saisons.js, `communaute`) : la carte
  // qui peut se joindre aux combats, et sa chance. Figée pour la descente.
  if (kobold?.carte) partie.kobold = { c: legere(kobold.carte), chance: kobold.chance };
  partie.equipe = equipe.map((c) => allie(partie, c, niveaux[`${c.ext}:${c.id}`] || 1, fiches[`${c.ext}:${c.id}`]));
  for (const u of partie.equipe) equiper(partie, u);
  // Grandes Ruines Centrales : une équipe de communes seulement est plus forte.
  const ruines = (partie.source?.effets || []).find((e) => e.mec === "ruines");
  if (ruines && partie.equipe.length && partie.equipe.every((u) => u.c.tier === "commun")) {
    partie.ruines = ruines.val;
    for (const u of partie.equipe) {
      u.pvMax = Math.round(u.pvMax * (1 + ruines.val)); u.pv = u.pvMax;
      u.atq = Math.round(u.atq * (1 + ruines.val));
    }
  }
  partie.plan = genererEtage(1, tirage(graine + 1), pools.lieux);
  prevoirReliques(partie, pools.artefacts);
  return partie;
}
export function entrer(partie, id) {
  const P = partie.plan;
  if (!ouverts(P).includes(id)) return null;
  if (P.pos) P.pris.push(`${P.pos}>${id}`);
  P.pos = id;
  partie.noeud = id;
  partie.stats.salles++;
  return P.noeuds[id];
}
export function descendre(partie, pools) {
  // Une halte avant de descendre : les tombés se relèvent, à peine. Les
  // autres ne soufflent plus — le repos avant le gardien est le seul soin
  // sûr de l'étage (voir SOINS).
  for (const u of partie.equipe) {
    if (u.ko) { u.ko = false; u.pv = Math.ceil(u.pvMax * SOINS.releveHalte); }
  }
  partie.etage++;
  partie.plan = genererEtage(partie.etage, tirage(partie.graine + partie.etage), pools.lieux);
  prevoirReliques(partie, pools.artefacts);
  partie.noeud = null;
}

/**
 * Les reliques de l'étage, tirées à sa création (19/11/2026) pour que
 * l'Observatoire Sud puisse les montrer : élites (55 %), trésors (35 %),
 * gardien (toujours), plus la bonne fortune du moment. Un tirage à part, qui
 * ne dérange pas celui de la descente. `relique` : l'artéfact, ou null.
 */
export function prevoirReliques(partie, artefacts = []) {
  if (!partie.plan || !artefacts.length) return;
  const r = tirage((partie.graine >>> 0) * 13 + partie.etage * 7919 + 5);
  const fortune = modsEquipe(partie).fortune || 0;
  for (const n of Object.values(partie.plan.noeuds)) {
    const chance = n.genre === "boss" ? 1 : n.genre === "elite" ? 0.55 + fortune : n.genre === "tresor" ? 0.35 + fortune : 0;
    if (!chance) continue;
    n.relique = r() < chance ? tirerRelique(r, artefacts) : null;
  }
}
/** La relique prévue de la salle où l'on est : l'artéfact, null, ou undefined (pas prévue). */
function reliquePrevue(partie) {
  const n = partie.plan?.pos ? partie.plan.noeuds[partie.plan.pos] : null;
  return n && Object.hasOwn(n, "relique") ? n.relique : undefined;
}

/** Une relique au hasard, pondérée par palier. */
export const tirerRelique = (r, artefacts) =>
  artefacts.length ? legere(parmiPalier(r, artefacts, tirer(r, { commun: 45, peucommun: 33, rare: 17, legendaire: 5 }))) : null;
/**
 * Huit reliques au plus. Au-delà, elles partent au sac, vendues : sans
 * limite, le donjon infini en empilait des centaines, leurs PV et leur ATQ
 * dépassaient la montée des adversaires, et une descente ne finissait plus.
 */
export const RELIQUES_MAX = 8;
const PRIX_RELIQUE = { commun: 6, peucommun: 9, rare: 14, legendaire: 22 };

/** L'équipe prend une relique : ses PV et son INI comptent tout de suite pour chacun. */
export function prendreRelique(partie, a) {
  if (!a) return null;
  if (partie.reliques.length >= RELIQUES_MAX) {
    return { ...a, vendue: gagner(partie, (PRIX_RELIQUE[a.tier] || 6) * echelle(partie)) };
  }
  // L'INI ajoutée est l'écart des pouvoirs de l'équipe avant et après : les
  // reliques s'additionnent, mais sous le plafond de l'initiative (+6).
  const iniAvant = modsEquipe(partie).ini || 0;
  partie.reliques.push(a);
  const b = BONUS_ARTEFACT[a.tier] || BONUS_ARTEFACT.commun;
  const ini = (modsEquipe(partie).ini || 0) - iniAvant;
  for (const u of partie.equipe) { u.pvMax += b.pv; if (!u.ko) u.pv += b.pv; u.ini += ini; }
  return a;
}
/**
 * Grand Marais : la relique engloutie combat pour l'équipe le temps du
 * combat, en plus des huit (une neuvième, prêtée). Marquée `pretee`, elle est
 * rendue à la fin du combat (`rendrePret`), avant que la victoire ne la
 * donne pour de bon, ou ne la vende si l'équipe en a déjà huit.
 */
function preter(partie, a) {
  const iniAvant = modsEquipe(partie).ini || 0;
  const pret = { ...a, pretee: true };
  partie.reliques.push(pret);
  const b = BONUS_ARTEFACT[a.tier] || BONUS_ARTEFACT.commun;
  const ini = (modsEquipe(partie).ini || 0) - iniAvant;
  for (const u of partie.equipe) { u.pvMax += b.pv; if (!u.ko) u.pv += b.pv; u.ini += ini; }
  return pret;
}
/** Rend la relique prêtée par le marais, s'il y en a une. */
export function rendrePret(partie) {
  const pret = partie.reliques.find((x) => x.pretee);
  if (pret) retirerRelique(partie, pret);
}

export function trouverRelique(partie, r, artefacts) {
  return prendreRelique(partie, tirerRelique(r, artefacts));
}
/**
 * L'équipe se défait d'une relique : l'inverse exact de `prendreRelique`.
 * Ses PV quittent chacun (sans faire tomber personne), l'INI est recalculée
 * sur les reliques qui restent ; l'ATQ suit d'elle-même (`bonusEquipe`).
 */
export function retirerRelique(partie, a) {
  const i = partie.reliques.indexOf(a);
  if (i < 0) return false;
  const iniAvant = modsEquipe(partie).ini || 0;
  partie.reliques.splice(i, 1);
  const b = BONUS_ARTEFACT[a.tier] || BONUS_ARTEFACT.commun;
  const ini = (modsEquipe(partie).ini || 0) - iniAvant;
  for (const u of partie.equipe) {
    u.pvMax = Math.max(1, u.pvMax - b.pv);
    if (!u.ko) u.pv = Math.max(1, Math.min(u.pvMax, u.pv - b.pv));
    u.ini += ini;
  }
  return true;
}
export function tresor(partie, r, artefacts) {
  const po = gagner(partie, entre(r, 5, 8) * echelle(partie));
  const prevue = reliquePrevue(partie);
  const relique = prevue !== undefined ? (prevue ? prendreRelique(partie, { ...prevue }) : null)
    : r() < 0.35 + (modsEquipe(partie).fortune || 0) ? trouverRelique(partie, r, artefacts) : null;
  return { titre: "Un trésor", texte: "Sous les pierres, une bourse oubliée.", po, relique };
}
/**
 * Les soins, réduits le 30/09/2026 : chaque étage se terminait sur un repos à
 * +50 %, la halte entre étages rendait encore un quart, et un repos sur quatre
 * chemins environ s'ajoutait en route. L'usure ne comptait plus. Le repos
 * avant le gardien demeure, plus court ; les repos de hasard sont deux fois
 * plus rares ; la halte ne fait plus que relever les tombés.
 */
export const SOINS = { repos: 0.3, releveRepos: 0.25, releveHalte: 0.15, poidsRepos: 4 };

export function repos(partie) {
  let releves = 0;
  // Un intendant dans l'équipe, et le repas est meilleur.
  const bonus = (partie.equipe.some((u) => u.role === "intendant" && !u.ko) ? 1.25 : 1) * (1 + (modsEquipe(partie).soinRepos || 0));
  for (const u of partie.equipe) {
    if (u.ko) { u.ko = false; u.pv = Math.ceil(u.pvMax * SOINS.releveRepos * bonus); releves++; }
    else u.pv = Math.min(u.pvMax, u.pv + Math.ceil(u.pvMax * SOINS.repos * bonus));
  }
  return { titre: "Un abri", texte: `Un peu de répit. L'équipe panse ses plaies${releves ? ` et ${releves} compagnon${releves > 1 ? "s" : ""} se relève${releves > 1 ? "nt" : ""}` : ""}.` };
}

/* ── Rencontres ──────────────────────────────────────────────────────── */

const blesser = (u, d) => { u.pv = Math.max(0, u.pv - d); if (u.pv === 0) u.ko = true; };

/**
 * Ce que Mirko paie une relique, en multiple de ce qu'elle rapporte vendue
 * « mains pleines » (`PRIX_RELIQUE`). L'affaire sert à faire de la place sous
 * RELIQUES_MAX, pas à s'enrichir : le prix reste modeste (02/11/2026).
 */
export const RACHAT_MIRKO = 2;
/**
 * Les reliques que Mirko paie au prix d'un autre palier, et qu'il remarque
 * toujours : la Caisse de vin du Tratoë (promo du Solstice), qu'il rachète
 * comme une légendaire (12/11/2026). Clé : `cleArtefact`.
 */
export const RACHATS_SPECIAUX = { "saison:caisse-de-vin-du-tratoe": "legendaire" };
const rachatSpecial = (a) => RACHATS_SPECIAUX[cleArtefact(a)];
export const prixRachat = (p, a) => montantGain(p, (PRIX_RELIQUE[rachatSpecial(a) || a.tier] || 6) * RACHAT_MIRKO * echelle(p));

/**
 * `portrait` : l'image (sous public/) qui remplace la carte du lieu à l'écran
 * de la rencontre, quand quelqu'un l'occupe (Mirko, 1.1.0).
 *
 * Chaque rencontre propose deux choix ou plus. `choix(partie, ctx)` rend leur
 * libellé, leur disponibilité et leur effet ; l'effet rend le texte du
 * dénouement. `ctx` porte le tirage et les cartes.
 *
 * `poids` (1 par défaut) règle la fréquence, `dispo(partie)` écarte une
 * rencontre sans objet (voir `tirerRencontre`). Le coffre moussu, et son
 * aiguille empoisonnée, a quitté les rencontres le 02/11/2026 (1.1.0) : le
 * piège des coffres est désormais la mimique des salles au trésor.
 */
export const RENCONTRES = [
  { id: "mirko", titre: "Un colporteur égaré", portrait: "comptoir/mirko.webp",
    texte: (lieu) => `Mirko, sa clochette et son ballot, s'est perdu dans ${lieu}. Il a des onguents, pour qui paie.`,
    choix: (p) => [
      { lib: `Acheter des onguents (${prixOnguents(p)} PO du sac)`, ok: p.sac >= prixOnguents(p), f: () => {
        p.sac -= prixOnguents(p);
        for (const u of vivants(p.equipe)) u.pv = Math.min(u.pvMax, u.pv + Math.ceil(u.pvMax * 0.6));
        return "Les onguents sentent la menthe et le goudron. L'équipe reprend des forces."; } },
      { lib: "Lui souhaiter bonne route", f: () => "Il vous salue d'un coup de clochette et disparaît dans la brume." }] },
  { id: "autel", titre: "Un autel dans la brume",
    texte: () => "Une pierre levée, tiède sous la main. Elle réclame du sang et promet de la force.",
    choix: (p) => [
      { lib: "Offrir du sang (−3 PV à chacun)", f: () => {
        for (const u of vivants(p.equipe)) u.pv = Math.max(1, u.pv - 3);
        p.benediction++;
        return "La pierre boit. +1 ATQ à toute l'équipe jusqu'à la sortie."; } },
      { lib: "S'éloigner", f: () => "La pierre refroidit derrière vous." }] },
  { id: "blesse", titre: "Quelqu'un au bord du chemin",
    texte: () => "Un voyageur blessé, adossé à la roche. Il demande à vous suivre jusqu'à la sortie.",
    choix: (p, { r, pools }) => {
      // Jamais une carte déjà dans l'équipe.
      const deja = new Set(p.equipe.map((u) => `${u.c.ext}:${u.c.id}`));
      const libres = pools.allies.filter((c) => !deja.has(`${c.ext}:${c.id}`));
      const recrue = parmiPalier(r, libres.length ? libres : pools.allies, tirer(r, { commun: 70, peucommun: 25, rare: 5 }));
      return [
        { lib: p.equipe.length < 5 ? `L'emmener (${recrue.nom} rejoint l'équipe)` : "L'équipe est au complet", ok: p.equipe.length < 5, f: () => {
          const u = allie(p, recrue); u.recrue = true; equiper(p, u); u.pv = Math.ceil(u.pvMax * 0.5); p.equipe.push(u);
          return `${recrue.nom} vous suit, clopin-clopant, et se battra à vos côtés.`; } },
        { lib: "Lui laisser des vivres", f: () => `Il vous remercie et vous glisse quelques pièces. +${gagner(p, 2 * echelle(p))} PO.` }];
    } },
  { id: "source", titre: "Une source claire",
    texte: (lieu) => `Au milieu de ${lieu}, une eau qui ne connaît pas la brume.`,
    choix: (p) => [
      { lib: "Boire", f: () => { for (const u of vivants(p.equipe)) u.pv = Math.min(u.pvMax, u.pv + Math.ceil(u.pvMax * 0.25)); return "L'eau est glacée. L'équipe se sent mieux."; } },
      { lib: "Fouiller le bassin", f: () => `Au fond, des pièces jetées par d'autres. +${gagner(p, 3 * echelle(p))} PO.` }] },
  { id: "echo", titre: "Un écho dans la brume",
    texte: () => "Une voix répète vos pas, un temps trop tard. Elle vient d'un passage étroit.",
    // La voix annonce ce qu'elle promet (1.1.0) : la relique est tirée avant
    // le choix et montrée (`promet`), pour que suivre la voix soit un pari
    // qu'on peut peser. Elle tient parole une fois sur deux.
    choix: (p, { r, pools }) => {
      const promise = tirerRelique(r, pools.artefacts || []);
      return [
        { lib: "Suivre la voix", promet: promise, f: () => {
          if (promise && r() < 0.5) {
            const a = prendreRelique(p, promise);
            return a?.vendue
              ? `Au bout du passage, ${a.nom}, comme promis. Vos mains sont pleines : elle part au sac. +${a.vendue} PO.`
              : `Au bout du passage, ${a.nom}, posée là pour vous. La voix a tenu parole.`;
          }
          const u = choisir(r, vivants(p.equipe)); blesser(u, 4 * p.etage);
          return `La voix mentait. C'était un piège : ${u.c.nom} perd ${4 * p.etage} PV.`; } },
        { lib: "Boucher ses oreilles", f: () => "La voix se tait quand vous passez." }];
    } },
  // Rare (1.1.0) : Mirko, qui « fait circuler ce qui dort », rachète une
  // relique. Il en désigne deux au plus parmi celles de l'équipe.
  { id: "mirko-reliques", titre: "Mirko fait affaire", portrait: "comptoir/mirko.webp", poids: 0.25, dispo: (p) => p.reliques.length > 0,
    texte: (lieu) => `Mirko a posé son ballot au milieu de ${lieu}. « Aujourd'hui je ne vends rien, j'achète. Une de vos reliques dort : laissez-la-moi circuler. »`,
    choix: (p, { r }) => {
      // Une relique qu'il paie mieux (RACHATS_SPECIAUX) est toujours parmi ses deux offres.
      const offres = [...p.reliques].map((a) => [a, rachatSpecial(a) ? -1 : r()]).sort((x, y) => x[1] - y[1]).slice(0, 2).map(([a]) => a);
      return [
        // `carte` et `prix` : l'écran montre la relique en carte, son prix dessous.
        ...offres.map((a) => ({ lib: `Lui céder ${a.nom} (+${prixRachat(p, a)} PO)`, carte: a, prix: prixRachat(p, a), f: () => {
          const po = prixRachat(p, a);
          if (!retirerRelique(p, a)) return "Mirko hausse les épaules : l'affaire ne se fait pas.";
          p.sac += po;
          return `Mirko soupèse ${a.nom}, sourit et la glisse dans son ballot. +${po} PO.`; } })),
        { lib: "Garder vos reliques", f: () => "« Une autre fois. » Sa clochette s'éloigne dans la brume." }];
    } },
];

/** La rencontre d'une salle « ? » : au poids de chacune, parmi celles qui ont un objet. */
export function tirerRencontre(partie, r) {
  const l = RENCONTRES.filter((e) => !e.dispo || e.dispo(partie));
  let x = r() * l.reduce((s, e) => s + (e.poids ?? 1), 0);
  for (const e of l) { x -= e.poids ?? 1; if (x < 0) return e; }
  return l[l.length - 1];
}

/* ── Les mimiques (1.1.0) ─────────────────────────────────────────────── */

/**
 * Une salle au trésor sur quatre est une mimique : le coffre se dresse et
 * se bat. Trois tailles, plus grosses à mesure qu'on descend. Ce sont des
 * cartes de combat seulement, **hors collection** : on ne les obtient
 * jamais, d'où leur cadre gris (palier d'affichage `hors`,
 * src/config/tiers.js). Leurs illustrations sont livrées avec le site
 * (public/donjon/mimiques/, prompts dans docs/conception/donjon.md).
 *
 * Seule, une mimique a la force d'un petit groupe : `palier` et `mult` règlent
 * ses PV et son ATQ comme ceux d'un adversaire de ce palier (`monstre`), et
 * elle frappe tôt (`ini`). Vaincue, elle rend ce qu'elle a avalé : `butin`
 * (à l'échelle de l'étage, un trésor en vaut 5 à 8), une relique avec la
 * chance `relique`, qu'elle retourne contre l'équipe tant qu'elle est debout,
 * et `xp` par étage à chacun.
 */
const carteMimique = (id, nom, citation) => ({
  id: `mimique-${id}`, nom, type: "pnj", tier: "hors", rep1: "Créature", race: "Mimique", rep3: "Brume",
  citation, image: `donjon/mimiques/mimique-${id}.webp`, mimique: id,
});
export const MIMIQUES = {
  petite: { carte: carteMimique("petite", "Petite mimique", "Elle a gardé la bourse. Et le doigt qui la cherchait."),
    palier: "peucommun", mult: 2, ini: 6, butin: 12, xp: 2, relique: 0.2 },
  vorace: { carte: carteMimique("vorace", "Mimique vorace", "Le couvercle ne se referme jamais tout à fait."),
    palier: "rare", mult: 2.4, ini: 6, butin: 20, xp: 3, relique: 0.55 },
  ancienne: { carte: carteMimique("ancienne", "Mimique ancienne", "Plus vieille que le donjon. Elle a vu passer tous les voleurs."),
    palier: "legendaire", mult: 2.8, ini: 5, butin: 32, xp: 5, relique: 1 },
};
export const MIMIQUE = { chance: 0.25 };

/** Le coffre d'une salle au trésor est-il une mimique ? */
export const mimiqueSurgit = (partie, r) => r() < MIMIQUE.chance;

/** La taille de la mimique : les grandes deviennent courantes en profondeur. */
export const poidsMimiques = (etage) => ({
  petite: Math.max(5, 60 - 12 * etage), vorace: 30 + 4 * etage, ancienne: Math.max(0, 6 * etage - 2),
});

function mimique(partie, r) {
  const k = tirer(r, poidsMimiques(partie.etage));
  const d = MIMIQUES[k];
  const u = monstre(partie, { ...d.carte, tier: d.palier }, partie.etage, d.mult);
  return Object.assign(u, { c: { ...d.carte }, ini: d.ini + (INI_PALIER[d.palier] || 0), mimique: k });
}

/* ── Combat ──────────────────────────────────────────────────────────── */

/**
 * Le Kobold du Solstice, pendant la chasse : il se joint au combat (au plus
 * un), un adversaire comme les autres, à la force de l'étage. Le tirage n'a
 * lieu que s'il chasse : hors saison, la descente reste celle d'avant.
 */
function avecKobold(partie, l, r) {
  const k = partie.kobold;
  if (!k || r() >= k.chance) return l;
  const u = monstre(partie, k.c, partie.etage);
  u.kobold = true;
  return [...l, u];
}

function composer(partie, genre, r, pools) {
  if (genre === "mimique") return [mimique(partie, r)];
  return avecKobold(partie, composerSans(partie, genre, r, pools), r);
}

function composerSans(partie, genre, r, pools) {
  const e = partie.etage;
  const poids = { commun: 72 - e * 13, peucommun: 24 + e * 7, rare: 4 + e * 6 };
  // Deux adversaires sur cinq sont des PNJ rivaux, jamais un compagnon de l'équipe.
  const pris = new Set(partie.equipe.map((u) => `${u.c.ext}:${u.c.id}`));
  const rivaux = (pools.rivaux || []).filter((c) => !pris.has(`${c.ext}:${c.id}`));
  const source = () => (rivaux.length && r() < 0.4 ? rivaux : pools.monstres);
  const m = (tier, mult) => monstre(partie, parmiPalier(r, source(), tier), e, mult);
  if (genre === "boss") {
    const b = monstre(partie, parmiPalier(r, pools.monstres, "rare"), e, 2.6);
    b.boss = true; b.ini = 4;
    b.nomAffiche = `${b.c.nom}, alpha`;
    return [m(tirer(r, poids)), b, ...(e >= 2 ? [m(tirer(r, poids))] : [])];
  }
  const n = genre === "elite" ? entre(r, 2, 3) : entre(r, 2, 2 + Math.min(e, 2));
  const l = Array.from({ length: n }, () => m(tirer(r, poids)));
  if (genre === "elite") { const i = Math.floor(n / 2); l[i] = m("rare", 1.4); l[i].elite = true; }
  return l;
}
/**
 * Un combat. Une salle d'élite (une fois sur deux, davantage avec la bonne
 * fortune) et chaque gardien gardent une relique : **les adversaires s'en
 * servent** — ses PV, son ATQ, son effet —, et la victoire la rend à
 * l'équipe. On voit ce qu'on va gagner, et ce qu'il en coûte.
 */
export function demarrerCombat(partie, genre, r, pools) {
  rendrePret(partie); // un prêt resté d'un combat interrompu
  for (const u of partie.equipe) Object.assign(u, { cd: 0 }, ETATS);
  partie.stats.combats++;
  // Triple-Socle : le troisième socle, allumé par le critique du combat
  // précédent, ne reste pas plein au combat suivant (il s'y lisait comme un
  // critique en attente).
  if (partie.socleVu === 3) partie.socleVu = 0;
  const ennemis = composer(partie, genre, r, pools);
  // La relique de la salle, tirée dès la création de l'étage (`prevoirReliques`,
  // l'Observatoire la montre sur la carte). Une mimique sans relique prévue
  // garde son propre tirage ; une partie d'avant le 19/11/2026 aussi.
  const prevue = reliquePrevue(partie);
  let relique;
  if (prevue !== undefined && genre !== "combat" && !(genre === "mimique" && !prevue)) relique = prevue;
  else {
    const fortune = modsEquipe(partie).fortune || 0;
    const chance = genre === "boss" ? 1 : genre === "elite" ? 0.55 + fortune
      : genre === "mimique" ? MIMIQUES[ennemis[0].mimique].relique + fortune : 0;
    relique = chance && r() < chance ? tirerRelique(r, pools.artefacts || []) : null;
  }
  // Grand Marais : la relique des gardiens (et, plus fort, des mimiques, puis
  // de tous) ne sert pas aux adversaires : elle combat pour l'équipe le temps
  // du combat. Elle reste à gagner.
  const marais = modsEquipe(partie).marais || 0;
  const annulee = !!relique && (genre === "boss" ? marais >= 1 : genre === "mimique" ? marais >= 2 : marais >= 3);
  const C = { genre, ennemis, relique, annulee, round: 0, ordre: [], idx: -1, actif: null, compteBoss: 0, fini: null, notes: [], ouverture: [], marquePose: {} };
  // Engloutie, elle passe de notre côté le temps du combat.
  if (annulee) preter(partie, relique);
  if (relique && !annulee) {
    const b = BONUS_ARTEFACT[relique.tier] || BONUS_ARTEFACT.commun;
    const ini = effetsArtefact(relique).filter((e) => e.mec === "ini").reduce((x, e) => x + e.val, 0);
    for (const m of ennemis) { m.pvMax += b.pv; m.pv = m.pvMax; m.atq += b.atq; m.ini += ini; }
  }
  C.mods = { a: modsEquipe(partie), e: cumuler(effetsCamp(partie, C, "e"), "e") };
  C.brumeTour = BRUME_TOUR + (C.mods.a.brume || 0);
  // Première salve : chaque camp qui en a une frappe l'autre avant le premier tour.
  for (const [camp, cibles] of [["a", ennemis], ["e", partie.equipe]]) {
    const v = C.mods[camp].ouverture;
    if (!v) continue;
    const effets = [];
    for (const x of cibles.filter((y) => !y.ko)) { x.pv = Math.max(0, x.pv - v); if (x.pv === 0) x.ko = true; effets.push({ uid: x.uid, txt: `−${v}`, anim: "touche" }); }
    C.ouverture.push({ note: camp === "a" ? `Première salve : −${v} à chaque adversaire.` : `Ils ouvrent le feu : −${v} à chaque compagnon.`, effets,
      pouvoir: { mec: "ouverture", camp, origine: origineDe(partie, camp, "ouverture"), cibles: cibles.map((x) => x.uid), valeur: v } });
  }
  return C;
}
export const unites = (partie, C) => [...partie.equipe, ...C.ennemis];
export const parUid = (partie, C, uid) => unites(partie, C).find((u) => u.uid === uid);

/**
 * Ce qui arrive à une unité quand vient son tour : ses postures tombent
 * (provocation, garde, voile), sa recharge baisse, elle saigne, ou elle
 * reste étourdie. Rend faux si elle ne joue pas ce tour-ci ; ce qui s'est
 * passé part dans `C.notes`, pour le journal.
 */
function debutDeTour(partie, C, u) {
  const m = mods(partie, C, u.camp);
  if (u.cd > 0) u.cd--;
  // Second souffle (pouvoir) : la fraction s'accumule, un tour de recharge tombe à chaque unité pleine.
  if (m.recharge && u.cd > 0) {
    u.elan = (u.elan || 0) + m.recharge;
    if (u.elan >= 1) {
      u.elan -= 1; u.cd--;
      (C.notes ||= []).push({ evt: "pouvoir", uid: u.uid, note: null, effets: [], pouvoir: { mec: "recharge", camp: u.camp, origine: origineDe(partie, u.camp, "recharge"), uid: u.uid } });
    }
  }
  if (m.regen && !u.ko && u.pv < u.pvMax) {
    const g = Math.min(u.pvMax - u.pv, Math.max(1, Math.round(u.pvMax * m.regen)));
    u.pv += g;
    (C.notes ||= []).push({ evt: "pouvoir", uid: u.uid, note: null, effets: [{ uid: u.uid, txt: `+${g}`, cls: "soin" }],
      pouvoir: { mec: "regen", camp: u.camp, origine: origineDe(partie, u.camp, "regen"), uid: u.uid, valeur: g } });
  }
  u.provoque = 0;                   // la provocation court jusqu'à son prochain tour
  u.parade = 0; u.riposte = 0; u.voile = 0; u.armureProvoc = 0;
  const nom = u.nomAffiche || u.c.nom;
  if (u.saigne > 0) {
    u.saigne--;
    const d = Math.max(1, u.saigneD || 1);
    u.pv = Math.max(0, u.pv - d);
    if (u.pv === 0) u.ko = true;
    (C.notes ||= []).push({ evt: "saignement", uid: u.uid, note: `${nom} saigne : −${d}${u.ko ? " — à terre" : ""}`, effets: [{ uid: u.uid, txt: `−${d}`, anim: "touche" }] });
    if (u.ko) return false;
  }
  if (u.etourdi > 0) {
    u.etourdi--;
    (C.notes ||= []).push({ evt: "piege", uid: u.uid, note: `${nom} se dégage du piège et perd son tour.`, effets: [{ uid: u.uid, txt: "Étourdi", cls: "info" }] });
    return false;
  }
  return true;
}

/**
 * Passe la main à l'unité suivante et la rend, ou ouvre un nouveau tour.
 * À initiative égale, l'équipe passe devant : on joue chez soi. Rend null si
 * le combat s'est joué entre deux mains (un saignement achève le dernier).
 */
/**
 * Galvanisé et marqué se décomptent aux tours de qui les a posés (1.1.2),
 * même s'il perd ce tour : chaque allié en profite autant de fois, qu'il
 * joue avant ou après le meneur.
 */
function decompter(partie, C, u) {
  for (const x of unites(partie, C)) {
    if (x.galva > 0 && x.galvaDe === u.uid) x.galva--;
    if (x.marque > 0 && x.marqueDe === u.uid) x.marque--;
  }
}

export function prochain(partie, C) {
  C.notes = [];
  // Une première salve peut avoir fini le combat avant le premier tour.
  if (issue(partie, C)) { C.actif = null; return null; }
  for (let garde = 0; garde < 4; garde++) {
    C.idx++;
    while (C.idx < C.ordre.length) {
      const u = parUid(partie, C, C.ordre[C.idx]);
      if (!u.ko && (decompter(partie, C, u), debutDeTour(partie, C, u))) break;
      if (issue(partie, C)) { C.actif = null; return null; }
      C.idx++;
    }
    if (C.idx < C.ordre.length) {
      const u = parUid(partie, C, C.ordre[C.idx]);
      C.actif = u.uid;
      return u;
    }
    C.round++;
    C.ordre = vivants(unites(partie, C)).sort((a, b) => (b.ini - a.ini) || (a.camp === "a" ? -1 : 1)).map((u) => u.uid);
    // INI étoilée : un tour de plus, en tête, au premier tour du combat.
    if (C.round === 1) {
      const vifs = C.ordre.filter((uid) => parUid(partie, C, uid).etoiles?.ini);
      if (vifs.length) C.ordre = [...vifs, ...C.ordre];
    }
    C.idx = -1;
    // Sans son lanceur debout (ou sans lanceur connu), l'effet s'use au tour de combat.
    const debout = new Set(C.ordre);
    for (const u of unites(partie, C)) {
      if (u.galva > 0 && !debout.has(u.galvaDe)) u.galva--;
      if (u.marque > 0 && !debout.has(u.marqueDe)) u.marque--;
      if (u.rempart > 0) u.rempart--; if (u.fumee > 0) u.fumee--; if (u.epines > 0) u.epines--;
    }
  }
  return null;
}

/** Les deux gestes possibles de l'unité qui joue : son geste, et sa technique. */
export function gestes(partie, u) {
  const g = COMPETENCES[gesteDe(u)], t = COMPETENCES[techDe(u)];
  const l = [{ id: g.id, nom: g.nom, cible: g.cible, pret: true, etoile: !!u.etoiles?.geste,
    aide: g.id === "attaque" ? `${Math.round(atqDe(partie, u) * (u.etoiles?.geste ? ETOILE.puissance : 1))} dégâts sur une cible` : (u.etoiles?.geste ? g.etoile : g.aide) }];
  if (t) l.push({ id: t.id, nom: t.nom, cible: t.cible, pret: u.cd === 0, etoile: !!u.etoiles?.tech,
    aide: u.cd > 0 ? `Prêt dans ${u.cd} tour${u.cd > 1 ? "s" : ""}` : (u.etoiles?.tech ? t.etoile : t.aide) });
  return l;
}

/**
 * La brume qui monte : passé le tour BRUME_TOUR, chaque tour ajoute 20 % aux
 * dégâts des deux camps. Aucun combat ne peut durer toujours — un soigneur
 * resté seul se soignait plus vite qu'on ne le frappait, et on ne fuit pas
 * seul.
 */
export const BRUME_TOUR = 10;
export const brume = (C) => {
  const t = C?.brumeTour ?? BRUME_TOUR;
  return C && C.round > t ? 1 + 0.2 * (C.round - t) : 1;
};

function frapper(partie, att, cible, mult, r, perce = false, C = null) {
  if (cible.voile) return { reel: 0, crit: false, voile: true, renvoi: 0 };
  const ma = mods(partie, C, att.camp), mc = mods(partie, C, cible.camp);
  // L'esquive : celle des pouvoirs (Mirage : lieu, reliques, au plus 30 %),
  // ou, sous la fumée, celle de la boule fumigène, qui la **fixe** à sa valeur
  // au lieu de s'y ajouter (19/11/2026) : fumée étoilée, Forêt de Nakova et
  // pochons de Kramach montaient sinon à 72 % (deux dés de suite), et
  // l'équipe ne se faisait presque plus toucher. Un seul dé, la plus forte des
  // deux ; il ne roule que s'il y a une esquive.
  const fumee = cible.fumee > 0 ? cible.fumeeVal || 0 : 0;
  const esquive = Math.max(mc.esquive || 0, fumee);
  if (esquive && r() < esquive) {
    if (fumee >= (mc.esquive || 0)) return { reel: 0, crit: false, voile: true, esquive: true, fumee: true, renvoi: 0 };
    signaler(partie, C, cible.camp, "esquive", { uid: cible.uid, cible: att.uid });
    return { reel: 0, crit: false, voile: true, esquive: true, renvoi: 0 };
  }
  let d = atqDe(partie, att) * mult * brume(C) * (0.85 + r() * 0.3);
  let crit = false;
  if (att.role === "fourbe" && r() < 0.25) { d *= 2; crit = true; }
  else if (ma.crit && r() < ma.crit) { d *= 2; crit = true; signaler(partie, C, att.camp, "crit", { uid: att.uid, cible: cible.uid }); }
  // Triple-Socle : une action sur trois de l'équipe est critique, au
  // multiplicateur du lieu. Le compteur compte des **actions**, pas des
  // cibles (01/12/2026) : un geste qui frappe trois ennemis, ou trois fois,
  // avance d'un socle, et tous ses coups sont critiques quand il tombe sur le
  // troisième. Le compteur est celui de toute l'équipe et court d'un combat à
  // l'autre (`partie.socle`). Un coup déjà critique passe au multiplicateur.
  // Un coup esquivé ne compte pas : c'est le premier coup porté de l'action
  // qui la fait avancer (`C.socleAction`, remis à zéro par `resoudre`).
  let socle = false;
  if (att.camp === "a" && ma.socle && C) {
    if (C.socleAction == null) {
      partie.socle = ((partie.socle || 0) + 1) % 3;
      // Ce que montre le compteur : l'action critique allume le troisième
      // socle (et non zéro), la suivante repart du premier.
      partie.socleVu = partie.socle || 3;
      C.socleAction = partie.socle === 0;
      if (C.socleAction) {
        partie.socleCoups = (partie.socleCoups || 0) + 1;
        signaler(partie, C, att.camp, "socle", { uid: att.uid, cible: cible.uid, valeur: ma.socle });
      }
    }
    if (C.socleAction) { d *= crit ? ma.socle / 2 : ma.socle; crit = true; socle = true; }
  }
  if (cible.marque > 0) d *= 1 + (cible.marqueVal || 0.5);
  // Les bonus de dégâts conditionnels : chacun se signale quand il joue.
  const bonus = (mec, ok) => { if (ok && ma[mec]) { d *= 1 + ma[mec]; signaler(partie, C, att.camp, mec, { uid: att.uid, cible: cible.uid }); } };
  bonus("tempo", C?.round === 1);
  bonus("chasseur", cible.boss || cible.elite);
  bonus("execution", cible.pv / cible.pvMax < 0.35);
  bonus("dernierRempart", C && vivants(att.camp === "a" ? partie.equipe : C.ennemis).length === 1);
  if (mc.resistance) d *= 1 - mc.resistance;
  if (mc.gardien && att.boss) { d *= 1 - mc.gardien; signaler(partie, C, cible.camp, "gardien", { uid: cible.uid, cible: att.uid }); }
  if (C?.round === 1 && mc.rempartDebut) signaler(partie, C, cible.camp, "rempartDebut", { uid: cible.uid });
  const armure = perce ? 0 : (cible.role === "garde" ? 1 : 0) + (cible.provoque ? cible.armureProvoc || 2 : 0)
    + (cible.rempart > 0 ? cible.rempartVal || 3 : 0) + (cible.epines > 0 ? cible.epinesArm || 0 : 0) + (cible.parade || 0)
    + (mc.armure || 0) + (C?.round === 1 ? mc.rempartDebut || 0 : 0);
  const reel = Math.max(1, Math.round(d) - armure);
  cible.pv = Math.max(0, cible.pv - reel);
  if (cible.pv === 0) {
    cible.ko = true;
    // Vengeance : les autres du camp du tombé frappent plus fort jusqu'à la fin du combat.
    if (mc.vengeance && C) for (const x of vivants(cible.camp === "a" ? partie.equipe : C.ennemis)) {
      x.vengeance = (x.vengeance || 0) + mc.vengeance;
      signaler(partie, C, x.camp, "vengeance", { uid: x.uid, cible: cible.uid, valeur: mc.vengeance });
    }
  }
  // Garde haute, et épines (pouvoir) : qui frappe prend un retour.
  let renvoi = 0;
  if (cible.riposte && !cible.ko && !att.ko) renvoi += Math.max(1, Math.round(atqDe(partie, cible) * cible.riposte));
  // Mur d'épines : qui frappe s'y écorche, à la mesure du coup porté.
  const ronces = cible.epines > 0 && !att.ko ? Math.max(1, Math.round(reel * (cible.epinesVal || 0))) : 0;
  renvoi += ronces;
  // Épines (lieu, relique) : une part de l'ATQ de l'attaquant, à chaque coup
  // (19/11/2026). Calculées sur le coup porté, elles punissaient les
  // critiques et les coups qui achèvent (dégâts au-delà des PV de la cible),
  // et l'Écaille des adversaires doublait les fins de run (9,7 % des combats
  // perdus au lieu de 4,5 %) : 4,7 % ainsi. Le Mur d'épines de l'artificier,
  // lui, renvoie toujours le coup porté.
  if (mc.epines && !att.ko) {
    const ep = Math.max(1, Math.round(atqDe(partie, att) * mc.epines));
    renvoi += ep;
    signaler(partie, C, cible.camp, "epines", { uid: cible.uid, cible: att.uid, valeur: ep });
  }
  if (renvoi) { att.pv = Math.max(0, att.pv - renvoi); if (att.pv === 0) att.ko = true; }
  // Soif de sang : une part des dégâts revient en PV.
  let draine = 0;
  if (ma.drain && !att.ko) {
    draine = Math.min(att.pvMax - att.pv, Math.round(reel * ma.drain)); att.pv += draine;
    if (draine) signaler(partie, C, att.camp, "drain", { uid: att.uid, cible: cible.uid, valeur: draine });
  }
  if (!cible.ko && ma.saignement && r() < ma.saignement) {
    cible.saigne = Math.max(cible.saigne || 0, 2);
    cible.saigneD = Math.max(cible.saigneD || 0, Math.max(1, Math.round(atqDe(partie, att) * 0.4)));
    signaler(partie, C, att.camp, "saignement", { uid: att.uid, cible: cible.uid });
  }
  // Repérage : le premier coup du camp, dans ce combat, marque sa cible.
  if (ma.marque && C && !C.marquePose?.[att.camp] && !cible.ko) {
    (C.marquePose ||= {})[att.camp] = true;
    if (!(cible.marque > 2)) { cible.marque = 2; cible.marqueDe = att.uid; } cible.marqueVal = Math.max(cible.marqueVal || 0, ma.marque);
    signaler(partie, C, att.camp, "marque", { uid: att.uid, cible: cible.uid });
  }
  // `amorti` : ce que l'armure a arrêté (le son de la maille, voir src/son/).
  return { reel, crit, socle, renvoi, ronces, draine, amorti: Math.min(armure, Math.max(0, Math.round(d) - 1)) };
}

/** Les compétences qui frappent une cible : multiplicateur, et l'armure qu'elles ignorent. */
const FRAPPES = {
  attaque: { mult: 1 }, estoc: { mult: 0.85, perce: true }, entaille: { mult: 0.6 }, bouclier: { mult: 0.7 },
  double: { mult: 0.55, coups: 2 }, secours: { mult: 0.5 }, ripostee: { mult: 0.8 }, trait: { mult: 0.7 },
  lourde: { mult: 1.9 }, vise: { mult: 1.6, perce: true }, coupbas: { mult: 1.4 }, execution: { mult: 1.4 },
  marque: { mult: 1 }, piege: { mult: 0.8 }, drain: { mult: 1.3 },
};

/**
 * Résout un geste. Rend ce que l'interface doit montrer : le mouvement
 * (`anim` : « ruer » vers une cible, ou « pulser » sur place), les effets
 * sur chaque unité touchée, et la ligne du journal.
 */
export function resoudre(partie, C, u, geste, cible, r) {
  const nom = (x) => x.nomAffiche || x.c.nom;
  const effets = [];
  let note = "", anim = "pulser";
  const K = COMPETENCES[geste];
  const etoile = K && etoileSur(u, geste);
  const p = etoile ? ETOILE.puissance : 1;
  C.pouvoirs = [];
  C.socleAction = null; // Triple-Socle : cette action n'a encore rien porté (frapper)
  const siens = vivants(u.camp === "a" ? partie.equipe : C.ennemis);
  const enFace = vivants(u.camp === "a" ? C.ennemis : partie.equipe);
  let renvoiTotal = 0;
  const coup = (x, mult, perce = false, cls = "") => {
    const { reel, crit, socle, renvoi, ronces, voile, fumee, draine, amorti } = frapper(partie, u, x, mult, r, perce, C);
    renvoiTotal += renvoi || 0;
    // `fumee` : l'esquive vient d'une boule fumigène ; `ronces` : le renvoi d'un mur d'épines (leurs animations, Donjon.jsx).
    effets.push({ uid: x.uid, txt: voile ? "Esquive" : `−${reel}`, cls: crit ? (socle ? "crit socle" : "crit") : cls, anim: voile ? (fumee ? "fumee" : undefined) : "touche",
      ...(voile ? {} : { degats: reel, amorti: amorti || 0, par: u.camp }) });
    if (renvoi) effets.push({ uid: u.uid, txt: `−${renvoi}`, anim: "touche", ...(ronces ? { ronces: x.uid } : {}) });
    if (draine) effets.push({ uid: u.uid, txt: `+${draine}`, cls: "soin" });
    return { reel, crit, renvoi, voile };
  };
  const bonusSoin = 1 + (mods(partie, C, u.camp).soin || 0);
  const soigner = (a, n) => {
    const g = Math.min(a.pvMax - a.pv, Math.max(0, Math.round(n * bonusSoin)));
    if (g && bonusSoin > 1) signaler(partie, C, u.camp, "soin", { uid: u.uid, cible: a.uid, valeur: g });
    a.pv += g;
    if (g) effets.push({ uid: a.uid, txt: `+${g}`, cls: "soin", anim: "soigne" });
    return g;
  };
  const plusBlesse = () => [...siens].sort((a, b) => a.pv / a.pvMax - b.pv / b.pvMax)[0];

  if (FRAPPES[geste]) {
    anim = "ruer";
    const F = FRAPPES[geste];
    let mult = F.mult * p;
    if (geste === "execution" && cible.pv / cible.pvMax < 0.35) mult *= 3;
    let total = 0, crit = false, renvoi = 0;
    for (let i = 0; i < (F.coups || 1) && !cible.ko; i++) {
      const res = coup(cible, mult, !!F.perce, geste !== "attaque" ? "crit" : "");
      total += res.reel; crit ||= res.crit; renvoi += res.renvoi;
    }
    note = geste === "attaque"
      ? `${nom(u)} frappe ${nom(cible)} : −${total}${crit ? " (critique)" : ""}`
      : `${nom(u)} — ${K.nom} sur ${nom(cible)} : −${total}`;
    if (renvoi) note += ` (renvoi : −${renvoi})`;
    if (cible.ko) note += " — à terre";
    else if (geste === "entaille") { cible.saigne = etoile ? 3 : 2; cible.saigneD = Math.max(1, Math.round(atqDe(partie, u) * (etoile ? 0.65 : 0.4))); note += ", qui saigne"; }
    else if (geste === "marque") { cible.marque = 2; cible.marqueDe = u.uid; cible.marqueVal = etoile ? 0.9 : 0.6; effets.push({ uid: cible.uid, txt: "Marqué", cls: "info" }); }
    else if (geste === "piege") {
      if (cible.boss) note += " (le gardien s'en dégage)";
      else { cible.etourdi = 1; effets.push({ uid: cible.uid, txt: "Piégé", cls: "info" }); note += ", qui perdra son tour"; }
    }
    if (geste === "trait") {
      const autre = enFace.filter((x) => x !== cible && !x.ko);
      if (autre.length) { const x = choisir(r, autre); const res = coup(x, mult); note += `, et −${res.reel} à ${nom(x)}`; }
    }
    if (geste === "bouclier") { u.parade = etoile ? 4 : 2; effets.push({ uid: u.uid, txt: `Armure +${u.parade}`, cls: "info" }); }
    if (geste === "ripostee") { u.riposte = etoile ? 1.5 : 1; effets.push({ uid: u.uid, txt: "Garde haute", cls: "info" }); }
    if (geste === "secours") { const b = plusBlesse(); if (b) { const g = soigner(b, Math.ceil(atqDe(partie, u) * (etoile ? 0.5 : 1 / 3))); if (g) note += `, ${nom(b)} +${g}`; } }
    if (geste === "drain" && total) { const g = soigner(u, total / 2); if (g) note += `, +${g} PV`; }
    if (geste === "coupbas" && u.camp === "a") { const po = gagner(partie, entre(r, 1, 3) * echelle(partie) * (etoile ? 2 : 1)); effets.push({ uid: u.uid, txt: `+${po} PO`, cls: "info" }); note += `, +${po} PO`; }
  } else if (geste === "soin") {
    const s = soigner(cible, (atqDe(partie, u) + 2) * p);
    note = `${nom(u)} soigne ${nom(cible)} : +${s}`;
  } else if (geste === "vague" || geste === "tempete") {
    const mult = (geste === "tempete" ? 1.25 : 1) * p;
    for (const e of enFace) coup(e, mult);
    note = geste === "vague"
      ? `${nom(u)} déchaîne la brume sur ${u.camp === "a" ? "tous les adversaires" : "toute l'équipe"}.`
      : `${nom(u)} lève une tempête sur ${u.camp === "a" ? "tous les adversaires" : "toute l'équipe"}.`;
  } else if (geste === "provoc") {
    u.provoque = 1; u.armureProvoc = etoile ? 5 : 2;
    effets.push({ uid: u.uid, txt: "Provocation", cls: "info" });
    note = `${nom(u)} attire les coups sur lui.`;
  } else if (geste === "galva") {
    // Décompté aux tours du meneur : chacun en profite trois fois.
    const v = etoile ? 5 : 3;
    for (const a of siens) { a.galva = 3; a.galvaVal = v; a.galvaDe = u.uid; effets.push({ uid: a.uid, txt: `+${v} ATQ`, cls: "info" }); }
    note = `${nom(u)} galvanise ${u.camp === "a" ? "l'équipe" : "les siens"}.`;
  } else if (geste === "balayage") {
    for (const a of vivants(partie.equipe)) coup(a, 0.6);
    note = `${nom(u)} balaie toute l'équipe.`;
  } else if (geste === "rempart") {
    const v = etoile ? 5 : 3;
    for (const a of siens) { a.rempart = tenueRempart(u); a.rempartVal = v; effets.push({ uid: a.uid, txt: "Rempart", cls: "info" }); }
    note = `${nom(u)} dresse un rempart devant ${u.camp === "a" ? "l'équipe" : "les siens"}.`;
  } else if (geste === "fumigene") {
    const R = REMPARTS.fumigene, v = etoile ? R.esquiveEtoile : R.esquive;
    for (const a of siens) { a.fumee = tenueRempart(u); a.fumeeVal = v; effets.push({ uid: a.uid, txt: "Fumée", cls: "info" }); }
    note = `${nom(u)} lance une boule fumigène : ${u.camp === "a" ? "l'équipe disparaît" : "les siens disparaissent"} dans la fumée.`;
  } else if (geste === "epines") {
    const R = REMPARTS.epines;
    for (const a of siens) {
      a.epines = tenueRempart(u); a.epinesVal = etoile ? R.renvoiEtoile : R.renvoi; a.epinesArm = etoile ? R.armureEtoile : R.armure;
      effets.push({ uid: a.uid, txt: "Épines", cls: "info" });
    }
    note = `${nom(u)} fait pousser un mur d'épines devant ${u.camp === "a" ? "l'équipe" : "les siens"}.`;
  } else if (geste === "ravit") {
    const s = atqDe(partie, u) * p;
    for (const a of siens) soigner(a, s);
    note = `${nom(u)} ravitaille ${u.camp === "a" ? "l'équipe" : "les siens"}.`;
  } else if (geste === "souffle") {
    const part = etoile ? 0.65 : 0.4;
    const tombes = (u.camp === "a" ? partie.equipe : C.ennemis).filter((a) => a.ko).sort((a, b) => b.pvMax - a.pvMax);
    if (tombes.length) {
      const a = tombes[0]; a.ko = false; a.pv = Math.max(1, Math.ceil(a.pvMax * part));
      effets.push({ uid: a.uid, txt: `+${a.pv}`, cls: "soin", anim: "soigne" });
      note = `${nom(u)} relève ${nom(a)}.`;
    } else {
      const b = plusBlesse(); const g = b ? soigner(b, b.pvMax * part) : 0;
      note = g ? `${nom(u)} rend son souffle à ${nom(b)} : +${g}` : `${nom(u)} reprend son souffle.`;
    }
  } else if (geste === "ralliement") {
    // Le +ATQ passe par le galvanisé (deux tours du meneur), sans écraser un plus fort.
    const v = etoile ? 3 : 2;
    for (const a of siens) {
      if (a !== u) a.cd = etoile ? 0 : Math.max(0, a.cd - 2);
      const actif = a.galva > 0 ? a.galvaVal || 3 : 0;
      if (actif <= v) { a.galva = Math.max(a.galva, 2); a.galvaVal = v; a.galvaDe = u.uid; }
      effets.push({ uid: a.uid, txt: `Rallié +${v}`, cls: "info" });
    }
    note = `${nom(u)} rallie ${u.camp === "a" ? "l'équipe" : "les siens"}.`;
  } else if (geste === "voile") {
    cible.voile = 1;
    effets.push({ uid: cible.uid, txt: "Voilé", cls: "info" });
    if (etoile) soigner(cible, cible.pvMax * 0.3);
    note = `${nom(u)} enveloppe ${nom(cible)} de brume.`;
  }
  // Recharge : comptée en tours de l'unité, le sien compris, d'où le +1.
  if (K?.place === "tech") { const cd = rechargeDe(u, geste); u.cd = cd ? cd + 1 : 0; }
  return { anim, cible: cible?.uid ?? null, effets, note, renvoi: renvoiTotal, pouvoirs: C.pouvoirs.splice(0) };
}

export function issue(partie, C) {
  // Les deux camps à terre (un renvoi ou des épines achèvent le dernier qui
  // frappe) : c'est une défaite, l'équipe ne peut pas continuer.
  if (!vivants(partie.equipe).length) return "defaite";
  if (!vivants(C.ennemis).length) return "victoire";
  return null;
}

/**
 * Les cibles qu'un camp peut frapper : s'il y a un provocateur en face, lui
 * seul. Vaut pour l'équipe comme pour les adversaires.
 */
export function ciblesPossibles(partie, C, camp) {
  const en_face = vivants(camp === "a" ? C.ennemis : partie.equipe);
  const provoc = en_face.filter((x) => x.provoque);
  return provoc.length ? provoc : en_face;
}

/**
 * Les adversaires. Un PNJ rival joue comme le pilote automatique joue pour
 * l'équipe, capacités comprises. Le bestiaire frappe : le fourbe achève, les
 * autres au hasard. Le gardien balaie toute l'équipe tous les trois tours.
 */
export function choixIA(partie, C, m, r) {
  if (m.boss) { C.compteBoss++; if (C.compteBoss % 3 === 0) return { geste: "balayage", cible: null }; }
  if (ROLES[m.role]) return choixAuto(partie, C, m, "menace");
  const cibles = ciblesPossibles(partie, C, "e");
  if (cibles.some((a) => a.provoque)) return { geste: "attaque", cible: cibles[0] };
  if (m.role === "fourbe") return { geste: "attaque", cible: [...cibles].sort((a, b) => a.pv - b.pv)[0] };
  const garde = cibles.find((a) => a.role === "garde");
  return { geste: "attaque", cible: garde && r() < 0.3 ? garde : choisir(r, cibles) };
}

export const STRATEGIES = {
  manuel: { nom: "Manuel", aide: "Vous choisissez chaque geste et chaque cible." },
  concentrer: { nom: "Concentrer", aide: "Tous sur l'adversaire le plus faible, capacités dès qu'elles sont prêtes." },
  menace: { nom: "Abattre la menace", aide: "Tous sur l'adversaire qui frappe le plus fort pour ce qu'il lui reste de PV." },
  prudence: { nom: "Prudence", aide: "Soigner et protéger d'abord, frapper ensuite la menace." },
};
export function choixAuto(partie, C, u, strategie) {
  const ennemis = ciblesPossibles(partie, C, u.camp);
  const allies = vivants(u.camp === "a" ? partie.equipe : C.ennemis);
  const faible = [...ennemis].sort((a, b) => a.pv - b.pv)[0];
  const menace = [...ennemis].sort((a, b) => atqDe(partie, b) / b.pv - atqDe(partie, a) / a.pv)[0];
  const cible = strategie === "concentrer" ? faible : menace;
  const blesse = [...allies].sort((a, b) => a.pv / a.pvMax - b.pv / b.pvMax)[0];
  const pret = u.cd === 0;
  const T = techDe(u);
  const frappe = { geste: gesteDe(u), cible };
  if (T === "soin" && blesse && blesse.pv / blesse.pvMax < (strategie === "prudence" ? 0.6 : 0.45)) return { geste: "soin", cible: blesse };
  if (!pret || !T) return frappe;
  switch (T) {
    case "provoc": return strategie === "prudence" || allies.some((a) => a !== u && a.pv / a.pvMax < 0.5) ? { geste: T, cible: null } : frappe;
    case "galva": return { geste: T, cible: null };
    case "ravit": return allies.reduce((s, a) => s + (a.pvMax - a.pv), 0) >= allies.length * 3 ? { geste: T, cible: null } : frappe;
    case "rempart": return allies.some((a) => !a.rempart) ? { geste: T, cible: null } : frappe;
    case "fumigene": return allies.some((a) => !a.fumee) ? { geste: T, cible: null } : frappe;
    case "epines": return allies.some((a) => !a.epines) ? { geste: T, cible: null } : frappe;
    case "vague": case "tempete": return ennemis.length >= 2 ? { geste: T, cible: null } : frappe;
    case "lourde": case "vise": case "coupbas": case "drain": return { geste: T, cible };
    case "marque": { const x = cible?.marque ? ennemis.find((e) => !e.marque) : cible; return x ? { geste: T, cible: x } : frappe; }
    case "piege": { const x = cible && !cible.boss && !cible.etourdi ? cible : ennemis.find((e) => !e.boss && !e.etourdi); return x ? { geste: T, cible: x } : frappe; }
    case "execution": { const x = ennemis.filter((e) => e.pv / e.pvMax < 0.35).sort((a, b) => b.pv - a.pv)[0]; return x ? { geste: T, cible: x } : frappe; }
    case "souffle": {
      const tombe = (u.camp === "a" ? partie.equipe : C.ennemis).some((a) => a.ko && !a.recrue);
      return tombe || (blesse && blesse.pv / blesse.pvMax < 0.4) ? { geste: T, cible: null } : frappe;
    }
    case "voile": return blesse && blesse.pv / blesse.pvMax < 0.5 && !blesse.voile ? { geste: T, cible: blesse } : frappe;
    case "ralliement": return allies.reduce((s, a) => s + (a === u ? 0 : a.cd), 0) >= 2 || allies.every((a) => !(a.galva > 0)) ? { geste: T, cible: null } : frappe;
    default: return frappe;
  }
}

export function victoire(partie, C, r, _artefacts) {
  const base = C.ennemis.reduce((s, m) => s + (m.mimique ? MIMIQUES[m.mimique].butin : m.boss ? 12 : m.elite ? 4 : 1.5) * echelle(partie) + entre(r, 0, 2), 0);
  const po = gagner(partie, Math.round(C.genre === "elite" ? base * 1.5 : base));
  partie.stats.ennemis += C.ennemis.length;
  partie.stats.kobolds = (partie.stats.kobolds || 0) + C.ennemis.filter((m) => m.kobold).length;
  if (C.genre === "boss") partie.stats.gardiens++;
  // Expérience : un point par adversaire et par étage, trois pour une élite,
  // cinq par étage pour le gardien. Toute l'équipe la reçoit, tombés compris :
  // ils étaient de l'expédition.
  const xp = C.ennemis.reduce((s, m) => s + (m.mimique ? MIMIQUES[m.mimique].xp : m.boss ? 5 : m.elite ? 3 : 1) * partie.etage, 0);
  for (const u of partie.equipe) { Object.assign(u, { cd: 0 }, ETATS); u.xp = (u.xp || 0) + xp; }
  // La relique que gardaient les adversaires change de camp (prêtée par le
  // marais, elle est d'abord rendue : gardée s'il y a de la place, vendue sinon).
  rendrePret(partie);
  const relique = prendreRelique(partie, C.relique || null);
  // Bivouac et relève (pouvoirs) : l'équipe souffle après la victoire.
  const m = modsEquipe(partie);
  const pouvoirs = [];
  for (const u of partie.equipe) {
    if (u.ko && m.releve) {
      u.ko = false; u.pv = Math.max(1, Math.ceil(u.pvMax * m.releve));
      pouvoirs.push({ mec: "releve", camp: "a", origine: origineDe(partie, "a", "releve"), uid: u.uid, valeur: u.pv });
    } else if (!u.ko && m.finCombat && u.pv < u.pvMax) {
      const g = Math.min(u.pvMax - u.pv, Math.ceil(u.pvMax * m.finCombat)); u.pv += g;
      pouvoirs.push({ mec: "finCombat", camp: "a", origine: origineDe(partie, "a", "finCombat"), uid: u.uid, valeur: g });
    }
  }
  return C.genre === "boss"
    ? { titre: `Étage ${partie.etage} nettoyé`, texte: "Le gardien tombe. Plus bas, la brume est plus épaisse — et les bourses plus lourdes.", po, relique, pouvoirs }
    : C.genre === "mimique"
      ? { titre: "Le coffre est à vous", texte: `${C.ennemis[0].c.nom} ne bougera plus. Son ventre était plein.`, po, relique, pouvoirs }
      : { titre: "Victoire", texte: `${C.ennemis.length} adversaires à terre.`, po, relique, pouvoirs };
}
/** On ne fuit ni un gardien, ni seul, ni au donjon infini : là, on tient jusqu'au bout. */
export const peutFuir = (partie, C) => partie.mode !== "infini" && C.genre !== "boss" && vivants(partie.equipe).length >= 2;

/**
 * La retraite coûte cher. Deux cinquièmes du sac tombent dans la débandade,
 * chacun y laisse un sixième de ses PV, et le compagnon le plus mal en point
 * (hors recrue ramassée en route) reste derrière pour couvrir les autres : il quitte l'expédition, et sa
 * carte part en convalescence un jour (voir `convalescences`).
 */
export function fuir(partie) {
  rendrePret(partie);
  const perte = Math.round(partie.sac * 0.4);
  partie.sac -= perte;
  for (const u of vivants(partie.equipe)) u.pv = Math.max(1, u.pv - Math.ceil(u.pvMax / 6));
  // Le sacrifié est choisi parmi les cartes du joueur : la recrue, ramassée à
  // mi-PV, était presque toujours la plus mal en point, et partait alors en
  // convalescence et en expérience sur une carte qu'on ne possède pas
  // forcément (voire en expédition). Une recrue ne reste derrière que s'il
  // n'y a qu'elles debout (deux recrues ramassées), et ne coûte alors rien.
  const parPv = (l) => [...l].sort((a, b) => a.pv / a.pvMax - b.pv / b.pvMax)[0];
  const reste = parPv(vivants(partie.equipe).filter((u) => !u.recrue)) || parPv(vivants(partie.equipe));
  partie.equipe = partie.equipe.filter((u) => u !== reste);
  if (!reste.recrue) {
    partie.perdus.push(reste.c);
    // Le compagnon resté derrière garde ce qu'il a appris jusque-là.
    partie.xpPerdus = { ...(partie.xpPerdus || {}), [`${reste.c.ext}:${reste.c.id}`]: reste.xp || 0 };
  }
  partie.stats.fuites = (partie.stats.fuites || 0) + 1;
  return { titre: "Repli", texte: `Vous battez en retraite. ${perte} PO glisse${perte > 1 ? "nt" : ""} du sac dans la débandade, chacun y laisse des plumes, et ${reste.c.nom} reste derrière pour couvrir les autres${reste.recrue ? "." : " : retour au camp demain."}` };
}

/**
 * Les cartes que l'expédition met au repos, et pour combien de jours, à la
 * manière de Darkest Dungeon. Une défaite immobilise toute l'équipe un jour
 * par étage atteint ; un compagnon laissé derrière dans une fuite, un jour.
 * Le recrue ramassée en route n'est pas à nous : elle n'est pas comptée.
 */
export function convalescences(partie, iss) {
  const l = new Map();
  const mettre = (c, j) => { const k = `${c.ext}:${c.id}`; l.set(k, Math.max(l.get(k) || 0, j)); };
  for (const c of partie.perdus || []) mettre(c, 1);
  // Au donjon infini, l'étage n'a pas de fin : le repos est d'un jour.
  const jours = partie.mode === "infini" ? 1 : partie.etage;
  if (iss === "defaite") for (const u of partie.equipe) if (!u.recrue) mettre(u.c, jours);
  return [...l.entries()].map(([cle, jours]) => ({ cle, jours }));
}

/**
 * La part d'expérience d'une recrue ramassée en route (1.1.2) : elle apprend
 * moins vite que la garde partie du camp. Elle n'est créditée que si le joueur
 * possède la carte (voir crediterXP) : sans quoi un palier rainbow lui
 * offrirait un exemplaire qu'il n'a jamais tiré.
 */
export const XP_RECRUE = 0.5;

/**
 * L'expérience que rapporte une descente, carte par carte. Remonter la garde
 * entière ; tomber n'en laisse que la moitié. La recrue, ramassée en route,
 * en prend sa part minorée (XP_RECRUE), marquée `recrue`.
 */
export function gainsXP(partie, iss) {
  // Au donjon infini, on ne remonte pas : la chute est la fin normale, elle ne coûte rien.
  const f = (iss === "defaite" && partie.mode !== "infini" ? 0.5 : 1) * (partie.xpMode ?? 1) * (1 + (modsEquipe(partie).xp || 0));
  const l = partie.equipe.filter((u) => !u.recrue).map((u) => ({ c: u.c, xp: Math.round((u.xp || 0) * f) }));
  // La source de pouvoir apprend avec l'équipe : la moyenne de ce qu'ont gagné les compagnons.
  if (partie.source?.c && l.length) l.push({ c: partie.source.c, xp: Math.round(l.reduce((s, x) => s + x.xp, 0) / l.length) });
  for (const c of partie.perdus || []) l.push({ c, xp: Math.round(((partie.xpPerdus || {})[`${c.ext}:${c.id}`] || 0) * (partie.xpMode ?? 1)) });
  // Les recrues après la moyenne : la source apprend de la garde, pas d'elles.
  for (const u of partie.equipe) if (u.recrue) l.push({ c: u.c, xp: Math.round((u.xp || 0) * f * XP_RECRUE), recrue: true });
  return l.filter((x) => x.xp > 0);
}

/**
 * La photo de l'équipe d'un record de profondeur (1.1.2), telle que le
 * classement la montre : les compagnons (recrues et tombés compris), la
 * source, les reliques gardées (pas celle que le marais prête) et les autels.
 * Les niveaux sont ceux du départ ; la fin de descente les remet à jour
 * après l'expérience gagnée (voir jeu/donjon.js).
 */
export function photoRecord(partie) {
  const ref = (c) => ({ ext: c.ext, id: c.id });
  return {
    etage: partie.etage, gardiens: partie.stats?.gardiens || 0, autels: partie.benediction || 0,
    cartes: partie.equipe.map((u) => {
      const n = Object.values(u.etoiles || {}).filter(Boolean).length;
      return { ...ref(u.c), niveau: u.niveau || 1, ...(n ? { etoiles: n } : {}), ...(u.recrue ? { recrue: true } : {}) };
    }),
    source: partie.source?.c ? { ...ref(partie.source.c), niveau: partie.source.niveau || 1, ...(partie.source.etoile ? { etoile: true } : {}) } : null,
    reliques: (partie.reliques || []).filter((a) => !a.pretee).map(ref),
  };
}

/** Ce qu'une fiche d'unité doit dire : rôle ou trait, compétences, et son état. */
export function fiche(partie, u) {
  const R = ROLES[u.role];
  const lignes = [];
  const pourEux = (t) => (u.camp === "e" ? t.replace("un allié", "un des siens").replace("toute l'équipe", "tous les siens").replace("tous les adversaires", "toute votre équipe") : t);
  if (u.boss) lignes.push({ t: "Gardien", d: "Balaie toute l'équipe tous les trois tours (×0,6)." });
  if (u.elite) lignes.push({ t: "Élite", d: "PV et ATQ renforcés." });
  if (R) {
    lignes.push({ t: R.nom, d: R.passif || "" });
    const g = COMPETENCES[gesteDe(u)], t = COMPETENCES[techDe(u)];
    if (g.id !== "attaque" || u.etoiles?.geste) lignes.push({ t: `${g.nom}${u.etoiles?.geste ? " ★" : ""}`, d: pourEux(u.etoiles?.geste ? g.etoile : g.aide) });
    lignes.push({ t: `${t.nom}${u.etoiles?.tech ? " ★" : ""}`, d: `${pourEux(u.etoiles?.tech ? t.etoile : t.aide)}${u.cd > 0 ? ` — prêt dans ${u.cd} tour${u.cd > 1 ? "s" : ""}` : " — prêt"}` });
  } else if (TRAITS[u.role]) lignes.push({ t: TRAITS[u.role].nom, d: TRAITS[u.role].aide });
  if (u.provoque) lignes.push({ t: "Provocation", d: `Attire tous les coups, armure +${u.armureProvoc || 2}.` });
  if (u.galva > 0) lignes.push({ t: "Galvanisé", d: `+${u.galvaVal || 3} ATQ.` });
  if (u.rempart > 0) lignes.push({ t: "Rempart", d: `Armure +${u.rempartVal || 3}.` });
  if (u.fumee > 0) lignes.push({ t: "Fumée", d: `${Math.round((u.fumeeVal || 0) * 100)} % de chances d'esquiver un coup, à la place de toute autre esquive.` });
  if (u.epines > 0) lignes.push({ t: "Épines", d: `Armure +${u.epinesArm || 0}, renvoie ${Math.round((u.epinesVal || 0) * 100)} % des dégâts reçus.` });
  if (u.parade > 0) lignes.push({ t: "Bouclier levé", d: `Armure +${u.parade}.` });
  if (u.riposte > 0) lignes.push({ t: "Garde haute", d: "Rend une partie des coups reçus." });
  if (u.voile) lignes.push({ t: "Voilé", d: "Ne peut pas être touché." });
  if (u.marque > 0) lignes.push({ t: "Marqué", d: `+${Math.round((u.marqueVal || 0.5) * 100)} % de dégâts subis.` });
  if (u.saigne > 0) lignes.push({ t: "Saigne", d: `−${u.saigneD} à chacun de ses tours, encore ${u.saigne}.` });
  if (u.etourdi > 0) lignes.push({ t: "Piégé", d: "Perd son prochain tour." });
  return { nom: u.nomAffiche || u.c.nom, stats: `${u.camp === "a" ? `Niveau ${u.niveau || 1} · ` : ""}${u.pv} / ${u.pvMax} PV · ATQ ${atqDe(partie, u)} · INI ${u.ini}`, lignes };
}
/** Ce que l'on rapporte : tout le sac en remontant, un quart si l'équipe tombe. */
export const rapporte = (partie, iss) => (iss === "defaite" && partie.mode !== "infini" ? Math.round(partie.sac * 0.25) : partie.sac);

/**
 * Le donjon du jour impose sa composition et sa source : quatre rôles (deux
 * fois le même au plus) et un lieu, tirés chaque jour parmi les cartes que
 * le joueur peut emmener. La graine est la même pour tous ; le résultat
 * dépend de la collection. Rend null s'il n'y a pas quatre compagnons.
 */
export function compositionDuJour(jour, allies, lieux = []) {
  if (allies.length < 4) return null;
  const r = tirage(hacher(`composition-${jour}`));
  const dispo = {};
  for (const c of allies) { const k = roleCarte(c); dispo[k] = (dispo[k] || 0) + 1; }
  const ordre = Object.keys(ROLES).filter((k) => dispo[k]);
  const roles = {};
  for (let i = 0; i < 4; i++) {
    const libres = ordre.filter((k) => (roles[k] || 0) < dispo[k]);
    const varies = libres.filter((k) => (roles[k] || 0) < 2);
    const k = choisir(r, varies.length ? varies : libres);
    roles[k] = (roles[k] || 0) + 1;
  }
  // Les Grandes Ruines Centrales ne sont jamais imposées : leur place de plus
  // ne va qu'à une équipe de communes, que la composition du jour ne garantit pas.
  const tri = [...lieux].filter((l) => !sourceDe(l).m.includes("ruines"))
    .sort((a, b) => `${a.ext}:${a.id}`.localeCompare(`${b.ext}:${b.id}`));
  const lieu = tri.length ? tri[Math.floor(r() * tri.length)] : null;
  return { roles, lieu: lieu ? `${lieu.ext}:${lieu.id}` : null };
}

const cleCarte = (c) => `${c.ext}:${c.id}`;
/**
 * L'imposition du jour tient-elle encore ? Elle est figée à la première
 * visite, mais une carte peut sortir de la collection depuis (STAR RESET,
 * vente) ou partir au repos (chute au donjon infini) : la composition ne
 * pouvait plus être remplie, et le donjon du jour restait bloqué jusqu'au
 * lendemain. `allies` : les alliés possédés qui peuvent encore descendre
 * aujourd'hui (une carte en expédition compte, on peut la rappeler) ;
 * `lieux` : les lieux possédés.
 */
export function impositionTenable(i, allies, lieux = []) {
  if (!i?.roles) return false;
  if (i.lieu && !lieux.some((l) => cleCarte(l) === i.lieu)) return false;
  const n = {};
  for (const c of allies) n[roleCarte(c)] = (n[roleCarte(c)] || 0) + 1;
  return Object.entries(i.roles).every(([r, k]) => (n[r] || 0) >= k);
}

/**
 * Ce qui manque côté source pour descendre, ou null. Au donjon du jour, le
 * lieu imposé (« expedition » s'il est sur les routes, « perdu » s'il n'est
 * plus dans la collection). Ailleurs, un lieu n'est exigé que si l'un d'eux
 * est disponible : tous en expédition, on descend sans source, comme un
 * joueur qui n'en a pas.
 */
export function manqueSource({ impose = null, lieux = [], cle = null, enExpedition = () => false }) {
  if (impose) {
    if (!impose.lieu) return null;
    const l = lieux.find((x) => cleCarte(x) === impose.lieu);
    return !l ? "perdu" : enExpedition(l) ? "expedition" : null;
  }
  const dispo = lieux.filter((l) => !enExpedition(l));
  if (!dispo.length) return null;
  return dispo.some((l) => cleCarte(l) === cle) ? null : "choisir";
}

/**
 * L'apprentissage : un Donjon adouci pour qui découvre le mode. Les
 * adversaires sont affaiblis, le butin aussi, et les deux remontent en ligne
 * droite jusqu'au jeu normal à la `jusqua`-ième descente jouée. `cfg` vient
 * de `DONJON.apprentissage` (src/config/tiers.js).
 */
export function apprentissage(descentes, cfg) {
  if (!cfg || !cfg.jusqua) return { difficulte: 1, gain: 1, avance: 1, restant: 0 };
  const a = Math.max(0, Math.min(1, descentes / cfg.jusqua));
  const lisse = (x0) => Math.round((x0 + (1 - x0) * a) * 100) / 100;
  return { difficulte: lisse(cfg.difficulte), gain: lisse(cfg.gain), avance: a, restant: Math.max(0, Math.ceil(cfg.jusqua - descentes)) };
}

/** Les descentes jouées : voir `src/lib/compteurs.js`. */
export { descentesJouees } from "../lib/compteurs.js";
