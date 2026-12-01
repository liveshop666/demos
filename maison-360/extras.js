/* Visite 360 — fonctions « comme Pedra », communes à l'appli et aux visites publiées / téléchargées.
   - versions IA d'une pièce (Rénover, Meubler, Modification personnalisée, Flouter, Vider) : un bouton par sorte,
     visible seulement si la pièce en a ; un toucher passe à la version suivante puis revient à l'original,
     en gardant la même direction et le même zoom ; une étiquette indique la version affichée
   - points d'information : un rond « i » qui ouvre une petite fiche (titre, texte, photo)
   - voile de chargement pendant le changement de pièce
   Données d'une pièce : versions = [{ kind, pano }], infos = [{ yaw, pitch, title, text, img }]. */
(() => {
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  // même ordre et mêmes mots que Pedra
  const KINDS = [
    ["renover", "Rénover", "Rénové"], ["meubler", "Meubler", "Meublé"], ["perso", "Modification personnalisée", "Modifié"],
    ["flouter", "Flouter", "Flouté"], ["vider", "Vider", "Pièce vide"],
  ];
  const roomOf = (sid) => String(sid || "").split("~")[0];
  const versionId = (rid, i) => `${rid}~${i}`;

  // scènes en plus : une par version (mêmes passages que l'original), et points d'information ajoutés à l'original
  function addScenes(scenes, room) {
    const base = scenes[room.id]; if (!base) return;
    const infos = (room.infos || []).map((p) => infoSpot(p));
    base.hotSpots = (base.hotSpots || []).concat(infos);
    (room.versions || []).forEach((v, i) => { if (v?.pano) scenes[versionId(room.id, i)] = { ...base, panorama: v.pano, hotSpots: base.hotSpots }; });
  }

  // ---------- points d'information ----------
  let card = null;
  function openCard(p) {
    card?.remove();
    card = document.createElement("div"); card.className = "tx-card";
    card.innerHTML = `<div class="tx-box" role="dialog" aria-modal="true"><button class="tx-x" aria-label="Fermer">×</button>${p.img ? `<img src="${esc(p.img)}" alt="">` : ""}<h3>${esc(p.title || "")}</h3>${p.text ? `<p>${esc(p.text)}</p>` : ""}</div>`;
    const close = () => { card?.remove(); card = null; removeEventListener("keydown", key); };
    const key = (e) => { if (e.key === "Escape") close(); };
    card.addEventListener("click", (e) => { if (e.target === card || e.target.closest(".tx-x")) close(); });
    ["mousedown", "pointerdown", "touchstart", "touchmove", "wheel"].forEach((t) => card.addEventListener(t, (e) => e.stopPropagation()));
    addEventListener("keydown", key);
    (document.fullscreenElement || document.body).appendChild(card);
  }
  function infoSpot(p) {
    return { type: "info", yaw: p.yaw, pitch: p.pitch ?? 0, cssClass: "tx-info",
      createTooltipFunc: (d) => { d.innerHTML = `<span class="tx-i">i</span>${p.title ? `<span class="tx-lab">${esc(p.title)}</span>` : ""}`; },
      clickHandlerFunc: () => openCard(p) };
  }

  // ---------- boutons des versions + voile de chargement ----------
  function mount(viewer, rooms, host) {
    const bar = document.createElement("div"); bar.className = "tx-bar";
    bar.innerHTML = KINDS.map(([k, label]) => `<button type="button" class="tx-btn" data-k="${k}" hidden><span>${label}</span></button>`).join("");
    const tag = document.createElement("span"); tag.className = "tx-tag"; tag.hidden = true;
    const veil = document.createElement("div"); veil.className = "tx-veil"; veil.innerHTML = `<span class="tx-spin"></span>`;
    host.append(bar, tag, veil);
    const room = () => rooms[roomOf(viewer.getScene())];
    const shown = () => { const s = viewer.getScene(), i = s.includes("~") ? +s.split("~")[1] : -1; return i; };
    const paint = () => {
      const r = room(), vs = r?.versions || [], cur = shown();
      bar.querySelectorAll(".tx-btn").forEach((b) => { const has = vs.some((v) => v?.kind === b.dataset.k && v.pano); b.hidden = !has; b.classList.toggle("on", cur >= 0 && vs[cur]?.kind === b.dataset.k); });
      const k = cur >= 0 ? KINDS.find((x) => x[0] === vs[cur]?.kind) : null;
      tag.hidden = !k; if (k) tag.textContent = vs[cur]?.label || k[2];
      bar.classList.toggle("empty", !vs.length);
    };
    bar.addEventListener("click", (e) => {
      const b = e.target.closest(".tx-btn"); if (!b) return;
      const r = room(); if (!r) return;
      // versions de cette sorte : on passe à la suivante, puis on revient à l'original (comme Pedra)
      const list = (r.versions || []).map((v, i) => ({ v, i })).filter((x) => x.v?.kind === b.dataset.k && x.v.pano).map((x) => x.i);
      const cur = shown(), pos = list.indexOf(cur), next = pos + 1 < list.length ? list[pos + 1] : -1;
      // même direction, même zoom : seule l'image change
      viewer.loadScene(next < 0 ? r.id : versionId(r.id, next), viewer.getPitch(), viewer.getYaw(), viewer.getHfov());
    });
    viewer.on("scenechangefadein", () => veil.classList.add("on"));
    viewer.on("scenechange", () => { paint(); setTimeout(() => veil.classList.remove("on"), 300); });
    viewer.on("load", () => { veil.classList.remove("on"); paint(); });
    paint();
    return { paint };
  }

  window.TourExtras = { addScenes, mount, roomOf, KINDS, openCard };
})();
