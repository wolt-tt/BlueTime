const $ = (s) => document.querySelector(s);
const vide = { taux: 11.88, jourRecap: 26, brut: "", net: "", type: [], ajouts: {}, points: {}, vacances: [] };
let data = { ...vide, ...JSON.parse(localStorage.getItem("pointeo")) };
const page = document.body.dataset.page;
// Le jour choisi est retenu quand on change de page
const retenu = page !== "accueil" && sessionStorage.getItem("jour");
let choisi = retenu ? new Date(retenu + "T00:00") : new Date();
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
  const v = data.vacances.find((v) => k >= v.debut && k <= v.fin);
  const liste = horairesDu(date).map((h) => {
    const p = data.points[k + "|" + h.id];
    // Vacances : payées = comptées, non payées = rien à gagner ni à déduire
    let s = p ? p.s : "";
    if (!p && v) s = !v.payees ? "N" : k <= cle(new Date()) ? "C" : "";
    return { h, id: h.id, vac: !p && v ? (v.payees ? "Vacances payées" : "Vacances non payées") : "", s, m: p ? p.m : duree(h), t: p ? p.t : data.taux, l: p ? p.l : h.l };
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
      else if (x.s !== "N") b.prevu += prix;
    }
  }
  return b;
}

function texteBilan(b) {
  const net = data.brut > 0 && data.net > 0 ? euros(((b.gagne + b.prevu) * data.net) / data.brut) : "à calculer (voir Réglages)";
  const lieux = Object.entries(b.lieux).map(([l, m]) => `<div>${propre(l)} : ${heures(m)}</div>`).join("");
  return `Paie prévue (brut)<strong>${euros(b.gagne + b.prevu)}</strong>Déjà gagné : ${euros(b.gagne)} (${heures(b.minutes)})<br>Déduit (absences) : − ${euros(b.moins)}<br>Net estimé : ${net}${lieux}`;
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
      const total = liste.filter((x) => x.s !== "A" && x.s !== "N").reduce((s, x) => s + x.m, 0);
      semaine += total;
      const bouton = document.createElement("button");
      bouton.className = cle(jour) === cle(choisi) ? "choisi" : "";
      // Une petite étiquette de couleur par horaire de la journée
      const etiquettes = liste.map((x) => `<span class="h ${x.s}">${heures(x.m)}</span>`).join("");
      bouton.innerHTML = `<b>${jour.getDate()}</b>${etiquettes}`;
      if (jour.getMonth() !== mois) bouton.style.opacity = 0.35;
      bouton.onclick = () => { sessionStorage.setItem("jour", cle(jour)); location.href = "jour.html"; };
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
    carte.innerHTML = `<b>${x.h ? x.h.d + " à " + x.h.f : "Ancien horaire"}</b> ${propre(x.l)} (${heures(x.m)}) ${propre(x.h && x.h.n)} <em>${x.vac}</em><div class="choix"></div>`;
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

// Horaires des 7 derniers jours qui attendent Présent ou Absent
function aPointer() {
  const maintenant = new Date();
  const heure = maintenant.toTimeString().slice(0, 5);
  const oublis = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate() - i);
    for (const x of lignes(d)) if (!x.s && !x.vac && x.h && (i > 0 || x.h.f <= heure)) oublis.push(cle(d));
  }
  return oublis;
}

// Fichier de rappels pour le calendrier du téléphone
function fichierRappels() {
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//BlueTime//FR"];
  const ajouter = (uid, date, heure, regle, titre) => {
    const debut = cle(date).replaceAll("-", "") + "T" + heure.replace(":", "") + "00";
    L.push("BEGIN:VEVENT", "UID:" + uid + "@bluetime", "DTSTAMP:" + debut, "DTSTART:" + debut, "DURATION:PT5M", "RRULE:" + regle, "SUMMARY:" + titre,
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + titre, "TRIGGER:PT0M", "END:VALARM", "END:VEVENT");
  };
  const auj = new Date();
  for (const h of data.type) {
    const d = new Date(auj);
    d.setDate(d.getDate() + ((h.j - ((d.getDay() + 6) % 7) + 7) % 7));
    ajouter(h.id, d, h.f, "FREQ=WEEKLY", "BlueTime : pointez votre horaire");
  }
  // Si le mois est trop court, le rappel tombe son dernier jour
  const n = Math.min(Math.max(data.jourRecap, 1), 31);
  const jours = n > 28 ? Array.from({ length: n - 27 }, (_, i) => 28 + i).join(",") + ";BYSETPOS=-1" : n;
  const premier = new Date(auj.getFullYear(), auj.getMonth(), Math.min(n, new Date(auj.getFullYear(), auj.getMonth() + 1, 0).getDate()));
  ajouter("recap", premier, "18:00", "FREQ=MONTHLY;BYMONTHDAY=" + jours, "BlueTime : votre récapitulatif est prêt");
  L.push("END:VCALENDAR");
  return L.join("\r\n");
}

