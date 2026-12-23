# La Saison : événements éphémères

Raisonnement de conception : ce que fait cette partie du site, et pourquoi elle le fait ainsi. Pour travailler sur le projet, voir le [README](../../README.md).

## Pourquoi un onglet Saison

Les missions de Bodégué sont le rendez-vous de tous les jours ; elles ne
changent jamais. La Saison donne au site des **moments** : un événement daté,
avec son hôte, ses récompenses exclusives et une fin. Le premier est le
**Solstice Noir** (Noël dans Thalazur), du 01/12 au 25/12/2026, tenu par
**Mendares**.

L'onglet n'existe que pendant les dates d'une saison (`saisonDuJour`) : hors
événement, il disparaît de la navigation, et l'adresse `#/saison` dit
simplement qu'aucune saison n'est en cours.

## Ce que voit le joueur

- **Un calendrier de portes**, une par jour. La porte du jour s'ouvre d'un
  geste, sans condition : c'est la récompense de présence.
- **Un défi par jour**, qui suit un compteur de la partie comme une mission
  (ouvrir des boosters, descendre au Donjon, livrer Tafix…). Rempli, il se
  réclame ; pas rempli à minuit, il est perdu ; rempli et oublié, il est payé
  au passage.
- **Des paliers de défis réussis** : la récompense de l'assiduité.

### Porte et défi ne font pas le même métier

Le danger d'un calendrier à défis quotidiens, à côté de trois missions par
jour, est de donner deux listes de corvées. La porte et le défi sont donc
séparés : la **porte** paie la visite, le **défi** paie le fait d'avoir joué
ce jour-là. On peut ouvrir toutes ses portes en passant cinq secondes par
jour ; les paliers, eux, demandent de jouer.

### Le rattrapage

Avec une dizaine de joueurs, un calendrier troué fait décrocher pour le
reste du mois. Une **porte manquée** se rouvre, **une par jour** en plus de
celle du jour, jusqu'au **31/12** : du 26 au 31, six portes manquées au plus
(12/11/2026, Clément). Pas de veillée qui rouvrirait tout : passer le 31/12
suffirait alors à tout prendre, et la porte ne paierait plus la présence. Un
**défi manqué**,
lui, ne se rattrape pas : c'est ce qui garde sa valeur à la présence
quotidienne, et c'est pourquoi la récompense la plus rare (la quatrième carte
promo) est au palier de 20 défis sur 25 (cinq jours de marge).

### La prolongation des défis (23/12/2026)

Décision de Clément : les défis et la chasse aux Kobolds courent jusqu'au
**31/12** (`finDefis`), au lieu de s'arrêter avec la dernière porte du 25/12.
Les portes, elles, ne changent pas. Six défis s'ajoutent au barème (26 au
31/12), soit 31 en tout : le palier de 20 garde onze jours de marge. Du 26 au
31, Mendares parle avec la voix de la grâce, sauf pour saluer un défi rempli.

Le même jour, le défi du 23/12 passe de 5 à 4 commandes à Tafix. Un défi déjà
confié se juge sur la cible du barème du jour quand le type est le même
(`cibleDefi`, src/saison/regles.js) : `depart` ne bouge pas, donc les
commandes déjà livrées restent comptées, et qui en avait livré quatre peut
réclamer tout de suite. Le barème peut ainsi être corrigé en cours de journée
sans migration de la sauvegarde.

## Le barème du Solstice Noir (`src/config/saisons.js`)

| Portes | Récompense |
|---|---|
| Jours ordinaires (17) | de 20 à 80 PO, 680 PO en tout (40 en moyenne, variés le 19/11/2026) |
| 04, 11 et 18/12 (vendredis) | 1 booster au choix |
| 06, 13 et 20/12 (dimanches) | une carte promo (SAI-001 à 003) |
| 24/12, la veillée | 2 boosters au choix |
| 25/12, le Solstice | l'ensemble « Solstice Noir » : dos, bordure de classement, typographie |

