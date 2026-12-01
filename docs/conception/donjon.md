# Le Donjon

Raisonnement de conception : ce que fait cette partie du site, et pourquoi elle le fait ainsi. Pour travailler sur le projet, voir le [README](../../README.md).

## Le module

`#/donjon`. Deux donjons depuis le 30/09/2026 (`MODES`, `src/donjon/regles.js`) :

- **le donjon du jour** : trois étages, la même carte pour tous, **une
  descente par jour**, une **composition et une source imposées** (voir
  plus bas) ; son butin compte ×2,5 ;
- **le donjon infini** : une graine neuve à chaque descente, des étages sans
  fin, de plus en plus durs (les PV et l'ATQ des adversaires montent avec
  l'étage, sans plafond ; la part des élites plafonne à l'étage 12).
  Depuis le 06/10/2026 : **100 PO l'entrée** (depuis la 1.1.2, sous forme d'un **ticket** acheté à la boutique), **ni fuite ni remontée**,
  l'équipe descend jusqu'à tomber et rapporte **tout le sac**, sans plafond
  quotidien ; expérience ×0,5, sans la moitié retirée à la chute. Une défaite
  n'y coûte qu'un jour de repos, et c'est elle qui borne le nombre de
  descentes. Le plus grand nombre de gardiens vaincus fait le record
  (`donjon.recordInfini`).

### Le donjon du jour impose son équipe (06/10/2026)

À la première visite du jour, `compositionDuJour` (regles.js) tire quatre
rôles (deux fois le même au plus) et un lieu parmi les cartes **disponibles**
du joueur (ni en expédition, ni au repos). La graine est la même pour tous ;
le résultat dépend de la collection, il est donc toujours faisable. Il est
figé dans `donjon.imposition` jusqu'au lendemain : envoyer des cartes en
expédition ne le fait pas changer (on peut les rappeler). Depuis le
09/10/2026, s'il ne peut plus être rempli — lieu imposé sorti de la
collection par un STAR RESET, compagnons d'un rôle au repos après une chute
à l'infini — il est retiré au sort sur ce qui reste (`impositionTenable`) ;
il bloquait le donjon du jour jusqu'au lendemain, avec un faux « Lieu en
expédition ». La préparation n'affiche que les rangées
des rôles imposés, chacune avec son quota, et la source est posée d'office.
Sans aucun lieu dans la collection, le donjon du jour est grisé (« Découvrez
un lieu dans un booster pour profiter du donjon du jour ») et l'infini est
choisi d'office.

Une équipe imposée est plus faible que celle qu'on aurait choisie : sur
300 descentes, trois gardiens 15 % au lieu de 30 % et butin divisé par deux
pour un débutant (18 cartes), 48 % au lieu de 62 % et butin −25 % pour une
collection moyenne (45 cartes, niveau 25). Le butin du jour est passé de ×2
à ×2,5 pour compenser.

### Les rôles imposés à la main

Le rôle d'une carte vient de son archétype (`rep1` du roster, `roleDe`). Pour
en changer un sans toucher au roster (produit par `npm run roster`), on
l'inscrit dans `src/donjon/roles-cartes.json` : clé « extension:identifiant »,
valeur le rôle. `roleCarte(c)` lit ce fichier avant l'archétype ; un test
vérifie que chaque entrée désigne une carte et un rôle connus.

Dans les deux cas, on y descend avec quatre compagnons de sa collection et une source de pouvoir ;
on en remonte avec du butin, que la bourse convertit en PO. Deux prototypes
autonomes ont précédé l'intégration (hors dépôt, dans `Claude outputs`).

Les règles sont dans `src/donjon/regles.js`, sans React ni navigateur ;
`src/donjon/Donjon.jsx` affiche et anime. Les tests
(`tests/donjon.test.js`) rejouent des descentes entières au pilote
automatique.

### Ce que la collection y apporte

- **Les alliés** sont les PNJ possédés (case normale remplie) dont le premier
  repère n'est ni Créature, ni Animal, ni Criminel.
- **Le rôle vient de l'archétype** (`roleDe`) : Paladin, Lancier, Infantrie
  lourde font un garde ; Archère, Éclaireur, Rôdeur un tireur ; Médecin,
  Clerc, Shaman un soigneur ; Sorcier, Magicien un mage ; Souverain, Prince,
  Barde un meneur ; Guerrier, Assassin, Barbare, Moine un frappeur — les
  classes de D&D gardent leur emploi, le moine frappe et ne soigne pas.
  Ceux qui bâtissent (Forgeronne, Ingénieur, Artisan, Charpentier,
  Architecte…) font un **artificier**, qui dresse un rempart devant l'équipe ;
  ceux qui nourrissent (Cuisinier, Aubergiste, Intendant, Brasseur, Porteur)
  un **intendant**, qui ravitaille tout le monde et rend les repos meilleurs.
  Le reste — gueux, marins, voyageurs, scribes — devient **débrouillard**, qui
  augmente le butin : aucune carte n'est inutile.
- **Le palier fixe les PV et l'ATQ**, et ajoute à l'initiative.
- **Les adversaires** sont les Créatures, Animaux et Criminels du roster, et,
  pour deux sur cinq, des **PNJ rivaux** : ceux des factions qui ne sont pas du
  côté des joueurs (`FACTIONS_AMIES` : Troupe, Caravane, Aventurier). Un rival
  porte le rôle et la capacité de son archétype, comme un compagnon — un
  médecin adverse soigne les siens, un garde adverse provoque — et joue comme
  le pilote automatique. Jamais une carte de l'équipe en face d'elle-même.
- Les salles sont les **Lieux** du roster, les reliques ses **Artéfacts**. Une
  extension qui ouvre peuple le donjon sans une ligne de code.

Le classement par repère est mécanique : un PNJ légendaire du camp d'en face
dans la campagne peut se retrouver allié s'il n'est pas classé Criminel. C'est
le roster qui fait foi ; pour exclure une carte, la reclasser.

### La préparation, et le lexique

Chaque vignette porte la carte, puis deux lignes de hauteur fixe : le
mot-clé du rôle et les chiffres (PV, ATQ, INI). Le texte des capacités n'y
figure plus : sa longueur variait d'une carte à l'autre et désalignait la
grille. Il est au **lexique**, que le bouton Lexique ouvre en préparation comme en
combat : chiffres, rôles et capacités, traits des adversaires, états.

### La carte d'un étage

Inspirée de Slay the Spire : sept rangs, quatre sentiers qui descendent en
dérivant d'une colonne au plus et se rejoignent là où ils se croisent. Le
premier rang est un combat, le quatrième surtout des trésors, le dernier un
repos avant le gardien. On voit le genre et le lieu de chaque salle, jamais
ce qu'elle cache. Tirée d'une graine faite de la date : deux joueurs ont le
même étage, et peuvent en parler.

### Les rencontres et les trésors, revus (1.1.0, 02/11/2026)

**Le coffre piégé quitte les rencontres « ? ».** Le coffre moussu (65 % de
PO, 35 % d'aiguille empoisonnée à 3 PV par étage pour chacun) était un
piège sans lecture : les simulations du 01/11 concluaient « ne jamais
l'ouvrir », et le pilote de l'audit, qui l'ouvrait toujours, y perdait des
équipes en profondeur. Le risque des coffres passe dans les salles au trésor,
où il se combat au lieu de se subir.

**Les mimiques.** Une salle au trésor sur quatre (`MIMIQUE.chance`) est une
mimique : un combat contre un seul adversaire, hors collection, en trois
tailles dont le poids suit l'étage (`poidsMimiques`) :

| Mimique | Stats d'un adversaire | INI | Butin (× échelle) | Relique | XP par étage |
|---|---|---:|---:|---:|---:|
| Petite | peu commun ×2 | 7 | 12 | 20 % | 2 |
| Vorace | rare ×2,4 | 8 | 20 | 55 % | 3 |
| Ancienne | légendaire ×2,8 | 8 | 32 | toujours | 5 |

Un trésor vaut 5 à 8 × échelle : la petite rend environ deux trésors, l'ancienne
cinq et une relique. La relique se porte comme celle d'une élite : la mimique
s'en sert tant qu'elle est debout. Au donjon du jour, on peut la fuir comme un
combat ordinaire.

Les mimiques sont des **cartes hors collection** : palier d'affichage `hors`
(`HORS_COLLECTION`, src/config/tiers.js), cadre gris, aucune encoche, absent
de `TIERS` donc de la bibliothèque, des boosters et du Comptoir. Leurs
illustrations sont livrées avec le site, dans `public/donjon/mimiques/`
(`mimique-petite.webp`, `mimique-vorace.webp`, `mimique-ancienne.webp`,
720 × 1080) ; sans image, la carte montre son monogramme. Prompts Sora :
`docs/conception/prompts-mimiques.json` (styles Pâte à modeler, Digital,
Clair-obscur, cadrage du bestiaire).

**Mirko rachète une relique.** Rencontre rare (`poids` 0,25 contre 1 aux
autres, soit une rencontre sur vingt environ), seulement si l'équipe porte
une relique. Mirko en désigne deux au plus et paie
`RACHAT_MIRKO` = 2 fois ce qu'elle rapporterait vendue mains pleines. La
relique part avec ses bonus (`retirerRelique`, l'inverse de
`prendreRelique`) : le but n'est pas l'or mais **la place**. Huit reliques
au plus, et au-delà une relique trouvée part au sac : se délester d'une petite
relique, c'est garder une place pour une meilleure (décision de Clément,
02/11/2026). Le prix reste donc modeste, surtout à l'infini.

