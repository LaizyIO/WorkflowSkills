// La connexion d'un dossier de revue, jouée comme Slipstream la joue (skill revue-dossier, FEAT-038).
// Chargé par verifier-dossier.mjs et par releve-ecrans.mjs : les deux ouvrent une page sous un profil.
//
//   const connexion = creerConnexion({ dossier, projet, base });
//   await connexion.poser(page, profil);        // avant page.goto
//
// `stockage` : la valeur du profil rangée sous une clé de la page. `recette` : le mot de passe du
// compte de test est lu là où le dossier le dit (fichier du projet hors git, ou coffre Azure), l'API
// de connexion est appelée d'ici, et la page ne reçoit que ce que la recette range (le jeton).
// Le mot de passe reste en mémoire le temps de l'appel : jamais affiché, jamais écrit, absent des
// messages d'erreur.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { environnementDe, exigerApplication } from "./application.mjs";

const hote = (u) => (["localhost", "[::1]"].includes(u.hostname) ? "127.0.0.1" : u.hostname.toLowerCase());
const origineDe = (u) => `${u.protocol}//${hote(u)}:${u.port || (u.protocol === "https:" ? 443 : 80)}`;

/** Remplit les emplacements d'une valeur de recette. `c.secret` absent : `{secret}` est refusé. */
function remplir(v, c) {
  if (Array.isArray(v)) return v.map((x) => remplir(x, c));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, remplir(x, c)]));
  if (typeof v !== "string") return v;
  const valeur = (nom) => {
    const champ = (chemin) => chemin.split(".").reduce((o, k) => (o == null ? o : o[k]), c.reponse) ?? (() => { throw new Error(`la réponse de l'API de connexion n'a pas de champ « ${chemin} »`); })();
    if (nom === "compte") return c.compte;
    if (nom === "secret") { if (c.secret === undefined) throw new Error("« {secret} » n'a sa place que dans un appel"); return c.secret; }
    if (nom.startsWith("echeance:reponse.")) return Date.now() + Number(champ(nom.slice(17))) * 1000;
    if (nom.startsWith("reponse.")) return champ(nom.slice(8));
    if (nom in c.variables) return c.variables[nom];
    throw new Error(`emplacement « {${nom}} » inconnu dans la recette`);
  };
  const seul = /^\{([\w.:-]+)\}$/.exec(v);
  return seul ? valeur(seul[1]) : v.replace(/\{([\w.:-]+)\}/g, (_, nom) => String(valeur(nom)));
}

function lireSecret(projet, source, profil) {
  if (source?.type === "fichier") {
    const rel = String(source.chemin ?? "").replace(/\\/g, "/");
    if (!rel || /^([a-zA-Z]:|\/)/.test(rel) || rel.split("/").includes("..")) throw new Error("le fichier des comptes doit être un chemin dans le projet");
    if (!existsSync(join(projet, rel))) throw new Error(`le fichier des comptes de test est introuvable dans le projet (${rel})`);
    const ligne = readFileSync(join(projet, rel), "utf8").split(/\r?\n/).find((l) => !l.trimStart().startsWith("#") && l.slice(0, l.indexOf("=")).trim().toLowerCase() === profil.compte.toLowerCase());
    const secret = ligne?.slice(ligne.indexOf("=") + 1).trim();
    if (!secret) throw new Error(`pas de mot de passe pour le compte « ${profil.compte} » dans ${rel}`);
    return secret;
  }
  if (source?.type === "coffre-azure") {
    const nom = source.noms?.[profil.id];
    if (!/^[A-Za-z0-9-]{3,24}$/.test(source.coffre ?? "") || !/^[A-Za-z0-9-]{1,127}$/.test(nom ?? "")) throw new Error(`le dossier ne dit pas quel secret du coffre lire pour le profil « ${profil.id} »`);
    try {
      // La sortie d'erreur d'`az` n'est pas reprise.
      return execFileSync(process.platform === "win32" ? "az.cmd" : "az", ["keyvault", "secret", "show", "--vault-name", source.coffre, "--name", nom, "--query", "value", "--output", "tsv"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], shell: process.platform === "win32", timeout: 40000 }).trim();
    } catch {
      throw new Error(`le secret « ${nom} » du coffre ${source.coffre} n'a pas pu être lu (az login, droits sur le coffre ?)`);
    }
  }
  throw new Error("la recette ne dit pas où lire le mot de passe (fichier ou coffre-azure)");
}

