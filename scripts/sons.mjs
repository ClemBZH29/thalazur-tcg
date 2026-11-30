/**
 * Les échantillons de la musique, des sources vers le site.
 *
 *   npm run sons            convertit ce qui manque ou a changé
 *   npm run sons -- --tout  reconvertit tout
 *
 * Les sources sont des WAV (mono, 22 050 Hz, 16 bits) dans
 * `sources/son/orchestre/` : elles ne sont pas publiées. Le site sert leur
 * copie en MP3 dans `public/son/orchestre/`, près de quatre fois plus légère :
 * 6,3 Mo de WAV faisaient 1,7 Mo de MP3 le 13/11/2026, et c'est ce que
 * télécharge un joueur à sa première musique. Les MP3 sont versionnés : le
 * déploiement n'a pas besoin de ce script.
 *
 * Deux réglages, mesurés sur les 71 échantillons (énergie par bande de 1 kHz,
 * source contre MP3 décodé) :
 * - **44 100 Hz** et non 22 050 : à 22 050 Hz le format MP3 coupe tout ce qui
 *   dépasse 10 kHz, quel que soit le débit. Les grelots, l'arbre à cloches,
 *   le triangle et le glockenspiel y perdaient leur brillance (bande de
 *   10 kHz à -40 dB et plus). Rééchantillonné, tout le spectre passe.
 * - **96 kb/s** : chaque bande reste à 1 dB de la source au plus. À
 *   64 kb/s (1,1 Mo), le glockenspiel s'écartait de près de 3 dB.
 *
 * Demande `ffmpeg` dans le PATH (https://ffmpeg.org). Le nom du fichier ne
 * change pas, seule l'extension : `src/son/musique.js` lit `<nom>.mp3`.
 * tests/echantillons.test.js vérifie que chaque source a sa copie.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SOURCES = fileURLToPath(new URL("../sources/son/orchestre/", import.meta.url));
const SORTIE = fileURLToPath(new URL("../public/son/orchestre/", import.meta.url));
const DEBIT = "96k";
const FREQUENCE = "44100";

const tout = process.argv.includes("--tout");

try {
  execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
} catch {
  console.error("ffmpeg est introuvable. Installez-le (https://ffmpeg.org) et ajoutez-le au PATH, puis relancez.");
  process.exit(1);
}

mkdirSync(SORTIE, { recursive: true });
const sources = readdirSync(SOURCES).filter((f) => f.endsWith(".wav")).sort();
let faits = 0, avant = 0, apres = 0;
for (const f of sources) {
  const entree = SOURCES + f;
  const sortie = SORTIE + f.replace(/\.wav$/, ".mp3");
  avant += statSync(entree).size;
  if (tout || !existsSync(sortie) || statSync(sortie).mtimeMs < statSync(entree).mtimeMs) {
    // Sans étiquette ID3 : le fichier commence par le son. L'en-tête Xing
    // reste (défaut de ffmpeg) : il dit au décodeur où le son commence vraiment.
    execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", entree, "-map_metadata", "-1",
      "-ar", FREQUENCE, "-c:a", "libmp3lame", "-b:a", DEBIT, "-id3v2_version", "0", sortie]);
    faits++;
  }
  apres += statSync(sortie).size;
}

const orphelins = readdirSync(SORTIE).filter((f) => f.endsWith(".mp3") && !sources.includes(f.replace(/\.mp3$/, ".wav")));
const mo = (o) => (o / 1048576).toFixed(1).replace(".", ",");
console.log(`${sources.length} échantillons, ${faits} converti(s) : ${mo(avant)} Mo de WAV, ${mo(apres)} Mo de MP3.`);
if (orphelins.length) console.log(`Sans source (à retirer de public/son/orchestre/) : ${orphelins.join(", ")}`);