À l'écran, le portrait de Mirko remplace la carte du lieu (champ `portrait`
de la rencontre, aussi pour les onguents). Les reliques qu'il propose de
racheter s'affichent en cartes, avec ce que l'équipe perd et le prix ; dessous,
les autres reliques de l'équipe, en petites cartes, à la place des PV, qui
n'ont rien à voir avec l'affaire.

**L'écho montre ce qu'il promet** (03/11/2026). On l'ignorait toujours, faute
de savoir ce qu'il y avait à gagner. La relique est désormais tirée avant le
choix et montrée en carte (« La voix vous promet… Elle ment parfois. ») ; la
voix tient parole une fois sur deux, sinon le piège reste (4 PV par étage à un
compagnon).

**Fréquences** (mesure du 03/11/2026, chemin au hasard, 20 000 étages) : un
peu moins d'une salle sur cinq est une « ? », un chemin en croise 1,3 à 1,4,
au moins une dans 80 % des étages. L'autel est une « ? » sur cinq (19 % quand
Mirko peut racheter) : au moins un autel dans environ un étage sur quatre, et
dans à peu près 58 % des descentes du jour (trois étages).

Les rencontres se tirent désormais au poids (`tirerRencontre`). Une descente
sauvée sur l'ancien coffre au passage de la version revient sur la carte.

Mesure (audit, 400 descentes, premier choix toujours pris) : le donjon du jour
passe de 236 à 242 PO ; à l'infini, débutant 79 → 101 PO, moyen 129 → 137,
avancé 170 → 203, fort 408 → 512, surtout parce que le pilote de l'audit
ouvrait toujours le coffre piégé. Un joueur qui l'évitait déjà gagne moins que
ces écarts. Les mimiques font 4 % des défaites.

### Le combat

- **Initiative** : chaque unité a la sienne (rôle + palier). La frise du haut
  donne l'ordre du tour ; à égalité, l'équipe passe devant.
- **À son tour**, un compagnon attaque ou emploie la capacité de son rôle —
  provocation, frappe lourde, tir visé, soin, vague de brume, galvaniser,
  coup bas, rempart, ravitaillement — qui se recharge ensuite quelques tours.
  Le joueur choisit le geste, puis la cible.
- **La brume qui monte** : passé le dixième tour, chaque tour ajoute 20 % aux
  dégâts des deux camps (`brume`, `BRUME_TOUR`). Un soigneur resté seul se
  soignait plus vite qu'on ne le frappait ; comme on ne fuit pas seul, le
  combat ne finissait jamais. Aucun combat ne dure plus longtemps que la
  brume ne le permet ; une pastille violette l'annonce dans la frise.
- **Adversaires** : le fourbe achève le plus faible, le rapide agit tôt, le
  coriace encaisse. Le gardien balaie toute l'équipe tous les trois tours.
- **Combat automatique** : trois stratégies (concentrer, abattre la menace,
  prudence), et trois vitesses. On reprend la main en repassant en Manuel.
- **Fiches** : survoler une carte (la toucher, au téléphone ; la focaliser, au
  clavier) ouvre sa fiche : PV, ATQ, initiative, rôle ou trait, capacité et
  recharge. Sous chaque carte, l'étiquette nomme déjà la capacité.
- **Animations** : l'attaque de base fond sur sa cible ; chaque capacité a la
  sienne — la frappe lourde prend son élan et fait trembler l'arène, le tir
  visé part en trait, le soin en orbe qui décrit un arc, la vague de brume
  balaie toute la rangée, la provocation et le galvanisme en anneaux, le
  balayage du gardien en vague rouge. Web Animations, sans bibliothèque.
  Coupées quand les animations sont réduites ; le jeu reste lisible par la
  frise et le journal.
- **Hauteurs fixes** : consigne, journal et gestes gardent la même place d'un
  tour à l'autre, l'arène ne bouge plus.

### Les rôles, rééquilibrés

L'audit du 28/09/2026 (`scripts/audit-donjon.mjs`, section « Ce que vaut un
rôle ») mesurait de 13 % (meneur) à 30 % (soigneur) de descentes complètes
pour trois peu communes et une carte du rôle ; le débrouillard ramassait
40 % des alliés sans identité. Après retouche, l'écart tient entre 20 et
29 % :

| Rôle | Avant | Après | Ce qui a changé |
|---|---:|---:|---|
| Meneur | 13 % | 20 % | Galvaniser : +3 ATQ (au lieu de +2), trois tours, recharge 2 |
| Mage | 14 % | 21 % | Vague de brume : ×1 (au lieu de ×0,75), recharge 1 |
| Débrouillard | 17 % | 21 % | Coup bas ×1,4 ; les artisans et les intendants en sortent |
| Soigneur | 30 % | 29 % | Soin : ATQ + 2 (au lieu de + 3) |
| Artificier | — | 21 % | Nouveau : Rempart, armure +3 à toute l'équipe, deux tours (retravaillé en 1.1.1, ci-dessous) |
| Intendant | — | 29 % | Nouveau : Ravitaillement, rend ATQ PV à toute l'équipe ; repos +25 % |

Les PNJ rivaux ont les mêmes rôles et s'en servent contre l'équipe.

### L'artificier, retravaillé (1.1.1)

Treize artificiers sur quatorze sont des communes (Zemek, peu commun, est le
seul au-dessus), et aucune carte rare ou légendaire du roster de La Troupe ne
peut l'être. Ensuite, initiative 3 : il jouait après presque tous les
adversaires, et son rempart couvrait la fin du premier tour et le deuxième,
dans des combats de 2,8 tours. Il était dans la moyenne au jeu normal, mais
dernier à l'infini (1,8 gardien en communes niveau 60, contre 2,2).

- **Passif « Ouvrage solide »** : les remparts qu'il pose tiennent trois tours
  au lieu de deux (`tenueRempart`). Le Rempart posé par une autre carte garde
  ses deux tours.
- **Deux remparts nouveaux, réservés à l'artificier** (`REMPARTS`) :
  - *Boule fumigène* : 50 % d'esquive pour toute l'équipe, recharge 2 ;
    étoilée, 60 % et recharge 1. L'esquive ne s'use pas en profondeur :
    c'est le rempart de l'infini. Elle **fixe** l'esquive à sa valeur, elle
    ne s'ajoute pas au Mirage (19/11/2026, Clément) : fumée étoilée, Forêt
    de Nakova et pochon de Kramach faisaient deux dés de suite, 72 %
    d'esquive (1 − 0,7 × 0,4), et l'équipe ne se faisait presque plus
    toucher. Un seul dé, la plus forte des deux : 60 % au plus ;
  - *Mur d'épines* : armure +2, et qui frappe se prend 100 % des dégâts qu'il
    fait, recharge 3 ; étoilé, armure +3, 150 %, recharge 2. Sans l'armure,
    le renvoi seul ne tenait pas (7 à 12 %) : les combats sont trop courts
    pour qu'il rembourse le tour perdu.

| Trois peu communes + un artificier peu commun | Descentes complètes | Infini (rares niv. 60, gardiens) |
|---|---:|---:|
| Avant (Rempart, sans passif) | 16 % | 4,1 |
| Rempart + passif | 23 % | 4,6 |
| Boule fumigène + passif | 22 % | 5,1 |
| Mur d'épines + passif | 22 % | 4,6 |

Repères à la même mesure : soigneur 23 %, intendant 23 %, frappeur 20 %,
référence (quatre peu communes au hasard) 18 %. Écartés : initiative 4 en
plus du passif (30 %, au-dessus du soigneur), armure indexée sur l'ATQ (l'ATQ
d'un artificier va de 3 à 8 : sans effet), rempart d'office à l'ouverture de
chaque combat (37 %).

### L'apprentissage

Une collection jeune n'a que des communes, et quatre communes tombaient une
fois sur deux dès l'étage 1 : le pire accueil possible. Tant que le joueur a
joué moins de `DONJON.apprentissage.jusqua` descentes (5), la descente est
adoucie : adversaires à 75 % de leurs PV et de leur ATQ, butin à 40 %. Les
deux remontent en ligne droite jusqu'au jeu normal (`apprentissage` dans
`regles.js`). Le facteur est figé à la descente, et l'expérience des cartes
n'est pas réduite : c'est le moment où une commune s'irise le plus vite.

| Collection de 8 cartes | Trois gardiens | PO créditées | XP par carte |
|---|---:|---:|---:|
| 0 descente (apprentissage) | 66 % | 57 | 76 |
| 5 descentes (normal) | 29 % | 73 | 42 |

