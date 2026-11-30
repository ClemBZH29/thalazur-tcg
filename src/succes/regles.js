/**
 * Les succès : le catalogue construit à partir des extensions, ce que la
 * partie mesure, ce qui est atteint, et la réclamation.
 *
 * Rien ici ne touche au navigateur ni au catalogue des extensions (qui passe
 * par `import.meta.glob`) : les extensions arrivent en paramètre. C'est ce qui
 * permet aux tests et à `scripts/audit-succes.mjs` de rejouer exactement les
 * formules du site.
 *
 * ── Ce qu'un succès réclamé laisse dans la partie ─────────────────────────
 *   etat.succes[id] = { t, po, n, cle }
 * La date de réclamation, et ce qu'il a rapporté. Garder la récompense avec la
 * réclamation rend la fusion entre appareils autonome : si deux appareils
 * réclament le même palier chacun de leur côté, `fusion.js` sait ce qu'il faut
 * reprendre sans relire le barème (voir `fusionnerSucces`).
 */
import { lireSaison, saisonDuJour, titresSaisons } from "../saison/regles.js";
import { construirePool, deduireGrades } from "../lib/roster.js";
import { PJ, specialesPour } from "../config/speciales.js";
import { crediterGain } from "../lib/economie.js";
import { CHAPITRES, COLLECTION, GLOBAL, POIDS_SCORE, SACHET_LIBRE, TITRES_ANCIENS, pointsDe } from "../config/succes.js";
import { niveauDe } from "../donjon/experience.js";
import { FAVEURS } from "../mines/faveur.js";
import { record as recordMine } from "../mines/regles.js";
import { cadrageValide } from "../lib/cadrage.js";

const PALIERS = ["commun", "peucommun", "rare", "legendaire"];

/** Un mot de repère, sans accent ni casse : « Säab » et « Saäb » se rejoignent. */
const norm = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** La faction d'une carte, comme au Comptoir : la province d'un Lieu, la faction d'un PNJ ou d'un artéfact. */
export const factionDe = (c) => norm(c.type === "lieu" ? c.rep1 : c.rep3);

/** Ce que vaut « tous » dans une famille globale : les PJ, les faveurs du Fossoyeur. */
const TOUS = { pj: PJ.length, faveurs: FAVEURS.length };

const avecN = (texte, n) => texte.replaceAll("{n}", String(n)).replaceAll("{s}", n > 1 ? "s" : "");

/** Les cartes d'une extension qui comptent pour les succès : le roster, et ses full art. */
export function cartesExtension(ext) {
  const lignes = ext.roster?.lignes || [];
  const pool = construirePool(lignes, deduireGrades(lignes));
  return {
    roster: PALIERS.flatMap((t) => pool[t] || []),
    fullart: specialesPour(ext).fullart,
  };
}

function famille(id, categorie, def, paliers, extension = null) {
  return {
    id, categorie, extension, nom: def.nom, mesure: def.mesure,
    chapitre: def.chapitre || extension,
    paliers: paliers.map((p) => ({ ...p, id: `${id}@${p.seuil}`, points: pointsDe(p.recompense) })),
  };
}

/** Les provinces d'une extension qui ont assez de cartes pour une famille. */
export function provincesDe(roster) {
  const P = COLLECTION.provinces;
  return P.liste
    .map((p) => ({ ...p, cartes: roster.filter((c) => p.factions.includes(factionDe(c))).map((c) => c.id) }))
    .filter((p) => p.cartes.length >= P.min);
}

/**
 * Le catalogue complet : familles globales, puis les familles de collection
 * de chaque extension ouverte. Une extension « bientôt » n'a pas de roster
 * publié ; elle n'a donc pas encore de succès, et rien n'en est dévoilé.
 */
