window.LOADSCREEN_CONFIG = {
  logoPath: "img/gomigrad 2.png",

  music: {
    enabled: true,
    sources: [
      { src: "audio/theme.ogg", type: "audio/ogg" },
      { src: "audio/theme.mp3", type: "audio/mpeg" }
    ],
    volume: 0.35,
    fadeInMs: 600
  },

  intro: {
    enabled: true,
    sequence: [
      {
        type: "image",
        src: "img/gomigrad 2.png",
        startMs: 600,
        endMs: 4200,
        fadeInMs: 500,
        fadeOutMs: 550,
        scaleFrom: 1.08,
        scaleTo: 0.74
      }
    ],
    mainScreenStartMs: 4800
  },

  slides: {
    durationMs: 8000,
    fadeOutMs: 850,
    fadeInMs: 900,
    bgZoomMin: 1.24,
    bgZoomMax: 1.40,
    bgPanPercent: 3.8,
    fgPanPercent: 2.6,
    fgScaleTo: 1.055,
    randomizeFramePolygon: true
  },

  ui: {
    defaultStatus: "Загрузка сервера",
    showSubInfo: true,
    showProgressBar: true,
    translateGmodStatus: true
  }
};
