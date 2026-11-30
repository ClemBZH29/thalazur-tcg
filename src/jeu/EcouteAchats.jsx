import { useEffect } from "react";
import { useCompte } from "./Compte.jsx";
import { useJeu } from "./Jeu.jsx";
import { PAIEMENT_DE_TEST, oublierAchats, retenirAchats } from "./achats.js";
import { lireAchats } from "../config/boutique.js";
import { chargerFirebase } from "../lib/nuage/firebase.js";

/**
 * L'écoute de `achats/{uid}` : ce que le joueur a acheté à la boutique.
 *
 * Le document est écrit par le serveur de la boutique (worker/boutique) à la
 * confirmation du paiement, jamais par ce site : c'est pourquoi il vit hors de
 * la sauvegarde. Une collection payée sur le téléphone apparaît ici d'elle-même.
 *
 * Tant que les règles qui ouvrent `achats/{uid}` ne sont pas publiées, la
 * lecture est refusée : le joueur n'a alors rien acheté, et on n'en dit rien.
 * Ne rend rien : les achats sont posés dans l'état du jeu (`useJeu().achats`).
 */
export default function EcouteAchats() {
  const { poserAchats } = useJeu();
  const { statut, utilisateur } = useCompte();
  const uid = utilisateur?.uid || null;

  useEffect(() => {
    if (!uid) {
      // Personne n'est connecté (et aucune session ne se rétablit) : les
      // achats sont ceux d'un compte, cet appareil n'en montre aucun.
      if (statut === "invite") { oublierAchats(); poserAchats({}); }
      return undefined;
    }
    let vivant = true;
    let fin = null;
    chargerFirebase().then(({ F, db }) => {
      if (!vivant) return;
      fin = F.onSnapshot(F.doc(db, "achats", uid), (s) => {
        // Hors des versions d'essai, les achats de test sont ignorés.
        const achats = lireAchats(s.exists() ? s.data() : null, { test: PAIEMENT_DE_TEST });
        retenirAchats(uid, achats);
        poserAchats(achats);
      }, () => { /* lecture refusée ou hors ligne : on garde ce qu'on sait */ });
    }).catch(() => { /* Firebase n'a pas chargé : idem */ });
    return () => { vivant = false; fin?.(); };
  }, [uid, statut, poserAchats]);

  return null;
}
