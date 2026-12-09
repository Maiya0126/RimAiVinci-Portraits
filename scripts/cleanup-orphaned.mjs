const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const GITHUB_TOKEN = process.env.GITHUB_TOKEN || "";
const REPO = process.env.GITHUB_REPO || "Maiya0126/RimAiVinci-Portraits";
const BRANCH = process.env.GITHUB_BRANCH || "main";

if (!SUPABASE_URL || !SERVICE_KEY || !GITHUB_TOKEN) {
  console.error("Missing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY or GITHUB_TOKEN.");
  process.exit(1);
}

const MAX_PER_RUN = 20;
const GRACE_DAYS = 7;
const SAFE_PREFIX = /^(entries|thumbs|previews)\/[A-Za-z0-9._-]+$/;

function dbHeaders() {
  return {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
    "Content-Type": "application/json"
  };
}

function ghHeaders() {
  return {
    Authorization: `Bearer ${GITHUB_TOKEN}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "RimAiVinci-Cloud-Cleanup",
    "Content-Type": "application/json"
  };
}

async function fetchInactive() {
  const cutoff = new Date(Date.now() - GRACE_DAYS * 86400000).toISOString();
  const url = `${SUPABASE_URL}/rest/v1/portraits?select=id,thumb_path,preview_path` +
    `&is_active=eq.false&files_removed=eq.false&updated_at=lt.${encodeURIComponent(cutoff)}` +
    `&limit=${MAX_PER_RUN}`;
  const res = await fetch(url, { headers: dbHeaders() });
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

async function deleteFile(path) {
  const metaUrl = `https://api.github.com/repos/${REPO}/contents/${path}?ref=${BRANCH}`;
  const meta = await fetch(metaUrl, { headers: ghHeaders() });
  if (meta.status === 404) return "missing";
  if (!meta.ok) throw new Error(`GET ${path} -> ${meta.status}`);
  const info = await meta.json();

  const res = await fetch(`https://api.github.com/repos/${REPO}/contents/${path}`, {
    method: "DELETE",
    headers: ghHeaders(),
    body: JSON.stringify({
      message: `chore: remove hidden portrait file ${path}`,
      sha: info.sha,
      branch: BRANCH
    })
  });
  if (!res.ok) throw new Error(`DELETE ${path} -> ${res.status}`);
  return "deleted";
}

async function markRemoved(id) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/portraits?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { ...dbHeaders(), Prefer: "return=minimal" },
    body: JSON.stringify({ files_removed: true })
  });
  if (!res.ok) throw new Error(`mark ${id} -> ${res.status}`);
}

async function main() {
  const rows = await fetchInactive();
  if (!rows.length) {
    console.log("No hidden portraits to clean up.");
    return;
  }

  let cleaned = 0;
  for (const row of rows) {
    const files = [
      `entries/${row.id}.json`,
      `thumbs/${row.id}.jpg`,
      `previews/${row.id}.jpg`
    ];
    if (!files.every(f => SAFE_PREFIX.test(f))) {
      console.error(`Unsafe path for ${row.id}, skipping.`);
      continue;
    }
    try {
      for (const file of files) {
        const result = await deleteFile(file);
        console.log(`${file}: ${result}`);
      }
      await markRemoved(row.id);
      cleaned++;
    } catch (err) {
      console.error(`Failed to clean ${row.id}: ${err.message}`);
    }
  }
  console.log(`Cleaned ${cleaned} of ${rows.length} hidden portraits.`);
}

main().catch(err => {
  console.error(err.message || err);
  process.exit(1);
});
