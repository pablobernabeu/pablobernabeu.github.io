// Long code listings open as a preview.
//
// A function embedded from GitHub (emgithub) can run to two hundred lines, which
// buries the prose after it. A listing of more than LIMIT lines shows its first SHOWN,
// the last of them fading out, and a button under it shows the rest or hides it again,
// as table-preview.js does for long tables. The lines stay in the page, so the listing
// prints whole (custom.scss), and the embed's own copy button copies the whole file,
// since it copies the text it fetched, not the lines on show. emgithub writes the
// listings after the page has loaded, and some only when a reader asks for them, so
// each one is caught as it appears.
(function () {
  "use strict";

  var SHOWN = 25;
  var LIMIT = 80;
  var count = 0;

  function preview(file) {
    var table = file.querySelector("table.hljs-ln");
    if (!table || file.hasAttribute("data-listing-preview")) return;
    file.setAttribute("data-listing-preview", "");
    var rows = Array.prototype.slice.call(table.rows);
    if (rows.length <= LIMIT) return;

    count += 1;
    if (!file.id) file.id = "listing-preview-" + count;
    var button = document.createElement("button");
    button.type = "button";
    button.className = "table-preview-toggle";
    button.setAttribute("aria-controls", file.id);
    var foot = document.createElement("div");
    foot.className = "listing-preview-foot";
    foot.appendChild(button);
    file.after(foot);

    function show(all) {
      rows.forEach(function (row, i) {
        row.classList.toggle("listing-preview-hidden", !all && i >= SHOWN);
        row.classList.toggle("listing-preview-edge", !all && i === SHOWN - 1);
      });
      button.setAttribute("aria-expanded", String(all));
      button.textContent = all ? "Show fewer lines" : "Show all " + rows.length + " lines";
    }

    show(false);
    button.addEventListener("click", function () {
      var all = button.getAttribute("aria-expanded") !== "true";
      show(all);
      // Hiding the lines again pulls the page up past the reader, who was at the foot
      // of the full listing, so the button is brought back into view.
      if (!all) button.scrollIntoView({ block: "nearest" });
    });
  }

  function scan() {
    Array.prototype.forEach.call(document.querySelectorAll(".article-style .emgithub-file"), preview);
  }

  function start() {
    scan();
    var pending = false;
    new MutationObserver(function () {
      if (pending) return;
      pending = true;
      requestAnimationFrame(function () {
        pending = false;
        scan();
      });
    }).observe(document.querySelector(".article-style") || document.body, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
