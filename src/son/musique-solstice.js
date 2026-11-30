// src/son/musique-solstice.js : le thème du Solstice Noir, même séquenceur que le Donjon (musique.js).
//
// Une valse d'hiver : sol mineur pour la nuit, si bémol majeur pour le coin du feu, retour au mineur.
// Trois arrangements synchronisés, comme le thème du Donjon (carte, combat, gardien) ; l'onglet Saison
// joue la carte. Instruments : ceux du Donjon, plus glockenspiel, clarinette, grelots, triangle et arbre
// à cloches, de la même source (VSCO 2 Community Edition, CC0, voir public/son/orchestre/LICENCE.txt).
// Hauteurs mesurées sur les échantillons (FFT, produit harmonique) : le glockenspiel sonne une octave
// au-dessus de son nom de fichier d'origine, la clarinette aussi (convention d'octave du dépôt).
import { INSTRUMENTS as DONJON } from './musique.js';

export const BPM = 138, TEMPS_MESURE = 3, MESURES = 32, TEMPS = MESURES * TEMPS_MESURE;

const serie = (nom, hauteurs) => hauteurs.map(h => [h, `${nom}-${h}`]);
export const INSTRUMENTS = {
  violonsTenu: { ...DONJON.violonsTenu, gain: .3 },
  violoncellesTenu: DONJON.violoncellesTenu,
  violonsStac: DONJON.violonsStac,
  violoncellesStac: DONJON.violoncellesStac,
  violonsPizz: { ...DONJON.violonsPizz, gain: .28 },
  violoncellesPizz: DONJON.violoncellesPizz,
  harpe: { ...DONJON.harpe, gain: .4 },
  piano: { ...DONJON.piano, gain: .3, pan: .3 },
  flute: DONJON.flute,
  cor: DONJON.cor,
  timbale: DONJON.timbale,
  clarinette: { ech: serie('clarinette', [50, 58, 62, 65, 70, 74, 77]), gain: .4, pan: -.12, attaque: .05, relache: .35 },
  glock: { ech: serie('glock', [79, 84, 91, 96, 103]), gain: .26, pan: .22 },
  grelots: { ech: [[0, 'grelots-1'], [0, 'grelots-2']], gain: .13, pan: .32 },
  triangle: { ech: [[0, 'triangle-pp'], [0, 'triangle-mp']], gain: .2, pan: -.35 },
  arbre: { ech: [[0, 'arbre-cloches-1'], [0, 'arbre-cloches-2']], gain: .22, pan: .1 }
};

// ---------- Harmonie : un accord par mesure ----------
const ACCORDS = {
  Gm: { basse: 43, voix: [55, 58, 62] }, Eb: { basse: 39, voix: [55, 58, 63] }, Cm: { basse: 48, voix: [55, 60, 63] },
  Bb: { basse: 46, voix: [53, 58, 62] }, F: { basse: 41, voix: [53, 57, 60] }, FsA: { basse: 45, voix: [53, 57, 60] },
  D: { basse: 50, voix: [54, 57, 62] }, Dsus4: { basse: 50, voix: [55, 57, 62] }
};
// A : i VI i… la nuit ; A' : la même, plus haut ; B : le relatif majeur, le feu ; A'' : sommet sol5, cadence.
export const GRILLE = [
  ['Gm'], ['Gm'], ['Eb'], ['Eb'], ['Bb'], ['F'], ['Gm'], ['D'],
  ['Gm'], ['Gm'], ['Eb'], ['Cm'], ['Bb'], ['FsA'], ['Gm'], ['D'],
  ['Eb'], ['F'], ['Bb'], ['Gm'], ['Cm'], ['F'], ['Bb'], ['Bb'],
  ['Gm'], ['Eb'], ['Cm'], ['D'], ['Gm'], ['Eb'], ['Dsus4', 'D'], ['Gm']
];

