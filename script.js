const $ = (s) => document.querySelector(s);
const vide = { taux: 11.88, jourRecap: 26, brut: "", net: "", type: [], ajouts: {}, points: {} };
let data = { ...vide, ...JSON.parse(localStorage.getItem("pointeo")) };
let choisi = new Date();
let modif = null; // horaire en cours de modification

// Outils : dates, durées, euros
const cle = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const heures = (m) => Math.floor(m / 60) + "h" + String(m % 60).padStart(2, "0");
const euros = (n) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const propre = (t) => String(t || "").replace(/[&<>"]/g, (c) => "&#" + c.charCodeAt(0) + ";");
const enMinutes = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
// Si la fin est avant le début, on a passé minuit
const duree = (h) => ((enMinutes(h.f) - enMinutes(h.d) + 1440) % 1440) - Number(h.p);
const sauver = () => localStorage.setItem("pointeo", JSON.stringify(data));

// Les horaires d'un jour : semaine habituelle + ajouts
function horairesDu(date) {
  const jour = (date.getDay() + 6) % 7; // lundi = 0
  return [...data.type.filter((h) => h.j === jour), ...(data.ajouts[cle(date)] || [])]
    .sort((a, b) => a.d.localeCompare(b.d));
}

// Tous les horaires d'un jour avec leur pointage
function lignes(date) {
  const k = cle(date);
  const liste = horairesDu(date).map((h) => {
    const p = data.points[k + "|" + h.id];
    return { h, id: h.id, s: p ? p.s : "", m: p ? p.m : duree(h), t: p ? p.t : data.taux, l: p ? p.l : h.l };
  });
  // On garde les anciens pointages même si la semaine habituelle change
  for (const [c, p] of Object.entries(data.points)) {
    const [jour, id] = c.split("|");
    if (jour === k && !liste.some((x) => x.id === id)) liste.push({ id, ...p });
  }
  return liste;
}

// Additionne les horaires entre deux dates
function bilan(debut, fin) {
  const b = { gagne: 0, moins: 0, prevu: 0, minutes: 0, lieux: {} };
  for (let d = new Date(debut); d <= fin; d.setDate(d.getDate() + 1)) {
    for (const x of lignes(d)) {
      const prix = (x.m / 60) * x.t;
      if (x.s === "P" || x.s === "C") {
        b.gagne += prix;
        b.minutes += x.m;
        b.lieux[x.l] = (b.lieux[x.l] || 0) + x.m;
      } else if (x.s === "A") b.moins += prix;
      else b.prevu += prix;
    }
  }
  return b;
}

function texteBilan(b) {
  const net = data.brut > 0 && data.net > 0 ? euros((b.gagne * data.net) / data.brut) : "à calculer (voir Réglages)";
  const lieux = Object.entries(b.lieux).map(([l, m]) => `<div>${propre(l)} : ${heures(m)}</div>`).join("");
  return `<strong>${euros(b.gagne)} brut</strong>${heures(b.minutes)} travaillées<br>Net estimé : ${net}<br>En moins : ${euros(b.moins)}<br>Encore prévu : ${euros(b.prevu)}${lieux}`;
}

function afficherCalendrier(an, mois) {
  const cal = $("#calendrier");
  cal.innerHTML = ["L", "M", "M", "J", "V", "S", "D", "Total"].map((t) => `<b>${t}</b>`).join("");
  const d = new Date(an, mois, 1);
  d.setDate(1 - ((d.getDay() + 6) % 7)); // lundi de la première semaine
  do {
    let semaine = 0;
    for (let i = 0; i < 7; i++) {
      const jour = new Date(d);
      const liste = lignes(jour);
      const total = liste.filter((x) => x.s !== "A").reduce((s, x) => s + x.m, 0);
      semaine += total;
      const bouton = document.createElement("button");
      const etats = liste.map((x) => x.s);
      const couleur = etats.includes("A") ? "A" : etats.includes("C") ? "C" : etats.length && etats.every((s) => s === "P") ? "P" : "";
      bouton.className = couleur + (cle(jour) === cle(choisi) ? " choisi" : "");
      bouton.innerHTML = `<b>${jour.getDate()}</b>${total ? heures(total) : ""}`;
      if (jour.getMonth() !== mois) bouton.style.opacity = 0.35;
      bouton.onclick = () => { choisi = jour; modif = null; afficher(); };
      cal.append(bouton);
      d.setDate(d.getDate() + 1);
    }
    cal.insertAdjacentHTML("beforeend", `<span class="total">${heures(semaine)}</span>`);
  } while (d.getMonth() === mois);
}

function afficherJour() {
  $("#titreJour").textContent = choisi.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  const zone = $("#horaires");
  zone.innerHTML = "";
  for (const x of lignes(choisi)) {
    const carte = document.createElement("div");
    carte.className = "carte";
    carte.innerHTML = `<b>${x.h ? x.h.d + " à " + x.h.f : "Ancien horaire"}</b> ${propre(x.l)} (${heures(x.m)}) ${propre(x.h && x.h.n)}<div class="choix"></div>`;
    const choix = carte.querySelector(".choix");
    const bouton = (texte, classe, action) => {
      const b = document.createElement("button");
      b.textContent = texte;
      b.className = classe;
      b.onclick = () => { action(); sauver(); afficher(); };
      choix.append(b);
    };
    const k = cle(choisi) + "|" + x.id;
    for (const [s, nom] of [["P", "Présent"], ["A", "Absent"], ["C", "Absence payée"]]) {
      bouton(nom, x.s === s ? "actif " + s : s, () => {
        if (x.s === s) delete data.points[k];
        else data.points[k] = { s, m: x.m, t: x.t, l: x.l };
      });
    }
    if (x.h) bouton("Modifier", "", () => {
      modif = x.h;
      const f = $("#formulaire");
      for (const n of ["d", "f", "p", "l", "n"]) f.elements[n].value = x.h[n] || "";
    });
    bouton("Effacer", "", () => {
      const hebdo = x.h && x.h.j !== undefined;
      if (!confirm(hebdo ? "Retirer cet horaire de TOUTES les semaines ? Les jours déjà pointés restent." : "Effacer cet horaire ?")) return;
      if (hebdo) data.type = data.type.filter((h) => h.id !== x.id);
      else {
        data.ajouts[cle(choisi)] = (data.ajouts[cle(choisi)] || []).filter((h) => h.id !== x.id);
        delete data.points[k];
      }
    });
    zone.append(carte);
  }
  const f = $("#formulaire");
  $("#titreForm").textContent = modif ? "Modifier l’horaire" : "Ajouter un horaire";
  f.elements.hebdo.parentElement.hidden = !!modif;
}

function afficher() {
  // Propose les lieux déjà enregistrés dans le téléphone
  const tous = [...data.type, ...Object.values(data.ajouts).flat()];
  const noms = [...new Set(tous.map((h) => h.l))];
  $("#lieux").innerHTML = noms.map((n) => `<option value="${propre(n)}">`).join("");
  const an = choisi.getFullYear(), mois = choisi.getMonth();
  $("#mois").textContent = choisi.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  $("#resume").innerHTML = texteBilan(bilan(new Date(an, mois, 1), new Date(an, mois + 1, 0)));
  afficherCalendrier(an, mois);
  afficherJour();
  // Période : du lendemain du jour choisi (mois d'avant) au jour choisi
  const finDe = (m) => new Date(an, m, Math.min(data.jourRecap, new Date(an, m + 1, 0).getDate()));
  const debut = finDe(mois - 1);
  debut.setDate(debut.getDate() + 1);
  const fin = finDe(mois);
  $("#recap").innerHTML = `<p>Du ${debut.toLocaleDateString("fr-FR")} au ${fin.toLocaleDateString("fr-FR")}</p>${texteBilan(bilan(debut, fin))}`;
  for (const n of ["jourRecap", "taux", "brut", "net"]) $("#" + n).value = data[n];
}

$("#formulaire").onsubmit = (e) => {
  e.preventDefault();
  const f = e.target;
  const h = { id: modif ? modif.id : "h" + Date.now() };
  for (const n of ["d", "f", "p", "l", "n"]) h[n] = f.elements[n].value;
  if (h.d === h.f || !(duree(h) > 0)) return alert("Vérifiez le début, la fin et la pause.");
  const chevauche = horairesDu(choisi).some((x) => x.id !== h.id && h.d < x.f && x.d < h.f);
  if (chevauche && !confirm("Cet horaire en chevauche un autre. Enregistrer quand même ?")) return;
  if (modif) {
    Object.assign(modif, h);
    const p = data.points[cle(choisi) + "|" + h.id];
    if (p) Object.assign(p, { m: duree(h), l: h.l });
  } else if (f.elements.hebdo.checked) {
    data.type.push({ ...h, j: (choisi.getDay() + 6) % 7 });
  } else {
    (data.ajouts[cle(choisi)] ||= []).push(h);
    // Un horaire ajouté à la main (ex. mercredi) compte tout de suite
    data.points[cle(choisi) + "|" + h.id] = { s: "P", m: duree(h), t: data.taux, l: h.l };
  }
  modif = null;
  f.reset();
  sauver();
  afficher();
};

for (const n of ["jourRecap", "taux", "brut", "net"]) {
  $("#" + n).onchange = (e) => { data[n] = Number(e.target.value) || vide[n]; sauver(); afficher(); };
}
const changerMois = (pas) => { choisi = new Date(choisi.getFullYear(), choisi.getMonth() + pas, 1); modif = null; afficher(); };
$("#avant").onclick = () => changerMois(-1);
$("#apres").onclick = () => changerMois(1);

$("#exporter").onclick = () => {
  const lien = document.createElement("a");
  lien.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
  lien.download = "bluetime-" + cle(new Date()) + ".json";
  lien.click();
};
$("#importer").onchange = async (e) => {
  try {
    const copie = JSON.parse(await e.target.files[0].text());
    if (!Array.isArray(copie.type) || !copie.ajouts || !copie.points) throw new Error();
    if (confirm("Remplacer les données actuelles par cette copie ?")) {
      data = { ...vide, ...copie };
      sauver();
      afficher();
    }
  } catch {
    alert("Ce fichier n’est pas une copie BlueTime.");
  }
  e.target.value = "";
};

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js");
afficher();