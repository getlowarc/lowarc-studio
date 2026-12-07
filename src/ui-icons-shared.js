// The UI icon sheet: every interface icon in Studio, by name, in one place.
//
// Rulebook ICO-2 and ICO-3. Before this existed there were 115 inline <svg> blocks across the UI
// holding 55 distinct geometries, which meant three different close icons at three stroke widths,
// three trash cans, two plugs, and a chevron that had been hand-drawn twice (see the comment that
// used to sit in plugins/outline/index.html about a bare "V" reading wrong). An icon used twice was
// drawn twice, so fixing one never fixed the other.
//
// NOT the Seti file-type icons. Those are a vendored icon FONT for file extensions in the file tree
// (src/vendor/seti-icons, served as __lowarc-icons.css/.js/seti.woff, resolved through
// window.lowarcIconClass). This is Studio's own interface iconography and is served separately as
// __lowarc-ui-icons.js, which is why the name is "ui-icons" rather than the shorter thing it would
// otherwise want to be called.
//
// Reaches plugins the same way dropdown-shared.js and format-shared.js do: include_str!'d by
// src-tauri/src/plugin_assets.rs and routed in src-tauri/src/plugin_asset_server.rs. A plugin opts
// in with <script src="__lowarc-ui-icons.js"></script>. An SVG sprite with <use href="..."> was not
// an option: a plugin iframe's CSP is default-src 'none', which blocks fetching the sprite.
//
// Shape of the data: name -> the INNER markup of a 16x16 icon, with no <svg> wrapper. Same shape as
// the TOAST_ICON_PATHS map this replaces, because that map already proved it works here: the caller
// decides the element's size and attributes, the sheet only owns the geometry.

