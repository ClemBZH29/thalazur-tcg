import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useJeu } from "./Jeu.jsx";
import { CLE_COMPTE, chargerFirebase, nuageConfigure, sessionMemorisee } from "../lib/nuage/firebase.js";
import { empreinte, fusionner3 as fusionnerBrut, fusionnerMine, signature } from "../lib/nuage/fusion.js";
import { purgerAvantSaisons } from "../saison/regles.js";
import { SAISONS } from "../config/saisons.js";
import { jourLocal } from "../missions/regles.js";
import { APERCU } from "../config/apercu.js";

/**
 * Une saison pas encore ouverte n'a rien dans une partie (voir
 * `purgerAvantSaisons`) : ce qui viendrait d'un essai est retiré de chaque
 * fusion et de ce qu'on adopte du compte, avant l'envoi. Sauf en aperçu et en
 * développement, où l'on joue la saison en avance.
 */
const PURGER = !(APERCU || import.meta.env?.DEV);
const purger = (e) => (PURGER ? purgerAvantSaisons(e, jourLocal(new Date())) : e);
// Chaque côté est purgé avant la fusion : un essai d'un appareil ne se mêle pas à une vraie saison de l'autre.
const fusionner3 = (b, i, l, ...r) => purger(fusionnerBrut(purger(b), purger(i), purger(l), ...r));
import { assainirLigne, ligneClassement, pseudoValide } from "../succes/classement.js";
import {
  CLE_SECOURS, classerDonnees, effacer, ecrireMine, etatVide, lireMine, relireJeu, suivreMine, viderMine,
} from "../lib/storage.js";
import { estGele, geler } from "../lib/gel.js";
import { SCHEMA, migrer } from "../lib/sauvegarde/schema.js";
import { LEGAL } from "../config/legal.js";
import { OUVERTURE, SITE_OUVERT } from "../config/lancement.js";
import { REMISE_MINES_T } from "../config/remises.js";

/**
 * Le compte du joueur, et la copie de sa partie qui l'accompagne.
 *
 * ── Ce qui est stocké ──────────────────────────────────────────────────────
 * Un document par joueur, `joueurs/{uid}` :
 *   donnees  — l'état du jeu, en JSON (collection, bourse, réglages, pseudo…)
 *   mine     — la sauvegarde des Mines de Kazim, telle que le module l'écrit
 *   revision — compteur, +1 à chaque écriture ; les règles l'exigent
 *   maj      — horodatage serveur de la dernière écriture
 *   schema   — version du format, commune au jeu et à la mine (sauvegarde/schema.js)
 *   expire   — échéance de conservation (maintenant + 5 ans), purge TTL
 *
 * Et, seulement si le joueur l'a demandé, une ligne publique
 * `classement/{uid}` : pseudo, titre affiché, progression (voir
 * `src/succes/classement.js`). Elle est lisible par tout joueur connecté,
 * republiée après chaque envoi réussi quand elle a changé, et effacée dès
 * que le joueur se retire du classement ou supprime son compte.
 *
 * L'état part en chaîne JSON plutôt qu'en carte Firestore : Firestore refuse
 * les tableaux de tableaux et les valeurs `undefined`, et la forme de l'état
 * n'a jamais été pensée pour lui. Une chaîne passe telle quelle, et le jour où
 * le format change, la migration reste celle de `storage.js`.
 *
 * ── Local d'abord ──────────────────────────────────────────────────────────
 * Le navigateur garde la partie comme avant ; le compte en reçoit une copie
 * une demi-minute après le dernier changement, et aussitôt que l'onglet passe
 * en arrière-plan. Hors ligne, on joue et l'envoi attend.
 *
 * ── Deux appareils ─────────────────────────────────────────────────────────
 * Chaque appareil retient la révision qu'il a vue en dernier et la copie qui
 * allait avec (la « base »). Si le compte a bougé entre-temps, on ne jette
 * rien : `fusionner3` rejoue sur la copie du compte ce que cet appareil a fait
 * depuis sa base. Les règles Firestore refusent toute écriture qui ne part pas
 * de la dernière révision : deux envois simultanés ne s'écrasent jamais.
 */

const CLE_BASE = "brume-thalazur:compte-base";   // { etat, mine } vus en dernier
const CLE_CLASSEMENT = "brume-thalazur:classement"; // { uid, empreinte, t } publiés en dernier
const DELAI_ENVOI = 30000;
/**
 * Échéance de conservation, repoussée à chaque écriture. Firestore supprime
 * le document une fois la date passée (politique TTL sur le champ `expire`) :
 * un compte laissé cinq ans sans servir disparaît sans intervention.
 */
const CONSERVATION = LEGAL.conservationAns * 365.25 * 24 * 3600000;
/** Une échéance plus proche que ceci est rafraîchie à l'ouverture de session. */
const RAFRAICHIR = 30 * 24 * 3600000;
/** Au-delà, les rosters chargés à la main restent sur l'appareil. */
const TAILLE_MAX = 900000;

const Ctx = createContext(null);
export const useCompte = () => useContext(Ctx);

