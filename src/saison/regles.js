/**
 * La saison : portes du calendrier, défi du jour, paliers. Formules pures,
 * sans navigateur : les tests et `scripts/audit-saison.mjs` les rejouent
 * telles quelles. Le barème est dans `src/config/saisons.js`.
 *
 * ── Ce que la partie garde ────────────────────────────────────────────────
 *   etat.saisons = {
 *     [id]: {
 *       portes: [k…],                 portes ouvertes (1 = premier jour)
 *       rattrape: { jour, n },        portes manquées rouvertes ce jour-là
 *       defi: { jour, k, type, n, depart, reclame } | null,
 *       reussis: [k…],                défis payés, par jour de la saison
 *       paliers: [n…],                paliers de défis versés
 *       ensembles: [id…],             ensembles cosmétiques gagnés
 *       attente: [num…],              cartes promo gagnées pas encore versées
 *     },
 *   }
 * Le défi suit un compteur de la partie (ceux des missions de Bodégué) : la
 * progression est l'écart depuis `depart`, rien de ce qui précède ne compte.
 */
import { COSMETIQUES, MUSIQUE_SOURCES, SAISONS, SAISON_PAR_ID } from "../config/saisons.js";
import { slug } from "../lib/roster.js";
import { RYTHME } from "../config/missions.js";
import { gagnerDos } from "../config/dos.js";
import { crediterGain } from "../lib/economie.js";
import { TYPE_PAR_ID, jourLocal } from "../missions/regles.js";

/* ── Le calendrier ───────────────────────────────────────────────────────── */

const enJours = (jour) => Date.UTC(+jour.slice(0, 4), +jour.slice(5, 7) - 1, +jour.slice(8, 10)) / 86400000;

/** Jours de `a` à `b` (« AAAA-MM-JJ »), négatif si `b` vient avant. */
export const ecartJours = (a, b) => Math.round(enJours(b) - enJours(a));

/** « 2026-12-01 » + n jours. */
export function plusJours(jour, n) {
  const t = new Date((enJours(jour) + n) * 86400000);
  return t.toISOString().slice(0, 10);
}

/** La saison visible ce jour-là (de son début à la fin de sa grâce), ou null. */
export function saisonDuJour(jour, saisons = SAISONS) {
  return saisons.find((s) => s.debut <= jour && jour <= s.grace) || null;
}

/**
 * Les artéfacts promo qui entrent dans les reliques du Donjon (02/12/2026) :
 * ceux que la saison en cours déclare dans `reliques` (numéros de ses cartes
 * promo), pour tout le monde, possédés ou non, et seulement pendant la saison,
 * du premier jour à la fin de la grâce (`debut` à `grace`). Hors saison, aucun
 * artéfact promo ne tombe, pas même chez qui possède la carte : la Caisse de
 * vin du Tratoë, relique du Solstice, ne revient qu'avec le Solstice suivant,
 * si sa saison la déclare à son tour.
 */
export function reliquesPromo(artefacts, jour, saisons = SAISONS) {
  const ouvertes = saisons.filter((s) => s.debut <= jour && jour <= s.grace && s.reliques?.length);
  return artefacts.filter((c) => ouvertes.some((s) => c.ext === s.promo && s.reliques.includes(Number(c.num))));
}

/** Le rang du jour dans la saison : 1 le premier jour. Peut dépasser les portes (grâce). */
export const numero = (s, jour) => ecartJours(s.debut, jour) + 1;

/** Le dernier jour des défis et de la chasse : `finDefis`, sinon `fin`. */
export const finDefis = (s) => s.finDefis || s.fin;

/** La saison a-t-elle encore des défis ce jour-là ? */
export const enDefis = (s, jour) => s.debut <= jour && jour <= finDefis(s);

/** Millisecondes jusqu'à minuit local, pour le compte à rebours du défi. */
export function avantMinuit(d = new Date()) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) - d;
}

/* ── La musique ──────────────────────────────────────────────────────── */

/**
 * Le thème du Donjon : celui de la source de pouvoir si elle en appelle un
 * (le Coin du feu, toute l'année), sinon celui de la saison en cours si le
 * joueur l'a gardé (`musiqueSaison`, réglage du profil), sinon le thème du Donjon.
 */
export function themeDonjon({ saison = null, source = null, musiqueSaison = true } = {}) {
  const parSource = source ? MUSIQUE_SOURCES[`${source.ext}:${slug(source.nom || "")}`] : null;
  if (parSource) return parSource;
  if (saison?.musique && musiqueSaison) return saison.musique;
  return "donjon";
}