export function construireCatalogue(extensions) {
  const global = GLOBAL.map((f) => famille(f.id, "global", f,
    f.paliers.map((p) => {
      if (p.seuil !== "tous") return { ...p, quoi: avecN(f.quoi, p.seuil) };
      return { ...p, seuil: TOUS[f.mesure], quoi: f.tous };
    })));

  const parExtension = extensions
    .filter((e) => e.statut === "ouvert" && e.roster)
    .map((ext) => {
      const { roster, fullart } = cartesExtension(ext);
      const x = (t) => (t ? t.replaceAll("{ext}", ext.titre) : undefined);
      const C = COLLECTION;
      const familles = [];
      const ajouter = (cle, def, paliers) =>
        familles.push(famille(`${ext.id}:${cle}`, "collection", def,
          paliers.map((p) => ({ ...p, quoi: x(p.quoi), titre: x(p.titre) })), ext.id));

      ajouter("completion", { nom: C.completion.nom, mesure: "pct" },
        C.completion.paliers.map((p) => ({ ...p, quoi: avecN(C.completion.quoi, p.seuil) })));

      for (const [type, def] of Object.entries(C.type.types)) {
        const n = roster.filter((c) => c.type === type).length;
        if (!n) continue;
        // Des parts du type, ramenées à un nombre de cartes ; deux parts qui
        // tombent sur le même nombre n'en font qu'un palier.
        const vus = new Set();
        const paliers = C.type.parts.map((part, i) => ({ s: Math.max(1, Math.round(n * part)), r: C.type.recompenses[i] }))
          .filter(({ s }) => s < n && !vus.has(s) && vus.add(s))
          .map(({ s, r }) => ({ seuil: s, recompense: r, quoi: avecN(def.quoi, s) }));
        paliers.push({ seuil: n, recompense: C.type.tous, quoi: `Posséder ${def.tous}`, titre: def.titre });
        ajouter(`type-${type}`, { nom: def.nom, mesure: `type.${type}` }, paliers);
      }

      const nLeg = roster.filter((c) => c.tier === "legendaire").length;
      if (nLeg) {
        const seuils = [...new Set([1, Math.ceil(nLeg / 2), nLeg])];
        const recs = C.legendaires.recompenses.slice(-seuils.length);
        ajouter("legendaires", { nom: C.legendaires.nom, mesure: "legendaires" },
          seuils.map((s, i) => ({
            seuil: s, recompense: recs[i], quoi: avecN(C.legendaires.quoi, s),
            titre: i === seuils.length - 1 ? C.legendaires.titre : undefined,
          })));
      }

      // Rainbow : des nombres, puis la moitié du roster et le roster entier.
      // Un nombre qui atteint la moitié s'efface devant elle.
      const moitie = Math.ceil(roster.length / 2);
      const iris = C.irisees.paliers.filter((p) => p.seuil < moitie)
        .map((p) => ({ ...p, quoi: avecN(C.irisees.quoi, p.seuil) }));
      if (moitie > 0 && moitie < roster.length) iris.push({ seuil: moitie, ...C.irisees.moitie, quoi: `Posséder ${C.irisees.moitie.quoi}` });
      if (roster.length) iris.push({ seuil: roster.length, ...C.irisees.tout, quoi: `Posséder ${C.irisees.tout.quoi}` });
      ajouter("irisees", { nom: C.irisees.nom, mesure: "irisees" }, iris);

      if (fullart.length) {
        const fa = C.fullart.paliers.map((p) => ({ ...p, quoi: avecN(C.fullart.quoi, p.seuil) }));
        if (fullart.length > 1) fa.push({ seuil: fullart.length, ...C.fullart.toutes, quoi: `Obtenir ${C.fullart.toutes.quoi}` });
        ajouter("fullart", { nom: C.fullart.nom, mesure: "fullart" }, fa);
      }

      // Les provinces : toutes leurs cartes.
      for (const pr of provincesDe(roster)) {
        ajouter(`province-${pr.id}`, { nom: pr.nom, mesure: `province.${pr.id}` }, [
          { seuil: pr.cartes.length, ...C.provinces.toutes, quoi: `Posséder toutes les cartes de ${pr.nom}`, titre: pr.titre },
        ]);
      }

      // Les PJ ne comptent dans aucune famille d'extension ; ils sont là pour
      // retrouver une carte par son identifiant (carte préférée du classement).
      const pj = specialesPour(ext).pj || [];
      return { id: ext.id, titre: ext.titre, roster, fullart, pj, provinces: provincesDe(roster), familles };
    });

  const parId = new Map();
  for (const f of [...global, ...parExtension.flatMap((e) => e.familles)]) {
    for (const p of f.paliers) parId.set(p.id, { famille: f, palier: p });
  }
  return { global, extensions: parExtension, parId, chapitres: CHAPITRES };
}

