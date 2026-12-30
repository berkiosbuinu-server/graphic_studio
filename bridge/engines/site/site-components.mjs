// Composants « Site web » du moteur « site » : bannière, appel à l'action, services, chiffres clés, témoignage, tarifs, FAQ,
// WhatsApp, appel téléphonique, formulaire vers WhatsApp, réseaux sociaux, carte et pied de page.
// Le contenu vient des champs `text` et `options` du composant (une option par ligne). Tout est échappé ; seuls les liens
// http(s), mailto, tel, @page et #ancre sont acceptés. Les définitions côté Studio : studio/src/model/site-components.ts.

export const SITE_COMPONENT_IDS = new Set([
  "site.hero", "site.cta", "site.features", "site.stats", "site.testimonial", "site.pricing", "site.faq",
  "site.whatsapp", "site.call", "site.contact.whatsapp", "site.social", "site.map", "site.footer",
]);
export const isSiteComponent = (w) => Boolean(w) && SITE_COMPONENT_IDS.has(w.componentId) && (w.type === "panel" || w.type === "button");

/** Numéro international : chiffres seulement (« +243 820 586 551 » → « 243820586551 »), 6 à 15 chiffres, sinon « ». */
export function phoneDigits(raw) {
  const d = String(raw ?? "").replace(/^\s*\+/, "").replace(/\D/g, "").replace(/^00/, "");
  return d.length >= 6 && d.length <= 15 ? d : "";
}
export function whatsappUrl(number, message) {
  const n = phoneDigits(number);
  if (!n) return "";
  const text = String(message ?? "").trim().slice(0, 1000);
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

/** Coordonnées « latitude,longitude » valides, sinon null. */
export function parseCoords(raw) {
  const m = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(String(raw ?? ""));
  if (!m) return null;
  const lat = Number(m[1]); const lon = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}
export function osmEmbedUrl({ lat, lon }) {
  const d = 0.01;
  const f = (n) => n.toFixed(5);
  return `https://www.openstreetmap.org/export/embed.html?bbox=${f(lon - d)}%2C${f(lat - d)}%2C${f(lon + d)}%2C${f(lat + d)}&layer=mapnik&marker=${f(lat)}%2C${f(lon)}`;
}

/** @param h { esc, lines, safeLink, findPage, pageHref, textStyle } fournis par le moteur (évite un import circulaire). */
export function renderSiteComponent(w, ctx, h) {
  const { esc, lines } = h;
  const opts = (Array.isArray(w.options) ? w.options : []).map((o) => String(o ?? "")).filter((o) => o.trim() !== "");
  const text = String(w.text ?? "").trim();
  const style = h.textStyle(w);
  const href = (raw) => {
    const t = String(raw ?? "").trim();
    if (t.startsWith("@")) { const p = h.findPage(t, ctx); return p ? h.pageHref(p, ctx) : ""; }
    if (/^#[\w-]{1,64}$/.test(t)) return t;
    return h.safeLink(t);
  };
  const external = (u) => (/^https?:/i.test(u) ? ' target="_blank" rel="noopener noreferrer"' : "");
  const link = (label, raw, cls = "btn") => {
    const u = href(raw);
    return u && label.trim() ? `<a class="${cls}" href="${esc(u)}"${external(u)}>${esc(label.trim())}</a>` : "";
  };
  const split = (line) => line.split("|").map((x) => x.trim());
  const heading = (tag = "h2") => (text ? `<${tag} class="sc-title">${lines(text)}</${tag}>` : "");

  switch (w.componentId) {
    case "site.hero": {
      let tag = "h2"; if (!ctx.state.h1Used) { tag = "h1"; ctx.state.h1Used = true; }
      const [sub = "", btn = ""] = opts; const [label, target] = split(btn);
      return `<section class="sc sc-hero"${style}>${text ? `<${tag} class="sc-hero-title">${lines(text)}</${tag}>` : ""}${sub ? `<p class="sc-lead">${lines(sub)}</p>` : ""}${btn ? `<p>${link(label || "", target || "")}</p>` : ""}</section>`;
    }
    case "site.cta": {
      const [sub = "", btn = ""] = opts; const [label, target] = split(btn);
      return `<section class="sc sc-cta"${style}>${heading()}${sub ? `<p class="sc-lead">${lines(sub)}</p>` : ""}${btn ? `<p>${link(label || "", target || "", "btn sc-btn-light")}</p>` : ""}</section>`;
    }
    case "site.features": {
      const cards = opts.slice(0, 12).map((o) => { const [t, d = ""] = split(o); return `<li class="sc-card"><h3>${esc(t)}</h3>${d ? `<p>${esc(d)}</p>` : ""}</li>`; }).join("");
      return `<section class="sc"${style}>${heading()}<ul class="sc-grid">${cards}</ul></section>`;
    }
    case "site.stats": {
      const items = opts.slice(0, 8).map((o) => { const [v, l = ""] = split(o); return `<li><strong>${esc(v)}</strong><span>${esc(l)}</span></li>`; }).join("");
      return `<section class="sc"${style}>${heading()}<ul class="sc-stats">${items}</ul></section>`;
    }
    case "site.testimonial": {
      const [author = "", role = ""] = opts;
      return `<figure class="sc sc-quote"${style}><blockquote><p>${lines(text)}</p></blockquote>${author ? `<figcaption><strong>${esc(author)}</strong>${role ? ` — ${esc(role)}` : ""}</figcaption>` : ""}</figure>`;
    }
    case "site.pricing": {
      const plans = opts.slice(0, 6).map((o) => {
        const [name, price = "", perks = "", label = "", target = ""] = split(o);
        const list = perks.split(";").map((p) => p.trim()).filter(Boolean).map((p) => `<li>${esc(p)}</li>`).join("");
        return `<li class="sc-card sc-plan"><h3>${esc(name)}</h3><p class="sc-price">${esc(price)}</p>${list ? `<ul>${list}</ul>` : ""}${label ? `<p>${link(label, target)}</p>` : ""}</li>`;
      }).join("");
      return `<section class="sc"${style}>${heading()}<ul class="sc-grid">${plans}</ul></section>`;
    }
    case "site.faq": {
      const items = opts.slice(0, 30).map((o) => {
        const i = o.indexOf("|"); const q = (i < 0 ? o : o.slice(0, i)).trim(); const a = i < 0 ? "" : o.slice(i + 1).trim();
        return `<details><summary>${esc(q)}</summary>${a ? `<p>${lines(a)}</p>` : ""}</details>`;
      }).join("");
      return `<section class="sc sc-faq"${style}>${heading()}${items}</section>`;
    }
    case "site.whatsapp": {
      const u = whatsappUrl(opts[0], opts[1]);
      if (!u) { ctx.warn("site-whatsapp-invalid"); return ""; }
      return `<a class="btn sc-whatsapp" href="${esc(u)}" target="_blank" rel="noopener noreferrer"${style}>${esc(text || "Discuter sur WhatsApp")}</a>`;
    }
    case "site.call": {
      const n = phoneDigits(opts[0]);
      if (!n) { ctx.warn("site-call-invalid"); return ""; }
      return `<a class="btn" href="tel:+${n}"${style}>${esc(text || "Appeler")}</a>`;
    }
    case "site.contact.whatsapp": {
      const n = phoneDigits(opts[0]);
      if (!n) { ctx.warn("site-whatsapp-invalid"); return ""; }
      const label = (opts[1] || "Envoyer sur WhatsApp").trim();
      ctx.state.siteJs = true;
      return `<section class="sc"${style}>${heading()}<form class="sc-form" data-wa="${n}" action="${esc(whatsappUrl(n, ""))}" method="get" target="_blank"><label>Votre nom<input name="nom" autocomplete="name" required maxlength="80"></label><label>Votre message<textarea name="message" rows="4" required maxlength="800"></textarea></label><button class="btn" type="submit">${esc(label)}</button></form></section>`;
    }
    case "site.social": {
      const links = opts.slice(0, 10).map((o) => { const [label, target] = split(o); return link(label || "", target || "", "sc-social"); }).filter(Boolean).map((a) => `<li>${a}</li>`).join("");
      return links ? `<section class="sc"${style}>${heading("h2")}<ul class="sc-socials">${links}</ul></section>` : "";
    }
    case "site.map": {
      const c = parseCoords(opts[0]);
      if (!c) { ctx.warn("site-map-invalid"); return ""; }
      const title = (opts[1] || text || "Carte").trim();
      return `<section class="sc"${style}>${heading()}<iframe class="sc-map" title="${esc(title)}" src="${esc(osmEmbedUrl(c))}" loading="lazy" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin"></iframe><p class="sc-map-link"><a href="${esc(`https://www.openstreetmap.org/?mlat=${c.lat}&mlon=${c.lon}#map=16/${c.lat}/${c.lon}`)}" target="_blank" rel="noopener noreferrer">${esc(title)} — agrandir la carte</a></p></section>`;
    }
    case "site.footer": {
      const links = opts.slice(0, 12).map((o) => { const [label, target] = split(o); return link(label || "", target || "", "sc-footlink"); }).filter(Boolean).map((a) => `<li>${a}</li>`).join("");
      return `<footer class="sc sc-footer"${style}>${text ? `<p>${lines(text)}</p>` : ""}${links ? `<ul>${links}</ul>` : ""}</footer>`;
    }
    default: return "";
  }
}

export const SITE_COMPONENTS_JS = `/* BERKIOS GRAPHIC — Formulaire de contact vers WhatsApp (généré). */
document.querySelectorAll("form[data-wa]").forEach(function (form) {
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var n = form.getAttribute("data-wa") || "";
    var nom = (form.elements.nom && form.elements.nom.value || "").trim();
    var msg = (form.elements.message && form.elements.message.value || "").trim();
    var text = (nom ? "Bonjour, je suis " + nom + ".\\n" : "Bonjour,\\n") + msg;
    window.open("https://wa.me/" + n + "?text=" + encodeURIComponent(text), "_blank", "noopener");
  });
});
`;

export const SITE_COMPONENTS_CSS = `
.sc{margin:0;padding:24px;border-radius:12px;max-width:100%}
.sc-title{margin:0 0 16px;font-size:1.6em}
.sc-hero{text-align:center;padding:56px 24px;background:#eef4ff}
.sc-hero-title{margin:0 0 12px;font-size:2.4em;line-height:1.15}
.sc-lead{margin:0 0 18px;font-size:1.15em;opacity:.85}
.sc-cta{text-align:center;background:#1f6feb;color:#fff}
.sc-cta .sc-title,.sc-cta .sc-lead{color:inherit}
.sc-btn-light{background:#fff!important;color:#1f6feb!important}
.sc-grid{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:16px}
.sc-card{padding:18px;border:1px solid rgba(127,127,127,.3);border-radius:10px;background:rgba(127,127,127,.06)}
.sc-card,.sc-form,.sc-faq details,.sc-stats,.sc-socials,.sc-footer ul{font-size:16px;font-weight:400}
.sc-card h3{margin:0 0 8px;font-size:1.05rem;font-weight:700;overflow-wrap:anywhere}
.sc-form .btn{font-size:16px;font-weight:700}
.sc-card h3{margin:0 0 8px}.sc-card p{margin:0 0 8px}
.sc-plan ul{margin:8px 0;padding-left:18px}.sc-price{font-size:1.5em;font-weight:700}
.sc-stats{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:24px;justify-content:center;text-align:center}
.sc-stats strong{display:block;font-size:2em;color:#1f6feb}.sc-stats span{opacity:.8}
.sc-quote{margin:0;border-left:5px solid #1f6feb;background:rgba(127,127,127,.06)}
.sc-quote blockquote{margin:0 0 8px;font-size:1.2em;font-style:italic}.sc-quote figcaption{opacity:.8}
.sc-faq details{border-bottom:1px solid rgba(127,127,127,.3);padding:10px 0}
.sc-faq summary{cursor:pointer;font-weight:650}.sc-faq details p{margin:8px 0 0}
.sc-whatsapp{background:#25d366!important;color:#fff!important;border-radius:999px;display:inline-block}
.sc-form{display:grid;gap:12px;max-width:520px}
.sc-form label{display:grid;gap:4px;font-weight:600}
.sc-form input,.sc-form textarea{padding:10px;border:1px solid rgba(127,127,127,.5);border-radius:8px;font:inherit;background:transparent;color:inherit}
.sc-socials,.sc-footer ul{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:12px}
.sc-social,.sc-footlink{color:inherit;text-decoration:underline}
.sc-map{width:100%;height:320px;border:0;border-radius:10px}
.sc-map-link{margin:8px 0 0;font-size:.9em}
.sc-footer{text-align:center;background:#0f172a;color:#e2e8f0;border-radius:0}
.sc-footer p{margin:0 0 10px}.sc-footer ul{justify-content:center}
`;
