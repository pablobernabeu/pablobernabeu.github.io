// Long tables open as a preview.
//
// A table with dozens of rows can run to many screens, which buries what comes after
// it. Each table handled here shows only its first rows, the last of them fading
// out, and a button in the table's foot shows the rest or hides it again. A table
// only a little over the limit is left whole, as hiding a few rows behind a button
// would cost more than it saves. The rows stay in the page, so the table prints
// whole (custom.scss) and a reader's own search can be run after showing them.
//
// Two kinds of table are handled, each with its own settings below:
// - on a page whose front matter sets `table_preview: true`, each table in the
//   article, which shows its first ten rows and offers 'Show all N rows';
// - on the home page, the table of a section whose front matter sets
//   `css_class = "table-preview"` (Presentations), which is in reverse date order.
//   It shows its 15 newest rows, and then any rows from the same year as the 15th,
//   so that the hidden block is made of whole years, and offers, for example, 'Show
//   19 earlier presentations, 2015–2023', the noun taken from the section's heading.
// layouts/partials/custom_js.html loads this file on both kinds of page.
(function () {
  "use strict";

  // Fewer hidden rows than this, and the table is left whole.
  var MARGIN = 5;

  function yearsIn(row) {
    var cell = row.cells[0];
    return ((cell && cell.textContent) || "").match(/\b(?:19|20)\d{2}\b/g) || [];
  }

  var ARTICLE = {
    shown: function () {
      return 10;
    },
    label: function (all, rows) {
      return all ? "Show fewer rows" : "Show all " + rows.length + " rows";
    }
  };

  function homeSettings(section) {
    var heading = section.querySelector("h2");
    var noun = heading ? heading.textContent.trim().toLowerCase() : "rows";
    return {
      shown: function (rows) {
        var shown = Math.min(15, rows.length);
        var year = yearsIn(rows[shown - 1])[0];
        while (year && shown < rows.length && yearsIn(rows[shown])[0] === year) shown++;
        return shown;
      },
      label: function (all, rows, shown) {
        if (all) return "Show fewer " + noun;
        var years = [];
        rows.slice(shown).forEach(function (row) {
          years = years.concat(yearsIn(row).map(Number));
        });
        var span = "";
        if (years.length) {
          var first = Math.min.apply(null, years);
          var last = Math.max.apply(null, years);
          span = ", " + (first === last ? first : first + "–" + last);
        }
        return "Show " + (rows.length - shown) + " earlier " + noun + span;
      }
    };
  }

  function preview(table, index, settings) {
    var body = table.tBodies[0];
    if (!body) return;
    var rows = Array.prototype.slice.call(body.rows);
    if (!rows.length) return;
    var shown = settings.shown(rows);
    if (rows.length - shown <= MARGIN) return;

    if (!table.id) table.id = "table-preview-" + (index + 1);
    table.classList.add("table-preview");

    var foot = table.createTFoot();
    var cell = foot.insertRow().insertCell();
    cell.colSpan = rows[0].cells.length;
    var button = document.createElement("button");
    button.type = "button";
    button.className = "table-preview-toggle";
    button.setAttribute("aria-controls", table.id);
    cell.appendChild(button);

    function show(all) {
      rows.forEach(function (row, i) {
        row.classList.toggle("table-preview-hidden", !all && i >= shown);
        row.classList.toggle("table-preview-edge", !all && i === shown - 1);
      });
      button.setAttribute("aria-expanded", String(all));
      button.textContent = settings.label(all, rows, shown);
    }

    show(false);
    button.addEventListener("click", function () {
      var all = button.getAttribute("aria-expanded") !== "true";
      show(all);
      // Hiding the rows again pulls the page up past the reader, who was at the foot of
      // the full table, so the button is brought back into view.
      if (!all) button.scrollIntoView({ block: "nearest" });
    });
  }

  function run() {
    var count = 0;
    document.querySelectorAll(".article-style table").forEach(function (table) {
      if (!table.closest("section.home-section")) preview(table, count++, ARTICLE);
    });
    document.querySelectorAll("section.home-section.table-preview").forEach(function (section) {
      var settings = homeSettings(section);
      section.querySelectorAll("table").forEach(function (table) {
        preview(table, count++, settings);
      });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run);
  } else {
    run();
  }
})();
