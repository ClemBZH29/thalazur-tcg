/**
 * Les notes de version, affichées par la vitrine de l'accueil (1.1.0).
 *
 * Le texte suit l'annonce Discord (C:\Dev\TCG\Discord\annonces), sans ce qui
 * n'a de sens que là-bas (heure de mise en ligne, salons). Une ligne est
 * `[gras, suite]` : le gras ouvre la ligne, la suite peut être vide.
 * `nb` (facultatif) : un nota bene, en petit sous la note.
 * La plus récente en tête.
 */
export const NOTES = [
  {
    version: "1.1.2",
    titre: "Le Solstice Noir",
    intro: "Du 01/12 au 25/12, Mendares ouvre le calendrier du Solstice Noir : une porte par jour, un défi par jour, des cartes promo et un dos de carte que vous ne retrouverez nulle part ailleurs. La boutique fait peau neuve, et l'infini du Donjon s'ouvre désormais avec un ticket.",
    sections: [
      {
        titre: "Nouveautés",
        lignes: [
          ["Le Solstice Noir, du 01/12 au 25/12.", "Un nouvel onglet, Saison, le temps de l'événement : un calendrier de vingt-cinq portes, une à ouvrir chaque jour. Derrière : des PO, des boosters, et les quatre cartes promo du Solstice. La dernière porte, la nuit du 25, cache le dos du Solstice Noir."],
          ["Une porte manquée n'est pas perdue.", "Chaque jour, en plus de celle du jour, une porte manquée se rouvre. Les portes restent ouvrables jusqu'au 31/12."],
          ["Le défi du jour.", "Chaque jour, Mendares vous lance un défi : 50 PO à la clé. À 10 défis réussis, un booster ; à 20, une carte promo de plus."],
          ["Quatre cartes promo.", "Kobold du Solstice, Coin du feu, Caisse de vin du Tratoë et Mendares du Solstice rejoignent la bibliothèque, dans un onglet à part, et descendent au Donjon avec vous."],
          ["Une valse d'hiver.", "Le Solstice a son thème musical, dans l'onglet Saison, et au Donjon si vous le gardez (réglage dans votre profil)."],
          ["La boutique en trois rayons.", "Boosters, Objets et Collections, chacun à sa place, avec un sommaire pour y aller d'un geste."],
          ["Quatre lieux changent de pouvoir.", "Grand Marais : la relique d'un gardien change de camp et combat pour vous le temps du combat, même en neuvième relique (au niveau 100, celles des mimiques aussi ; étoilé, celles de tous les adversaires). Triple-Socle : un coup sur trois de l'équipe est critique, et le compteur passe d'un combat à l'autre. Observatoire Sud : la carte montre les salles qui cachent une relique (étoilé, laquelle). Grandes Ruines Centrales : une équipe de communes seulement prend une place de plus (deux, étoilées) et frappe plus fort."],
          ["La source avant l'équipe.", "Au Donjon, on choisit d'abord son lieu, puis ses compagnons."],
          ["L'équipe de votre record, au classement.", "Battez votre record de profondeur au Donjon infini et choisissez, au bilan, de montrer votre équipe : un signet apparaît à côté de votre étage au classement. Un toucher dessus montre vos compagnons, leur niveau, votre source, vos reliques et les autels franchis."],
          ["Les recrues apprennent aussi.", "Un compagnon ramassé en route gagne désormais la moitié de l'expérience de la garde, si sa carte est dans votre collection. Il apparaît dans le bilan de fin de descente."],
          ["Les tickets du Donjon infini.", "L'entrée de l'infini ne se paie plus au Donjon : elle se fait avec un ticket, acheté à la boutique. 100 PO le ticket, 900 PO les dix. Une réserve de trente tickets au plus. Au Donjon, un bouton à côté du titre mène tout droit à la boutique."],
        ],
      },
      {
        titre: "Équilibrage",
        lignes: [
          ["Écaille de Ver Pourpre : des épines moins traîtres.", "Qui frappe un porteur d'épines se prend désormais une part de sa propre ATQ, et non plus une part du coup porté : les critiques et les coups qui achèvent ne se retournent plus contre vous."],
          ["Le meneur, à l'heure.", "Galvaniser, le Cri de ralliement et la Marque du chasseur se décomptent désormais aux tours de qui les a lancés, et non plus au tour de combat : un allié plus rapide que son meneur en profite autant que les autres (trois fois pour Galvaniser, au lieu de deux). Le meneur garde son initiative : jouer après ses alliés reste le bon moment pour un Cri de ralliement."],
          ["Les reliques s'additionnent.", "Deux reliques au même pouvoir comptent toutes les deux, doublons compris, jusqu'au plafond de ce pouvoir. L'esquive monte désormais jusqu'à 60 %."],
          ["L'artificier, retravaillé.", "Passif « Ouvrage solide » : ses remparts tiennent trois tours au lieu de deux. Deux remparts rien qu'à lui : la Boule fumigène (l'esquive de toute l'équipe passe à 50 %, sans s'ajouter à une autre esquive) et le Mur d'épines (armure +2, et qui frappe se prend les dégâts qu'il fait)."],
        ],
      },
      {
        titre: "Corrections",
        lignes: [
          ["Chargement plus léger :", "les pages s'ouvrent à la demande, les images ne retiennent plus la mémoire du téléphone, la musique pèse près de quatre fois moins."],
        ],
      },
    ],
    nb: "L'image utilisée pour la note de patch n'a qu'un but d'illustration et ne représente pas une vraie éclipse de Thalazur.",
  },
  {
    version: "1.1.0",
    titre: "Mimiques et Donjon en PO",
    intro: "Première mise à jour depuis l'ouverture : des coffres qui mordent, un colporteur qui rachète vos reliques, un Donjon qui parle enfin une seule langue, la PO, et deux bugs qui coûtaient cher corrigés.",
    sections: [
      {
        titre: "Nouveautés",
        lignes: [
          ["Les mimiques.", "Une salle au trésor sur quatre n'est pas ce qu'elle paraît : le coffre se dresse et se bat. Petite mimique, mimique vorace ou mimique ancienne, plus grosses à mesure qu'on descend. Vaincues, elles rendent ce qu'elles ont avalé : un gros butin, souvent une relique. Elles sont hors collection : leur cadre gris le rappelle, on ne les obtient jamais."],
          ["Mirko fait affaire.", "Rarement, dans une rencontre « ? », le colporteur ne vend rien : il achète une de vos reliques. De quoi faire de la place pour une meilleure."],
          ["L'écho montre ce qu'il promet.", "La relique que promet la voix s'affiche avant de la suivre. Elle ment parfois."],
          ["Bibliothèque : filtre par rôle du Donjon.", "Garde, Frappeur, Tireur, Soigneur… pour voir vos alliés qui tiennent chaque rôle. Au téléphone, il est dans « Filtrer »."],
          ["Vos rainbow au Donjon.", "Une carte dont vous possédez la version rainbow apparaît en rainbow pendant toute la descente."],
        ],
      },
      {
        titre: "Équilibrage",
        lignes: [
          ["Donjon : une seule monnaie, la PO.", "Chaque « +N PO » annoncé pendant une descente est exactement ce qui entre dans votre bourse, et leur somme fait le total versé à la fin."],
          ["Donjon infini : la profondeur paie mieux.", "Les gains suivent l'étage dès qu'ils tombent, au lieu d'être rabotés à la sortie. Au-delà de dix gardiens, comptez environ 10 % de plus."],
          ["Mines : contrôle des clics automatiques.", "Tenir la cadence maximale de frappe dix secondes d'affilée, c'est la signature d'un autoclicker : Tafix ferme alors la mine pour 24 h. Frapper vite par rafales n'est pas concerné."],
        ],
      },
      {
        titre: "Corrections",
        lignes: [
          ["Fini le coffre piégé", "des rencontres « ? » : le danger des coffres, ce sont maintenant les mimiques."],
          ["Mobile :", "toucher une carte de la bibliothèque pour l'agrandir ne compte plus comme un second toucher qui dissolvait des doublons."],
          ["Missions :", "« Accueillir une expédition » se valide aussi quand l'expédition est rentrée pendant la nuit."],
          ["Sortie d'étage :", "descendre et remonter ne se confondent plus. Deux grands boutons bien distincts, et remonter demande une confirmation."],
          ["Téléphone et tablette :", "le menu passe devant la barre d'équipe du Donjon, les stats des compagnons et le chiffre d'initiative ne se chevauchent plus, le compteur du prochain booster tient dans sa case."],
          ["Vocabulaire :", "le Donjon dit « rainbow » et « booster », comme le reste du site."],
        ],
      },
    ],
  },
];
