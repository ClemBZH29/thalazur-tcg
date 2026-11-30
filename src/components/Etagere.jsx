import { Suspense, lazy, useEffect, useState } from "react";
import { BOOSTERS } from "../extensions/index.js";
import { ECONOMIE, SLOTS } from "../config/tiers.js";
import { useJeu } from "../jeu/Jeu.jsx";
import { Lien } from "../lib/routeur.jsx";
import AvisMouvement from "./AvisMouvement.jsx";
import Caisse from "./Caisse.jsx";
import TicketDonjon from "./TicketDonjon.jsx";
import { RAYON_COLLECTIONS } from "../jeu/achats.js";
import { COLLECTIONS } from "../config/boutique.js";
import "../styles/boutique-rayons.css";

/* Le second rayon, en euros. Son code ne se charge que s'il se montre : vente
   ouverte, ou développement (src/jeu/achats.js). */
const RayonCollections = RAYON_COLLECTIONS ? lazy(() => import("../boutique/RayonCollections.jsx")) : null;

/**
 * Le sommaire de la page à deux rayons : deux puces qui y mènent. Des
 * raccourcis, pas des onglets : les deux rayons restent sur la même page.
 * (Des boutons et non des ancres : le fragment de l'adresse est la route.)
 */
function Sommaire({ rayons }) {
  const [visible, setVisible] = useState(rayons[0].id);
  useEffect(() => {
    if (typeof IntersectionObserver !== "function") return undefined;
    const obs = new IntersectionObserver((vus) => {
      for (const v of vus) if (v.isIntersecting) setVisible(v.target.id);
    }, { rootMargin: "-40% 0px -55% 0px" });
    for (const r of rayons) { const el = document.getElementById(r.id); if (el) obs.observe(el); }
    return () => obs.disconnect();
  }, [rayons]);
  const aller = (id) => {
    const doux = document.documentElement.dataset.mouvement !== "reduit";
    document.getElementById(id)?.scrollIntoView({ behavior: doux ? "smooth" : "auto", block: "start" });
  };
  return (
    <nav className="rayons" aria-label="Rayons de la boutique">
      {rayons.map((r) => (
        <button key={r.id} type="button" className={`rayon-puce${r.euro ? " euro" : ""}${visible === r.id ? " actif" : ""}`}
          aria-current={visible === r.id ? "true" : undefined} onClick={() => aller(r.id)}>
          {r.nom} <span className="rayon-compte">{r.n}</span>
        </button>
      ))}
    </nav>
  );
}

function Booster({ b, ouverts, achetable, gratuit, reste, offerts, serre }) {
  const pret = b.statut === "ouvert";
  // Une ouverture laissée en plan appartient à une extension précise : elle se
  // signale sur sa vignette plutôt que dans un bandeau qui pousse toute la page.
  const enCours = pret && reste > 0;
  const actif = pret && (enCours || gratuit || achetable || offerts > 0);

  const vignette = (
    <div className="vignette-booster">
      {enCours && (
        <span className="pastille-reprise">
          {reste} carte{reste > 1 ? "s" : ""} à révéler
        </span>
      )}
      {b.sachet ? (
        <img src={b.sachet} alt="" draggable="false" />
      ) : (
        <span
          className="cachet"
          style={{ background: `radial-gradient(circle at 38% 30%, color-mix(in srgb, ${b.cire} 72%, white), ${b.cire} 58%, color-mix(in srgb, ${b.cire} 55%, black))` }}
        >
          {b.sceau}
        </span>
      )}
    </div>
  );
  const prix = enCours ? (
    <span className="prix reprendre">Reprendre l'ouverture</span>
  ) : pret ? (
    <span className="prix">
      {gratuit ? "Disponible"
        : offerts > 0 ? `${offerts} booster${offerts > 1 ? "s" : ""} offert${offerts > 1 ? "s" : ""}`
          : `${ECONOMIE.prix} PO`}
    </span>
  ) : (
    <span className="etat attente">Bientôt</span>
  );
  const nbOuverts = pret && ouverts > 0
    ? <span className="ouverts">{ouverts} ouvert{ouverts > 1 ? "s" : ""}</span> : null;

  // Avec deux rayons (`serre`), le booster prend la case : une seule ligne
  // dessous porte le nom, les boosters ouverts et le prix. Le résumé de
  // l'extension se lit sur sa propre page.
  const contenu = serre ? (
    <>
      {vignette}
      <div className="booster-pied">
        <div>
          <h3>{b.titre}</h3>
          {nbOuverts}
        </div>
        {prix}
      </div>
    </>
  ) : (
    <>
      {vignette}

      <div className="ligne-etat">
        {prix}
        {nbOuverts}
      </div>

      <h3>{b.titre}</h3>
      <p className="booster-resume">{b.resume}</p>

      {/* Le délai avant le prochain booster est dans la caisse, sous l'étagère. */}
    </>
  );

  const classe = `booster-carte${pret ? "" : " verrou"}${pret && !actif ? " trop-cher" : ""}${enCours ? " en-cours" : ""}`;
  // La lueur derrière le sachet prend la teinte de l'extension.
  const style = serre && b.cire ? { "--accent": b.cire } : undefined;

  // Une extension ouvrable est un lien : elle a une adresse, on peut la
  // partager et l'ouvrir dans un onglet. Une extension à venir n'est rien
  // d'autre qu'un cadre, et n'a donc rien à annoncer au clavier.
  if (!actif) {
    return (
      <div className={classe} style={style} aria-label={pret ? `${b.titre}, pas encore abordable` : `${b.titre}, bientôt disponible`}>
        {contenu}
      </div>
    );
  }
  return (
    <Lien
      vers={`/boutique/${b.id}`}
      className={classe}
      style={style}
      actif={false}
      aria-label={enCours
        ? `Reprendre l'ouverture de ${b.titre}, ${reste} carte${reste > 1 ? "s" : ""} à révéler`
        : `Ouvrir un booster ${b.titre}`}
    >
      {contenu}
    </Lien>
  );
}

