/* C Project Builder (CPB) v2.0 — Vanilla JS Interactive Builder & Filters */
(function () {
  "use strict";

  var TEMPLATE_META = {
    "rcre":             { rcre: true,  profile: "core", main: "src/main.c" },
    "data-science":     { rcre: true,  profile: "ds",   main: "src/main.c" },
    "image-processing": { rcre: true,  profile: "cv",   main: "src/main.c" },
    "computer-vision":  { rcre: true,  profile: "cv",   main: "src/main.c" },
    "nlp":              { rcre: true,  profile: "full", main: "src/main.c" },
    "hpc":              { rcre: true,  profile: "full", main: "src/main.c" },
    "basic":            { rcre: false, profile: "none", main: "src/main.c" },
    "openmp":           { rcre: false, profile: "none", main: "src/main.c" },
    "mpi":              { rcre: false, profile: "none", main: "src/main.c" },
    "sdl2":             { rcre: false, profile: "none", main: "src/main.c" },
    "sdl3":             { rcre: false, profile: "none", main: "src/main.c" },
    "cuda":             { rcre: false, profile: "none", main: "src/main.cu" }
  };

  var PROFILE_INFO = {
    "none": { header: null,          size: "0 B",   cls: "" },
    "core": { header: "rcre_core.h", size: "568K",  cls: "badge-indigo" },
    "ds":   { header: "rcre_ds.h",   size: "1.1M",  cls: "badge-emerald" },
    "cv":   { header: "rcre_cv.h",   size: "987K",  cls: "badge-cyan" },
    "full": { header: "rcre.h",      size: "2.6M",  cls: "badge-violet" }
  };

  /* 1. Copy-to-clipboard button attached to every <pre> */
  function attachCopyButton(pre) {
    var wrap = pre.parentElement;
    if (!wrap || !wrap.classList.contains("code-wrap")) {
      wrap = document.createElement("div");
      wrap.className = "code-wrap";
      pre.parentNode.insertBefore(wrap, pre);
      wrap.appendChild(pre);
    }
    if (wrap.querySelector(".copy-btn")) return;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "copy-btn";
    btn.textContent = "Copy";
    btn.addEventListener("click", function () {
      var text = pre.innerText;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          btn.textContent = "Copied!";
          btn.classList.add("copied");
          setTimeout(function () {
            btn.textContent = "Copy";
            btn.classList.remove("copied");
          }, 1400);
        });
      }
    });
    wrap.appendChild(btn);
  }

  document.querySelectorAll("pre").forEach(attachCopyButton);

  /* 2. Interactive `cpb create` Command Builder */
  var state = {
    name: "MyAnalytics",
    templates: ["data-science"],
    rcreMode: "vendored",
    testFw: "rcre",
    std: "c23"
  };

  var nameInput = document.getElementById("builder-name");
  var cmdOut = document.getElementById("builder-cmd");
  var treeOut = document.getElementById("builder-tree");
  var noteOut = document.getElementById("builder-note");
  var badgesOut = document.getElementById("builder-badges");

  function resolveProfile(templates) {
    var hasCore = false, hasDs = false, hasCv = false, hasFull = false;
    templates.forEach(function (t) {
      var p = TEMPLATE_META[t].profile;
      if (p === "core") hasCore = true;
      else if (p === "ds") hasDs = true;
      else if (p === "cv") hasCv = true;
      else if (p === "full") hasFull = true;
    });
    if (hasFull || (hasDs && hasCv)) return "full";
    if (hasDs) return "ds";
    if (hasCv) return "cv";
    if (hasCore) return "core";
    return "none";
  }

  function sanitizeName(raw) {
    var clean = (raw || "").trim().replace(/[^A-Za-z0-9._-]/g, "_");
    return clean || "MyProject";
  }

  function renderBuilder() {
    if (!cmdOut || !treeOut) return;

    var projName = sanitizeName(state.name);
    var tpls = state.templates.length ? state.templates : ["basic"];
    var profile = resolveProfile(tpls);
    var usesRcre = profile !== "none";
    var promoted = profile === "full" &&
      tpls.indexOf("data-science") !== -1 &&
      (tpls.indexOf("image-processing") !== -1 || tpls.indexOf("computer-vision") !== -1) &&
      tpls.indexOf("nlp") === -1 &&
      tpls.indexOf("hpc") === -1;

    var hasCuda = tpls.indexOf("cuda") !== -1;
    var mainFile = hasCuda && tpls.length === 1 ? "src/main.cu" : "src/main.c";

    /* C99 toggle disabled when any RCRE template is active */
    var effectiveStd = usesRcre ? "c23" : state.std;
    document.querySelectorAll("[data-std]").forEach(function (btn) {
      var val = btn.getAttribute("data-std");
      btn.disabled = usesRcre && val === "c99";
      btn.classList.toggle("active", val === effectiveStd);
    });

    /* RCRE mode buttons dimmed if no RCRE template selected */
    document.querySelectorAll("[data-rcre]").forEach(function (btn) {
      btn.disabled = !usesRcre;
      btn.classList.toggle("active", btn.getAttribute("data-rcre") === state.rcreMode);
    });

    document.querySelectorAll("[data-test]").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-test") === state.testFw);
    });

    var parts = ["cpb create " + projName, "--template=" + tpls.join(",")];
    if (usesRcre && state.rcreMode === "system") parts.push("--rcre=system");
    if (state.testFw === "unity") parts.push("--test=unity");
    if (!usesRcre && effectiveStd === "c99") parts.push("--std=c99");

    cmdOut.textContent = parts.join(" ");

    /* Badges */
    if (badgesOut) {
      var pInfo = PROFILE_INFO[profile];
      var html = "";
      html += '<span class="badge ' + (pInfo.cls || "") + '">profile: ' + profile + (pInfo.header ? " (" + pInfo.size + ")" : "") + "</span>";
      html += '<span class="badge badge-amber">std: ' + effectiveStd + "</span>";
      html += '<span class="badge badge-emerald">test: ' + state.testFw + "</span>";
      if (usesRcre) {
        html += '<span class="badge badge-cyan">rcre: ' + state.rcreMode + "</span>";
      }
      badgesOut.innerHTML = html;
    }

    /* Contextual note */
    if (noteOut) {
      if (promoted) {
        noteOut.textContent = "Multi-template combination auto-promotes RCRE header from ds/cv to full (rcre.h, 2.6M).";
      } else if (usesRcre && state.std === "c99") {
        noteOut.textContent = "RCRE templates require ISO C23; --std is automatically kept at c23.";
      } else if (usesRcre && state.rcreMode === "system") {
        noteOut.textContent = "System mode links installed librcre via pkg-config / RCRE_HOME with zero vendored header copy.";
      } else if (state.testFw === "unity") {
        noteOut.textContent = "Unity mode builds isolated per-file executables under build/tests/ with ASan + UBSan.";
      } else {
        noteOut.textContent = "";
      }
    }

    /* Project tree preview */
    var lines = [];
    lines.push(projName + "/");
    lines.push("├── .cpb.ini                  # Persisted templates & flags");
    lines.push("├── Makefile                  # Incremental build + ASan/UBSan tests");
    lines.push("├── include/");
    if (usesRcre && state.rcreMode === "vendored") {
      lines.push("│   └── rcre.h                # Vendored " + PROFILE_INFO[profile].header + " (" + PROFILE_INFO[profile].size + ")");
    } else if (usesRcre && state.rcreMode === "system") {
      lines.push("│   └── (uses system librcre) # Linked via pkg-config / RCRE_HOME");
    } else {
      lines.push("│   └── (project headers)");
    }
    lines.push("├── src/");
    lines.push("│   ├── " + mainFile.replace("src/", ""));
    if (usesRcre && state.rcreMode === "vendored") {
      lines.push("│   └── rcre_impl.c           # Compiled once (<0.1s rebuilds)");
    }
    if (hasCuda && tpls.length > 1) {
      lines.push("│   └── main.cu               # CUDA kernel entry");
    }
    lines.push("└── tests/");
    if (state.testFw === "unity") {
      lines.push("    ├── unity.h / unity.c");
      lines.push("    └── test_" + projName.toLowerCase().replace(/[^a-z0-9_]/g, "_") + ".c");
    } else {
      lines.push("    ├── test_framework.h      # RCRE header-only tolerance assertions");
      lines.push("    └── test_" + projName.toLowerCase().replace(/[^a-z0-9_]/g, "_") + ".c");
    }
    treeOut.textContent = lines.join("\n");
  }

  if (nameInput) {
    nameInput.addEventListener("input", function () {
      state.name = nameInput.value;
      renderBuilder();
    });
  }

  document.querySelectorAll("[data-tpl]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var tpl = btn.getAttribute("data-tpl");
      var idx = state.templates.indexOf(tpl);
      if (idx >= 0) {
        if (state.templates.length > 1) {
          state.templates.splice(idx, 1);
          btn.classList.remove("active");
        }
      } else {
        state.templates.push(tpl);
        btn.classList.add("active");
      }
      renderBuilder();
    });
  });

  document.querySelectorAll("[data-rcre]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      if (btn.disabled) return;
      state.rcreMode = btn.getAttribute("data-rcre");
      renderBuilder();
    });
  });

  document.querySelectorAll("[data-test]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      state.testFw = btn.getAttribute("data-test");
      renderBuilder();
    });
  });

  document.querySelectorAll("[data-std]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      if (btn.disabled) return;
      state.std = btn.getAttribute("data-std");
      renderBuilder();
    });
  });

  renderBuilder();

  /* 3. Template Catalog Category Filter + Live Search */
  var activeCategory = "all";
  var searchQuery = "";
  var grid = document.getElementById("template-grid");
  var searchEl = document.getElementById("template-search");

  function applyTemplateFilter() {
    if (!grid) return;
    grid.querySelectorAll("[data-category]").forEach(function (card) {
      var cat = card.getAttribute("data-category");
      var text = card.textContent.toLowerCase();
      var matchCat = activeCategory === "all" || cat === activeCategory;
      var matchText = !searchQuery || text.indexOf(searchQuery) !== -1;
      card.style.display = matchCat && matchText ? "" : "none";
    });
  }

  document.querySelectorAll("[data-filter]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      activeCategory = btn.getAttribute("data-filter");
      document.querySelectorAll("[data-filter]").forEach(function (b) {
        b.classList.toggle("active", b === btn);
      });
      applyTemplateFilter();
    });
  });

  if (searchEl) {
    searchEl.addEventListener("input", function () {
      searchQuery = searchEl.value.trim().toLowerCase();
      applyTemplateFilter();
    });
  }
})();
