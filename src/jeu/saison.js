import { useCallback, useEffect, useMemo, useState } from "react";
import { APERCU } from "../config/apercu.js";
import { RECETTE_BOUTIQUE as RECETTE } from "./achats.js";
import { BOOSTER_PAR_ID } from "../extensions/index.js";
import { CATALOGUE } from "../succes/catalogue.js";
import { construirePool, deduireGrades } from "../lib/roster.js";
import { contexte, delaiControle, jourLocal, mesuresMissions } from "../missions/regles.js";
import {
  avantMinuit, chasseOuverte, compterKobolds, compterTicket, evaluerCommunaute, evaluerSaison, mettreAJourSaisons,
  ouvrirPorte, reclamerCommun, reclamerDefi, saisonDuJour, verserAttente,
} from "../saison/regles.js";

const EXTENSIONS = CATALOGUE.extensions.map((e) => ({ id: e.id, roster: e.roster }));

/**
 * Les cartes promo d'une extension, par numéro. Vide tant que l'extension
 * n'a pas de roster : les cartes gagnées attendent alors dans la partie
 * (`attente`) et sont versées dès qu'elles existent.
 */
const promoParExt = {};
function cartesPromo(ext) {
  if (promoParExt[ext]) return promoParExt[ext];
  const lignes = BOOSTER_PAR_ID[ext]?.roster?.lignes;
  const m = {};
  if (lignes) {
    const pool = construirePool(lignes, deduireGrades(lignes));
    // Le roster écrit « 001 » ; le barème dit 1.
    for (const c of Object.values(pool).flat()) m[Number(c.num)] = c;
  }
  return (promoParExt[ext] = m);
}

/**
 * Le jour simulé de l'aperçu, du développement et de la version d'essai :
 * `?saison=2026-12-10` dans l'adresse le fixe pour l'onglet (jusqu'à
 * `?saison=` vide), de quoi essayer le calendrier en novembre. La version
 * d'essai part du premier jour de l'événement, et se règle depuis l'onglet
 * Saison (`fixerJourSimule`). Jamais en production.
 */
const SIMULABLE = APERCU || import.meta.env?.DEV || RECETTE;
export const JOUR_ESSAI = "2026-12-01";
const valide = (j) => /^\d{4}-\d{2}-\d{2}$/.test(j || "");
export function jourSimule() {
  if (!SIMULABLE || typeof window === "undefined") return null;
  try {
    const p = new URLSearchParams(window.location.search).get("saison");
    if (p !== null) {
      if (valide(p)) sessionStorage.setItem("saison-jour", p);
      else sessionStorage.removeItem("saison-jour");
    }
    return sessionStorage.getItem("saison-jour") || (RECETTE ? JOUR_ESSAI : null);
  } catch { return RECETTE ? JOUR_ESSAI : null; }
}

/** Version d'essai : change le jour simulé (rien en production). */
export function fixerJourSimule(j) {
  if (!SIMULABLE || !valide(j)) return;
  try { sessionStorage.setItem("saison-jour", j); } catch { /* le jour reste celui d'avant */ }
}

/** L'instant du jeu : maintenant, ou le jour simulé à l'heure qu'il est. */
function maintenant() {
  const d = new Date();
  const j = jourSimule();
  return j ? new Date(+j.slice(0, 4), +j.slice(5, 7) - 1, +j.slice(8, 10), d.getHours(), d.getMinutes(), d.getSeconds()) : d;
}

const autour = (e) => ({ mesures: mesuresMissions(e), ctx: contexte(e, EXTENSIONS) });

/** Le passage du jour pour les saisons, puis les cartes promo en attente. */
function passer(e0) {
  const d = maintenant();
  let e = mettreAJourSaisons(e0, { ...autour(e0), maintenant: d, cartes: {} });
  const s = saisonDuJour(jourLocal(d));
  if (s) e = verserAttente(e, s, { cartes: cartesPromo(s.promo) });
  return e;
}

/**
 * La saison en cours, vue de l'application : même mécanique que les missions
 * (src/jeu/missions.js), un rendez-vous à minuit, une vérification chaque
 * minute et au retour sur l'onglet. `saison` est null hors événement : la
 * navigation n'affiche alors pas l'onglet.
 */
