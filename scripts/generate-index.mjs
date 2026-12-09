import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}

const PAGE = 1000;
const INLINE_LIMIT = 2000;
const PART_SIZE = 1000;
const SELECT = [
  "id", "title", "author", "style", "provider", "model", "pawn_type",
  "race", "gender", "state", "is_original", "note", "thumb_path",
  "preview_path", "stat_likes", "stat_downloads", "stat_uses", "created_at"
].join(",");

async function fetchPage(offset) {
  const url = `${SUPABASE_URL}/rest/v1/portraits?select=${SELECT}` +
    `&is_active=eq.true&order=created_at.desc&limit=${PAGE}&offset=${offset}`;
  const res = await fetch(url, {
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, Accept: "application/json" }
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

async function fetchAll() {
  const rows = [];
  for (let offset = 0; ; offset += PAGE) {
    const batch = await fetchPage(offset);
    rows.push(...batch);
    if (batch.length < PAGE) break;
    if (rows.length > 50000) throw new Error("Row count is unexpectedly large, aborting.");
  }
  return rows;
}

function toEntry(r) {
  return {
    i: r.id,
    t: r.title || "",
    a: r.author || "",
    s: r.style || "",
    p: r.provider || "",
    m: r.model || "",
    pt: r.pawn_type ?? 0,
    r: r.race || "",
    g: r.gender || "",
    st: r.state ?? 0,
    o: r.is_original ? 1 : 0,
    n: r.note || "",
    th: r.thumb_path || "",
    pv: r.preview_path || "",
    l: r.stat_likes ?? 0,
    d: r.stat_downloads ?? 0,
    u: r.stat_uses ?? 0,
    c: r.created_at
  };
}

async function readJson(file) {
  try {
    return JSON.parse(await fs.readFile(file, "utf8"));
  } catch {
    return null;
  }
}

async function writeJson(file, data) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(data, null, 2) + "\n", "utf8");
}

async function syncParts(keepNames) {
  const dir = path.join(ROOT, "index");
  let existing = [];
  try {
    existing = await fs.readdir(dir);
  } catch {
    await fs.mkdir(dir, { recursive: true });
    return;
  }
  for (const name of existing) {
    if (/^part-\d+\.json$/.test(name) && !keepNames.includes(name)) {
      await fs.unlink(path.join(dir, name));
    }
  }
}

async function main() {
  const rows = await fetchAll();
  const entries = rows.map(toEntry);
  const indexPath = path.join(ROOT, "index.json");
  const previous = await readJson(indexPath);

  if (entries.length <= INLINE_LIMIT) {
    await syncParts([]);
    if (previous && JSON.stringify(previous.entries) === JSON.stringify(entries) &&
        (previous.parts || []).length === 0) {
      console.log(`Index unchanged (${entries.length} entries).`);
      return;
    }
    await writeJson(indexPath, {
      v: 1,
      generated_at: new Date().toISOString(),
      count: entries.length,
      parts: [],
      entries
    });
    console.log(`Index updated inline with ${entries.length} entries.`);
    return;
  }

  const parts = [];
  for (let i = 0; i < entries.length; i += PART_SIZE) {
    const name = `part-${String(parts.length).padStart(3, "0")}.json`;
    parts.push(name);
    const slice = entries.slice(i, i + PART_SIZE);
    const file = path.join(ROOT, "index", name);
    const old = await readJson(file);
    if (!old || JSON.stringify(old) !== JSON.stringify(slice)) {
      await writeJson(file, slice);
    }
  }
  await syncParts(parts);

  const partsChanged = !previous || JSON.stringify(previous.parts || []) !== JSON.stringify(parts);
  if (partsChanged) {
    await writeJson(indexPath, {
      v: 1,
      generated_at: new Date().toISOString(),
      count: entries.length,
      parts,
      entries: []
    });
    console.log(`Index sharded into ${parts.length} parts (${entries.length} entries).`);
  } else {
    console.log(`Shards unchanged (${entries.length} entries).`);
  }
}

main().catch(err => {
  console.error(err.message || err);
  process.exit(1);
});
