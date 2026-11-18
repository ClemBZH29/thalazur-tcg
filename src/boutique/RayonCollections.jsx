import { useCallback, useEffect, useRef, useState } from "react";
import Icone from "../components/Icone.jsx";
import { COLLECTIONS, CONSENTEMENT, adresseAchat, prixAffiche } from "../config/boutique.js";
import { DOS_PAR_ID, choisirDos, dosChoisi } from "../config/dos.js";
import { LEGAL } from "../config/legal.js";
import { PAIEMENT_DE_TEST } from "../jeu/achats.js";
import { useCompte } from "../jeu/Compte.jsx";
import { useJeu } from "../jeu/Jeu.jsx";
import { Lien } from "../lib/routeur.jsx";
import "../styles/collections.css";

/**
 * Le rayon « Collections » de la boutique : ce qui se paie en euros.
 *
 * Une collection réunit un dos de carte, une bordure de classement et une
 * typographie (src/config/boutique.js). Le rayon ne vend rien lui-même : il
 * recueille la demande de livraison immédiate, puis envoie le joueur sur le
 * lien de paiement de Stripe avec son UID. La livraison vient du serveur, par
 * `achats/{uid}`, que `EcouteAchats.jsx` pose dans l'état du jeu.
 *
 * Chargé à la demande, et seulement quand le rayon se montre
 * (`RAYON_COLLECTIONS`) : il ne pèse rien dans le paquet d'entrée.
 */
const BASE = import.meta.env.BASE_URL;
const CONDITIONS = `${BASE}conditions-de-vente.html`;
const dosDe = (cle) => DOS_PAR_ID[COLLECTIONS[cle].dos];
const imageDe = (cle) => `${BASE}${dosDe(cle).fichier}`;

/** Ce que contient toute collection, dans l'ordre où le joueur le verra. */
const CONTENU = [
  {
    nom: "Le dos de carte",
    quoi: "Habille le verso de toutes vos cartes : ouverture, bibliothèque, Comptoir, Missions.",
    ico: <svg width="14" height="18" viewBox="0 0 14 18" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="1" y="1" width="12" height="16" rx="2" /><circle cx="7" cy="9" r="3" /></svg>,
  },
  {
    nom: "La bordure de classement",
    quoi: "Encadre votre ligne au classement : tous les joueurs la voient.",
    ico: <svg width="18" height="12" viewBox="0 0 18 12" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="1" y="1" width="16" height="10" rx="2" /><rect x="3.5" y="3.5" width="11" height="5" rx="1" /></svg>,
  },
  {
    nom: "La typographie",
    quoi: "Votre pseudo et votre titre dans les lettres de la collection.",
    ico: <span className="col-ico-lettres">Aa</span>,
  },
];

/** Le dos en grand, qui s'incline sous le pointeur avec un reflet qui suit. */
function GrandDos({ cle }) {
  const cadre = useRef(null);
  const incliner = (e) => {
    const r = cadre.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    const s = cadre.current.style;
    s.setProperty("--ty", `${(x - 0.5) * 22}deg`);
    s.setProperty("--tx", `${(0.5 - y) * 18}deg`);
    s.setProperty("--lx", `${x * 100}%`);
    s.setProperty("--ly", `${y * 100}%`);
  };
  const reposer = () => {
    const s = cadre.current.style;
    s.removeProperty("--ty");
    s.removeProperty("--tx");
  };
  return (
    <div className="col-grande" ref={cadre} onPointerMove={incliner} onPointerLeave={reposer} aria-hidden="true">
      <div className="col-grande-in" style={{ background: dosDe(cle).fond }}>
        <img src={imageDe(cle)} alt="" draggable="false" />
        <span className="col-reflet" />
      </div>
    </div>
  );
}

function Montant({ cle }) {
  return (
    <p className="col-montant">
      <b>{prixAffiche(cle)}</b>
      <span>Paiement unique. {LEGAL.entreprise.tva}.</span>
    </p>
  );
}