Le butin reste sous le jeu normal malgré des descentes deux fois plus souvent
menées au bout : on apprend, on ne s'enrichit pas. L'écran de préparation
le dit, avec le nombre de descentes restant ; l'en-tête de la descente aussi.

**Compté en descentes, plus en boosters (07/10/2026).** Indexé sur les
boosters ouverts, l'apprentissage s'effaçait avant même la première descente :
le premier bêta-testeur en avait ouvert quarante dans sa première heure, gavé
par les succès, et a découvert le Donjon au niveau normal — défaite à l'étage 2
de l'infini, 100 PO d'entrée pour 18 rapportées, quatre cartes au repos.
Désormais chaque descente jouée, victoire ou chute, compte
(`stats.descentes`, `descentesJouees`), et le jeu normal arrive à la
cinquième. Une partie antérieure au compteur part de ses remontées : qui n'a
jamais remonté rejoue l'apprentissage.

### Au téléphone

Même seuil que le menu burger (720 px et moins, ou téléphone en paysage),
repris par `useDoigt()` dans `Donjon.jsx` et par la requête média de
`donjon.css`.

- **La carte est l'écran de base.** Le panneau latéral (aperçu, équipe,
  reliques) disparaît ; un bouton « Équipe x / y · n reliques » au-dessus de
  la carte ouvre une feuille avec l'équipe et les reliques. L'écran défile
  jusqu'à la prochaine salle accessible.
- **Un toucher sur une salle ouvre sa bulle** (genre, lieu, aide) avec un
  bouton « Y aller ». Un second toucher sur la même salle, ou sur le fond de
  la carte, la referme. Rien ne se lance sans le bouton : plus de salle
  prise par erreur.
- **Au combat, deux chiffres par carte** : l'attaque en ambre, les PV en vert
  (rouge sous un tiers). Badges, statuts et étiquettes sont masqués ; un point
  ambre signale un état en cours (provocation, galvanisation). Toucher une
  carte ouvre sa fiche complète, la toucher encore la ferme.
- **L'arène d'abord** : la frise, les adversaires, la consigne et l'équipe
  remplissent l'écran sous l'en-tête et y sont centrés ; l'écran s'y place à
  l'entrée du combat. Le combat automatique, la vitesse, le lexique et la
  fuite sont en dessous, en faisant défiler.

### Les soins, réduits (30/09/2026)

Chaque étage se terminait sur un repos à +50 %, la halte entre deux étages
rendait encore un quart des PV, et un repos de hasard s'ajoutait sur un chemin
sur quatre : l'usure ne comptait plus. Désormais (`SOINS`) :

| Soin | Avant | Après |
|---|---:|---:|
| Repos (avant le gardien, et de hasard) | +50 %, tombés à 35 % | +30 %, tombés à 25 % |
| Repos de hasard (poids du tirage) | 8 | 4 |
| Halte entre étages | +25 %, tombés à 25 % | tombés à 15 %, rien pour les autres |
| Source « Boire » | +40 % | +25 % |

Mesuré (`node scripts/audit-donjon.mjs 800`, équipe type, Concentrer) : trois
gardiens dans 30 % des descentes au lieu de 42 %, 76 pièces de base par
descente au lieu de 99.

### Remonter ou descendre

Après chaque gardien, on remonte avec tout le sac, ou l'on descend. On peut
aussi remonter après n'importe quelle salle. Avant de descendre, l'équipe
souffle : les tombés se relèvent à un quart de leurs PV.

**Fuir coûte cher** : deux cinquièmes du sac, un sixième des PV de chacun, et
le compagnon le plus mal en point reste derrière pour couvrir la retraite — il
quitte l'expédition. La recrue ramassée en chemin n'est pas choisie (09/10/2026) :
ramassée à mi-PV, c'était presque toujours elle, et elle partait en
convalescence et en expérience sur une carte qu'on ne possède pas forcément. On ne fuit ni un gardien, ni seul.

**Convalescence**, à la manière de Darkest Dungeon. Si l'équipe tombe, il ne
reste qu'un quart du sac, et ses cartes restent au repos **un jour par étage
atteint** ; un compagnon laissé derrière dans une fuite, un jour. Une carte au
repos ne peut pas redescendre avant la date affichée sur sa vignette
(`etat.donjon.convalescence`, « extension:carte » → date de retour). La recrue
ramassée en chemin n'est pas au joueur, elle n'est pas comptée. Le mode test
affiche la convalescence sans l'appliquer.

### La lisibilité (06/10/2026)

L'interface écrivait ce qu'elle devait montrer : 753 mots et trois écrans de
haut pour préparer une descente. Audit et maquette dans le projet
(`claude/audit-lisibilite-donjon.md`) ; les icônes viennent de Claude Design
(24 tracés ajoutés à `Icone.jsx` : neuf rôles, ressources, commandes).

- **Préparation** : les modes en pastilles chiffrées (le détail est au
  survol et dans « Comment ça marche », ouvert d'office à la première
  descente) ; une rangée par rôle avec son icône, son quota et ses stats de
  base lues une fois ; sous chaque carte, le niveau, l'étoile et seulement
  les stats qui s'écartent de la base. Une **barre d'équipe** collée en bas
  porte les quatre emplacements (marqués du rôle attendu au donjon du
  jour ; toucher une carte posée la retire), la source et le bouton de
  départ. Au donjon du jour, la source imposée n'est plus une section : elle
  est dans la barre. 753 → ~320 mots (surtout des noms de cartes).
- **Entre les salles** : pas d'écran sans décision. Une victoire ordinaire
  sans relique, un trésor sans relique et un repos reviennent à la carte
  avec un bandeau (« Victoire · +11 PO »). Restent à l'écran : relique
  gagnée, rencontre, sortie d'étage, fin. Le butin se lit en **PO** pendant
  toute la descente (`poDuButin`), les pièces au survol.
- **Combat** : plus de consigne écrite ; la carte active, le liseré des
  cibles et une pastille « à vous » suffisent. Les gestes sont une icône, un
  nom et un chiffre (la description au survol). Le pilotage tient sur une
  ligne : Auto (qui revient à la dernière stratégie), la stratégie en
  liste, la vitesse en un bouton qui tourne, le lexique, Fuir.
- **Fin** : quatre chiffres clés, puis l'équipe et la source en portraits,
  avec l'expérience en jauge, la chute (carte grisée et inclinée) et le
  repos en icône ; les reliques en pastilles.

### Le son (06/10/2026)

Bruitages, nappes de lieu et musique orchestrale : voir [son.md](son.md).

## L'expérience des cartes

Pour ne pas toujours emmener ses légendaires : chaque carte qui descend
gagne de l'expérience et monte de niveau (`src/donjon/experience.js`,
`etat.xp`, « extension:carte » → `{ xp, irisee, cent }`).

- **Gain** : à chaque combat remporté, toute l'équipe — tombés compris —
  reçoit un point par adversaire et par étage, trois pour une élite, cinq par
  étage pour le gardien. Une défaite n'en laisse que la moitié ; le compagnon
  laissé derrière dans une fuite garde ce qu'il avait appris. La recrue
  ramassée en route en prend la moitié (`XP_RECRUE`, 1.1.2), marquée
  `recrue` dans le bilan, et seulement si le joueur possède la carte : sinon
  un palier rainbow lui offrirait un exemplaire jamais tiré. Elle n'entre pas
  dans la moyenne qui fait apprendre la source.
- **Courbe** : passer du niveau n à n + 1 coûte 5 + n points. Une descente
  rapporte en moyenne 45 points à chaque compagnon, 104 si elle va au bout.

  | Niveau | Points cumulés | Descentes moyennes |
  |---:|---:|---:|
  | 20 | 285 | ~6 |
  | 30 | 580 | ~13 |
  | 40 | 975 | ~22 |
  | 50 | 1 470 | ~33 |
  | 100 | 5 445 | ~120 |

- **Palier d'irisation**, d'autant plus bas que la carte est modeste :
  niveau 20 pour une commune, 30 une peu commune, 40 une rare, 50 une
  légendaire. La carte gagne sa version irisée ; si on la possède déjà, des PO
  (60, 120, 240, 480 selon le palier). Une commune s'irise en trois jours de
  deux descentes, une légendaire en deux semaines : c'est l'incitation à
  varier.
- **Niveau 100** : un sachet offert de l'extension de la carte, environ deux
  mois de jeu régulier avec elle.
- **En combat**, un niveau ajoute un peu : +1 PV tous les 10 niveaux, +1 ATQ
  tous les 25. Une commune au niveau 100 (+10 PV, +4 ATQ) rattrape une
  légendaire neuve sans la dépasser de beaucoup.
- **Deux appareils** : les points s'additionnent comme des compteurs, les
  paliers payés restent acquis dès qu'un côté les a notés.

Le niveau se lit sous chaque vignette de la préparation, avec une fine barre
vers le niveau suivant ; le bilan de fin de descente détaille les points
gagnés, les niveaux franchis et les récompenses.