/* ── Ce que la partie mesure ─────────────────────────────────────────────── */

const somme = (o) => Object.values(o || {}).reduce((n, v) => n + (Number(v) || 0), 0);

/** Mesures globales. `mine` est la sauvegarde des Mines déjà relue, ou null. */
export function mesuresGlobales(etat, mine) {
  const pj = new Set();
  for (const coll of Object.values(etat.collections || {})) {
    for (const [id, e] of Object.entries(coll || {})) {
      if (id.startsWith("pj-") && ((e?.normale || 0) > 0 || (e?.rainbow || 0) > 0)) pj.add(id);
    }
  }
  // L'expérience des cartes, Donjon et expéditions confondus : la même réserve.
  const xp = Object.values(etat.xp || {});
  return {
    boosters: somme(etat.boosters),
    // Le record de profondeur, toutes mines confondues (27/10/2026) : après un
    // effondrement, la mine en cours repart de la strate 1.
    strate: mine ? recordMine(mine) : 0,
    effondrements: mine?.effondrements || 0,
    ventes: etat.stats?.ventes || 0,
    affaires: etat.stats?.affaires || 0,
    gardiens: etat.stats?.gardiens || 0,
    remontees: etat.stats?.remontees || 0,
    pj: pj.size,
    expeditions: etat.stats?.expeditions || 0,
    lieuxRainbow: etat.stats?.lieuxRainbow || 0,
    dissous: etat.stats?.dissous || 0,
    forges: etat.stats?.forges || 0,
    commandes: etat.stats?.commandes || 0,
    faveurs: Array.isArray(mine?.faveurs) ? mine.faveurs.length : Number(mine?.faveurs) || 0,
    recordInfini: etat.donjon?.recordInfini || 0,
    achats: etat.stats?.achats || 0,
    missions: etat.stats?.missions || 0,
    semaines: etat.stats?.semaines || 0,
    niveauMax: xp.reduce((m, e) => Math.max(m, niveauDe(e?.xp || 0)), 0),
    rainbowXP: xp.filter((e) => e?.irisee).length,
    centenaires: xp.filter((e) => e?.cent).length,
  };
}

/**
 * Mesures de collection d'une extension. « Posséder », c'est avoir la case
 * normale remplie — le critère de la bibliothèque. La complétion ne compte
 * que le roster : les full art, à une chance sur 4096, rendraient les 100 %
 * inatteignables ; ils ont leur propre famille.
 */
export function mesuresExtension(ext, collection = {}) {
  const a = (c, v) => (collection[c.id]?.[v] || 0) > 0;
  const possedees = ext.roster.filter((c) => a(c, "normale"));
  const type = {};
  for (const c of possedees) type[c.type] = (type[c.type] || 0) + 1;
  const tenues = new Set(possedees.map((c) => c.id));
  const province = {};
  for (const p of ext.provinces || []) province[p.id] = p.cartes.filter((id) => tenues.has(id)).length;
  return {
    nb: possedees.length,
    total: ext.roster.length,
    // Arrondi par défaut : 100 veut dire toutes, jamais 219 sur 220.
    pct: ext.roster.length ? Math.floor((possedees.length * 100) / ext.roster.length) : 0,
    type,
    province,
    legendaires: possedees.filter((c) => c.tier === "legendaire").length,
    irisees: [...ext.roster, ...ext.fullart].filter((c) => a(c, "rainbow")).length,
    fullart: ext.fullart.filter((c) => a(c, "normale") || a(c, "rainbow")).length,
  };
}

