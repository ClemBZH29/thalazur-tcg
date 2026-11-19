import { useEffect, useMemo, useRef, useState } from "react";
import * as Son from "../son/index.js";
import { useJeu } from "../jeu/Jeu.jsx";
import { Lien } from "../lib/routeur.jsx";
import Icone from "../components/Icone.jsx";
import Carte from "../components/Carte.jsx";
import { formatDuree } from "../lib/economie.js";
import { DOS_PAR_ID } from "../config/dos.js";
import { COSMETIQUES } from "../config/saisons.js";
import { plusJours } from "../saison/regles.js";
import { replique } from "../saison/voix.js";
import { urlDos } from "../jeu/dos.js";
import "../styles/saison.css";

const BASE = import.meta.env.BASE_URL;

/*
 * La page de la saison : le calendrier des portes, le défi du jour, les
 * paliers. Page de travail, fonctionnelle : la scène de l'hôte (Mendares
 * pour le Solstice Noir) viendra avec ses visuels, par Claude Design, comme
 * la table de Bodégué. Règles : src/saison/regles.js ; conception :
 * docs/conception/saison.md.
 */

const nombre = (n) => Math.floor(n).toLocaleString("fr-FR");
const MODES = {
  boutique: "/boutique", comptoir: "/comptoir", mines: "/mines",
  donjon: "/donjon", expeditions: "/expeditions", reliquaire: "/reliquaire",
};

/** Ce qu'une récompense donne, en peu de mots. */
function libelle(r, cartes) {
  const morceaux = [];
  if (r.po) morceaux.push(`${nombre(r.po)} PO`);
  if (r.sachets) morceaux.push(`${r.sachets} booster${r.sachets > 1 ? "s" : ""} au choix`);
  if (r.carte != null) morceaux.push(cartes[r.carte]?.nom ? `${cartes[r.carte].nom} (promo)` : "Carte promo");
  if (r.cosmetique) {
    const dos = DOS_PAR_ID[COSMETIQUES[r.cosmetique]?.dos];
    morceaux.push(dos ? dos.nom : "Ensemble cosmétique");
  }
  return morceaux.join(" + ");
}
/** Une porte sort de l'ordinaire : boosters, carte promo, ensemble. */
const marquante = (r) => !!(r.sachets || r.carte != null || r.cosmetique);

/**
 * La force d'une récompense, de 1 à 4 : elle règle l'éclat de l'ouverture
 * (lueur, éclats, rayons, secousse) et le son qui suit le grincement.
 */
const forceDe = (r) => (r.cosmetique ? 4 : r.carte != null ? 3 : r.sachets ? 2 : 1);
const SON_FORCE = { 1: "saison.porte.po", 2: "saison.porte.sachets", 3: "saison.porte.carte", 4: "saison.porte.ensemble" };
/** Combien d'éclats jaillissent, selon la force. */
const ECLATS = { 1: 0, 2: 6, 3: 10, 4: 18 };

/** Les éclats de l'ouverture, répartis en couronne autour de la récompense. */
function Eclats({ n }) {
  return (
    <span className="ssn-eclats" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <i key={i} style={{
          "--a": `${Math.round((360 / n) * i + (i % 2) * 11)}deg`,
          "--r": `${30 + (i % 3) * 9}cqmin`,
          "--d": `${(i % 4) * 40}ms`,
        }} />
      ))}
    </span>
  );
}
const date = (jour) => `${jour.slice(8, 10)}/${jour.slice(5, 7)}`;

/** La disposition en `grid-template-areas` : « 25 25 3 » devient « "p25 p25 p3" ». */
const zones = (lignes) => lignes.map((l) => `"${l.trim().split(/\s+/).map((k) => `p${k}`).join(" ")}"`).join(" ");

/** Une image qui s'efface si elle manque (dos pas encore livré). */
function Image({ src, className }) {
  const [ko, setKo] = useState(false);
  return ko ? null : <img src={src} alt="" className={className} draggable="false" onError={() => setKo(true)} />;
}

/**
 * Une carte de la bibliothèque, telle quelle, réduite à la taille de la
 * niche : elle se compose à sa taille de bibliothèque (textes, cadre,
 * illustration à leur place) puis se réduit d'un bloc, comme une image.
 * Composée directement à quelques dizaines de pixels, ses textes se
 * chevauchaient.
 */
