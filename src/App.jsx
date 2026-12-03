import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import Icone from "./components/Icone.jsx";
import Brume from "./components/Brume.jsx";
import Loupe from "./components/Loupe.jsx";
import { Jeu, useJeu } from "./jeu/Jeu.jsx";
import { Lien, Routeur, useRoute } from "./lib/routeur.jsx";
import { ECONOMIE } from "./config/tiers.js";
import { conservateurPresent, jourCourant } from "./comptoir/jour.js";

import PageAccueil from "./routes/PageAccueil.jsx";
import PageBoutique from "./routes/PageBoutique.jsx";
import PageBibliotheque from "./routes/PageBibliotheque.jsx";
import BoutonCompte from "./components/BoutonCompte.jsx";
import { Compte } from "./jeu/Compte.jsx";
import EcouteAchats from "./jeu/EcouteAchats.jsx";
import EcouteCommunaute from "./jeu/EcouteCommunaute.jsx";
import { sessionRetour } from "./config/boutique.js";
import { RAYON_COLLECTIONS } from "./jeu/achats.js";
import BandeauCookies from "./components/BandeauCookies.jsx";
import ChoixPseudo from "./components/ChoixPseudo.jsx";
/* Les feuilles du grimoire et des missions restent importées ici, à la place
   exacte qu'elles occupaient quand leurs pages étaient dans le paquet
   d'entrée : avant base.css, site.css et gabarit.css (voir RacineJeu.jsx).
   Chargées avec leurs pages, elles passeraient après, et l'ordre de la
   cascade changerait. Seul le JavaScript des pages est différé. */
import "./styles/grimoire.css";
import "./styles/missions.css";
import RetourExpeditions from "./components/RetourExpeditions.jsx";
import { joueurOccupe } from "./expeditions/regles.js";
import AnnonceReliquaire from "./components/AnnonceReliquaire.jsx";
import { demarrerMesure, mesureDisponible, pageVue, rouvrirBandeau } from "./lib/mesure.js";
import { precharger as prechargerImages, preparerPage } from "./lib/prechargement.js";
import { BOOSTERS } from "./extensions/index.js";
import { useBourseAffichee } from "./lib/bourseAffichee.js";
import LimiteErreur from "./components/LimiteErreur.jsx";
import BandeauVersion from "./components/BandeauVersion.jsx";
import { exporter } from "./lib/storage.js";
import AvisLancement, { avisEnAttente } from "./lancement/AvisLancement.jsx";
import AvisAzel from "./remise/AvisAzel.jsx";
import { remiseEnAttente } from "./config/remises.js";

/* Les deux modules pèsent chacun plus que tout le reste de l'application :
   le Comptoir porte son moteur de marché, la mine son gréement d'animation.
   Un visiteur qui vient regarder sa bibliothèque n'a aucune raison de les
   télécharger. */
const chargerComptoir = () => import("./routes/PageComptoir.jsx");
const chargerMines = () => import("./routes/PageMines.jsx");
const chargerDonjon = () => import("./routes/PageDonjon.jsx");
const chargerExpeditions = () => import("./routes/PageExpeditions.jsx");
const chargerReliquaire = () => import("./routes/PageReliquaire.jsx");
/* Quatre pages hors du premier écran (le grimoire des succès, les missions,
   le profil, la page légale) suivent le même chemin depuis la 1.1.2 : le
   paquet d'entrée perd 100 Ko, et elles sont préchargées au repos avec les
   modules. */
const chargerSucces = () => import("./routes/PageSucces.jsx");
const chargerMissions = () => import("./routes/PageMissions.jsx");
const chargerProfil = () => import("./routes/PageProfil.jsx");
/* L'ouverture d'un booster (sa cérémonie et ses animations) suit le même
   chemin le 02/12/2026 : le paquet d'entrée dépassait son budget. Préchargée
   au repos avec les autres, elle est prête bien avant le premier achat. */
