function autoLinks(list, i) {   // sans flèches posées par l'agent : le séjour au centre, chaque pièce y ramène, les pièces d'une même zone se relient
  const zone = (n) => /chambre|salle de bain|salle d.eau|dressing|suite|wc|toilette/i.test(n) ? "nuit" : /ext[ée]rieur|jardin|piscine|terrasse|balcon|fa[çc]ade|garage|cour\b|entr[ée]e/i.test(n) ? "dehors" : "vivre";
  let h = list.findIndex((r) => /s[ée]jour|salon|living|pi[eè]ce de vie|salle . manger/i.test(r.name || "")); if (h < 0) h = 0;
  const hub = list[h], r = list[i], out = [];
  if (i === h) { const others = list.filter((_, k) => k !== h), n = others.length; others.forEach((o, k) => out.push({ to: o.id, yaw: Math.round(-150 + (300 / Math.max(1, n)) * (k + 0.5)), pitch: -14 })); return out; }
  out.push({ to: hub.id, yaw: 180, pitch: -14 });
  const mates = list.filter((o, k) => k !== i && k !== h && zone(o.name || "") === zone(r.name || ""));
  mates.forEach((o, k) => out.push({ to: o.id, yaw: k % 2 ? -90 : 90, pitch: -14 }));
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
    const step = (k) => { const i = order.indexOf(viewer.getScene()); viewer.loadScene(order[(i + k + order.length) % order.length]); };
    $("#vxPrev").onclick = () => step(-1); $("#vxNext").onclick = () => step(1);
    $("#vxFs").onclick = () => { const el = document.documentElement; if (document.fullscreenElement) document.exitFullscreen?.(); else (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el); };
    if (order.length < 2) $(".vx-bl").classList.add("one");
  };
  // façon Pedra : on « marche » vers le point (léger rapprochement), puis la vue suivante arrive en fondu, même direction
  let walking = false, H0 = innerWidth < 700 ? 110 : 120, SC = {};
  // 360 sans plafond/sol : on ne laisse voir que la partie nette (cadrage resserré, pas de flou en haut ni en bas)
  const sharpView = (c) => c && (c[0] < 90 || c[1] > -90) ? { minPitch: c[1], maxPitch: c[0], avoidShowingBackground: true, pitch: Math.min(c[0], Math.max(c[1], -4)),
    hfov: Math.min(H0, 360 * Math.atan(Math.tan((c[0] - c[1]) / 360 * Math.PI) * innerWidth / innerHeight) / Math.PI) } : { minPitch: -85, maxPitch: 85 };
  const walk = (to, yaw, pitch) => {
    if (walking || !viewer) return; walking = true;
    viewer.lookAt(Math.max(pitch ?? -12, -12), yaw, Math.max(50, viewer.getHfov() - 40), 550, () => { viewer.loadScene(to, SC[to]?.pitch ?? 0, "sameAzimuth", SC[to]?.hfov ?? H0); walking = false; });
  };
  function openTour(startId, fromFilm) {
    const list = V.rooms || []; if (!list.length) return;
    order = list.map((r) => r.id);
    const first = rooms[startId] ? startId : list[0].id;
    const scenes = SC = {};
    list.forEach((r, i) => {
      let links = r.links && r.links.length ? r.links : [];
      if (!links.length) links = autoLinks(list, i);
      scenes[r.id] = { type: "equirectangular", panorama: r.pano, yaw: r.yaw0 || 0, pitch: -4, hfov: H0, minHfov: 20, maxHfov: 120, autoLoad: true, ...sharpView(r.sharp),
        hotSpots: links.filter((l) => rooms[l.to]).map((l) => ({ type: "info", yaw: l.yaw, pitch: Math.max(l.pitch ?? -12, -14), cssClass: "go",
          clickHandlerFunc: () => walk(l.to, l.yaw, l.pitch),
          createTooltipFunc: (d) => { d.innerHTML = `<span class="ring"></span><span class="lab">${esc(rooms[l.to].name)}</span>`; } })) };
    });
    // toutes les pièces chargées d'avance : on change de pièce sans écran de chargement
    list.forEach((r) => { const im = new Image(); im.decoding = "async"; im.src = r.pano; });
    $("#tour").hidden = false; $("#tourBack").hidden = !fromFilm; $("#walk").hidden = true; $(".tbar .ttl").hidden = true;
    document.documentElement.style.overflow = "hidden";
    if (viewer) { viewer.loadScene(first); return; }
    viewer = pannellum.viewer("pano", { default: { firstScene: first, sceneFadeDuration: 450, autoLoad: true, showControls: false, mouseZoom: true, keyboardZoom: true, friction: 0.12 }, scenes });
    ui();
    viewer.on("load", () => viewer.setHfov(viewer.getHfov(), false));   // 360 sans plafond/sol : cadrage resserré dès l'ouverture
    const mark = (sid) => { $("#vxRoom").textContent = rooms[sid]?.name || ""; };
    viewer.on("scenechange", mark); mark(first);
  }
  $("#tourBack").addEventListener("click", () => { $("#tour").hidden = true; document.documentElement.style.overflow = ""; });
  $("#walk").addEventListener("click", () => openTour($("#walk").dataset.room, true));

  if (V.type === "immersive" && V.property?.flash && window.FlashTour) window.FlashTour.run(V, { openTour });
  else openTour((V.rooms || [])[0]?.id, false);
})();
