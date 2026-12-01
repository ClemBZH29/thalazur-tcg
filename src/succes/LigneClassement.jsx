import Artwork from "../components/Artwork.jsx";
import { BORDURES, estBordure, estTypo } from "../config/bordures.js";
import { carteDuCatalogue } from "./regles.js";
import { lazy, Suspense } from "react";

// Le médaillon de l'équipe du record (1.1.2) se charge à la demande : il
// tire les rôles du Donjon, que le paquet d'entrée n'a pas à porter.
const SignetRecord = lazy(() => import("./SignetRecord.jsx"));
import "../styles/bordures.css";

const BASE = import.meta.env.BASE_URL;
const COINS = ["hg", "hd", "bg", "bd"];

/**
 * Une ligne du classement : le rang, le joueur (pseudo, titre, distinctions),
 * puis un chiffre par colonne. La carte préférée du joueur passe en bannière
 * derrière son nom.
 *
 * `bordure` et `typo` (clés de src/config/bordures.js) posent la bordure et la
 * typographie d'une collection. `mini` réduit la ligne à trois colonnes, pour
 * les aperçus de la boutique. Une clé inconnue est ignorée : la ligne reste
 * une ligne ordinaire.
 */
export default function LigneClassement({
  l, rang, colonnes, colonne = null, moi = false, badges = [], catalogue, bordure = null, typo = null, mini = false,
}) {
  const fiche = l.carte ? carteDuCatalogue(catalogue, l.carte.ext, l.carte.id) : null;
  const b = estBordure(bordure) ? BORDURES[bordure] : null;
  const classes = [
    "cl-ligne", mini && "mini", moi && "moi", rang === 1 && "premier", fiche && "illustree",
    b && `bord-${bordure}`, estTypo(typo) && `typo-${typo}`,
  ].filter(Boolean).join(" ");
  // Les images sont posées en style sur chaque élément, pas par une variable
  // lue dans la feuille : une adresse relative s'y résoudrait par rapport au
  // fichier CSS (`assets/`), et non par rapport à la page.
  const image = (chemin) => ({ backgroundImage: `url(${BASE}${chemin})` });
  return (
    <div role="row" className={classes}>
      {fiche && <Artwork carte={fiche} ext={l.carte.ext} rainbow={l.carte.rainbow} className="cl-art"
        cadre={typeof l.carte.x === "number" ? l.carte : null} />}
      {b?.fond && <span className="bord-fond" style={image(b.fond)} aria-hidden="true" />}
      {b && COINS.map((c) => <span key={c} className={`orn ${c}`} style={image(b.coin)} aria-hidden="true" />)}
      <span role="cell" className="cl-rang">{rang}</span>
      <span role="cell" className="cl-joueur">
        <span className="joueur">{l.pseudo}</span>
        {l.titre && <span className="joueur-titre">{l.titre}</span>}
        {badges.map((d) => <span key={d} className="joueur-primaute">★ {d}</span>)}
      </span>
      {colonnes.map((c) => (
        <span key={c.id} role="cell" className={`cl-nb${c.id === colonne ? " actif" : ""}${c.id === "etage" ? " cl-etage" : ""}`}>
          {c.txt(c.val(l))}
          {/* L'équipe du record, derrière un signet (1.1.2). */}
          {c.id === "etage" && l.equipe && !mini && (
            <Suspense fallback={null}><SignetRecord equipe={l.equipe} pseudo={l.pseudo} catalogue={catalogue} /></Suspense>
          )}
        </span>
      ))}
    </div>
  );
}
