// fix-31: opslaglaag voor Business Analyse-projecten.
// Twee varianten met dezelfde projectvorm:
//  - Cloud: Firestore-collectie "ba_projects" (deelbaar tussen de geautoriseerde accounts).
//  - Lokaal: één JSON-bestand per project, op een plek die de gebruiker kiest,
//    optioneel versleuteld met een wachtwoord (AES-GCM, sleutel via PBKDF2).
// Browseropslag (localStorage/IndexedDB) wordt bewust NIET gebruikt voor projectgegevens.

const BA_FORMAAT = "business-analyse-project";
const BA_VERSIE = 1;
const BA_PBKDF2_ITERATIES = 310000;
const BA_MAX_TEKST = 20000;

// Vorm van een project (zelfde voor cloud en lokaal):
// { id, naam, omschrijving, opslag: "cloud"|"lokaal", vertrouwelijk, versleuteld,
//   fase, aangemaakt, gewijzigd, eigenaar, members[],
//   aiTotaal: { vragen, inputTokens, outputTokens, kostenEur },
//   aiGebruik: [ { model, inputTokens, outputTokens, kostenUsd, kostenEur, stap, datum } ] }

function baNieuwProject({ naam, omschrijving, opslag, vertrouwelijk, versleuteld }, user) {
  const nu = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    naam: String(naam).trim().slice(0, 200),
    omschrijving: String(omschrijving || "").slice(0, BA_MAX_TEKST),
    opslag: opslag === "lokaal" ? "lokaal" : "cloud",
    vertrouwelijk: !!vertrouwelijk,
    versleuteld: opslag === "lokaal" && !!versleuteld,
    fase: "doel",
    aangemaakt: nu,
    gewijzigd: nu,
    eigenaar: user?.email || "",
    members: user?.email ? [user.email] : [],
    aiTotaal: { vragen: 0, inputTokens: 0, outputTokens: 0, kostenEur: 0 },
    aiGebruik: [],
  };
}

// Neemt alleen bekende velden over en controleert hun type. Gebruikt voor alles
// wat van buiten komt (ingelezen JSON-bestand, Firestore-document).
function baNormaliseer(p) {
  if (!p || typeof p !== "object") throw new Error("Geen geldig project.");
  const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
  const num = v => (typeof v === "number" && isFinite(v) && v >= 0 ? v : 0);
  const naam = str(p.naam, 200).trim();
  if (!naam) throw new Error("Het project heeft geen naam.");
  const gebruik = Array.isArray(p.aiGebruik) ? p.aiGebruik.slice(0, 10000).map(g => ({
    model: str(g?.model, 80),
    inputTokens: num(g?.inputTokens),
    outputTokens: num(g?.outputTokens),
    kostenUsd: num(g?.kostenUsd),
    kostenEur: num(g?.kostenEur),
    stap: str(g?.stap, 40),
    datum: str(g?.datum, 40),
  })) : [];
  const t = p.aiTotaal || {};
  return {
    id: str(p.id, 80) || crypto.randomUUID(),
    naam,
    omschrijving: str(p.omschrijving, BA_MAX_TEKST),
    opslag: p.opslag === "lokaal" ? "lokaal" : "cloud",
    vertrouwelijk: p.vertrouwelijk === true,
    versleuteld: p.versleuteld === true,
    fase: str(p.fase, 40) || "doel",
    aangemaakt: str(p.aangemaakt, 40),
    gewijzigd: str(p.gewijzigd, 40),
    eigenaar: str(p.eigenaar, 200),
    members: Array.isArray(p.members) ? p.members.filter(m => typeof m === "string").slice(0, 50) : [],
    aiTotaal: { vragen: num(t.vragen), inputTokens: num(t.inputTokens), outputTokens: num(t.outputTokens), kostenEur: num(t.kostenEur) },
    aiGebruik: gebruik,
  };
}