| Défis | Récompense |
|---|---|
| Chaque défi réussi | 50 PO |
| 10 défis réussis | 1 booster au choix |
| 20 défis réussis | la quatrième carte promo (SAI-004) |

Les défis reprennent les types et les cibles des missions du jour, dans un
ordre fixé qui fait tourner les modes. Un défi impossible pour le joueur
(Reliquaire pas ouvert, pas assez de PNJ…) devient le défi de secours,
« Ouvrir 1 booster ».

`scripts/audit-saison.mjs` (dans `npm run audit`) rejoue le calendrier pour
quatre profils de présence :

| Profil | Équivalent boosters | Par jour | Part du revenu ordinaire | Cartes promo |
|---|---:|---:|---:|---:|
| Assidu | 22,1 | 0,88 | 21 % | 4 |
| Régulier (5 jours sur 7, 4 défis sur 5) | 17,9 | 0,72 | 17 % | 3 |
| Week-ends seulement (tous les jours à partir du 24) | 13,3 | 0,53 | 13 % | 2 |
| Arrivé le 15/12 | 16,3 | 0,65 | 15 % | 3 |

Le revenu ordinaire est le gain passif et les missions (4,2 boosters par
jour). L'audit échoue au-delà de 35 % pour l'assidu : l'événement est un
bonus, pas un second gain passif. Qui passe au moins une fois entre le 25 et
le 31/12 peut encore prendre la dernière porte, donc l'ensemble cosmétique.

## Le calendrier de l'Avent

La page n'est pas un calendrier mensuel : les **numéros sont dans le
désordre** et **chaque case a la taille de ce qu'elle cache** (une case
simple pour 40 PO, une case haute pour un booster, un carré pour une carte
promo ou la veillée, un grand carré au centre pour le Solstice). La
disposition est dans la configuration de la saison (`disposition`, une grille
de 8 colonnes au bureau et une de 4 au téléphone), vérifiée par les tests :
chaque porte y forme un rectangle plein.

Fermée, une porte ne montre que son **numéro** : la récompense est
**derrière**, dans une niche. À l'ouverture, le battant pivote sur sa
charnière gauche et la niche s'allume sur ce qu'elle contient (pièces,
booster, dos de la carte promo, dos de l'ensemble). Mouvement réduit : la
porte s'ouvre sans pivoter.

## L'extension Saison et les cartes promo

Les cartes promo vivent dans une extension à part, **Saison**, code **SAI**,
qui les regroupe toutes, saison après saison. Elle ne se vend pas en booster.
Une carte promo gagnée alors que l'extension n'a pas encore de roster n'est
pas perdue : elle attend dans la partie (`attente`) et entre dans la
collection dès que la carte existe (`verserAttente`).

Le roster vient du classeur `TCG - PROMO SAISON - Solstice 2026.xlsx`
(feuille « Cartes promo », une ligne par carte, le type en colonne) :
`npm run roster -- "TCG - PROMO SAISON - Solstice 2026.xlsx" saison`.

| N° | Carte | Obtention | Au Donjon |
|---|---|---|---|
| SAI-001 | Kobold du Solstice (PNJ, commune) | porte du 06/12 | intendant, part avec Main secourable et Galvaniser |
| SAI-002 | Coin du feu (Lieu, rare) | porte du 13/12 | source « Esprit du Solstice » : Apprentissage et Contrebande ; joue la musique du Solstice toute l'année |
| SAI-003 | Caisse de vin du Tratoë (Artéfact, peu commun) | porte du 20/12 | Endurci ; Mirko la rachète au prix d'une légendaire. Relique du Donjon pour tous du 01/12 au 31/12, possédée ou non, et seulement alors : elle revient avec le Solstice suivant (`reliques` de la saison, `reliquesPromo`, 02/12/2026) |
| SAI-004 | Mendares du Solstice (PNJ, légendaire) | 20 défis sur 25 | soigneur, part avec Double frappe et Soin |

**Statut « promo »** : l'extension a son onglet dans la bibliothèque (local,
il ne change pas l'extension courante que suivent la boutique et le
Comptoir), n'apparaît pas dans la boutique et reste hors des succès de
collection.

