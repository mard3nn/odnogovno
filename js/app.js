(function () {
  "use strict";

  var cfg = window.LOADSCREEN_CONFIG || {};
  var introCfg = cfg.intro || {};
  var slideCfg = cfg.slides || {};
  var musicCfg = cfg.music || {};

  function encodeAssetPath(path) {
    return String(path)
      .split("/")
      .map(function (seg) {
        return encodeURIComponent(decodeURIComponent(seg));
      })
      .join("/");
  }

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function randInt(min, max) {
    return Math.floor(rand(min, max + 1));
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function getQueryParam(name) {
    var search = window.location.search || "";
    var m = search.match(new RegExp("[?&]" + name + "=([^&]*)"));
    return m ? decodeURIComponent(m[1]) : null;
  }

  function createShuffleBag(items) {
    var pool = [];
    var lastItem = null;

    function refill() {
      pool = items.slice();
      for (var i = pool.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var tmp = pool[i];
        pool[i] = pool[j];
        pool[j] = tmp;
      }
      if (pool.length > 1 && pool[pool.length - 1] === lastItem) {
        var t = pool[0];
        pool[0] = pool[pool.length - 1];
        pool[pool.length - 1] = t;
      }
    }

    return {
      next: function () {
        if (!items || items.length === 0) return null;
        if (pool.length === 0) refill();
        var item = pool.pop();
        lastItem = item;
        return item;
      },
      count: function () {
        return items ? items.length : 0;
      }
    };
  }

  function discoverAssets() {
    return Promise.resolve({
      bgs: (window.LOADSCREEN_ASSETS && Array.isArray(window.LOADSCREEN_ASSETS.bgs))
        ? window.LOADSCREEN_ASSETS.bgs.slice()
        : [],
      fgs: (window.LOADSCREEN_ASSETS && Array.isArray(window.LOADSCREEN_ASSETS.fgs))
        ? window.LOADSCREEN_ASSETS.fgs.slice()
        : []
    });
  }

  var lastPolyVariant = -1;

  var POLY_ARCHETYPES = [
    { tl: [11.2, 17.6], tr: [87.0, 16.0], br: [91.0, 78.5], bl: [10.8, 79.8] },
    { tl: [13.0, 15.8], tr: [88.8, 17.6], br: [89.2, 80.0], bl: [9.0, 78.2] },
    { tl: [10.0, 15.2], tr: [89.4, 18.4], br: [87.6, 80.8], bl: [12.4, 77.4] },
    { tl: [12.6, 18.6], tr: [90.2, 15.2], br: [88.0, 77.2], bl: [10.0, 80.6] },
    { tl: [8.8, 19.8], tr: [90.8, 18.2], br: [92.0, 76.8], bl: [9.4, 78.6] },
    { tl: [9.4, 15.0], tr: [90.4, 16.4], br: [87.2, 79.8], bl: [12.2, 78.4] }
  ];

  function generateRandomPolygon() {
    if (slideCfg.randomizeFramePolygon === false) {
      return "polygon(11.5% 17.5%, 87.2% 16.2%, 90.8% 78.6%, 11.0% 79.8%)";
    }

    var idx;
    do {
      idx = randInt(0, POLY_ARCHETYPES.length - 1);
    } while (idx === lastPolyVariant && POLY_ARCHETYPES.length > 1);
    lastPolyVariant = idx;

    var base = POLY_ARCHETYPES[idx];
    function jitter(pt, dx, dy) {
      var x = clamp(pt[0] + rand(-dx, dx), 7.5, 92.5);
      var y = clamp(pt[1] + rand(-dy, dy), 13.0, 82.0);
      return x.toFixed(2) + "% " + y.toFixed(2) + "%";
    }

    return (
      "polygon(" +
      jitter(base.tl, 1.4, 1.2) + ", " +
      jitter(base.tr, 1.4, 1.2) + ", " +
      jitter(base.br, 1.4, 1.2) + ", " +
      jitter(base.bl, 1.4, 1.2) + ")"
    );
  }

  var audioEl = null;
  var targetVolume = typeof musicCfg.volume === "number" ? musicCfg.volume : 0.35;
  var audioStarted = false;

  function initAudio() {
    if (musicCfg.enabled === false) return;
    audioEl = document.getElementById("bg-music");
    if (!audioEl) return;

    audioEl.innerHTML = "";
    var sources = Array.isArray(musicCfg.sources) ? musicCfg.sources : [];
    for (var i = 0; i < sources.length; i++) {
      var s = document.createElement("source");
      s.src = encodeAssetPath(sources[i].src);
      s.type = sources[i].type;
      audioEl.appendChild(s);
    }

    audioEl.volume = 0;
    audioEl.loop = true;

    tryPlayAudio();
  }

  function fadeAudioTo(vol, durationMs) {
    if (!audioEl) return;
    var startVol = audioEl.volume;
    var startTime = performance.now();
    var dur = Math.max(50, durationMs || 500);

    function step(now) {
      var t = clamp((now - startTime) / dur, 0, 1);
      audioEl.volume = clamp(startVol + (vol - startVol) * t, 0, 1);
      if (t < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function tryPlayAudio() {
    if (!audioEl || musicCfg.enabled === false) return;
    var p = audioEl.play();
    if (p && typeof p.then === "function") {
      p.then(function () {
        audioStarted = true;
        fadeAudioTo(targetVolume, musicCfg.fadeInMs || 600);
      }).catch(function () {});
    } else {
      audioStarted = true;
      audioEl.volume = targetVolume;
    }
  }

  function setMusicVolume(v) {
    targetVolume = clamp(v, 0, 1);
    if (audioEl && audioStarted) {
      audioEl.volume = targetVolume;
    }
  }

  var introSkipped = false;
  var mainStarted = false;
  var introTimers = [];

  function createIntroItemElement(step) {
    var wrap = document.createElement("div");
    wrap.className = "intro-item";

    var img = document.createElement("img");
    img.className = "intro-logo-img";
    img.src = encodeAssetPath(step.src || cfg.logoPath || "img/gomigrad 2.png");
    img.alt = "";
    wrap.appendChild(img);

    return wrap;
  }

  function runIntroSequence(onComplete) {
    var introLayer = document.getElementById("intro-layer");
    var loadingHud = document.getElementById("loading-hud");
    var seq = Array.isArray(introCfg.sequence) ? introCfg.sequence : [];

    var forceSkip = getQueryParam("skipintro") === "1" || getQueryParam("slide") !== null;
    if (introCfg.enabled === false || seq.length === 0 || forceSkip) {
      if (introLayer) introLayer.classList.add("intro-hidden");
      if (loadingHud) loadingHud.classList.add("hud-visible");
      onComplete();
      return;
    }

    introTimers.push(setTimeout(function () {
      if (loadingHud) loadingHud.classList.add("hud-visible");
    }, 1000));

    seq.forEach(function (step) {
      var el = createIntroItemElement(step);
      var sFrom = typeof step.scaleFrom === "number" ? step.scaleFrom : 1.06;
      var sTo = typeof step.scaleTo === "number" ? step.scaleTo : 0.76;
      var dur = Math.max(400, (step.endMs || 3600) - (step.startMs || 0));
      var fadeIn = step.fadeInMs || 450;
      var fadeOut = step.fadeOutMs || 450;

      el.style.opacity = "0";
      el.style.transform = "scale(" + sFrom + ")";
      introLayer.appendChild(el);

      introTimers.push(setTimeout(function () {
        if (introSkipped) return;
        void el.offsetWidth;
        el.style.transition =
          "opacity " + fadeIn + "ms ease-out, " +
          "transform " + dur + "ms linear";
        el.style.opacity = "1";
        el.style.transform = "scale(" + sTo + ")";
      }, step.startMs || 0));

      var fadeOutAt = Math.max((step.startMs || 0) + fadeIn, (step.endMs || 3600) - fadeOut);
      introTimers.push(setTimeout(function () {
        if (introSkipped) return;
        el.style.transition =
          "opacity " + fadeOut + "ms ease-in, " +
          "transform " + dur + "ms linear";
        el.style.opacity = "0";
      }, fadeOutAt));
    });

    var mainStart = typeof introCfg.mainScreenStartMs === "number" ? introCfg.mainScreenStartMs : 4800;
    introTimers.push(setTimeout(function () {
      if (introSkipped) return;
      finishIntro(onComplete);
    }, mainStart));
  }

  function finishIntro(onComplete) {
    if (mainStarted) return;
    mainStarted = true;
    introSkipped = true;

    for (var i = 0; i < introTimers.length; i++) {
      clearTimeout(introTimers[i]);
    }
    introTimers = [];

    var introLayer = document.getElementById("intro-layer");
    if (introLayer) introLayer.classList.add("intro-hidden");

    var loadingHud = document.getElementById("loading-hud");
    if (loadingHud) loadingHud.classList.add("hud-visible");

    if (typeof onComplete === "function") {
      onComplete();
    }
  }

  var bgBag = null;
  var fgBag = null;
  var slots = [];
  var activeSlotIdx = -1;
  var slideTimer = null;
  var slideCycleCount = 0;

  function preloadImage(src) {
    return new Promise(function (resolve) {
      if (!src) {
        resolve(null);
        return;
      }
      var img = new Image();
      img.onload = function () {
        resolve({
          src: encodeAssetPath(src),
          naturalWidth: img.naturalWidth || 1000,
          naturalHeight: img.naturalHeight || 1000
        });
      };
      img.onerror = function () {
        resolve(null);
      };
      img.src = encodeAssetPath(src);
    });
  }

  function pickNextPair() {
    var bgSrc = bgBag ? bgBag.next() : null;
    var fgSrc = fgBag ? fgBag.next() : null;
    return Promise.all([preloadImage(bgSrc), preloadImage(fgSrc)]).then(function (res) {
      return { bg: res[0], fg: res[1] };
    });
  }

  function computeBgMotion() {
    var zMin = typeof slideCfg.bgZoomMin === "number" ? slideCfg.bgZoomMin : 1.24;
    var zMax = typeof slideCfg.bgZoomMax === "number" ? slideCfg.bgZoomMax : 1.40;
    var panPct = typeof slideCfg.bgPanPercent === "number" ? slideCfg.bgPanPercent : 3.8;

    var scaleStart = rand(zMin, zMax);
    var scaleDelta = rand(0.03, 0.065) * (Math.random() < 0.7 ? 1 : -1);
    var scaleEnd = clamp(scaleStart + scaleDelta, 1.18, 1.48);

    var minScale = Math.min(scaleStart, scaleEnd);
    var maxSafeShift = Math.max(2, ((minScale - 1) / 2) * 100 - 1.2);

    var dirX = Math.random() < 0.5 ? -1 : 1;
    var dirY = rand(-0.45, 0.45);
    var shiftX = dirX * Math.min(panPct, maxSafeShift * 0.85);
    var shiftY = dirY * Math.min(panPct * 0.7, maxSafeShift * 0.65);

    var availX = Math.max(0, maxSafeShift - Math.abs(shiftX) / 2);
    var availY = Math.max(0, maxSafeShift - Math.abs(shiftY) / 2);
    var centerX = rand(-availX, availX);
    var centerY = rand(-availY, availY);

    return {
      dirX: dirX,
      startTransform:
        "translate3d(calc(-50% + " + (centerX - shiftX / 2).toFixed(2) + "%), " +
        "calc(-50% + " + (centerY - shiftY / 2).toFixed(2) + "%), 0) " +
        "scale(" + scaleStart.toFixed(3) + ")",
      endTransform:
        "translate3d(calc(-50% + " + (centerX + shiftX / 2).toFixed(2) + "%), " +
        "calc(-50% + " + (centerY + shiftY / 2).toFixed(2) + "%), 0) " +
        "scale(" + scaleEnd.toFixed(3) + ")"
    };
  }

  function configureForeground(fgImgEl, fgData, bgDirX) {
    if (!fgData) {
      fgImgEl.style.display = "none";
      fgImgEl.removeAttribute("src");
      return null;
    }

    fgImgEl.style.display = "block";
    fgImgEl.src = fgData.src;

    var ratio = fgData.naturalWidth / Math.max(1, fgData.naturalHeight);
    var fgPan = typeof slideCfg.fgPanPercent === "number" ? slideCfg.fgPanPercent : 2.6;
    var fgScaleTo = typeof slideCfg.fgScaleTo === "number" ? slideCfg.fgScaleTo : 1.055;

    if (ratio < 0.95) {
      fgImgEl.style.height = rand(84, 90).toFixed(1) + "vh";
      fgImgEl.style.width = "auto";
      fgImgEl.style.maxHeight = "92vh";
      fgImgEl.style.maxWidth = "68vw";
      fgImgEl.style.bottom = "-1vh";
    } else if (ratio <= 1.35) {
      fgImgEl.style.height = rand(72, 81).toFixed(1) + "vh";
      fgImgEl.style.width = "auto";
      fgImgEl.style.maxHeight = "84vh";
      fgImgEl.style.maxWidth = "64vw";
      fgImgEl.style.bottom = rand(0, 3).toFixed(1) + "vh";
    } else {
      fgImgEl.style.height = "auto";
      fgImgEl.style.width = rand(48, 60).toFixed(1) + "vw";
      fgImgEl.style.maxHeight = "74vh";
      fgImgEl.style.maxWidth = "66vw";
      fgImgEl.style.bottom = rand(5, 10).toFixed(1) + "vh";
    }

    var anchorChoices = [50, 45.5, 54.5, 48, 52];
    var leftPct = anchorChoices[slideCycleCount % anchorChoices.length] + rand(-1.5, 1.5);
    fgImgEl.style.left = leftPct.toFixed(2) + "%";

    var fgDirX = -bgDirX;
    var startX = -fgDirX * (fgPan * 0.5);
    var endX = fgDirX * (fgPan * 0.5);

    return {
      startTransform: "translate3d(calc(-50% + " + startX.toFixed(2) + "vw), 0, 0) scale(1.000)",
      endTransform: "translate3d(calc(-50% + " + endX.toFixed(2) + "vw), 0, 0) scale(" + fgScaleTo.toFixed(3) + ")"
    };
  }

  function showSlide(pair) {
    var durationMs = slideCfg.durationMs || 8000;
    var fadeInMs = slideCfg.fadeInMs || 900;
    var fadeOutMs = slideCfg.fadeOutMs || 850;
    var totalMotionMs = durationMs + fadeOutMs + 600;

    var prevSlotIdx = activeSlotIdx;
    var nextSlotIdx = activeSlotIdx === 0 ? 1 : 0;
    activeSlotIdx = nextSlotIdx;
    slideCycleCount++;

    var slot = slots[nextSlotIdx];
    var prevSlot = prevSlotIdx >= 0 ? slots[prevSlotIdx] : null;

    var poly = generateRandomPolygon();
    slot.bgFrame.style.webkitClipPath = poly;
    slot.bgFrame.style.clipPath = poly;

    var bgMotion = computeBgMotion();
    if (pair.bg) {
      slot.bgImg.style.display = "block";
      slot.bgImg.src = pair.bg.src;
      slot.bgImg.style.transition = "none";
      slot.bgImg.style.transform = bgMotion.startTransform;
    } else {
      slot.bgImg.style.display = "none";
    }

    var fgMotion = configureForeground(slot.fgImg, pair.fg, bgMotion.dirX);
    if (fgMotion) {
      slot.fgImg.style.transition = "none";
      slot.fgImg.style.transform = fgMotion.startTransform;
    }

    slot.root.style.transition = "none";
    slot.root.style.opacity = "0";
    slot.root.style.zIndex = "2";
    if (prevSlot) {
      prevSlot.root.style.zIndex = "1";
    }

    void slot.root.offsetWidth;

    if (prevSlot) {
      prevSlot.root.style.transition = "opacity " + fadeOutMs + "ms ease-in";
      prevSlot.root.style.opacity = "0";
    }

    var dipDelay = prevSlot ? Math.round(fadeOutMs * 0.55) : 0;

    setTimeout(function () {
      if (pair.bg) {
        slot.bgImg.style.transition = "transform " + totalMotionMs + "ms linear";
        slot.bgImg.style.transform = bgMotion.endTransform;
      }
      if (fgMotion) {
        slot.fgImg.style.transition = "transform " + totalMotionMs + "ms linear";
        slot.fgImg.style.transform = fgMotion.endTransform;
      }
      slot.root.style.transition = "opacity " + fadeInMs + "ms ease-out";
      slot.root.style.opacity = "1";
    }, dipDelay);
  }

  var nextPreloadedPromise = null;

  function startSlideshow() {
    var mainStage = document.getElementById("main-stage");
    var brandCorner = document.getElementById("brand-corner");
    if (mainStage) mainStage.classList.add("stage-visible");
    if (brandCorner) brandCorner.classList.add("hud-visible");

    function advance() {
      if (slideTimer) {
        clearTimeout(slideTimer);
        slideTimer = null;
      }

      var currentPromise = nextPreloadedPromise || pickNextPair();
      nextPreloadedPromise = null;

      currentPromise.then(function (pair) {
        showSlide(pair);
        nextPreloadedPromise = pickNextPair();

        var durationMs = slideCfg.durationMs || 8000;
        slideTimer = setTimeout(advance, durationMs);
      });
    }

    advance();
  }

  function initCornerBranding() {
    var logoImg = document.getElementById("corner-logo-img");
    if (logoImg) {
      logoImg.src = encodeAssetPath(cfg.logoPath || "img/gomigrad 2.png");
    }
  }

  function initSlots() {
    var slotEls = document.querySelectorAll(".slide-slot");
    slots = [];
    for (var i = 0; i < slotEls.length; i++) {
      var root = slotEls[i];
      slots.push({
        root: root,
        bgFrame: root.querySelector(".slide-bg-frame"),
        bgImg: root.querySelector(".slide-bg-img"),
        fgImg: root.querySelector(".slide-fg-img")
      });
    }
  }

  function bindPreviewControls() {
    document.addEventListener("click", function () {
      if (!audioStarted) {
        tryPlayAudio();
      }
    });

    document.addEventListener("keydown", function (e) {
      if (e.code === "Space" || e.code === "Enter" || e.code === "ArrowRight") {
        if (!audioStarted) tryPlayAudio();
        if (!mainStarted) {
          finishIntro(beginSlideshowWhenReady);
        } else if (bgBag && bgBag.count() > 0) {
          if (slideTimer) clearTimeout(slideTimer);
          var p = nextPreloadedPromise || pickNextPair();
          nextPreloadedPromise = null;
          p.then(function (pair) {
            showSlide(pair);
            nextPreloadedPromise = pickNextPair();
            slideTimer = setTimeout(startSlideshowLoop, slideCfg.durationMs || 8000);
          });
        }
      }
    });
  }

  function startSlideshowLoop() {
    if (slideTimer) clearTimeout(slideTimer);
    var p = nextPreloadedPromise || pickNextPair();
    nextPreloadedPromise = null;
    p.then(function (pair) {
      showSlide(pair);
      nextPreloadedPromise = pickNextPair();
      slideTimer = setTimeout(startSlideshowLoop, slideCfg.durationMs || 8000);
    });
  }

  var assetsReadyPromise = null;

  function beginSlideshowWhenReady() {
    if (assetsReadyPromise) {
      assetsReadyPromise.then(function () {
        startSlideshow();
      });
    } else {
      startSlideshow();
    }
  }

  window.GomigradApp = {
    setMusicVolume: setMusicVolume,
    skipIntro: function () {
      finishIntro(beginSlideshowWhenReady);
    }
  };

  document.addEventListener("DOMContentLoaded", function () {
    initCornerBranding();
    initSlots();
    initAudio();
    bindPreviewControls();

    assetsReadyPromise = discoverAssets().then(function (assets) {
      bgBag = createShuffleBag(assets.bgs || []);
      fgBag = createShuffleBag(assets.fgs || []);
      nextPreloadedPromise = pickNextPair();
      return assets;
    });

    runIntroSequence(function () {
      beginSlideshowWhenReady();
    });
  });
})();
