#!/usr/bin/env node
/**
 * Publie une annonce (fichier Markdown de discord/annonces/) dans #annonces,
 * au nom du bot Bodégué, depuis une GitHub Action (30/11/2026).
 *
 *   node scripts/annonce-discord.mjs discord/annonces/fichier.md            aperçu, rien n'est envoyé
 *   node scripts/annonce-discord.mjs discord/annonces/fichier.md --publier  envoie
 *
 * Même format et même rendu que `publier-annonce.js` du dossier Discord (hors
 * dépôt), mais par l'API REST de Discord, sans dépendance : en-tête `titre`,
 * `mention` (extensions | carte | aucune), `image`, `lien`. Le jeton du bot
 * vient de la variable DISCORD_TOKEN (secret GitHub), jamais du dépôt ;
 * DISCORD_GUILD_ID n'est utile que si le bot est sur plusieurs serveurs.
 *
 * Les identifiants des messages envoyés sont affichés à la fin : les reporter
 * dans annonces/publiees.json du dossier Discord, pour qu'une correction
 * passée par `npm run annonce -- … --publier` modifie l'annonce au lieu d'en
 * poster une seconde.
 */
import { readFile } from "node:fs/promises";

const SALON = "annonces";
const COULEUR = 0xe8a33d;
const ROLES_MENTION = { extensions: "Alerte extensions", carte: "Alerte carte du jour" };
const LIMITE_EMBED = 4000;

const args = process.argv.slice(2);
const publier = args.includes("--publier");
const chemin = args.find((a) => !a.startsWith("--"));
if (!chemin) { console.error("Indique le fichier de l'annonce."); process.exit(1); }

const brut = (await readFile(chemin, "utf8")).replace(/\r\n/g, "\n");
const entete = brut.match(/^---\n([\s\S]*?)\n---\n?/);
const meta = {};
for (const ligne of entete?.[1].split("\n") ?? []) {
  const m = ligne.match(/^(\w+)\s*:\s*(.*)$/);
  if (m) meta[m[1]] = m[2].trim();
}
const corps = brut.slice(entete?.[0].length ?? 0).trim();
if (!meta.titre || !corps) { console.error("Titre ou texte manquant."); process.exit(1); }
const mention = meta.mention && meta.mention !== "aucune" ? ROLES_MENTION[meta.mention] : null;

const texte = corps
  .replace(/^#{1,3}\s+(.+)$/gm, "\n**$1**")
  .replace(/^\s*[*+]\s+/gm, "- ")
  .replace(/\n{3,}/g, "\n\n")
  .trim();

function decouper(t, max) {
  const morceaux = [];
  let courant = "";
  for (const bloc of t.split(/\n\n/)) {
    if ((courant + "\n\n" + bloc).length > max && courant) { morceaux.push(courant); courant = bloc; }
    else courant = courant ? `${courant}\n\n${bloc}` : bloc;
  }
  if (courant) morceaux.push(courant);
  return morceaux;
}
const morceaux = decouper(texte, LIMITE_EMBED);
const messages = [];
for (const [i, m] of morceaux.entries()) {
  const dernier = messages.at(-1);
  if (dernier && dernier.taille + m.length <= 5800) { dernier.parts.push(i); dernier.taille += m.length; }
  else messages.push({ parts: [i], taille: m.length + (i === 0 ? meta.titre.length : 0) });
}

if (!publier) {
  console.log(`Aperçu : « ${meta.titre} »${mention ? ` (mention @${mention})` : ""}, ${texte.length} caractères, ${messages.length} message(s)\n`);
  console.log(texte);
  console.log("\nRien n'a été envoyé. Ajoute --publier pour publier.");
  process.exit(0);
}

const jeton = process.env.DISCORD_TOKEN?.trim();
if (!jeton) { console.error("DISCORD_TOKEN absent."); process.exit(1); }
async function api(methode, route, corpsJson) {
  const r = await fetch(`https://discord.com/api/v10${route}`, {
    method: methode,
    headers: { authorization: `Bot ${jeton}`, "content-type": "application/json" },
    body: corpsJson ? JSON.stringify(corpsJson) : undefined,
  });
  if (!r.ok) throw new Error(`Discord a refusé ${methode} ${route.replace(/\d{15,}/g, "…")} (${r.status}) : ${(await r.text()).slice(0, 200)}`);
  return r.status === 204 ? null : r.json();
}

const moi = await api("GET", "/users/@me");
const serveurs = await api("GET", "/users/@me/guilds");
const guildId = process.env.DISCORD_GUILD_ID?.trim() || (serveurs.length === 1 ? serveurs[0].id : null);
if (!guildId) throw new Error("Le bot est sur plusieurs serveurs : renseigne DISCORD_GUILD_ID.");
const salons = await api("GET", `/guilds/${guildId}/channels`);
const salon = salons.find((c) => c.name === SALON && [0, 5].includes(c.type));
if (!salon) throw new Error(`Salon #${SALON} introuvable.`);
const role = mention ? (await api("GET", `/guilds/${guildId}/roles`)).find((r) => r.name === mention) : null;
if (mention && !role) throw new Error(`Rôle « ${mention} » introuvable.`);
const avatar = moi.avatar ? `https://cdn.discordapp.com/avatars/${moi.id}/${moi.avatar}.png` : undefined;

const embeds = morceaux.map((m, i) => {
  const lie = m.replace(/#([\p{L}\p{N}_-]+)/gu, (tout, n) => {
    const cible = salons.find((c) => c.name === n);
    return cible ? `<#${cible.id}>` : tout;
  });
  const e = { color: COULEUR, description: lie };
  if (i === 0) Object.assign(e, { title: meta.titre, url: meta.lien || "https://thalazur.io", author: { name: moi.username, icon_url: avatar } });
  if (i === morceaux.length - 1) {
    e.timestamp = new Date().toISOString();
    if (meta.image) e.image = { url: meta.image };
  }
  return e;
});

const envoyes = [];
for (const [n, msg] of messages.entries()) {
  const m = await api("POST", `/channels/${salon.id}/messages`, {
    content: n === 0 && role ? `<@&${role.id}>` : "",
    embeds: msg.parts.map((i) => embeds[i]),
    allowed_mentions: { parse: [], roles: n === 0 && role ? [role.id] : [] },
  });
  // Salon d'annonces : publié aussi pour les serveurs qui le suivent.
  if (salon.type === 5) await api("POST", `/channels/${salon.id}/messages/${m.id}/crosspost`).catch(() => {});
  envoyes.push(m.id);
}
const cle = chemin.split("/").pop();
console.log(`« ${meta.titre} » publiée dans #${salon.name}.`);
console.log("\nÀ reporter dans annonces/publiees.json du dossier Discord :\n");
console.log(JSON.stringify({ [cle]: { titre: meta.titre, messages: envoyes, publiee: new Date().toISOString() } }, null, 2));