function Reduite({ children }) {
  const boite = useRef(null);
  const carte = useRef(null);
  const [k, setK] = useState(0);
  useEffect(() => {
    const b = boite.current;
    const c = carte.current;
    if (!b || !c) return undefined;
    const mesurer = () => { if (c.offsetHeight) setK(b.clientHeight / c.offsetHeight); };
    mesurer();
    const o = new ResizeObserver(mesurer);
    o.observe(b);
    o.observe(c);
    return () => o.disconnect();
  }, []);
  return (
    <span ref={boite} className="ssn-reduite">
      <span ref={carte} className="ssn-reduite-carte" style={{ transform: `scale(${k})`, opacity: k ? 1 : 0 }}>
        {children}
      </span>
    </span>
  );
}

/** Ce qu'il y a derrière la porte : la récompense, en image plutôt qu'en phrase. */
function Niche({ r, cartes, promo }) {
  const { cfgImage, fichiers } = useJeu();
  const cfg = useMemo(() => ({ ...cfgImage, extension: promo }), [cfgImage, promo]);
  const dos = r.cosmetique && DOS_PAR_ID[COSMETIQUES[r.cosmetique]?.dos];
  return (
    <span className="ssn-tresor">
      {r.cosmetique ? (
        <span className="ssn-objet ensemble">
          {dos
            ? <span className="ssn-face ssn-dos"><Image src={`${BASE}${dos.fichier}`} /></span>
            : <Icone nom="succes" taille={34} />}
        </span>
      ) : r.carte != null ? (
        <span className="ssn-objet carte">
          {cartes[r.carte]
            ? <Reduite><Carte c={cartes[r.carte]} taille="petit" vivant={false} cfgImage={cfg} fichiers={fichiers} /></Reduite>
            : <img src={urlDos()} alt="" draggable="false" />}
        </span>
      ) : r.sachets ? (
        <span className="ssn-objet sachets">
          {Array.from({ length: Math.min(3, r.sachets) }, (_, i) => <Icone key={i} nom="boutique" taille={30} />)}
        </span>
      ) : (
        <span className="ssn-objet po"><Icone nom="piece" taille={26} /></span>
      )}
      <span className="ssn-quoi-niche">{libelle(r, cartes)}</span>
    </span>
  );
}

/**
 * Une case du calendrier : la niche, avec la récompense, derrière un battant
 * qui pivote sur sa charnière gauche. Fermée, la porte ne montre que son
 * numéro : on ne sait pas ce qu'elle cache.
 */
function Porte({ p, cartes, promo, neuve, onOuvrir }) {
  const etat = p.ouverte ? "ouverte" : p.ouvrable ? "ouvrable" : p.avenir ? "avenir" : "manquee";
  const force = forceDe(p.recompense);
  const classe = `ssn-case ${etat}${marquante(p.recompense) ? " marquante" : ""}${p.aujourdhui ? " jour" : ""}${neuve ? ` neuve f${force}` : ""}`;
  const face = (
    <>
      <span className="ssn-num">{p.k}</span>
      <span className="ssn-date">{date(p.jour)}</span>
      <span className="ssn-poignee" aria-hidden="true" />
    </>
  );
  const quoi = p.ouverte ? `ouverte : ${libelle(p.recompense, cartes)}` : p.avenir ? "à venir" : p.ouvrable ? "à ouvrir" : "manquée, à rouvrir un autre jour";
  return (
    <div className={classe} style={{ gridArea: `p${p.k}` }}>
      <span className="ssn-niche" aria-hidden={!p.ouverte}>
        {neuve && force >= 3 && <span className="ssn-rayons" aria-hidden="true" />}
        {neuve && ECLATS[force] > 0 && <Eclats n={ECLATS[force]} />}
        {p.ouverte && <Niche r={p.recompense} cartes={cartes} promo={promo} />}
      </span>
      {/* Toujours le même bouton, ouvrable ou non : un élément remplacé à
          l'ouverture ne pivoterait pas, il apparaîtrait déjà ouvert. */}
      <button type="button" className="ssn-battant" disabled={!p.ouvrable}
        onClick={p.ouvrable ? () => onOuvrir(p.k) : undefined}
        aria-label={p.ouvrable
          ? `Ouvrir la porte du ${date(p.jour)}${p.aujourdhui ? "" : " (porte manquée)"}`
          : `Porte du ${date(p.jour)}, ${quoi}`}>
        {face}
      </button>
    </div>
  );
}