const chargerOuverture = () => import("./routes/PageOuverture.jsx");
const PageOuverture = lazy(chargerOuverture);
const PageSucces = lazy(chargerSucces);
const PageMissions = lazy(chargerMissions);
const PageProfil = lazy(chargerProfil);
// La page légale ne se précharge pas : on n'y va presque jamais.
const PageConfidentialite = lazy(() => import("./routes/PageConfidentialite.jsx"));
const PageDonjon = lazy(chargerDonjon);
// La page de la saison ne pèse que pendant l'événement.
const PageSaison = lazy(() => import("./routes/PageSaison.jsx"));
const PageExpeditions = lazy(chargerExpeditions);
const PageReliquaire = lazy(chargerReliquaire);
const PageComptoir = lazy(chargerComptoir);
const PageMines = lazy(chargerMines);
// La fenêtre du retour de Stripe : seulement si l'adresse porte `?achat=…`.
const RetourAchat = lazy(() => import("./boutique/RetourAchat.jsx"));

/* Les réglages de meneur (roster, portraits, taux, mode test) ne sont plus
   une page du site : ils n'existent qu'en développement (`npm run dev`).
   En production, la condition est fausse à la compilation et le module —
   avec la lecture de classeurs .xlsx — ne figure même pas dans le build.
   Les réglages de joueur (animations, doublons) sont passés au profil. */
const PageReglages = import.meta.env.DEV ? lazy(() => import("./routes/PageReglages.jsx")) : null;

const BASE = import.meta.env.BASE_URL;

/** Les entrées de navigation, dans l'ordre où elles se lisent. */
const PAGES = [
  { vers: "/", nom: "Accueil", court: "Accueil", ico: "accueil" },
  { vers: "/boutique", nom: "Boutique", court: "Boutique", ico: "boutique" },
  // « Bibliothèque » tronqué en « Bibliothè… » dans une barre à six entrées
  // sur trois cent quatre-vingt-dix pixels : le mot court existe pour ça.
  { vers: "/bibliotheque", nom: "Bibliothèque", court: "Cartes", ico: "cartes" },
  { vers: "/comptoir", nom: "Comptoir", court: "Comptoir", ico: "comptoir" },
  { vers: "/mines", nom: "Mines", court: "Mines", ico: "mines" },
  // Succès et classement partagent une entrée : la barre en compte déjà six
  // en développement, et le classement n'a de sens qu'à côté des titres.
  { vers: "/donjon", nom: "Donjon", court: "Donjon", ico: "donjon" },
  { vers: "/expeditions", nom: "Expéditions", court: "Routes", ico: "expeditions" },
  { vers: "/reliquaire", nom: "Reliquaire", court: "Reliques", ico: "reliquaire" },
  // Les missions de Bodégué : le rendez-vous du jour, à côté des succès.
  { vers: "/missions", nom: "Missions", court: "Missions", ico: "missions" },
  // La saison (événement éphémère) : l'entrée n'existe que pendant ses dates.
  { vers: "/saison", nom: "Saison", court: "Saison", ico: "saison" },
  { vers: "/succes", nom: "Succès", court: "Succès", ico: "succes" },
  ...(import.meta.env.DEV ? [{ vers: "/reglages", nom: "Réglages MJ", court: "MJ", ico: "reglages" }] : []),
];

/**
 * Pages dessinées pour tenir sur un écran, sans défilement ni pied. La
 * boutique n'en est plus depuis la 1.1.2 : ses rayons (boosters, objets,
 * collections) la font défiler, et son pied mène aux mentions légales.
 */
const PLEIN = new Set(["/", "/mines", "/reliquaire", "/missions", "/succes"]);

/** Racine d'une page : « /boutique/troupe » appartient à « /boutique ». */
const racine = (chemin) => "/" + (chemin.split("/")[1] || "");

function Attente() {
  return (
    <main className="view" id="contenu">
      <p className="muted" role="status">Chargement du module…</p>
    </main>
  );
}

