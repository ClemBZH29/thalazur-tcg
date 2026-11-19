import { useEffect, useRef, useState } from "react";
import { useCompte } from "./Compte.jsx";
import { useJeu } from "./Jeu.jsx";
import { RECETTE_BOUTIQUE } from "./achats.js";
import { chargerFirebase } from "../lib/nuage/firebase.js";

/**
 * La jauge de la chasse aux Kobolds (src/config/saisons.js, `communaute`).
 *
 * Chaque joueur connecté tient sa ligne, `communaute/{saison}/joueurs/{uid}`,
 * avec le nombre de Kobolds qu'il a abattus ; la jauge en est la somme, lue en
 * une requête d'agrégation (sans parcourir les lignes). La version d'essai
 * écrit et lit à part (`essai-<saison>`) : ses Kobolds ne touchent jamais la
 * vraie jauge.
 *
 * Les règles Firestore bornent le débit (40 d'avance, puis 3 par minute depuis
 * le dernier envoi) : on envoie au plus ce qu'elles accepteront, et le reste
 * suit aux envois suivants. Ne rend rien : la jauge est posée dans la saison
 * (`useJeu().saison.poserJauge`).
 */
const RELIRE = 3 * 60 * 1000;
const ATTENTE_ENVOI = 5000;
const AVANCE = 40;
const PAR_SECONDE = 1 / 20;

export const cleCommunaute = (s) => (RECETTE_BOUTIQUE ? `essai-${s.id}` : s.id);

export default function EcouteCommunaute() {
  const { saison } = useJeu();
  const { utilisateur } = useCompte();
  const uid = utilisateur?.uid || null;
  const s = saison.saison?.communaute ? saison.saison : null;
  const cle = s ? cleCommunaute(s) : null;
  const kobolds = saison.communaute?.kobolds || 0;
  const { poserJauge } = saison;
  const envoye = useRef({ uid: null, n: 0 });
  // Un envoi bridé par le débit en laisse pour plus tard : on y revient.
  const [relance, setRelance] = useState(0);

  // La lecture de la jauge : à l'arrivée, puis toutes les trois minutes.
  useEffect(() => {
    if (!cle) return undefined;
    let vivant = true;
    const lire = () => chargerFirebase().then(async ({ F, db }) => {
      const r = await F.getAggregateFromServer(F.collection(db, "communaute", cle, "joueurs"),
        { total: F.sum("kobolds"), chasseurs: F.count() });
      if (vivant) poserJauge({ total: r.data().total || 0, chasseurs: r.data().chasseurs || 0 });
    }).catch(() => { /* hors ligne, ou règles pas encore publiées : la jauge attend */ });
    lire();
    const t = setInterval(lire, RELIRE);
    return () => { vivant = false; clearInterval(t); };
  }, [cle, poserJauge, kobolds > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // L'envoi de sa ligne, quelques secondes après une descente.
  useEffect(() => {
    if (!cle || !uid || kobolds <= 0) return undefined;
    if (envoye.current.uid === uid && envoye.current.n >= kobolds) return undefined;
    let vivant = true;
    const t = setTimeout(() => chargerFirebase().then(async ({ F, db }) => {
      const ref = F.doc(db, "communaute", cle, "joueurs", uid);
      const avant = await F.getDoc(ref);
      const prec = avant.exists() ? Number(avant.data().kobolds) || 0 : 0;
      const maj = avant.exists() && avant.data().maj?.toMillis ? avant.data().maj.toMillis() : null;
      // Ce que les règles accepteront : on garde 30 s de marge sur l'horloge.
      const ecoule = maj ? Math.max(0, (Date.now() - maj) / 1000 - 30) : 0;
      const n = Math.min(kobolds, prec + AVANCE + Math.floor(ecoule * PAR_SECONDE));
      if (n > prec) {
        await F.setDoc(ref, { kobolds: n, maj: F.serverTimestamp() });
        const r = await F.getAggregateFromServer(F.collection(db, "communaute", cle, "joueurs"),
          { total: F.sum("kobolds"), chasseurs: F.count() });
        if (vivant) poserJauge({ total: r.data().total || 0, chasseurs: r.data().chasseurs || 0 });
      }
      envoye.current = { uid, n: Math.max(n, prec) };
      if (vivant && n < kobolds) setTimeout(() => setRelance((x) => x + 1), 2 * 60 * 1000);
    }).catch(() => { /* refusé ou hors ligne : réessayé au prochain changement */ }), ATTENTE_ENVOI);
    return () => { vivant = false; clearTimeout(t); };
  }, [cle, uid, kobolds, poserJauge, relance]);

  return null;
}
