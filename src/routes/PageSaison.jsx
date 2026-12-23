import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as Son from "../son/index.js";
import { useJeu } from "../jeu/Jeu.jsx";
import { useCompte } from "../jeu/Compte.jsx";
import { Lien } from "../lib/routeur.jsx";
import Icone from "../components/Icone.jsx";
import Carte from "../components/Carte.jsx";
import { formatDuree } from "../lib/economie.js";
import { DOS_PAR_ID } from "../config/dos.js";
import { COSMETIQUES } from "../config/saisons.js";
import { plusJours } from "../saison/regles.js";
import { replique } from "../saison/voix.js";
import { urlDos } from "../jeu/dos.js";
import { BOOSTERS } from "../extensions/index.js";
import { resoudreImage } from "../lib/images.js";
import "../styles/saison.css";

const BASE = import.meta.env.BASE_URL;
/**
 * L'adresse complète d'un fichier de public/, pour une variable CSS : un
 * `url()` relatif dans une variable se résout depuis la feuille de style
 * (assets/), pas depuis la page.
 */
const urlCss = (chemin) => `url("${new URL(`${BASE}${chemin}`, document.baseURI).href}")`;

/*
 * La page de la saison : la scène (ciel, éclipse), le calendrier des portes
 * posé dans son meuble, l'hôte et le défi du jour, puis la chasse en
 * bandeau. Refaite après la relecture du 01/12/2026
 * (claude/audit-saison-solstice.md) : chaque état de porte a son signe
 * (jour, à rattraper, manquée, à venir), une porte ouverte éclaire.
 * Règles : src/saison/regles.js ; conception : docs/conception/saison.md.
 */

/**
 * Un brin de sapin, de la base (0, 0) vers la pointe (L, 0) : une tige et
 * des aiguilles qui raccourcissent vers la pointe, inclinées vers l'avant.
 * Tout tient dans le dessin, rien n'est coupé.
 */
const L_BRIN = 42;
const AIGUILLES = Array.from({ length: 10 }, (_, i) => {
  const x = 3 + i * 4.1, l = 8.5 - i * 0.62;
  return `M${x} 0l${(l * 0.72).toFixed(2)} ${(-l * 0.62).toFixed(2)}M${x} 0l${(l * 0.72).toFixed(2)} ${(l * 0.62).toFixed(2)}`;
}).join("");
/** Le coin du meuble du Solstice (haut gauche ; les autres par symétrie, en CSS). */
function CoinHoux({ coin }) {
  return (
    <svg className={`ssn-coin ${coin}`} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <g transform="translate(15 11) rotate(-5)"><path className="tige" d={`M0 0H${L_BRIN}`} /><path className="brin" d={AIGUILLES} /></g>
      <g transform="translate(11 15) rotate(95)"><path className="tige" d={`M0 0H${L_BRIN}`} /><path className="brin" d={AIGUILLES} /></g>
      <path className="etoile" d="M33 25l1.1 4.4 4.4 1.1-4.4 1.1-1.1 4.4-1.1-4.4-4.4-1.1 4.4-1.1z" />
      <circle className="baie" cx="10.5" cy="9" r="4.4" /><circle className="baie" cx="18.5" cy="11.5" r="4" /><circle className="baie" cx="9.5" cy="17" r="4" />
      <circle className="reflet" cx="9.2" cy="7.6" r="1.2" /><circle className="reflet" cx="17.4" cy="10.2" r="1.1" /><circle className="reflet" cx="8.4" cy="15.7" r="1.1" />
    </svg>
  );
}

