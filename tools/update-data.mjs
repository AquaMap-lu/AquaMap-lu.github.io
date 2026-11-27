// Aqua Map – holt einmal am Tag alle Wasserstellen und Ortsnamen in Luxemburg aus OpenStreetMap
// und speichert sie als data/water.json. Läuft als GitHub Action (.github/workflows/update-data.yml).
// Die Abfrage muss mit QUERY in js/core.js übereinstimmen.
import { writeFile, readFile } from "node:fs/promises";

const SERVERS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter"
];
const QUERY = `[out:json][timeout:90];
area["ISO3166-1"="LU"][admin_level=2]->.lu;
(
  nwr["amenity"="drinking_water"](area.lu);
  nwr["man_made"="drinking_fountain"](area.lu);
  nwr["amenity"="water_point"](area.lu);
  nwr["drinking_water"~"^(yes|treated)$"](area.lu);
  nwr["drinking_water:refill"="yes"](area.lu);
  nwr["fountain"~"^(drinking|bubbler|bottle_refill)$"](area.lu);
  node["place"~"^(city|town|village|suburb|quarter)$"](area.lu);
);
out center;`;

async function fetchJson() {
  let last;
  for (const url of SERVERS) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "User-Agent": "AquaMap-data-update (GitHub Action)" },
        body: "data=" + encodeURIComponent(QUERY),
        signal: AbortSignal.timeout(120000)
      });
      if (!res.ok) throw new Error(url + ": HTTP " + res.status);
      const json = await res.json();
      if (!Array.isArray(json.elements)) throw new Error(url + ": keine Elemente");
      return json;
    } catch (e) { last = e; console.warn(String(e)); }
  }
  throw last;
}

const json = await fetchJson();
const water = json.elements.filter((e) => !(e.tags && e.tags.place)).length;
// Schutz vor kaputten Antworten: lieber die alte Datei behalten
if (water < 100) throw new Error(`Nur ${water} Wasserstellen erhalten, Datei wird nicht überschrieben.`);
let old = null;
try { old = JSON.parse(await readFile("data/water.json", "utf8")); } catch (e) { /* erste Ausführung */ }
if (old && Array.isArray(old.elements)) {
  const oldWater = old.elements.filter((e) => !(e.tags && e.tags.place)).length;
  if (water < oldWater * 0.7) throw new Error(`Starker Rückgang (${oldWater} → ${water}), Datei wird nicht überschrieben.`);
}
const slim = {
  generated: new Date().toISOString(),
  source: "© OpenStreetMap contributors, ODbL 1.0 – https://www.openstreetmap.org/copyright",
  osm3s: json.osm3s,
  elements: json.elements.map((e) => ({ type: e.type, id: e.id, lat: e.lat, lon: e.lon, center: e.center, tags: e.tags }))
};
await writeFile("data/water.json", JSON.stringify(slim));
console.log(`OK: ${water} Wasserstellen, ${slim.elements.length - water} Orte.`);