/** La fenêtre d'une collection : l'essai à gauche, la fiche et l'achat à droite. */
function Volet({ cle, onFermer }) {
  const { etat, setEtat, achats, collections, poserAchats } = useJeu();
  const compte = useCompte();
  const fiche = COLLECTIONS[cle];
  const dos = dosDe(cle);
  const possedee = collections.includes(cle);
  const equipe = possedee && dosChoisi(etat, collections).id === dos.id;
  const connecte = compte.statut === "connecte" && compte.utilisateur;
  const adresse = connecte ? adresseAchat(cle, compte.utilisateur.uid, { test: PAIEMENT_DE_TEST }) : null;

  // La demande de livraison immédiate : décochée à chaque ouverture, jamais retenue.
  const [accord, setAccord] = useState(false);
  // En développement, le paiement de test s'ouvre dans un autre onglet.
  const [parti, setParti] = useState(false);
  const fenetre = useRef(null);
  const croix = useRef(null);

  // Échap ferme la fenêtre où que soit le clavier : un bouton qui disparaît
  // (« Équiper le dos », « Payer » quand la livraison arrive) rend le focus à
  // la page, hors de la fenêtre.
  useEffect(() => {
    const touche = (e) => { if (e.key === "Escape") onFermer(); };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, [onFermer]);
  // Le focus entre dans la fenêtre à l'ouverture, et y revient s'il en sort.
  useEffect(() => {
    if (!fenetre.current?.contains(document.activeElement)) croix.current?.focus();
  }, [possedee, equipe, parti, connecte]);

  const clavier = (e) => {
    if (e.key !== "Tab") return;
    // Fenêtre modale : la tabulation tourne à l'intérieur.
    const cibles = [...fenetre.current.querySelectorAll("a[href], button:not([disabled])")];
    if (!cibles.length) return;
    const premier = cibles[0];
    const dernier = cibles[cibles.length - 1];
    if (e.shiftKey && document.activeElement === premier) { e.preventDefault(); dernier.focus(); }
    else if (!e.shiftKey && document.activeElement === dernier) { e.preventDefault(); premier.focus(); }
  };

  const payer = () => {
    if (!accord || !adresse) return;
    if (PAIEMENT_DE_TEST) {
      window.open(adresse, "_blank", "noopener");
      setParti(true);
    } else {
      window.location.assign(adresse);
    }
  };

  let etatAchat;
  if (possedee) {
    etatAchat = (
      <div className="col-etat">
        <p className="col-acquise">Dans votre collection</p>
        {equipe
          ? <p className="col-pied"><Icone nom="coche" taille={14} /> Son dos habille vos cartes.</p>
          : <button type="button" className="col-payer" onClick={() => setEtat((s) => choisirDos(s, dos.id))}>Équiper le dos</button>}
        <Lien vers="/profil/dos" className="col-payer secondaire" actif={false}>Voir mes dos au profil</Lien>
      </div>
    );
  } else if (!connecte) {
    etatAchat = (
      <div className="col-etat">
        <Montant cle={cle} />
        {compte.statut === "inactif" ? (
          <p className="col-pied">Les achats demandent un compte, indisponible dans cette version du site.</p>
        ) : (
          <button type="button" className="col-payer secondaire" onClick={compte.connecter}
            disabled={compte.statut === "ouverture"}>
            {compte.statut === "ouverture" ? "Ouverture de la session…" : "Se connecter avec Google pour acheter"}
          </button>
        )}
        <p className="col-pied">La collection est rattachée à votre compte : elle vous suit sur tous vos appareils.</p>
      </div>
    );
  } else if (parti) {
    etatAchat = (
      <div className="col-etat">
        <p className="col-attente" role="status"><span className="col-roue" aria-hidden="true" />Paiement de test ouvert dans un autre onglet.</p>
        <p className="col-pied">La collection apparaîtra ici dès que le serveur l'aura livrée.</p>
        <button type="button" className="col-payer secondaire" onClick={() => setParti(false)}>Revenir à l'achat</button>
      </div>
    );
  } else {
    etatAchat = (
      <div className="col-etat">
        <Montant cle={cle} />
        <button type="button" className="col-accord" role="switch" aria-checked={accord}
          onClick={() => setAccord((a) => !a)}>
          <span className="col-bascule" aria-hidden="true" />
          <span>{CONSENTEMENT.site}</span>
        </button>
        <button type="button" className="col-payer" disabled={!accord || !adresse} onClick={payer}>
          Payer {prixAffiche(cle)}
        </button>
        {!adresse && <p className="avis ko">Cette collection n'est pas encore en vente.</p>}
        <p className="col-pied">
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5" /><path d="M5.5 7V5a2.5 2.5 0 015 0v2" /></svg>
          <span>
            Vous passez sur la page de paiement de Stripe, puis revenez ici.{" "}
            <a href={CONDITIONS} target="_blank" rel="noopener">Conditions de vente</a>
          </span>
        </p>
      </div>
    );
  }

  return (
    <div className="voile col-voile" onKeyDown={clavier}
      onPointerDown={(e) => { if (e.target === e.currentTarget) onFermer(); }}>
      <div className="col-volet" role="dialog" aria-modal="true" aria-labelledby="col-nom" ref={fenetre}>
        <div className="col-essai">
          <GrandDos cle={cle} />
          <p className="col-pied">{dos.nom}</p>
        </div>
        <div className="col-fiche">
          <div className="col-fiche-haut">
            <h2 id="col-nom">{fiche.nom}</h2>
            <button type="button" className="col-fermer" ref={croix} onClick={onFermer} aria-label="Fermer">
              <Icone nom="fermer" taille={16} />
            </button>
          </div>
          <p className="col-desc">{fiche.resume}</p>
          <ul className="col-contenu" role="list">
            {CONTENU.map((c) => (
              <li key={c.nom}>
                <span className="col-ico" aria-hidden="true">{c.ico}</span>
                <span><b>{c.nom}</b>{c.quoi}</span>
              </li>
            ))}
          </ul>
          <p className="col-pied">Chaque élément se choisit séparément au profil. Aucun avantage de jeu, conservé même lors d'une remise à zéro.</p>
          {etatAchat}
          {import.meta.env.DEV && !possedee && (
            <button type="button" className="btn quiet sm col-simuler"
              onClick={() => poserAchats({ ...achats, [cle]: { session: "simulation", reel: false } })}>
              Simuler la livraison (développement)
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function RayonCollections() {
  const { etat, collections } = useJeu();
  const [ouverte, setOuverte] = useState(null);
  const origine = useRef(null);
  const porte = dosChoisi(etat, collections);

  const fermer = useCallback(() => {
    setOuverte(null);
    // Le clavier retrouve l'article d'où la fenêtre est partie.
    origine.current?.focus();
  }, []);

  return (
    <section className="col-rayon" aria-labelledby="col-titre">
      <div className="section-titre">
        <h2 id="col-titre">Collections</h2>
        <p>Un dos de carte, une bordure et une typographie au classement. Paiement réel, en euros, aucun avantage de jeu.</p>
      </div>
      {PAIEMENT_DE_TEST && (
        <p className="avis">
          Développement : ce rayon est caché sur le site tant que la vente n'est pas ouverte, et les
          paiements passent ici par l'environnement de test de Stripe.
        </p>
      )}
      <ul className="col-vitrine" role="list">
        {Object.entries(COLLECTIONS).map(([cle, fiche]) => {
          const possedee = collections.includes(cle);
          const equipe = possedee && porte.id === fiche.dos;
          return (
            <li key={cle}>
              <button type="button" className="col-article"
                aria-label={`Collection ${fiche.nom}, ${possedee ? "dans votre collection" : prixAffiche(cle)}. Voir`}
                onClick={(e) => { origine.current = e.currentTarget; setOuverte(cle); }}>
                <span className="col-scene">
                  <img src={imageDe(cle)} alt="" loading="lazy" draggable="false" />
                </span>
                <span className="col-nom">{fiche.nom}</span>
                <span className="col-resume">{fiche.resume}</span>
                <span className="col-puces" aria-hidden="true">
                  <span>Dos</span><span>Bordure</span><span>Typographie</span>
                </span>
                <span className="col-prix">
                  {possedee
                    ? <><span className="col-possede">Possédée</span>{equipe && <span className="col-porte">Dos équipé</span>}</>
                    : <span className="col-euro">{prixAffiche(cle)}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="col-mention">
        Paiement sécurisé par Stripe. La collection est rattachée à votre compte Google et arrive dans
        la minute. <a href={CONDITIONS} target="_blank" rel="noopener">Conditions de vente</a>
      </p>
      {ouverte && <Volet cle={ouverte} onFermer={fermer} />}
    </section>
  );
}
