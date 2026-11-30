import Donjon from "../donjon/Donjon.jsx";
import { useJeu } from "../jeu/Jeu.jsx";
import AvisMouvement from "../components/AvisMouvement.jsx";
import { Lien } from "../lib/routeur.jsx";

/**
 * Le Donjon. La page porte le module et lui passe le jeu : collection,
 * images, tentatives du jour et crédit du butin (voir src/jeu/donjon.js).
 *
 * À droite du titre, les tickets de l'infini (1.1.2) : combien en poche, et
 * le chemin de la boutique. Masqués pendant une descente, et en mode test,
 * où l'entrée est offerte.
 */
export default function PageDonjon() {
  const jeu = useJeu();
  const { ticketsInfini, entreeOfferte } = jeu;
  const enDescente = !!jeu.donjon?.partie;
  return (
    <main className="view large donjon" id="contenu">
      <div className="section-titre dj-titre">
        <h1>Le Donjon</h1>
        {!entreeOfferte && !enDescente && (
          <Lien vers="/boutique" actif={false} className={`dj-tickets${ticketsInfini ? "" : " sans-ticket"}`}
            aria-label={`${ticketsInfini} ticket${ticketsInfini > 1 ? "s" : ""} pour le donjon infini. Acheter des tickets à la boutique`}>
            <img src={`${import.meta.env.BASE_URL}boutique/ticket-donjon.webp`} alt="" />
            <span className="dj-tickets-n">{ticketsInfini}</span>
            <span className="dj-tickets-action">{ticketsInfini ? "Boutique" : "Acheter des tickets"}</span>
          </Lien>
        )}
      </div>
      <AvisMouvement quoi="les charges et les coups des combats" />
      <Donjon jeu={jeu} />
    </main>
  );
}