**La rainbow se voit au Donjon** (1.1.0). Les vignettes du Donjon montraient
toujours la version normale. Une carte dont le joueur possède la rainbow
s'affiche désormais dans cette version (`CarteDJ`, prop `rainbow`) : à la
préparation, dans la barre d'équipe, en combat et au bilan, où une carte
irisée par l'expérience prend aussitôt sa nouvelle robe. Jamais pour un
adversaire, même tiré d'une carte possédée. La vignette ne bascule pas sous le
pointeur : l'irisation y dérive seule, lentement (`dj-iris-derive`,
donjon.css), et s'arrête en mouvement réduit. Les textes du Donjon disent
« rainbow » et « booster », plus « irisée » ni « sachet ».

## Les animations (01/10/2026)

Chaque compétence a son animation, et chaque version étoilée une surcouche
irisée (`src/donjon/animations.js`, `src/styles/donjon-animations.css`).
Elles ont été conçues par Claude Design d'après
[le brief](brief-animations-donjon.md), puis branchées sans réécriture :

- `animerGeste(u, geste, cible)` joue avant que les règles ne tranchent ; un
  coup sur un allié voilé joue l'esquive à la place ;
- après les règles : le renvoi de la garde haute (`resoudre` rend
  `renvoi`), puis les chutes et relèves de l'action (la pose « à terre » est
  portée par `.dj-carte`, comme la chute animée, pour qu'elle prenne le
  relais sans saut) ;
- entre deux mains : le saignement et le piège (`C.notes` porte `evt` et
  `uid`) ;
- les états (saignement, marque, piège, voile, garde haute, bouclier,
  provocation, galvanisé, rempart) ont un calque sur la carte, sans texte,
  lisible au téléphone : classes `etat-*` sur `.dj-u`, `etat-rempart` sur
  le rang.

Les chiffres flottants restent ceux des règles (`montrer`) : le module les
coupe pour ne pas les doubler. En mouvement réduit, un fondu seulement, et
les états restent immobiles.

Les pouvoirs ont suivi ([second brief](brief-animations-pouvoirs.md)) :
`animerPouvoir(ev)` pour chaque événement de `resoudre`, de `debutDeTour`
et de la victoire (teinte du type de lieu, ou gemme de relique, rouge chez
l'adversaire) ; `animerSource` annonce la source en début de combat (le nom
du pouvoir est passé en `pouvoir`) ; `animerRelique` joue la relique
portée, prise ou vendue. Le rang adverse porte `.porte-relique` tant que la
relique est en jeu. `tenueAnnonces` prolonge le seul texte des annonces en
vitesse ×2 et ×4, sans retarder le combat. Au téléphone, les écrans de
rencontre et de résultat mettent le lieu en vignette et gardent leurs
boutons en bas de l'écran, au-dessus du menu.

## Sources de pouvoir et artéfacts (01/10/2026)

**Plus d'artéfact au départ.** On ne choisit plus un artéfact de sa collection :
les artéfacts se gagnent en bas. À la place, on choisit une **source de
pouvoir**, l'un de ses Lieux (obligatoire dès qu'on en possède un). Les règles
sont dans `src/donjon/pouvoirs.js`.

**La préparation** range les compagnons **une rangée par rôle**, qui défile à
l'horizontale : au doigt, carte par carte (scroll-snap) ; à la souris, en
survolant le bord de la rangée (l'aimantation est suspendue le temps du
survol), ou d'un clic sur ce bord. Les lieux ont leur rangée, avec le nom de
leur pouvoir et ses effets sous chaque carte.

### Les mécaniques

Tous les pouvoirs passent par une trentaine de mécaniques (`MECANIQUES`) :
ATQ, PV, INI, armure, critiques, soins, vol de vie, épines, coup de grâce,
chasse au gros, régénération, bivouac, relève, butin, expérience, première
salve, retranchement, brume familière, saignement, esquive, recharges,
repérage, vengeance, dernier carré, charge, bonne fortune, bonne table, défi,
endurci. Chacune a une base (sa valeur pour une commune au niveau 1) et un
plafond, appliqué à la somme de tout ce que porte un camp. Les mécaniques de
butin, d'expérience ou de repos ne servent à rien chez l'adversaire.

### La source de pouvoir

Chaque lieu a son pouvoir, **et aucun n'a le même** : une mécanique pour une
commune ou une peu commune, deux pour une rare, trois pour une légendaire (un
lieu d'une future extension sans entrée en reçoit une tirée de son
identifiant). Force = base × rareté (commune 1, peu commune 1,5, rare 2,
légendaire 2,5 ; un pouvoir à plusieurs mécaniques les paie ×0,7 chacune) ×
niveau du lieu (×1 au niveau 1, ×2 au niveau 100) × étoile (×1,5).

- **Le niveau** : le lieu gagne de l'expérience avec l'équipe qu'il
  accompagne (la moyenne des compagnons), et s'entraîne avec ses doublons
  comme toute carte.
- **L'étoile** : une rainbow en trop du lieu étoile sa source (la ligne
  `source` de la fiche, voir fiches.js). Le lieu porte alors l'étoile dans la
  collection, et la pastille « STAR » au Donjon. STAR RESET vaut aussi.
- **Le volet « Source de pouvoir »**, à gauche de la carte agrandie d'un lieu,
  montre le pouvoir à son niveau, ce qu'il sera au niveau 100, et l'étoile.
- Les effets sont **figés au départ** dans la partie (`partie.source`) ; un
  lieu en expédition ne peut pas servir de source. À l'infini, la source
  n'est exigée que si un lieu est **disponible** : tous en expédition, on
  descend sans source, comme un joueur qui n'en a pas (`manqueSource`). En
  retour, le lieu source d'une descente en cours ne part pas en expédition
  (`auDonjon`, src/expeditions/regles.js) : il gagnait l'expérience des deux
  côtés.

| Lieu | Rareté | Pouvoir | Niveau 1 | Niveau 100 ★ |
|---|---|---|---|---|
| Le squale gris | commune | Cale de contrebande | butin +10 % | butin +30 % |
| Tente militaire | commune | Retranchement | armure +1 au premier tour de chaque combat | armure +4 au premier tour de chaque combat |
| Restaurant militaire | commune | Gamelle chaude | rend 5 % des PV max après chaque victoire | rend 15 % des PV max après chaque victoire |
| Yourte de la steppe | commune | Hospitalité des steppes | les repos soignent +40 % | les repos soignent +120 % |
| Camp de mercenaires | commune | Lames à louer | +1 ATQ | +3 ATQ |
| Forêt rongée | commune | Épines rongées | 20 % de chances de faire saigner (2 tours) | 60 % de chances de faire saigner (2 tours) |
| Port du nord | commune | Vent du large | +1 INI | +3 INI |
| Ruelle Sombre | commune | Coup dans le dos | 10 % de coups critiques (dégâts ×2) | 30 % de coups critiques (dégâts ×2) |
| Chez Trabin | commune | Tournée de Brazuk | +2 PV max | +6 PV max |
| Poste de garde du désert | commune | Boucliers du poste | armure +1 | armure +2 |
| Collines des géants | commune | Chasse aux géants | +25 % de dégâts sur les élites et les gardiens | +75 % de dégâts sur les élites et les gardiens |
| Plage de l'arrivée | commune | Rescapés | après une victoire, les tombés se relèvent à 7 % de leurs PV | après une victoire, les tombés se relèvent à 21 % de leurs PV |
| Mines d'Azar | commune | Filon de reliques | +10 % de chances de trouver une relique | +30 % de chances de trouver une relique |
| Arène de Riddobo | commune | Clameur de l'arène | +25 % de dégâts au premier tour de chaque combat | +75 % de dégâts au premier tour de chaque combat |
| Fumerie de Kramach | commune | Volutes apaisantes | rend 2 % des PV max à chaque tour | rend 5 % des PV max à chaque tour |
| Désert des cauchemars | commune | Cauchemars | en début de combat, 2 dégâts à chaque adversaire | en début de combat, 6 dégâts à chaque adversaire |
| Poste frontière du col | commune | Vétérans du col | −5 % de dégâts reçus | −15 % de dégâts reçus |
| Lac Süurin | commune | Eaux du Süurin | soins +25 % | soins +75 % |
| Salle de jeux Kobold | commune | Coups de dés | expérience +15 % | expérience +45 % |
| Observatoire Sud | peu commune | Lunettes de l'observatoire | le premier coup de chaque combat marque sa cible (+90 % de dégâts, 2 tours) | le premier coup de chaque combat marque sa cible (+100 % de dégâts, 2 tours) |
| Bastion de l'Ordre | peu commune | Discipline de Vorsak | −30 % de dégâts reçus des gardiens | −50 % de dégâts reçus des gardiens |
| Triple-Socle | peu commune | Trois appuis | les recharges baissent 75 % plus vite | les recharges baissent 75 % plus vite |
| Grand Marais | peu commune | Enfants du marais | la brume se referme 5 tours plus tard | la brume se referme 6 tours plus tard |
| Forêt de Nakova | peu commune | La forêt est la forêt | 12 % de chances d'esquiver un coup | 30 % de chances d'esquiver un coup |
| Site en construction | peu commune | Fondations | le dernier debout frappe +180 % plus fort | le dernier debout frappe +300 % plus fort |
| Cabinet du Dr Deutenik | peu commune | Transfusion | rend 9 % des dégâts infligés en PV | rend 25 % des dégâts infligés en PV |
| Azar | peu commune | Sang d'Azar | +2 ATQ aux autres chaque fois qu'un des leurs tombe | +4 ATQ aux autres chaque fois qu'un des leurs tombe |
| Olionde | peu commune | Ronces d'Olionde | renvoie 45 % des dégâts reçus | renvoie 60 % des dégâts reçus |
| Tente du Haut Commandement | peu commune | Ordre d'achever | +150 % de dégâts sur une cible sous 35 % de PV | +250 % de dégâts sur une cible sous 35 % de PV |
| Prison Secrète | rare | Interrogatoire | 28 % de chances de faire saigner (2 tours) ; +140 % de dégâts sur une cible sous 35 % de PV | 60 % de chances de faire saigner (2 tours) ; +250 % de dégâts sur une cible sous 35 % de PV |
| Soldestin | rare | Soleil de Soldestin | rend 2 % des PV max à chaque tour ; soins +35 % | rend 6 % des PV max à chaque tour ; soins +100 % |
| Éklénor | rare | Garde d'Éklénor | +1 ATQ ; +1 INI | +4 ATQ ; +4 INI |
| Grandes Ruines Centrales | rare | Mémoire des ruines | +14 % de chances de trouver une relique ; expérience +21 % | +40 % de chances de trouver une relique ; expérience +63 % |
| Temple de la Paix | rare | Paix du temple | rend 7 % des PV max après chaque victoire ; après une victoire, les tombés se relèvent à 10 % de leurs PV | rend 21 % des PV max après chaque victoire ; après une victoire, les tombés se relèvent à 29 % de leurs PV |
| Valkarth | rare | Remparts de Valkarth | armure +1 ; renvoie 42 % des dégâts reçus | armure +3 ; renvoie 60 % des dégâts reçus |
| Temple Panthéonique | légendaire | Tous les cultes | soins +44 % ; −9 % de dégâts reçus ; après une victoire, les tombés se relèvent à 12 % de leurs PV | soins +100 % ; −26 % de dégâts reçus ; après une victoire, les tombés se relèvent à 37 % de leurs PV |
| Palais de Dispater | légendaire | Faveur de Dispater | 18 % de coups critiques (dégâts ×2) ; rend 11 % des dégâts infligés en PV ; en début de combat, 4 dégâts à chaque adversaire | 50 % de coups critiques (dégâts ×2) ; rend 25 % des dégâts infligés en PV ; en début de combat, 10 dégâts à chaque adversaire |

