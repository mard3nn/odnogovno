(function () {
  "use strict";

  var cfg = window.LOADSCREEN_CONFIG || {};
  var slideCfg = cfg.slides || {};
  var musicCfg = cfg.music || {};

  function encodeAssetPath(path) {
    var segs = String(path).split("/");
    var out = [];
    for (var i = 0; i < segs.length; i++) {
      try {
        out.push(encodeURIComponent(decodeURIComponent(segs[i])));
      } catch (e) {
        out.push(encodeURIComponent(segs[i]));
      }
    }
    return out.join("/");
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

  function setTransform(el, val) {
    el.style.webkitTransform = val;
    el.style.transform = val;
  }

  function setTransition(el, val) {
    el.style.webkitTransition = val;
    el.style.transition = val;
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

  var lastPolyVariant = -1;

  var POLY_ARCHETYPES = [
    { tl: [11.2, 17.6], tr: [87.0, 16.0], br: [91.0, 78.5], bl: [10.8, 79.8] },
    { tl: [13.0, 15.8], tr: [88.8, 17.6], br: [89.2, 80.0], bl: [9.0, 78.2] },
    { tl: [10.0, 15.2], tr: [89.4, 18.4], br: [87.6, 80.8], bl: [12.4, 77.4] },
    { tl: [12.6, 18.6], tr: [90.2, 15.2], br: [88.0, 77.2], bl: [10.0, 80.6] },
    { tl: [8.8, 19.8], tr: [90.8, 18.2], br: [92.0, 76.8], bl: [9.4, 78.6] },
    { tl: [9.4, 15.0], tr: [90.4, 16.4], br: [87.2, 79.8], bl: [12.2, 78.4] }
  ];

  function generateRandomMaskPath() {
    if (slideCfg.randomizeFramePolygon === false) {
      return "M0 0 H100 V100 H0 Z M11.5 17.5 L87.2 16.2 L90.8 78.6 L11.0 79.8 Z";
    }

    var idx;
    do {
      idx = randInt(0, POLY_ARCHETYPES.length - 1);
    } while (idx === lastPolyVariant && POLY_ARCHETYPES.length > 1);
    lastPolyVariant = idx;

    var base = POLY_ARCHETYPES[idx];
    function jpt(pt, dx, dy) {
      var x = clamp(pt[0] + rand(-dx, dx), 7.5, 92.5);
      var y = clamp(pt[1] + rand(-dy, dy), 13.0, 82.0);
      return x.toFixed(2) + " " + y.toFixed(2);
    }

    return (
      "M0 0 H100 V100 H0 Z M" +
      jpt(base.tl, 1.4, 1.2) + " L" +
      jpt(base.tr, 1.4, 1.2) + " L" +
      jpt(base.br, 1.4, 1.2) + " L" +
      jpt(base.bl, 1.4, 1.2) + " Z"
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
    var sources = (musicCfg.sources && musicCfg.sources.length) ? musicCfg.sources : [];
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
    var startTime = Date.now();
    var dur = Math.max(50, durationMs || 500);

    var iv = setInterval(function () {
      var t = clamp((Date.now() - startTime) / dur, 0, 1);
      audioEl.volume = clamp(startVol + (vol - startVol) * t, 0, 1);
      if (t >= 1) clearInterval(iv);
    }, 30);
  }

  function tryPlayAudio() {
    if (!audioEl || musicCfg.enabled === false) return;
    try {
      var p = audioEl.play();
      if (p && typeof p.then === "function") {
        p.then(function () {
          audioStarted = true;
          fadeAudioTo(targetVolume, musicCfg.fadeInMs || 600);
        }, function () {});
      } else {
        audioStarted = true;
        fadeAudioTo(targetVolume, musicCfg.fadeInMs || 600);
      }
    } catch (e) {}
  }

  function setMusicVolume(v) {
    targetVolume = clamp(v, 0, 1);
    if (audioEl && audioStarted) {
      audioEl.volume = targetVolume;
    }
  }

  var bgBag = null;
  var fgBag = null;
  var slots = [];
  var activeSlotIdx = -1;
  var slideTimer = null;
  var slideCycleCount = 0;
  var nextPreloaded = null;

  function preloadImage(src, cb) {
    if (!src) {
      cb(null);
      return;
    }
    var encoded = encodeAssetPath(src);
    var img = new Image();
    img.onload = function () {
      cb({
        src: encoded,
        naturalWidth: img.naturalWidth || img.width || 1920,
        naturalHeight: img.naturalHeight || img.height || 1080
      });
    };
    img.onerror = function () {
      cb(null);
    };
    img.src = encoded;
  }

  function pickNextPair(cb) {
    var bgSrc = bgBag ? bgBag.next() : null;
    var fgSrc = fgBag ? fgBag.next() : null;
    var res = { bg: null, fg: null };
    var left = 2;

    function done() {
      left--;
      if (left === 0) cb(res);
    }

    preloadImage(bgSrc, function (d) {
      res.bg = d;
      done();
    });
    preloadImage(fgSrc, function (d) {
      res.fg = d;
      done();
    });
  }

  function preloadNextPair() {
    nextPreloaded = null;
    pickNextPair(function (pair) {
      nextPreloaded = pair;
    });
  }

  function getViewport() {
    var w = window.innerWidth || document.documentElement.clientWidth || 1920;
    var h = window.innerHeight || document.documentElement.clientHeight || 1080;
    return { w: w, h: h };
  }

  function configureBackground(bgImgEl, bgData) {
    if (!bgData) {
      bgImgEl.style.display = "none";
      return { dirX: 1, startTransform: "", endTransform: "" };
    }

    var vp = getViewport();
    var imgRatio = bgData.naturalWidth / Math.max(1, bgData.naturalHeight);
    var vpRatio = vp.w / Math.max(1, vp.h);

    var baseW, baseH;
    if (imgRatio > vpRatio) {
      baseH = vp.h;
      baseW = baseH * imgRatio;
    } else {
      baseW = vp.w;
      baseH = baseW / imgRatio;
    }

    bgImgEl.style.display = "block";
    bgImgEl.src = bgData.src;
    bgImgEl.style.width = Math.round(baseW) + "px";
    bgImgEl.style.height = Math.round(baseH) + "px";
    bgImgEl.style.left = Math.round((vp.w - baseW) / 2) + "px";
    bgImgEl.style.top = Math.round((vp.h - baseH) / 2) + "px";

    var zMin = typeof slideCfg.bgZoomMin === "number" ? slideCfg.bgZoomMin : 1.24;
    var zMax = typeof slideCfg.bgZoomMax === "number" ? slideCfg.bgZoomMax : 1.40;
    var panPct = typeof slideCfg.bgPanPercent === "number" ? slideCfg.bgPanPercent : 3.8;

    var scaleStart = rand(zMin, zMax);
    var scaleDelta = rand(0.03, 0.065) * (Math.random() < 0.7 ? 1 : -1);
    var scaleEnd = clamp(scaleStart + scaleDelta, 1.18, 1.48);

    var minScale = Math.min(scaleStart, scaleEnd);
    var maxShiftX = Math.max(12, ((baseW * minScale) - vp.w) / 2 - 8);
    var maxShiftY = Math.max(12, ((baseH * minScale) - vp.h) / 2 - 8);

    var dirX = Math.random() < 0.5 ? -1 : 1;
    var dirY = rand(-0.45, 0.45);
    var panPxX = Math.min((panPct / 100) * vp.w, maxShiftX * 0.85) * dirX;
    var panPxY = Math.min((panPct / 100) * vp.h * 0.7, maxShiftY * 0.65) * dirY;

    var availX = Math.max(0, maxShiftX - Math.abs(panPxX) / 2);
    var availY = Math.max(0, maxShiftY - Math.abs(panPxY) / 2);
    var cx = rand(-availX, availX);
    var cy = rand(-availY, availY);

    var sx = Math.round(cx - panPxX / 2);
    var sy = Math.round(cy - panPxY / 2);
    var ex = Math.round(cx + panPxX / 2);
    var ey = Math.round(cy + panPxY / 2);

    return {
      dirX: dirX,
      startTransform: "translate3d(" + sx + "px, " + sy + "px, 0) scale(" + scaleStart.toFixed(3) + ")",
      endTransform: "translate3d(" + ex + "px, " + ey + "px, 0) scale(" + scaleEnd.toFixed(3) + ")"
    };
  }

  function configureForeground(fgImgEl, fgData, bgDirX) {
    if (!fgData) {
      fgImgEl.style.display = "none";
      fgImgEl.removeAttribute("src");
      return null;
    }

    var vp = getViewport();
    var ratio = fgData.naturalWidth / Math.max(1, fgData.naturalHeight);
    var fgPan = typeof slideCfg.fgPanPercent === "number" ? slideCfg.fgPanPercent : 2.6;
    var fgScaleTo = typeof slideCfg.fgScaleTo === "number" ? slideCfg.fgScaleTo : 1.055;

    var targetH, targetW, bottomPx;
    if (ratio < 0.95) {
      targetH = vp.h * rand(0.84, 0.90);
      targetW = targetH * ratio;
      if (targetW > vp.w * 0.68) {
        targetW = vp.w * 0.68;
        targetH = targetW / ratio;
      }
      bottomPx = Math.round(-vp.h * 0.01);
    } else if (ratio <= 1.35) {
      targetH = vp.h * rand(0.72, 0.81);
      targetW = targetH * ratio;
      if (targetW > vp.w * 0.64) {
        targetW = vp.w * 0.64;
        targetH = targetW / ratio;
      }
      bottomPx = Math.round(vp.h * rand(0, 0.03));
    } else {
      targetW = vp.w * rand(0.48, 0.60);
      targetH = targetW / ratio;
      if (targetH > vp.h * 0.74) {
        targetH = vp.h * 0.74;
        targetW = targetH * ratio;
      }
      bottomPx = Math.round(vp.h * rand(0.05, 0.10));
    }

    var anchorChoices = [0.50, 0.455, 0.545, 0.48, 0.52];
    var centerX = vp.w * (anchorChoices[slideCycleCount % anchorChoices.length] + rand(-0.015, 0.015));

    fgImgEl.style.display = "block";
    fgImgEl.src = fgData.src;
    fgImgEl.style.width = Math.round(targetW) + "px";
    fgImgEl.style.height = Math.round(targetH) + "px";
    fgImgEl.style.left = Math.round(centerX - targetW / 2) + "px";
    fgImgEl.style.bottom = bottomPx + "px";

    var fgDirX = -bgDirX;
    var shiftPx = Math.round((fgPan / 100) * vp.w * 0.5);
    var startX = -fgDirX * shiftPx;
    var endX = fgDirX * shiftPx;

    return {
      startTransform: "translate3d(" + startX + "px, 0, 0) scale(1.000)",
      endTransform: "translate3d(" + endX + "px, 0, 0) scale(" + fgScaleTo.toFixed(3) + ")"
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

    if (slot.polyPath) {
      slot.polyPath.setAttribute("d", generateRandomMaskPath());
    }

    var bgMotion = configureBackground(slot.bgImg, pair.bg);
    if (pair.bg) {
      setTransition(slot.bgImg, "none");
      setTransform(slot.bgImg, bgMotion.startTransform);
    }

    var fgMotion = configureForeground(slot.fgImg, pair.fg, bgMotion.dirX);
    if (fgMotion) {
      setTransition(slot.fgImg, "none");
      setTransform(slot.fgImg, fgMotion.startTransform);
    }

    setTransition(slot.root, "none");
    slot.root.style.opacity = "0";
    slot.root.style.zIndex = "2";
    if (prevSlot) {
      prevSlot.root.style.zIndex = "1";
    }

    void slot.root.offsetWidth;

    if (prevSlot) {
      setTransition(prevSlot.root, "opacity " + fadeOutMs + "ms ease-in");
      prevSlot.root.style.opacity = "0";
    }

    var dipDelay = prevSlot ? Math.round(fadeOutMs * 0.55) : 30;

    setTimeout(function () {
      if (pair.bg) {
        setTransition(slot.bgImg, "-webkit-transform " + totalMotionMs + "ms linear, transform " + totalMotionMs + "ms linear");
        setTransform(slot.bgImg, bgMotion.endTransform);
      }
      if (fgMotion) {
        setTransition(slot.fgImg, "-webkit-transform " + totalMotionMs + "ms linear, transform " + totalMotionMs + "ms linear");
        setTransform(slot.fgImg, fgMotion.endTransform);
      }
      setTransition(slot.root, "opacity " + fadeInMs + "ms ease-out");
      slot.root.style.opacity = "1";
    }, dipDelay);
  }

  function advanceSlide() {
    if (slideTimer) {
      clearTimeout(slideTimer);
      slideTimer = null;
    }

    var durationMs = slideCfg.durationMs || 8000;

    if (nextPreloaded) {
      var ready = nextPreloaded;
      nextPreloaded = null;
      showSlide(ready);
      preloadNextPair();
      slideTimer = setTimeout(advanceSlide, durationMs);
    } else {
      pickNextPair(function (pair) {
        showSlide(pair);
        preloadNextPair();
        slideTimer = setTimeout(advanceSlide, durationMs);
      });
    }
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
        bgImg: root.querySelector(".slide-bg-img"),
        polyPath: root.querySelector(".slide-poly-path"),
        fgImg: root.querySelector(".slide-fg-img")
      });
    }
  }

  function bindPreviewControls() {
    document.addEventListener("click", function () {
      if (!audioStarted) tryPlayAudio();
    });

    document.addEventListener("keydown", function (e) {
      var key = e.code || e.keyCode;
      if (key === "Space" || key === "Enter" || key === "ArrowRight" || key === 32 || key === 13 || key === 39) {
        if (!audioStarted) tryPlayAudio();
        if (bgBag && bgBag.count() > 0) {
          advanceSlide();
        }
      }
    });
  }

  window.GomigradApp = {
    setMusicVolume: setMusicVolume
  };

  function boot() {
    initCornerBranding();
    initSlots();
    initAudio();
    bindPreviewControls();

    var assets = window.LOADSCREEN_ASSETS || {};
    bgBag = createShuffleBag(assets.bgs || []);
    fgBag = createShuffleBag(assets.fgs || []);

    advanceSlide();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
