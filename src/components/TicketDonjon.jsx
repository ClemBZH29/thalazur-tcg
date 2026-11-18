import { useJeu } from "../jeu/Jeu.jsx";
import { PRIX_TICKET, TICKETS_MAX } from "../jeu/donjon.js";
import { Lien } from "../lib/routeur.jsx";

/**
 * Le comptoir des tickets du donjon infini, sous la caisse de la boutique
 * (1.1.2). L'infini ne se paie plus à l'entrée du Donjon : on y descend avec
 * un ticket, acheté ici en PO. Un seul prix, une réserve bornée.
 */
export default function TicketDonjon() {
  const { bourse, ticketsInfini, entreeOfferte, acheterTicketsDonjon } = useJeu();
  if (entreeOfferte) return null;
  const plein = ticketsInfini >= TICKETS_MAX;
  const achat = (n) => {
    const possible = !plein && ticketsInfini + n <= TICKETS_MAX && bourse.po >= PRIX_TICKET * n;
    return (
      <button type="button" className="btn sm" disabled={!possible} onClick={() => acheterTicketsDonjon(n)}>
        {n === 1 ? "1 ticket" : `${n} tickets`} · {PRIX_TICKET * n} PO
      </button>
    );
  };
  return (
    <section className="ticket-donjon" aria-label="Tickets du donjon infini">
      <div className="ticket-texte">
        <b>Ticket du donjon infini</b>
        <span>
          Une descente sans fin.{" "}
          {ticketsInfini > 0
            ? <>Vous en avez <b>{ticketsInfini}</b>{plein ? ` (réserve pleine, ${TICKETS_MAX} au plus)` : ""}. <Lien vers="/donjon" actif={false}>Au Donjon</Lien></>
            : "Vous n'en avez aucun."}
        </span>
      </div>
      <div className="ticket-achats">
        {achat(1)}
        {achat(5)}
      </div>
    </section>
  );
}