**Au Donjon, seulement chez qui les possède** (`cartesDonjon` rend les cartes
promo à part, `promo`) : compagnons, source de pouvoir, et reliques de ses
propres descentes. Elles ne sont jamais adversaire, rival, recrue, lieu d'un
étage ni relique chez un autre joueur. Conséquence acceptée : au donjon du
jour, les reliques d'un joueur qui possède la Caisse peuvent différer de
celles des autres (la carte des étages, elle, reste la même pour tous). Elles
partent aussi en expédition, sans jamais en être une trouvaille.

**Compétences d'origine par carte** : `roles-cartes.json` porte désormais,
en plus des rôles imposés, un geste et une technique d'origine par carte
(`competences`), lus par `origineCarte` (regles.js) et par la fiche
(`origine`, fiches.js).

**Mirko** (`RACHATS_SPECIAUX`, regles.js) : une relique qu'il paie au prix
d'un autre palier est toujours parmi ses deux offres. La Caisse, peu commune,
se vend comme une légendaire (44 PO au lieu de 18 au premier étage).

## L'ensemble cosmétique

Un « dos de carte » de boutique est un ensemble : le dos, une bordure autour
de la ligne du joueur au classement, une typographie pour son nom et son
titre (`COSMETIQUES`). Seul le dos existe dans le code ; la partie retient
l'ensemble gagné (`ensembles`), de quoi verser la bordure et la typographie
le jour où le classement saura les montrer. L'image
`public/dos/solstice-noir.webp` reste à livrer.

## Les règles (`src/saison/regles.js`)

**Sauvegarde.** `etat.saisons = { [id]: { portes, rattrape, defi, reussis,
paliers, ensembles, attente } }`, valeur par défaut `{}` dans `etatVide()` ;
aucune montée de schéma.

**Le jour** est le jour local, comme les missions : le passage se vérifie au
premier rendu, à minuit pile, chaque minute et au retour sur l'onglet
(`src/jeu/saison.js`). Le défi part du compteur au premier passage du jour.

**Deux appareils.** Portes, défis réussis, paliers et ensembles sont des
acquis : la fusion en fait l'union (`fusionnerSaisons`). Ce qui a été obtenu
des deux côtés depuis la dernière synchronisation a été payé deux fois et se
reprend : PO, boosters au choix, exemplaire de carte promo en trop.

**Essayer avant décembre.** En développement et sur l'aperçu, `?saison=AAAA-MM-JJ`
dans l'adresse fixe le jour de la saison pour l'onglet (`?saison=` l'efface).
Jamais en production.

## Ce qui viendra

- **La scène de Mendares** par Claude Design, comme la table de Bodégué : la
  page actuelle est une page de travail.
- **Des défis propres à la saison** (une salle du Solstice au Donjon, une veine
  de givre noir aux Mines…), pour que le défi ne soit plus seulement une
  mission de plus.
- **Ajouter une saison**, c'est une entrée de plus dans `SAISONS` : dates,
  portes, défis, paliers, hôte.

## La saison dans la version d'essai (18/11/2026)

La version d'essai en ligne (`npm run recette:boutique`, canal `boutique`)
affiche l'onglet Saison comme au premier jour de l'événement : le jour simulé
part du 01/12/2026 (`JOUR_ESSAI`, src/jeu/saison.js) et `?saison=AAAA-MM-JJ`
le change toujours. Un bandeau en tête de page (`EssaiSaison`,
src/routes/PageSaison.jsx) avance ou recule d'un jour, saute au premier ou au
dernier jour, remet le calendrier à zéro et mène au profil.

Rien de ce qui s'y joue ne rejoint la partie : la saison lit la partie (pour
les défis) mais n'écrit que dans un bac à sable, sur l'appareil
(`brume-thalazur:saison-essai-2`, src/jeu/Jeu.jsx) : le calendrier et les
cartes promo gagnées. Le site montre ces cartes par-dessus la partie
(`parDessus` : bibliothèque, Donjon) sans jamais les y écrire. Les PO, les
boosters et l'ensemble ne sont versés nulle part. Rien n'est donc
synchronisé vers le compte ni visible sur le site publié.