export function useSaison(etat, setEtat, pret = true) {
  const [horloge, setHorloge] = useState(() => Date.now());
  useEffect(() => {
    const t = setTimeout(() => setHorloge(Date.now()), delaiControle(new Date()));
    return () => clearTimeout(t);
  }, [horloge]);
  useEffect(() => {
    const vu = () => { if (!document.hidden) setHorloge(Date.now()); };
    document.addEventListener("visibilitychange", vu);
    window.addEventListener("focus", vu);
    return () => { document.removeEventListener("visibilitychange", vu); window.removeEventListener("focus", vu); };
  }, []);
  useEffect(() => {
    if (pret) setEtat((e) => passer(e));
  }, [horloge, pret, setEtat]);

  // `horloge` recalcule le jour : une page restée ouverte change de jour à minuit.
  const jour = useMemo(() => jourLocal(maintenant()), [horloge]); // eslint-disable-line react-hooks/exhaustive-deps
  const s = saisonDuJour(jour);
  const evaluation = useMemo(
    () => (s ? evaluerSaison(etat, s, { jour, mesures: mesuresMissions(etat) }) : null),
    [etat, s, jour],
  );

  const ouvrir = useCallback((k) => {
    if (!pret || !s) return;
    setEtat((e0) => {
      const e = passer(e0);
      return ouvrirPorte(e, s, k, { jour: jourLocal(maintenant()), cartes: cartesPromo(s.promo) });
    });
  }, [pret, s, setEtat]);

  const reclamer = useCallback(() => {
    if (!pret || !s) return;
    setEtat((e0) => {
      const e = passer(e0);
      return reclamerDefi(e, s, { jour: jourLocal(maintenant()), mesures: mesuresMissions(e), cartes: cartesPromo(s.promo) });
    });
  }, [pret, s, setEtat]);

  /**
   * La chasse aux Kobolds. `total` : la jauge de tous les joueurs, lue par
   * src/jeu/EcouteCommunaute.jsx (null tant qu'elle ne l'est pas).
   */
  const [jauge, setJauge] = useState(null);
  // Version d'essai : une jauge simulée, pour essayer les paliers sans
  // attendre des milliers de Kobolds (`simulerJauge`, null : la vraie).
  const [jaugeEssai, setJaugeEssai] = useState(null);
  const vue = (RECETTE && jaugeEssai != null) ? { total: jaugeEssai, chasseurs: 12 } : jauge;
  const total = vue?.total ?? null;
  const communaute = useMemo(
    () => (s?.communaute ? evaluerCommunaute(etat, s, { jour, total }) : null),
    [etat, s, jour, total],
  );
  const chasse = chasseOuverte(s, jour);
  /** Ce que creerPartie reçoit pour une descente (null hors chasse). */
  const koboldDonjon = useMemo(() => {
    if (!chasse) return null;
    const c = cartesPromo(s.promo)[s.communaute.carte];
    return c ? { carte: { ...c, ext: s.promo }, chance: s.communaute.chance } : null;
  }, [chasse, s]);
  const ajouterKobolds = useCallback((n) => {
    if (!s || !(n > 0)) return;
    setEtat((e) => compterKobolds(e, s, n, { jour: jourLocal(maintenant()) }));
  }, [s, setEtat]);
  const ajouterTicket = useCallback(() => {
    if (!s) return;
    setEtat((e) => compterTicket(e, s, { jour: jourLocal(maintenant()) }));
  }, [s, setEtat]);
  const reclamerPalier = useCallback((n) => {
    if (!pret || !s) return;
    setEtat((e) => reclamerCommun(e, s, n, { jour: jourLocal(maintenant()), total, cartes: cartesPromo(s.promo) }));
  }, [pret, s, setEtat, total]);

  /** Version d'essai : aller à un autre jour de l'événement. */
  const changerJour = useCallback((j) => { fixerJourSimule(j); setHorloge(Date.now()); }, []);

  const aReclamer = (evaluation?.aReclamer || 0) + (communaute?.aReclamer || 0);
  return {
    saison: s, ...(evaluation || {}), aReclamer,
    jour, changerJour,
    communaute: communaute && { ...communaute, chasseurs: vue?.chasseurs ?? null },
    simulerJauge: RECETTE ? setJaugeEssai : undefined, jaugeSimulee: jaugeEssai,
    poserJauge: setJauge, koboldDonjon, ajouterKobolds, ajouterTicket, reclamerPalier,
    cartes: s ? cartesPromo(s.promo) : {},
    avantMinuit: avantMinuit(maintenant()),
    ouvrir, reclamer,
  };
}
