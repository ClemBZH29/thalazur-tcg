import { useEffect, useRef, useState } from "react";
import { COLLECTIONS } from "../config/boutique.js";
import { choisirDos } from "../config/dos.js";
import { LEGAL } from "../config/legal.js";
import { useCompte } from "../jeu/Compte.jsx";
import { useJeu } from "../jeu/Jeu.jsx";
import "../styles/collections.css";

/** Au-delà, on dit que la livraison tarde (elle arrive d'ordinaire en quelques secondes). */
const PATIENCE = 45000;

/**
 * Le retour de la page de paiement : `?achat=<session>` dans l'adresse.
 *
 * Ce retour ne prouve rien (l'adresse se tape à la main) : la fenêtre attend
 * que le serveur ait livré, c'est-à-dire qu'une collection de `achats/{uid}`
 * porte cette session. Fermer la fenêtre ou l'onglet ne change rien à la
 * livraison. Chargée à la demande, quand l'adresse porte le paramètre.
 */
export default function RetourAchat({ session, onFermer }) {
  const { setEtat, achats } = useJeu();
  const compte = useCompte();
  const [tarde, setTarde] = useState(false);
  const bouton = useRef(null);
  const livree = Object.keys(achats).find((cle) => achats[cle].session === session) || null;

  // Le paramètre a servi : on l'ôte, pour qu'un rechargement ne rouvre pas la fenêtre.
  useEffect(() => {
    const u = new URL(window.location.href);
    u.searchParams.delete("achat");
    window.history.replaceState(window.history.state, "", `${u.pathname}${u.search}${u.hash}`);
  }, []);

  useEffect(() => {
    if (livree) return undefined;
    const t = setTimeout(() => setTarde(true), PATIENCE);
    return () => clearTimeout(t);
  }, [livree]);

  useEffect(() => { bouton.current?.focus(); }, [livree, compte.statut]);

  // Échap ferme, où que soit le clavier.
  useEffect(() => {
    const touche = (e) => { if (e.key === "Escape") onFermer(); };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, [onFermer]);

  let contenu;
  if (livree) {
    const fiche = COLLECTIONS[livree];
    contenu = (
      <>
        <h2 id="retour-achat-titre">La collection {fiche.nom} est à vous</h2>
        <p className="muted">
          Son dos, sa bordure et sa typographie sont rattachés à votre compte : ils vous suivent
          sur tous vos appareils.{!achats[livree].reel && " (Paiement de test.)"}
        </p>
        <div className="actions gauche">
          <button type="button" className="btn" ref={bouton}
            onClick={() => { setEtat((s) => choisirDos(s, fiche.dos)); onFermer(); }}>
            Équiper le dos
          </button>
          <button type="button" className="btn quiet" onClick={onFermer}>Plus tard</button>
        </div>
      </>
    );
  } else if (compte.statut === "invite") {
    contenu = (
      <>
        <h2 id="retour-achat-titre">Votre collection vous attend</h2>
        <p className="muted">Connectez-vous avec le compte utilisé pour l'achat : la collection y est rattachée.</p>
        <div className="actions gauche">
          <button type="button" className="btn" ref={bouton} onClick={compte.connecter}>Se connecter avec Google</button>
          <button type="button" className="btn quiet" onClick={onFermer}>Fermer</button>
        </div>
      </>
    );
  } else {
    contenu = (
      <>
        <h2 id="retour-achat-titre">Votre collection arrive…</h2>
        <p className="col-attente" role="status">
          <span className="col-roue" aria-hidden="true" />
          Elle est livrée dès que Stripe confirme le paiement, d'ordinaire en quelques secondes.
        </p>
        <p className="muted petit">
          {tarde
            ? `La livraison tarde. Elle arrivera d'elle-même ; si elle n'est pas là dans 24 heures, écrivez à ${LEGAL.contact}.`
            : "Vous pouvez fermer cette fenêtre : la collection arrivera quand même."}
        </p>
        <div className="actions gauche">
          <button type="button" className="btn quiet" ref={bouton} onClick={onFermer}>Fermer</button>
        </div>
      </>
    );
  }

  return (
    <div className="voile">
      <div className="dialogue panneau" role="dialog" aria-modal="true" aria-labelledby="retour-achat-titre">
        {contenu}
      </div>
    </div>
  );
}