Dans la niche d'une porte ouverte, une carte promo se montre par sa face
(`FaceCarte`), et le dos gagné par son image. Ce dernier ne s'affichait pas :
la classe `dos` du retournement des cartes le cachait (corrigé le
18/11/2026, classes `ssn-face ssn-dos`).

Pour l'essayer, l'ensemble du Solstice (dos, bordure, typographie) est prêté
au profil comme s'il était gagné (`dosEssais`, `ornements` du contexte de
jeu). Le choix s'enregistre dans le profil, mais rien n'est versé : sur le
site publié, un dos ou un ornement non gagné n'a rien à montrer et le site
reprend le dos commun et une ligne sans ornement.

## L'ensemble du Solstice Noir (18/11/2026)

La dernière porte (25/12) verse l'ensemble `solstice-noir` (`COSMETIQUES`) :
le dos entre dans `dos.gagnes`, l'ensemble dans `saisons[id].ensembles`.
`ensemblesGagnes` (src/succes/classement.js) en tire la bordure et la
typographie, qui se portent au profil comme celles d'une collection
(`ornementsPossedes`).

- Dos : `public/dos/solstice-noir.webp`, la carte d'hiver Art déco livrée le
  18/11/2026 (1024 × 1536).
- Bordure : filet d'argent, fil rouge houx, vert sapin sous les chiffres, et
  aux coins le sapin, le houx et l'étoile du dos (`solstice-noir-coin.png`,
  détouré du dos).
- Typographie : Limelight pour le pseudo (argent), Marcellus pour le titre
  (rouge houx), toutes deux sous licence SIL Open Font License.

Règles Firestore : une bordure ou une typographie de collection n'est admise
au classement que si `achats/{uid}` la montre payée. Un ensemble de saison est
gagné dans la partie, que tient le navigateur : aucun serveur ne peut le
vérifier, `ornementValide` l'admet donc tel quel (liste `['solstice-noir']`).
Un joueur qui falsifierait sa partie pourrait le porter sans l'avoir gagné,
comme il pourrait déjà se donner le dos.

## Les portes du calendrier (19/11/2026)

Chaque case est une petite porte de bois peint (`--ssn-bois`) : panneau
mouluré, deux gonds de fer côté charnière, poignée de laiton. Au survol d'une
porte ouvrable, le battant s'entrouvre et la lumière filtre par la fente.

À l'ouverture, un grincement (`saison.porte.grincement`, src/son/banque.js),
puis, quand le battant s'est écarté, le son de la récompense. Son éclat suit
sa valeur (`forceDe`, src/routes/PageSaison.jsx) :

| Force | Récompense | Animation | Son |
|---|---|---|---|
| 1 | PO | lueur | `saison.porte.po` |
| 2 | boosters | lueur, 6 éclats | `saison.porte.sachets` |
| 3 | carte promo | rayons, 10 éclats, la carte jaillit | `saison.porte.carte` (sa rareté s'entend) |
| 4 | ensemble | rayons irisés, 18 éclats, éclair, la case tremble | `saison.porte.ensemble` |

Les sons sont des recettes de synthèse, comme ceux du Donjon : à valider à
l'oreille. Le mouvement réduit (profil) coupe rayons, éclats et secousse.

## La chasse aux Kobolds (19/11/2026)

Événement communautaire du Solstice, validé par Clément le 19/11/2026
(`communaute`, src/config/saisons.js).

**Au Donjon.** Du 01/12 au 31/12 (les jours de défis, prolongés le 23/12/2026), un Kobold du Solstice
(carte promo n° 1) peut se joindre à un combat : 20 % de chances par combat,
gardiens et élites compris, jamais aux mimiques, au plus un. C'est un
adversaire comme les autres, à la force de l'étage (décision de Clément : pas
de Kobold affaibli). Un combat peut donc compter cinq adversaires. Le tirage
n'a lieu que pendant la chasse : hors saison, une descente reste identique à
celle d'avant. Les Kobolds d'une descente comptent à sa fin, victoire ou
chute (`partie.stats.kobolds`, puis `saisons[id].kobolds`) ; jamais en mode
test.

