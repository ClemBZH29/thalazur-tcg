import { useEffect, useMemo, useRef, useState } from "react";
import Carte from "./Carte.jsx";
import DosCarte from "./DosCarte.jsx";
import { TIERS, TIER_ORDER, TIER_INFO } from "../config/tiers.js";
import { BOOSTERS, BOOSTER_PAR_ID } from "../extensions/index.js";
import { nomComplet } from "../config/speciales.js";
import { niveauDe, xpDe } from "../donjon/experience.js";
import { etoilee, ficheDe } from "../donjon/fiches.js";
import { HOSTILES, ROLES, roleCarte } from "../donjon/regles.js";
import { construirePool, deduireGrades } from "../lib/roster.js";
import { Etoile } from "./VoletCombat.jsx";

/** Une case manquante : le dos, grisé, sans interaction ni nom. */
function Manquante() {
  return (
    <div className="case-carte manquante" role="img" aria-label="Carte non obtenue">
      <div className="cardbox cb-petit">
        <div className="persp"><div className="tilt"><div className="flipper">
          <DosCarte />
        </div></div></div>
      </div>
    </div>
  );
}

/**
 * L'ouverture du volet des statistiques est une commodité d'affichage propre à
 * cet appareil : elle ne part pas sur le compte, et un stockage refusé la
 * laisse simplement fermée.
 */
const CLE_STATS = "brume-thalazur:biblio-stats";
const lireStats = () => { try { return localStorage.getItem(CLE_STATS) === "1"; } catch { return false; } };
const ecrireStats = (v) => { try { localStorage.setItem(CLE_STATS, v ? "1" : "0"); } catch { /* sans importance */ } };

/**
 * Densité de la grille au téléphone, même statut que le volet : une commodité
 * de cet appareil. Compacte par défaut — trois colonnes au lieu de deux — parce
 * qu'on vient ici survoler une collection, et que le détail est à un toucher,
 * dans la loupe. Sans effet au-dessus de 560 px, où la grille se remplit seule.
 */
const CLE_DENSITE = "brume-thalazur:biblio-densite";
const lireDensite = () => { try { return localStorage.getItem(CLE_DENSITE) !== "large"; } catch { return true; } };
const ecrireDensite = (compacte) => { try { localStorage.setItem(CLE_DENSITE, compacte ? "compacte" : "large"); } catch { /* sans importance */ } };

/** La vue d'ouverture, et celle que rétablit « Réinitialiser ». */
const VUE_DEFAUT = "obtenues";

/**
 * Rang de la carte dans l'ordre du set, pour le tri. Le numéro suit le palier
 * puis le type (artéfacts, lieux, PNJ) ; les full art viennent après tous les
 * numéros, dans leur ordre de déclaration ; les PJ n'en ont pas.
 */
const numero = (c) => {
  if (/^\d+$/.test(String(c.num))) return Number(c.num);
  if (c.tier === "fullart") return 10000 + (c.rang || 0);
  return -1;
};

/**
 * Le rôle que la carte tiendrait au Donjon, ou null : seuls les alliés (PNJ
 * qui ne sont ni du bestiaire ni de la pègre) entrent dans une équipe. Même
 * règle que `cartesDonjon` et `roleCarte` : un rôle imposé à la main dans
 * roles-cartes.json se voit aussi ici.
 */
const roleAuDonjon = (c, ext) =>
  (c.type === "pnj" && !HOSTILES.has(c.rep1) ? roleCarte({ ...c, ext }) : null);

const pli = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * La bibliothèque.
 * ------------------------------------------------------------------
 *
 * Deux cases possibles par carte — la normale et la rainbow — mais une seule
 * obligatoire.
 *
 * La bibliothèque a montré deux grilles complètes, l'une par version, avec une
 * bascule : c'était compter deux fois le même set, et afficher deux cent vingt
 * dos gris pour dire qu'on n'avait pas la rainbow, alors qu'elle sort trois
 * fois sur cent. Elle a ensuite fondu les deux en une case unique : la rainbow
 * y cachait la normale, et posséder les deux ne se voyait plus.
 *
 * La règle est donc : **la case normale existe toujours**, pleine ou de dos,
 * et **la case rainbow n'apparaît que lorsqu'on la possède**. Une collection
 * complète de deux cent vingt cartes en affiche deux cent vingt ; qui les a
 * toutes en rainbow aussi en affiche quatre cent quarante. Ce que compte
 * l'avancement, en revanche, reste la carte — la rainbow est une couche de
 * chasse, pas un second set à finir.
 *
 * Les cartes PJ forment leur propre onglet. Elles ne sont pas d'une extension —
 * elles tombent dans toutes — et les compter dans le set de la Troupe faisait
 * un dénominateur faux et une complétion impossible à atteindre ailleurs. Leurs
 * exemplaires s'additionnent d'une extension à l'autre.
 */
