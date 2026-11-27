import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Icone from "../components/Icone.jsx";
import { COLLECTIONS, CONSENTEMENT, adresseAchat, equiperCollection, prixAffiche } from "../config/boutique.js";
import { DOS_PAR_ID, dosChoisi, dosDisponibles } from "../config/dos.js";
import { LEGAL } from "../config/legal.js";
import { BOOSTERS } from "../extensions/index.js";
import { PAIEMENT_A_COTE, PAIEMENT_DE_TEST, oublierAchats } from "../jeu/achats.js";
import { chargerFirebase } from "../lib/nuage/firebase.js";
import { useCompte } from "../jeu/Compte.jsx";
import { useJeu } from "../jeu/Jeu.jsx";
import { CLIP_BAS, CLIP_HAUT, LIGNE_COUPE } from "../lib/dechirure.js";
import { Lien } from "../lib/routeur.jsx";
import { COLONNES, trier } from "../succes/Classement.jsx";
import LigneClassement from "../succes/LigneClassement.jsx";
import { ligneClassement } from "../succes/classement.js";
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
 * L'apparence suit la maquette et les arbitrages du projet
 * (claude/boutique-apparence.md). Chargé à la demande, et seulement quand le
 * rayon se montre (`RAYON_COLLECTIONS`) : il ne pèse rien dans le paquet
 * d'entrée.
 */
const BASE = import.meta.env.BASE_URL;
const CONDITIONS = `${BASE}conditions-de-vente.html`;
const dosDe = (cle) => DOS_PAR_ID[COLLECTIONS[cle].dos];
const imageDe = (cle) => `${BASE}${dosDe(cle).fichier}`;

/** Les aperçus ne montrent que la renommée, la colonne qui trie par défaut
 *  (et la seule que le classement garde au téléphone : celle marquée active). */
const RENOMMEE = [COLONNES[0]];
/** Le classement de la fenêtre d'essai : sept lignes, comme un écran de classement. */
const FENETRE = 7;
/**
 * Un classement de figurants, pour qui n'est pas connecté ou quand le vrai ne
 * se lit pas : l'aperçu doit montrer une ligne parmi d'autres. Des noms
 * inventés, jamais ceux de joueurs.
 */
const FIGURANTS = [
  ["Aldaron", 1365], ["Mirka la Grise", 1075], ["Tobben", 980], ["Ysolde", 905], ["Karn Vif-Argent", 845], ["Pernelle", 590],
].map(([pseudo, renommee], i) => ({ uid: `figurant-${i}`, pseudo, titre: "", renommee }));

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

const VUES = [
  { id: "dos", nom: "Dos" },
  { id: "ouverture", nom: "À l'ouverture" },
  { id: "classement", nom: "Au classement" },
];

/**
 * Le classement des aperçus : le vrai si le joueur est connecté, des figurants
 * sinon, avec dans les deux cas la ligne du joueur telle que sa partie la
 * donne aujourd'hui (qu'il ait choisi d'y figurer ou non : c'est un essai).
 */
function useClassementEssai() {
  const { etat, succes } = useJeu();
  const { statut, utilisateur, sessionPrete, lireClassement } = useCompte();
  const uid = statut === "connecte" && sessionPrete ? utilisateur?.uid : null;
  const [lu, setLu] = useState(null);

  useEffect(() => {
    if (!uid) return undefined;
    let vivant = true;
    lireClassement().then((lignes) => { if (vivant) setLu(lignes); }).catch(() => { /* les figurants feront l'affaire */ });
    return () => { vivant = false; };
  }, [uid, lireClassement]);

  return useMemo(() => {
    const mienne = ligneClassement(succes.catalogue, etat, succes.mine, succes.titres);
    const moi = { ...mienne, uid: "moi", pseudo: mienne.pseudo || "Vous" };
    const autres = (lu && lu.length ? lu : FIGURANTS).filter((l) => l.uid !== uid);
    const lignes = trier([...autres, moi], "renommee");
    return { lignes, moi, rang: lignes.indexOf(moi) + 1 };
  }, [succes.catalogue, succes.mine, succes.titres, etat, lu, uid]);
}

