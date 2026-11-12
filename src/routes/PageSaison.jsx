import { useEffect, useState } from "react";
import { useJeu } from "../jeu/Jeu.jsx";
import { Lien } from "../lib/routeur.jsx";
import Icone from "../components/Icone.jsx";
import { formatDuree } from "../lib/economie.js";
import { DOS_PAR_ID } from "../config/dos.js";
import { COSMETIQUES } from "../config/saisons.js";
import { replique } from "../saison/voix.js";
import "../styles/saison.css";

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
const icone = (r) => (r.cosmetique ? "succes" : r.carte != null ? "cartes" : r.sachets ? "boutique" : "piece");
/** Une porte sort de l'ordinaire : boosters, carte promo, ensemble. */
const marquante = (r) => !!(r.sachets || r.carte != null || r.cosmetique);
const date = (jour) => `${jour.slice(8, 10)}/${jour.slice(5, 7)}`;

function Porte({ p, cartes, neuve, onOuvrir }) {
  const etat = p.ouverte ? "ouverte" : p.ouvrable ? "ouvrable" : p.avenir ? "avenir" : "manquee";
  const texte = libelle(p.recompense, cartes);
  const contenu = (
    <>
      <span className="ssn-num">{p.k}</span>
      <span className="ssn-date">{date(p.jour)}</span>
      {p.ouverte ? (
        <span className="ssn-gain"><Icone nom={icone(p.recompense)} taille={18} /><span>{texte}</span></span>
      ) : (
        <span className="ssn-battant" aria-hidden="true"><Icone nom="porte" taille={22} /></span>
      )}
    </>
  );
  const classe = `ssn-porte ${etat}${marquante(p.recompense) ? " marquante" : ""}${p.aujourdhui ? " jour" : ""}${neuve ? " neuve" : ""}`;
  if (p.ouvrable) {
    return (
      <button type="button" className={classe} onClick={() => onOuvrir(p.k)}
        aria-label={`Ouvrir la porte du ${date(p.jour)}${p.aujourdhui ? "" : " (porte manquée)"}`}>
        {contenu}
      </button>
    );
  }
  const quoi = p.ouverte ? `ouverte : ${texte}` : p.avenir ? "à venir" : "manquée, à rouvrir un autre jour";
  return <div className={classe} aria-label={`Porte du ${date(p.jour)}, ${quoi}`}>{contenu}</div>;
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

export default function PageSaison() {
  const { saison, mouvementReduit } = useJeu();
  const [neuve, setNeuve] = useState(null);
  useEffect(() => {
    if (neuve == null) return undefined;
    const t = setTimeout(() => setNeuve(null), 900);
    return () => clearTimeout(t);
  }, [neuve]);

  const s = saison.saison;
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
  const humeur = defisFinis ? "grace" : jour >= s.nuit ? "nuit" : defi?.reclame ? "defiFait" : defi?.atteint ? "defiPret" : "accueil";
  const ouvrir = (k) => { saison.ouvrir(k); if (!mouvementReduit) setNeuve(k); };

  return (
    <main className={`view ssn-page${mouvementReduit ? " calme" : ""}`} id="contenu">
      <header className="ssn-tete">
        <h1 tabIndex={-1}>{s.nom}</h1>
        <p className="ssn-hote">
          <span className="ssn-nom">{s.hote}</span>
          <span className="ssn-bulle">{replique(s.id, humeur, jour)}</span>
        </p>
      </header>

      <div className="ssn-corps">
        <section className="ssn-calendrier" aria-label="Calendrier">
          <div className="ssn-grille">
            {portes.map((p) => (
              <Porte key={p.k} p={p} cartes={cartes} neuve={neuve === p.k} onOuvrir={ouvrir} />
            ))}
          </div>
          {manquees > 0 && (
            <p className="ssn-note" aria-live="polite">
              {rattrapages === Infinity
                ? "Cette nuit, toutes les portes manquées s'ouvrent."
                : rattrapages > 0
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
