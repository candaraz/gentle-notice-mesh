const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const r = await fetch("./rules.json").then(x => x.json());
document.getElementById("rules").innerHTML =
  "<div class='card'><strong>Official channel</strong><br>" + esc(r.officialChannel) + "</div>" +
  "<div class='card'><strong>Documents commonly asked for</strong><ul>" +
  r.documents.map(d => "<li>" + esc(d.label) + "</li>").join("") + "</ul></div>" +
  "<div class='card'><strong>Steps</strong><ol>" +
  r.steps.map(s => "<li>" + esc(s.label) + "</li>").join("") + "</ol></div>";