/** La ligne du joueur, portant la bordure et la typographie d'une collection. */
function MaLigne({ cle, classement, catalogue }) {
  return (
    <LigneClassement l={classement.moi} rang={classement.rang} colonnes={RENOMMEE} colonne="renommee"
      catalogue={catalogue} bordure={cle} typo={cle} mini />
  );
}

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
    <div className="col-grande" ref={cadre} onPointerMove={incliner} onPointerLeave={reposer}>
      <div className="col-grande-in" style={{ background: dosDe(cle).fond }}>
        <img src={imageDe(cle)} alt="" draggable="false" />
        <span className="col-reflet" />
      </div>
    </div>
  );
}

/** Les éclats de papier de la déchirure : les mêmes que ceux du site (Sachet.jsx). */
const ECLATS = Array.from({ length: 16 }, (_, i) => ({
  x: 6 + ((i * 37) % 88), a: -70 + ((i * 53) % 140), d: 40 + ((i * 29) % 80), s: 2 + ((i * 17) % 5), dl: (i % 6) * 22,
}));
const SACHETS = BOOSTERS.filter((b) => b.sachet && b.statut !== "promo");

/**
 * L'ouverture d'un booster, rejouée avec le dos de la collection : la
 * déchirure du site (mêmes découpes, mêmes classes, mêmes délais que
 * Sachet.jsx et l'étape « sortie » d'Ouverture.jsx), puis cinq cartes qui
 * montent de derrière le papier, face cachée. Seule différence : la déchirure
 * part seule. `tour` change pour rejouer, avec une autre extension.
 */
function EssaiOuverture({ cle, tour }) {
  const booster = useMemo(() => {
    if (!SACHETS.length) return null;
    return SACHETS[(Math.floor(Math.random() * SACHETS.length) + tour) % SACHETS.length];
  }, [tour]);
  const [dechire, setDechire] = useState(0);
  const [ouvert, setOuvert] = useState(false);
  const [sorties, setSorties] = useState(false);

  useEffect(() => {
    setDechire(0); setOuvert(false); setSorties(false);
    let v = 0;
    let pas = null;
    let sortie = null;
    const depart = setTimeout(() => {
      pas = setInterval(() => {
        v = Math.min(1, v + 0.085);
        setDechire(v);
        if (v < 1) return;
        clearInterval(pas);
        setOuvert(true);
        sortie = setTimeout(() => setSorties(true), 640);
      }, 26);
    }, 700);
    return () => { clearTimeout(depart); clearInterval(pas); clearTimeout(sortie); };
  }, [tour, booster]);

  if (!booster) return null;
  return (
    <div className="col-ouverture" style={{ "--sachet-r": booster.ratio }}>
      <div className={`sachet${ouvert ? " ouvert" : ""}`} style={{ "--d": dechire, "--coupe": `${LIGNE_COUPE}%` }}>
        <div className="sachet-bas">
          <img src={booster.sachet} alt="" draggable="false" style={{ clipPath: CLIP_BAS, WebkitClipPath: CLIP_BAS }} />
          <span className="interieur" />
        </div>
        <div className="sachet-haut">
          <img src={booster.sachet} alt="" draggable="false" style={{ clipPath: CLIP_HAUT, WebkitClipPath: CLIP_HAUT }} />
        </div>
        <span className="guide-dechirure" />
        {ouvert && (
          <span className="eclats-papier">
            {ECLATS.map((e, i) => (
              <i key={i} style={{ "--x": `${e.x}%`, "--a": `${e.a}deg`, "--dd": `${e.d}px`, "--s": `${e.s}px`, "--dl": `${e.dl}ms` }} />
            ))}
          </span>
        )}
      </div>
      {sorties && [0, 1, 2, 3, 4].map((i) => (
        <img key={i} className="col-sortante" src={imageDe(cle)} alt="" draggable="false" style={{ "--i": i }} />
      ))}
    </div>
  );
}