/**
 * Les réclamations faites sous un autre barème, par famille : leurs seuils.
 *
 * Quand le barème déplace ses seuils (07/10/2026 : les types passent de 5,
 * 10, 25… à des parts du roster), un palier nouveau sous un seuil déjà payé
 * compte comme réclamé : on ne repaie pas un chemin déjà fait sous un autre
 * nom. Seules ces réclamations-là couvrent les paliers inférieurs. Une
 * réclamation du barème actuel ne couvre qu'elle-même : sinon réclamer
 * « 100 boosters » avant « 25 » marquait 25 comme payé sans l'avoir payé.
 *
 * Une réclamation est « d'un autre barème » quand son palier n'est plus au
 * catalogue, ou quand la récompense qu'elle a enregistrée n'est plus celle du
 * palier (strate 12 payait 720 PO, elle paie aujourd'hui deux sachets).
 */
function seuilsAnciens(catalogue, reclames) {
  const m = new Map();
  for (const [id, r] of Object.entries(reclames)) {
    const i = id.lastIndexOf("@");
    if (i < 0) continue;
    const actuel = catalogue.parId.get(id)?.palier;
    if (actuel) {
      const rec = actuel.recompense || {};
      if ((r?.po || 0) === (rec.po || 0) && (r?.n || 0) === (rec.sachets || 0)) continue;
    }
    const fam = id.slice(0, i), seuil = Number(id.slice(i + 1));
    if (!Number.isFinite(seuil)) continue;
    if (!m.has(fam)) m.set(fam, []);
    m.get(fam).push(seuil);
  }
  return m;
}

/**
 * Un seuil ancien couvre les paliers à son niveau ou en dessous, et un palier
 * à peine au-dessus. Ce second cas est celui du roster qui grandit : les
 * paliers de type et de légendaires sont des parts du roster, quatre PNJ de
 * plus font glisser « la moitié » de 100 à 102, et l'identifiant change avec
 * le seuil. Sans cette marge, le même palier se payait deux fois. Un dixième
 * du seuil (une carte au moins) absorbe une retouche de roster sans couvrir
 * le palier suivant du barème, toujours bien plus haut.
 */
const couvre = (anciens, seuil) =>
  anciens.some((s) => seuil <= s + Math.max(1, Math.round(s / 10)));

/** Un palier est réclamé s'il l'a été lui-même, ou couvert par un ancien seuil. */
const estReclame = (reclames, anciens, f, p) =>
  Boolean(reclames[p.id]) || couvre(anciens.get(f.id) || [], p.seuil);

const lire = (mesures, chemin) => chemin.split(".").reduce((o, k) => (o ? o[k] : 0), mesures) || 0;

/**
 * Tout le catalogue, confronté à la partie : pour chaque famille sa valeur
 * courante, et pour chaque palier s'il est atteint et s'il a été réclamé.
 */
export function evaluer(catalogue, etat, mine) {
  const reclames = etat.succes || {};
  const g = mesuresGlobales(etat, mine);
  const anciens = seuilsAnciens(catalogue, reclames);
  const juger = (f, mesures) => {
    const valeur = lire(mesures, f.mesure);
    return {
      ...f, valeur,
      paliers: f.paliers.map((p) => ({
        ...p, atteint: valeur >= p.seuil, reclame: estReclame(reclames, anciens, f, p),
      })),
    };
  };
  const global = catalogue.global.map((f) => juger(f, g));
  const extensions = catalogue.extensions.map((e) => {
    const m = mesuresExtension(e, (etat.collections || {})[e.id]);
    return { id: e.id, titre: e.titre, mesures: m, familles: e.familles.map((f) => juger(f, m)) };
  });
  const tous = [...global, ...extensions.flatMap((e) => e.familles)];
  const aReclamer = tous.flatMap((f) => f.paliers.filter((p) => p.atteint && !p.reclame).map((p) => p.id));
  return { global, extensions, aReclamer };
}

/** Où va un sachet offert : l'extension de la famille, ou un sachet au choix. */
export const cleSachet = (f) => f.extension || SACHET_LIBRE;