**La jauge.** La somme des Kobolds de tous les joueurs connectés : chacun
tient sa ligne `communaute/{saison}/joueurs/{uid}` (`EcouteCommunaute.jsx`),
lue par une requête d'agrégation (somme et nombre de chasseurs). Ordres de
grandeur au 19/11 (10 joueurs actifs) : environ 270 Kobolds par jour, 6 500
à 7 000 sur l'événement.

| Palier | Seuil | Récompense |
|---|---|---|
| 1 | 500 | 2 tickets du Donjon infini |
| 2 | 1 500 | 2 boosters au choix |
| 3 | 3 000 | Kobold du Solstice rainbow |
| 4 | 5 000 | Titre « Fléau des Kobolds » |
| 5 | 7 500 | Coffre de Mendares : 3 boosters au choix et 5 tickets |

Le palier 5 dépasse volontairement la projection : c'est le défi. Un palier
se réclame (jusqu'au 31/12) par qui a dépensé 5 tickets de l'infini pendant
l'événement (`saisons[id].tickets`, décision de Clément : ne pas profiter du
collectif sans y avoir pris part). Le Coffre s'ouvre en grand (`Coffre`,
PageSaison.jsx) : chute, secousse, couvercle qui saute, halo, éclats,
boosters et tickets qui jaillissent, sons `saison.coffre.secousse` et
`saison.coffre.ouverture`.

**Triche.** La partie est tenue par le navigateur : bloquer l'export et
l'import ne protégerait de rien (la sauvegarde se modifie dans le navigateur,
et Firestore s'écrit directement avec la configuration publique du site).
Les règles bornent donc le débit : une ligne ne fait que monter, d'au plus
40 plus 3 par minute écoulée depuis le dernier envoi, et la vraie jauge
n'accepte d'écriture que du 01/12 (00 h, Paris) au 26/12 à minuit. Une ligne
aberrante s'efface à la main depuis la console Firebase.

**Version d'essai.** Elle lit et écrit `communaute/essai-<saison>` (à toute
date), jamais la vraie jauge, et peut simuler la jauge (600 à 8 000),
ajouter 5 tickets dépensés ou 25 Kobolds à son bac à sable.

**Fuite de la version d'essai, corrigée le 19/11/2026.** Le compte
synchronisait la partie vue à travers le bac à sable (cartes promo et
calendrier d'essai). Il lit désormais la partie elle-même (`etatPartie`), et
`purgerAvantSaisons` retire d'une partie, au chargement et à chaque fusion,
tout ce qui appartient à une saison pas encore ouverte (hors aperçu et
développement).


## La remise à zéro à l'ouverture (30/11/2026)

Une saison entrée dans une partie porte `cree`, le jour réel (jamais le jour
simulé de l'essai) où elle y est née. `purgerAvantSaisons` ne garde une
saison que si elle est née à son ouverture ou après : un essai de novembre
(portes, Kobolds, tickets, défis) est retiré même d'une partie qui ne revient
qu'en décembre, et les cartes promo ne restent que si une de leurs saisons
est valable. Le compte purge chaque côté avant de fusionner, puis le
résultat : un essai d'un appareil ne se mêle pas à la vraie saison d'un
autre. Les collections achetées en test (`reel` faux) ne comptent jamais sur
le site publié (`lireAchats`), et la jauge réelle n'accepte d'écritures
qu'à partir du 30/11/2026 23 h UTC (règles Firestore) : rien de l'essai
n'y figure.
