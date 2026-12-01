/**
 * Les répliques de l'hôte de la saison. Provisoires : Clément les reprendra
 * avec le personnage (Mendares pour le Solstice Noir).
 */
export const VOIX = {
  "solstice-noir-2026": {
    accueil: [
      "La nuit s'allonge. Une porte par jour, jusqu'au Solstice.",
      "Chaque soir, une porte de plus. Ne laissez pas la nuit les refermer.",
    ],
    defiPret: ["Voilà qui est fait. La nuit vous le rendra."],
    defiFait: ["Rien d'autre ce soir. Revenez quand la lune sera passée."],
    nuit: ["La nuit du Solstice est tombée. La dernière porte vous attend."],
    nuitOuverte: ["La dernière porte est ouverte. Le Solstice est à vous, jusqu'au bout de la nuit."],
    grace: ["Le Solstice est passé. Ce qui reste ouvert le sera jusqu'à la fin de l'année."],
  },
};

/** Une réplique, stable pour la journée. */
export function replique(saisonId, humeur, jour) {
  const lignes = VOIX[saisonId]?.[humeur] || VOIX[saisonId]?.accueil || [""];
  const n = [...jour].reduce((s, c) => s + c.charCodeAt(0), 0);
  return lignes[n % lignes.length];
}