/**
 * Réclame des paliers. Chaque identifiant est revérifié sur la partie telle
 * qu'elle est : un palier inconnu, déjà réclamé ou pas encore atteint est
 * ignoré. Deux clics rapides ne paient donc qu'une fois.
 */
export function reclamer(catalogue, etat, ids, mine, maintenant = Date.now()) {
  const ouverts = new Set(evaluer(catalogue, etat, mine).aReclamer);
  const succes = { ...(etat.succes || {}) };
  const sachets = { ...(etat.sachets || {}) };
  let po = 0;
  const gagnes = [];
  for (const id of new Set(ids)) {
    if (!ouverts.has(id)) continue;
    const { famille: f, palier: p } = catalogue.parId.get(id);
    const r = p.recompense || {};
    const cle = cleSachet(f);
    succes[id] = { t: maintenant, po: r.po || 0, n: r.sachets || 0, cle };
    po += r.po || 0;
    if (r.sachets) sachets[cle] = (sachets[cle] || 0) + r.sachets;
    gagnes.push(id);
  }
  if (!gagnes.length) return { etat, gagnes, po: 0 };
  return { etat: { ...etat, succes, sachets, bourse: crediterGain(etat.bourse, po) }, gagnes, po };
}

/**
 * Les titres gagnés, dans l'ordre du catalogue. Un palier couvert par un
 * ancien seuil garde son titre : sinon le titre « tous les PNJ » se perdait
 * dès qu'une carte s'ajoutait au roster, sans pouvoir être réclamé de nouveau.
 */
export function titresObtenus(catalogue, etat) {
  const reclames = etat.succes || {};
  const anciens = seuilsAnciens(catalogue, reclames);
  const sortie = [];
  for (const [id, { famille, palier }] of catalogue.parId) {
    if (palier.titre && estReclame(reclames, anciens, famille, palier)) sortie.push({ id, titre: palier.titre });
  }
  // Un titre retiré du barème avec son palier reste à qui l'avait gagné,
  // sous son ancien identifiant (celui que `profil.titre` désigne).
  for (const [id, titre] of Object.entries(TITRES_ANCIENS)) {
    if (reclames[id] && !catalogue.parId.has(id)) sortie.push({ id, titre });
  }
  // Les titres des saisons : paliers de la jauge communautaire réclamés.
  return [...sortie, ...titresSaisons(etat)];
}

/**
 * La renommée : la somme des points des paliers réclamés (ou couverts par
 * une réclamation d'un ancien barème, comme pour les titres).
 */
export function renommeeDe(catalogue, etat) {
  const reclames = etat.succes || {};
  const anciens = seuilsAnciens(catalogue, reclames);
  let n = 0;
  for (const { famille, palier } of catalogue.parId.values()) {
    if (estReclame(reclames, anciens, famille, palier)) n += palier.points || 0;
  }
  return n;
}

/** La renommée qu'on aurait en réclamant tout le catalogue. */
export const renommeeTotale = (catalogue) =>
  [...catalogue.parId.values()].reduce((n, { palier }) => n + (palier.points || 0), 0);

/**
 * La carte préférée du profil, si le joueur la possède encore : sa version
 * rainbow s'il en a choisi la version rainbow, sinon un exemplaire normal ou
 * rainbow. Vendue ou dissoute depuis, elle ne s'affiche plus — le
 * classement ne montre que ce qui est dans la collection.
 */
export function cartePreferee(etat) {
  const c = etat.profil?.carte;
  if (!c || typeof c.ext !== "string" || typeof c.id !== "string") return null;
  const e = etat.collections?.[c.ext]?.[c.id];
  const rainbow = (e?.rainbow || 0) > 0;
  if (c.rainbow ? !rainbow : !((e?.normale || 0) > 0 || rainbow)) return null;
  // Le cadrage choisi au profil ne part que s'il existe : sans lui, chaque
  // client cadre sur le point focal de l'inventaire, comme une face de carte.
  const cadre = cadrageValide(c.cadre);
  return { ext: c.ext, id: c.id, rainbow: Boolean(c.rainbow), ...(cadre || {}) };
}