(function () {
  "use strict";

  // One stroke width for every outline icon. The pre-sheet code ranged from 1.2 to 2.0, which is
  // the main reason icons never looked like a set. Solid icons (play, the carets) use fill and are
  // unaffected. Changing the house weight is now this one number.
  var S = 1.4;

  // Built with a function rather than written out so the stroke width cannot drift per icon: every
  // outline path gets S, and there is no way to pass a different one.
  function stroke(d, extra) {
    return '<path d="' + d + '" stroke="currentColor" stroke-width="' + S + '"' + (extra || "") + " />";
  }
  var CAP = ' stroke-linecap="round"';
  var JOIN = ' stroke-linejoin="round"';
  var BOTH = CAP + JOIN;

  var ICONS = {
    // --- Marks and actions -------------------------------------------------------------------
    check: stroke("M3 8l3.5 3.5L13 5", BOTH),
    close: stroke("M4 4l8 8M12 4l-8 8", CAP),
    plus: stroke("M8 3v10M3 8h10", CAP),
    minus: stroke("M3 8h10", CAP),
    search:
      '<circle cx="7" cy="7" r="5" stroke="currentColor" stroke-width="' + S + '" />' +
      stroke("M11 11L14.5 14.5", CAP),
    pin:
      '<circle cx="8" cy="5.5" r="3" stroke="currentColor" stroke-width="' + S + '" />' +
      stroke("M8 8.5v5", CAP),
    trash: stroke("M3 5h10M6.5 5V3.5h3V5M4.5 5l.5 8a1 1 0 001 1h4a1 1 0 001-1l.5-8", BOTH),
    refresh: stroke("M13 8A5 5 0 1 1 11.5 4.5", CAP) + stroke("M13 2.5V5.5H10", BOTH),
    "external-link": stroke("M6 10l5-5M8 5h3v3", BOTH),
    "arrow-left": stroke("M12.5 8h-9M7 3.5L2.5 8 7 12.5", BOTH),

    // --- Chevrons and carets -----------------------------------------------------------------
    // The four chevrons are one glyph at four rotations, so they cannot drift apart.
    "chevron-down": stroke("M4 6.5l4 4 4-4", BOTH),
    "chevron-up": stroke("M4 9.5l4-4 4 4", BOTH),
    "chevron-right": stroke("M6.5 4l4 4-4 4", BOTH),
    "chevron-left": stroke("M9.5 4l-4 4 4 4", BOTH),
    // Solid, for the numeric input's steppers, where an outline chevron is too light to read at
    // the size the steppers get.
    "caret-up": '<path d="M8 5l4.5 6.5h-9z" fill="currentColor" />',
    "caret-down": '<path d="M8 11L3.5 4.5h9z" fill="currentColor" />',

    // --- Overflow ----------------------------------------------------------------------------
    "more-horizontal":
      '<circle cx="3.2" cy="8" r="1.2" fill="currentColor" />' +
      '<circle cx="8" cy="8" r="1.2" fill="currentColor" />' +
      '<circle cx="12.8" cy="8" r="1.2" fill="currentColor" />',
    "more-vertical":
      '<circle cx="8" cy="3.2" r="1.2" fill="currentColor" />' +
      '<circle cx="8" cy="8" r="1.2" fill="currentColor" />' +
      '<circle cx="8" cy="12.8" r="1.2" fill="currentColor" />',

    // --- Files and folders -------------------------------------------------------------------
    file: stroke("M4 2h5l3 3v9H4V2Z", JOIN) + stroke("M9 2v3h3", JOIN),
    "file-new":
      stroke("M4 2h5l3 3v9H4V2Z", JOIN) +
      stroke("M9 2v3h3", JOIN) +
      stroke("M8 7.5v5.5M5.5 10.25h5", CAP),
    folder: stroke("M2 4.5C2 3.67 2.67 3 3.5 3H6.5L8 4.5H12.5C13.33 4.5 14 5.17 14 6V11.5C14 12.33 13.33 13 12.5 13H3.5C2.67 13 2 12.33 2 11.5V4.5Z", JOIN),
    "folder-new":
      stroke("M2 4.5C2 3.67 2.67 3 3.5 3H6.5L8 4.5H12.5C13.33 4.5 14 5.17 14 6V11.5C14 12.33 13.33 13 12.5 13H3.5C2.67 13 2 12.33 2 11.5V4.5Z", JOIN) +
      stroke("M9 7v5.5M6.25 9.75h5.5", CAP),

    // --- Run controls ------------------------------------------------------------------------
    play: '<path d="M5 3.5l8 4.5-8 4.5v-9z" fill="currentColor" />',
    pause:
      '<rect x="4" y="3.5" width="3" height="9" rx="0.5" fill="currentColor" />' +
      '<rect x="9" y="3.5" width="3" height="9" rx="0.5" fill="currentColor" />',
    stop: '<rect x="4" y="4" width="8" height="8" rx="1" fill="currentColor" />',

    // --- Layout ------------------------------------------------------------------------------
    // All four share the same outer frame, so a panel toggle always reads as the same control with
    // a different divider.
    "split-vertical":
      '<rect x="2" y="3" width="12" height="10" rx="1.5" stroke="currentColor" stroke-width="' + S + '" />' +
      stroke("M8 3v10"),
    "panel-right":
      '<rect x="2" y="3" width="12" height="10" rx="1.5" stroke="currentColor" stroke-width="' + S + '" />' +
      stroke("M10 3v10"),
    "panel-bottom":
      '<rect x="2" y="3" width="12" height="10" rx="1.5" stroke="currentColor" stroke-width="' + S + '" />' +
      stroke("M2 10h12"),
    terminal:
      '<rect x="2" y="3" width="12" height="10" rx="1.5" stroke="currentColor" stroke-width="' + S + '" />' +
      stroke("M5 7l2 2-2 2M8.5 11h3", BOTH),
    expand: stroke("M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4", BOTH),

    // --- Window controls ---------------------------------------------------------------------
    "window-maximize": '<rect x="3.5" y="3.5" width="9" height="9" rx="0.5" stroke="currentColor" stroke-width="' + S + '" />',
    "window-restore":
      '<rect x="5.5" y="2.5" width="8" height="8" rx="0.5" stroke="currentColor" stroke-width="' + S + '" />' +
      stroke("M3 5.5v7a1 1 0 001 1h7"),

    // --- Chrome ------------------------------------------------------------------------------
    settings:
      '<circle cx="8" cy="8" r="2.2" stroke="currentColor" stroke-width="' + S + '" />' +
      stroke("M8 1.6v1.6M8 12.8v1.6M14.4 8h-1.6M3.2 8H1.6M12.4 3.6l-1.1 1.1M4.7 11.3l-1.1 1.1M12.4 12.4l-1.1-1.1M4.7 4.7L3.6 3.6", CAP),
    bell:
      stroke("M8 1.8c-2 0-3.5 1.6-3.5 3.6v2.1c0 .5-.2 1-.6 1.4l-.7.7c-.5.5-.1 1.4.6 1.4h8.4c.7 0 1.1-.9.6-1.4l-.7-.7c-.4-.4-.6-.9-.6-1.4V5.4c0-2-1.5-3.6-3.5-3.6Z", JOIN) +
      stroke("M6.5 13.2a1.5 1.5 0 0 0 3 0", CAP),
    account:
      '<circle cx="8" cy="8" r="6.5" stroke="currentColor" stroke-width="' + S + '" />' +
      '<circle cx="8" cy="6.4" r="2" stroke="currentColor" stroke-width="' + S + '" />' +
      stroke("M3.9 12.3c.7-1.9 2.3-2.9 4.1-2.9s3.4 1 4.1 2.9", CAP),
    // Three lines with a knob on each: sliders, which is a settings idiom. It was called "list"
    // for a while, which named the lines and ignored the knobs -- and every one of its call sites
    // is labelled Settings, so the name described neither the drawing nor the use. The gear
    // ("settings", below) is the other one; both ship, in different places.
    sliders: stroke("M3 4h10M3 8h10M3 12h10", CAP) +
      '<circle cx="6" cy="4" r="1.6" fill="currentColor" />' +
      '<circle cx="11" cy="8" r="1.6" fill="currentColor" />' +
      '<circle cx="7" cy="12" r="1.6" fill="currentColor" />',

    // --- Managers ----------------------------------------------------------------------------
    grid:
      '<rect x="2" y="2" width="5" height="5" rx="1" stroke="currentColor" stroke-width="' + S + '" />' +
      '<rect x="9" y="2" width="5" height="5" rx="1" stroke="currentColor" stroke-width="' + S + '" />' +
      '<rect x="2" y="9" width="5" height="5" rx="1" stroke="currentColor" stroke-width="' + S + '" />' +
      '<rect x="9" y="9" width="5" height="5" rx="1" stroke="currentColor" stroke-width="' + S + '" />',
    plug: stroke("M6 2v3M10 2v3M4.5 5h7v3a3.5 3.5 0 01-7 0V5z", JOIN) + stroke("M8 11.5v2.5", CAP),
    cube: stroke("M8 2l5.5 3.2v5.6L8 14l-5.5-3.2V5.2L8 2Z", JOIN) + stroke("M8 8v6M8 8L2.5 4.8M8 8l5.5-3.2", JOIN),
    marketplace: stroke("M2.5 5.5 3.5 2h9l1 3.5M2.5 5.5v7a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-7M2.5 5.5h11M6 5.5v1.5a2 2 0 0 0 4 0V5.5", BOTH),
    // The generic stand-in for a module or plugin that ships no icon of its own.
    "square-rounded": '<rect x="3" y="3" width="10" height="10" rx="2" stroke="currentColor" stroke-width="' + S + '" />',

    // --- Status, used by toasts --------------------------------------------------------------
    info:
      '<circle cx="8" cy="8" r="6.4" stroke="currentColor" stroke-width="' + S + '" />' +
      stroke("M8 7.3v4M8 5.1v.1", CAP),
    warning: stroke("M8 2.4l6.3 11.2H1.7L8 2.4z", JOIN) + stroke("M8 6.7v3.1M8 11.4v.1", CAP),
    success:
      '<circle cx="8" cy="8" r="6.4" stroke="currentColor" stroke-width="' + S + '" />' +
      stroke("M5.3 8.2l1.8 1.8 3.6-4", BOTH),
    error:
      '<circle cx="8" cy="8" r="6.4" stroke="currentColor" stroke-width="' + S + '" />' +
      stroke("M5.8 5.8l4.4 4.4M10.2 5.8l-4.4 4.4", CAP),

    // --- Media -------------------------------------------------------------------------------
    // Was the app's only 24x24 icon; rescaled to the 16x16 grid everything else uses (ICO-5).
    music:
      stroke("M6 12V3.3L14 2v8.7", JOIN) +
      '<circle cx="4" cy="12" r="2" stroke="currentColor" stroke-width="' + S + '" />' +
      '<circle cx="12" cy="10.7" r="2" stroke="currentColor" stroke-width="' + S + '" />',
  };

  // Names that are the same glyph doing a different job. Written as aliases rather than as their
  // own entries so there is exactly one copy of each geometry: the first version of this sheet had
  // three separate copies of "M3 8h10" under three names, which is the duplication the sheet was
  // built to end, reintroduced inside the sheet itself.
  //
  // They stay as distinct names because the call site should say what it means. If one of them ever
  // needs to diverge, it moves out of here and becomes a real entry, and nothing else changes.
  var ALIASES = {
    "window-minimize": "minus",
    "zoom-out": "minus",
    "zoom-in": "plus",
  };
  for (var alias in ALIASES) {
    if (Object.prototype.hasOwnProperty.call(ALIASES, alias)) ICONS[alias] = ICONS[ALIASES[alias]];
  }

  // The inner markup for `name`, or "" for an unknown name. Returns "" rather than throwing: a
  // missing icon should leave a gap in a toolbar, not take down the panel drawing it.
  function iconMarkup(name) {
    return Object.prototype.hasOwnProperty.call(ICONS, name) ? ICONS[name] : "";
  }

  // A complete <svg> element as markup, which is what nearly every caller wants.
  //
  // `size` sets width and height. It is NOT the viewBox, which is always 16: an icon is drawn on
  // the 16-unit grid and scaled by the browser, so asking for 12 gives the same geometry smaller
  // rather than a second drawing (ICO-5).
  //
  // `cls` and `extra` cover the two things callers legitimately need: a class to hook styling to,
  // and attributes like aria-hidden. Neither is interpolated from anything user-provided by any
  // caller in the app, and must not be.
  function iconSvg(name, opts) {
    var o = opts || {};
    var size = o.size ? ' width="' + o.size + '" height="' + o.size + '"' : "";
    var cls = o.cls ? ' class="' + o.cls + '"' : "";
    return '<svg viewBox="0 0 16 16" fill="none"' + size + cls + (o.extra ? " " + o.extra : "") + ">" + iconMarkup(name) + "</svg>";
  }

  // A real element, for the callers that build DOM rather than markup strings.
  function iconElement(name, opts) {
    var wrap = document.createElement("div");
    wrap.innerHTML = iconSvg(name, opts);
    return wrap.firstElementChild;
  }

  // ICO-3 has a hole that keeps refilling: static markup cannot call a function, so every page
  // with a hand-written toolbar pastes path data instead, and those copies then drift. The chevron
  // pass found one glyph duplicated six times with five of them at the wrong stroke width, and
  // fixed it by having initDropdowns() fill an empty .dropdown-chevron. That works, but it is one
  // filler per class and the next hand-written icon needs the next filler.
  //
  // This is that mechanism once, for any icon. Put data-icon on an element and the sheet fills it.
  //
  // On an <svg> it fills the inner markup and nothing else, which is the form the sweep uses:
  //
  //   <svg viewBox="0 0 16 16" fill="none" width="12" height="12" data-icon="close"></svg>
  //
  // That keeps the DOM shape identical to the pasted icon it replaces -- same element, same
  // classes, same attributes -- so nothing that styles or measures it can tell the difference.
  // Wrapping the icon in a <span> instead would have been less markup and a worse idea: every
  // `.btn svg` rule still matches through a wrapper, but the wrapper becomes the flex item in
  // place of the svg, which is a layout change hiding inside a refactor.
  //
  // On any other element it writes a whole <svg>, with data-icon-size matching iconSvg's `size`.
  //
  // Only ever fills an EMPTY element, so a caller that supplied its own markup is left alone, and
  // so running it twice is harmless -- it has to be, because pages mount content after load.
  function hydrateIcons(root) {
    var scope = root || (typeof document !== "undefined" ? document : null);
    if (!scope || !scope.querySelectorAll) return;
    var nodes = scope.querySelectorAll("[data-icon]");
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.firstElementChild) continue;
      var name = el.getAttribute("data-icon");
      if (String(el.tagName).toLowerCase() === "svg") {
        el.innerHTML = iconMarkup(name);
      } else {
        var size = el.getAttribute("data-icon-size");
        el.innerHTML = iconSvg(name, size ? { size: size } : undefined);
      }
    }
  }

  if (typeof window !== "undefined") {
    window.lowarcIcon = iconSvg;
    window.lowarcHydrateIcons = hydrateIcons;
    window.lowarcIconElement = iconElement;
    window.lowarcIconMarkup = iconMarkup;
    window.lowarcIconNames = Object.keys(ICONS);

    // Run once for the page's own static markup, so no page has to wire this up and no page can
    // forget to. Anything mounted later is built by JS, which calls lowarcIcon directly -- and if
    // it would rather write markup, it can call window.lowarcHydrateIcons(itsRoot) afterwards.
    if (typeof document !== "undefined") {
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", function () { hydrateIcons(document); });
      } else {
        hydrateIcons(document);
      }
    }
  }

  // So the sheet can be checked from node without a browser. See scripts/check-ui-icons.cjs.
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { ICONS: ICONS, iconSvg: iconSvg, iconMarkup: iconMarkup, hydrateIcons: hydrateIcons, STROKE: S };
  }
})();