// ---------- Mélodie : [temps, MIDI, durée en temps]. Motif : la tierce qui tombe (ré–do–si♭, la neige),
// puis la remontée ; sommet sol5 au début du dernier quart ; tessiture ré4–sol5.
export const MELODIE = [
  [0, 74, 1.5], [1.5, 72, .5], [2, 70, 1], [3, 67, 2], [5, 69, 1],
  [6, 70, 1.5], [7.5, 69, .5], [8, 67, 1], [9, 63, 3],
  [12, 65, 1], [13, 70, 1], [14, 74, 1], [15, 72, 2], [17, 69, 1],
  [18, 70, 1], [19, 67, 1], [20, 62, 1], [21, 66, 3],
  [24, 74, 1.5], [25.5, 72, .5], [26, 70, 1], [27, 67, 2], [29, 74, 1],
  [30, 75, 1.5], [31.5, 74, .5], [32, 72, 1], [33, 72, 2], [35, 70, 1],
  [36, 70, 1], [37, 74, 1], [38, 77, 1], [39, 77, 2], [41, 72, 1],
  [42, 74, 1], [43, 70, 1], [44, 67, 1], [45, 69, 1.5], [46.5, 66, 1.5],
  [48, 70, 1], [49, 75, 2], [51, 77, 1.5], [52.5, 75, .5], [53, 74, 1], [54, 74, 3],
  [57, 72, 1], [58, 70, 1], [59, 67, 1], [60, 72, 1], [61, 75, 2],
  [63, 77, 1], [64, 75, 1], [65, 72, 1], [66, 74, 3], [69, 70, 1], [70, 72, 1], [71, 74, 1],
  [72, 79, 2], [74, 77, 1], [75, 75, 1.5], [76.5, 74, .5], [77, 72, 1],
  [78, 72, 1], [79, 75, 1], [80, 74, 1], [81, 74, 2], [83, 72, 1],
  [84, 70, 1.5], [85.5, 69, .5], [86, 67, 1], [87, 63, 1], [88, 67, 1], [89, 70, 1],
  [90, 69, 2], [92, 66, 1], [93, 67, 3]
];