function Defi({ d, avantMinuit, onReclamer }) {
  if (!d) return null;
  const etat = d.reclame ? "fait" : d.atteint ? "pret" : "en-cours";
  return (
    <article className={`ssn-defi ${etat}`}
      aria-label={`Défi du jour. ${d.quoi}. ${d.valeur} sur ${d.n}. ${d.recompense.po} PO.`}>
      <h2>Défi du jour</h2>
      <p className="ssn-quoi">{d.quoi}</p>
      <div className="ssn-prog">
        <div className="ssn-jauge" role="progressbar" aria-label="Progression du défi"
          aria-valuemin={0} aria-valuemax={d.n} aria-valuenow={d.valeur}>
          <span style={{ transform: `scaleX(${Math.min(1, d.valeur / d.n)})` }} />
        </div>
        <span className="ssn-compte">{nombre(d.valeur)} / {nombre(d.n)}</span>
      </div>
      <div className="ssn-defi-pied">
        <span className="ssn-po"><Icone nom="piece" taille={18} />{nombre(d.recompense.po)}</span>
        {d.reclame ? (
          <span className="ssn-fait"><Icone nom="coche" taille={18} />Réussi</span>
        ) : d.atteint ? (
          <button type="button" className="ssn-btn principal" onClick={onReclamer}>Réclamer</button>
        ) : (
          <Lien vers={MODES[d.mode] || "/boutique"} className="ssn-btn" actif={false}>Y aller</Lien>
        )}
      </div>
      {!d.reclame && (
        <p className="ssn-echeance"><Icone nom="horloge" taille={15} />{formatDuree(avantMinuit)}</p>
      )}
    </article>
  );
}

