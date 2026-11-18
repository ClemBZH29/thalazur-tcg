import { useJeu } from "../jeu/Jeu.jsx";
import { OFFRES_TICKETS, TICKETS_MAX, offrePossible } from "../jeu/donjon.js";
import { Lien } from "../lib/routeur.jsx";

/**
 * Le ticket du donjon infini, article de l'étagère de la boutique (1.1.2).
 *
 * L'infini ne se paie plus à l'entrée du Donjon : on y descend avec un ticket,
 * acheté ici en PO, à l'unité ou par lot de dix (un dixième de moins). Le
 * visuel est un ticket doré dessiné en SVG, traversé d'un reflet ; une image
 * peinte peut le remplacer (`IMAGE`), au même emplacement.
 */
const IMAGE = "boutique/ticket-donjon.webp"; // null : le ticket dessiné en SVG

/** Le ticket doré : bords échancrés, perforation, emblème de l'escalier sans fin. */
function TicketDore() {
  // Les identifiants SVG doivent être uniques dans la page : un seul ticket y est dessiné.
  return (
    <svg className="ticket-dore" viewBox="0 0 220 132" aria-hidden="true">
      <defs>
        <linearGradient id="td-or" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff2c4" />
          <stop offset=".28" stopColor="#f0c25a" />
          <stop offset=".55" stopColor="#c98a24" />
          <stop offset=".8" stopColor="#f3cf6e" />
          <stop offset="1" stopColor="#9a6418" />
        </linearGradient>
        <linearGradient id="td-filet" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#7a4a10" />
          <stop offset=".5" stopColor="#b8801f" />
          <stop offset="1" stopColor="#7a4a10" />
        </linearGradient>
        <linearGradient id="td-reflet" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset=".5" stopColor="#fff" stopOpacity=".75" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        {/* La silhouette du ticket : un rectangle aux coins arrondis, échancré
            à mi-hauteur de chaque côté et aux deux bouts de la perforation. */}
        <clipPath id="td-forme">
          <path d="M14 6h150a8 8 0 0 0 16 0h26a8 8 0 0 1 8 8v42a10 10 0 0 0 0 20v42a8 8 0 0 1-8 8h-26a8 8 0 0 0-16 0H14a8 8 0 0 1-8-8V76a10 10 0 0 0 0-20V14a8 8 0 0 1 8-8z" />
        </clipPath>
      </defs>
      <g clipPath="url(#td-forme)">
        <rect width="220" height="132" fill="url(#td-or)" />
        {/* Guillochis : de fines ondes gravées sur tout le ticket. */}
        {Array.from({ length: 9 }, (_, i) => (
          <path key={i} d={`M0 ${14 + i * 13} q27 -7 55 0 t55 0 t55 0 t55 0`} fill="none" stroke="#8a5a14" strokeOpacity=".18" strokeWidth="1" />
        ))}
        <rect x="14" y="14" width="192" height="104" rx="5" fill="none" stroke="url(#td-filet)" strokeWidth="2" />
        <rect x="19" y="19" width="182" height="94" rx="3" fill="none" stroke="#7a4a10" strokeOpacity=".45" strokeWidth="1" />
        {/* La perforation, entre le talon et le corps du ticket. */}
        <line x1="172" y1="16" x2="172" y2="116" stroke="#6b400c" strokeOpacity=".6" strokeWidth="2" strokeDasharray="3 5" />
        {/* L'emblème : un escalier qui s'enfonce dans un cercle, l'infini dessous. */}
        <g transform="translate(92 62)" fill="none" stroke="#5c3608" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <circle r="34" strokeOpacity=".55" strokeWidth="2" />
          <circle r="28" strokeOpacity=".9" />
          <path d="M-18 -12h10v8h8v8h8v8h10" />
          <path d="M-14 22c-6 0-9-4-9-7s3-7 9-7c8 0 12 14 20 14 6 0 9-4 9-7s-3-7-9-7c-8 0-12 14-20 14" strokeWidth="2.4" transform="translate(0 6) scale(.62)" />
        </g>
        {/* Talon : trois étoiles gravées. */}
        <g fill="#6b400c" fillOpacity=".7">
          {[40, 66, 92].map((y) => <path key={y} d={`M192 ${y - 7}l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7z`} />)}
        </g>
        {/* Le reflet, qui traverse le ticket de temps en temps. */}
        <rect className="ticket-reflet" x="-90" y="-20" width="60" height="172" fill="url(#td-reflet)" transform="rotate(18)" />
      </g>
    </svg>
  );
}

export default function TicketDonjon() {
  const { etat, ticketsInfini, entreeOfferte, acheterTicketsDonjon } = useJeu();
  if (entreeOfferte) return null;
  const plein = ticketsInfini >= TICKETS_MAX;

  return (
    <article className="booster-carte ticket-carte" aria-labelledby="ticket-nom">
      <div className="vignette-booster ticket-vignette">
        {IMAGE
          ? <img src={`${import.meta.env.BASE_URL}${IMAGE}`} alt="" draggable="false" />
          : <TicketDore />}
        {ticketsInfini > 0 && <span className="ticket-poche">{ticketsInfini} en poche</span>}
      </div>
      <div className="ticket-pied">
        <h3 id="ticket-nom">Ticket du donjon infini</h3>
        <p className="ticket-aide">
          Une descente sans fin, sans retour.{" "}
          {ticketsInfini > 0
            ? <Lien vers="/donjon" actif={false}>Au Donjon</Lien>
            : "Il en faut un pour y entrer."}
          {plein && ` Réserve pleine (${TICKETS_MAX}).`}
        </p>
        <div className="ticket-offres">
          {OFFRES_TICKETS.map((o) => (
            <button key={o.id} type="button" className={`ticket-offre${o.n > 1 ? " lot" : ""}`}
              disabled={!offrePossible(etat, o)} onClick={() => acheterTicketsDonjon(o.id)}
              aria-label={`Acheter ${o.n} ticket${o.n > 1 ? "s" : ""} pour ${o.prix} PO`}>
              <span className="ticket-qte">{o.n === 1 ? "1 ticket" : `${o.n} tickets`}</span>
              <span className="prix">{o.prix} PO</span>
              {o.n > 1 && <span className="ticket-remise">−10 %</span>}
            </button>
          ))}
        </div>
      </div>
    </article>
  );
}