function Route() {
  const { chemin, remplacer } = useRoute();
  // Ancienne adresse des réglages : les préférences de joueur sont au profil.
  const ancienne = !PageReglages && chemin === "/reglages";
  useEffect(() => { if (ancienne) remplacer("/profil"); }, [ancienne, remplacer]);
  const segments = chemin.split("/").filter(Boolean);

  if (segments[0] === "boutique" && segments[1]) return <Suspense fallback={<Attente />}><PageOuverture id={segments[1]} /></Suspense>;
  switch (segments[0]) {
    case undefined: return <PageAccueil />;
    case "boutique": return <PageBoutique />;
    case "bibliotheque": return <PageBibliotheque />;
    case "comptoir": return <Suspense fallback={<Attente />}><PageComptoir /></Suspense>;
    case "mines": return <Suspense fallback={<Attente />}><PageMines /></Suspense>;
    case "reglages": return PageReglages
      ? <Suspense fallback={<Attente />}><PageReglages /></Suspense>
      : <Attente />;
    case "donjon": return <Suspense fallback={<Attente />}><PageDonjon /></Suspense>;
    case "expeditions": return <Suspense fallback={<Attente />}><PageExpeditions /></Suspense>;
    case "reliquaire": return <Suspense fallback={<Attente />}><PageReliquaire /></Suspense>;
    case "succes": return <Suspense fallback={<Attente />}><PageSucces onglet={segments[1]} page={segments[2]} /></Suspense>;
    case "missions": return <Suspense fallback={<Attente />}><PageMissions /></Suspense>;
    case "saison": return <Suspense fallback={<Attente />}><PageSaison /></Suspense>;
    case "profil": return <Suspense fallback={<Attente />}><PageProfil onglet={segments[1]} /></Suspense>;
    case "confidentialite": return <Suspense fallback={<Attente />}><PageConfidentialite /></Suspense>;
    default: return <Introuvable chemin={chemin} />;
  }
}

function Introuvable({ chemin }) {
  return (
    <main className="view introuvable" id="contenu">
      <section className="perdu">
        <p className="perdu-code" aria-hidden="true">404</p>
        <h1>Perdu dans la brume</h1>
        <p className="lede">
          Aucun sentier ne mène à <code>{chemin}</code>. La carte a peut-être
          changé, ou le brouillard a mangé la fin de l'adresse.
        </p>
        <div className="hero-actions">
          <Lien vers="/" className="btn" actif={false}>Revenir au camp</Lien>
          <Lien vers="/boutique" className="btn quiet" actif={false}>Voir la boutique</Lien>
        </div>
      </section>
    </main>
  );
}

/**
 * Coque du site. Le bandeau et la navigation restent en place d'une page à
 * l'autre : les modules sont des pages du même lieu, pas des applications
 * juxtaposées.
 */