/**
 * `dossier` : un dossier de revue, ou seulement ses champs `connexion` et `profils` (un brouillon
 * suffit pour relever les écrans). `projet` : la racine du projet. `base` : l'adresse de la page.
 */
export function creerConnexion({ dossier, projet, base }) {
  const connexion = dossier.connexion;
  // Une adresse que la déclaration de revue d'application dit porter des données réelles ne reçoit
  // aucune connexion d'ici, quel que soit le dossier (SPEC-001 §9.3).
  // Une déclaration présente mais fausse arrête tout (exigerApplication lève) : elle ne vaut pas « maquette ».
  const application = projet ? exigerApplication(projet) : null;
  if (application && base && environnementDe(application, base)?.donnees === "reelles") {
    throw new Error(`${new URL(base).origin} porte des données réelles (.revue/application.json) : aucune page n'y est ouverte d'ici. Relève et vérifie sur le bac à sable ou sur l'application lancée en local.`);
  }
  const sessions = new Map(); // profil → ce que la page doit ranger, ou l'erreur

  /** Joue la recette pour un profil, une fois : ce que la page doit ranger pour être connectée. */
  async function sessionDe(profil) {
    if (sessions.has(profil.id)) return sessions.get(profil.id);
    const jouer = async () => {
      const page = new URL(base);
      const env = (connexion.environnements ?? []).find((e) => { try { return origineDe(new URL(e.origine)) === origineDe(page); } catch { return false; } });
      if (!env) throw new Error(`la recette de connexion ne prévoit pas l'adresse ${page.origin}`);
      if (!profil.compte) throw new Error(`le dossier ne nomme pas le compte de test du profil « ${profil.id} »`);
      const c = { compte: profil.compte, variables: env.variables ?? {}, reponse: undefined };
      const secret = lireSecret(projet, env.secret, profil);
      const rangements = [];
      for (const e of connexion.etapes ?? []) {
        if (e.type === "appeler") {
          const u = new URL(remplir(e.adresse, c), page);
          // Le mot de passe ne part que vers l'hôte de la page visitée, et pas en clair depuis du https.
          if (hote(u) !== hote(page) || (page.protocol === "https:" && u.protocol !== "https:")) throw new Error(`la recette appelle ${u.origin} : seul l'hôte de la page visitée est permis`);
          const avec = { ...c, secret };
          const r = await fetch(u, { method: e.methode ?? "POST", redirect: "manual", headers: { ...(e.corps !== undefined ? { "Content-Type": "application/json" } : {}), ...remplir(e.entetes ?? {}, avec) }, ...(e.corps !== undefined ? { body: JSON.stringify(remplir(e.corps, avec)) } : {}), signal: AbortSignal.timeout(15000) }).catch(() => { throw new Error(`l'API de connexion ne répond pas (${u.origin})`); });
          if (!r.ok) throw new Error([400, 401, 403].includes(r.status) ? `le compte « ${profil.compte} » est refusé par l'API de connexion (${r.status})` : `l'API de connexion répond ${r.status} (${u.origin})`);
          c.reponse = await r.json().catch(() => undefined);
        } else if (e.type === "ranger") {
          const v = remplir(e.valeur, c);
          rangements.push({ zone: e.zone === "local" ? "local" : "session", cle: e.cle, valeur: typeof v === "string" ? v : JSON.stringify(v) });
        } else throw new Error(`étape de recette inconnue : « ${e.type} »`);
      }
      return rangements;
    };
    const resultat = await jouer().catch((e) => e);
    sessions.set(profil.id, resultat);
    return resultat;
  }

  return {
    type: connexion?.type ?? null,
    /**
     * À appeler avant `page.goto` : la session est posée avant que la page ne démarre.
     * `avant` : la page est l'état d'avant le lot ; le lecteur n'y rejoue pas la recette.
     */
    async poser(page, profil, { avant = false } = {}) {
      if (!profil) return;
      if (connexion?.type === "stockage") {
        await page.addInitScript(({ zone, cle, valeur }) => (zone === "local" ? localStorage : sessionStorage).setItem(cle, valeur), { zone: connexion.zone, cle: connexion.cle, valeur: profil.valeur ?? profil.id });
      }
      if (connexion?.type === "recette" && !avant) {
        const session = await sessionDe(profil);
        if (session instanceof Error) throw new Error(`connexion impossible sous le profil « ${profil.id} » : ${session.message}`);
        await page.addInitScript((rangements) => { for (const r of rangements) (r.zone === "local" ? localStorage : sessionStorage).setItem(r.cle, r.valeur); }, session);
      }
    },
  };
}
