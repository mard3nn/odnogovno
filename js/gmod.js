(function () {
  "use strict";

  var cfg = window.LOADSCREEN_CONFIG || {};
  var uiCfg = cfg.ui || {};

  var state = {
    isGmod: false,
    serverName: "",
    mapName: "",
    maxPlayers: 0,
    gamemode: "",
    volume: (cfg.music && typeof cfg.music.volume === "number") ? cfg.music.volume : 0.35,
    filesTotal: 0,
    filesNeeded: 0,
    currentFile: "",
    status: uiCfg.defaultStatus || "Загрузка сервера"
  };

  var STATUS_MAP = {
    "Retrieving server info...": "Получение данных сервера",
    "Getting Addon Info": "Получение списка аддонов",
    "Sending client info...": "Отправка данных клиента",
    "Starting Lua...": "Запуск Lua",
    "Lua Started!": "Lua запущен",
    "Fully connected!": "Подключение завершено",
    "Workshop Complete": "Аддоны загружены",
    "Client info sent!": "Данные клиента отправлены",
    "Loading resources...": "Загрузка ресурсов",
    "Mounting Addons": "Монтирование аддонов",
    "Extracting": "Распаковка файлов",
    "Downloading": "Загрузка файлов",
    "Fetching": "Получение файлов"
  };

  function translateStatus(raw) {
    if (!raw) return uiCfg.defaultStatus || "Загрузка сервера";
    if (uiCfg.translateGmodStatus === false) return raw;
    if (STATUS_MAP[raw]) return STATUS_MAP[raw];

    var trimmed = String(raw).replace(/^\s+|\s+$/g, "");
    if (STATUS_MAP[trimmed]) return STATUS_MAP[trimmed];

    if (/^Mounting\s+/i.test(trimmed)) {
      return "Монтирование: " + trimmed.replace(/^Mounting\s+/i, "");
    }
    if (/^Downloading\s+/i.test(trimmed)) {
      return "Загрузка: " + trimmed.replace(/^Downloading\s+/i, "");
    }
    if (/^Extracting\s+/i.test(trimmed)) {
      return "Распаковка: " + trimmed.replace(/^Extracting\s+/i, "");
    }
    if (/^Getting Addon Info/i.test(trimmed)) {
      return "Получение аддонов";
    }
    return trimmed;
  }

  function el(id) {
    return document.getElementById(id);
  }

  function setVisibleClass(node, on) {
    if (!node) return;
    if (on) {
      if (node.className.indexOf("visible") === -1) {
        node.className = (node.className ? node.className + " " : "") + "visible";
      }
    } else {
      node.className = node.className.replace(/\bvisible\b/g, "").replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
    }
  }

  function renderHud() {
    var statusEl = el("loading-status");
    var pctEl = el("loading-percent");
    var subEl = el("loading-subinfo");
    var barTrack = el("loading-bar-track");
    var barFill = el("loading-bar-fill");

    if (statusEl) {
      statusEl.textContent = state.status;
    }

    var hasProgress = state.filesTotal > 0;
    var pct = 0;
    if (hasProgress) {
      var done = Math.max(0, state.filesTotal - state.filesNeeded);
      pct = Math.max(0, Math.min(100, Math.round((done / state.filesTotal) * 100)));
    }

    if (pctEl) {
      if (hasProgress) {
        pctEl.textContent = pct + "%";
        setVisibleClass(pctEl, true);
      } else {
        setVisibleClass(pctEl, false);
      }
    }

    if (barTrack && barFill) {
      if (hasProgress && uiCfg.showProgressBar !== false) {
        setVisibleClass(barTrack, true);
        barFill.style.width = pct + "%";
      } else {
        setVisibleClass(barTrack, false);
      }
    }

    if (subEl) {
      if (uiCfg.showSubInfo === false) {
        subEl.textContent = "";
      } else {
        var parts = [];
        if (state.mapName) parts.push(state.mapName);
        if (state.currentFile) parts.push(state.currentFile);
        subEl.textContent = parts.join("  •  ");
      }
    }
  }

  window.GameDetails = function (servername, serverurl, mapname, maxplayers, steamid, gamemode, volume, language) {
    state.isGmod = true;
    if (servername) state.serverName = servername;
    if (mapname) state.mapName = mapname;
    if (maxplayers) state.maxPlayers = maxplayers;
    if (gamemode) state.gamemode = gamemode;

    if (typeof volume === "number" && !isNaN(volume)) {
      var maxCfgVol = (cfg.music && typeof cfg.music.volume === "number") ? cfg.music.volume : 0.35;
      state.volume = Math.max(0, Math.min(1, volume * maxCfgVol));
      if (window.GomigradApp && typeof window.GomigradApp.setMusicVolume === "function") {
        window.GomigradApp.setMusicVolume(state.volume);
      }
    }

    renderHud();
  };

  window.SetFilesTotal = function (total) {
    state.isGmod = true;
    state.filesTotal = Math.max(0, parseInt(total, 10) || 0);
    renderHud();
  };

  window.SetFilesNeeded = function (needed) {
    state.isGmod = true;
    state.filesNeeded = Math.max(0, parseInt(needed, 10) || 0);
    if (state.filesNeeded > state.filesTotal) {
      state.filesTotal = state.filesNeeded;
    }
    renderHud();
  };

  window.DownloadingFile = function (fileName) {
    state.isGmod = true;
    if (fileName) {
      var clean = String(fileName).replace(/\\/g, "/");
      var parts = clean.split("/");
      state.currentFile = parts.length > 2 ? parts.slice(-2).join("/") : clean;
    }
    renderHud();
  };

  window.SetStatusChanged = function (status) {
    state.isGmod = true;
    state.status = translateStatus(status);
    renderHud();
  };

  window.GmodBridge = {
    getState: function () {
      return state;
    },
    isInsideGmod: function () {
      if (state.isGmod) return true;
      var ua = navigator.userAgent || "";
      return /GMod|Awesomium|Valve Source Client/i.test(ua);
    },
    renderHud: renderHud
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", renderHud);
  } else {
    renderHud();
  }
})();
