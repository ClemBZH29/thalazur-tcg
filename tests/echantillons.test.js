/** Les échantillons publiés (MP3) suivent leurs sources (WAV). Voir scripts/sons.mjs. */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { describe, expect, test } from "vitest";

const SOURCES = new URL("../sources/son/orchestre/", import.meta.url);
const PUBLIES = new URL("../public/son/orchestre/", import.meta.url);
const noms = (dossier, ext) => readdirSync(dossier).filter((f) => f.endsWith(ext)).map((f) => f.slice(0, -ext.length)).sort();

describe("échantillons de la musique", () => {
  test("chaque source a sa copie publiée, et inversement (npm run sons)", () => {
    const sources = noms(SOURCES, ".wav");
    expect(sources.length).toBeGreaterThan(50);
    expect(noms(PUBLIES, ".mp3")).toEqual(sources);
  });

  test("aucun WAV n'est publié", () => {
    expect(noms(PUBLIES, ".wav")).toEqual([]);
  });

  test("le moteur lit des MP3", () => {
    const musique = readFileSync(new URL("../src/son/musique.js", import.meta.url), "utf8");
    expect(musique).toContain("nom + '.mp3'");
    expect(musique).not.toContain("nom + '.wav'");
  });

  test("ce qu'un joueur télécharge pour la musique reste sous 2,5 Mo", () => {
    const total = readdirSync(PUBLIES).filter((f) => f.endsWith(".mp3"))
      .reduce((s, f) => s + statSync(new URL(f, PUBLIES)).size, 0);
    expect(total).toBeLessThan(2.5 * 1048576);
  });
});