function Coque() {
  const { chemin, remplacer } = useRoute();
  const jeu = useJeu();
  const premier = useRef(true);
  const zone = useRef(null);
  const tete = useRef(null);
  const nav = useRef(null);
  const burger = useRef(null);
  // Au doigt, la navigation n'est plus une barre d'onglets : sept sections n'y
  // tenaient plus. Elle se replie dans un menu, ouvert par le bouton en bas à
  // droite, là où tombe le pouce. Sur grand écran, rien ne change.
  const [menu, setMenu] = useState(false);
  useEffect(() => { setMenu(false); }, [chemin]);
  // Retour de la page de paiement de Stripe (src/boutique/RetourAchat.jsx).
  const [retourAchat, setRetourAchat] = useState(() => sessionRetour(window.location.search));
  // Le retour de Stripe se fait sur la boutique, d'où l'acheteur était parti :
  // l'adresse de retour d'un lien de paiement ne peut pas porter la route.
  const versBoutique = useRef(retourAchat !== null);
  useEffect(() => {
    if (!versBoutique.current) return;
    versBoutique.current = false;
    remplacer("/boutique");
  }, [remplacer]);
  const fermerRetourAchat = useCallback(() => setRetourAchat(null), []);
  useEffect(() => {
    if (!menu) return;
    nav.current?.querySelector("a.on, a")?.focus();
    const k = (e) => { if (e.key === "Escape") { setMenu(false); burger.current?.focus(); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [menu]);

  /* Hauteur du bandeau collant, pour ce qui se colle dessous (la barre de
     recherche de la bibliothèque). Elle change avec l'encoche, la connexion
     (le bouton de compte s'élargit) et l'orientation ; en paysage bas le
     bandeau n'est plus collant et la valeur retombe à zéro. */
  useEffect(() => {
    const el = tete.current;
    if (!el) return;
    const racineDoc = document.documentElement;
    const poser = () => {
      const collant = getComputedStyle(el).position === "sticky";
      racineDoc.style.setProperty("--tete-h", `${collant ? el.offsetHeight : 0}px`);
    };
    poser();
    const obs = typeof ResizeObserver === "function" ? new ResizeObserver(poser) : null;
    obs?.observe(el);
    window.addEventListener("resize", poser);
    return () => { obs?.disconnect(); window.removeEventListener("resize", poser); };
  }, []);
  const ici = racine(chemin);
  // La page où l'on est a déjà ses images à l'écran : rien à préparer.
  const approcher = (vers) => { if (vers !== ici) preparerPage(BASE, vers); };

  /**
   * Préchargement des deux pages lourdes, dès que le navigateur n'a plus rien
   * à faire.
   *
   * Le Comptoir et les Mines sont chargés à la demande : c'est juste pour qui
   * vient regarder sa bibliothèque, et pénible pour qui va aux Mines — le clic
   * déclenche le téléchargement du module, de sa feuille de style et, en
   * développement, sa compilation. Sur une machine modeste cela fait plusieurs
   * secondes d'attente, au moment précis où l'on a demandé quelque chose.
   *
   * On déplace donc ce travail là où il ne coûte rien : après le premier
   * rendu, pendant que le visiteur lit l'accueil. Le navigateur nous prévient
   * quand il est libre ; à défaut, on attend deux secondes, ce qui laisse
   * passer tout ce qui compte vraiment. Le clic, lui, ne trouve plus qu'un
   * module déjà en cache.
   */
  // Mesure d'audience : reprise si l'accord est encore valable, puis une
  // page vue à chaque changement d'adresse (sans effet tant qu'il n'y a pas
  // d'accord).
  useEffect(() => { demarrerMesure(); }, []);
  useEffect(() => { pageVue(chemin); }, [chemin]);

  useEffect(() => {
    let annule = false;
    const precharger = () => {
      if (annule) return;
      chargerComptoir();
      chargerMines();
      chargerDonjon();
      chargerExpeditions();
      chargerReliquaire();
      chargerSucces();
      chargerMissions();
      chargerProfil();
      chargerOuverture();
      // Puis les illustrations : le cœur décodé, le reste seulement téléchargé,
      // par vagues (voir src/lib/prechargement.js).
      prechargerImages(BASE, BOOSTERS.map((b) => b.sachet).filter(Boolean), { annule: () => annule });
    };
    const libre = typeof window.requestIdleCallback === "function";
    const id = libre
      ? window.requestIdleCallback(precharger, { timeout: 3000 })
      : window.setTimeout(precharger, 2000);
    return () => {
      annule = true;
      if (libre) window.cancelIdleCallback(id); else window.clearTimeout(id);
    };
  }, []);

  /* Sur un site en une seule page, le navigateur ne remet ni le défilement ni
     le focus au changement d'adresse : sans cela on arrive au Comptoir au
     milieu de la page et la tabulation reprend là où elle était. */
  useEffect(() => {
    if (premier.current) { premier.current = false; return; }
    window.scrollTo({ top: 0, behavior: "auto" });

    /* Le titre d'une page chargée à la demande n'existe pas encore quand
       l'adresse change : viser la zone entière faisait lire toute la page au
       lecteur d'écran. On réessaie sur quelques images, puis on se rabat sur
       la zone. */
    let restant = 8;
    let image = 0;
    const viser = () => {
      const h1 = zone.current?.querySelector("h1");
      const cible = h1 || (restant-- > 0 ? null : zone.current);
      if (!cible) { image = requestAnimationFrame(viser); return; }
      cible.setAttribute("tabindex", "-1");
      cible.focus({ preventScroll: true });
    };
    image = requestAnimationFrame(viser);
    return () => cancelAnimationFrame(image);
  }, [chemin]);

  const { bourse, gratuit, collecte, stockageKo, loupe,
    setLoupe, cfgImage, fichiers, succes, missions, saison, etat, reliquaireOuvert, mouvementReduit } = jeu;
  // Le chiffre compte au lieu de sauter, et attend les pièces des missions.
  const poAffichees = useBourseAffichee(bourse.po, mouvementReduit);
  // Le jour change à minuit ; une page restée ouverte le relit au rendu suivant.
  const conservateur = conservateurPresent(jourCourant());
  // Le Reliquaire n'entre dans la navigation qu'une fois ouvert (voir AnnonceReliquaire).
  // La saison n'entre dans la navigation que pendant ses dates.
  const pages = PAGES.filter((p) => (p.vers !== "/reliquaire" || reliquaireOuvert) && (p.vers !== "/saison" || saison.saison));

  /* Le retour d'une expédition attend : jamais par-dessus une ouverture de
     booster ni une descente du Donjon, tant qu'on est sur leur page
     (voir `joueurOccupe`). */
  const occupe = joueurOccupe(chemin, etat);

  return (
    <>
      <Brume />
      <a className="saut" href="#contenu">Aller au contenu</a>
      {/* L'étagère « sur un seul écran » d'app.css suit l'étagère, qui a
          déménagé de l'accueil vers la boutique. L'accueil est devenu une
          vitrine à quatre sections : elle défile, et le traitement pleine
          hauteur y écrasait les marges de tous les titres. */}
      <div className={`shell${chemin === "/" ? " plein" : ""}${chemin === "/mines" ? " mines-plein" : ""}`}>
        {/* Le bandeau et la barre d'onglets sont frères, pas imbriqués. Le
            bandeau porte un flou d'arrière-plan, et un `backdrop-filter`
            devient bloc conteneur de ses descendants en position fixe : la
            barre d'onglets, fixée en bas de l'écran au doigt, se retrouvait
            collée en haut du bandeau. Deux étages règlent la question et se
            lisent mieux : identité et bourse au-dessus, sections en dessous. */}
        <div className="tete" ref={tete}>
        <header className="masthead">
          {/* Sous 420 px, le titre entier était coupé en « La Brume de
              Thala… ». Il reste le nom accessible du lien ; l'écran n'en
              montre que le dernier mot. */}
          <Lien vers="/" className="brand" actif={false}>
            <b>
              <span className="brand-long">La Brume de Thalazur</span>
              <span className="brand-court" aria-hidden="true">Thalazur</span>
            </b>
          </Lien>

          <div className="masthead-droite">
            {stockageKo && (
              <span
                className="alerte"
                role="status"
                title="Le navigateur refuse d'écrire : quota dépassé ou navigation privée. La progression de cette session ne sera pas conservée."
              >
                Sauvegarde impossible
              </span>
            )}
            <span
              className={`bourse${gratuit ? " libre" : ""}`}
              title={`Gain passif de ${ECONOMIE.parHeure} PO par heure, plafonné à ${ECONOMIE.plafond}`}
            >
              <span className="bourse-veille" aria-hidden="true" />
              {gratuit ? "PO désactivées" : `${Math.floor(poAffichees)} PO`}
            </span>
            {/* Le son se règle au profil, avec les autres préférences : il
                prenait un bouton du bandeau, sur chaque page, pour un réglage
                qu'on touche une fois. */}
            <BoutonCompte />
          </div>
        </header>

          <nav className={`nav${menu ? " ouverte" : ""}`} id="nav-site" aria-label="Pages du site" ref={nav}>
            {pages.map((p) => (
              /* Le lien approché (survol, appui, focus) : les images de sa
                 page sont décodées avant le clic (src/lib/prechargement.js). */
              <Lien key={p.vers} vers={p.vers} actif={ici === p.vers}
                onPointerEnter={() => approcher(p.vers)}
                onPointerDown={() => approcher(p.vers)}
                onFocus={() => approcher(p.vers)}>
                <Icone nom={p.ico} className="nav-ico" />
                <span className="nav-nom">{p.nom}</span>
                <span className="nav-court" aria-hidden="true">{p.court}</span>
                {p.vers === "/bibliotheque" && collecte > 0 && (
                  <span className="count">{collecte}</span>
                )}
                {p.vers === "/missions" && missions.aReclamer > 0 && (
                  <span className="count pastille" title={`${missions.aReclamer} mission${missions.aReclamer > 1 ? "s" : ""} à réclamer`}>
                    {missions.aReclamer}
                  </span>
                )}
                {p.vers === "/saison" && saison.aReclamer > 0 && (
                  <span className="count pastille" title="Le calendrier du Solstice vous attend">
                    {saison.aReclamer}
                  </span>
                )}
                {p.vers === "/succes" && succes.aReclamer.length > 0 && (
                  <span className="count pastille" title={`${succes.aReclamer.length} succès à réclamer`}>
                    {succes.aReclamer.length}
                  </span>
                )}
                {/* Le nombre d'exemplaires en trop ne faisait que grossir :
                    un stock, pas une action. Le point ne s'allume plus que
                    les jours du Conservateur Royal. */}
                {p.vers === "/comptoir" && conservateur && (
                  <span className="point-nav" role="img" aria-label="le Conservateur Royal est là" />
                )}
              </Lien>
            ))}
          </nav>
          {menu && <div className="nav-voile" aria-hidden="true" onClick={() => setMenu(false)} />}
          <button type="button" ref={burger} className={`burger${menu ? " ouvert" : ""}`}
            aria-expanded={menu} aria-controls="nav-site" aria-label={menu ? "Fermer le menu" : "Ouvrir le menu"}
            onClick={() => setMenu((m) => !m)}>
            <Icone nom={menu ? "fermer" : "menu"} taille={24} />
            {!menu && succes.aReclamer.length + missions.aReclamer + (saison.aReclamer || 0) + (conservateur ? 1 : 0) > 0 && (
              <span className="burger-pastille" aria-hidden="true" />
            )}
          </button>
        </div>

        <div className="zone" ref={zone}>
          <LimiteErreur chemin={chemin} exporter={() => exporter(etat)}>
            <Route />
          </LimiteErreur>
          {/* Les pages tenues sur un seul écran n'ont pas de pied : la
              confidentialité y reste à un clic, depuis le profil et les
              réglages. */}
          {!PLEIN.has(racine(chemin)) && (
            <footer className="pied-legal">
              <Lien vers="/confidentialite" actif={false}>Confidentialité et mentions légales</Lien>
              {/* La vente ouverte : les conditions de vente, à un clic de partout. */}
              {RAYON_COLLECTIONS && (
                <>{" · "}<a href={`${import.meta.env.BASE_URL}conditions-de-vente.html`} target="_blank" rel="noopener">Conditions de vente</a></>
              )}
              {mesureDisponible && (
                <>{" · "}<button type="button" onClick={rouvrirBandeau}>Gérer les cookies</button></>
              )}
            </footer>
          )}
        </div>
      </div>

      {retourAchat && (
        <Suspense fallback={null}>
          <RetourAchat session={retourAchat} onFermer={fermerRetourAchat} />
        </Suspense>
      )}
      <RetourExpeditions occupe={occupe} />
      <AnnonceReliquaire occupe={occupe} />
      <BandeauCookies />
      <BandeauVersion />
      <ChoixPseudo />

      {loupe && (
        <Loupe c={loupe} cfgImage={cfgImage} fichiers={fichiers} onFermer={() => setLoupe(null)} />
      )}
    </>
  );
}

/**
 * Une partie de la bêta, remise à zéro au lancement, attend que le joueur ait
 * lu l'avis : la coque n'est pas montée d'ici là. L'avis n'est pas une
 * fenêtre posée sur le site qu'on pourrait retirer : il est le site.
 */
function Garde() {
  const { etat } = useJeu();
  if (avisEnAttente(etat)) {
    return (
      <>
        <Brume />
        <AvisLancement />
        <BandeauVersion />
      </>
    );
  }
  // Puis Azel, s'il a remis quelque chose à zéro (src/config/remises.js) :
  // même principe, l'écran est la page tant qu'il n'est pas validé.
  const remise = remiseEnAttente(etat);
  if (remise) {
    return (
      <>
        <AvisAzel remise={remise} />
        <BandeauVersion />
      </>
    );
  }
  return <Coque />;
}

export default function App() {
  return (
    <Routeur>
      <Jeu>
        <Compte>
          <EcouteAchats />
          <EcouteCommunaute />
          <Garde />
        </Compte>
      </Jeu>
    </Routeur>
  );
}