/* ── L'état d'une saison dans la partie ──────────────────────────────────── */

export const saisonVide = () => ({
  portes: [], rattrape: null, defi: null, reussis: [], paliers: [], ensembles: [], attente: [],
  // La chasse communautaire : Kobolds abattus, tickets de l'infini dépensés
  // pendant l'événement, paliers de la jauge réclamés.
  kobolds: 0, tickets: 0, communs: [],
});

export const lireSaison = (etat, s) => ({ ...saisonVide(), ...(etat?.saisons?.[s.id] || {}) });

/**
 * `cree` : le jour réel (jamais le jour simulé de l'essai) où la saison est
 * entrée dans la partie. Une saison née avant son ouverture vient d'un essai,
 * et `purgerAvantSaisons` la retire même après l'ouverture (30/11/2026).
 */
const ecrire = (etat, s, S) => ({
  ...etat, saisons: { ...(etat.saisons || {}), [s.id]: { ...S, cree: S.cree || new Date().toLocaleDateString("sv") } },
});

/* ── Les défis ───────────────────────────────────────────────────────────── */

/** Le défi du rang `k` : celui du barème s'il est faisable, le secours sinon. */
export function defiPrevu(s, k, ctx) {
  const prevu = s.defis[k - 1];
  if (!prevu) return null;
  const t = TYPE_PAR_ID[prevu.type];
  const faisable = t && (!t.dispo || !ctx || t.dispo(ctx, { n: prevu.n, boosters: RYTHME.jour }));
  return faisable ? prevu : s.secours;
}

const avecN = (texte, n) => texte.replaceAll("{n}", n.toLocaleString("fr-FR")).replaceAll("{s}", n > 1 ? "s" : "");

/**
 * La cible d'un défi confié : celle du barème du jour si le défi est bien
 * celui du barème (même type), sinon celle qu'il portait en étant confié.
 * Un barème corrigé en cours de journée s'applique ainsi au défi déjà
 * confié, sans toucher à `depart` : ce qui est déjà fait reste compté
 * (23/12/2026, défi du jour à 4 commandes au lieu de 5).
 */
export function cibleDefi(s, D) {
  const prevu = s.defis[D.k - 1];
  return prevu && prevu.type === D.type ? prevu.n : D.n;
}

/** Le défi confronté aux compteurs du moment. */
export function jugerDefi(s, D, mesures) {
  if (!D) return null;
  const t = TYPE_PAR_ID[D.type];
  const n = cibleDefi(s, D);
  const valeur = Math.max(0, Math.min(n, (mesures[t.mesure] || 0) - (D.depart || 0)));
  return {
    ...D,
    n,
    quoi: avecN(t.quoi, n),
    mode: t.mode,
    valeur,
    atteint: valeur >= n,
    recompense: s.defi,
  };
}

/* ── Ce que voit le joueur ───────────────────────────────────────────────── */

/**
 * Portes manquées que le joueur peut encore rouvrir aujourd'hui : une par
 * jour, jusqu'à la fin de la grâce (12/11/2026, Clément) : pas de veillée
 * qui rouvre tout, sans quoi passer le 31/12 suffirait.
 */
export function rattrapagesRestants(s, S, jour) {
  const pris = S.rattrape?.jour === jour ? S.rattrape.n || 0 : 0;
  return Math.max(0, s.rattrapage - pris);
}

/** La porte `k` peut-elle s'ouvrir ce jour-là ? */
export function porteOuvrable(s, S, k, jour) {
  const n = numero(s, jour);
  if (k < 1 || k > s.portes.length || k > n || jour > s.grace) return false;
  if (S.portes.includes(k)) return false;
  return k === n || rattrapagesRestants(s, S, jour) > 0;
}

/**
 * Tout ce que la page montre. `mesures` : `mesuresMissions(etat)`.
 * `aReclamer` compte ce qui attend un geste : portes ouvrables, défi rempli.
 */