### Les artéfacts

Chaque artéfact garde son bonus de PV et d'ATQ, et reçoit **un pouvoir**
(deux pour les légendaires) :

| Artéfact | Rareté | Pouvoir |
|---|---|---|
| Sacoche de bille | commune | butin +10 % |
| Poignée de Skarn | commune | 10 % de coups critiques (dégâts ×2) |
| Brazûk ai Kazûk | commune | rend 2 % des PV max à chaque tour |
| Pochon de Kramach | commune | 8 % de chances d'esquiver un coup |
| Tian | commune | −5 % de dégâts reçus |
| Rune Goliath | commune | armure +1 |
| Écaille de Ver Pourpre | commune | renvoie 30 % des dégâts reçus |
| Sceau de Valéran | peu commune | +2 INI |
| Carte de Thalazur | peu commune | +15 % de chances de trouver une relique |
| Coutille de géant du feu | peu commune | en début de combat, 3 dégâts à chaque adversaire |
| Médaille de dompteur d'auroch | peu commune | +38 % de dégâts sur les élites et les gardiens |
| Relique des profondeurs | peu commune | rend 9 % des dégâts infligés en PV |
| Marque de Vorsak | peu commune | le premier coup de chaque combat marque sa cible (+90 % de dégâts, 2 tours) |
| Laelsíleth | rare | +200 % de dégâts sur une cible sous 35 % de PV |
| Tête Mécanique | rare | armure +3 au premier tour de chaque combat |
| Vif Écaille | rare | +50 % de dégâts au premier tour de chaque combat |
| Duo de larme | légendaire | soins +44 % ; après une victoire, les tombés se relèvent à 12 % de leurs PV |
| Hakaihane | légendaire | 35 % de chances de faire saigner (2 tours) ; 18 % de coups critiques (dégâts ×2) |

**Portés par les adversaires.** Une salle d'élite (une fois sur deux, plus avec
la bonne fortune) et chaque gardien gardent une relique : **les adversaires
s'en servent** (PV, ATQ, INI et pouvoir) et la victoire la rend à l'équipe.
Elle est annoncée au-dessus de leur rang (« Ils portent… ») et dans le
journal. Les trésors et l'écho en donnent encore, sans combat.

**Ce qui borne l'empilement.**

- ~~Entre reliques, une même mécanique ne compte qu'une fois~~ : depuis le
  19/11/2026, les reliques **s'additionnent**, doublons compris (décision de
  Clément : les doublons étaient gâchés). Mesure à 120 descentes infinies :
  un gardien de plus en médiane chez les profils avancé et fort, 5 à 12 %
  de PO en plus, Donjon du jour inchangé. Le plafond de l'esquive passe de
  30 à 60 %, celui de la boule fumigène étoilée : Forêt de Nakova étoilée
  niveau 100 (30 %) et quatre pochons de Kramach l'atteignent, soit 0,1 %
  des descentes à huit reliques (un pochon a 6,4 % de chances par relique) ;
- **huit reliques au plus** (`RELIQUES_MAX`) : au-delà, elles partent au sac,
  en pièces ;
- les plafonds des mécaniques.

Sans ces bornes, le donjon infini empilait des centaines de reliques, et une
équipe passait l'étage 370 sans tomber. Le record mesuré revient à 13
gardiens, comme avant.

