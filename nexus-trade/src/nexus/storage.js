const DB_NAME = "nexus_trade_db";
const DB_VERSION = 1;
const SESSION_STORE = "sessions";
const ACTIVE_SESSION_KEY = "active_session";

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SESSION_STORE)) {
        db.createObjectStore(SESSION_STORE, { keyPath: "id" });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Unable to open IndexedDB"));
  });
}

async function withStore(mode, runner) {
  const db = await openDb();
  try {
    const tx = db.transaction(SESSION_STORE, mode);
    const store = tx.objectStore(SESSION_STORE);
    const result = await runner(store);
    await new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error("IndexedDB transaction failed"));
      tx.onabort = () => reject(tx.error || new Error("IndexedDB transaction aborted"));
    });
    return result;
  } finally {
    db.close();
  }
}

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("IndexedDB request failed"));
  });
}

export async function saveActiveSession(payload) {
  return withStore("readwrite", async (store) => {
    const row = {
      id: ACTIVE_SESSION_KEY,
      updatedAt: Date.now(),
      payload,
    };
    await requestToPromise(store.put(row));
  });
}

export async function loadActiveSession() {
  return withStore("readonly", async (store) => {
    const row = await requestToPromise(store.get(ACTIVE_SESSION_KEY));
    return row?.payload ?? null;
  });
}

export async function clearActiveSession() {
  return withStore("readwrite", async (store) => {
    await requestToPromise(store.delete(ACTIVE_SESSION_KEY));
  });
}

function downloadTextFile(filename, text, mime = "text/plain") {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function csvEscape(value) {
  const raw = value == null ? "" : String(value);
  if (!/[",\n]/.test(raw)) return raw;
  return `"${raw.replace(/"/g, '""')}"`;
}

export function exportSessionAsJson(session, filename = "nexus-session.json") {
  const payload = JSON.stringify(session, null, 2);
  downloadTextFile(filename, payload, "application/json");
}

export function exportFillsAsCsv(fills, filename = "nexus-fills.csv") {
  const headers = ["ts", "symbol", "side", "qty", "price", "slippageBps", "fees", "orderId"];
  const lines = [headers.join(",")];
  fills.forEach((fill) => {
    lines.push(
      [
        fill.ts,
        fill.symbol,
        fill.side,
        fill.qty,
        fill.price,
        fill.slippageBps,
        fill.fees,
        fill.orderId,
      ]
        .map(csvEscape)
        .join(",")
    );
  });
  downloadTextFile(filename, lines.join("\n"), "text/csv");
}

export function exportEquityAsCsv(equity, filename = "nexus-equity.csv") {
  const lines = ["ts,value"];
  equity.forEach((point) => lines.push(`${csvEscape(point.ts)},${csvEscape(point.value)}`));
  downloadTextFile(filename, lines.join("\n"), "text/csv");
}

export function buildSessionSnapshot(input) {
  return {
    schemaVersion: 1,
    createdAt: Date.now(),
    ...input,
  };
}