function Paliers({ reussis, paliers, total, cartes }) {
  return (
    <section className="ssn-paliers" aria-label="Défis réussis">
      <p className="ssn-reussis"><strong>{reussis}</strong> / {total} défis réussis</p>
      <ol>
        {paliers.map((p) => (
          <li key={p.n} className={p.atteint ? "atteint" : ""}>
            <span className="ssn-seuil">{p.n}</span>
            <span>{libelle(p.recompense, cartes)}</span>
            {p.atteint && <Icone nom="coche" taille={16} />}
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * Version d'essai : le jour simulé, la remise à zéro du calendrier, l'essai
 * du dos de la saison. Le calendrier d'essai vit à part de la partie et ses
 * récompenses ne sont versées nulle part (src/jeu/Jeu.jsx).
 */
function EssaiSaison({ s, jour, saison }) {
  const [confirmer, setConfirmer] = useState(false);
  const aller = (j) => { if (j >= s.debut && j <= s.grace) saison.changerJour(j); };
  const ensemble = s.portes.some((r) => r.cosmetique);
  return (
    <section className="ssn-essai" aria-label="Version d'essai">
      <p><b>Version d'essai</b> · jour simulé : {date(jour)}. Le calendrier d'essai n'est pas votre partie : les cartes promo gagnées se voient dans la bibliothèque et au Donjon, sur cet appareil seulement ; PO et boosters ne sont pas versés. L'ensemble du Solstice se choisit au profil, comme s'il était gagné.</p>
      <div className="ssn-essai-actions">
        <button type="button" className="btn quiet sm" disabled={jour <= s.debut} onClick={() => aller(plusJours(jour, -1))}>Jour précédent</button>
        <button type="button" className="btn quiet sm" disabled={jour >= s.grace} onClick={() => aller(plusJours(jour, 1))}>Jour suivant</button>
        <button type="button" className="btn quiet sm" onClick={() => aller(s.debut)}>{date(s.debut)}</button>
        <button type="button" className="btn quiet sm" onClick={() => aller(s.fin)}>{date(s.fin)}</button>
        {confirmer ? (
          <>
            <button type="button" className="btn quiet sm" onClick={() => { saison.essai.reinitialiser(); setConfirmer(false); }}>Oui, tout refermer</button>
            <button type="button" className="btn quiet sm" onClick={() => setConfirmer(false)}>Annuler</button>
          </>
        ) : (
          <button type="button" className="btn quiet sm" onClick={() => setConfirmer(true)}>Réinitialiser le calendrier</button>
        )}
        {ensemble && <Lien vers="/profil/dos" className="btn quiet sm" actif={false}>Dos, bordure et typographie du Solstice</Lien>}
      </div>
    </section>
  );
}

export default function PageSaison() {
  const { saison, mouvementReduit } = useJeu();
  const [neuve, setNeuve] = useState(null);
  useEffect(() => {
    if (neuve == null) return undefined;
    const t = setTimeout(() => setNeuve(null), 2600);
    return () => clearTimeout(t);
  }, [neuve]);

  const s = saison.saison;
  // Le thème de la saison accompagne la page. Le contexte audio demande un
  // geste : on l'essaie à l'arrivée (le clic de navigation en est un), puis au
  // premier clic ou touche sur la page.
  const theme = s?.musique || null;
  useEffect(() => {
    if (!theme) return undefined;
    const geste = () => Son.activer();
    Son.musique("carte", { theme });
    Son.activer();
    document.addEventListener("pointerdown", geste, true);
    document.addEventListener("keydown", geste, true);
    return () => {
      document.removeEventListener("pointerdown", geste, true);
      document.removeEventListener("keydown", geste, true);
      Son.musique(null);
    };
  }, [theme]);

  if (!s) {
    return (
      <main className="view ssn-page vide" id="contenu">
        <h1>Saison</h1>
        <p className="muted">Aucune saison en cours. La prochaine s'annoncera ici.</p>
      </main>
    );
  }
  const { portes, defi, jour, reussis, paliers, rattrapages, defisFinis, cartes, avantMinuit } = saison;
  const manquees = portes.filter((p) => !p.ouverte && !p.avenir && !p.aujourdhui).length;
  const humeur = defisFinis ? "grace" : jour === s.fin ? "nuit" : defi?.reclame ? "defiFait" : defi?.atteint ? "defiPret" : "accueil";
  // Le grincement au geste, puis, quand le battant s'est écarté, le son de
  // ce qu'il y avait derrière.
  const ouvrir = (k) => {
    const r = portes.find((p) => p.k === k)?.recompense || {};
    const f = forceDe(r);
    Son.activer();
    Son.jouer("saison.porte.grincement");
    const tier = r.carte != null ? cartes[r.carte]?.tier : null;
    setTimeout(() => Son.jouer(SON_FORCE[f], { rarete: tier ? Son.rareteDe(tier) : "commune" }), 620);
    saison.ouvrir(k);
    if (!mouvementReduit) setNeuve(k);
  };

  return (
    <main className={`view ssn-page${mouvementReduit ? " calme" : ""}`} id="contenu">
      <header className="ssn-tete">
        <h1 tabIndex={-1}>{s.nom}</h1>
        <p className="ssn-hote">
          <span className="ssn-nom">{s.hote}</span>
          <span className="ssn-bulle">{replique(s.id, humeur, jour)}</span>
        </p>
      </header>

      {saison.essai && <EssaiSaison s={s} jour={jour} saison={saison} />}

      <div className="ssn-corps">
        <section className="ssn-calendrier" aria-label="Calendrier">
          <div className="ssn-grille" style={{ "--ssn-zones": zones(s.disposition.large), "--ssn-zones-etroit": zones(s.disposition.etroit) }}>
            {portes.map((p) => (
              <Porte key={p.k} p={p} cartes={cartes} promo={s.promo} neuve={neuve === p.k} onOuvrir={ouvrir} />
            ))}
          </div>
          {manquees > 0 && (
            <p className="ssn-note" aria-live="polite">
              {rattrapages > 0
                  ? `${manquees} porte${manquees > 1 ? "s" : ""} manquée${manquees > 1 ? "s" : ""} : une se rouvre aujourd'hui.`
                  : `${manquees} porte${manquees > 1 ? "s" : ""} manquée${manquees > 1 ? "s" : ""} : une autre se rouvrira demain.`}
            </p>
          )}
        </section>

        <aside className="ssn-cote">
          {defisFinis
            ? <p className="ssn-fin">Les défis sont finis. Les portes restent ouvrables jusqu'au {date(s.grace)}.</p>
            : <Defi d={defi} avantMinuit={avantMinuit} onReclamer={saison.reclamer} />}
          <Paliers reussis={reussis} paliers={paliers} total={s.defis.length} cartes={cartes} />
        </aside>
      </div>
    </main>
  );
}