**Autres corrections.** Une première salve peut finir un combat avant le premier tour
(`prochain` rend null, l'interface conclut). Si les deux camps tombent en
même temps (des épines ou une garde haute achèvent le dernier qui frappe),
c'est une défaite.

### Ce que ça pèse

`node scripts/audit-donjon.mjs`, section « Sources de pouvoir », 400
descentes par cas, collection de 18 au hasard :

| Cas | Trois gardiens |
|---|---:|
| Sans source | 27 % |
| Avant (artéfact de la collection au départ) | 30 % |
| Source tirée au hasard dans la collection | 39 % |
| Communes | 27 à 45 % |
| Rares | 33 à 53 % |
| Légendaires | 59 à 64 % |
| Niveau 100 étoilé | jusqu'à 92 % (Palais de Dispater) |

Quelques pouvoirs pèsent peu sur les descentes complètes : brume familière,
recharges, dernier carré et coup de grâce, ou rien du tout (butin,
expérience). Ils jouent sur le butin, l'expérience ou la longueur des
combats. Le donjon du jour rapporte environ 190 PO (150 avant) : la source
remplace l'artéfact de départ, et les reliques en trop se vendent.

## Les reliques (vérifiées le 01/10/2026)

Une relique trouvée (trésor 35 %, élite 55 % et gardien toujours, sur les
adversaires depuis le 01/10/2026, l'écho une fois sur deux) ajoute son bonus à **toute l'équipe, tout de suite et jusqu'à
la sortie** (`BONUS_ARTEFACT`) : commun +2 PV, peu commun +1 ATQ, rare +1 ATQ
et +3 PV, légendaire +2 ATQ et +5 PV. Les PV montent le maximum (un tombé ne
se relève pas pour autant) ; l'ATQ entre dans chaque coup et chaque soin
(`atqDe`). Une recrue ramassée ensuite les reçoit aussi ; tout survit à un
rechargement et au changement d'étage. Vérifié par test
(`tests/donjon.test.js`, « reliques »).

**Visibilité.** La relique s'annonçait par une ligne de texte sous le butin,
et la colonne de la carte n'affichait que des noms. Désormais :

- à la trouvaille, un encart avec la carte de la relique, son palier, son
  effet et le nouveau total de l'équipe, y compris quand elle vient d'une
  rencontre (l'écho, qui ne l'annonçait pas) ;
- la colonne « Reliques » donne l'effet de chacune et le total de l'équipe ;
- le bilan de fin nomme les reliques trouvées au lieu de les compter.

Les reliques ne rejoignent pas la collection : elles valent pour la descente.

## La fiche de combat (01/10/2026)

Chaque PNJ allié a une **fiche de combat**, qu'on ouvre dans la bibliothèque :
c'est le volet « Combat », à gauche de la carte agrandie, en miroir des volets
Entraîner et Reliquaire (`src/components/VoletCombat.jsx`). Il vaut pour la
carte, pas pour une version : la rainbow montre la même fiche. Les règles sont
dans `src/donjon/fiches.js`, les prix dans `PERSONNALISATION`
(`src/config/reliquaire.js`).

**Quatre lignes modifiables**, payées en vestiges :

| Ligne | D'origine | Modification | Prix |
|---|---|---|---:|
| ATQ | palier, niveau, rôle | +1 par rang, trois rangs | 50, 100, 200 |
| INI | rôle et palier | +1 par rang, trois rangs | 50, 100, 200 |
| Compétence 1 · geste | Attaquer | un autre geste (sans recharge) | 80 |
| Compétence 2 · technique | celle du rôle | une autre technique | 150 |

Une compétence naturelle au rôle de la carte coûte moitié prix ; revenir à
celle d'origine est gratuit. Le choix se fait dans une fenêtre qui montre,
pour chaque compétence, sa recharge, son effet et ce qu'elle devient étoilée.

**Les compétences** (`COMPETENCES`, `src/donjon/regles.js`). Huit gestes
(Attaquer, Estoc, Entaille, Coup de bouclier, Double frappe, Main
secourable, Garde haute, Trait de brume) et dix-sept techniques : les neuf
d'origine, inchangées, et huit nouvelles aux recharges variées (Exécution,
Marque du chasseur, Second souffle, Tempête, Cri de ralliement, Piège à
mâchoires, Voile de brume, Lame vampire). Avant, presque tout se rechargeait
en deux tours d'attente, soit un usage tous les trois tours. Les nouvelles
vont de deux à quatre tours, et les gestes n'en ont pas. Elles ajoutent cinq
états : saignement, marque, piège (perte d'un tour, jamais pour un gardien),
voile (intouchable) et garde haute (renvoi des coups).

**Les soins sont réservés** à leurs rôles (`reservee`) : Soin, Ravitaillement,
Second souffle et Main secourable. Ouverts à tous, un Soin donné à la
meilleure carte faisait passer les trois gardiens de 29 % à 56 % : chaque
équipe aurait pris trois soigneurs.

**L'étoile.** Chaque ligne s'étoile contre **un exemplaire rainbow en trop de
la carte** (la dernière rainbow reste dans la collection). Une ligne étoilée
prend le cadre irisé, est figée, et gagne (`ETOILE`). L'étoile se demande
par le petit bouton rond de la ligne ; la confirmation s'ouvre sous la ligne,
sans jamais élargir le volet (largeur fixe de 288 px) :

- ATQ ×1,35 ;
- INI +3, et un tour de plus en tête du premier tour de chaque combat ;
- une compétence ×1,45 en puissance (dégâts, soins, armure) et un tour de
  recharge en moins.

Les quatre lignes étoilées, la carte porte l'étoile dans la collection, en
bas à droite, sous le nombre d'exemplaires. Au Donjon, une carte étoilée se repère
de loin : un anneau irisé autour de la vignette et une pastille au sommet,
« 2/4 » ou « STAR » aux quatre étoiles (l'anneau ondule alors, sauf en
mouvement réduit). En combat, la même pastille, et le badge ATQ ou INI
étoilé prend le cadre irisé. Les rainbow tombent au même taux
(3 %) pour toutes les cartes, et l'on ouvre bien plus de communes : c'est
l'incitation à faire descendre des cartes modestes.

**STAR RESET** (bouton sous l'encart Combat). La fiche revient à l'origine
(rangs, compétences, étoiles), contre **tous** les exemplaires de la carte,
normales et rainbow : la case redevient vide, comme si on ne l'avait jamais
eue : le niveau repart à 1, paliers payés compris (irisation, niveau 100),
et les vestiges dépensés ne sont pas rendus. Ouvert à toute carte possédée, étoilée ou non :
on n'attend pas d'avoir fini une carte pour la recommencer. Refusé si la
carte est en expédition, ou engagée dans la descente en cours (équipe,
source, compagnon laissé derrière : la fin de descente lui rendrait
expérience et repos). Double confirmation : le bouton, un premier
avertissement (fiche et exemplaires perdus) à confirmer, un second (niveau
perdu, vestiges non rendus, suppression définitive) à confirmer encore ; la loupe se ferme ensuite (`resetStar`, fiches.js). La
fiche garde la date de la remise (`remise`) : entre deux appareils, la
remise faite depuis la dernière synchronisation l'emporte, pour la fiche
comme pour l'expérience (`etat.xp`, qui porte aussi `remise`) ; sinon les
rangs, les étoiles et les niveaux de l'autre côté reviendraient.

**Ce que ça pèse** (`node scripts/audit-donjon.mjs`, section « Fiche de
combat », 400 descentes par cas, la meilleure carte de l'équipe modifiée ;
référence 29 % de descentes au bout) :

| Cas | Trois gardiens |
|---|---:|
| Un geste ou une technique changés | 26 à 36 % (des choix de côté) |
| Rangs complets sur une carte | 44 % |
| Une ligne étoilée | 35 à 41 % |
| Une carte aux quatre étoiles | 65 % |
| Rangs complets sur toute l'équipe | 68 % |

Une carte aux quatre étoiles double à peu près le butin du donjon du jour
(~150 PO de plus par jour). Elle demande quatre rainbow en trop de la même
carte : c'est un trophée de plusieurs mois. Les rangs de toute une équipe
coûtent 2 800 vestiges, soit environ 560 doublons communs dissous.

**Sans fiche, rien ne change** : les rôles gardent leur technique et
leurs chiffres, et l'audit complet du Donjon sort à l'identique avant et
après l'arrivée des fiches.

**Sauvegarde** : `etat.fiches["extension:carte"] = { atq, ini, geste, tech, etoiles }`,
un champ nouveau de `etatVide()`, sans changement de `SCHEMA`. Entre deux
appareils (`fusionnerFiches`), les rangs sont des compteurs plafonnés (ils
ont été payés des deux côtés), les étoiles s'additionnent (la rainbow est
sortie de la collection), et une compétence suit l'appareil qui l'a changée,
sauf sur une ligne étoilée. Une partie en cours sauvée avant les fiches se
joue encore : une unité sans geste ni technique reprend ceux de son rôle.

## L'économie

Depuis la 1.1.0 (02/11/2026), le module compte **en PO** : chaque gain est
converti au moment où il tombe, et le sac est ce que l'on touchera
(`DONJON` et `poDuSac` dans `src/config/tiers.js`, `gagner` et `echelle`
dans `src/donjon/regles.js`) :

| Levier | Valeur |
|---|---:|
| Donjon du jour | 1 descente par jour, composition imposée, butin ×2,5, 0,6 PO par pièce de barème, gains × étage |
| Donjon infini | un ticket à 100 PO l'entrée (acheté à la boutique), jusqu'à la chute, 0,24 PO par pièce de barème, gains × √étage, expérience ×0,5 |

**Pourquoi une seule unité.** Jusqu'à la 1.1.0, le sac comptait des pièces,
converties à la fin : 0,6 PO par pièce au donjon du jour, 1,1 × sac^0,7 à
l'infini. L'écran annonçait « +N PO » pour des pièces (coup bas, coffre,
vivres, bassin), la relique vendue en « pièces », les onguents en « PO du
sac » qui étaient des pièces : la somme des annonces ne tombait pas sur le
total versé (+40 % au donjon du jour ; à l'infini, en profondeur, un
« +30 PO » valait 3 PO). Une conversion cachée se lisait en plus comme une
pénalité de la profondeur, alors que le total croissait avec elle.

**Le frein, à la source.** Le butin d'un combat est proportionnel à l'étage,
et le sac croît donc comme le carré de l'étage ; la courbe en puissance 0,7
corrigeait après coup. À l'infini, les gains d'un étage suivent désormais
`√étage` : le total d'une descente croît comme étage^1,5 (la courbe donnait
étage^1,4). Le taux de 0,24 est calé pour que le débutant retrouve ce que la
courbe lui versait ; la profondeur paie un peu mieux qu'avant.

Mesure du 02/11/2026 (`node scripts/audit-donjon.mjs 400`), avant et après :

| Profil | Gardiens, médiane | PO moyennes, avant | PO moyennes, 1.1.0 | Net après l'entrée, 1.1.0 |
|---|---:|---:|---:|---:|
| Débutant (18 cartes, niv. 1) | 2 | 81 | 79 | −21 |
| Moyen (45 cartes, niv. 25) | 3 | 127 | 129 | +29 |
| Avancé (45 cartes, niv. 60) | 5 | 163 | 170 | +70 |
| Fort (4 légendaires niv. 100, source légendaire étoilée) | 9 | 365 | 408 | +308 |

Par gardiens vaincus, tous profils mêlés (1 200 descentes, au taux 0,23
d'un premier essai ; à 0,24, ajouter 4 %) :

| Gardiens | PO avant | PO 1.1.0 (0,23) |
|---|---:|---:|
| 0 à 1 | 26 | 20 |
| 2 à 4 | 70 | 62 |
| 5 à 9 | 227 | 231 |
| 10 à 14 | 468 | 517 |
| 15 et plus | 717 | 806 |

Le donjon du jour ne bouge pas (même barème, 0,6 PO par pièce comptée au fil
de l'eau ; les écarts mesurés sont des arrondis). L'entrée, l'absence de
retour et l'expérience ×0,5 de l'infini sont inchangées : d'autres pistes
(ticket quotidien, paliers de profondeur, mise tous les cinq étages) ont été
écartées pour cette version.

**Les descentes en cours au passage à la 1.1.0** n'ont pas de `taux` : leur
sac reste en pièces, à l'échelle de l'étage, et se convertit à la fin par
l'ancienne courbe (`poDuSac`). Rien à migrer dans la sauvegarde.

Le débutant joue à perte en moyenne : l'infini est un défi, le donjon du
jour reste son revenu. L'apprentissage y adoucit les adversaires mais ne
rogne pas le butin.

La descente du jour est prise au départ et non à la remontée : abandonner ne
la rend pas. Le mode test des outils MJ la rend illimitée.

Mesure du 30/09/2026 (800 descentes par cas) : ~150 PO par jour pour le
donjon du jour, ~60 pour trois descentes infinies, soit ×1,6 le gain passif
pour qui joue les deux — le même ordre qu'avant la refonte, où deux
descentes du jour faisaient ~200 PO. Au donjon infini, la moitié des
descentes s'arrêtent avant le troisième gardien ; le meilleur des 800 en a
vaincu quatorze. Les tableaux plus bas datent d'avant les modes.

Les chiffres ci-dessous sont ceux de l'intégration ; les mesures à jour sont
dans `claude/audit-donjon.md` (projet) et se refont avec
`node scripts/audit-donjon.mjs`. Le Donjon est le **mode de jeu principal** :
il rapporte environ une fois et demie le gain passif, plus que les Mines, et
c'est voulu.

Mesures sur 40 descentes par stratégie (collection de dix-huit alliés tirée
comme au sortir des boosters, les quatre meilleurs emmenés, chemins au
hasard, on descend toujours) :

| Stratégie | Descentes complètes | Butin moyen | Butin d'une descente complète |
|---|---:|---:|---:|
| Concentrer | 19 / 40 | 205 | 373 |
| Abattre la menace | 18 / 40 | 196 | 369 |
| Prudence | 20 / 40 | 211 | 368 |

Les PNJ rivaux n'ont pas déplacé ces chiffres (19, 18 et 20 descentes
complètes après leur arrivée). Soit environ 120 PO par tentative en moyenne, 220 pour une descente complète :
deux tentatives valent un à quatre boosters par jour. C'est dans l'ordre de
grandeur des Mines (480 PO de plafond quotidien) ; les deux s'ajoutent, et le
jour où un troisième module arrive, l'enveloppe commune des modules devra
être fixée.

## Sauvegarde

`etat.donjon = { jour, tentatives, imposition, recordInfini, partie, dernier, convalescence }`
(`tentatives` : descentes du donjon du jour ; `imposition` : rôles et lieu
imposés du jour ; `poInfini`, le plafond de l'infini, n'est plus lu depuis le
06/10/2026 ; la partie porte son `mode`, une partie d'avant les
modes est un donjon du jour, et son `taux` depuis la 1.1.0 : sans lui, le sac
est en pièces). La partie est un objet
simple, sauvé à chaque changement d'écran : un onglet fermé ne coûte pas la
tentative. Entre deux appareils, `donjon` est une valeur : celle de l'appareil
qui l'a changée l'emporte.

**Une descente, une identité (09/10/2026).** La partie porte un `id`, tiré
au départ (une partie plus ancienne garde sa graine pour identité,
`idPartie`, src/jeu/donjon.js). La page du Donjon tient la partie en
mémoire ; un autre onglet ou la synchronisation du compte peuvent la
remplacer ou la clore entre-temps. Un onglet resté sur une descente
terminée ailleurs la rejouait, et se la faisait payer une seconde fois.
Désormais, sur l'état le plus frais : on ne commence pas une descente
quand une autre est en cours ; on ne sauve que la partie enregistrée ; et
la fin ne paie rien si la partie enregistrée n'est plus celle-là. La page
referme la descente affichée quand la partie enregistrée change ou
disparaît sans venir d'elle (retour à la préparation, « La descente s'est
poursuivie dans un autre onglet »), et reprend celle qui commence ailleurs
pendant qu'on prépare la sienne. Tests : `tests/donjon-onglets.test.js`.

**Recharger ne sert à rien.** Un combat est sauvé à son entrée, avant le
premier coup, avec sa graine (`partie.combat = { genre, graine }`) ; tous
ses tirages — adversaires, dégâts, choix adverses, relique — viennent de
`tirage(graine)`. Rechargé au milieu, il reprend à son premier tour, mêmes
adversaires, mêmes dés : au pilote automatique, même issue. Une rencontre
de même (`partie.rencontre = { id, graine }`). Avant, la partie revenait à
la carte *après* la salle, PV intacts : recharger effaçait une défaite, et
chez le gardien — qui n'a pas de suite — bloquait le Donjon pour de bon.
En filet, « Remonter » est aussi sur la carte dès la première salle, et se
confirme d'un second appui partout où il côtoie un autre bouton.

Les champs `difficulte`, `gain`, `combat` et `rencontre` de la partie ont une
valeur par défaut à la lecture (`?? 1`, absents = rien en cours) : une partie
sauvée avant eux se reprend telle quelle.

Deux succès globaux s'y rattachent (`gardiens`, `remontees`), comptés à la
remontée dans `etat.stats`.

### Le pas de la partie (09/10/2026)

Chaque sauvegarde de la descente fait monter `partie.pas`. Une copie plus
ancienne de la même descente — un onglet resté à l'étage 1 pendant qu'on
jouait l'étage 3 ailleurs — ne peut ni la sauver (elle la ferait reculer), ni
la terminer (elle paierait un butin périmé). La page qui voit la descente
avancer ailleurs reprend la copie la plus récente. L'entrée de l'infini se
revérifie sur la bourse du moment.


## Les tickets de l'infini (1.1.2)

L'entrée de l'infini ne se paie plus au Donjon : on y descend avec un ticket, acheté à la boutique. Le ticket est un article de l'étagère, à côté des extensions (`src/components/TicketDonjon.jsx`) : un ticket doré dessiné en SVG, qu'une image peinte peut remplacer (`IMAGE`), et deux offres (`OFFRES_TICKETS`) : le ticket à 100 PO (`DONJON.modes.infini.entree`), le lot de dix à 900 PO. Le prix d'une descente ne change pas, le lot en retire un dixième. Une réserve de trente tickets au plus (`TICKETS_MAX`) évite d'y garer des PO. Les tickets sont un compteur de la sauvegarde (`tickets.donjon`), fusionné entre appareils comme les sachets : achetés ici, dépensés là, chaque mouvement compte une fois. Au Donjon, sans ticket, le bouton dit « Il faut un ticket » et un lien mène à la boutique. En mode test, l'entrée reste offerte.

### Le cumul des reliques, étudié (19/11/2026)

`node scripts/audit-cumul-reliques.mjs 200` (et le même script pointé sur
les règles d'avant pour comparer). Sur une descente à huit reliques, avoir
deux fois la même relique arrive 7 à 9 % du temps (1,6 % pour une
légendaire), trois fois environ 1 %, quatre fois 0,1 %. Pire cas mesuré :
une descente infinie où **toute** relique trouvée est la même (huit
exemplaires, que portent aussi les élites et les gardiens). Aucune ne casse
le jeu : les meilleures (Duo de larme, Hakaihane, Vif Écaille, Tête
Mécanique) gagnent 1 à 2 gardiens en médiane par rapport à l'ancienne règle,
la plus forte plafonne à 12 gardiens en médiane et 17 au 9/10ᵉ, et aucune
descente n'approche les 200 étages. Seule la Contrebande (butin, Sacoche de
bille) n'a pas de plafond : huit sacoches feraient +80 % de butin, une fois
sur quelques milliards de descentes.

### Les épines de l'Écaille de Ver Pourpre (19/11/2026)

Retour des joueurs : l'Écaille portée par les adversaires (toujours un
gardien, une élite sur deux) finissait des runs, et un compagnon mourait de
ses propres coups. Mesure sur 800 descentes infinies (niv. 60 et 100), par
combat selon la relique des adversaires :