/** Une carte du catalogue par son extension et son identifiant : roster, full art ou PJ. */
export function carteDuCatalogue(catalogue, ext, id) {
  const e = catalogue.extensions.find((x) => x.id === ext);
  if (!e) return null;
  return e.roster.find((c) => c.id === id) || e.fullart.find((c) => c.id === id)
    || (e.pj || []).find((c) => c.id === id) || null;
}

/* ── Classement ──────────────────────────────────────────────────────────── */

/**
 * Le résumé public d'une partie, tel qu'il part dans `classement/{uid}`.
 *
 * Le score est la complétion pondérée de tout le catalogue ouvert, sur dix
 * mille : une légendaire pèse huit communes. Il récompense le collectionneur
 * plutôt que qui a ouvert le plus de sachets — les boosters ont leur colonne.
 */
function saisonPubliee(etat, jour = new Date().toLocaleDateString("sv")) {
  const s = saisonDuJour(jour);
  if (!s?.communaute) return {};
  const kobolds = Math.max(0, Math.floor(Number(lireSaison(etat, s).kobolds) || 0));
  return kobolds ? { saison: { id: s.id, kobolds } } : {};
}

function equipePubliee(etat) {
  const er = etat.donjon?.equipeRecord;
  if (!er?.montrer || (er.etage || 0) < (etat.donjon?.etageMax || 0)) return {};
  const { montrer: _m, maj: _t, ...equipe } = er;
  return { equipe };
}

export function resumeClassement(catalogue, etat, mine) {
  const g = mesuresGlobales(etat, mine);
  const reclames = etat.succes || {};
  let tenu = 0, total = 0;
  const extensions = {};
  const premiers = {};
  for (const e of catalogue.extensions) {
    const coll = (etat.collections || {})[e.id] || {};
    for (const c of e.roster) {
      const w = POIDS_SCORE[c.tier] || 1;
      total += w;
      if ((coll[c.id]?.normale || 0) > 0) tenu += w;
    }
    const m = mesuresExtension(e, coll);
    extensions[e.id] = { pct: m.pct, irisees: m.irisees };
    const complet = reclames[`${e.id}:completion@100`];
    if (complet) premiers[e.id] = complet.t;
  }
  return {
    score: total ? Math.round((tenu * 10000) / total) : 0,
    extensions,
    boosters: g.boosters,
    strate: g.strate,
    succes: Object.keys(reclames).filter((id) => catalogue.parId.has(id)).length,
    premiers,
    // Les colonnes du classement (13/10/2026) : une par module.
    renommee: renommeeDe(catalogue, etat),
    eclats: mine?.eclats || 0,
    ventes: g.ventes,
    heures: etat.stats?.heuresExpedition || 0,
    // Une partie d'avant le compteur d'étages repart de son record de
    // gardiens : un gardien par étage, l'étage atteint est au moins celui-là.
    etage: Math.max(etat.donjon?.etageMax || 0, etat.donjon?.recordInfini || 0),
    carte: cartePreferee(etat),
    // L'équipe du record (1.1.2), si le joueur la montre et qu'elle est bien
    // celle de l'étage affiché.
    ...equipePubliee(etat),
    // La colonne de la saison (30/11/2026) : les Kobolds vaincus pendant la
    // chasse en cours, avec l'identité de la saison pour qu'un compte d'une
    // saison passée ne s'affiche pas dans la suivante.
    ...saisonPubliee(etat),
  };
}

/**
 * Titres de primauté : pour chaque extension, le joueur qui a réclamé ses
 * 100 % le premier. Calculé à la lecture du classement, pas stocké : il n'y a
 * rien à attribuer ni à retirer, seulement une date à comparer.
 */
export function primautes(catalogue, lignes) {
  const sortie = {};
  for (const e of catalogue.extensions) {
    let meilleur = null;
    for (const l of lignes) {
      const t = l.premiers?.[e.id];
      if (typeof t === "number" && (!meilleur || t < meilleur.t)) meilleur = { uid: l.uid, t };
    }
    if (meilleur) sortie[e.id] = { ...meilleur, titre: `Première complétion de ${e.titre}` };
  }
  return sortie;
}
