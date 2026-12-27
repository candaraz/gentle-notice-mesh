const r = await fetch("./rules.json").then(x => x.json());
document.getElementById("rules").innerHTML =
  `<div class="card"><strong>Official channel</strong><br>${r.officialChannel}</div>` +
  `<div class="card"><strong>Documents commonly asked for</strong><ul>` +
  r.documents.map(d => `<li>${d.label}</li>`).join("") + `</ul></div>` +
  `<div class="card"><strong>Steps</strong><ol>` +
  r.steps.map(s => `<li>${s.label}</li>`).join("") + `</ol>
  <small>${r.deadlineNote}</small></div>`;
