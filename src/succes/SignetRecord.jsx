import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Artwork from "../components/Artwork.jsx";
import { ROLES, roleCarte } from "../donjon/regles.js";
import { carteDuCatalogue } from "./regles.js";

const dateFr = (j) => (j ? j.split("-").reverse().join("/") : "");
const LARGEUR = 360;

/**
 * Le signet de l'équipe d'un record (1.1.2), à côté de l'étage d'un joueur
 * au classement : un toucher ouvre le médaillon, une bulle accrochée au
 * signet (compagnons en portraits ronds, source, reliques, autels).
 *
 * La bulle passe par un portail : la ligne du classement coupe ce qui
 * déborde (`overflow: hidden`, pour sa bannière). Elle se place sous le
 * signet, ou au-dessus s'il n'y a pas la place, et se ferme d'un toucher
 * ailleurs ou d'Échap.
 */
export default function SignetRecord({ equipe, pseudo, catalogue }) {
  const [ouvert, setOuvert] = useState(false);
  const [pos, setPos] = useState(null);
  const bouton = useRef(null), bulle = useRef(null);

  const placer = useCallback(() => {
    const b = bouton.current;
    if (!b) return;
    const r = b.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight;
    const largeur = Math.min(LARGEUR, vw - 16);
    const left = Math.min(vw - largeur - 8, Math.max(8, r.right - largeur + 24));
    const h = bulle.current?.offsetHeight || 0;
    const dessous = r.bottom + 10 + h <= vh - 8 || r.top - 10 - h < 8;
    setPos({ left, largeur, top: dessous ? r.bottom + 10 : r.top - 10 - h, dessous, fleche: r.left + r.width / 2 - left });
  }, []);

  useLayoutEffect(() => { if (ouvert) placer(); }, [ouvert, placer]);
  useEffect(() => {
    if (!ouvert) return undefined;
    const ailleurs = (e) => { if (!bulle.current?.contains(e.target) && !bouton.current?.contains(e.target)) setOuvert(false); };
    const echap = (e) => { if (e.key === "Escape") { setOuvert(false); bouton.current?.focus(); } };
    window.addEventListener("scroll", placer, true);
    window.addEventListener("resize", placer);
    document.addEventListener("pointerdown", ailleurs);
    document.addEventListener("keydown", echap);
    return () => {
      window.removeEventListener("scroll", placer, true);
      window.removeEventListener("resize", placer);
      document.removeEventListener("pointerdown", ailleurs);
      document.removeEventListener("keydown", echap);
    };
  }, [ouvert, placer]);

  const fiche = (r) => (r ? carteDuCatalogue(catalogue, r.ext, r.id) : null);
  // Les reliques en double se regroupent : « Pochon de Kramach ×2 ».
  const reliques = [];
  for (const r of equipe.reliques || []) {
    const c = fiche(r);
    if (!c) continue;
    const deja = reliques.find((x) => x.c === c);
    if (deja) deja.n++; else reliques.push({ c, n: 1 });
  }
  const source = fiche(equipe.source);
  const idBulle = `record-${pseudo}`.replace(/[^\w-]/g, "");

  return (
    <>
      <button ref={bouton} type="button" className="cl-signet" aria-expanded={ouvert} aria-controls={ouvert ? idBulle : undefined}
        title="Voir l'équipe du record" aria-label={`Voir l'équipe du record de ${pseudo}`} onClick={() => setOuvert((o) => !o)}>
        <svg viewBox="0 0 16 24" aria-hidden="true">
          <path className="ruban" d="M1 0h14v23l-7-5-7 5z" />
          <path className="ourlet" d="M1 0h14v3H1z" />
          <path className="etoile" d="M8 7l1.4 2.9 3.1.4-2.3 2.1.6 3.1L8 14l-2.8 1.5.6-3.1-2.3-2.1 3.1-.4z" />
        </svg>
      </button>
      {ouvert && createPortal(
        <div ref={bulle} id={idBulle} role="dialog" aria-label={`Équipe du record de ${pseudo}`}
          className={`cl-medaillon${pos?.dessous === false ? " dessus" : ""}`}
          style={pos ? { left: pos.left, top: pos.top, width: pos.largeur, "--fleche": `${pos.fleche}px` } : { visibility: "hidden" }}>
          <div className="cl-med-tete">
            <b>Étage {equipe.etage}</b>
            {equipe.jour && <span className="muted">record du {dateFr(equipe.jour)}</span>}
          </div>
          <div className="cl-med-ronds">
            {equipe.cartes.map((r, i) => {
              const c = fiche(r);
              return (
                <span key={`${r.ext}:${r.id}:${i}`} className={`cl-med-rond m-${c?.tier || "commun"}${r.recrue ? " recrue" : ""}`} title={c?.nom}>
                  {c && <Artwork carte={c} ext={r.ext} vignette className="cl-med-art" />}
                  <small>{r.niveau}</small>
                </span>
              );
            })}
          </div>
          <dl className="cl-med-liste">
            {equipe.cartes.map((r, i) => {
              const c = fiche(r);
              if (!c) return null;
              return (
                <div key={`${r.ext}:${r.id}:${i}`}>
                  <dt>{c.nom}{r.etoiles === 4 ? <span className="et"> STAR</span> : r.etoiles > 0 ? <span className="et"> ★</span> : null}
                    {r.recrue && <span className="muted"> (recrue)</span>}</dt>
                  <dd>{ROLES[roleCarte(c)]?.nom} · {r.niveau}</dd>
                </div>
              );
            })}
            {source && (
              <div className="source">
                <dt>{source.nom}{equipe.source.etoile && <span className="et"> ★</span>}</dt>
                <dd>source · {equipe.source.niveau}</dd>
              </div>
            )}
          </dl>
          <p className="cl-med-pied">
            {reliques.map(({ c, n }) => (
              <span key={c.id} className={`cl-med-puce m-${c.tier}`}>{c.nom}{n > 1 && <i> ×{n}</i>}</span>
            ))}
            <span className="cl-med-puce lampe">{equipe.autels} autel{equipe.autels > 1 ? "s" : ""}</span>
            <span className="cl-med-puce">{equipe.gardiens} gardien{equipe.gardiens > 1 ? "s" : ""}</span>
          </p>
        </div>,
        document.body,
      )}
    </>
  );
}
