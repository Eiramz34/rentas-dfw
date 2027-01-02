// Loads the ads loader (assets/ads.js), which stays off until the site is approved for AdSense.
(function () { var c = document.currentScript; if (!c || !c.src) return; var a = document.createElement("script"); a.src = c.src.replace(/app\.js(\?.*)?$/, "ads.js"); a.async = true; document.head.appendChild(a); })();
// Rentas DFW: client-side filters for listing pages + lead form handling. No dependencies.
(function () {
  var box = document.querySelector("[data-filters]");
  var list = document.querySelector("[data-list]");
  if (box && list) {
    var cards = Array.prototype.slice.call(list.querySelectorAll(".card"));
    var on = {}, city = "", sort = "rank", q = "";
    var countEl = document.querySelector("[data-count]");
    var clearBtn = document.querySelector("[data-clear]");
    var empty = document.querySelector("[data-empty]");
    function pass(c) {
      var d = c.dataset, svc = " " + (d.svc || "") + " ";
      if (q && d.text.indexOf(q) === -1) return false;
      if (city && d.city !== city) return false;
      for (var k in on) { if (on[k] && svc.indexOf(" " + k + " ") === -1) return false; }
      return true;
    }
    function render() {
      var shown = cards.filter(pass);
      shown.sort(function (a, b) {
        if (sort === "name") return a.dataset.name.localeCompare(b.dataset.name);
        return (+b.dataset.rank) - (+a.dataset.rank) || a.dataset.name.localeCompare(b.dataset.name);
      });
      cards.forEach(function (c) { c.hidden = true; });
      shown.forEach(function (c) { c.hidden = false; list.appendChild(c); });
      var n = shown.length;
      if (countEl) countEl.textContent = n === 1 ? countEl.dataset.one : countEl.dataset.many.replace("{n}", n);
      if (empty) empty.hidden = n > 0;
      var active = Object.keys(on).some(function (k) { return on[k]; }) || city || q;
      if (clearBtn) clearBtn.hidden = !active;
    }
    box.querySelectorAll(".chip").forEach(function (b) {
      b.addEventListener("click", function () { var k = b.dataset.f; on[k] = !on[k]; b.setAttribute("aria-pressed", on[k] ? "true" : "false"); render(); });
    });
    var cs = box.querySelector("[data-city]"), ss = box.querySelector("[data-sort]"), qs = box.querySelector("[data-q]");
    if (cs) cs.addEventListener("change", function () { city = cs.value; render(); });
    if (ss) ss.addEventListener("change", function () { sort = ss.value; render(); });
    if (qs) qs.addEventListener("input", function () { q = qs.value.trim().toLowerCase(); render(); });
    if (clearBtn) clearBtn.addEventListener("click", function () {
      on = {}; city = ""; q = "";
      box.querySelectorAll(".chip").forEach(function (b) { b.setAttribute("aria-pressed", "false"); });
      if (cs) cs.value = ""; if (qs) qs.value = "";
      render();
    });
  }

  // Quote and listing forms. Saves submissions to Supabase via data-endpoint.
  var form = document.getElementById("leadform");
  if (form) {
    var t0 = Date.now();
    // No event dates in the past (uses the visitor's local date).
    var dt = form.querySelector('input[type="date"]');
    if (dt) { var now = new Date(); dt.min = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
    // ?business=slug from a listing page: remember which company the visitor came from.
    var bf = document.getElementById("bizField");
    try { var b = new URLSearchParams(location.search).get("business"); if (b && bf && /^[a-z0-9-]{1,80}$/.test(b)) bf.value = b; } catch (e) {}
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var es = form.dataset.lang === "es";
      var ok = document.getElementById("leadok");
      var btn = form.querySelector('button[type="submit"]');
      var data = {};
      new FormData(form).forEach(function (val, key) { data[key] = data[key] ? data[key] + ", " + val : val; });
      function show(msg, bad) { ok.textContent = msg; ok.hidden = false; ok.classList.toggle("error", !!bad); }
      var thanks = form.dataset.type === "listing"
        ? (es ? "¡Gracias! Revisaremos su información y le escribiremos pronto." : "Thanks! We'll review your business and get back to you soon.")
        : (es ? "¡Listo! Recibirá cotizaciones en 1–2 días hábiles." : "Done! Expect quotes within 1–2 business days.");
      // Spam traps: hidden honeypot field, or a form sent faster than a person can fill it.
      if (data.company_website || Date.now() - t0 < 2500) { form.reset(); show(thanks); return; }
      if (form.dataset.type === "quote" && !data.needs) { show(es ? "Marque al menos una cosa que necesita." : "Pick at least one thing you need.", true); return; }
      if (!form.dataset.endpoint) { show(es ? "Gracias. Esta es una vista previa: el formulario se activará al publicar el sitio." : "Thanks. This is a preview: the form goes live when the site launches."); return; }
      // Saves the submission to Supabase (insert-only public key; visitors can't read entries).
      var skip = { company_website: 1, name: 1, email: 1, phone: 1, date: 1, lang: 1, site: 1, consent: 1 };
      var details = {}; Object.keys(data).forEach(function (k) { if (!skip[k] && data[k] !== "") details[k] = String(data[k]).slice(0, 1500); });
      var row = { site: form.dataset.site, form_type: form.dataset.type, language: es ? "es" : "en", name: data.name || data.business || null, email: data.email, phone: data.phone || null, event_date: data.date || null, details: details };
      if (btn) btn.disabled = true;
      fetch(form.dataset.endpoint, { method: "POST", headers: { "Content-Type": "application/json", "apikey": form.dataset.key, "Prefer": "return=minimal" }, body: JSON.stringify(row) })
        .then(function (r) { if (!r.ok) throw 0; form.reset(); show(thanks); })
        .catch(function () { show(es ? "No se pudo enviar. Intente de nuevo." : "Couldn't send. Please try again.", true); })
        .then(function () { if (btn) btn.disabled = false; });
    });
  }
})();