export function evaluerSaison(etat, s, { jour, mesures }) {
  const S = lireSaison(etat, s);
  const n = numero(s, jour);
  const portes = s.portes.map((recompense, i) => {
    const k = i + 1;
    return {
      k, jour: plusJours(s.debut, i), recompense,
      ouverte: S.portes.includes(k),
      ouvrable: porteOuvrable(s, S, k, jour),
      aujourdhui: k === n,
      avenir: k > n,
    };
  });
  const brut = S.defi?.jour === jour ? S.defi : null;
  const defi = jugerDefi(s, brut, mesures);
  const reussis = S.reussis.length;
  const ouvrables = portes.filter((p) => p.ouvrable);
  // Une porte manquée ne se signale que si elle peut s'ouvrir : sinon la
  // pastille resterait allumée sur une promesse qu'on ne peut pas tenir.
  const aReclamer = (ouvrables.some((p) => p.aujourdhui) ? 1 : 0)
    + (ouvrables.some((p) => !p.aujourdhui) ? 1 : 0)
    + (defi?.atteint && !defi.reclame ? 1 : 0);
  return {
    saison: s, jour, numero: n, portes, defi,
    defisFinis: !enDefis(s, jour),
    rattrapages: rattrapagesRestants(s, S, jour),
    reussis,
    paliers: s.paliers.map((p) => ({ ...p, atteint: S.paliers.includes(p.n), reste: Math.max(0, p.n - reussis) })),
    ensembles: S.ensembles,
    aReclamer,
  };
}

/* ── Ce qui fait bouger la partie ────────────────────────────────────────── */

/**
 * Verse une récompense. `cartes` : num → carte de l'extension promo (avec
 * son `id`). Une carte promo pas encore au catalogue est mise de côté dans
 * `attente` et versée dès qu'elle y entre (`verserAttente`) : rien de gagné
 * ne se perd parce que l'illustration n'était pas prête.
 */
export function verser(etat, s, recompense, { cartes = {} } = {}) {
  let e = etat;
  if (recompense.po) e = { ...e, bourse: crediterGain(e.bourse, recompense.po) };
  if (recompense.sachets) {
    const sachets = { ...(e.sachets || {}) };
    sachets["*"] = (sachets["*"] || 0) + recompense.sachets;
    e = { ...e, sachets };
  }
  if (recompense.carte != null) {
    const carte = cartes[recompense.carte];
    if (carte) {
      const coll = { ...(e.collections?.[s.promo] || {}) };
      const a = coll[carte.id] || { normale: 0, rainbow: 0 };
      coll[carte.id] = { ...a, normale: (a.normale || 0) + 1, carte: a.carte || carte };
      e = { ...e, collections: { ...(e.collections || {}), [s.promo]: coll } };
    } else {
      const S = lireSaison(e, s);
      e = ecrire(e, s, { ...S, attente: [...S.attente, recompense.carte] });
    }
  }
  if (recompense.tickets) {
    e = { ...e, tickets: { ...(e.tickets || {}), donjon: Math.max(0, Math.floor(Number(e.tickets?.donjon) || 0)) + recompense.tickets } };
  }
  if (recompense.rainbow != null) {
    const carte = cartes[recompense.rainbow];
    if (carte) {
      const coll = { ...(e.collections?.[s.promo] || {}) };
      const a = coll[carte.id] || { normale: 0, rainbow: 0 };
      coll[carte.id] = { ...a, rainbow: (a.rainbow || 0) + 1, carte: a.carte || carte };
      e = { ...e, collections: { ...(e.collections || {}), [s.promo]: coll } };
    }
  }
  if (recompense.cosmetique) {
    const ens = COSMETIQUES[recompense.cosmetique];
    if (ens?.dos) e = gagnerDos(e, ens.dos);
    const S = lireSaison(e, s);
    if (!S.ensembles.includes(recompense.cosmetique)) {
      e = ecrire(e, s, { ...S, ensembles: [...S.ensembles, recompense.cosmetique] });
    }
  }
  return e;
}

/** Verse les cartes promo mises de côté qui sont maintenant au catalogue. */
export function verserAttente(etat, s, { cartes = {} } = {}) {
  const S = lireSaison(etat, s);
  if (!S.attente.length || !S.attente.some((num) => cartes[num])) return etat;
  let e = ecrire(etat, s, { ...S, attente: S.attente.filter((num) => !cartes[num]) });
  for (const num of S.attente) if (cartes[num]) e = verser(e, s, { carte: num }, { cartes });
  return e;
}

const compter = (etat, cle) => ({ ...etat, stats: { ...(etat.stats || {}), [cle]: ((etat.stats || {})[cle] || 0) + 1 } });

/**
 * Ouvre la porte `k`. Une porte d'un jour passé prend le rattrapage du jour.
 * Revérifiée sur la partie du moment : deux clics rapides ne
 * paient qu'une fois.
 */