/** Le visuel de sachet montré dans une niche : celui de la première extension ouverte. */
const SACHET = BOOSTERS.find((b) => b.statut === "ouvert" && b.sachet)?.sachet || null;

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
  if (r.tickets) morceaux.push(`${r.tickets} ticket${r.tickets > 1 ? "s" : ""} de l'infini`);
  if (r.rainbow != null) morceaux.push(cartes[r.rainbow]?.nom ? `${cartes[r.rainbow].nom} rainbow` : "Carte promo rainbow");
  if (r.titre) morceaux.push(`Titre « ${r.titre} »`);
  return morceaux.join(" + ");
}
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
          {SACHET
            ? Array.from({ length: Math.min(3, r.sachets) }, (_, i) => <img key={i} className="ssn-sachet" src={SACHET} alt="" draggable="false" />)
            : Array.from({ length: Math.min(3, r.sachets) }, (_, i) => <Icone key={i} nom="boutique" taille={30} />)}
        </span>
      ) : (
        <span className="ssn-objet po sachets">
          {Array.from({ length: r.po >= 50 ? 3 : r.po >= 35 ? 2 : 1 }, (_, i) => <Icone key={i} nom="piece" taille={26} />)}
        </span>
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
  // Une porte ouvrable qui n'est pas celle du jour : une manquée qu'on peut
  // rattraper aujourd'hui. Elle ne se confond plus avec la porte du jour.
  const rattraper = p.ouvrable && !p.aujourdhui;
  const force = forceDe(p.recompense);
  const classe = `ssn-case ${etat}${p.aujourdhui ? " jour" : ""}${rattraper ? " rattraper" : ""}${neuve ? ` neuve f${force}` : ""}`;
  const face = (
    <>
      <span className="ssn-num">{p.k}</span>
      <span className="ssn-date">{date(p.jour)}</span>
      <span className="ssn-poignee" aria-hidden="true" />
      {rattraper && <span className="ssn-etiquette" aria-hidden="true">À rattraper</span>}
      {etat === "manquee" && <span className="ssn-etiquette" aria-hidden="true">Manquée</span>}
    </>
  );
  const quoi = p.ouverte ? `ouverte : ${libelle(p.recompense, cartes)}` : p.avenir ? "à venir" : p.ouvrable ? "à ouvrir" : "manquée, à rouvrir un autre jour";
  return (
    <div className={classe} style={{ gridArea: `p${p.k}` }}>
      {p.aujourdhui && p.ouvrable && (
        <span className="ssn-ruban" aria-hidden="true"><span className="long">Aujourd'hui</span><span className="court">Ce soir</span></span>
      )}
      <span className="ssn-niche" aria-hidden={!p.ouverte}>
        {p.ouverte && <span className="ssn-niche-num" aria-hidden="true">{p.k}</span>}
        {neuve && force >= 3 && <span className="ssn-rayons" aria-hidden="true" />}
        {neuve && ECLATS[force] > 0 && <Eclats n={ECLATS[force]} />}
        {p.ouverte && <Niche r={p.recompense} cartes={cartes} promo={promo} />}
      </span>
      {/* Toujours le même bouton, ouvrable ou non : un élément remplacé à
          l'ouverture ne pivoterait pas, il apparaîtrait déjà ouvert. */}
      <button type="button" className="ssn-battant" disabled={!p.ouvrable}
        onClick={p.ouvrable ? () => onOuvrir(p.k) : undefined}
        aria-label={p.ouvrable
          ? `Ouvrir la porte du ${date(p.jour)}${p.aujourdhui ? " (porte du jour)" : " (porte manquée)"}`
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

/** Le son d'un palier de la jauge, à la mesure de ce qu'il donne. */
const sonPalier = (r) => (r.titre ? "saison.porte.ensemble" : r.rainbow != null ? "saison.porte.carte" : "saison.porte.sachets");

/**
 * La chasse aux Kobolds, en bandeau sous le calendrier : la jauge commune en
 * un segment par palier (chacun rempli entre son seuil et le précédent : à
 * 247 sur 7 500, le premier est à moitié plein, la jauge linéaire n'en
 * montrait qu'un éclat), le prochain palier en clair, la part du joueur.
 * Un palier se réclame quand la jauge l'a franchi et que le joueur a dépensé
 * ses tickets de l'infini pendant l'événement.
 */
function Chasse({ c, cartes, onReclamer, connecte, portrait }) {
  const max = c.paliers[c.paliers.length - 1].n;
  const nombre = (n) => n.toLocaleString("fr-FR");
  const total = c.total || 0;
  const prochain = c.total == null ? null : c.paliers.find((p) => !p.atteint);
  return (
    <section className="ssn-chasse" aria-label={c.nom}>
      {portrait && <img className="ssn-chasse-portrait" src={portrait} alt="" draggable="false" loading="lazy" decoding="async" />}
      <div className="ssn-chasse-corps">
        <h2>{c.nom}</h2>
        <p className="ssn-chasse-total">
          <strong>{c.total == null ? "…" : nombre(c.total)}</strong> Kobolds du Solstice abattus
          {c.chasseurs ? ` par ${nombre(c.chasseurs)} chasseur${c.chasseurs > 1 ? "s" : ""}` : ""}
        </p>
        {/* La jauge pour les lecteurs d'écran ; les segments, eux, sont une liste. */}
        <div className="ssn-invisible" role="progressbar" aria-label="Jauge de la chasse" aria-valuemin={0} aria-valuemax={max}
          {...(c.total == null ? {} : { "aria-valuenow": total, "aria-valuetext": `${nombre(total)} Kobolds sur ${nombre(max)}` })} />
        <ol className="ssn-chasse-paliers">
          {c.paliers.map((p, i) => {
            const avant = i ? c.paliers[i - 1].n : 0;
            const part = Math.max(0, Math.min(1, (total - avant) / (p.n - avant)));
            return (
              <li key={p.n} className={`${p.atteint ? "atteint" : ""}${p.coffre ? " coffre" : ""}`}>
                <span className="ssn-chasse-seg" aria-hidden="true"><span style={{ transform: `scaleX(${part})` }} /></span>
                <span className="ssn-chasse-seuil">{nombre(p.n)}</span>
                <span className="ssn-chasse-quoi">
                  {p.coffre ? <><b>Coffre de Mendares</b><span>{libelle(p.recompense, cartes)}</span></> : libelle(p.recompense, cartes)}
                  {p.coffre && !p.atteint && <em>Mendares n'y croit pas.</em>}
                </span>
                {p.reclame ? <span className="ssn-chasse-fait"><Icone nom="coche" taille={16} />Réclamé</span>
                  : p.reclamable ? (
                    <button type="button" className="ssn-btn principal petit" onClick={() => onReclamer(p)}>
                      {p.coffre ? "Ouvrir" : "Réclamer"}
                    </button>
                  ) : null}
              </li>
            );
          })}
        </ol>
        <div className="ssn-chasse-pied">
          {prochain && (
            <span className="ssn-chasse-prochain">
              Encore <b>{nombre(prochain.n - total)}</b> Kobolds avant : {prochain.coffre ? "le Coffre de Mendares" : libelle(prochain.recompense, cartes)}.
            </span>
          )}
          <span className="ssn-chasse-moi">
            Vos Kobolds : <b>{nombre(c.kobolds)}</b> · Tickets de l'infini dépensés : <b>{Math.min(c.tickets, c.ticketsRequis)}&nbsp;/&nbsp;{c.ticketsRequis}</b>
          </span>
          <details className="ssn-aide">
            <summary aria-label="Comment participer à la chasse">?</summary>
            <p>
              {c.chasse ? "Au Donjon, un Kobold du Solstice peut se glisser parmi les adversaires (hors mimiques). " : "La chasse est close : les paliers atteints se réclament jusqu'au 31/12. "}
              {c.eligible ? "Vous avez droit aux paliers de la chasse."
                : `Dépensez ${c.ticketsRequis} tickets de l'infini pendant l'événement pour réclamer les paliers.`}
              {!connecte && " Connectez-vous pour que vos Kobolds comptent dans la jauge."}
            </p>
          </details>
        </div>
      </div>
    </section>
  );
}

/**
 * Le Coffre de Mendares : le dernier palier, ouvert en grand. Le coffre tombe,
 * tremble, son couvercle saute ; la lumière, les éclats, puis les boosters et
 * les tickets en jaillissent et se rangent.
 */
function Coffre({ r, onFermer, calme }) {
  const bouton = useRef(null);
  useEffect(() => {
    Son.activer();
    Son.jouer("saison.coffre.secousse");
    const t = setTimeout(() => Son.jouer("saison.coffre.ouverture"), calme ? 0 : 1100);
    const f = setTimeout(() => bouton.current?.focus(), calme ? 0 : 2600);
    const k = (e) => { if (e.key === "Escape") onFermer(); };
    window.addEventListener("keydown", k);
    return () => { clearTimeout(t); clearTimeout(f); window.removeEventListener("keydown", k); };
  }, [onFermer, calme]);
  const objets = [
    ...Array.from({ length: r.sachets || 0 }, (_, i) => ({ k: `b${i}`, booster: true })),
    ...Array.from({ length: r.tickets || 0 }, (_, i) => ({ k: `t${i}` })),
  ];
  return (
    <div className={`ssn-coffre-voile${calme ? " calme" : ""}`} role="dialog" aria-modal="true" aria-label="Coffre de Mendares">
      <div className="ssn-coffre-scene">
        <span className="ssn-coffre-rayons" aria-hidden="true" />
        <span className="ssn-coffre-faisceau" aria-hidden="true" />
        <svg className="ssn-coffre" viewBox="0 0 200 160" aria-hidden="true">
          <g className="ssn-coffre-corps">
            <rect x="22" y="70" width="156" height="78" rx="6" className="bois" />
            <rect x="22" y="70" width="156" height="78" rx="6" className="veines" />
            <rect x="22" y="96" width="156" height="9" className="fer" />
            <rect x="44" y="70" width="12" height="78" className="fer" />
            <rect x="144" y="70" width="12" height="78" className="fer" />
            <rect x="88" y="88" width="24" height="28" rx="3" className="laiton" />
            <circle cx="100" cy="99" r="3.2" className="trou" />
            <rect x="98.6" y="99" width="2.8" height="8" className="trou" />
          </g>
          <g className="ssn-coffre-couvercle">
            <path d="M22 72 V54 Q22 26 100 26 Q178 26 178 54 V72 Z" className="bois" />
            <path d="M22 72 V54 Q22 26 100 26 Q178 26 178 54 V72 Z" className="veines" />
            <path d="M44 72 V42 Q44 31 50 30 H56 V72 Z" className="fer" />
            <path d="M156 72 V42 Q156 31 150 30 H144 V72 Z" className="fer" />
            <rect x="20" y="66" width="160" height="8" rx="2" className="fer" />
            <rect x="92" y="62" width="16" height="16" rx="2" className="laiton" />
          </g>
        </svg>
        <span className="ssn-coffre-eclats" aria-hidden="true">
          {Array.from({ length: 28 }, (_, i) => (
            <i key={i} style={{ "--a": `${Math.round((360 / 28) * i + (i % 3) * 7)}deg`, "--r": `${120 + (i % 4) * 40}px`, "--d": `${(i % 5) * 60}ms` }} />
          ))}
        </span>
        <ul className="ssn-coffre-objets" aria-label="Contenu du coffre">
          {objets.map((o, i) => (
            <li key={o.k} style={{ "--i": i, "--n": objets.length }}>
              {o.booster ? <Icone nom="boutique" taille={34} /> : <img src={`${BASE}boutique/ticket-donjon.webp`} alt="" draggable="false" />}
            </li>
          ))}
        </ul>
      </div>
      <div className="ssn-coffre-texte">
        <h2>Le Coffre de Mendares</h2>
        <p>{libelle(r, {})}. Mendares n'y croyait pas : la chasse l'a fait mentir.</p>
        <button ref={bouton} type="button" className="ssn-btn principal" onClick={onFermer}>Merci, Mendares</button>
      </div>
    </div>
  );
}

function Paliers({ reussis, paliers, total, cartes }) {
  const max = paliers.length ? paliers[paliers.length - 1].n : total;
  return (
    <section className="ssn-paliers" aria-label="Défis réussis">
      <p className="ssn-reussis"><strong>{reussis}</strong> / {total} défis réussis</p>
      <div className="ssn-paliers-jauge" aria-hidden="true">
        <span style={{ transform: `scaleX(${Math.min(1, reussis / max)})` }} />
        {paliers.map((p) => <i key={p.n} className={p.atteint ? "atteint" : ""} style={{ left: `${(p.n / max) * 100}%` }} />)}
      </div>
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
      {saison.communaute && (
        <div className="ssn-essai-actions">
          <span className="ssn-essai-libelle">Chasse :</span>
          {[null, 600, 1600, 3100, 5100, 8000].map((n) => (
            <button key={n ?? "vraie"} type="button" className="btn quiet sm" aria-pressed={saison.jaugeSimulee === n}
              onClick={() => saison.simulerJauge(n)}>{n == null ? "Jauge réelle" : `Jauge à ${n.toLocaleString("fr-FR")}`}</button>
          ))}
          <button type="button" className="btn quiet sm" onClick={() => { for (let i = 0; i < 5; i++) saison.ajouterTicket(); }}>
            +5 tickets dépensés
          </button>
          <button type="button" className="btn quiet sm" onClick={() => saison.ajouterKobolds(25)}>+25 Kobolds</button>
        </div>
      )}
    </section>
  );
}

export default function PageSaison() {
  const { saison, mouvementReduit, cfgImage, fichiers } = useJeu();
  const compte = useCompte();
  const connecte = compte.statut === "connecte" && !!compte.utilisateur;
  const [neuve, setNeuve] = useState(null);
  // Le Coffre de Mendares, ouvert en grand quand on le réclame.
  const [coffre, setCoffre] = useState(null);
  const fermerCoffre = useCallback(() => setCoffre(null), []);
  useEffect(() => {
    if (neuve == null) return undefined;
    const t = setTimeout(() => setNeuve(null), 2600);
    return () => clearTimeout(t);
  }, [neuve]);

  const s = saison.saison;
  // Hors de l'écran, la neige, l'éclipse et la porte du jour s'arrêtent
  // (classe `repos`) : une animation continue use la batterie du téléphone.
  const scene = useRef(null);
  const calendrier = useRef(null);
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return undefined;
    const o = new IntersectionObserver((entrees) => {
      for (const e of entrees) e.target.classList.toggle("repos", !e.isIntersecting);
    });
    for (const el of [scene.current, calendrier.current]) if (el) o.observe(el);
    return () => o.disconnect();
  }, [s]);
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
  const { portes, defi, jour, reussis, paliers, defisFinis, cartes, avantMinuit, communaute } = saison;
  const reclamerPalier = (p) => {
    saison.reclamerPalier(p.n);
    if (p.coffre) { setCoffre(p.recompense); return; }
    Son.activer();
    Son.jouer(sonPalier(p.recompense), { rarete: "legendaire", rainbow: p.recompense.rainbow != null });
  };
  const manquees = portes.filter((p) => !p.ouverte && !p.avenir && !p.aujourdhui).length;
  const duJour = portes.find((p) => p.aujourdhui);
  const derniere = portes.find((p) => p.k === portes.length);
  // `nuit` tant que la dernière porte attend ; une fois ouverte, Mendares ne la réclame plus.
  // Après la dernière porte, pendant la prolongation des défis : la voix de
  // la grâce, sauf pour saluer un défi rempli.
  const humeur = defisFinis ? "grace" : jour === s.fin ? (derniere?.ouverte ? "nuitOuverte" : "nuit")
    : jour > s.fin && !defi?.atteint ? "grace"
    : defi?.reclame ? "defiFait" : defi?.atteint ? "defiPret" : "accueil";
  const aRattraper = portes.filter((p) => p.ouvrable && !p.aujourdhui).length;
  const allerPorte = () => {
    const b = document.querySelector(".ssn-case.jour .ssn-battant");
    if (!b) return;
    // Le focus d'abord : appelé après, il coupait le défilement doux là où
    // `preventScroll` n'existe pas (Chrome Android, Samsung Internet).
    b.focus({ preventScroll: true });
    b.scrollIntoView({ behavior: mouvementReduit ? "auto" : "smooth", block: "center" });
  };
  // Le portrait d'une carte promo, par le même chemin que les cartes (VITE_PORTRAITS_BASE, inventaire).
  const portrait = (k) => (cartes[k] ? resoudreImage(cartes[k], { ...cfgImage, extension: s.promo }, fichiers, { vignette: true }) : null);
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
      <header ref={scene} className="ssn-scene">
        {s.scene?.ciel && <span className="ssn-ciel" aria-hidden="true" style={{ "--ssn-ciel": urlCss(s.scene.ciel) }} />}
        <span className="ssn-neige" aria-hidden="true" />
        <div className="ssn-tete">
          <div>
            <h1 tabIndex={-1}>{s.nom}</h1>
            <p className="ssn-sous">Une porte chaque soir, du {date(s.debut)} au {date(s.fin)}. {s.finDefis && s.finDefis !== s.fin
              ? <>Défis et chasse aux Kobolds jusqu'au {date(s.finDefis)}, portes ouvrables jusqu'au {date(s.grace)}.</>
              : <>Tout s'ouvre jusqu'au {date(s.grace)}.</>}</p>
          </div>
          {s.scene?.eclipse && <span className="ssn-eclipse" aria-hidden="true" />}
          {duJour?.ouvrable && (
            <button type="button" className="ssn-aller" onClick={allerPorte}>Aller à la porte du {date(duJour.jour)}</button>
          )}
        </div>
      </header>

      {saison.essai && <EssaiSaison s={s} jour={jour} saison={saison} />}

      <div className="ssn-corps">
        <section ref={calendrier} className="ssn-calendrier" aria-label="Calendrier">
          {s.scene?.houx && ["hg", "hd", "bg", "bd"].map((c) => <CoinHoux key={c} coin={c} />)}
          <div className="ssn-grille" style={{ "--ssn-zones": zones(s.disposition.large), "--ssn-zones-etroit": zones(s.disposition.etroit) }}>
            {portes.map((p) => (
              <Porte key={p.k} p={p} cartes={cartes} promo={s.promo} neuve={neuve === p.k} onOuvrir={ouvrir} />
            ))}
          </div>
          <div className="ssn-legende">
            <p className="ssn-note" aria-live="polite">
              {duJour?.ouvrable && aRattraper > 0
                ? <>Aujourd'hui : la porte du <b>{date(duJour.jour)}</b> et <b>une</b> des {aRattraper > 1 ? `${aRattraper} portes manquées, au choix` : "portes manquées"}.</>
                : duJour?.ouvrable ? <>Aujourd'hui : la porte du <b>{date(duJour.jour)}</b>.</>
                  : aRattraper > 0 ? <>Vous pouvez encore rouvrir <b>une</b> porte manquée aujourd'hui.</>
                    : manquees > 0 ? `${manquees} porte${manquees > 1 ? "s" : ""} manquée${manquees > 1 ? "s" : ""} : une autre se rouvrira demain.`
                      : null}
            </p>
            <span><i className="l-jour" />Porte du jour</span>
            <span><i className="l-rattraper" />À rattraper</span>
            <span><i className="l-manquee" />Manquée</span>
          </div>
        </section>

        <aside className="ssn-cote">
          <div className={`ssn-hote${s.portrait ? "" : " sans-portrait"}`}>
            {s.portrait && <img className="ssn-hote-portrait" src={`${BASE}${s.portrait}`} alt="" draggable="false" loading="lazy" decoding="async" />}
            <p className="ssn-bulle"><b>{s.hote}</b><span>{replique(s.id, humeur, jour)}</span></p>
          </div>
          {defisFinis
            ? <p className="ssn-fin">Les défis sont finis. Les portes restent ouvrables jusqu'au {date(s.grace)}.</p>
            : <Defi d={defi} avantMinuit={avantMinuit} onReclamer={saison.reclamer} />}
          <Paliers reussis={reussis} paliers={paliers} total={s.defis.length} cartes={cartes} />
        </aside>
      </div>
      {communaute && (
        <Chasse c={communaute} cartes={cartes} connecte={connecte} onReclamer={reclamerPalier}
          portrait={s.communaute?.carte != null ? portrait(s.communaute.carte) : null} />
      )}
      {coffre && <Coffre r={coffre} onFermer={fermerCoffre} calme={mouvementReduit} />}
    </main>
  );
}
