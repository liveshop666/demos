function autoLinks(list, i) {   // sans flèches posées par l'agent (façon Pedra) : la pièce suivante devant, la précédente derrière, rien d'autre
  const out = [];
  if (i < list.length - 1) out.push({ to: list[i + 1].id, yaw: 0, pitch: -14 });
  if (i > 0) out.push({ to: list[i - 1].id, yaw: 180, pitch: -14 });
  return out;
}
/* Visite téléchargée (SolveLab 360) : démarre le Flash Tour ou la visite 360°, sans aucun serveur SolveLab.
   Les données sont dans window.VISITE (écrites dans index.html), les fichiers dans le dossier medias/. */
(() => {
  const V = window.VISITE;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  document.title = `${V.title} · Visite`;
  if (V.brand) $("#brand").hidden = false;
  const rooms = Object.fromEntries((V.rooms || []).map((r) => [r.id, r]));

  // ---------- visite 360° (façon Pedra) : l'image reste fixe, c'est le visiteur qui la bouge ----------
  let viewer = null, order = [];
  const RO = (sid) => (window.TourExtras ? window.TourExtras.roomOf(sid) : sid);   // une version (« id~n ») appartient à sa pièce
  const ui = () => {
    if ($("#vx")) return;
    const d = document.createElement("div"); d.id = "vx";
    d.innerHTML = `<div class="vx-tl"><button id="vxIn" aria-label="Zoomer">+</button><button id="vxOut" aria-label="Dézoomer">−</button><span class="vx-chip" id="vxTitle"></span></div>
      <div class="vx-bl"><button id="vxPrev" aria-label="Pièce précédente">‹</button><button id="vxNext" aria-label="Pièce suivante">›</button><span id="vxRoom"></span></div>
      <button class="vx-fs" id="vxFs" aria-label="Plein écran"><svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>`;
    $("#tour").appendChild(d);
    $("#vxTitle").textContent = V.title || "";
    $("#vxIn").onclick = () => viewer.setHfov(viewer.getHfov() - 15);
    $("#vxOut").onclick = () => viewer.setHfov(viewer.getHfov() + 15);
    const step = (k) => { const i = order.indexOf(RO(viewer.getScene())); viewer.loadScene(order[(i + k + order.length) % order.length], "same", "same", "same"); };   // comme Pedra : on garde la direction du regard
    $("#vxPrev").onclick = () => step(-1); $("#vxNext").onclick = () => step(1);
    $("#vxFs").onclick = () => { const el = document.documentElement; if (document.fullscreenElement) document.exitFullscreen?.(); else (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el); };
    if (order.length < 2) $(".vx-bl").classList.add("one");
  };
// façon Pedra : un seul rond par passage. Même pièce en double → un seul ; deux pièces proches → deux ronds écartés
  // (plus jamais de choix « Chambre / WC » dans un seul rond)
  const groupLinks = (links) => { const out = [], seen = new Set();   // un rond par pièce, jamais regroupés (demande de Rudy)
  for (const l of links) { if (seen.has(l.to)) continue; seen.add(l.to); out.push({ yaw: l.yaw, pitch: l.pitch, items: [l] }); }
  // deux ronds trop proches : on les écarte un peu pour pouvoir toucher chacun
  for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) { const d = ((out[j].yaw - out[i].yaw + 540) % 360) - 180;
    if (Math.abs(d) < 16 && Math.abs((out[i].pitch ?? -12) - (out[j].pitch ?? -12)) < 10) { const m = out[i].yaw + d / 2, s = d >= 0 ? 1 : -1; out[i].yaw = m - 8 * s; out[j].yaw = m + 8 * s; } }
  return out; };
  // façon Pedra : on « marche » vers le point (léger rapprochement), puis la vue suivante arrive en fondu, même direction
  // champ de vue façon Pedra : à l'horizontale 120° ; téléphone debout → hauteur de vue 90°, largeur d'après l'écran
  const fitHfov = () => { const a = innerWidth / innerHeight; return a >= 1 ? 120 : Math.round(2 * Math.atan(a) * 180 / Math.PI); };
  let walking = false, H0 = fitHfov(), SC = {}, LK = {};
  // façon Pedra : en arrivant dans une pièce, on regarde vers l'intérieur (dos au passage par lequel on est entré)
  const arrive = (from, to) => { const map = LK; return (() => { const L = map[to] || [], b = L.find((l) => l.to === from); if (!b) return "sameAzimuth";
  // dos au passage d'où l'on vient ; s'il y a un autre passage de ce côté (moins de 100°), on arrive face à lui : on voit où aller ensuite
  const t = b.yaw + 180, d = (y) => Math.abs(((y - t + 540) % 360) - 180);
  const o = L.filter((l) => l.to !== from).sort((x, y) => d(x.yaw) - d(y.yaw))[0];
  return (((t) + 540) % 360) - 180; })(); };
  // 360 sans plafond/sol : on ne laisse voir que la partie nette (cadrage resserré, pas de flou en haut ni en bas)
  const sharpView = (c) => c && (c[0] < 90 || c[1] > -90) ? { minPitch: c[1], maxPitch: c[0], avoidShowingBackground: true, pitch: Math.min(c[0], Math.max(c[1], -4)),
    hfov: Math.min(H0, 360 * Math.atan(Math.tan((c[0] - c[1]) / 360 * Math.PI) * innerWidth / innerHeight) / Math.PI) } : { minPitch: -85, maxPitch: 85 };
  const walk = (to, yaw, pitch) => {   // comme Pedra : simple fondu 0,5 s (arrivée dos au passage, regard à l'horizontale)
    if (walking || !viewer) return; walking = true;
    const ay = arrive(RO(viewer.getScene()), to), sc = SC[to] || {};
    viewer.loadScene(to, ay === "sameAzimuth" ? (sc.pitch ?? 0) : Math.min(sc.maxPitch ?? 90, Math.max(sc.minPitch ?? -90, 0)), ay, sc.hfov ?? H0);
    setTimeout(() => (walking = false), 600);
  };
  function openTour(startId, fromFilm) {
    const list = V.rooms || []; if (!list.length) return;
    order = list.map((r) => r.id);
    const first = rooms[startId] ? startId : list[0].id;
    const scenes = SC = {}; LK = {};
    list.forEach((r, i) => {
      let links = r.links && r.links.length ? r.links : [];
      if (!links.length) links = autoLinks(list, i);
      LK[r.id] = links;
      scenes[r.id] = { type: "equirectangular", panorama: r.pano, yaw: r.yaw0 ?? 0, pitch: -4, hfov: H0, minHfov: 20, maxHfov: 120, autoLoad: true, ...sharpView(r.sharp),
        hotSpots: groupLinks(links.filter((l) => rooms[l.to])).map((g) => ({ type: "info", yaw: g.yaw, pitch: g.pitch ?? -12, cssClass: "go",
          clickHandlerFunc: (e) => { if (g.items.length === 1) return walk(g.items[0].to, g.yaw, g.pitch); const b = e?.target?.closest?.("[data-to]"), el = e?.target?.closest?.(".go");
            if (b) { el?.classList.remove("open"); const l = g.items.find((x) => x.to === b.dataset.to); return walk(l.to, l.yaw, l.pitch); } el?.classList.toggle("open"); },
          createTooltipFunc: (d) => { d.innerHTML = `<span class="ring"></span><span class="lab">${g.items.length > 1 ? g.items.map((l) => esc(rooms[l.to].name)).join(" · ") : "Naviguer vers " + esc(rooms[g.items[0].to].name)}</span>` + (g.items.length > 1 ? `<span class="pick">${g.items.map((l) => `<button type="button" data-to="${esc(l.to)}">${esc(rooms[l.to].name)}</button>`).join("")}</span>` : ""); } })) };
    });
    list.forEach((r) => window.TourExtras?.addScenes(scenes, r));   // comme Pedra : versions IA et points d'information
    // toutes les pièces chargées d'avance : on change de pièce sans écran de chargement
    list.forEach((r) => { const im = new Image(); im.decoding = "async"; im.src = r.pano; });
    $("#tour").hidden = false; $("#tourBack").hidden = !fromFilm; $("#walk").hidden = true; $(".tbar .ttl").hidden = true;
    document.documentElement.style.overflow = "hidden";
    if (viewer) { viewer.loadScene(first); return; }
    viewer = pannellum.viewer("pano", { default: { firstScene: first, sceneFadeDuration: 500, autoLoad: true, showControls: false, mouseZoom: true, keyboardZoom: true, doubleClickZoom: false, capturedKeyNumbers: [27, 37, 38, 39, 40, 61, 65, 68, 83, 87, 107, 109, 173, 187, 189], friction: 0.12 }, scenes });
    ui();
    window.TourExtras?.mount(viewer, rooms, $("#tour"));
    viewer.on("load", () => viewer.setHfov(viewer.getHfov(), false));
    addEventListener("orientationchange", () => setTimeout(() => { H0 = fitHfov(); viewer.setHfov(H0, false); }, 200));   // 360 sans plafond/sol : cadrage resserré dès l'ouverture
    const mark = (sid) => { $("#vxRoom").textContent = rooms[RO(sid)]?.name || ""; };
    viewer.on("scenechange", mark); mark(first);
  }
  $("#tourBack").addEventListener("click", () => { $("#tour").hidden = true; document.documentElement.style.overflow = ""; });
  $("#walk").addEventListener("click", () => openTour($("#walk").dataset.room, true));

  if (V.type === "immersive" && V.property?.flash && window.FlashTour) window.FlashTour.run(V, { openTour });
  else openTour((V.rooms || [])[0]?.id, false);
})();