const lireJSON = (cle) => { try { return JSON.parse(localStorage.getItem(cle)); } catch { return null; } };
const ecrireJSON = (cle, v) => {
  try { if (v == null) localStorage.removeItem(cle); else localStorage.setItem(cle, JSON.stringify(v)); }
  catch { /* quota : la synchronisation repartira de zéro */ }
};

/**
 * La copie du compte, remise à la forme que le jeu attend. Un document d'un
 * format trop ancien se lit comme une partie vide : l'appareil y réécrira la
 * sienne, en gardant la révision pour que les règles acceptent l'écriture.
 */
/** La mine d'un compte ou d'une base, migrée au format courant (texte JSON). */
function migrerMine(texte) {
  if (!texte) return null;
  try {
    const d = migrer("mine", JSON.parse(texte));
    return d ? JSON.stringify(d) : null;
  } catch { return null; }
}

/**
 * Lit la copie du compte, **migrée** au format courant.
 *
 * Elle exigeait un numéro de format identique à celui du site : au passage du
 * format 6 au 7 (renumérotation de La Troupe, 30/09/2026), toute copie encore
 * au 6 — écrite juste avant la mise à jour, ou par un onglet resté ouvert sur
 * l'ancienne version — se lisait comme une partie vide, et cette partie vide
 * remplaçait la collection de l'appareil. Elle passe maintenant par les
 * migrations, comme la sauvegarde locale et les fichiers importés.
 *
 * `lisible` faux : rien d'exploitable. `futur` : écrite par une version plus
 * récente du site que celle qui tourne ici — on n'y touche pas, il faut
 * recharger la page.
 */
export function lireCompte(doc) {
  let brut = null;
  try { brut = JSON.parse(doc.donnees); } catch { /* illisible */ }
  const futur = Number(doc.schema) > SCHEMA || Number(brut?.schema) > SCHEMA;
  const jeu = futur ? null : relireJeu(brut);
  return { jeu: jeu || etatVide(), mine: jeu ? migrerMine(doc.mine) : null, lisible: !!jeu, futur };
}

export { CLE_SECOURS };
/** Nombre d'exemplaires détenus, toutes extensions et versions confondues. */
export const compterCartes = (etat) => Object.values(etat?.collections || {})
  .reduce((n, coll) => n + Object.values(coll || {}).reduce((m, e) => m + (e?.normale || 0) + (e?.rainbow || 0), 0), 0);

/** La base de synchronisation gardée par l'appareil, migrée elle aussi. */
function lireBase() {
  const b = lireJSON(CLE_BASE);
  if (!b) return null;
  const etat = relireJeu(b.etat);
  return etat ? { etat, mine: migrerMine(b.mine) } : null;
}

function serialiser(etat) {
  const complet = JSON.stringify(etat);
  if (complet.length <= TAILLE_MAX) return complet;
  const { rosters, ...leger } = etat;
  return JSON.stringify({ ...leger, rosters: {} });
}

class Conflit extends Error {
  constructor(donnees) { super("revision"); this.donnees = donnees; }
}

/** Le document du compte a disparu sous les pieds de cet appareil. */
class CompteSupprime extends Error {
  constructor() { super("compte supprimé"); }
}

/**
 * Ce que l'envoi doit faire, vu le document du compte lu dans la transaction.
 *
 * `connue` : la révision que cet appareil a vue en dernier (0 s'il n'en a vu
 * aucune). Un document absent alors que l'appareil en connaissait une
 * révision, c'est un compte supprimé depuis un autre appareil : le recréer
 * (révision 1, que les règles acceptent) ferait renaître la partie et la
 * ligne du classement que le joueur venait d'effacer.
 */
export function decisionEnvoi(existe, actuelle, connue) {
  if (!existe) return connue > 0 ? "supprime" : "ecrire";
  return actuelle === connue ? "ecrire" : "conflit";
}

/**
 * Attend qu'un envoi en cours (`enVol.current`) se termine, `max` ms au plus.
 * Se déconnecter ou supprimer le compte pendant un envoi faisait conclure à
 * tort que des changements étaient perdus, ou laissait l'envoi recréer le
 * compte juste après sa suppression.
 */
export async function attendreEnvoi(enVol, max = 20000, pas = 100) {
  const fin = Date.now() + max;
  while (enVol.current && Date.now() < fin) await new Promise((r) => setTimeout(r, pas));
}

/** Messages lisibles pour les erreurs qu'un joueur peut rencontrer. */
function expliquer(e) {
  const code = e?.code || "";
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return null;
  if (code === "auth/popup-blocked") return "Le navigateur a bloqué la fenêtre de connexion. Autorisez les fenêtres surgissantes pour ce site, puis réessayez.";
  if (code === "auth/network-request-failed" || code === "unavailable") return "Connexion au serveur impossible. La partie continue sur cet appareil ; la copie du compte suivra.";
  if (code === "auth/unauthorized-domain") return "Ce domaine n'est pas autorisé dans la configuration Firebase (Authentication → Paramètres → Domaines autorisés).";
  if (code === "permission-denied") return "Le serveur a refusé l'écriture. Rechargez la page ; si cela persiste, les règles Firestore sont à vérifier.";
  return "Une erreur est survenue avec le compte" + (code ? ` (${code})` : "") + ".";
}