function arranger() {
  const ev = [];
  const add = (b, g, inst, m, d, f, v) => ev.push([b, g, inst, m, d, f, v]);
  GRILLE.forEach((segs, mesure) => {
    const b = mesure * TEMPS_MESURE, len = TEMPS_MESURE / segs.length;
    const chaud = mesure >= 16 && mesure < 24, fin = mesure >= 24;
    segs.forEach((nom, k) => {
      const A = ACCORDS[nom], s0 = b + k * len, [v0, v1, v2] = A.voix;
      const tb = 36 + ((A.basse - 36) % 12 + 12) % 12;
      // Carte : la valse (basse en pizz au premier temps, accord en pizz aux deux autres), nappe de cordes douce
      if (k === 0) add(s0, 'carte', 'violoncellesPizz', A.basse, null, .85);
      A.voix.forEach(v => add(s0, 'carte', 'violonsTenu', v, len, chaud ? .55 : .35));
      // Combat : basse staccato au premier temps, accords staccato aux deux autres, croches qui tournent sur l'accord
      if (k === 0) add(s0, 'combat', 'violoncellesStac', A.basse, null, 1);
      const tour = [v0, v1, v2, v1 + 12 > 76 ? v1 : v1 + 12, v2, v1];
      for (let i = 0; i < len * 2; i++) add(s0 + i * .5, 'combat', 'violonsStac', tour[i % 6], null, i === 0 ? .55 : .3);
      if (k === 0) add(s0, 'combat', 'timbale', tb, null, 1);
      // Gardien : cordes graves tenues à l'octave, timbales aux trois temps
      add(s0, 'gardien', 'violoncellesTenu', A.basse, len, .8);
      add(s0, 'gardien', 'violonsTenu', A.basse + 12, len, .55);
      if (k === 0) [1, 2].forEach(o => add(b + o, 'gardien', 'timbale', tb, null, .55));
    });
    const A0 = ACCORDS[segs[0]];
    // L'accord qui sonne au temps `o` de la mesure (deux accords se partagent la mesure 31).
    const au = (o) => ACCORDS[segs[Math.min(segs.length - 1, Math.floor(o / (TEMPS_MESURE / segs.length)))]];
    // Carte : « pa pa » de la valse, en pizz ; Combat : les mêmes temps en accords staccato
    [1, 2].forEach(o => {
      const A = au(o);
      add(b + o, 'carte', 'violonsPizz', A.voix[o], null, .45);
      A.voix.forEach(v => add(b + o, 'combat', 'violonsStac', v, null, o === 1 ? .7 : .55));
    });
    // Carte : harpe qui monte au début de chaque phrase de huit mesures
    if (mesure % 8 === 0) [A0.basse, ...A0.voix, A0.voix[0] + 12, A0.voix[1] + 12].forEach((m, i) => add(b + i * .5, 'carte', 'harpe', m, null, i ? .5 : .8));
    // Carte : contre-chant de piano aigu (couleur de célesta) dans la seconde phrase et le retour
    if ((mesure >= 8 && mesure < 16) || fin) [1, 1.5, 2, 2.5].forEach((o, i) => add(b + o, 'carte', 'piano', A0.voix[[2, 1, 0, 1][i]] + 12, null, .5));
    // Grelots : la troïka arrive au coin du feu (B), et ne repart plus
    if (chaud || fin) { add(b + 1, 'carte', 'grelots', null, null, .7, mesure % 2); add(b + 2, 'carte', 'grelots', null, null, .5, (mesure + 1) % 2); }
    for (let i = 0; i < 6; i++) add(b + i * .5, 'combat', 'grelots', null, null, i % 2 ? .45 : .8, i % 2);
    // Triangle aux fins de phrase, arbre à cloches aux départs
    if (mesure % 8 === 7) { add(b, 'carte', 'triangle', null, null, .8, 1); add(b, 'combat', 'triangle', null, null, 1, 1); }
    if (mesure === 0 || mesure === 16) add(b, 'carte', 'arbre', null, null, .8, mesure ? 1 : 0);
    if (mesure % 4 === 3) add(b + 2.5, 'combat', 'timbale', 36 + ((A0.basse - 36) % 12 + 12) % 12, null, .7);
  });
  for (const [b, m, d] of MELODIE) {
    add(b, 'carte', 'melodieSolstice', m, d, .8);                                 // clarinette, puis flûte au passage suivant
    if (Number.isInteger(b) && b % TEMPS_MESURE === 0) add(b, 'carte', 'glock', m + 12, null, .6);   // le glockenspiel aux temps forts
    add(b, 'combat', 'cor', m - 12, d, .85);
    add(b, 'combat', 'glock', m + 12, null, .45);
    add(b, 'gardien', 'cor', m, d, .7);
  }
  return ev.sort((a, b) => a[0] - b[0]);
}
export const EVENEMENTS = arranger();

export const PARTITION = {
  id: 'solstice', bpm: BPM, temps: TEMPS, evenements: EVENEMENTS, instruments: INSTRUMENTS,
  alterne: { melodieSolstice: ['clarinette', 'flute'] },
  // Moins de caverne qu'au Donjon : une salle chaude, pas une galerie.
  reverb: { duree: 3.2, envoi: .34 },
  temoin: (note, t, spb) => {
    MELODIE.slice(0, 5).forEach(([b, m, d]) => { note('clarinette', m, t + b * spb, d * spb, .8, 'carte'); note('glock', m + 12, t + b * spb, null, .5, 'carte'); });
    ACCORDS.Gm.voix.forEach(v => note('violonsTenu', v, t, 6 * spb, .45, 'carte'));
    note('arbre', null, t, null, .7, 'carte', 0);
  }
};