/** Le classement tel qu'il est, la ligne du joueur seule portant la collection. */
function EssaiClassement({ cle, classement, catalogue }) {
  const { lignes, moi, rang } = classement;
  const debut = Math.max(0, Math.min(rang - 1 - Math.floor(FENETRE / 2), lignes.length - FENETRE));
  return (
    <div className="col-classement" role="table" aria-label="Aperçu du classement">
      {lignes.slice(debut, debut + FENETRE).map((l, i) => (l === moi
        ? <MaLigne key={l.uid} cle={cle} classement={classement} catalogue={catalogue} />
        : <LigneClassement key={l.uid} l={{ ...l, carte: null }} rang={debut + i + 1} colonnes={RENOMMEE}
            colonne="renommee" catalogue={catalogue} mini />
      ))}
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
function Volet({ cle, classement, onFermer }) {
  const { etat, setEtat, achats, collections, poserAchats, succes } = useJeu();
  const compte = useCompte();
  const fiche = COLLECTIONS[cle];
  const dos = dosDe(cle);
  const possedee = collections.includes(cle);
  const profil = etat.profil || {};
  const equipe = possedee && dosChoisi(etat, collections).id === dos.id && profil.bordure === cle && profil.typo === cle;
  const connecte = compte.statut === "connecte" && compte.utilisateur;
  const adresse = connecte ? adresseAchat(cle, compte.utilisateur.uid, { test: PAIEMENT_DE_TEST }) : null;

  const [vue, setVue] = useState("dos");
  const [tour, setTour] = useState(0);
  // La demande de livraison immédiate : décochée à chaque ouverture, jamais retenue.
  const [accord, setAccord] = useState(false);
  // En développement, le paiement s'ouvre dans un autre onglet (PAIEMENT_A_COTE).
  const [parti, setParti] = useState(false);
  const fenetre = useRef(null);
  const croix = useRef(null);

  // Échap ferme la fenêtre où que soit le clavier : un bouton qui disparaît
  // (« L'équiper », « Payer » quand la livraison arrive) rend le focus à la
  // page, hors de la fenêtre.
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
    if (PAIEMENT_A_COTE) {
      window.open(adresse, "_blank", "noopener");
      setParti(true);
    } else {
      window.location.assign(adresse);
    }
  };
  // Équiper, c'est porter la collection entière : dos, bordure et typographie.
  const equiper = () => setEtat((s) => equiperCollection(s, cle));

  let etatAchat;
  if (possedee) {
    etatAchat = (
      <div className="col-etat">
        <p className="col-acquise">Dans votre collection</p>
        {equipe
          ? <p className="col-pied"><Icone nom="coche" taille={14} /> Vous la portez.</p>
          : <button type="button" className="col-payer" onClick={equiper}>L'équiper</button>}
        <Lien vers="/profil/dos" className="col-payer secondaire" actif={false}>Choisir au profil</Lien>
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
          {/* La scène est un décor : la fiche dit la même chose en mots. */}
          <div className={`col-scene-essai vue-${vue}`} aria-hidden="true">
            {vue === "dos" && <GrandDos cle={cle} />}
            {vue === "ouverture" && <EssaiOuverture cle={cle} tour={tour} />}
            {vue === "classement" && <EssaiClassement cle={cle} classement={classement} catalogue={succes.catalogue} />}
          </div>
          {/* Emplacement réservé : les puces ne bougent pas d'une vue à l'autre. */}
          <div className="col-rejouer">
            {vue === "ouverture" && (
              <button type="button" className="col-puce" onClick={() => setTour((t) => t + 1)}>Ouvrir un autre booster</button>
            )}
          </div>
          <div className="col-vues" role="group" aria-label="Voir la collection en situation">
            {VUES.map((v) => (
              <button key={v.id} type="button" className="col-puce" aria-pressed={vue === v.id}
                onClick={() => setVue(v.id)}>{v.nom}</button>
            ))}
          </div>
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

/**
 * Version d'essai seulement : remet à zéro les collections achetées, pour
 * rejouer un achat. Efface `achats/{uid}` (les règles Firestore laissent son
 * propriétaire l'effacer). Les dos gratuits (commun, Éclaireur, saison) sont
 * dans la sauvegarde et ne bougent pas ; un dos de collection équipé retombe
 * de lui-même sur le dos commun. Refusé si un achat réel figure parmi les
 * achats : il ne doit jamais pouvoir disparaître d'un clic.
 */
function RemiseAZero() {
  const { achats, collections, poserAchats } = useJeu();
  const { statut, utilisateur } = useCompte();
  const [etape, setEtape] = useState("repos");
  if (!PAIEMENT_DE_TEST || statut !== "connecte" || !utilisateur || !collections.length) return null;
  const reel = Object.values(achats).some((a) => a.reel);

  const effacer = async () => {
    setEtape("envoi");
    try {
      const { F, db } = await chargerFirebase();
      await F.deleteDoc(F.doc(db, "achats", utilisateur.uid));
      oublierAchats();
      poserAchats({});
      setEtape("fait");
    } catch {
      setEtape("erreur");
    }
  };

  return (
    <div className="col-remise">
      {reel ? (
        <p className="col-pied">Un achat réel figure parmi vos collections : la remise à zéro d'essai est désactivée.</p>
      ) : etape === "confirmer" ? (
        <>
          <span>Retirer vos {collections.length} collection{collections.length > 1 ? "s" : ""} d'essai ? Vos dos gratuits restent.</span>
          <button type="button" className="btn quiet sm" onClick={effacer}>Oui, tout retirer</button>
          <button type="button" className="btn quiet sm" onClick={() => setEtape("repos")}>Annuler</button>
        </>
      ) : (
        <>
          <button type="button" className="btn quiet sm" disabled={etape === "envoi"} onClick={() => setEtape("confirmer")}>
            Réinitialiser mes collections d'essai
          </button>
          {etape === "erreur" && <span className="avis ko">La remise à zéro a échoué. Réessayez.</span>}
        </>
      )}
    </div>
  );
}

export default function RayonCollections() {
  const { etat, collections, succes, dosEssais } = useJeu();
  const [ouverte, setOuverte] = useState(null);
  const origine = useRef(null);
  const classement = useClassementEssai();
  const porte = dosChoisi(etat, collections, dosEssais);
  const possedes = dosDisponibles(etat, collections, dosEssais);

  const fermer = useCallback(() => {
    setOuverte(null);
    // Le clavier retrouve l'article d'où la fenêtre est partie.
    origine.current?.focus();
  }, []);

  return (
    <section className="col-rayon rayon" id="rayon-collections" aria-labelledby="col-titre">
      <div className="titre-rayon">
        <h2 id="col-titre">Collections</h2>
      </div>
      {PAIEMENT_DE_TEST && (
        <p className="avis">
          Version d'essai : ce rayon est caché sur le site tant que la vente n'est pas ouverte, et les
          paiements passent ici par l'environnement de test de Stripe (carte 4242 4242 4242 4242).
        </p>
      )}
      <ul className="col-vitrine" role="list">
        {Object.entries(COLLECTIONS).map(([cle, fiche]) => {
          const possedee = collections.includes(cle);
          const equipee = possedee && (porte.id === fiche.dos || etat.profil?.bordure === cle);
          return (
            <li key={cle}>
              {/* L'article entier se clique : le bouton, posé sur le nom, s'étend à toute la case. */}
              <article className="col-article">
                {fiche.nouveau && !possedee && <span className="col-nouveau">Nouveau</span>}
                <div className="col-scene">
                  <img src={imageDe(cle)} alt="" loading="lazy" draggable="false" />
                </div>
                {/* La ligne de classement telle que les autres la verront. */}
                <div className="col-ligne" aria-hidden="true">
                  <MaLigne cle={cle} classement={classement} catalogue={succes.catalogue} />
                </div>
                <h3 className="col-nom">
                  <button type="button" className="col-ouvrir"
                    aria-label={`Collection ${fiche.nom}, ${possedee ? "dans votre collection" : prixAffiche(cle)}. Essayer`}
                    onClick={(e) => { origine.current = e.currentTarget; setOuverte(cle); }}>
                    {fiche.nom}
                  </button>
                </h3>
                <p className="col-resume">{fiche.resume}</p>
                <p className="col-prix">
                  {possedee
                    ? <><span className="col-possede">Possédée</span>{equipee && <span className="col-porte">Équipée</span>}</>
                    : <span className="col-euro">{prixAffiche(cle)}</span>}
                </p>
              </article>
            </li>
          );
        })}
      </ul>

      <div className="col-vos-dos">
        <span className="col-vos-dos-etat">
          <span className="col-pile" aria-hidden="true">
            {possedes.map((d) => <img key={d.id} src={`${BASE}${d.fichier}`} alt="" loading="lazy" />)}
          </span>
          <span>
            {possedes.length} dos dans votre collection, vous portez le {porte.nom}.
          </span>
        </span>
        <Lien vers="/profil/dos" actif={false}>Choisir mon dos et ma bordure au profil</Lien>
      </div>
      <RemiseAZero />
      <p className="col-mention">
        Paiement sécurisé par Stripe, par carte émise en France. Acheter demande d'être connecté avec un compte Google : la
        collection y est rattachée et arrive dans la minute. Elle est personnelle : elle ne se
        revend, ne s'échange ni ne se transfère. <a href={CONDITIONS} target="_blank" rel="noopener">Conditions de vente</a>
      </p>
      {ouverte && <Volet cle={ouverte} classement={classement} onFermer={fermer} />}
    </section>
  );
}