// Click counting: logs Call, Website, Directions and Source clicks on listing pages to Supabase.
// Stores only site, listing, button and page language (no IPs or personal data). Insert-only public key.
(function () {
  var SITE = "rentals";
  var ENDPOINT = "https://dwpnqxpmvqwdfnbrsvud.supabase.co/rest/v1/listing_clicks";
  var KEY = "sb_publishable_c0AsIwtwpAQ-UFyj4vbTgA_mrB0vnd6";
  var m = location.pathname.match(/^\/(?:es\/)?(?:caterers|taqueros|venues|salones|rentals|rentas|market|pulga)\/([a-z0-9-]+)\/?(?:index\.html)?$/);
  if (!m) return;
  var listing = m[1], lang = (document.documentElement.lang || "en").slice(0, 2) === "es" ? "es" : "en", last = {};
  function kind(a) {
    var h = a.getAttribute("href") || "";
    if (/^tel:/i.test(h)) return "call";
    if (!/^https?:\/\//i.test(h) || a.hostname === location.hostname) return null;
    if (/(^|\.)(taquizasdfw|bringyourcatererdfw|rentasdfw|pulgafinder)\.com$/i.test(a.hostname)) return null;
    if (/google\.[a-z.]+\/maps|maps\.google\.|maps\.apple\.com/i.test(a.href)) return "directions";
    if (/^(view source|ver fuente)/i.test((a.textContent || "").trim())) return "source";
    return "website";
  }
  function log(e) {
    if (e.type === "auxclick" && e.button !== 1) return;
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a) return;
    var b = kind(a);
    if (!b) return;
    var now = Date.now();
    if (last[b] && now - last[b] < 2000) return;
    last[b] = now;
    try {
      fetch(ENDPOINT, { method: "POST", keepalive: true, headers: { "Content-Type": "application/json", "apikey": KEY, "Prefer": "return=minimal" }, body: JSON.stringify({ site: SITE, listing: listing, button: b, language: lang }) }).catch(function () {});
    } catch (err) {}
  }
  document.addEventListener("click", log, true);
  document.addEventListener("auxclick", log, true);
})();