// ---------- Cloud (Firestore) ----------

const baCloud = {
  abonneerLijst(onData, onFout) {
    const { collection, query, orderBy, onSnapshot } = window._fbFns;
    const q = query(collection(window._fbDb, "ba_projects"), orderBy("gewijzigd", "desc"));
    return onSnapshot(q, snap => {
      const lijst = [];
      snap.docs.forEach(d => { try { lijst.push(baNormaliseer({ ...d.data(), id: d.id })); } catch (e) { console.warn("Ongeldig project overgeslagen:", d.id, e); } });
      onData(lijst);
    }, onFout);
  },

  async laadGebruik(id) {
    const { collection, getDocs, query, orderBy } = window._fbFns;
    const snap = await getDocs(query(collection(window._fbDb, "ba_projects", id, "aiGebruik"), orderBy("datum", "asc")));
    return snap.docs.map(d => d.data());
  },

  async opslaan(project) {
    const { doc, setDoc } = window._fbFns;
    const { aiGebruik, ...velden } = project;
    await setDoc(doc(window._fbDb, "ba_projects", project.id), { ...velden, opslag: "cloud", versleuteld: false });
  },

  async verwijder(id) {
    const { doc, deleteDoc, collection, getDocs } = window._fbFns;
    const snap = await getDocs(collection(window._fbDb, "ba_projects", id, "aiGebruik"));
    await Promise.all(snap.docs.map(d => deleteDoc(d.ref)));
    await deleteDoc(doc(window._fbDb, "ba_projects", id));
  },

  async logAiGebruik(id, entry) {
    const { doc, collection, addDoc, updateDoc, increment } = window._fbFns;
    await addDoc(collection(window._fbDb, "ba_projects", id, "aiGebruik"), entry);
    await updateDoc(doc(window._fbDb, "ba_projects", id), {
      "aiTotaal.vragen": increment(1),
      "aiTotaal.inputTokens": increment(entry.inputTokens),
      "aiTotaal.outputTokens": increment(entry.outputTokens),
      "aiTotaal.kostenEur": increment(entry.kostenEur),
      gewijzigd: new Date().toISOString(),
    });
  },
};

// ---------- Lokaal bestand (JSON) ----------

const baKanDirectOpslaan = typeof window.showSaveFilePicker === "function";

function baB64(bytes) {
  let s = "";
  const arr = new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) s += String.fromCharCode(arr[i]);
  return btoa(s);
}
function baUnB64(str) {
  const bin = atob(str);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}

async function baSleutel(wachtwoord, salt, iteraties) {
  const basis = await crypto.subtle.importKey("raw", new TextEncoder().encode(wachtwoord), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: iteraties, hash: "SHA-256" },
    basis, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]
  );
}

// Maakt de bestandsinhoud (tekst) van een project.
async function baSerialiseer(project, wachtwoord) {
  const inhoud = { formaat: BA_FORMAAT, versie: BA_VERSIE, opgeslagen: new Date().toISOString(), project: { ...project, opslag: "lokaal" } };
  if (!project.versleuteld) return JSON.stringify(inhoud, null, 2);
  if (!wachtwoord) throw new Error("Geen wachtwoord bekend om het bestand te versleutelen.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sleutel = await baSleutel(wachtwoord, salt, BA_PBKDF2_ITERATIES);
  const versleuteld = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, sleutel, new TextEncoder().encode(JSON.stringify(inhoud)));
  return JSON.stringify({
    formaat: BA_FORMAAT, versie: BA_VERSIE, versleuteld: true,
    kdf: { naam: "PBKDF2-SHA256", iteraties: BA_PBKDF2_ITERATIES, salt: baB64(salt) },
    iv: baB64(iv), inhoud: baB64(versleuteld),
  }, null, 2);
}