export default function Bibliotheque({
  etat, boosterId, jeuComplet, cfgImage, fichiers, onLoupe, onOuvrir, onSet,
}) {
  /**
   * L'onglet affiché : null (l'extension courante de l'app), "pj", ou
   * l'identifiant d'une extension promo (Saison). Les deux derniers sont
   * locaux : ils ne changent pas l'extension courante, que la boutique et le
   * Comptoir suivent, et où une extension promo n'a rien à faire.
   */
  const [onglet, setOnglet] = useState(null);
  const ongletPJ = onglet === "pj";
  const promo = onglet && onglet !== "pj" ? BOOSTER_PAR_ID[onglet] : null;
  const [filtre, setFiltre] = useState("toutes");
  // Le rôle au Donjon, pour composer une équipe depuis la collection (1.1.0).
  const [role, setRole] = useState("tous");
  // On vient surtout voir ce qu'on possède : la vue s'ouvre sur les cartes
  // obtenues, la grille complète est à un bouton.
  const [etatCarte, setEtatCarte] = useState(VUE_DEFAUT);
  const [recherche, setRecherche] = useState("");
  const [statsOuvertes, setStatsOuvertes] = useState(lireStats);
  const basculerStats = () => setStatsOuvertes((v) => { ecrireStats(!v); return !v; });
  const [compacte, setCompacte] = useState(lireDensite);
  const basculerDensite = () => setCompacte((v) => { ecrireDensite(!v); return !v; });

  /**
   * La feuille des filtres, au téléphone. Un `<dialog>` natif ouvert par
   * `showModal()` : le navigateur fournit le piège à focus, la fermeture par
   * Échap, l'arrière-plan inerte et le retour du focus au bouton — tout ce que
   * la loupe et le négoce font à la main.
   */
  const feuille = useRef(null);
  const [feuilleOuverte, setFeuilleOuverte] = useState(false);
  useEffect(() => {
    const d = feuille.current;
    if (!d) return;
    if (feuilleOuverte && !d.open) d.showModal();
    if (!feuilleOuverte && d.open) d.close();
  }, [feuilleOuverte]);

  const booster = BOOSTER_PAR_ID[boosterId];
  const cartesPJ = useMemo(() => jeuComplet.filter((c) => c.tier === "pj"), [jeuComplet]);
  const cartesSet = useMemo(() => jeuComplet.filter((c) => c.tier !== "pj"), [jeuComplet]);

  /**
   * Les exemplaires de PJ, toutes extensions confondues. Le stockage les range
   * sous l'extension où ils sont sortis ; c'est cohérent pour le Comptoir, qui
   * négocie par extension, et faux pour la bibliothèque, qui parle de la carte.
   */
  const collectionPJ = useMemo(() => {
    const m = {};
    for (const coll of Object.values(etat.collections || {})) {
      for (const [id, e] of Object.entries(coll)) {
        if (!id.startsWith("pj-")) continue;
        const a = m[id] || { normale: 0, rainbow: 0, carte: null };
        m[id] = {
          normale: a.normale + (e.normale || 0),
          rainbow: a.rainbow + (e.rainbow || 0),
          carte: e.carte || a.carte,
        };
      }
    }
    return m;
  }, [etat.collections]);

  /** Les cartes d'une extension promo, depuis son roster (aucune ne sort d'un booster). */
  const cartesPromo = useMemo(() => {
    const l = promo?.roster?.lignes;
    if (!l) return [];
    const pool = construirePool(l, deduireGrades(l));
    return TIERS.flatMap((t) => pool[t.id] || []);
  }, [promo]);
  /** L'extension des cartes affichées : celle de l'onglet promo, sinon la courante. */
  const extAffichee = promo ? promo.id : boosterId;
  const cfgAffiche = promo ? { ...cfgImage, extension: promo.id } : cfgImage;

  const collection = ongletPJ ? collectionPJ : (etat.collections[extAffichee] || {});
  const cartes = ongletPJ ? cartesPJ : promo ? cartesPromo : cartesSet;

  /** Exemplaires détenus dans une version donnée. */
  const nb = (c, version) => (collection[c.id]?.[version] || 0);
  const rainbow = (c) => nb(c, "rainbow") > 0;
  const acquise = (c) => nb(c, "normale") > 0;

  /** Comptes par palier : cartes obtenues, rainbow détenues, total du set. */
  const stats = useMemo(() => {
    const s = {};
    TIER_ORDER.forEach((t) => { s[t] = { total: 0, obtenues: 0, rainbow: 0 }; });
    cartes.forEach((c) => {
      const e = s[c.tier];
      if (!e) return;
      e.total++;
      if (acquise(c)) e.obtenues++;
      if (rainbow(c)) e.rainbow++;
    });
    const somme = (k) => TIER_ORDER.reduce((n, t) => n + s[t][k], 0);
    return {
      paliers: s,
      total: somme("total"),
      obtenues: somme("obtenues"),
      rainbow: somme("rainbow"),
    };
  }, [cartes, collection]);

  /**
   * Les cases à afficher : la normale de chaque carte, et la rainbow quand
   * elle est là. Les deux cases d'une même carte restent voisines : le tri se
   * fait sur le numéro de la carte, qu'elles partagent.
   */
  const cases = useMemo(() => cartes.flatMap((c) => {
    const liste = [{ c, version: "normale", n: nb(c, "normale") }];
    const r = nb(c, "rainbow");
    if (r > 0) liste.push({ c, version: "rainbow", n: r });
    return liste;
  }), [cartes, collection]);

  /** Le rôle de chaque carte du set ; les PJ n'en ont pas (ils ne descendent pas). */
  const roles = useMemo(() => {
    const m = {};
    if (!ongletPJ) for (const c of cartes) m[c.id] = roleAuDonjon(c, extAffichee);
    return m;
  }, [cartes, extAffichee, ongletPJ]);
  const roleActif = ongletPJ ? "tous" : role;

  const q = pli(recherche).trim();
  const visibles = useMemo(() => {
    const garde = ({ c, version, n }) => {
      if (filtre !== "toutes" && c.tier !== filtre) return false;
      if (roleActif !== "tous" && roles[c.id] !== roleActif) return false;
      if (etatCarte === "obtenues" && n === 0) return false;
      if (etatCarte === "rainbow" && version !== "rainbow") return false;
      if (etatCarte === "doubles" && n < 2) return false;
      if (q && !pli(nomComplet(c)).includes(q)) return false;
      return true;
    };
    // Par numéro décroissant : full art, puis légendaires, rares, peu
    // communes et communes, chaque palier des PNJ aux artéfacts. La rainbow
    // suit sa normale. Les PJ, sans numéro, se rangent par nom.
    return cases.filter(garde).sort(
      (x, y) =>
        numero(y.c) - numero(x.c) ||
        x.c.nom.localeCompare(y.c.nom, "fr") ||
        (x.version === "rainbow" ? 1 : 0) - (y.version === "rainbow" ? 1 : 0)
    );
  }, [cases, filtre, roleActif, roles, etatCarte, q, collection]);

  const paliersPresents = TIERS.filter((t) => stats.paliers[t.id]?.total > 0);
  const part = (n, t) => (t ? Math.round((100 * n) / t) : 0);
  const nDoubles = cases.filter((x) => x.n >= 2).length;
  const nPJ = cartesPJ.filter((c) => (collectionPJ[c.id]?.normale || 0) > 0).length;

  const etats = [
    ["tout", "Toutes", cases.length],
    ["obtenues", "Obtenues", cases.filter((x) => x.n > 0).length],
    ["doubles", "En double", nDoubles],
    ["rainbow", "Rainbow", stats.rainbow],
  ];
  /** Par rôle : alliés obtenus et alliés du set. Les rôles absents du set se taisent. */
  const parRole = {};
  for (const c of cartes) {
    const r = roles[c.id];
    if (!r) continue;
    parRole[r] = parRole[r] || { total: 0, obtenues: 0 };
    parRole[r].total++;
    if (acquise(c)) parRole[r].obtenues++;
  }
  const rolesPresents = Object.keys(ROLES).filter((r) => parRole[r]);

  const nFiltres = (etatCarte !== VUE_DEFAUT ? 1 : 0) + (filtre !== "toutes" ? 1 : 0) + (roleActif !== "tous" ? 1 : 0);
  const reinitialiser = () => { setFiltre("toutes"); setRole("tous"); setEtatCarte(VUE_DEFAUT); };

  /* Les deux groupes de filtres sont rendus deux fois : en ligne sur grand
     écran, dans la feuille au téléphone. Un seul des deux est affiché à la
     fois (l'autre est en `display: none`, donc hors de l'arbre d'accessibilité). */
  const filtresEtat = (
    <div className="segments" role="group" aria-label="Cartes affichées">
      {etats.map(([id, libelle, n]) => (
        <button
          key={id}
          className={etatCarte === id ? "on" : ""}
          aria-pressed={etatCarte === id}
          onClick={() => setEtatCarte(id)}
        >
          {libelle} <b>{n}</b>
        </button>
      ))}
    </div>
  );
  const filtresRarete = paliersPresents.length < 2 ? null : (
    <div className="filtres" role="group" aria-label="Filtre de rareté">
      <button className={filtre === "toutes" ? "on" : ""} aria-pressed={filtre === "toutes"}
        onClick={() => setFiltre("toutes")}>
        Toutes raretés
      </button>
      {paliersPresents.map((t) => (
        <button
          key={t.id}
          className={`f-${t.id}${filtre === t.id ? " on" : ""}`}
          aria-pressed={filtre === t.id}
          onClick={() => setFiltre(t.id)}
        >
          {t.nom} <b>{stats.paliers[t.id].obtenues}/{stats.paliers[t.id].total}</b>
        </button>
      ))}
    </div>
  );
  const filtresRole = rolesPresents.length < 2 ? null : (
    <div className="filtres filtres-roles" role="group" aria-label="Filtre de rôle au Donjon">
      <button className={roleActif === "tous" ? "on" : ""} aria-pressed={roleActif === "tous"}
        onClick={() => setRole("tous")}>
        Tous rôles
      </button>
      {rolesPresents.map((r) => (
        <button
          key={r}
          className={roleActif === r ? "on" : ""}
          aria-pressed={roleActif === r}
          onClick={() => setRole(r)}
          title={ROLES[r].passif ? `${ROLES[r].nom} : ${ROLES[r].passif}` : ROLES[r].nom}
        >
          {ROLES[r].nom} <b>{parRole[r].obtenues}/{parRole[r].total}</b>
        </button>
      ))}
    </div>
  );
  const champRecherche = (
    <input
      type="search"
      className="biblio-recherche"
      value={recherche}
      onChange={(e) => setRecherche(e.target.value)}
      placeholder="Chercher un nom…"
      aria-label="Chercher une carte par son nom"
    />
  );

  return (
    <main className="view" id="contenu">
      {/* L'export et l'import de la partie sont au profil, avec le reste de ce
          qui touche à la sauvegarde : ici ils prenaient une ligne d'écran au
          téléphone, pour un geste qu'on fait une fois. */}
      <div className="section-titre">
        <h1>Bibliothèque</h1>
      </div>

      {/* --- Choix du set, et l'onglet des PJ --- */}
      <div className="sets">
        {/* Au téléphone, extensions et PJ défilent sur une seule ligne ; sur
            grand écran ce conteneur s'efface (`display: contents`). */}
        <div className="sets-defil">
        {BOOSTERS.filter((b) => b.statut !== "promo" || b.roster).map((b) => {
          const estPromo = b.statut === "promo";
          const ouvert = b.statut === "ouvert" || estPromo;
          const coll = etat.collections[b.id] || {};
          // Des cartes distinctes, comme partout ailleurs : une rainbow n'est
          // pas une carte de plus, et les PJ ont leur propre onglet.
          const acquises = Object.entries(coll).reduce(
            (n, [id, e]) => n + (!id.startsWith("pj-") && e.normale ? 1 : 0), 0
          );
          const actif = estPromo ? onglet === b.id : !onglet && b.id === boosterId;
          return (
            <button
              key={b.id}
              className={`set${actif ? " on" : ""}${ouvert ? "" : " verrou"}`}
              aria-pressed={ouvert ? actif : undefined}
              onClick={ouvert ? () => { if (estPromo) setOnglet(b.id); else { setOnglet(null); onSet(b.id); } } : undefined}
              disabled={!ouvert}
            >
              <span className="set-nom">{b.titre}</span>
              <span className="set-sous">
                {ouvert ? `${acquises} carte${acquises > 1 ? "s" : ""}` : "Bientôt"}
              </span>
            </button>
          );
        })}
        {/* Les PJ ne sont d'aucune extension : ils tombent dans toutes. */}
        <button
          className={`set set-pj${ongletPJ ? " on" : ""}`}
          aria-pressed={ongletPJ}
          onClick={() => setOnglet("pj")}
        >
          <span className="set-nom">Cartes PJ</span>
          <span className="set-sous">{nPJ} sur {cartesPJ.length} · toutes extensions</span>
        </button>
        </div>
        {/* L'avancement se consulte, il ne sert pas à chaque visite : replié
            par défaut, pour que la grille arrive tout de suite. */}
        <button
          className={`set stats-bascule${statsOuvertes ? " on" : ""}`}
          aria-expanded={statsOuvertes}
          aria-controls="stats-collection"
          onClick={basculerStats}
        >
          <span className="set-nom">Statistiques de ma collection</span>
          <span className="set-sous">
            {statsOuvertes ? "Masquer" : "Afficher"}
          </span>
          <span className="stats-chevron" aria-hidden="true" />
        </button>
      </div>

      {/* --- Avancement : un chiffre, et le détail par palier --- */}
      <div
        id="stats-collection"
        className={`stats-repli${statsOuvertes ? " ouvert" : ""}`}
        {...(statsOuvertes ? {} : { inert: "" })}
      >
      <div className="avancement">
        <div className="avc-tete">
          <p className="avc-chiffre"
             aria-label={`${stats.obtenues} cartes sur ${stats.total}, ${ongletPJ ? "cartes PJ" : promo ? promo.titre : booster ? booster.titre : boosterId}`}>
            <b>{stats.obtenues}</b><span>/ {stats.total}</span>
          </p>
        </div>
        {/* Un seul palier — l'onglet PJ — et la liste répète le chiffre de
            gauche : on la tait. */}
        <ul className="avc-paliers" hidden={paliersPresents.length < 2}>
          {paliersPresents.map((t) => {
            const p = stats.paliers[t.id];
            return (
              <li key={t.id} className={`avc-${t.id}`}>
                <span className="avc-nom">{t.nom}</span>
                <span className="avc-jauge" aria-hidden="true">
                  <i style={{ width: `${part(p.obtenues, p.total)}%` }} />
                </span>
                <span className="avc-compte">
                  {p.obtenues}<span className="avc-sur">/{p.total}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      </div>

      {/* --- Filtres : l'état d'abord, la rareté ensuite --- */}
      <div className="filtres-large">
        <div className="barre-filtres">
          {filtresEtat}
          {champRecherche}
        </div>
        {filtresRarete}
        {filtresRole}
      </div>

      {/* Au téléphone, les deux rangs de filtres occupaient tout le premier
          écran : la première carte arrivait à 770 px sur 844. Il ne reste que
          la recherche, collée sous le bandeau, et un bouton qui ouvre la
          feuille des filtres en disant combien sont actifs. */}
      <div className="filtres-mobile">
        {champRecherche}
        <button
          type="button"
          className={`btn quiet filtrer${nFiltres ? " actif" : ""}`}
          aria-haspopup="dialog"
          onClick={() => setFeuilleOuverte(true)}
        >
          Filtrer
          {nFiltres > 0 && <span className="filtrer-nb">{nFiltres}<span className="sr"> actifs</span></span>}
        </button>
        <button
          type="button"
          className="btn quiet densite"
          aria-pressed={compacte}
          onClick={basculerDensite}
          title={compacte ? "Afficher de grandes cartes" : "Afficher plus de cartes par ligne"}
        >
          <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
            {[2, 8, 14].map((x) => [2, 11].map((y) => (
              <rect key={`${x}-${y}`} x={x} y={y} width="4.5" height="7" rx="1" fill="currentColor" />
            )))}
          </svg>
          <span className="sr">Vue compacte</span>
        </button>
      </div>

      <dialog
        ref={feuille}
        className="feuille"
        aria-labelledby="feuille-titre"
        onClose={() => setFeuilleOuverte(false)}
        onClick={(e) => { if (e.target === e.currentTarget) setFeuilleOuverte(false); }}
      >
        <div className="feuille-corps">
          <div className="feuille-tete">
            <h2 id="feuille-titre">Filtrer</h2>
            <button type="button" className="btn quiet sm" onClick={reinitialiser} disabled={nFiltres === 0}>
              Réinitialiser
            </button>
          </div>
          <h3 className="feuille-sous">Cases</h3>
          {filtresEtat}
          {filtresRarete && <h3 className="feuille-sous">Rareté</h3>}
          {filtresRarete}
          {filtresRole && <h3 className="feuille-sous">Rôle au Donjon</h3>}
          {filtresRole}
          <button type="button" className="btn feuille-voir" onClick={() => setFeuilleOuverte(false)}>
            Voir {visibles.length} case{visibles.length > 1 ? "s" : ""}
          </button>
        </div>
      </dialog>

      {paliersPresents.length < 2 && <div className="filtres-filet" aria-hidden="true" />}

      <p className="muted resume-filtre" role="status" aria-live="polite">
        {visibles.length} case{visibles.length > 1 ? "s" : ""} affichée{visibles.length > 1 ? "s" : ""}
        {stats.rainbow > 0 && etatCarte === "tout" && filtre === "toutes" && !q
          && ` · ${stats.total} cartes du set et ${stats.rainbow} rainbow`}
        {q && ` · « ${recherche.trim()} »`}
      </p>

      <div className={`grille${compacte ? " compacte" : ""}`}>
        {visibles.map(({ c, version, n }) => {
          const cle = `${c.id}:${version}`;
          if (n === 0) return <Manquante key={cle} />;
          const carte = { ...c, rainbow: version === "rainbow" };
          // Les cartes PJ n'ont pas d'extension à elles : ni niveau, ni volets.
          const ext = ongletPJ ? null : extAffichee;
          const niv = ext && version === "normale" ? niveauDe(xpDe(etat, { ext, id: c.id })) : 0;
          return (
            <div className="case-carte" key={cle}>
              <Carte
                c={carte} taille="petit" cfgImage={cfgAffiche} fichiers={fichiers}
                onToucher={() => onLoupe(ext ? { ...carte, ext, volets: true } : carte)}
                etiquette={`Agrandir ${c.nom}, ${TIER_INFO[c.tier].nom}${carte.rainbow ? ", rainbow" : ""}, ${n} exemplaire${n > 1 ? "s" : ""}`}
              />
              {/* Le nombre d'exemplaires de *cette* version : une case pleine
                  ne dit pas à elle seule s'il y a de quoi négocier au
                  Comptoir, et une rainbow ne se négocie pas comme une
                  normale. */}
              <span
                className={`pastille-nb${n > 1 ? " multiple" : ""}`}
                title={`${n} exemplaire${n > 1 ? "s" : ""} ${version === "rainbow" ? "rainbow" : "normale"}`}
              >
                ×{n}
              </span>
              {/* Le niveau, en miroir des exemplaires : il ne s'affiche qu'une
                  fois la carte entraînée, pour ne pas couvrir la grille de
                  « Niv. 1 ». */}
              {niv > 1 && (
                <span className="pastille-niv" title={`Niveau ${niv}`}>Niv. {niv}</span>
              )}
              {/* L'étoile, en bas à droite, sous les exemplaires : les quatre
                  lignes de la fiche de combat étoilées. Sur les deux versions,
                  la fiche est celle de la carte. */}
              {ext && etoilee(ficheDe(etat, { ext, id: c.id })) && (
                <span className="pastille-etoile" title="Carte étoilée : ATQ, INI et compétences"><Etoile taille={14} /></span>
              )}
              {TIER_INFO[c.tier]?.pleine && (
                <span className="legende-carte">{nomComplet(c)}</span>
              )}
            </div>
          );
        })}
      </div>

      {visibles.length === 0 && (
        <div className="vide">
          <p>
            {stats.obtenues === 0
              ? (promo ? "Aucune carte promo pour l'instant : elles se gagnent pendant les saisons." : "Aucune carte obtenue pour l'instant.")
              : "Aucune carte ne correspond à ce filtre."}
          </p>
          {stats.obtenues === 0
            ? promo ? null : <button className="btn" onClick={onOuvrir}>Ouvrir un booster</button>
            : <button className="btn quiet" onClick={() => { setFiltre("toutes"); setRole("tous"); setEtatCarte("tout"); setRecherche(""); }}>
                Tout afficher
              </button>}
        </div>
      )}
    </main>
  );
}
