/*
 * Food Truck Tycoon — the printable progress report (DESIGN §4.7): name, shifts with stars,
 * practice-round bests. For instructors who don't use an LMS. FTT.Progress.report() supplies
 * the data. Registered as FTT.UI.screens.report.
 */
(function (global) {
  "use strict";
  var FTT = (global.FTT = global.FTT || {});
  var UI = (FTT.UI = FTT.UI || {});
  var u = UI.util;
  var h = u.h;
  var screens = (UI.screens = UI.screens || {});

  var STATE = { done: "Done", "in-progress": "In progress", "new": "Not started" };

  function data(profile) {
    var P = FTT.Progress;
    return P ? u.safe(function () { return P.report(profile); }, null) : null;
  }

  function sheet(r) {
    var weeks = (r.weeks || []).map(function (w) {
      return h("section", { class: "rep-week" },
        h("h3", null, "Week " + w.week + ": " + w.title, h("span", { class: "rep-week-count" }, " — " + w.stats.done + " of " + w.stats.total + " shifts done")),
        h("div", { class: "table-wrap", role: "region", tabindex: "0", "aria-label": "Week " + w.week + " shifts" },
          h("table", { class: "rt-table rep-table" },
            h("thead", null, h("tr", null, ["Session", "Shift", "Status", "Stars", "Best takings", "Plays"].map(function (t, i) { return h("th", { scope: "col", class: i >= 3 ? "num" : null }, t); }))),
            h("tbody", null, w.shifts.map(function (s) {
              return h("tr", { class: "rep-" + (s.state || "new") },
                h("td", null, s.id),
                h("td", null, s.title || (s.loaded ? "" : "(not available)")),
                h("td", null, STATE[s.state] || ""),
                h("td", { class: "num" }, s.done ? h("span", { "aria-label": s.stars + " of 3 stars" }, "★★★".slice(0, s.stars) + "☆☆☆".slice(0, 3 - s.stars)) : "—"),
                h("td", { class: "num" }, s.done ? u.money(s.takings) : "—"),
                h("td", { class: "num" }, String(s.plays || 0)));
            })))));
    });
    var rounds = h("section", { class: "rep-rounds" },
      h("h3", null, "Practice rounds"),
      h("div", { class: "table-wrap", role: "region", tabindex: "0", "aria-label": "Practice rounds" },
        h("table", { class: "rt-table rep-table" },
          h("thead", null, h("tr", null, ["Round", "Best score", "Passed (80%)", "Plays"].map(function (t, i) { return h("th", { scope: "col", class: i === 1 || i === 3 ? "num" : null }, t); }))),
          h("tbody", null, (r.rounds || []).map(function (x) {
            return h("tr", null,
              h("td", null, x.title),
              h("td", { class: "num" }, x.plays ? x.best + " of " + x.of + " (" + x.percent + "%)" : "—"),
              h("td", null, x.passed ? "Yes" : "Not yet"),
              h("td", { class: "num" }, String(x.plays || 0)));
          })))));
    var o = r.overall || {};
    return h("div", { class: "report-sheet" },
      h("header", { class: "rep-head" },
        h("div", null,
          h("p", { class: "rep-kicker" }, "Food Truck Tycoon · Progress report"),
          h("h2", { class: "rep-name" }, r.name || "Player"),
          r.truckName ? h("p", { class: "rep-truck" }, "Truck: " + r.truckName) : null),
        h("dl", { class: "rep-summary" },
          h("div", null, h("dt", null, "Rank"), h("dd", null, (r.level && r.level.rank) || "")),
          h("div", null, h("dt", null, "Shifts done"), h("dd", null, (o.done || 0) + " of " + (o.total || 16))),
          h("div", null, h("dt", null, "Stars"), h("dd", null, (o.stars || 0) + " of " + (o.maxStars || 48))),
          h("div", null, h("dt", null, "Takings"), h("dd", null, u.money(o.takings || 0))))),
      weeks,
      rounds,
      h("p", { class: "rep-foot" }, "Each shift is one session of the course. Stars: 3 for no strikes; strikes are wrong answers, failed Checks and Show me (hints only cost tips)."));
  }

  function asText(r) {
    var lines = [];
    var o = r.overall || {};
    lines.push("Food Truck Tycoon: progress report");
    lines.push("Player: " + (r.name || ""));
    if (r.truckName) lines.push("Truck: " + r.truckName);
    lines.push("Rank: " + ((r.level && r.level.rank) || ""));
    lines.push("Shifts done: " + (o.done || 0) + " of " + (o.total || 16) + "; stars: " + (o.stars || 0) + " of " + (o.maxStars || 48) + "; takings: " + u.money(o.takings || 0));
    lines.push("");
    (r.weeks || []).forEach(function (w) {
      lines.push("Week " + w.week + ": " + w.title);
      w.shifts.forEach(function (s) {
        lines.push("  " + s.id + "  " + (s.title || "(not available)") + "  " + (STATE[s.state] || "") + (s.done ? "  " + s.stars + "/3 stars  " + u.money(s.takings) : ""));
      });
      lines.push("");
    });
    lines.push("Practice rounds");
    (r.rounds || []).forEach(function (x) {
      lines.push("  " + x.title + ": " + (x.plays ? x.best + " of " + x.of + " (" + x.percent + "%)" + (x.passed ? ", passed" : "") : "not tried"));
    });
    return lines.join("\n") + "\n";
  }

  screens.report = function (params, app) {
    var profile = u.profile();
    var r = data(profile);
    var root = h("section", { class: "screen screen-report" });
    if (!r) {
      root.appendChild(h("div", { class: "page-narrow" }, h("h1", null, "Progress report"), h("p", null, "The report isn't available right now.")));
      return { el: root, title: "Progress report" };
    }
    var status = h("p", { class: "copy-status", role: "status", "aria-live": "polite" });
    var printBtn = u.button("Print", { kind: "primary", icon: "print", onClick: function () {
      var D = UI.dialogs;
      if (!D || !D.printNode) return;
      D.printNode(sheet(r), "report").then(function (ok) {
        if (!ok) status.textContent = "Printing isn't available here. Download the report instead.";
      });
    } });
    var dlBtn = u.button("Download as text", { kind: "ghost", icon: "download", onClick: function () {
      var name = "food-truck-tycoon-report-" + String(r.name || "player").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + ".txt";
      status.textContent = u.downloadText(name, asText(r)) ? "Downloaded " + name + "." : "Your browser blocked the download.";
    } });
    root.appendChild(h("div", { class: "page" },
      h("div", { class: "report-top" },
        h("div", null, h("h1", null, "Progress report"), h("p", { class: "lead" }, "A summary to print or show your instructor.")),
        h("div", { class: "report-actions" }, printBtn, dlBtn)),
      status,
      sheet(r),
      h("div", { class: "page-actions" }, u.button("Back to the lot", { kind: "ghost", icon: "back", onClick: function () { app.go("lot"); } }))));
    return { el: root, title: "Progress report" };
  };
})(typeof window !== "undefined" ? window : globalThis);
