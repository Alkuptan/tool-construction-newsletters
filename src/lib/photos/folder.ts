// Reading the photographer's folder straight off the laptop (Chrome / Edge),
// ported from Extra Works Hub `photo-folder.ts`: the folder is chosen ONCE
// and remembered (a folder handle kept in IndexedDB), so the next visit only
// needs "Open it again" when the browser asks. Only photo files are listed,
// with a cap: the quarter's folder, never a whole drive. Browser only.

export interface FsDirectoryHandle {
  kind: "directory";
  name: string;
  values(): AsyncIterableIterator<FsDirectoryHandle | FsFileHandle>;
  queryPermission?(options: { mode: "read" }): Promise<PermissionState>;
  requestPermission?(options: { mode: "read" }): Promise<PermissionState>;
}

export interface FsFileHandle {
  kind: "file";
  name: string;
  getFile(): Promise<File>;
}

interface PickerWindow {
  showDirectoryPicker?: (options?: { mode?: "read" }) => Promise<FsDirectoryHandle>;
}

/** Photos read at most: the quarter's folder is a few hundred to a few thousand. */
export const MAX_PHOTOS = 5000;
/** How deep to look: quarter / project / unit / sub-folder, with room to spare. */
const MAX_DEPTH = 8;
const PHOTO = /\.(jpe?g|png|webp)$/i;

export function folderBrowsingSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof (window as PickerWindow).showDirectoryPicker === "function"
  );
}

const DB_NAME = "newsletter-photo-folder";
const STORE = "handles";
const KEY = "photos";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Remember the folder for next time; false when this browser will not keep it. */
export async function rememberFolder(handle: FsDirectoryHandle): Promise<boolean> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(handle, KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return true;
  } catch {
    return false;
  }
}

export async function recallFolder(): Promise<FsDirectoryHandle | null> {
  if (!folderBrowsingSupported()) return null;
  try {
    const db = await openDb();
    const handle = await new Promise<FsDirectoryHandle | null>((resolve, reject) => {
      const request = db.transaction(STORE, "readonly").objectStore(STORE).get(KEY);
      request.onsuccess = () => resolve((request.result as FsDirectoryHandle) ?? null);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return handle;
  } catch {
    return null;
  }
}

/** Ask for the folder; null when the person cancels. */
export async function chooseFolder(): Promise<FsDirectoryHandle | null> {
  const picker = (window as PickerWindow).showDirectoryPicker;
  if (!picker) return null;
  try {
    return await picker({ mode: "read" });
  } catch {
    return null;
  }
}

/** Permission lapses when the browser restarts: "prompt" then needs one click. */
export async function folderPermission(handle: FsDirectoryHandle): Promise<PermissionState> {
  if (!handle.queryPermission) return "granted";
  try {
    return await handle.queryPermission({ mode: "read" });
  } catch {
    return "denied";
  }
}

export async function requestFolderPermission(handle: FsDirectoryHandle): Promise<boolean> {
  if (!handle.requestPermission) return true;
  try {
    return (await handle.requestPermission({ mode: "read" })) === "granted";
  } catch {
    return false;
  }
}

/**
 * Every photo under the folder, as `{ path, file }` with the path starting at
 * the folder's own name (like a folder chosen the usual way). Stops at
 * `MAX_PHOTOS` (`truncated`). Files are not read here: a `File` from a handle
 * is read only when a thumbnail or the upload needs it.
 */
export async function readPhotoTree(
  root: FsDirectoryHandle,
  onProgress?: (count: number) => void,
): Promise<{ files: { path: string; file: File }[]; truncated: boolean }> {
  const files: { path: string; file: File }[] = [];
  let truncated = false;
  async function walk(dir: FsDirectoryHandle, trail: string, depth: number): Promise<void> {
    const subdirs: FsDirectoryHandle[] = [];
    for await (const entry of dir.values()) {
      if (truncated) return;
      if (entry.name.startsWith(".")) continue;
      if (entry.kind === "directory") {
        subdirs.push(entry);
        continue;
      }
      if (!PHOTO.test(entry.name)) continue;
      if (files.length >= MAX_PHOTOS) {
        truncated = true;
        return;
      }
      files.push({ path: `${trail}/${entry.name}`, file: await entry.getFile() });
      if (files.length % 50 === 0) onProgress?.(files.length);
    }
    if (depth >= MAX_DEPTH) return;
    for (const sub of subdirs) {
      if (truncated) return;
      await walk(sub, `${trail}/${sub.name}`, depth + 1);
    }
  }
  await walk(root, root.name, 1);
  return { files, truncated };
}