export function ouvrirPorte(etat, s, k, { jour = jourLocal(), cartes = {} } = {}) {
  const S = lireSaison(etat, s);
  if (!porteOuvrable(s, S, k, jour)) return etat;
  const manquee = k !== numero(s, jour);
  const pris = S.rattrape?.jour === jour ? S.rattrape.n || 0 : 0;
  const suite = {
    ...S,
    portes: [...S.portes, k].sort((a, b) => a - b),
    rattrape: manquee ? { jour, n: pris + 1 } : S.rattrape,
  };
  return compter(verser(ecrire(etat, s, suite), s, s.portes[k - 1], { cartes }), "portes");
}

/** Paie le défi (jugé) et les paliers qu'il fait franchir. */
function payerDefi(etat, s, D, { cartes }) {
  let S = lireSaison(etat, s);
  S = { ...S, reussis: [...new Set([...S.reussis, D.k])].sort((a, b) => a - b) };
  let e = compter(verser(ecrire(etat, s, S), s, s.defi, { cartes }), "defisSaison");
  for (const p of s.paliers) {
    S = lireSaison(e, s);
    if (S.reussis.length >= p.n && !S.paliers.includes(p.n)) {
      e = verser(ecrire(e, s, { ...S, paliers: [...S.paliers, p.n] }), s, p.recompense, { cartes });
    }
  }
  return e;
}

/** Réclame le défi du jour s'il est rempli. */
export function reclamerDefi(etat, s, { jour = jourLocal(), mesures, cartes = {} }) {
  const S = lireSaison(etat, s);
  if (S.defi?.jour !== jour || S.defi.reclame) return etat;
  const D = jugerDefi(s, S.defi, mesures);
  if (!D.atteint) return etat;
  const e = ecrire(etat, s, { ...S, defi: { ...S.defi, reclame: true } });
  return payerDefi(e, s, D, { cartes });
}

/**
 * Le passage du jour, pour toutes les saisons que la partie connaît ou qui
 * ont cours. Un défi rempli et pas réclamé est payé au passage ; le défi du
 * jour est posé, avec la valeur du compteur pour départ. Rend l'état tel
 * quel si rien n'a changé.
 */
export function mettreAJourSaisons(etat, { mesures, ctx, maintenant = new Date(), cartes = {}, saisons = SAISONS }) {
  const jour = jourLocal(maintenant);
  let e = etat;
  for (const s of saisons) {
    const connue = !!etat.saisons?.[s.id];
    if (!connue && !enDefis(s, jour)) continue;
    let S = lireSaison(e, s);
    if (S.defi?.jour === jour) continue;
    if (S.defi && !S.defi.reclame) {
      const D = jugerDefi(s, S.defi, mesures);
      if (D.atteint) {
        e = payerDefi(e, s, D, { cartes });
        S = lireSaison(e, s);
      }
    }
    let defi = null;
    if (enDefis(s, jour)) {
      const k = numero(s, jour);
      const prevu = defiPrevu(s, k, ctx);
      if (prevu) defi = { jour, k, type: prevu.type, n: prevu.n, depart: mesures[TYPE_PAR_ID[prevu.type].mesure] || 0, reclame: false };
    }
    if (!defi && !S.defi) continue;
    e = ecrire(e, s, { ...S, defi });
  }
  return e;
}

export { SAISON_PAR_ID };

/* ── La chasse communautaire ─────────────────────────────────────────────── */

/** Les Kobolds se joignent aux combats pendant les défis (`debut` à `finDefis`). */
export const chasseOuverte = (s, jour) => !!s?.communaute && enDefis(s, jour);

/** Ajoute les Kobolds abattus d'une descente (pendant la chasse seulement). */
export function compterKobolds(etat, s, n, { jour = jourLocal() } = {}) {
  if (!chasseOuverte(s, jour) || !(n > 0)) return etat;
  const S = lireSaison(etat, s);
  return ecrire(etat, s, { ...S, kobolds: (S.kobolds || 0) + Math.floor(n) });
}

/** Un ticket de l'infini dépensé pendant la chasse. */
export function compterTicket(etat, s, { jour = jourLocal() } = {}) {
  if (!chasseOuverte(s, jour)) return etat;
  const S = lireSaison(etat, s);
  return ecrire(etat, s, { ...S, tickets: (S.tickets || 0) + 1 });
}

