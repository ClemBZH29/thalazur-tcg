/**
 * Les notes de version, affichées par la vitrine de l'accueil (1.1.0).
 *
 * Le texte suit l'annonce Discord (C:\Dev\TCG\Discord\annonces), sans ce qui
 * n'a de sens que là-bas (heure de mise en ligne, salons). Une ligne est
 * `[gras, suite]` : le gras ouvre la ligne, la suite peut être vide.
 * `nb` (facultatif) : un nota bene, en petit sous la note.
 *
 * Depuis la 1.1.2, une note peut se présenter en blocs, plus faciles à lire :
 * `image` (bandeau), `enBref` (quelques chiffres), et des sections en
 * `rubriques` ({ titre, icone, sous, points }). Un point a un `titre` et un
 * `texte`, et au choix une `liste` de [gras, suite], ou `avant` / `apres`
 * pour un changement d'équilibrage. `large` : il prend toute la largeur.
 * La plus récente en tête.
 */
export const NOTES = [
  {
    version: "1.1.2",
    titre: "Le Solstice Noir",
    image: "accueil/affiche-notes-1-1-2.webp",
    intro: "Du 01/12 au 25/12, Mendares ouvre le calendrier du Solstice Noir. La boutique fait peau neuve et l'infini du Donjon s'ouvre désormais avec un ticket.",
    enBref: [
      { icone: "porte", chiffre: "25", libelle: "portes au calendrier" },
      { icone: "cartes", chiffre: "4", libelle: "cartes promo" },
      { icone: "gardien", chiffre: "5", libelle: "paliers de chasse commune" },
      { icone: "source", chiffre: "4", libelle: "lieux revus au Donjon" },
    ],
    sections: [
      {
        titre: "Nouveautés",
        rubriques: [
          {
            titre: "Le Solstice Noir", icone: "saison", sous: "du 01/12 au 25/12",
            points: [
              { titre: "Le calendrier", texte: "Un nouvel onglet, Saison : une porte à ouvrir chaque jour. Derrière, des PO, des boosters et les cartes promo. La porte du 25 cache le dos du Solstice Noir." },
              { titre: "Une porte manquée n'est pas perdue", texte: "Chaque jour, une porte manquée se rouvre en plus de celle du jour. Tout reste ouvrable jusqu'au 31/12." },
              { titre: "Le défi du jour", texte: "Mendares lance un défi chaque jour : 50 PO à la clé.", liste: [
                ["10 défis réussis", "un booster."],
                ["20 défis réussis", "une carte promo de plus."],
              ] },
              { titre: "La chasse aux Kobolds", texte: "Le Kobold du Solstice peut se joindre aux combats du Donjon. Chaque Kobold vaincu, par n'importe quel joueur, remplit une jauge commune : cinq paliers à atteindre ensemble, jusqu'au coffre. Pour en profiter, dépensez 5 tickets de l'infini pendant l'événement." },
              { titre: "Les Kobolds au classement", texte: "Une nouvelle colonne, Kobolds du Solstice, montre qui en a vaincu le plus. Entre deux saisons, elle s'appelle simplement Saison et attend la prochaine." },
              { titre: "Quatre cartes promo", texte: "Agrandissez votre collection avec les quatre cartes promo du Solstice ! Elles se jouent aussi au Donjon." },
              { titre: "Une valse d'hiver", texte: "Le thème du Solstice joue dans l'onglet Saison et au Donjon si vous le gardez (réglage du profil)." },
            ],
          },
          {
            titre: "Donjon", icone: "donjon",
            points: [
              { titre: "Quatre lieux changent de pouvoir", large: true, liste: [
                ["Grand Marais", "la relique d'un gardien change de camp et se bat pour vous le temps du combat, même en neuvième. Niveau 100 : celles des mimiques aussi. Étoilé : celles de tous les adversaires."],
                ["Triple-Socle", "une action sur trois de l'équipe est critique, tous ses coups compris. Le compteur passe d'un combat à l'autre."],
                ["Observatoire Sud", "la carte montre les salles qui cachent une relique. Étoilé : laquelle."],
                ["Grandes Ruines Centrales", "une équipe de communes seulement prend une place de plus (deux, étoilées) et frappe plus fort."],
              ] },
              { titre: "La source avant l'équipe", texte: "On choisit d'abord son lieu, puis ses compagnons." },
              { titre: "Les recrues apprennent", texte: "Un compagnon ramassé en route gagne la moitié de l'expérience de la garde, si sa carte est dans votre collection." },
              { titre: "Les tickets de l'infini", texte: "L'infini s'ouvre avec un ticket acheté à la boutique : 100 PO l'unité, 900 PO les dix, trente en réserve au plus." },
            ],
          },
          {
            titre: "Boutique, classement et profil", icone: "boutique",
            points: [
              { titre: "La boutique réorganisée", texte: "Les boosters et les objets ont chacun leur rayon, avec un sommaire pour y aller d'un geste." },
              { titre: "L'équipe de votre record", texte: "Battez votre record de profondeur à l'infini et montrez votre équipe : un signet s'ajoute à votre étage au classement. Il montre compagnons, niveaux, source, reliques et autels." },
              { titre: "Un volume pour l'ambiance", texte: "Le ressac, le vent et les gouttes des lieux du Donjon ont leur propre curseur dans le profil, entre la musique et les effets." },
            ],
          },
        ],
      },
      {
        titre: "Équilibrage",
        rubriques: [
          {
            titre: "Donjon", icone: "combat",
            points: [
              { titre: "Écaille de Ver Pourpre", avant: "Renvoie une part du coup porté", apres: "Renvoie une part de l'ATQ de qui frappe", texte: "Les critiques et les coups qui achèvent ne se retournent plus contre vous." },
              { titre: "Le meneur", avant: "Galvaniser : 2 tours sur 3 pour un allié plus rapide", apres: "3 tours sur 3 pour tout le monde", texte: "Galvaniser, Cri de ralliement et Marque du chasseur se décomptent aux tours de qui les lance. Le meneur garde son initiative." },
              { titre: "Les reliques s'additionnent", avant: "Un seul exemplaire comptait", apres: "Toutes comptent, doublons compris", texte: "Jusqu'au plafond de chaque pouvoir. L'esquive monte jusqu'à 60 %." },
              { titre: "L'artificier, retravaillé", liste: [
                ["Ouvrage solide", "ses remparts tiennent trois tours au lieu de deux."],
                ["Boule fumigène", "l'esquive de l'équipe passe à 50 %, sans s'ajouter à une autre."],
                ["Mur d'épines", "armure +2 et qui frappe se prend les dégâts qu'il fait."],
              ] },
            ],
          },
        ],
      },
      {
        titre: "Corrections",
        rubriques: [
          {
            titre: "Expéditions", icone: "expeditions",
            points: [
              { titre: "Le butin qui n'arrivait pas", large: true,
                avant: "Un booster laissé en cours d'ouverture retenait le retour des expéditions",
                apres: "Le retour s'annonce sur toutes les pages",
                texte: "Si vos routes affichaient « rentrée, le butin arrive » sans jamais rien livrer, c'était cela. Le butin en attente arrive dès votre prochaine visite." },
            ],
          },
          {
            titre: "Mines de Kazim", icone: "mines",
            points: [
              { titre: "Le contrôle des clics automatiques", large: true,
                avant: "Tenir la cadence maximale dix secondes fermait la mine 24 h",
                apres: "Plus de fermeture : les frappes de machine rapportent de moins en moins",
                texte: "Une machine se reconnaît désormais à la durée de chaque appui : la barre d'espace et la souris immobile ne sont plus prises pour un autoclicker. Dès que le rythme redevient humain, le plein rendement revient en quelques secondes. Les compagnons ne sont pas touchés." },
            ],
          },
          {
            titre: "Donjon", icone: "donjon",
            points: [
              { titre: "La Caisse de vin du Tratoë", large: true, texte: "Elle peut tomber au Donjon pour tout le monde du 01/12 au 31/12, à tous les étages et dans les rencontres, avant même que sa porte ne s'ouvre. Elle reviendra avec le prochain Solstice." },
            ],
          },
          {
            titre: "Votre compte", icone: "profil",
            points: [
              { titre: "Une vieille partie ne remplace plus la vôtre", large: true, texte: "Un appareil resté longtemps sans servir pouvait mêler sa partie ancienne à celle de votre compte. Désormais votre compte fait foi : la partie trouvée sur l'appareil est gardée à part dans votre profil." },
            ],
          },
          {
            titre: "Performances", icone: "horloge",
            points: [
              { titre: "Un site plus léger", large: true, liste: [
                ["Pages", "elles s'ouvrent à la demande."],
                ["Images", "elles ne retiennent plus la mémoire du téléphone."],
                ["Musique", "près de quatre fois plus légère."],
              ] },
            ],
          },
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