export default function Etagere() {
  const { etat, bourse, gratuit, paliersVides, collections } = useJeu();
  const achetable = bourse.po >= ECONOMIE.prix;
  const enCours = etat.enCours;
  // Une extension promo (Saison) ne se vend pas en booster.
  const enRayon = BOOSTERS.filter((b) => b.statut !== "promo");
  const aVendre = Object.keys(COLLECTIONS).filter((cle) => !collections.includes(cle)).length;

  const rayons = [
    { id: "rayon-boosters", nom: "Boosters", n: enRayon.length },
    { id: "rayon-objets", nom: "Objets", n: 1 },
    ...(RAYON_COLLECTIONS ? [{ id: "rayon-collections", nom: "Collections", n: aVendre, euro: true }] : []),
  ];

  return (
    <main className="view boutique-rayons" id="contenu">
      <div className="section-titre">
        <h1>Boutique</h1>
        <Sommaire rayons={rayons} />
      </div>

      {paliersVides.length > 0 && (
        <p className="avis-roster" role="status">
          <b>Roster incomplet.</b> Aucune carte au palier{" "}
          {paliersVides.map((t) => t.nom.toLowerCase()).join(", ")} : les
          emplacements qui l'exigent se replient sur le palier voisin, ce qui
          appauvrit fortement les boosters.{" "}
          {paliersVides.some((t) => t.id === "commun") && (
            <>Les {SLOTS.filter((s) => s.commun).length} premiers emplacements
            sont des communs garantis — sans commun dans le roster, ils sortent
            en peu commun. </>
          )}
          Complétez la colonne D du roster, ou corrigez les paliers dans les
          réglages.
        </p>
      )}

      <AvisMouvement quoi="la déchirure du booster et la révélation des cartes" />

      {/* La caisse, sous le titre : elle sert aux deux rayons payés en PO. */}
      <Caisse />

      <section className="rayon" id="rayon-boosters" aria-labelledby="titre-boosters">
        <div className="titre-rayon"><h2 id="titre-boosters">Boosters</h2></div>
        <div className="etagere">
          {enRayon.map((b) => (
            <Booster
              key={b.id} b={b} serre
              ouverts={etat.boosters[b.id] || 0}
              reste={
                enCours && enCours.boosterId === b.id
                  ? enCours.tirage.cards.length - enCours.index
                  : 0
              }
              achetable={achetable} gratuit={gratuit}
              // Les sachets de l'extension, plus les sachets au choix.
              offerts={(etat.sachets?.[b.id] || 0) + (etat.sachets?.["*"] || 0)}
            />
          ))}
        </div>
      </section>

      {/* Les objets, en PO : le ticket du donjon infini, plus tard ceux des saisons. */}
      <section className="rayon" id="rayon-objets" aria-labelledby="titre-objets">
        <div className="titre-rayon"><h2 id="titre-objets">Objets</h2></div>
        <div className="etagere objets">
          <TicketDonjon />
          <div className="objet-attente">
            <div><b>Objets de saison</b>Les prochains événements apporteront ici leurs objets.</div>
          </div>
        </div>
      </section>

      {RayonCollections && <Suspense fallback={null}><RayonCollections /></Suspense>}
    </main>
  );
}