/**
 * La jauge vue par le joueur. `total` : la somme de tous les joueurs (null
 * tant qu'elle n'est pas lue). Un palier se réclame quand la jauge l'a
 * franchi, que le joueur a dépensé ses tickets, et jusqu'à la fin de la grâce.
 */
export function evaluerCommunaute(etat, s, { jour, total = null }) {
  const c = s.communaute;
  if (!c) return null;
  const S = lireSaison(etat, s);
  const eligible = (S.tickets || 0) >= c.ticketsRequis;
  const ouverte = jour >= s.debut && jour <= s.grace;
  const paliers = c.paliers.map((p) => {
    const atteint = total != null && total >= p.n;
    const reclame = S.communs.includes(p.n);
    return { ...p, atteint, reclame, reclamable: atteint && !reclame && eligible && ouverte };
  });
  return {
    nom: c.nom, total, kobolds: S.kobolds || 0, tickets: S.tickets || 0, ticketsRequis: c.ticketsRequis,
    eligible, chasse: chasseOuverte(s, jour), paliers, aReclamer: paliers.filter((p) => p.reclamable).length,
  };
}

/** Réclame un palier de la jauge ; revérifié sur la partie du moment. */
export function reclamerCommun(etat, s, n, { jour = jourLocal(), total, cartes = {} }) {
  const ev = evaluerCommunaute(etat, s, { jour, total });
  const p = ev?.paliers.find((x) => x.n === n);
  if (!p?.reclamable) return etat;
  const S = lireSaison(etat, s);
  const e = ecrire(etat, s, { ...S, communs: [...S.communs, n].sort((a, b) => a - b) });
  return verser(e, s, p.recompense, { cartes });
}

/** Les titres gagnés aux saisons : ceux des paliers de jauge réclamés. */
export function titresSaisons(etat, saisons = SAISONS) {
  const sortie = [];
  for (const s of saisons) {
    const S = etat?.saisons?.[s.id];
    for (const p of s.communaute?.paliers || []) {
      if (p.recompense.titre && Array.isArray(S?.communs) && S.communs.includes(p.n)) {
        sortie.push({ id: `saison:${s.id}:${p.n}`, titre: p.recompense.titre });
      }
    }
  }
  return sortie;
}

/**
 * Rien d'une saison n'existe dans une partie avant son ouverture : ni
 * calendrier, ni Kobolds, ni carte promo de son extension. Ce qui s'y trouve
 * vient d'un essai (la version d'essai l'a laissé fuir le 19/11/2026, le
 * développement joue la saison en avance) : on le retire, ici et dans la
 * fusion, pour que le compte et le site publié restent propres.
 *
 * Depuis le 30/11/2026, ça vaut aussi après l'ouverture : une saison n'est
 * gardée que si elle est née (`cree`, jour réel) à son ouverture ou après.
 * Une partie qui ne revient sur le site qu'en décembre perd ainsi ses
 * essais de novembre. Les cartes promo ne restent que si une de leurs saisons
 * est valable. Jamais en aperçu ni en développement.
 */
export function purgerAvantSaisons(etat, _jour, saisons = SAISONS) {
  if (!etat) return etat;
  const valable = (s) => {
    const r = etat.saisons?.[s.id];
    // `jour` (l'horloge de l'appareil) n'y entre plus : un appareil à l'heure
    // fausse effaçait du compte une vraie saison (relecture du 30/11/2026).
    return !!r && typeof r.cree === "string" && r.cree >= s.debut;
  };
  const gardees = new Set(saisons.filter(valable).map((s) => s.id));
  let change = false;
  const sais = { ...(etat.saisons || {}) };
  for (const s of saisons) if (sais[s.id] && !gardees.has(s.id)) { delete sais[s.id]; change = true; }
  const coll = { ...(etat.collections || {}) };
  for (const ext of new Set(saisons.map((s) => s.promo))) {
    if (coll[ext] && !saisons.some((s) => s.promo === ext && gardees.has(s.id))) { delete coll[ext]; change = true; }
  }
  return change ? { ...etat, saisons: sais, collections: coll } : etat;
}

/* ── Deux appareils ──────────────────────────────────────────────────────── */

const union = (...listes) => [...new Set(listes.flatMap((l) => (Array.isArray(l) ? l : [])))].sort((a, b) => a - b);
const nouveaux = (l, base) => (Array.isArray(l) ? l : []).filter((x) => !(base || []).includes(x));
const entier = (v) => Math.max(0, Math.floor(Number(v) || 0));
const additionner = (b, i, l) => Math.max(0, entier(b) + (entier(i) - entier(b)) + (entier(l) - entier(b)));

