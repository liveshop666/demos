(() => {
  const P = window.PROPERTY;
  const $ = (s) => document.querySelector(s);
  const IMG = (P.assets || "assets/") + "images/"; // dossier du bien
  const U = (x) => (/^(https?:|blob:|data:|medias\/)/.test(x || "") ? x : IMG + x);   // visites publiées : adresses complètes
  const XF = 0.7;                 // durée d'un fondu entre deux plans (unités de scène)
  const scenes = P.scenes;
  const totalD = scenes.reduce((a, s) => a + s.d, 0);
  const fmt = (n) => new Intl.NumberFormat("fr-FR").format(n);
  // Téléphone / tablette : scroll natif (vidéos en pleine définition)
  const TOUCH = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
  let TL = null, STARTS = [], jumping = false; // pour le menu « Pièces »

  /* ---------- Textes ---------- */
  document.title = `${P.title}${P.city ? " — " + P.city : ""} · Flash Tour`;
  $("#loaderTitle").textContent = P.title;
  $("#hudAddress").textContent = P.address || [P.title, P.city].filter(Boolean).join(" · ");
  $("#hudStatus").textContent = [P.status, P.ref && "Réf. " + P.ref].filter(Boolean).join("  ·  ");

  const stats = [
    P.price && ["Prix", fmt(P.price) + " €"],
    P.surface && ["Surface", P.surface + " m²"],
    P.land && ["Terrain", fmt(P.land) + " m²"],
    P.rooms && ["Pièces", P.rooms],
    P.bedrooms && ["Chambres", P.bedrooms],
    P.bathrooms && ["Salles d'eau", P.bathrooms],
  ].filter(Boolean);
  if (!P.price) stats.unshift(["Prix", "Sur demande"]);

  const a = P.agency || {};
  const agentLine = [a.agent, a.name && `Agence ${a.name}`, a.phone, P.ref && `Réf. ${P.ref}`].filter(Boolean).join(" · ");
  const specs = stats.filter(([k]) => k !== "Prix");
  const specList = P.specs ? P.specs.map((f) => `<li>${f}</li>`) : specs.length ? specs.map(([k, v]) => `<li><small>${k}</small>${v}</li>`)
                                : (P.features || []).map((f) => `<li>${f}</li>`);
  const priceTxt = P.priceLabel || (P.price ? fmt(P.price) + " €" : "Prix sur demande");

  /* ---------- Plans (une photo = un plan) ---------- */
  const shotsEl = $("#shots"), capsEl = $("#captions");
  const shots = [], imgs = [];
  scenes.forEach((sc) => {
    const d = document.createElement("div");
    d.className = "shot";
    // Une scène peut être une vidéo (pilotée par le scroll) ou une photo
    const im = document.createElement(sc.video ? "video" : "img");
    if (sc.video) { im.muted = true; im.playsInline = true; im.preload = "auto"; im.poster = U(sc.poster || sc.img); im.setAttribute("aria-hidden", "true"); }
    else { im.alt = sc.captions?.[0]?.kicker || P.title; im.decoding = "async"; }
    d.appendChild(im);
    shotsEl.appendChild(d);
    shots.push(d); imgs.push(im);
  });

  // Légendes
  const capList = [];
  scenes.forEach((sc, i) => (sc.captions || []).forEach((c) => {
    const el = document.createElement("div");
    el.className = "cap " + (c.type || "") + (c.pos === "right" ? " right" : "");
    let html = "";
    if (c.type === "hero") {
      html = `<h1>${P.title.replace(/-/g, "‑")}</h1><p class="sub">${P.city || P.tagline || ""}</p><p class="price">${priceTxt}</p>`;
    } else if (c.type === "specs") {
      html = `<p class="k">${P.specsLabel || "La maison"}</p><ul class="specs">${specList.join("")}</ul>`;
    } else if (c.type === "title") {
      // Carton de chapitre, façon générique de film
      html = `<p class="k">${c.kicker || ""}</p><h2>${c.title || ""}</h2>`;
    } else if (c.type === "final") {
      html = `<h2>${P.finalTitle || "Découvrez la propriété"}</h2><p class="k">${P.finalKicker || "Fin de la visite"}</p>
              ${agentLine ? `<p class="t">${agentLine}</p>` : ""}`;
    } else {
      html = `<p class="k">${c.kicker || ""}</p><h2>${c.title || ""}</h2>` +
             (c.items ? `<ul>${c.items.map((x) => `<li>${x}</li>`).join("")}</ul>` : "");
    }
    el.innerHTML = `<div class="ci">${html}</div>`;
    capsEl.appendChild(el);
    capList.push({ el: el.firstElementChild, scene: i, ...c });
  }));

  /* ---------- Chargement en 2 actes ---------- */
  const load = (i) => new Promise((res) => {
    const im = imgs[i], sc = scenes[i];
    if (sc.video) {
      // Vidéo chargée en entier d'avance : aucune attente pendant le scroll
      const fallback = () => { const ph = document.createElement("img"); ph.src = U(sc.img); ph.alt = P.title; im.replaceWith(ph); imgs[i] = ph; sc.video = null; res(); };
      const get = (u) => fetch(u).then((r) => { if (!r.ok) throw 0; return r.blob(); });
      get(sc.video) // même vidéo pleine définition sur téléphone (plus de version allégée floue)
        .then((b) => { im.onloadeddata = () => res(); im.onerror = fallback; im.src = URL.createObjectURL(b); im.load(); })
        .catch(fallback);
      return;
    }
    im.onload = im.onerror = () => res();
    im.src = U(sc.img);
  });
  const bar = $("#loaderBar");
  let loaded = 0;
  const act1 = [0, 1, 2];
  const act2 = scenes.map((_, i) => i).filter((i) => !act1.includes(i));
  const tick = () => (bar.style.width = (++loaded / act1.length) * 100 + "%");

  Promise.all(act1.map((i) => load(i).then(tick))).then(() => {
    let started = false;
    const go = () => { if (!started) { started = true; start(); } };
    Promise.all(act1.map((i) => imgs[i].decode?.().catch(() => {}))).finally(go);
    setTimeout(go, 1200); // sécurité : on démarre même si le décodage traîne
    act2.forEach(load); // acte 2 en arrière-plan
  });

  /* ---------- Scroll + caméra ---------- */
  function start() {
    gsap.registerPlugin(ScrollTrigger);

    gsap.ticker.lagSmoothing(0);
    if (TOUCH) {
      // Téléphone : défilement natif du doigt, synchronisé avec l'animation, sans saut de barre d'adresse
      ScrollTrigger.config({ ignoreMobileResize: true });
      ScrollTrigger.normalizeScroll(true);
    } else {
      // Ordinateur : défilement lissé à la molette
      const lenis = new Lenis({ lerp: 0.12, smoothWheel: true, wheelMultiplier: 1.15 });
      lenis.on("scroll", ScrollTrigger.update);
      gsap.ticker.add((t) => lenis.raf(t * 1000));
      window.__lenis = lenis;
    }

    const mm = gsap.matchMedia();
    mm.add({ portrait: "(max-aspect-ratio: 1/1)", land: "(min-aspect-ratio: 1/1)" }, (ctx) => build(ctx.conditions.portrait));

    // Effet de vitesse : plus on scrolle vite, plus la caméra "fonce" (léger zoom)
    const shotsEl2 = $("#shots");
    let lastY = scrollY, vel = 0, z = 1;
    gsap.ticker.add(() => {
      if (jumping) { lastY = scrollY; vel = 0; } // saut via le menu : pas d'effet de vitesse
      const dy = Math.abs(scrollY - lastY); lastY = scrollY;
      vel += (Math.min(dy, 120) - vel) * 0.2;
      const target = 1 + vel * 0.0011;
      z += (target - z) * 0.15;
      shotsEl2.style.transform = `scale(${z.toFixed(4)})`;
    });

    gsap.to("#cue", { autoAlpha: 0, scrollTrigger: { start: 10, end: 300, scrub: true } });
    makeMenu();

    setTimeout(() => $("#loader").classList.add("done"), 50);
  }

  const camVars = (st, portrait) => {
    const s = Math.max(st.s ?? 1, 1.14);              // marge pour l'orbite
    const lim = Math.max(0, (s - 1) * 50 - 6.5);       // jamais de bord noir
    const cl = (v) => Math.max(-lim, Math.min(lim, v ?? 0));
    return { scale: s, xPercent: portrait ? 0 : cl(st.x), yPercent: cl(st.y) };
  };

  function build(portrait) {
    const unit = portrait ? 36 : 42; // vh de scroll par unité de scène
    $("#track").style.height = totalD * unit + 100 + "vh";

    const tl = gsap.timeline({
      defaults: { ease: "none" },
      scrollTrigger: { trigger: "#track", start: "top top", end: "bottom bottom", scrub: TOUCH ? 0.35 : true, invalidateOnRefresh: true },
    });

    // Bandes cinéma qui s'ouvrent
    tl.fromTo(".bar", { scaleY: 1 }, { scaleY: 0, duration: 1.4, ease: "power1.inOut" }, 0.2);

    const starts = [];
    let t = 0;
    scenes.forEach((sc, i) => {
      starts.push(t);
      const shot = shots[i], img = imgs[i], last = i === scenes.length - 1;
      const origin = (portrait && sc.mOrigin) || sc.origin || "50% 50%";
      const states = sc.states.map((st) => camVars(st, portrait));

      gsap.set(shot, { autoAlpha: i === 0 ? 1 : 0, scale: 1, xPercent: 0, rotationY: 0 });
      gsap.set(img, { transformOrigin: origin, objectPosition: portrait && sc.m ? sc.m[0] : sc.focus || "50% 50%", ...states[0] });

      // Mouvement de caméra continu, y compris pendant le fondu de sortie
      const span = sc.d + (last ? 0 : XF);
      const seg = span / (states.length - 1);
      for (let k = 1; k < states.length; k++) {
        tl.to(img, { ...states[k], duration: seg, ease: sc.ease?.[k - 1] || "none" }, t + seg * (k - 1));
      }
      // Orbite : la caméra glisse sur le côté en tournant légèrement (effet 3D)
      const dir = sc.orbit ?? (i % 2 ? -1 : 1);
      const k = sc.video ? 0.45 : 1; // la vidéo bouge déjà : orbite plus discrète
      const R = (portrait ? 3.5 : 6) * k, D = (portrait ? 0.025 : 0.035) * k;
      tl.fromTo(img,
        { x: () => dir * D * innerWidth, rotationY: -dir * R, rotationZ: -dir * 0.5, transformPerspective: 1100 },
        { x: () => -dir * D * innerWidth, rotationY: dir * R, rotationZ: dir * 0.5, duration: span, ease: "sine.inOut" }, t);
      // Vidéo : le scroll avance/recule la lecture image par image
      if (sc.video && img.tagName === "VIDEO") {
        const v = img, pr = { p: 0 }, vspan = sc.vEnd ? sc.d * sc.vEnd : span;
        // Une seule demande de position à la fois : la vidéo ne s'embouteille jamais
        if (!v._seekBound) {
          v._seekBound = true;
          v.addEventListener("seeked", () => { if (v._want != null && Math.abs(v.currentTime - v._want) > 0.02) v.currentTime = v._want; });
        }
        tl.fromTo(pr, { p: 0 }, { p: 1, duration: vspan, ease: "none", onUpdate: () => {
          if (!v.duration) return;
          const tt = pr.p * (v.duration - 0.05);
          v._want = tt;
          if (!v.seeking && Math.abs(v.currentTime - tt) > 0.008) v.currentTime = tt;
        } }, t);
      }
      if (portrait && sc.m) tl.fromTo(img, { objectPosition: sc.m[0] }, { objectPosition: sc.m[1], duration: span }, t);

      // Transition d'entrée
      if (i > 0) {
        const prev = shots[i - 1];
        if (sc.enter === "door") {
          // Passer une porte (dedans/dehors) : éblouissement + virage
          tl.fromTo("#flash", { opacity: 0 }, { opacity: 0.92, duration: XF * 0.5, ease: "power2.in" }, t)
            .to("#flash", { opacity: 0, duration: XF * 1.1, ease: "power2.out" }, t + XF * 0.5);
          tl.to(prev, { scale: 1.35, duration: XF * 0.6, ease: "power2.in" }, t);
          tl.fromTo(shot, { autoAlpha: 0, xPercent: 8, rotationY: -12, scale: 1.12, transformPerspective: 1600 },
            { autoAlpha: 1, xPercent: 0, rotationY: 0, scale: 1, duration: XF * 1.6, ease: "power2.out" }, t + XF * 0.35);
          tl.set(prev, { autoAlpha: 0 }, t + XF * 1.95); // l'ancien plan reste dessous : jamais de noir
        } else {
          // Dolly : on avance dans la pièce suivante
          tl.to(prev, { scale: 1.16, duration: XF, ease: "power1.in" }, t);
          tl.fromTo(shot, { autoAlpha: 0, scale: 1.07 }, { autoAlpha: 1, scale: 1, duration: XF, ease: "power1.inOut" }, t);
          tl.set(prev, { autoAlpha: 0 }, t + XF); // fondu net, sans flou
        }
      }
      t += sc.d;
    });

    // Légendes synchronisées
    capList.forEach((c) => {
      const sc = scenes[c.scene], t0 = starts[c.scene];
      const tin = t0 + c.at * sc.d, tout = t0 + Math.min(1, c.at + c.len) * sc.d;
      const items = c.el.querySelectorAll("li");
      if (c.at === 0) gsap.set(c.el, { autoAlpha: 1, y: 0 });
      else {
        gsap.set(c.el, { autoAlpha: 0 });
        tl.fromTo(c.el, { autoAlpha: 0, y: 34 }, { autoAlpha: 1, y: 0, duration: 0.4, ease: "power2.out" }, tin);
        if (items.length) tl.fromTo(items, { autoAlpha: 0, x: -12 }, { autoAlpha: 1, x: 0, duration: 0.25, stagger: 0.08 }, tin + 0.15);
      }
      // Le texte glisse doucement à l'inverse de la caméra (parallaxe)
      const cdir = c.scene % 2 ? -1 : 1, life = Math.max(0.6, tout - tin);
      if (c.type !== "title") tl.fromTo(c.el, { x: cdir * 22 }, { x: -cdir * 22, duration: life }, tin);
      if (c.type === "title") tl.fromTo(c.el.querySelector("h2"), { letterSpacing: "0.18em" }, { letterSpacing: "0em", duration: Math.max(0.6, tout - tin), ease: "power2.out" }, tin);
      if (c.type === "final") tl.fromTo("#dim", { opacity: 0 }, { opacity: 1, duration: 0.8 }, tin - 0.2);
      if (c.at + c.len < 1) tl.to(c.el, { autoAlpha: 0, y: -24, duration: 0.35, ease: "power2.in" }, tout - 0.35);
    });

    // Barre de progression
    const prog = $("#progress");
    tl.eventCallback("onUpdate", () => { prog.style.transform = `scaleX(${tl.progress()})`; });

    TL = tl; STARTS = starts;
    ScrollTrigger.refresh();
    return () => { tl.scrollTrigger?.kill(); tl.kill(); };
  }

  /* ---------- Bouton « Se balader 360° » (en bas à droite) : apparaît pendant le scroll sur les pièces qui ont une balade ---------- */
  function makeMenu() {
    if (!P.pano360) return;
    const walk = document.createElement("button");
    walk.type = "button"; walk.className = "walk-btn";
    walk.innerHTML = `<i></i><span>${P.pano360.button || "Se balader 360°"}</span>`;
    walk.addEventListener("click", () => openPano(walk.dataset.pano));
    document.body.appendChild(walk);
    let cur = -1;
    gsap.ticker.add(() => {
      if (!TL) return;
      const t = TL.time(); let c = 0;
      STARTS.forEach((s, i) => { if (t >= s + XF * 0.5) c = i; });
      if (c !== cur) { cur = c; const k = scenes[c].pano; walk.dataset.pano = k || ""; walk.classList.toggle("show", !!k); }
    });
  }

  /* ---------- Balade 360° (Pannellum) ---------- */
  let viewer = null;
  const loadPannellum = () => window.pannellum ? Promise.resolve() : new Promise((res, rej) => {
    const css = document.createElement("link"); css.rel = "stylesheet";
    css.href = "https://cdnjs.cloudflare.com/ajax/libs/pannellum/2.5.6/pannellum.css"; document.head.appendChild(css);
    const s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/pannellum/2.5.6/pannellum.js";
    s.onload = res; s.onerror = rej; document.head.appendChild(s);
  });
  function openPano(key) {
    const C = P.pano360; if (!C || !C.rooms[key]) return;
    let box = $("#pano");
    if (!box) {
      box = document.createElement("div"); box.id = "pano"; box.className = "pano"; box.setAttribute("data-lenis-prevent", "");
      box.innerHTML = `<div id="panoView"></div>
        <div class="pano-top"><p class="pano-k" id="panoKick">Balade 360°</p><h3 id="panoTitle"></h3></div>
        <button type="button" class="pano-close" id="panoClose">Revenir au film</button>
        <p class="pano-hint">Glissez pour regarder autour</p>
        ${C.note ? `<p class="pano-note">${C.note}</p>` : ""}`;
      document.body.appendChild(box);
      $("#panoClose").addEventListener("click", closePano);
      addEventListener("keydown", (e) => { if (e.key === "Escape" && box.classList.contains("open")) closePano(); });
    }
    window.__lenis?.stop();
    if (TOUCH) ScrollTrigger.normalizeScroll(false);
    document.documentElement.classList.add("pano-on");
    box.classList.add("open");
    const mark = (k) => { $("#panoTitle").textContent = C.rooms[k].label; $("#panoKick").textContent = C.rooms[k].photo ? "Visite libre" : "Balade 360°"; };
    loadPannellum().then(() => {
      if (viewer) { viewer.loadScene(key); mark(key); return; }
      const scenesCfg = {};
      Object.entries(C.rooms).forEach(([k, r]) => {
        const base = (P.assets || "assets/") + "pano/";
        // Cube (6 faces agrandies par IA) = pleine définition sur téléphone ; sinon image 360 classique ;
        // photo = vraie photo de l'annonce (vue partielle, rien d'inventé) : on regarde autour dans le cadre de la photo
        const H = r.haov || 84, V = r.vaov || H * 0.75;
        const src = r.photo ? { type: "equirectangular", panorama: U(r.photo), haov: H, vaov: V,
                                minYaw: -H / 2, maxYaw: H / 2, minPitch: -V / 2, maxPitch: V / 2, avoidShowingBackground: true,
                                hfov: TOUCH ? 46 : 64, minHfov: 34, maxHfov: Math.min(H - 4, 80) }
          : r.cube && !/^(https?:|medias\/)/.test(r.img || "") ? { type: "cubemap", cubeMap: ["f", "r", "b", "l", "u", "d"].map((f) => `${base}${r.cube}/${f}.jpg`) }
                   : { type: "equirectangular", panorama: /^(https?:|medias\/)/.test(r.img) ? r.img : base + r.img };
        // Flèches cliquables vers les autres pièces (posées sur les portes / passages)
        const hotSpots = (r.links || []).filter((l) => C.rooms[l.to]).map((l) => ({
          type: "scene", sceneId: l.to, yaw: l.yaw, pitch: l.pitch ?? -12, cssClass: "pano-go",
          createTooltipFunc: (div) => {
            div.innerHTML = `<span class="pano-go-ring"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V6M6 11l6-6 6 6"/></svg></span><span class="pano-go-lab">${C.rooms[l.to].label}</span>`;
            div.setAttribute("role", "button"); div.setAttribute("aria-label", "Aller : " + C.rooms[l.to].label);
          } }));
        scenesCfg[k] = { yaw: r.yaw || 0, pitch: 0, hfov: TOUCH ? 100 : 105, hotSpots,
          minPitch: -32, maxPitch: 32, minHfov: 70, maxHfov: 115, ...src }; // 360 : tour complet, zoom raisonnable
      });
      viewer = pannellum.viewer("panoView", { default: { firstScene: key, sceneFadeDuration: 900, autoLoad: true, autoRotate: -1.6,
        autoRotateInactivityDelay: 4000, showControls: false, compass: false, keyboardZoom: true }, scenes: scenesCfg });
      viewer.on("scenechange", mark);
      mark(key);
    }).catch(() => { $("#panoTitle").textContent = "Balade indisponible"; });
  }
  function closePano() {
    $("#pano")?.classList.remove("open");
    document.documentElement.classList.remove("pano-on");
    if (TOUCH) ScrollTrigger.normalizeScroll(true);
    window.__lenis?.start();
  }

  function jumpTo(i) {
    const st = TL?.scrollTrigger; if (!st) return;
    const sc = scenes[i];
    const cap = sc.captions?.find((c) => c.type !== "title");
    const t = i === 0 ? 0 : STARTS[i] + Math.min(sc.d * 0.6,
      Math.max(sc.enter === "door" ? XF * 2 : XF + 0.1, ((cap?.at ?? 0) + 0.12) * sc.d));
    const y = Math.round(st.start + (t / TL.duration()) * (st.end - st.start));
    jumping = true;
    gsap.to("#jump", { opacity: 1, duration: 0.3, ease: "power1.in", onComplete: () => {
      if (window.__lenis) window.__lenis.scrollTo(y, { immediate: true, force: true }); else window.scrollTo(0, y);
      ScrollTrigger.update();
      setTimeout(() => gsap.to("#jump", { opacity: 0, duration: 0.55, ease: "power1.out", onComplete: () => (jumping = false) }), TOUCH ? 450 : 180);
    } });
  }

})();
