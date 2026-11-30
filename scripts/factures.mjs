#!/usr/bin/env node
/**
 * Les factures internes de la boutique (27/11/2026), tirées de Firestore :
 * le livre des recettes en CSV, et les factures en une page HTML à imprimer
 * ou enregistrer en PDF. Les factures ne sont pas envoyées aux acheteurs.
 *
 *   node scripts/factures.mjs <clé du compte de service.json> [année] [dossier]
 *
 * La clé est celle du serveur de la boutique (rôle « Utilisateur Cloud
 * Datastore ») : elle reste sur ton poste, n'est jamais dans le dépôt. Sans
 * année, l'année en cours. Sans dossier, le dossier courant. Les factures de
 * test (TEST-…) sont écartées.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lister } from "../worker/boutique/src/firestore.js";

const [cle, anneeArg, dossier = "."] = process.argv.slice(2);
if (!cle) {
  console.error("Usage : node scripts/factures.mjs <clé du compte de service.json> [année] [dossier]");
  process.exit(1);
}
const annee = Number(anneeArg) || new Date().getFullYear();
const compte = JSON.parse(readFileSync(cle, "utf8"));

const factures = (await lister(compte, "factures"))
  .filter((f) => f.reel && f.numero?.startsWith(`F${annee}-`))
  .sort((a, b) => a.numero.localeCompare(b.numero));

const jour = (d) => new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
const euros = (c) => `${(c / 100).toFixed(2).replace(".", ",")} €`;
const csv = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
const echapper = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// Le livre des recettes : date, numéro, client, nature, montant, mode de paiement.
const lignes = [["Date", "Facture", "Client", "Nature de la vente", "Montant (EUR)", "Mode de paiement", "Référence du paiement"]];
for (const f of factures) {
  lignes.push([jour(f.date), f.numero, f.client?.nom, f.lignes?.designation, (f.total / 100).toFixed(2).replace(".", ","), f.paiement?.mode, f.paiement?.reference]);
}
const total = factures.reduce((s, f) => s + (f.total || 0), 0);
lignes.push(["", "", "", "Total", (total / 100).toFixed(2).replace(".", ","), "", ""]);
const fichierCsv = join(dossier, `livre-des-recettes-${annee}.csv`);
// Point-virgule et BOM : Excel en français l'ouvre tel quel.
writeFileSync(fichierCsv, `\uFEFF${lignes.map((l) => l.map(csv).join(";")).join("\r\n")}\r\n`);

const page = (f) => `<section class="facture">
  <header><div><b>${echapper(f.vendeur?.nom)}</b><br>${echapper(f.vendeur?.adresse)}<br>SIRET ${echapper(f.vendeur?.siret)}<br>${echapper(f.vendeur?.rcs)}</div>
  <div class="droite"><h1>Facture ${echapper(f.numero)}</h1>Date : ${jour(f.date)}<br>Commande : ${echapper(f.commande)}</div></header>
  <p><b>Client :</b> ${echapper(f.client?.nom)}</p>
  <table><thead><tr><th>Désignation</th><th>Qté</th><th>Prix unitaire</th><th>Total</th></tr></thead>
  <tbody><tr><td>${echapper(f.lignes?.designation)}</td><td>${f.lignes?.quantite}</td><td>${euros(f.lignes?.prixUnitaire)}</td><td>${euros(f.total)}</td></tr></tbody>
  <tfoot><tr><td colspan="3">Total à payer</td><td>${euros(f.total)}</td></tr></tfoot></table>
  <p>${echapper(f.tva)}.</p>
  <p>Payée le ${jour(f.paiement?.date)} par ${echapper(f.paiement?.mode)} (référence ${echapper(f.paiement?.reference)}).</p>
</section>`;
const fichierHtml = join(dossier, `factures-${annee}.html`);
writeFileSync(fichierHtml, `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Factures ${annee}</title><style>
body{font:13px/1.5 Arial,sans-serif;color:#111;margin:0}
.facture{padding:32px 40px;page-break-after:always}
header{display:flex;justify-content:space-between;margin-bottom:24px}
.droite{text-align:right} h1{font-size:20px;margin:0 0 6px}
table{width:100%;border-collapse:collapse;margin:16px 0} th,td{border:1px solid #999;padding:6px 8px;text-align:left}
td:nth-child(n+2),th:nth-child(n+2){text-align:right} tfoot td{font-weight:bold}
</style></head><body>${factures.map(page).join("\n") || "<p>Aucune facture.</p>"}</body></html>`);

console.log(`${factures.length} facture(s) en ${annee}, total ${euros(total)}.`);
console.log(`→ ${fichierCsv}\n→ ${fichierHtml}`);