| Épines | Combats perdus | Compagnons tués par le renvoi /100 combats | Renvoi subi (% des PV de l'équipe) |
|---|---:|---:|---:|
| Aucune relique (référence) | 4,5 % | 0 | 0 % |
| Avant : 30 % du coup porté | 9,7 % | 68 | 41 % |
| Coup porté plafonné aux PV de la cible | 6,9 % | 52 | 33 % |
| **Retenu : 30 % de l'ATQ de l'attaquant** (idée de Clément) | 4,7 % | 30 | 27 % |
| ATQ, et les épines ne peuvent pas achever | 4,3 % | 0 | 26 % |

Le renvoi au coup porté punissait précisément les critiques, les coups de
grâce et les coups qui achèvent (40 de dégâts sur une cible à 3 PV
renvoyaient 12). À l'ATQ, il ne dépend plus que de qui frappe : simple à
lire, et l'Écaille redevient une menace qui use l'équipe sans finir les
runs. Le Mur d'épines de l'artificier renvoie toujours le coup porté.

### Trois lieux à mécanique propre (19/11/2026)

Demandés par Clément, mesurés par `node scripts/audit-sources.mjs`
(`SPECIALES`, src/donjon/pouvoirs.js). La source se choisit désormais avant
l'équipe.

- **Triple-Socle** (peu commune, remplace Second souffle) : une action sur
  trois de l'équipe est critique, tous ses coups compris, au multiplicateur du
  lieu (×2 au niveau 1, ×3 au niveau 100, ×4 étoilé). Le compteur est celui de
  toute l'équipe et compte des actions, pas des cibles (01/12/2026 : une vague
  sur trois ennemis avançait de trois socles). Une action n'avance que si
  l'un de ses coups touche, et court d'un combat à l'autre
  (`partie.socle`) ; en combat, trois socles s'allument et le critique
  s'annonce. Le multiplicateur pèse peu, la fréquence fait l'essentiel.
