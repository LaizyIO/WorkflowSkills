// What the skill plays inside the visited page (skill revue-dossier): the lookup of a target, the gestures
// of a stop and the click of a declared path, with the same rules as the readers. Loaded by
// verifier-dossier.mjs and verifier-carte.mjs through `addInitScript`: the function must stay
// self-contained, nothing of this module exists in the page.

// Les mêmes règles que le calque de Slipstream (apps/desktop/src-tauri/src/visite/calque.js), jouées dans la page.
export const DANS_LA_PAGE = () => {
  function trouver(c, niveau = 0) {
    if (!c || !document.body) return null;
    try {
      if (c.css) {
        const e = document.querySelector(c.css);
        if (e) return { e, regle: "css" };
      }
      if (c.section) {
        for (const s of document.querySelectorAll("section")) {
          const h = s.querySelector("h1,h2,h3,h4");
          if (h && h.textContent.includes(c.section)) return { e: s, regle: "section" };
        }
      }
      if (c.texte) {
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let n;
        while ((n = w.nextNode())) {
          if (!n.nodeValue.includes(c.texte) || !n.parentElement) continue;
          let e = n.parentElement;
          for (let i = 0; i < (c.remonter || 0); i++) e = e.parentElement || e;
          return { e, regle: "texte" };
        }
      }
      if (c.sinon && niveau < 3) {
        const r = trouver(c.sinon, niveau + 1);
        return r ? { e: r.e, regle: `sinon > ${r.regle}` } : null;
      }
    } catch (err) {
      return { erreur: String(err.message ?? err) };
    }
    return null;
  }
  function trouverTous(c) {
    try {
      if (c?.css) {
        const tous = [...document.querySelectorAll(c.css)];
        if (tous.length) return tous;
      }
    } catch {}
    const r = trouver(c);
    return r?.e ? [r.e] : [];
  }
  const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
  function pageStable(silence = 180, limite = 2500) {
    return new Promise((fini) => {
      let calme = setTimeout(finir, silence);
      const veille = new MutationObserver(() => {
        clearTimeout(calme);
        calme = setTimeout(finir, silence);
      });
      const butee = setTimeout(finir, limite);
      function finir() {
        veille.disconnect();
        clearTimeout(calme);
        clearTimeout(butee);
        fini();
      }
      veille.observe(document.body, { childList: true, subtree: true, characterData: true });
    });
  }
  function saisir(el, valeur) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const pose = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    pose ? pose.call(el, valeur) : (el.value = valeur);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  /**
   * Un clic complet, appui compris : des composants s'ouvrent à l'appui et non au clic (menus et listes
   * déroulantes de Radix, par exemple). `el.click()` seul les laisse fermés.
   */
  function cliquer(el) {
    const r = el.getBoundingClientRect();
    const o = { bubbles: true, cancelable: true, composed: true, view: window, button: 0, buttons: 1, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
    const p = { ...o, pointerId: 1, pointerType: "mouse", isPrimary: true };
    if (window.PointerEvent) el.dispatchEvent(new PointerEvent("pointerdown", p));
    el.dispatchEvent(new MouseEvent("mousedown", o));
    if (window.PointerEvent) el.dispatchEvent(new PointerEvent("pointerup", { ...p, buttons: 0 }));
    el.dispatchEvent(new MouseEvent("mouseup", { ...o, buttons: 0 }));
    el.click();
  }
  // Les fenêtres, comme le lecteur les voit et les referme (packages/calque de Laizy Revue, `fenetres`, `fermerFenetres`).
  const SELECTEUR_FENETRE = "[role=dialog], [role=alertdialog], dialog[open], [aria-modal=true]";
  function ouverte(f) {
    if (!f.isConnected || (f instanceof HTMLDialogElement && !f.open) || f.getAttribute("data-state") === "closed") return false;
    const r = f.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const s = getComputedStyle(f);
    return s.visibility !== "hidden" && s.display !== "none";
  }
  function fenetres() {
    const toutes = [...document.querySelectorAll(SELECTEUR_FENETRE)].filter(ouverte);
    return toutes.filter((f) => !toutes.some((g) => g !== f && g.contains(f)));
  }
  function nomDeFenetre(f) {
    const parIds = (f.getAttribute("aria-labelledby") ?? "").split(/\s+/).map((id) => (id ? (document.getElementById(id)?.textContent ?? "") : "")).join(" ");
    return (f.getAttribute("aria-label") || parIds || f.querySelector("h1, h2, h3, h4, [role=heading]")?.textContent || "sans titre").trim().replace(/\s+/g, " ").slice(0, 80);
  }
  async function fermer(liste) {
    for (const f of liste) {
      if (!ouverte(f)) continue;
      const echap = { key: "Escape", code: "Escape", keyCode: 27, bubbles: true, cancelable: true, composed: true };
      (f.contains(document.activeElement) ? document.activeElement : f).dispatchEvent(new KeyboardEvent("keydown", echap));
      await attendre(150);
      if (!ouverte(f)) continue;
      const bouton = f.querySelector('[aria-label="Fermer"], [aria-label="Close"], [aria-label="Fermer la fenêtre"]') ?? [...f.querySelectorAll("button")].find((b) => /^(fermer|close)$/i.test(b.textContent.trim()));
      if (bouton) {
        cliquer(bouton);
        await attendre(200);
      }
      if (ouverte(f) && f instanceof HTMLDialogElement) f.close();
    }
  }
  /** Ce qui distingue un élément, d'une page à l'autre : sa balise, son nom, sa fenêtre, le début de son texte. */
  function signature(e) {
    const f = e.closest(SELECTEUR_FENETRE);
    return { balise: e.tagName.toLowerCase(), nom: e.getAttribute("aria-label") ?? "", fenetre: f ? nomDeFenetre(f) : "", texte: (e.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 60) };
  }
  let ouvertesParPreparation = [];
  /** Passer à un autre arrêt, comme le lecteur : refermer ce que la préparation d'avant a ouvert, puis ce qui ne tient pas la cible. */
  window.__quitter = async (arret) => {
    await pageStable();
    const fermees = [];
    const deja0 = trouver(arret.lieu.cible)?.e;
    const aFermer = ouvertesParPreparation.filter((f) => ouverte(f) && !(deja0 && f.contains(deja0)));
    fermees.push(...aFermer.map(nomDeFenetre));
    await fermer(aFermer);
    ouvertesParPreparation = [];
    const deja = trouver(arret.lieu.cible)?.e;
    if (deja || arret.lieu.preparation?.length) {
      const liste = fenetres().filter((f) => !(deja && f.contains(deja)));
      fermees.push(...liste.map(nomDeFenetre));
      await fermer(liste);
    }
    return fermees;
  };
  window.__verifier = async (arret) => {
    await pageStable();
    const fenetresAvant = new Set(fenetres());
    const gestes = [];
    for (const g of arret.lieu.preparation ?? []) {
      if (g.saufSi && trouver(g.saufSi)?.e) {
        gestes.push(`${g.type} : sauté, la page est déjà dans l'état voulu`);
        continue;
      }
      if (g.type === "attendre") {
        const fin = performance.now() + (g.ms ?? 2000);
        while (g.cible && !trouver(g.cible)?.e && performance.now() < fin) await attendre(80);
        if (!g.cible) await attendre(Math.min(g.ms ?? 0, 3000));
        gestes.push(g.cible ? `attendre : ${trouver(g.cible)?.e ? "arrivé" : "JAMAIS ARRIVÉ"}` : `attendre ${g.ms} ms`);
        continue;
      }
      const tous = trouverTous(g.cible);
      const vises = (g.rangs ?? [0]).map((r) => tous[r]).filter(Boolean);
      for (const el of vises) {
        if (g.type === "cocher") {
          if (!el.checked) el.click();
        } else if (g.type === "cliquer") cliquer(el);
        else if (g.type === "remplir") saisir(el, g.valeur ?? "");
      }
      gestes.push(`${g.type} : ${vises.length} élément(s) sur ${(g.rangs ?? [0]).length} visé(s), ${tous.length} trouvé(s)${vises.length < (g.rangs ?? [0]).length ? " — INCOMPLET" : ""}`);
      await attendre(60);
    }
    ouvertesParPreparation = fenetres().filter((f) => !fenetresAvant.has(f));
    let r = null;
    for (let i = 0; i < 40 && !(r = trouver(arret.lieu.cible))?.e; i++) await attendre(80);
    if (!r?.e) return { trouve: false, gestes, erreur: r?.erreur, fenetres: fenetres().map(nomDeFenetre) };
    // Les temps de l'arrêt : chaque élément vers lequel le projecteur se déplace pendant la lecture doit exister,
    // et son « des » doit être un passage du texte, dans l'ordre.
    const temps = [];
    let apres = -1;
    for (const [i, t] of (Array.isArray(arret.temps) ? arret.temps : []).entries()) {
      const pos = typeof t?.des === "string" && typeof arret.texte === "string" ? arret.texte.indexOf(t.des) : -1;
      const el = t?.cible ? trouver(t.cible)?.e : null;
      const b = el?.getBoundingClientRect();
      temps.push({ n: i + 1, des: t?.des ?? "", passage: pos >= 0, ordre: pos > apres, trouve: !!el, taille: !!b && b.width >= 4 && b.height >= 4, meme: !!el && el === r.e });
      if (pos > apres) apres = pos;
    }
    r.e.scrollIntoView({ block: "center" });
    const b = r.e.getBoundingClientRect();
    // Ce qui gêne la cible : une fenêtre ouverte qui ne la tient pas, un élément posé sur elle.
    const etrangeres = fenetres().filter((f) => !f.contains(r.e)).map(nomDeFenetre);
    const x = Math.min(Math.max(b.left + b.width / 2, 1), innerWidth - 1);
    const y = Math.min(Math.max(b.top + b.height / 2, 1), innerHeight - 1);
    const dessus = document.elementFromPoint(x, y);
    const couverte = dessus && !r.e.contains(dessus) && !dessus.contains(r.e) ? `<${dessus.tagName.toLowerCase()}>${dessus.closest(SELECTEUR_FENETRE) ? ` de la fenêtre « ${nomDeFenetre(dessus.closest(SELECTEUR_FENETRE))} »` : ""} « ${(dessus.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40)} »` : null;
    const sig = signature(r.e);
    r.e.style.setProperty("outline", "3px solid #5eead4", "important");
    r.e.style.setProperty("outline-offset", "4px", "important");
    return { trouve: true, temps, regle: r.regle, gestes, signature: sig, etrangeres, couverte, w: Math.round(b.width), h: Math.round(b.height), part: Math.round((b.width * b.height * 100) / (innerWidth * innerHeight)), balise: r.e.tagName.toLowerCase() };
  };
  // ---------- the declared path of a screen (`depuis` of the map) ----------
  // The same rules as the cursor of Laizy Revue (packages/calque, `way.ts` and `press`): the target must be
  // something a person could click, nothing may cover it, and the click lands on what is drawn at the point
  // the cursor aims at (a link inside a row, for instance).

  function clickable(e) {
    if (e.closest("[inert], [hidden], [aria-disabled=true]") || e.disabled === true) return false;
    const r = e.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const root = document.documentElement;
    if (r.right + scrollX <= 0 || r.bottom + scrollY <= 0 || r.left + scrollX >= Math.max(innerWidth, root.scrollWidth)) return false;
    if (getComputedStyle(e).visibility !== "visible") return false;
    let { left, top, right, bottom } = r;
    for (let p = e; p; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.opacity === "0") return false;
      if (p === e || p === root || p === document.body) continue;
      const q = p.getBoundingClientRect();
      if (/hidden|clip/.test(s.overflowX)) (left = Math.max(left, q.left)), (right = Math.min(right, q.right));
      if (/hidden|clip/.test(s.overflowY)) (top = Math.max(top, q.top)), (bottom = Math.min(bottom, q.bottom));
      if (right - left < 1 || bottom - top < 1) return false;
      if (s.position === "fixed") break;
    }
    return true;
  }
  /** What a real click on the element reaches, or null when something covers it. */
  function hitOf(e) {
    for (const r of [e.getBoundingClientRect(), ...[...e.getClientRects()].slice(0, 3)]) {
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 46));
      if (top && e.contains(top)) return top;
    }
    return null;
  }
  let aimed = null;
  /** Finds what a declared path clicks, without clicking: the rule that found it, or why it cannot be clicked. */
  window.__aim = async (cible) => {
    await pageStable();
    aimed = null;
    let found = null;
    const end = performance.now() + 1500;
    while (!((found = trouver(cible))?.e && clickable(found.e)) && performance.now() < end) await attendre(50);
    if (!found?.e) return { problem: found?.erreur ? `cible illisible (${found.erreur})` : "cible introuvable" };
    const e = found.e;
    if (!clickable(e)) return { problem: "la cible existe mais ne peut pas être cliquée (cachée, repliée ou désactivée)" };
    const r = e.getBoundingClientRect();
    if (r.top < 0 || r.bottom > innerHeight) e.scrollIntoView({ block: "center" });
    await attendre(60);
    const hit = hitOf(e);
    if (!hit) return { problem: "la cible est couverte par un autre élément" };
    const drawn = hit.closest("*:not(svg):not(svg *)");
    aimed = drawn && e.contains(drawn) ? drawn : e;
    // A button says what it does; a link or a row shows data. Only the first is worth reading before the click.
    const button = aimed.closest("button, [role=button], [role=menuitem], input[type=submit], input[type=button]");
    return { rule: found.regle, button: button ? (button.innerText || button.value || button.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ") : null };
  };
  /** The click itself, on what `__aim` found. */
  window.__press = () => cliquer(aimed);
};
