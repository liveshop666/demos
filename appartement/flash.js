(() => {
/* Flash Tour — la visite se lit comme UNE seule vidéo continue pilotée par le scroll.
   - chaque pièce = un extrait vidéo (image clé toutes les 4 images → il suit le doigt image par image, dans les deux sens)
   - caméra continue : plongée « drone » sur le 1er plan, avancée lente dans chaque pièce (ralentie au milieu),
     traversée vers la pièce suivante (la caméra avance pendant que la pièce suivante se pose), recul final
   - aucun fondu au noir : une pièce apparaît toujours par-dessus la précédente
   - défilement amorti à la molette (Lenis), natif au doigt ; chapitres quand la caméra entre dans une nouvelle zone
   - chargement progressif : les premières pièces tout de suite, la suite pendant qu'on défile
   - fin : carte « Demander une visite » ; bouton « Se balader en 360° » quand la pièce a une 360 */
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const css = (href) => { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = href; document.head.appendChild(l); };
const script = (src) => new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = rej; document.body.appendChild(s); });
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };

async function run(V, { openTour }) {
  const P = V.property, segs = P.flash.segments.filter((s) => s.video || s.img);
  const $ = (s) => document.querySelector(s);
  css("https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;1,400&family=Manrope:wght@400;500;600&display=swap");
  css((window.FX_BASE ?? "/") + "flash.css?v=7");   // FX_BASE : dossier du lecteur (visite téléchargée = "./")
  document.title = `${P.title} · Flash Tour`;
  document.body.classList.add("fx");

  // ---------- frise : début de chaque pièce (les fondus se chevauchent) ----------
  // film continu (« cine ») : les plans s'enchaînent image pour image (passages générés entre les pièces) →
  // pas de fondu, pas de zoom ajouté : c'est la caméra de la vidéo qui fait tout le mouvement
  const CINE = !!P.flash.cine;
  const XF = CINE ? 0.0001 : 0.9, END = 3.6;      // durée d'un fondu, durée de la carte de fin (secondes de vidéo)
  const starts = []; let t = 0;
  // film continu : deux pièces qui se suivent SANS plan de passage → fondu doux (jamais de « mur qui s'ouvre »)
  const FADE = 0.9, fadeIn = segs.map((s, i) => CINE && i > 0 && !s.link && !segs[i - 1].link);
  segs.forEach((s, i) => { starts.push(t); t += s.d - (i < segs.length - 1 ? (CINE ? (fadeIn[i + 1] ? FADE : 0) : XF) : 0); });
  const lastEnd = t, total = lastEnd + END;

  // ---------- page ----------
  const a = P.agency || {};
  const tel = a.phone ? a.phone.replace(/[^\d+]/g, "") : "";
  const root = document.createElement("div");
  root.id = "fx";
  root.innerHTML = `
    <div class="fx-loader" id="fxLoad"><p class="fx-k">Flash Tour</p><h1>${esc(P.title)}</h1><div class="fx-lbar"><span id="fxLbar"></span></div></div>
    <div class="fx-stage" id="fxStage">
      ${segs.map((s, i) => `<div class="fx-layer" data-i="${i}">${s.video
        ? `<video muted playsinline preload="auto" poster="${esc(s.poster || "")}"></video>`
        : `<img alt="${esc(s.title)}" src="${esc(s.img)}" decoding="async">`}</div>`).join("")}
      ${segs[0].video ? `<div class="fx-layer fx-outro"><video muted playsinline preload="auto" poster="${esc(segs[0].poster || "")}"></video></div>` : ""}
      <div class="fx-vig"></div>
    </div>
    <div class="fx-caps">
      <div class="fx-cap fx-hero" id="fxHero"><p class="fx-k">${esc(P.status || "")}${P.ref ? " · Réf. " + esc(P.ref) : ""}</p><h1>${esc(P.title)}</h1>
        <p class="fx-sub">${esc(P.tagline || "")}</p><p class="fx-price">${esc(P.priceLabel || "")}</p>
        ${(P.specs || []).length ? `<ul class="fx-specs">${P.specs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}</div>
      ${segs.map((s, i) => `<div class="fx-cap ${s.chapter ? "fx-chap" : "fx-room"}" data-c="${i}">${s.chapter
        ? `<p class="fx-k">${esc(s.chapter)}</p><h2>${esc(s.title)}</h2>`
        : `<p class="fx-k">${esc(s.zone || "")}</p><h3>${esc(s.title)}</h3>`}</div>`).join("")}
    </div>
    <div class="fx-end" id="fxEnd"><div class="fx-card">
      <p class="fx-k">${esc(P.finalKicker || "Fin de la visite")}</p><h2>${esc(P.finalTitle || "Découvrez le bien")}</h2>
      <p class="fx-price">${esc(P.title)}${P.priceLabel ? " · " + esc(P.priceLabel) : ""}</p>
      <p class="fx-agent">${[a.agent, a.name, a.phone].filter(Boolean).map(esc).join(" · ")}</p>
      ${a.email || tel ? `<form class="fx-form" id="fxForm">
        <input name="n" placeholder="Nom" autocomplete="name" required>
        <input name="e" type="email" placeholder="Email" autocomplete="email" required>
        <input name="d" type="date" aria-label="Date souhaitée">
        <button class="fx-cta" type="submit">Demander une visite</button>
      </form>` : ""}
      <div class="fx-row">${tel ? `<a class="fx-ghost" href="tel:${esc(tel)}">Appeler</a>` : ""}${(V.rooms || []).length ? `<button class="fx-ghost" id="fxWalk">Se balader en 360°</button>` : ""}<button class="fx-ghost" id="fxAgain">Revoir la visite</button></div>
    </div></div>
    <header class="fx-hud"><span>${esc(P.address || P.title)}</span><span><i></i>${esc(P.status || "")}</span></header>
    <div class="fx-cue" id="fxCue">Faites défiler<span></span></div>
    <div class="fx-prog"><span id="fxProg"></span></div>
    <div class="fx-track" id="fxTrack"></div>`;
  document.body.prepend(root);
  ["#film", "#bar", "#load"].forEach((s) => $(s)?.remove());
  const layers = [...root.querySelectorAll(".fx-layer:not(.fx-outro)")], media = layers.map((l) => l.firstElementChild);
  // fin façon drone : la vue d'arrivée (1re pièce) repasse à l'envers sous la carte de fin → la caméra recule
  const outroL = root.querySelector(".fx-outro"), outro = outroL?.firstElementChild;
  const caps = [...root.querySelectorAll("[data-c]")];
  // fond flou (téléphone en vertical) : l'image de la pièce, floutée derrière la vidéo entière
  layers.forEach((L, i) => { const u = segs[i].poster || segs[i].img; if (u) L.style.setProperty("--bg", `url("${u}")`); });
  if (outroL && segs[0].poster) outroL.style.setProperty("--bg", `url("${segs[0].poster}")`);

  // ---------- chargement : 2 premières pièces avant de démarrer, le reste en arrière-plan ----------
  const urls = new Array(segs.length).fill(null);
  const fetchSeg = async (i) => {
    if (!segs[i].video || urls[i]) return;
    try { const r = await fetch(segs[i].video); if (!r.ok) throw 0; urls[i] = URL.createObjectURL(await r.blob()); }
    catch { urls[i] = segs[i].video; }   // en cas de souci : lecture directe depuis le serveur
  };
  const first = segs.map((_, i) => i).slice(0, 2);
  let done = 0; const bar = $("#fxLbar");
  await Promise.all(first.map((i) => fetchSeg(i).then(() => (bar.style.width = (++done / first.length) * 100 + "%"))));
  // téléphone : peu de mémoire → on ne garde que les vidéos autour de la position (avant : tout le film en mémoire = saccades)
  const TOUCH = matchMedia("(pointer: coarse)").matches, AHEAD = TOUCH ? 4 : 99, KEEP = TOUCH ? 3 : 99;
  let cur = 0;
  (async () => { for (;;) {
    let next = -1; for (let i = Math.max(0, cur - 1); i < segs.length && i <= cur + AHEAD; i++) if (segs[i].video && !urls[i]) { next = i; break; }
    if (next < 0) { if (!TOUCH && urls.every((u, i) => u || !segs[i].video)) return; await new Promise((r) => setTimeout(r, 300)); continue; }
    await fetchSeg(next);
  } })();
  const release = () => { if (!TOUCH) return; urls.forEach((u, i) => { if (u && i > 0 && u.startsWith("blob:") && (i < cur - KEEP || i > cur + AHEAD + 1) && !media[i]?.dataset.on) { URL.revokeObjectURL(u); urls[i] = null; } }); };

  // seules les vidéos proches de la position sont branchées (téléphone : peu de décodeurs actifs)
  const attach = (i) => { const v = media[i]; if (!segs[i].video || !urls[i] || v.dataset.on) return; v.dataset.on = "1"; v.src = urls[i]; v.load(); };
  const detach = (i) => { const v = media[i]; if (!segs[i].video || !v.dataset.on) return; delete v.dataset.on; v.removeAttribute("src"); v.load(); };
  media.forEach((v, i) => {
    if (!segs[i].video) return;
    v.addEventListener("seeked", () => { if (v._want != null && Math.abs(v.currentTime - v._want) > FR) v.currentTime = v._want; });
  });
  // tolérance d'une demi-image : sans ça la vidéo oscille sans fin entre 2 images voisines → l'image « tremble »
  const FR = 0.021;
  const seekTo = (v, tt) => {
    if (!v.duration || v.readyState < 1) return;
    tt = Math.min(v.duration - 0.04, Math.max(0, tt)); v._want = tt;
    if (!v.seeking && Math.abs(v.currentTime - tt) > FR) v.currentTime = tt;
  };

  // ---------- défilement amorti ----------
  const UNIT = matchMedia("(max-aspect-ratio: 1/1)").matches ? 18 : 32;   // vh de défilement par seconde de vidéo (téléphone : moins de glissements pour tout voir)
  $("#fxTrack").style.height = `calc(${(total * UNIT).toFixed(1)}vh + 100vh)`;
  await script(window.FX_LENIS || "https://unpkg.com/lenis@1.1.13/dist/lenis.min.js").catch(() => {});
  // au doigt : défilement natif du téléphone (rapide, avec son élan) ; à la molette : amorti par Lenis
  const lenis = window.Lenis ? new window.Lenis({ lerp: 0.085, smoothWheel: true, wheelMultiplier: 0.9, syncTouch: false }) : null;
  const maxY = () => document.documentElement.scrollHeight - innerHeight;

  let walkRoom = null;
  const walkBtn = $("#walk");
  const openWalk = (room) => { lenis?.stop(); openTour(room, true); };
  walkBtn?.addEventListener("click", () => lenis?.stop(), true);
  $("#tourBack")?.addEventListener("click", () => lenis?.start());
  $("#fxWalk")?.addEventListener("click", () => openWalk(walkRoom || V.rooms?.[0]?.id));
  // demande de visite : ouvre l'email de l'agent déjà rempli (ou l'appel s'il n'a pas d'email)
  $("#fxForm")?.addEventListener("submit", (e) => {
    e.preventDefault(); const f = new FormData(e.target), d = f.get("d") ? new Date(f.get("d")).toLocaleDateString("fr-FR") : "à convenir";
    const body = `Bonjour,\n\nJe souhaite visiter « ${P.title} ».\n\nNom : ${f.get("n")}\nEmail : ${f.get("e")}\nDate souhaitée : ${d}\n`;
    location.href = a.email ? `mailto:${a.email}?subject=${encodeURIComponent("Demande de visite · " + P.title)}&body=${encodeURIComponent(body)}` : `tel:${tel}`;
  });
  // iPhone : Safari ne se place dans une vidéo qu'après un premier geste → on « réveille » les vidéos au 1er toucher
  addEventListener("touchstart", () => media.forEach((v) => { if (v.tagName === "VIDEO" && v.dataset.on) v.play().then(() => v.pause()).catch(() => {}); }), { once: true, passive: true });
  $("#fxAgain").addEventListener("click", () => (lenis ? lenis.scrollTo(0, { duration: 2.2 }) : scrollTo({ top: 0, behavior: "smooth" })));

  // ---------- image par image ----------
  let Ts = 0;   // temps lissé (léger amorti en plus de Lenis : la caméra ne « saute » jamais, même sur un coup de molette)
  const frame = (time) => {
    lenis?.raf(time);
    const y = lenis ? lenis.animatedScroll : scrollY;
    const Tr = clamp(y / Math.max(1, maxY())) * total;
    Ts += (Tr - Ts) * 0.3; if (Math.abs(Tr - Ts) < 0.002) Ts = Tr;
    const T = Ts;
    $("#fxProg").style.transform = `scaleX(${(T / total).toFixed(4)})`;
    $("#fxCue").style.opacity = String(1 - clamp(T / 0.8));

    let top = 0;
    segs.forEach((s, i) => {
      const local = T - starts[i], d = s.d;
      const near = local > -6 && local < d + 4;
      if (s.video) { if (near) attach(i); else if (local < -12 || local > d + 10) detach(i); }
      const inV = i === 0 ? local < d : local >= 0 && local < d + (i === segs.length - 1 ? END + 1 : CINE ? (fadeIn[i + 1] ? FADE : 0) : 0.05);
      const op = i === 0 ? 1 : CINE ? (fadeIn[i] ? smooth(local / FADE) : 1) : smooth(local / XF);
      const L = layers[i];
      if (inV || (local >= d && i === segs.length - 1)) {
        L.style.visibility = "visible"; L.style.opacity = op.toFixed(3); if (op > 0.5) top = i;
        // caméra : avancée lente continue + traversée vers la pièce suivante + arrivée qui se pose + plongée drone au début
        const u = clamp(local / d);
        // recadrage façon drone : chaque pièce glisse lentement d'un côté à l'autre (sens alterné), sans jamais montrer de bord
        const dir = i % 2 ? -1 : 1, su = smooth(u);
        let sc = 1.055 + 0.035 * su, ty = 0, tx = dir * 2.2 * (1 - 2 * su);   // zoom léger : on garde la netteté de la vidéo
        if (i > 0) sc += 0.12 * (1 - smooth(local / XF));
        if (i < segs.length - 1) sc += 0.16 * smooth((local - (d - XF)) / XF);
        if (i === 0) { const k = smooth(local / Math.min(d, 3.2)); sc += 0.24 * (1 - k); ty = 7 * (1 - k); }
        L.style.transform = CINE ? "none" : `translate3d(${tx.toFixed(3)}%,${ty.toFixed(3)}%,0) scale(${sc.toFixed(4)})`;
        // la vidéo ralentit au milieu de la pièce (on regarde) et accélère vers les passages
        const uu = CINE ? u : u + 0.22 * Math.sin(2 * Math.PI * u) / (2 * Math.PI);   // film continu : vitesse constante (raccords invisibles)
        if (s.video) seekTo(media[i], (clamp(uu) * (media[i].duration || d)));
        else media[i].style.objectPosition = `${(40 + 20 * clamp(local / d)).toFixed(2)}% 50%`;   // photo : glissement lent, toujours dans le même sens
      } else { L.style.visibility = "hidden"; L.style.opacity = "0"; }
    });
    // fin : la vue d'arrivée revient en fondu et se lit à l'envers (la caméra recule), puis la carte apparaît
    const fin = clamp((T - lastEnd - 1.2) / (END - 1.4));   // le dernier plan respire ~1 s avant le panneau
    if (outro) {
      const k = (T - (lastEnd - XF)) / (END + XF);
      if (T > lastEnd - 10 && !outro.dataset.on && urls[0]) { outro.dataset.on = "1"; outro.src = urls[0]; outro.load(); outro.addEventListener("loadedmetadata", () => seekTo(outro, outro.duration), { once: true }); }
      if (k > 0) {
        const kk = smooth(k);   // recul + prise de hauteur : l'image rétrécit et le ciel revient
        outroL.style.visibility = "visible"; outroL.style.opacity = smooth(k / 0.35).toFixed(3);
        outroL.style.transform = `translate3d(0,${(3 * kk).toFixed(2)}%,0) scale(${(1.3 - 0.24 * kk).toFixed(4)})`;
        seekTo(outro, (1 - clamp(k)) * (outro.duration || 0));
      }
      else { outroL.style.visibility = "hidden"; outroL.style.opacity = "0"; }
    }
    $("#fxEnd").style.opacity = smooth(fin).toFixed(3); $("#fxEnd").style.pointerEvents = fin > 0.5 ? "auto" : "none";

    // textes : titre du bien au début, puis le nom de chaque pièce quand la caméra y arrive
    $("#fxHero").style.opacity = (1 - smooth((T - 1.6) / 1.2)).toFixed(3);
    caps.forEach((c, i) => {
      if (i === 0 || segs[i].link) { c.style.opacity = "0"; return; }   // pas de titre sur un passage
      const local = T - starts[i], d = segs[i].d;
      const o = Math.min(smooth((local - XF * 0.6) / 0.6), 1 - smooth((local - (d - XF - 0.5)) / 0.5));
      c.style.opacity = Math.max(0, o).toFixed(3);
      c.style.transform = `translateY(${((1 - smooth((local - XF * 0.6) / 0.6)) * 14).toFixed(1)}px)`;
    });

    // « Se balader en 360° » quand la pièce affichée a sa 360
    if (top !== cur) { cur = top; release(); }
    const room = segs[top]?.pano; walkRoom = room || walkRoom;
    if (walkBtn) { const show = !!(room && (V.rooms || []).some((r) => r.id === room)) && fin < 0.3 && $("#tour").hidden; walkBtn.hidden = !show; if (show) walkBtn.dataset.room = room; }
    requestAnimationFrame(frame);
  };
  for (let i = 0; i < Math.min(3, segs.length); i++) attach(i);
  await new Promise((r) => { const v = media[0]; if (!segs[0].video || v.readyState >= 2) return r(); v.addEventListener("loadeddata", r, { once: true }); setTimeout(r, 2500); });
  requestAnimationFrame(frame);
  setTimeout(() => $("#fxLoad").classList.add("done"), 80);
}

window.FlashTour = { run };
})();
