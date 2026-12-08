// Folds a long reference list that has more of the post after it.
//
// A list of 30 entries or more, followed by appendices, stands between the reader
// and those appendices for several screens. Here it is folded behind a line giving
// its count, below its 'References' heading, which stays outside the fold so that
// the Contents list and the heading's own link still reach it. A list that ends
// its post stays open, as nothing follows it. A later post with a list as long,
// followed by further sections, folds the same way without any change here.
//
// The list opens itself whenever the reader is sent into it: a click on a
// citation or any other link to #ref-..., #refs or #references, the same address
// typed or loaded, and printing, after which it returns to the state it was in.
// layouts/partials/custom_js.html loads this file where citation-backlinks.js
// loads, and after it. The look is in custom.scss (details.references-fold).
(function () {
  "use strict";

  var MIN_ENTRIES = 30;

  var refs = document.getElementById("refs");
  if (!refs || !refs.closest(".article-style")) return;
  var section = refs.closest(".section, section");
  var next = section && section.nextElementSibling;
  if (!next || !next.matches(".section, section")) return;
  var count = refs.querySelectorAll(".csl-entry").length;
  if (count < MIN_ENTRIES) return;

  var fold = document.createElement("details");
  fold.className = "references-fold";
  var summary = document.createElement("summary");
  summary.textContent = count + " references";
  fold.appendChild(summary);
  refs.before(fold);
  fold.appendChild(refs);

  function openFor(hash) {
    var target;
    try {
      target = decodeURIComponent(hash || "");
    } catch (e) {
      target = hash || "";
    }
    if (/^#(ref-|refs$|references$)/.test(target)) fold.open = true;
  }

  // Before the browser follows the link, so that the target is laid out when the
  // page scrolls to it.
  document.addEventListener(
    "click",
    function (event) {
      var link = event.target.closest && event.target.closest('a[href^="#"]');
      if (link) openFor(link.getAttribute("href"));
    },
    true
  );
  window.addEventListener("hashchange", function () {
    openFor(window.location.hash);
  });
  // A page loaded with such an address: this runs before academic.js scrolls to
  // the target on load.
  openFor(window.location.hash);

  var wasOpen = null;
  window.addEventListener("beforeprint", function () {
    if (wasOpen === null) wasOpen = fold.open;
    fold.open = true;
  });
  window.addEventListener("afterprint", function () {
    if (wasOpen !== null) fold.open = wasOpen;
    wasOpen = null;
  });
})();