// Leest bestandsinhoud. vraagWachtwoord() wordt alleen aangeroepen bij een versleuteld bestand.
async function baDeserialiseer(tekst, vraagWachtwoord) {
  if (typeof tekst !== "string" || tekst.length > 20 * 1024 * 1024) throw new Error("Bestand is te groot of leeg.");
  let buiten;
  try { buiten = JSON.parse(tekst); } catch (e) { throw new Error("Dit is geen geldig JSON-bestand."); }
  if (!buiten || buiten.formaat !== BA_FORMAAT) throw new Error("Dit is geen Business Analyse-projectbestand.");
  if (typeof buiten.versie !== "number" || buiten.versie > BA_VERSIE) throw new Error("Dit bestand is gemaakt met een nieuwere versie van de app.");
  let binnen = buiten;
  let wachtwoord = null;
  if (buiten.versleuteld === true) {
    wachtwoord = await vraagWachtwoord();
    if (!wachtwoord) throw new Error("Geen wachtwoord ingevoerd.");
    try {
      const it = Number(buiten.kdf?.iteraties);
      if (!(it >= 100000 && it <= 5000000)) throw new Error("kdf");
      const sleutel = await baSleutel(wachtwoord, baUnB64(buiten.kdf.salt), it);
      const plat = await crypto.subtle.decrypt({ name: "AES-GCM", iv: baUnB64(buiten.iv) }, sleutel, baUnB64(buiten.inhoud));
      binnen = JSON.parse(new TextDecoder().decode(plat));
    } catch (e) {
      throw new Error("Onjuist wachtwoord, of het bestand is beschadigd.");
    }
    if (!binnen || binnen.formaat !== BA_FORMAAT) throw new Error("Het ontsleutelde bestand is geen geldig project.");
  }
  const project = baNormaliseer(binnen.project);
  project.opslag = "lokaal";
  project.versleuteld = buiten.versleuteld === true;
  return { project, wachtwoord };
}

function baBestandsnaam(project) {
  return (slugifyName(project.naam) || "project") + ".bajson.json";
}

function baDownload(tekst, naam) {
  const blob = new Blob([tekst], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = naam;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const baLokaal = {
  // Schrijft het project naar het bestand. Zonder handle vraagt Chrome/Edge waar het moet komen;
  // andere browsers downloaden het bestand. Geeft de (nieuwe) handle terug, of null bij downloaden.
  async opslaan(project, handle, wachtwoord) {
    const tekst = await baSerialiseer(project, wachtwoord);
    if (baKanDirectOpslaan) {
      let h = handle;
      if (!h) {
        h = await window.showSaveFilePicker({
          suggestedName: baBestandsnaam(project),
          types: [{ description: "Business Analyse-project", accept: { "application/json": [".json"] } }],
        });
      }
      const w = await h.createWritable();
      await w.write(tekst);
      await w.close();
      return h;
    }
    baDownload(tekst, baBestandsnaam(project));
    return null;
  },

  // Laat de gebruiker een bestand kiezen. Geeft { tekst, handle } terug.
  async kiesBestand() {
    if (typeof window.showOpenFilePicker === "function") {
      const [h] = await window.showOpenFilePicker({
        types: [{ description: "Business Analyse-project", accept: { "application/json": [".json"] } }],
        multiple: false,
      });
      const f = await h.getFile();
      return { tekst: await f.text(), handle: h };
    }
    return new Promise((resolve, reject) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = ".json,application/json";
      input.onchange = async () => {
        const f = input.files && input.files[0];
        if (!f) return reject(new Error("Geen bestand gekozen."));
        resolve({ tekst: await f.text(), handle: null });
      };
      input.click();
    });
  },
};

// Export als JSON-bestand (download), voor zowel cloud- als lokale projecten.
async function baExporteer(project, wachtwoord) {
  const tekst = await baSerialiseer({ ...project, versleuteld: !!(project.versleuteld && wachtwoord) }, wachtwoord);
  baDownload(tekst, baBestandsnaam(project));
}
