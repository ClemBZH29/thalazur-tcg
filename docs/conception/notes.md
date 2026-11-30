# Notes de conception

Raisonnement de conception : ce que fait cette partie du site, et pourquoi elle le fait ainsi. Pour travailler sur le projet, voir le [README](../../README.md).

## Notes de conception


Le sol de l'interface est froid — brume de nuit sur l'eau — et la lumière est
chaude, celle d'une lampe à huile de camp. Les cartes sont la seule source
lumineuse de l'écran ; c'est aussi ce qui permet aux modes de fusion `color-dodge`
et `screen` de l'irisation de fonctionner, ce qu'un fond clair rendait impossible.
Le bleu du cadre trouve naturellement sa place sur ce sol.

Les deux faces sont dessinées au même format, 1024 × 1536, et leurs angles
peints ont un rayon voisin — 33 px pour le cadre, 35 px pour le dos, soit un peu
plus de 3,2 % de la largeur. Le `border-radius` CSS est réglé à 3,7 % / 2,47 %,
juste au-dessus, pour découper sans laisser passer les angles noirs des PNG et
sans arrondir davantage que le dessin.

Typographie : Fraunces pour l'affichage, avec l'axe `WONK` activé qui donne sa
coupe légèrement gravée, et Archivo pour l'interface.

Le son est intégralement synthétisé — bruit blanc filtré pour les matières,
oscillateurs pour les paliers. Le contexte audio ne s'ouvre qu'au premier geste,
ce qui satisfait les règles d'autoplay des navigateurs.

Les préférences `prefers-reduced-motion` sont respectées : les animations
d'ambiance et de révélation sont coupées, la lueur reste affichée en statique
pour ne pas perdre l'information de rareté.

## Routage et chargement

**Le routage passe par le fragment**, pas par l'historique. Le site est publié
sur GitHub Pages en fichiers statiques : une adresse comme `/brume/comptoir`
renverrait un 404 au rechargement, faute de serveur pour réécrire vers
`index.html`. Le fragment ne quitte jamais `index.html`. Le routeur tient en
soixante lignes dans `src/lib/routeur.jsx` — aucune dépendance ajoutée.

Le Comptoir et les Mines sont **chargés à la demande**, puis **préchargés dès
que le navigateur est libre**. Le chargement à la demande seul avait un défaut :
le clic sur « Mines » déclenchait le téléchargement du module, de sa feuille de
style et, en développement, sa compilation — plusieurs secondes d'attente sur
une machine modeste, au moment précis où l'on demandait quelque chose. Le
travail se fait maintenant pendant qu'on lit l'accueil (`requestIdleCallback`,
repli à deux secondes), et le clic ne trouve qu'un module déjà en cache. Mesuré
sur le site construit : 142 ms avant, 82 ms après — et l'écart est bien plus
large là où la compilation compte.

Depuis la 1.1.2, les six modules (Comptoir, Mines, Donjon, Expéditions,
Reliquaire, Saison) et quatre pages hors du premier écran (Succès, Missions,
Profil, Confidentialité) sont chargés ainsi. Le paquet d'entrée passe de
624 Ko à 524 Ko (210 à 179 Ko compressés). Ajouter une page lourde : un
`lazy(() => import(…))` dans `src/App.jsx`, et son `charger…()` dans le
préchargement au repos si on y va souvent.

Firebase n'est jamais importé en entier : `src/lib/nuage/sdk-firestore.js` et
`sdk-auth.js` ne réexportent que les fonctions utilisées, ce qui laisse le
compilateur retirer le reste (Firestore de 562 à 443 Ko, Auth de 129 à 71 Ko).
Une fonction lue par `F.xxx` ou `A.xxx` dans `src/jeu/Compte.jsx` doit y
figurer ; `tests/nuage-sdk.test.js` le vérifie.

L'accueil et la boutique tiennent chacun sur un écran et ne défilent pas
au-dessus de 1024 × 680 ; les Mines font de même au-dessus de 1024 × 700.

## La navigation au doigt

Sur grand écran, la navigation est un ruban d'onglets sous le bandeau. Au
doigt (720 px et moins, ou téléphone en paysage), elle était une barre
d'onglets fixée en bas de l'écran ; avec sept sections, les libellés s'y
tronquaient et les pastilles se chevauchaient. Elle se replie désormais
derrière un bouton rond en bas à droite, sous le pouce : il ouvre juste
au-dessus un menu en liste, icône, nom entier et compteurs. Une pastille sur
le bouton signale qu'un compteur attend (succès à réclamer, surplus au
Comptoir). Le menu se ferme au choix d'une page, d'un toucher à côté ou avec
Échap ; le focus passe au lien de la page courante à l'ouverture. Les liens
restent ceux du ruban (`src/App.jsx`), seul l'habillage change
(`src/styles/site.css`).

