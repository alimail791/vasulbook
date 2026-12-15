/* Free daily planner (/planner). Everything is kept in this browser's localStorage; nothing goes to the server. */
(function () {
  var KEY = "planner.v1";
  var LABELS = window.PLANNER_LABELS || {};
  function today() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  var S = { tasks: [], notes: [], water: {}, next: 1 };
  try { var saved = JSON.parse(localStorage.getItem(KEY) || "null"); if (saved) S = Object.assign(S, saved); } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function linkify(t) { return esc(t).replace(/(https?:\/\/[^\s<]+)/g, function (u) { return '<a href="' + u + '" target="_blank" rel="noopener nofollow">' + u + "</a>"; }); }
  function $(id) { return document.getElementById(id); }

  // A new day: ticked tasks from earlier days go; unfinished ones stay. Water log keeps 30 days.
  function roll() {
    var t = today();
    S.tasks = S.tasks.filter(function (x) { return !x.done || x.done === t; });
    var keep = {}; Object.keys(S.water).sort().slice(-30).forEach(function (k) { keep[k] = S.water[k]; }); S.water = keep;
  }

  function draw() {
    roll();
    var t = today(), d = new Date();
    $("day").textContent = d.toLocaleDateString(undefined, { weekday: "long" });
    $("sub").textContent = d.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
    var n = S.tasks.length, done = S.tasks.filter(function (x) { return x.done; }).length, left = n - done;
    $("count").textContent = !n ? "Nothing planned" : left ? left + " to do" : "All done";
    $("fill").style.width = (n ? done / n * 100 : 0) + "%";
    $("tl").innerHTML = n ? S.tasks.map(function (x) {
      return '<li class="' + (x.done ? "done" : "") + '"><button class="tick" data-t="' + x.id + '" aria-label="' + (x.done ? "Done" : "To do") + '"><span>' + (x.done ? "✓" : "") + "</span></button>" +
        '<span class="txt">' + linkify(x.text) + (x.day < t && !x.done ? '<span class="old">from earlier</span>' : "") + "</span>" +
        '<button class="del" data-dt="' + x.id + '" aria-label="Delete task">×</button></li>';
    }).join("") : '<li class="empty">' + esc(LABELS.emptyTasks || "No tasks yet. Add the first thing you want to get done today.") + "</li>";
    var w = S.water[t] || 0;
    $("wc").textContent = w;
    var g = ""; for (var i = 0; i < 8; i++) g += '<i class="' + (i < w ? "on" : "") + '"></i>'; $("gl").innerHTML = g;
    $("nl").innerHTML = S.notes.length ? S.notes.map(function (x) {
      return '<li><span class="txt">' + linkify(x.text) + '</span><button class="del" data-dn="' + x.id + '" aria-label="Delete note">×</button></li>';
    }).join("") : '<li class="empty">' + esc(LABELS.emptyNotes || "Ideas, links and lists for later go here.") + "</li>";
    save();
  }

  $("tf").addEventListener("submit", function (e) { e.preventDefault(); var v = $("ti").value.trim(); if (!v) return; S.tasks.push({ id: S.next++, text: v, day: today(), done: null }); $("ti").value = ""; draw(); });
  $("nf").addEventListener("submit", function (e) { e.preventDefault(); var v = $("ni").value.trim(); if (!v) return; S.notes.unshift({ id: S.next++, text: v }); $("ni").value = ""; draw(); });
  document.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    if (b.dataset.t) { S.tasks.forEach(function (x) { if (String(x.id) === b.dataset.t) x.done = x.done ? null : today(); }); draw(); }
    else if (b.dataset.dt) { S.tasks = S.tasks.filter(function (x) { return String(x.id) !== b.dataset.dt; }); draw(); }
    else if (b.dataset.dn) { S.notes = S.notes.filter(function (x) { return String(x.id) !== b.dataset.dn; }); draw(); }
  });
  $("wplus").addEventListener("click", function () { var t = today(); S.water[t] = Math.min(99, (S.water[t] || 0) + 1); draw(); });
  $("wminus").addEventListener("click", function () { var t = today(); S.water[t] = Math.max(0, (S.water[t] || 0) - 1); draw(); });
  document.addEventListener("visibilitychange", function () { if (!document.hidden) draw(); });
  draw();

  // Install as an app: Chrome's own prompt behind our button, plus offline use.
  var deferred = null, btn = $("install");
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); deferred = e; if (btn) btn.hidden = false; });
  if (btn) btn.addEventListener("click", function () { if (!deferred) return; deferred.prompt(); deferred.userChoice.finally(function () { deferred = null; btn.hidden = true; }); });
  window.addEventListener("appinstalled", function () { if (btn) btn.hidden = true; });
  var base = location.pathname.replace(/[^/]*$/, "");
  if ("serviceWorker" in navigator) navigator.serviceWorker.register(base + "sw.js", { scope: base }).catch(function () {});
})();