- **Observatoire Sud** (peu commune, remplace Repérage) : la carte montre les
  salles qui cachent une relique, jusqu'à 2 pas devant les salles ouvertes au
  niveau 1, un pas de plus tous les 25 niveaux, tout l'étage au niveau 100 ;
  étoilé, il dit laquelle. Pour cela, les reliques d'un étage (élites,
  trésors, gardien) sont tirées à sa création (`prevoirReliques`), sur un
  tirage à part ; la bonne fortune compte telle qu'elle est à l'arrivée sur
  l'étage. Un trésor à relique peut toujours être une mimique.
- **Grandes Ruines Centrales** (rare, remplace Bonne fortune et
  Apprentissage) : une équipe de communes seulement prend une place de plus
  (deux, étoilées), et ses compagnons +10 % d'ATQ et de PV au niveau 1, +30 %
  au niveau 100. Choisies, elles ne laissent prendre que des communes. Jamais
  imposées au donjon du jour.

Mesure (300 descentes infinies par cas) :



#### Triple-Socle — 4 Rares niv. 60

| Source | Gardiens |
|---|---|
| Aucune source | 4 · 9 (moy. 4,5) |
| Ruelle Sombre niv. 100 (20 % de coups critiques (dégâts ×2)) | 5 · 9 (moy. 4,9) |
| Temple Panthéonique niv. 100 étoilé | 11 · 14 (moy. 10,1) |
| Triple-Socle niv. 1 (×2) | 6 · 10 (moy. 5,8) |
| Triple-Socle niv. 100 (×3) | 6 · 11 (moy. 6,1) |
| Triple-Socle niv. 100 étoilé (×4) | 6 · 12 (moy. 6,4) |

#### Triple-Socle — 4 Légendaires niv. 100

| Source | Gardiens |
|---|---|
| Aucune source | 5 · 10 (moy. 6) |
| Ruelle Sombre niv. 100 (20 % de coups critiques (dégâts ×2)) | 6 · 12 (moy. 6,8) |
| Temple Panthéonique niv. 100 étoilé | 11 · 17 (moy. 11,6) |
| Triple-Socle niv. 1 (×2) | 7 · 12 (moy. 7,3) |
| Triple-Socle niv. 100 (×3) | 8 · 13 (moy. 7,7) |
| Triple-Socle niv. 100 étoilé (×4) | 8 · 14 (moy. 8,3) |

#### Grandes Ruines Centrales — cartes niv. 25

| Équipe | Gardiens |
|---|---|
| 4 communes, sans source | 0 · 2 (moy. 0,9) |
| 4 peu communes, sans source | 1 · 7 (moy. 2,5) |
| 4 rares, sans source | 2 · 7 (moy. 3,5) |
| 4 légendaires, sans source | 3 · 9 (moy. 3,8) |
| 5 communes, Ruines niv. 1 (+10 %) | 1 · 5 (moy. 2,1) |
| 5 communes, Ruines niv. 100 (+30 %) | 3 · 7 (moy. 3,5) |
| 6 communes, Ruines niv. 100 étoilées (+30 %) | 5 · 9 (moy. 5,2) |

#### Grandes Ruines Centrales — cartes niv. 60

| Équipe | Gardiens |
|---|---|
| 4 communes, sans source | 1 · 5 (moy. 2,1) |
| 4 peu communes, sans source | 3 · 8 (moy. 3,8) |
| 4 rares, sans source | 4 · 9 (moy. 4,5) |
| 4 légendaires, sans source | 4 · 10 (moy. 4,6) |
| 5 communes, Ruines niv. 1 (+10 %) | 3 · 8 (moy. 4) |
| 5 communes, Ruines niv. 100 (+30 %) | 5 · 9 (moy. 5,1) |
| 6 communes, Ruines niv. 100 étoilées (+30 %) | 7 · 11 (moy. 7) |

#### Grandes Ruines Centrales — cartes niv. 100

| Équipe | Gardiens |
|---|---|
| 4 communes, sans source | 3 · 8 (moy. 3,7) |
| 4 peu communes, sans source | 6 · 10 (moy. 6) |
| 4 rares, sans source | 6 · 10 (moy. 5,9) |
| 4 légendaires, sans source | 5 · 10 (moy. 6) |
| 5 communes, Ruines niv. 1 (+10 %) | 6 · 10 (moy. 6) |
| 5 communes, Ruines niv. 100 (+30 %) | 7 · 11 (moy. 6,9) |
| 6 communes, Ruines niv. 100 étoilées (+30 %) | 8 · 14 (moy. 9,1) |

### Grand Marais (19/11/2026)

Remplace Brume familière (peu commune). Le marais engloutit les reliques
adverses et les fait **changer de camp le temps du combat** : les adversaires
n'en tirent rien, l'équipe en tire tout (PV, ATQ, INI, pouvoir), même si elle
en a déjà huit (une neuvième, prêtée : `preter`, `rendrePret`). À la
victoire, la relique est rendue puis gagnée comme toute relique d'adversaire :
gardée s'il y a de la place, vendue sinon. Niveaux 1 à 99 : celles des
gardiens ; niveau 100 : aussi celles des mimiques ; étoilé : celles de tous
les adversaires. En combat, la carte de la relique flotte de notre côté
(« Prêtée par le marais »).

Mesure (300 descentes infinies, gardiens en moyenne) :

| Source | 4 rares niv. 60 | 4 légendaires niv. 100 |
|---|---:|---:|
| Aucune | 4,5 | 6 |
| Grand Marais niv. 1 | 4,8 | 6,5 |
| Grand Marais niv. 100 | 4,9 | 6,6 |
| Grand Marais étoilé | 5,3 | 6,7 |
| Triple-Socle niv. 100 (repère) | 6 | 7,7 |

Le seul « engloutissement » (version précédente, sans changement de camp)
ne donnait que +0,2 gardien.


### Le meneur et le décompte de ses effets (19/11/2026)

Plainte des joueurs : l'initiative du meneur (4, +2 en rare) le fait jouer
après les frappeurs, débrouillards et tireurs, ses partenaires naturels.
Galvaniser, Cri de ralliement et Marque se décomptaient au début de chaque
tour de combat : un allié qui avait déjà joué perdait un des tours promis
(Galvaniser : 2 sur 3 pour les rapides, 3 sur 3 pour les lents ; Cri de
ralliement : 1 sur 2).

Un passif « joue en premier » a été écarté : le Cri de ralliement sert
surtout à baisser les recharges, et vaut mieux lancé après les alliés.

Décision : galvanisé et marqué se décomptent **aux tours de qui les a
posés** (`galvaDe`, `marqueDe`, `decompter` dans `prochain`), même si ce
lanceur perd son tour. Lanceur à terre : retour au décompte par tour de
combat. Chaque allié en profite autant de fois, quel que soit l'ordre.
Mesure (`scripts/audit-meneur.mjs`, 400 descentes infinies par cas,
gardiens franchis : médiane · 9/10 sous) :

| Équipe (rares niv. 60, tireur peu commun) | Avant | Après |
|---|---|---|
| Frappeur, tireur, soigneur, garde (repère) | 7 · 10 (moy. 6,8) | 7 · 10 (moy. 6,8) |
| Frappeur, tireur, soigneur, frappeur (repère) | 7 · 11 (moy. 7) | 7 · 11 (moy. 7) |
| Frappeur, tireur, soigneur, meneur (Galvaniser) | 6 · 10 (moy. 6,2) | 6 · 10 (moy. 6,2) |
| Frappeur, tireur, soigneur, meneur (Cri de ralliement) | 6 · 10 (moy. 6,3) | 7 · 10 (moy. 6,5) |
| Frappeur, tireur, soigneur, meneur (Marque du chasseur) | 6 · 11 (moy. 6,5) | 7 · 11 (moy. 6,7) |
| Frappeur, débrouillard, soigneur, meneur (Galvaniser) | 6 · 10 (moy. 6,3) | 7 · 10 (moy. 6,4) |

L'effet est réel mais petit (+0,1 à +0,2 gardien de moyenne) : il rend au
meneur ce qui lui était promis. Il reste en dessous d'un second frappeur au
pilote automatique, qui joue ses techniques sans calcul.