export function Compte({ children }) {
  // `etatPartie` : la partie elle-même. En version d'essai, `etat` montre les
  // cartes promo du bac à sable par-dessus ; elles ne doivent jamais partir.
  const { etatPartie: etat, setEtat, rechargerMine, succes, compteLu, lireCompteFait, attendreCompte, collectionsReelles: collections } = useJeu();

  // inactif : pas de Firebase dans ce build · invite : personne n'est connecté
  // ouverture : le SDK arrive ou la session se rétablit · connecte
  const [statut, setStatut] = useState(() =>
    !nuageConfigure ? "inactif" : lireJSON(CLE_COMPTE) ? "ouverture" : "invite");
  const [utilisateur, setUtilisateur] = useState(null);
  // a-jour · en-attente · envoi · hors-ligne · erreur
  const [sync, setSync] = useState("a-jour");
  const [derniere, setDerniere] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [annonce, setAnnonce] = useState(null);
  // Vrai une fois la première rencontre avec le compte terminée : avant, la
  // partie locale n'est pas encore celle du compte (le pseudo peut manquer
  // ici et exister là-bas).
  const [sessionPrete, setSessionPrete] = useState(false);

  const fb = useRef(null);
  const user = useRef(null);
  const etatRef = useRef(etat);
  const base = useRef(lireBase());
  const marque = useRef(lireJSON(CLE_COMPTE));
  const minuteur = useRef(null);
  const enVol = useRef(false);
  const relancer = useRef(false);
  const ecoute = useRef(null);
  const suppression = useRef(false); // suppression du compte en cours : plus d'envoi
  const surSuppression = useRef(null); // compte supprimé ailleurs (voir plus bas)
  const relecture = useRef(false);  // relecture du compte au retour sur l'onglet
  const cacheDepuis = useRef(0);    // quand l'onglet est passé en arrière-plan

  useEffect(() => { etatRef.current = etat; }, [etat]);
  const succesRef = useRef(succes);
  useEffect(() => { succesRef.current = succes; }, [succes]);
  const publie = useRef(lireJSON(CLE_CLASSEMENT));
  // Les collections payées pour de vrai (achats/{uid}, `reel`) : la bordure
  // et la typographie publiées au classement doivent en faire partie. Un
  // achat de test ne part jamais vers les autres joueurs.
  const collectionsRef = useRef(collections);
  useEffect(() => { collectionsRef.current = collections; }, [collections]);

  const refDoc = useCallback(() => fb.current.F.doc(fb.current.db, "joueurs", user.current.uid), []);

  const retenir = useCallback((revision, etatBase, mineBase) => {
    if (estGele()) return;
    marque.current = { uid: user.current.uid, revision };
    // Pas de base (copie du compte illisible) : `null`, jamais une partie
    // vide, qui ferait additionner toute la partie au prochain conflit.
    base.current = etatBase ? { etat: etatBase, mine: mineBase } : null;
    ecrireJSON(CLE_COMPTE, marque.current);
    ecrireJSON(CLE_BASE, base.current);
  }, []);

  /** Garde la partie de l'appareil à part, telle quelle (copie de secours). */
  const garderDeCote = useCallback(() => {
    const avant = etatRef.current;
    if (!Object.values(avant?.boosters || {}).some((n) => n > 0) && !lireMine()) return;
    let mineAvant = null;
    try { mineAvant = JSON.parse(lireMine()); } catch { /* pas de mine */ }
    ecrireJSON(CLE_SECOURS, { t: Date.now(), format: "brume-thalazur", schema: SCHEMA, jeu: avant, mine: mineAvant });
  }, []);

  /** Remplace l'état local par une version réconciliée. */
  const adopter = useCallback((nouvel, mine, rejouer = null) => {
    // Filet : une version qui compte moins de cartes que l'appareil n'entre
    // pas sans qu'une copie de ce qu'on remplace soit gardée à part
    // (`brume-thalazur:secours`, que le profil propose de fusionner).
    const avant = etatRef.current;
    if (compterCartes(nouvel) < compterCartes(avant)) {
      let mineAvant = null;
      try { mineAvant = JSON.parse(lireMine()); } catch { /* pas de mine */ }
      ecrireJSON(CLE_SECOURS, { t: Date.now(), format: "brume-thalazur", schema: SCHEMA, jeu: avant, mine: mineAvant });
    }
    // Fonctionnel : une action de cet appareil encore en attente d'être
    // appliquée (l'ouverture lancée après l'animation du sachet, la fin d'un
    // combat) n'est pas écrasée par la copie du compte ; elle est rejouée
    // dessus par la fusion (`rejouer`).
    setEtat((cur) => (cur === avant || !rejouer ? nouvel : rejouer(cur)));
    etatRef.current = nouvel;
    if ((mine || null) !== (lireMine() || null)) {
      ecrireMine(mine);
      rechargerMine();
    }
  }, [setEtat, rechargerMine]);

  /**
   * Vide la partie de l'appareil (déconnexion, compte supprimé, autre
   * compte). Volontaire : ne passe pas par le filet d'`adopter`, qui gardait
   * sinon la partie du joueur qui s'en va dans la copie de secours, à la vue
   * du suivant sur un ordinateur partagé.
   */
  const vider = useCallback(() => {
    const neuf = etatVide();
    setEtat(neuf);
    etatRef.current = neuf;
    ecrireMine(null);
    rechargerMine();
  }, [setEtat, rechargerMine]);

  const aChange = useCallback(() => {
    const b = base.current;
    return !b || signature(etatRef.current, lireMine()) !== signature(b.etat, b.mine);
  }, []);

  /**
   * Intègre une copie du compte plus récente que celle que l'appareil
   * connaît. Renvoie vrai si l'appareil a encore quelque chose à envoyer.
   */
  const reconcilier = useCallback((doc) => {
    // Les Mines écrivent d'abord ce qu'elles ont en mémoire (voir viderMine).
    viderMine();
    const { jeu: la, mine: laMine, lisible, futur } = lireCompte(doc);
    // Jamais une copie illisible à la place de la partie de l'appareil.
    if (futur) {
      // Plus rien ne part ni ne s'écrit d'ici : voir src/lib/gel.js.
      geler("compte");
      setErreur("Votre compte a été enregistré par une version plus récente du site. Rechargez la page pour continuer à synchroniser.");
      return false;
    }
    if (!lisible) {
      // Rien à reprendre du compte : la partie de l'appareil le remplacera.
      retenir(doc.revision, null, null);
      return true;
    }
    const b = base.current;
    if (!b) {
      // Sans base, rien ne dit ce que cet appareil a fait depuis la copie du
      // compte : la fusion additionnait alors toute sa partie à celle du
      // compte (exemplaires et boosters doublés) et sa version gagnait sur
      // tout le reste (bourse, expéditions, donjon). Une partie vieille de
      // deux semaines a ainsi remplacé la progression d'un joueur (30/11/2026).
      // La copie du compte fait foi ; celle de l'appareil est mise de côté
      // (copie de secours, que le profil propose de reprendre sans rien
      // additionner).
      garderDeCote();
      adopter(purger(la), laMine);
      retenir(doc.revision, la, laMine);
      return false;
    }
    const rejouer = (cur) => fusionner3(b.etat, cur, la, etatVide());
    if (!aChange()) {
      adopter(purger(la), laMine, rejouer);
      retenir(doc.revision, la, laMine);
      return false;
    }
    const ici = etatRef.current;
    const fusion = fusionner3(b.etat, ici, la, etatVide());
    const mine = fusionnerMine(lireMine(), laMine);
    adopter(fusion, mine, rejouer);
    retenir(doc.revision, la, laMine);
    return signature(fusion, mine) !== signature(la, laMine);
  }, [adopter, aChange, garderDeCote, retenir]);

  /**
   * Met à jour la ligne publique du classement, ou la retire.
   *
   * Appelée après chaque envoi réussi de la partie, et quand le joueur change
   * son pseudo, son titre ou son choix d'y figurer. Rien ne part si la ligne
   * n'a pas bougé depuis la dernière publication — sauf pour repousser son
   * échéance de conservation, une fois par mois. Un échec n'a pas de
   * conséquence : la prochaine synchronisation réessaiera.
   */
  const publierClassement = useCallback(async () => {
    if (!user.current || !fb.current || suppression.current || estGele()) return;
    const { F, db } = fb.current;
    const uid = user.current.uid;
    const e = etatRef.current;
    const s = succesRef.current;
    const ref = F.doc(db, "classement", uid);
    const avant = publie.current?.uid === uid ? publie.current : null;
    const retenirPublie = (v) => { publie.current = v; ecrireJSON(CLE_CLASSEMENT, v); };
    try {
      if (!e.profil?.classement || !pseudoValide(e.profil?.pseudo)) {
        // Un autre appareil a pu publier : on efface même sans trace locale,
        // mais une seule fois.
        if (avant?.empreinte !== "retire") {
          await F.deleteDoc(ref);
          retenirPublie({ uid, empreinte: "retire", t: Date.now() });
        }
        return;
      }
      const ligne = ligneClassement(s.catalogue, e, s.mine, s.titres, collectionsRef.current);
      const emp = empreinte(JSON.stringify(ligne));
      if (avant?.empreinte === emp && Date.now() - avant.t < RAFRAICHIR) return;
      // Un compte supprimé depuis un autre appareil ne doit pas retrouver sa
      // ligne publique : on vérifie que sa partie existe encore (une lecture,
      // seulement quand la ligne a changé).
      if (marque.current?.uid === uid && marque.current.revision > 0) {
        const j = await F.getDoc(F.doc(db, "joueurs", uid));
        // Pendant notre propre suppression, le document vient de disparaître :
        // ce n'est pas « un autre appareil ».
        if (!j.exists()) { if (!suppression.current) surSuppression.current?.(); return; }
      }
      // La suppression du compte a pu commencer pendant ces lectures.
      if (suppression.current) return;
      await F.setDoc(ref, {
        ...ligne,
        maj: F.serverTimestamp(),
        expire: F.Timestamp.fromMillis(Date.now() + CONSERVATION),
      });
      retenirPublie({ uid, empreinte: emp, t: Date.now() });
    } catch { /* le classement suivra au prochain envoi */ }
  }, []);

  /** Le classement entier. Réservé aux joueurs connectés (règles Firestore). */
  const lireClassement = useCallback(async () => {
    if (!user.current || !fb.current) throw new Error("non connecté");
    const { F, db } = fb.current;
    const snap = await F.getDocs(F.collection(db, "classement"));
    // Chaque ligne est écrite par un autre joueur : on n'en garde que des
    // valeurs de la forme attendue (voir assainirLigne). Une ligne falsifiée
    // faisait sinon tomber la page pour tout le monde.
    const lignes = snap.docs.map((d) => {
      const x = d.data();
      return { ...assainirLigne(x), uid: d.id, maj: x.maj?.toMillis ? x.maj.toMillis() : 0 };
    });
    // Une ligne écrite avant l'ouverture est celle d'une partie de la bêta :
    // son joueur n'est pas revenu depuis la remise à zéro. Elle ne compte
    // plus ; elle sera réécrite, remise, à son retour.
    if (!SITE_OUVERT) return lignes;
    // Une ligne écrite avant la remise d'Azel porte la strate et les éclats
    // d'une mine qui n'existe plus : à zéro, jusqu'au retour du joueur.
    return lignes.filter((l) => l.maj >= OUVERTURE)
      .map((l) => (l.maj < REMISE_MINES_T ? { ...l, strate: 0, eclats: 0 } : l));
  }, []);

  /** Envoie l'état local sur le compte, si quelque chose a changé. */
  const envoyer = useCallback(async (force = false) => {
    if (!user.current || !fb.current || estGele() || suppression.current) return;
    clearTimeout(minuteur.current); minuteur.current = null;
    if (enVol.current) { relancer.current = true; return; }
    viderMine();
    if (!force && !aChange()) { setSync("a-jour"); return; }
    enVol.current = true;
    setSync("envoi");
    const { F, db } = fb.current;
    try {
      for (let essai = 0; essai < 3; essai++) {
        const ici = etatRef.current;
        const mine = lireMine();
        const connue = marque.current?.uid === user.current.uid ? marque.current.revision : 0;
        try {
          const revision = await F.runTransaction(db, async (tx) => {
            const snap = await tx.get(refDoc());
            const actuelle = snap.exists() ? snap.data().revision : 0;
            const decision = decisionEnvoi(snap.exists(), actuelle, connue);
            if (decision === "supprime") throw new CompteSupprime();
            if (decision === "conflit") throw new Conflit(snap.data());
            tx.set(refDoc(), {
              schema: SCHEMA,
              revision: actuelle + 1,
              donnees: serialiser({ ...ici, schema: SCHEMA }),
              mine: mine ?? null,
              maj: F.serverTimestamp(),
              expire: F.Timestamp.fromMillis(Date.now() + CONSERVATION),
            });
            return actuelle + 1;
          });
          retenir(revision, ici, mine);
          setDerniere(new Date());
          setErreur(null);
          setSync(aChange() ? "en-attente" : "a-jour");
          publierClassement();
          return;
        } catch (e) {
          if (!(e instanceof Conflit)) throw e;
          // Le compte a bougé ailleurs : on intègre, puis on retente.
          if (!reconcilier(e.donnees)) { setSync("a-jour"); setDerniere(new Date()); return; }
        }
      }
      throw new Error("Trop de conflits successifs");
    } catch (e) {
      if (e instanceof CompteSupprime) { surSuppression.current?.(); return; }
      const horsLigne = e?.code === "unavailable" || (typeof navigator !== "undefined" && !navigator.onLine);
      setSync(horsLigne ? "hors-ligne" : "erreur");
      if (!horsLigne) setErreur(expliquer(e));
      clearTimeout(minuteur.current);
      minuteur.current = setTimeout(() => envoyer(), horsLigne ? 60000 : 120000);
    } finally {
      enVol.current = false;
      if (relancer.current) { relancer.current = false; envoyer(); }
    }
  }, [aChange, reconcilier, refDoc, retenir, publierClassement]);

  const planifier = useCallback(() => {
    if (!user.current || estGele()) return;
    if (!aChange()) return;
    setSync((s) => (s === "envoi" ? s : "en-attente"));
    if (!minuteur.current) minuteur.current = setTimeout(() => envoyer(), DELAI_ENVOI);
  }, [aChange, envoyer]);

  /** Première rencontre entre cet appareil et le compte, à chaque ouverture de session. */
  const ouvrirSession = useCallback(async (u) => {
    const { F } = fb.current;
    // Une partie locale laissée par un autre compte ne se mélange pas à celle-ci.
    if (marque.current && marque.current.uid !== u.uid) {
      effacer();
      ecrireJSON(CLE_BASE, null);
      base.current = null;
      marque.current = null;
      vider();
    }
    const premiere = !marque.current;
    user.current = u;
    setSync("envoi");
    try {
      const snap = await F.getDoc(refDoc());
      // `?.` : un autre onglet a pu se déconnecter pendant la lecture.
      if (!snap.exists() && !premiere && marque.current?.revision > 0) {
        // L'appareil connaissait une partie sur ce compte, et elle n'y est
        // plus : le compte a été supprimé ailleurs. Ne pas la recréer.
        surSuppression.current?.();
        return;
      }
      if (!snap.exists()) {
        // Compte neuf : il reçoit ce que l'appareil avait déjà, s'il y avait quelque chose.
        marque.current = { uid: u.uid, revision: 0 };
        base.current = null;
        await envoyer(true);
        if (Object.values(etatRef.current.boosters || {}).some((n) => n > 0)) {
          setAnnonce("Votre partie est maintenant enregistrée sur votre compte.");
        }
      } else {
        const doc = snap.data();
        // Un joueur qui revient sans rien changer utilise quand même son
        // compte : l'échéance de conservation doit repartir de ce jour.
        const echeance = doc.expire?.toMillis ? doc.expire.toMillis() : 0;
        const vieillie = echeance < Date.now() + CONSERVATION - RAFRAICHIR;
        if (premiere) {
          const avait = Object.values(etatRef.current.boosters || {}).some((n) => n > 0)
            || Boolean(lireMine());
          if (!avait) {
            // Appareil vierge : on prend le compte tel quel. Le fusionner
            // ferait gagner la bourse de départ d'une partie jamais jouée.
            const { jeu: la, mine: laMine, lisible, futur } = lireCompte(doc);
            if (futur) {
              geler("compte");
              setErreur("Votre compte a été enregistré par une version plus récente du site. Rechargez la page.");
              setSync("erreur");
              return;
            }
            if (lisible) {
              adopter(la, laMine);
              retenir(doc.revision, la, laMine);
            } else retenir(doc.revision, null, null);
            if (vieillie || !lisible) await envoyer(true); else setSync("a-jour");
          } else {
            // Plus d'addition automatique : une partie trouvée ici peut être
            // une vieille copie de ce même compte. Elle part en copie de
            // secours, que le joueur reprend depuis son profil s'il le veut.
            base.current = null; // sans marque, une base restée là ne vaut rien
            const purgee = reconcilier(doc);
            setAnnonce("Votre partie a été reprise depuis votre compte. Celle qui se trouvait sur cet appareil est gardée à part dans votre profil.");
            if (purgee) await envoyer(); else setSync("a-jour");
          }
        } else if (doc.revision !== marque.current.revision || Number(doc.schema) < SCHEMA) {
          // Une copie à un format plus ancien se relit toujours, même à la
          // révision connue : c'est ainsi qu'on récupère une collection que
          // l'ancienne lecture avait prise pour une partie vide.
          if (reconcilier(doc) || vieillie || Number(doc.schema) < SCHEMA) await envoyer(true); else setSync("a-jour");
        } else {
          await envoyer(vieillie);
        }
      }
    } catch (e) {
      setSync(e?.code === "unavailable" ? "hors-ligne" : "erreur");
      setErreur(expliquer(e));
    }
    setSessionPrete(true);
    publierClassement();

    // Les écritures d'un autre appareil arrivent d'elles-mêmes.
    ecoute.current?.();
    ecoute.current = F.onSnapshot(refDoc(), (s) => {
      if (!s.exists() || s.metadata.hasPendingWrites) return;
      const d = s.data();
      if (marque.current && d.revision > marque.current.revision && !enVol.current) {
        if (reconcilier(d)) planifier();
        setDerniere(new Date());
      }
    }, () => { /* hors ligne : on réessaiera à l'envoi */ });
  }, [adopter, vider, envoyer, planifier, reconcilier, refDoc, retenir, publierClassement]);

  const brancher = useCallback(async () => {
    if (fb.current) return fb.current;
    const f = await chargerFirebase();
    fb.current = f;
    f.A.onAuthStateChanged(f.auth, (u) => {
      if (u) {
        setUtilisateur({
          uid: u.uid, nom: u.displayName, email: u.email, photo: u.photoURL,
          depuis: u.metadata?.creationTime ? new Date(u.metadata.creationTime) : null,
        });
        setStatut("connecte");
        ouvrirSession(u);
      } else {
        ecoute.current?.(); ecoute.current = null;
        user.current = null;
        setUtilisateur(null);
        setSessionPrete(false);
        setStatut("invite");
      }
    });
    return f;
  }, [ouvrirSession]);

  // Une session ouverte lors d'une visite précédente se rétablit seule : la
  // marque de l'appareil suffit, et à défaut on regarde si Firebase en garde une.
  useEffect(() => {
    const retablir = () => brancher().catch((e) => { setErreur(expliquer(e)); setStatut("invite"); });
    if (statut === "ouverture") { retablir(); return; }
    if (statut !== "invite") return;
    let vivant = true;
    sessionMemorisee().then((oui) => {
      if (!vivant || !oui || fb.current) return;
      setStatut("ouverture");
      retablir();
    });
    return () => { vivant = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // La partie du compte est lue (ou ne le sera pas : personne de connecté) :
  // le jeu peut reprendre ce qu'il fait de lui-même. Si le serveur ne répond
  // pas, on n'attend pas indéfiniment — la fusion saura rattraper.
  useEffect(() => {
    if (compteLu || relecture.current) return;
    if (sessionPrete || statut === "invite" || statut === "inactif") { lireCompteFait(); return; }
    const t = setTimeout(lireCompteFait, 15000);
    return () => clearTimeout(t);
  }, [compteLu, sessionPrete, statut, lireCompteFait]);

  // Se montrer ou se retirer du classement n'attend pas le prochain envoi.
  const profil = etat.profil || {};
  const carteProfil = JSON.stringify(profil.carte || null);
  useEffect(() => {
    if (sessionPrete) publierClassement();
  }, [sessionPrete, profil.classement, profil.pseudo, profil.titre, carteProfil, publierClassement]);

  // Chaque changement de partie, et chaque sauvegarde de la mine, programme un envoi.
  useEffect(() => { planifier(); }, [etat, planifier]);
  useEffect(() => suivreMine(() => planifier()), [planifier]);

  /*
   * Un autre onglet a synchronisé : sa marque et sa base sont désormais celles
   * de la partie locale, qu'on vient d'adopter (voir Jeu.jsx). Garder les
   * siennes ferait prendre à cet onglet la partie commune pour la sienne.
   */
  /*
   * Sauf si cet autre onglet tourne sur une autre version du site : la base
   * qu'il vient d'écrire dit laquelle. Plus ancienne, on n'adopte ni sa marque
   * ni sa base et l'on remet les nôtres (le compte, s'il a bougé, se
   * réconciliera au prochain envoi) ; plus récente, cet onglet se gèle.
   */
  useEffect(() => {
    const ecouter = (ev) => {
      if (ev.storageArea !== localStorage) return;
      if (ev.key !== CLE_COMPTE && ev.key !== CLE_BASE) return;
      const genre = classerDonnees(lireJSON(CLE_BASE)?.etat);
      if (genre === "futur") { geler("onglet"); return; }
      if (genre === "ancien") {
        if (estGele()) return;
        ecrireJSON(CLE_COMPTE, marque.current);
        ecrireJSON(CLE_BASE, base.current);
        return;
      }
      marque.current = lireJSON(CLE_COMPTE);
      base.current = lireBase();
    };
    window.addEventListener("storage", ecouter);
    return () => window.removeEventListener("storage", ecouter);
  }, []);

  /*
   * Retour sur un onglet resté longtemps en arrière-plan (le téléphone qu'on
   * ressort de la poche) : la page n'a pas été rechargée, mais la partie a pu
   * avancer ailleurs. Comme à l'ouverture, rien d'automatique tant que la
   * copie du compte n'est pas relue — l'écoute en direct, elle, met quelques
   * secondes à se reconnecter.
   */
  const relire = useCallback(async () => {
    if (relecture.current || !user.current || !fb.current) return;
    relecture.current = true;
    attendreCompte();
    try {
      const { F } = fb.current;
      const delai = new Promise((_, non) => setTimeout(() => non(new Error("délai")), 10000));
      const snap = await Promise.race([F.getDoc(refDoc()), delai]);
      const d = snap.exists() ? snap.data() : null;
      if (d && marque.current && d.revision > marque.current.revision && !enVol.current) {
        if (reconcilier(d)) planifier();
        setDerniere(new Date());
      }
    } catch { /* hors ligne : la fusion rattrapera à l'envoi */ }
    relecture.current = false;
    lireCompteFait();
  }, [attendreCompte, lireCompteFait, planifier, reconcilier, refDoc]);

  useEffect(() => {
    const changer = () => {
      if (document.visibilityState === "hidden") { cacheDepuis.current = Date.now(); return; }
      const absent = cacheDepuis.current ? Date.now() - cacheDepuis.current : 0;
      cacheDepuis.current = 0;
      if (absent > 60000 && sessionPrete) relire();
    };
    document.addEventListener("visibilitychange", changer);
    return () => document.removeEventListener("visibilitychange", changer);
  }, [relire, sessionPrete]);

  // L'onglet qui passe en arrière-plan est souvent le dernier signe de vie.
  // On n'attend pas le délai d'envoi, et on ne compte pas sur un envoi déjà
  // programmé : la mine se sauve sur ce même événement, parfois après nous.
  // Le `setTimeout` laisse passer les autres écouteurs avant de comparer.
  useEffect(() => {
    const partir = () => setTimeout(() => { if (user.current && aChange()) envoyer(); }, 0);
    const cacher = () => { if (document.visibilityState === "hidden") partir(); };
    const retour = () => { if (sync === "hors-ligne") envoyer(); };
    document.addEventListener("visibilitychange", cacher);
    window.addEventListener("pagehide", partir);
    window.addEventListener("online", retour);
    return () => {
      document.removeEventListener("visibilitychange", cacher);
      window.removeEventListener("pagehide", partir);
      window.removeEventListener("online", retour);
    };
  }, [aChange, envoyer, sync]);

  /* ── Actions offertes à l'interface ──────────────────────────────────── */

  const connecter = useCallback(async () => {
    setErreur(null);
    try {
      const f = await brancher();
      setStatut("ouverture");
      await f.A.signInWithPopup(f.auth, new f.A.GoogleAuthProvider());
    } catch (e) {
      setStatut(user.current ? "connecte" : "invite");
      setErreur(expliquer(e));
    }
  }, [brancher]);

  /** Oublie tout ce que cet appareil savait du compte, et la partie avec. */
  const oublierAppareil = useCallback(() => {
    ecoute.current?.(); ecoute.current = null;
    clearTimeout(minuteur.current); minuteur.current = null;
    effacer();
    ecrireJSON(CLE_COMPTE, null);
    ecrireJSON(CLE_BASE, null);
    ecrireJSON(CLE_CLASSEMENT, null);
    publie.current = null;
    marque.current = null;
    base.current = null;
    user.current = null;
    // La copie de secours appartient au joueur qui s'en va (effacer() l'a
    // emportée) ; vider sans passer par adopter pour qu'elle ne revienne pas.
    vider();
    setSync("a-jour");
    setDerniere(null);
  }, [vider]);

  // Compte supprimé depuis un autre appareil (détecté à l'envoi, à
  // l'ouverture de session ou en publiant le classement) : on fait comme
  // après une suppression ici — appareil vidé, session fermée.
  useEffect(() => {
    surSuppression.current = async () => {
      oublierAppareil();
      setErreur(null);
      setAnnonce("Ce compte a été supprimé depuis un autre appareil. Cet appareil a été vidé et déconnecté.");
      try { await fb.current?.A.signOut(fb.current.auth); } catch { /* la session tombera d'elle-même */ }
    };
  }, [oublierAppareil]);

  /**
   * La déconnexion vide l'appareil : la partie est sur le compte, et un
   * ordinateur partagé ne doit pas montrer la collection du précédent joueur.
   * On envoie d'abord ce qui attendait.
   */
  const deconnecter = useCallback(async () => {
    if (!fb.current) return;
    // Un onglet gelé (une version plus récente tourne ailleurs) n'efface pas
    // le stockage partagé : l'onglet à jour y perdrait sa partie non envoyée.
    if (estGele()) {
      setErreur("Une version plus récente du site est ouverte dans un autre onglet : rechargez cette page avant de vous déconnecter.");
      return;
    }
    // Un envoi déjà parti n'est pas un échec : on attend sa fin (et celle
    // de l'envoi qu'il aurait relancé) avant de juger ce qui reste.
    await attendreEnvoi(enVol);
    if (aChange()) await envoyer();
    await attendreEnvoi(enVol);
    if (aChange() && !window.confirm("Les derniers changements n'ont pas pu être envoyés sur votre compte et seront perdus sur cet appareil. Se déconnecter quand même ?")) return;
    oublierAppareil();
    await fb.current.A.signOut(fb.current.auth);
    setAnnonce("Vous êtes déconnecté. Votre partie vous attend sur votre compte.");
  }, [aChange, envoyer, oublierAppareil]);

  /**
   * Suppression du compte : le document de jeu, puis l'identité elle-même.
   * Firebase exige une connexion récente pour supprimer un utilisateur ; on la
   * redemande d'emblée, ce qui vaut aussi confirmation.
   */
  const supprimerCompte = useCallback(async () => {
    if (!fb.current?.auth.currentUser) return false;
    const { A, F, auth } = fb.current;
    setErreur(null);
    try {
      const u = auth.currentUser;
      await A.reauthenticateWithPopup(u, new A.GoogleAuthProvider());
      ecoute.current?.(); ecoute.current = null;
      // Plus d'envoi à partir d'ici, et celui qui volerait encore doit
      // atterrir avant l'effacement : sinon il recrée le document.
      suppression.current = true;
      clearTimeout(minuteur.current); minuteur.current = null;
      await attendreEnvoi(enVol);
      await F.deleteDoc(F.doc(fb.current.db, "classement", u.uid));
      // Les achats de la boutique partent avec le compte. Tant que les règles
      // qui ouvrent `achats/{uid}` ne sont pas publiées, l'effacement est
      // refusé : il n'y a alors aucun achat, et le compte doit pouvoir partir.
      await F.deleteDoc(F.doc(fb.current.db, "achats", u.uid)).catch(() => {});
      // Sa ligne de la jauge des saisons (chasse aux Kobolds).
      for (const s of SAISONS.filter((x) => x.communaute)) {
        await F.deleteDoc(F.doc(fb.current.db, "communaute", s.id, "joueurs", u.uid)).catch(() => {});
      }
      await F.deleteDoc(refDoc());
      await A.deleteUser(u);
      oublierAppareil();
      suppression.current = false;
      setAnnonce("Votre compte et votre partie ont été supprimés.");
      return true;
    } catch (e) {
      suppression.current = false;
      setErreur(expliquer(e) || "Suppression annulée.");
      return false;
    }
  }, [oublierAppareil, refDoc]);

  // Une collection arrive ou s'en va (achat, remise à zéro d'essai) : la
  // bordure portée au classement suit, sans attendre le prochain envoi.
  useEffect(() => {
    if (sessionPrete) publierClassement();
  }, [collections, sessionPrete, publierClassement]);

  const valeur = useMemo(() => ({
    disponible: nuageConfigure,
    statut, utilisateur, sync, derniere, erreur, annonce, sessionPrete,
    connecter, deconnecter, supprimerCompte, lireClassement,
    synchroniser: () => envoyer(true),
    oublierAnnonce: () => setAnnonce(null),
    oublierErreur: () => setErreur(null),
  }), [statut, utilisateur, sync, derniere, erreur, annonce, sessionPrete, connecter, deconnecter,
    supprimerCompte, lireClassement, envoyer]);

  return <Ctx.Provider value={valeur}>{children}</Ctx.Provider>;
}
