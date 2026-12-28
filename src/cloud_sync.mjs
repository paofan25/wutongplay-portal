import fs from "node:fs";
import path from "node:path";

const SUPABASE_URL = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
const SUPABASE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
const DATA_BUCKET = (process.env.SUPABASE_DATA_BUCKET || "wutong-data").trim();
const MEDIA_BUCKET = (process.env.SUPABASE_MEDIA_BUCKET || "wutong-media").trim();

let lastSyncAt = null;
let syncCount = 0;
let lastError = null;
let activeSyncPromise = null;
let pendingSync = false;
let debounceTimer = null;

export function isCloudEnabled() {
  return Boolean(SUPABASE_URL && SUPABASE_KEY);
}

export function isCloudMediaUrl(url) {
  return Boolean(
    isCloudEnabled() &&
    typeof url === "string" &&
    url.startsWith(`${SUPABASE_URL}/storage/v1/object/public/${MEDIA_BUCKET}/`)
  );
}

export function getCloudStatus() {
  return {
    mode: isCloudEnabled() ? "supabase" : "local",
    lastSyncAt,
    syncCount,
    lastError,
  };
}

function authHeaders(extra = {}) {
  return {
    Authorization: `Bearer ${SUPABASE_KEY}`,
    apikey: SUPABASE_KEY,
    ...extra,
  };
}

export async function ensureBuckets() {
  if (!isCloudEnabled()) return;
  for (const [id, isPublic] of [[DATA_BUCKET, false], [MEDIA_BUCKET, true]]) {
    try {
      const res = await fetch(`${SUPABASE_URL}/storage/v1/bucket`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ id, name: id, public: isPublic }),
      });
      if (!res.ok && res.status !== 409) {
        const txt = await res.text().catch(() => "");
        if (!txt.toLowerCase().includes("already exists")) {
          console.warn(`[CLOUD] ensureBucket(${id}) HTTP ${res.status}: ${txt}`);
        }
      }
    } catch (err) {
      console.warn(`[CLOUD] ensureBucket(${id}) failed:`, err.message);
    }
  }
}

export async function restoreDatabaseFromCloud(dbPath) {
  if (!isCloudEnabled()) return { restored: false, reason: "local" };
  await ensureBuckets();
  try {
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${DATA_BUCKET}/portal.db`, {
      method: "GET",
      headers: authHeaders(),
    });
    if (res.status === 404 || res.status === 400) {
      console.log("[CLOUD] No remote portal.db yet; will initialize fresh DB and upload.");
      return { restored: false, reason: "not_found" };
    }
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      lastError = `restore HTTP ${res.status}: ${txt}`;
      console.warn(`[CLOUD] ${lastError}`);
      return { restored: false, reason: "http_error" };
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 4096 || buf.subarray(0, 16).toString("utf-8") !== "SQLite format 3\0") {
      console.warn(`[CLOUD] Remote portal.db invalid (${buf.length} bytes), skipping restore.`);
      return { restored: false, reason: "invalid_sqlite" };
    }
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    for (const suffix of ["-wal", "-shm"]) {
      const p = `${dbPath}${suffix}`;
      if (fs.existsSync(p)) fs.rmSync(p, { force: true });
    }
    const tmp = `${dbPath}.tmp`;
    fs.writeFileSync(tmp, buf);
    fs.renameSync(tmp, dbPath);
    console.log(`[CLOUD] Restored portal.db (${buf.length} bytes) from Supabase.`);
    return { restored: true, bytes: buf.length };
  } catch (err) {
    lastError = err.message;
    console.warn("[CLOUD] restoreDatabaseFromCloud error:", err.message);
    return { restored: false, reason: "network_error" };
  }
}

async function runSingleSync(db, dbPath) {
  try {
    db.exec("PRAGMA wal_checkpoint(TRUNCATE);");
    const buf = fs.readFileSync(dbPath);
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${DATA_BUCKET}/portal.db`, {
      method: "POST",
      headers: authHeaders({
        "Content-Type": "application/octet-stream",
        "x-upsert": "true",
      }),
      body: buf,
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      lastError = `sync HTTP ${res.status}: ${txt}`;
      console.warn(`[CLOUD] ${lastError}`);
      return false;
    }
    lastSyncAt = new Date().toISOString();
    syncCount += 1;
    lastError = null;
    return true;
  } catch (err) {
    lastError = err.message;
    console.warn("[CLOUD] syncDatabaseToCloud error:", err.message);
    return false;
  }
}

export async function syncDatabaseToCloud(db, dbPath) {
  if (!isCloudEnabled()) return false;
  if (activeSyncPromise) {
    pendingSync = true;
    return activeSyncPromise;
  }
  activeSyncPromise = (async () => {
    let ok = await runSingleSync(db, dbPath);
    while (pendingSync) {
      pendingSync = false;
      ok = await runSingleSync(db, dbPath);
    }
    return ok;
  })();
  try {
    return await activeSyncPromise;
  } finally {
    activeSyncPromise = null;
  }
}

export function scheduleCloudSync(db, dbPath, delayMs = 15000) {
  if (!isCloudEnabled()) return;
  if (debounceTimer) return;
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    syncDatabaseToCloud(db, dbPath).catch(() => {});
  }, delayMs);
}

export async function uploadMediaToCloud(filename, buffer, contentType) {
  const postOnce = () =>
    fetch(`${SUPABASE_URL}/storage/v1/object/${MEDIA_BUCKET}/${filename}`, {
      method: "POST",
      headers: authHeaders({
        "Content-Type": contentType,
        "x-upsert": "true",
      }),
      body: buffer,
    });
  let res = await postOnce();
  if (!res.ok && (res.status === 400 || res.status === 404)) {
    await ensureBuckets();
    res = await postOnce();
  }
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`云存储上传失败 (HTTP ${res.status}): ${txt}`);
  }
  return `${SUPABASE_URL}/storage/v1/object/public/${MEDIA_BUCKET}/${filename}`;
}