/**
 * Fusion à trois voies des saisons (voir src/lib/nuage/fusion.js). Portes,
 * défis réussis, paliers et ensembles sont des acquis : on en fait l'union.
 * Ce qui a été obtenu **des deux côtés** depuis la base a été payé deux fois :
 * `doublons` dit quoi reprendre (PO, boosters au choix, cartes promo).
 */
export function fusionnerSaisons(base = {}, ici = {}, la = {}, saisons = SAISON_PAR_ID) {
  const sortie = {};
  const doublons = { po: 0, sachets: 0, cartes: [], tickets: 0, rainbows: [] };
  const reprendre = (s, r) => {
    if (r.po) doublons.po += r.po;
    if (r.sachets) doublons.sachets += r.sachets;
    if (r.tickets) doublons.tickets += r.tickets;
    if (r.rainbow != null) doublons.rainbows.push({ ext: s.promo, num: r.rainbow });
    // Les cartes promo de la collection sont des compteurs : l'exemplaire
    // compté deux fois est retiré. Les ensembles, eux, sont une union.
    if (r.carte != null) doublons.cartes.push({ ext: s.promo, num: r.carte });
  };
  const ids = new Set([...Object.keys(ici || {}), ...Object.keys(la || {})]);
  for (const id of ids) {
    const b = { ...saisonVide(), ...(base?.[id] || {}) };
    const i = { ...saisonVide(), ...(ici?.[id] || {}) };
    const l = { ...saisonVide(), ...(la?.[id] || {}) };
    const s = saisons[id];
    if (s) {
      for (const k of nouveaux(i.portes, b.portes)) if (nouveaux(l.portes, b.portes).includes(k)) reprendre(s, s.portes[k - 1] || {});
      for (const k of nouveaux(i.reussis, b.reussis)) if (nouveaux(l.reussis, b.reussis).includes(k)) reprendre(s, s.defi);
      for (const n of nouveaux(i.paliers, b.paliers)) {
        if (nouveaux(l.paliers, b.paliers).includes(n)) reprendre(s, s.paliers.find((p) => p.n === n)?.recompense || {});
      }
      for (const n of nouveaux(i.communs, b.communs)) {
        if (nouveaux(l.communs, b.communs).includes(n)) reprendre(s, s.communaute?.paliers.find((p) => p.n === n)?.recompense || {});
      }
    }
    // Le rattrapage du jour : le plus consommé des deux, pour ne pas en rendre.
    const rattrape = [i.rattrape, l.rattrape].filter(Boolean)
      .sort((x, y) => (x.jour === y.jour ? (y.n || 0) - (x.n || 0) : (y.jour > x.jour ? 1 : -1)))[0] || null;
    // Le défi le plus récent ; le même jour, réclamé s'il l'est d'un côté.
    let defi = i.defi && l.defi
      ? (i.defi.jour === l.defi.jour ? { ...l.defi, reclame: !!(i.defi.reclame || l.defi.reclame) } : (i.defi.jour > l.defi.jour ? i.defi : l.defi))
      : (i.defi || l.defi || null);
    const reussis = union(i.reussis, l.reussis);
    // Un défi payé au passage d'un côté n'est plus à réclamer de l'autre.
    if (defi && !defi.reclame && reussis.includes(defi.k) && (defi.jour === i.defi?.jour || defi.jour === l.defi?.jour)) {
      defi = { ...defi, reclame: true };
    }
    sortie[id] = {
      portes: union(i.portes, l.portes),
      rattrape,
      defi,
      reussis,
      paliers: union(i.paliers, l.paliers),
      ensembles: [...new Set([...(i.ensembles || []), ...(l.ensembles || [])])],
      attente: [...new Set([...(i.attente || []), ...(l.attente || [])])],
      // Compteurs : ce que chaque côté a ajouté depuis la base s'additionne.
      kobolds: additionner(b.kobolds, i.kobolds, l.kobolds),
      tickets: additionner(b.tickets, i.tickets, l.tickets),
      communs: union(i.communs, l.communs),
      // Le plus ancien jour d'entrée connu des deux côtés.
      cree: [i.cree, l.cree].filter((x) => typeof x === "string").sort()[0] || null,
    };
  }
  return { saisons: sortie, doublons };
}