// Chaque page n'affiche que ce qu'elle contient
function afficher() {
  const an = choisi.getFullYear(), mois = choisi.getMonth();
  sessionStorage.setItem("jour", cle(choisi));
  if ($("#mois")) $("#mois").textContent = choisi.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  if ($("#resume")) $("#resume").innerHTML = texteBilan(bilan(new Date(an, mois, 1), new Date(an, mois + 1, 0)));
  if ($("#calendrier")) afficherCalendrier(an, mois);
  if ($("#rappel")) {
    const oublis = aPointer();
    $("#rappel").hidden = !oublis.length;
    $("#rappel").textContent = `⏰ ${oublis.length} horaire(s) à pointer`;
    $("#rappel").onclick = () => { sessionStorage.setItem("jour", oublis[0]); location.href = "jour.html"; };
  }
  if ($("#listeVacances")) {
    $("#listeVacances").innerHTML = "";
    for (const v of data.vacances) {
      const b = document.createElement("button");
      b.textContent = `${v.debut.split("-").reverse().join("/")} au ${v.fin.split("-").reverse().join("/")}, ${v.payees ? "payées" : "non payées"} ✕`;
      b.onclick = () => {
        if (!confirm("Effacer ces vacances ?")) return;
        data.vacances = data.vacances.filter((x) => x !== v);
        sauver();
        afficher();
      };
      $("#listeVacances").append(b);
    }
  }
  if ($("#horaires")) {
    afficherJour();
    // Propose les lieux déjà enregistrés
    const tous = [...data.type, ...Object.values(data.ajouts).flat()];
    const noms = [...new Set(tous.map((h) => h.l))];
    $("#lieux").innerHTML = noms.map((n) => `<option value="${propre(n)}">`).join("");
  }
  if ($("#recap")) {
    // Période : du lendemain du jour choisi (mois d'avant) au jour choisi
    const finDe = (m) => new Date(an, m, Math.min(data.jourRecap, new Date(an, m + 1, 0).getDate()));
    const debut = finDe(mois - 1);
    debut.setDate(debut.getDate() + 1);
    const fin = finDe(mois);
    $("#recap").innerHTML = `<p>Du ${debut.toLocaleDateString("fr-FR")} au ${fin.toLocaleDateString("fr-FR")}</p><div class="salaire">${texteBilan(bilan(debut, fin))}</div>`;
  }
  for (const n of ["jourRecap", "taux", "brut", "net"]) if ($("#" + n)) $("#" + n).value = data[n];
}

if ($("#formulaire")) $("#formulaire").onsubmit = (e) => {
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
  if ($("#" + n)) $("#" + n).onchange = (e) => { data[n] = Number(e.target.value) || vide[n]; sauver(); afficher(); };
}
// Les flèches changent de jour sur la page Jour, sinon de mois
const avancer = (pas) => {
  const a = choisi.getFullYear(), m = choisi.getMonth(), j = choisi.getDate();
  choisi = page === "jour" ? new Date(a, m, j + pas) : new Date(a, m + pas, 1);
  modif = null;
  afficher();
};
if ($("#avant")) $("#avant").onclick = () => avancer(-1);
if ($("#apres")) $("#apres").onclick = () => avancer(1);

if ($("#exporter")) $("#exporter").onclick = () => {
  const lien = document.createElement("a");
  lien.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
  lien.download = "bluetime-" + cle(new Date()) + ".json";
  lien.click();
};
if ($("#importer")) $("#importer").onchange = async (e) => {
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

if ($("#vacances")) $("#vacances").onsubmit = (e) => {
  e.preventDefault();
  const f = e.target;
  const [debut, fin] = [f.elements.debut.value, f.elements.fin.value];
  if (fin < debut) return alert("La date de fin est avant le début.");
  data.vacances.push({ debut, fin, payees: f.elements.payees.value === "oui" });
  f.reset();
  sauver();
  afficher();
};
if ($("#rappels")) $("#rappels").onclick = () => {
  const lien = document.createElement("a");
  lien.href = URL.createObjectURL(new Blob([fichierRappels()], { type: "text/calendar" }));
  lien.download = "rappels-bluetime.ics";
  lien.click();
};

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js");
afficher();
