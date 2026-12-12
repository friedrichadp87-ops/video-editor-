import type { SavedProjectRecord } from '../types/editor';

const LOCAL_PROJECTS_KEY = 'videoeditor_ai_local_projects_v2';

// Preserve user's existing Firebase config for optional Cloud sync
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAC5lTrV1NTnAzDv9FbZF99cKB9UaIWj1M',
  authDomain: 'video-editor-6090a.firebaseapp.com',
  projectId: 'video-editor-6090a',
  storageBucket: 'video-editor-6090a.firebasestorage.app',
  messagingSenderId: '902315480398',
  appId: '1:902315480398:web:be837bb07b057f514bfa1f',
  measurementId: 'G-083MZMQ6ST',
};

interface FirestoreHandle {
  db: unknown;
  collection: (...args: unknown[]) => unknown;
  addDoc: (...args: unknown[]) => Promise<{ id: string }>;
  getDocs: (...args: unknown[]) => Promise<{ empty: boolean; forEach: (cb: (snap: { id: string; data: () => Record<string, unknown> }) => void) => void }>;
  doc: (...args: unknown[]) => unknown;
  setDoc: (...args: unknown[]) => Promise<void>;
  deleteDoc: (...args: unknown[]) => Promise<void>;
}

let firestoreHandle: FirestoreHandle | null = null;
let firestoreInitPromise: Promise<FirestoreHandle | null> | null = null;

export function loadLocalProjects(): SavedProjectRecord[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((p) => ({ ...p, source: 'local' as const }));
  } catch {
    return [];
  }
}

export function saveLocalProject(record: SavedProjectRecord): SavedProjectRecord {
  const list = loadLocalProjects();
  const id = record.id || `local-${Date.now()}`;
  const updated: SavedProjectRecord = { ...record, id, source: 'local', updatedAt: new Date().toISOString() };
  const idx = list.findIndex((p) => p.id === id);
  if (idx >= 0) list[idx] = updated;
  else list.unshift(updated);
  try {
    window.localStorage.setItem(LOCAL_PROJECTS_KEY, JSON.stringify(list.slice(0, 30)));
  } catch {
    // Quota fallback
  }
  return updated;
}

export function deleteLocalProject(id: string): void {
  const list = loadLocalProjects().filter((p) => p.id !== id);
  try {
    window.localStorage.setItem(LOCAL_PROJECTS_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export async function initFirebaseOptional(): Promise<FirestoreHandle | null> {
  if (firestoreHandle) return firestoreHandle;
  if (firestoreInitPromise) return firestoreInitPromise;

  firestoreInitPromise = (async () => {
    try {
      // Dynamic CDN import matching user's original setup, with short timeout so local mode never blocks
      const appUrl = 'https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js';
      const storeUrl = 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';
      const [appMod, storeMod] = await Promise.race([
        Promise.all([import(/* @vite-ignore */ appUrl), import(/* @vite-ignore */ storeUrl)]),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error('Firebase timeout')), 6000)),
      ]);
      const app = appMod.initializeApp(FIREBASE_CONFIG);
      const db = storeMod.getFirestore(app);
      firestoreHandle = {
        db,
        collection: storeMod.collection,
        addDoc: storeMod.addDoc,
        getDocs: storeMod.getDocs,
        doc: storeMod.doc,
        setDoc: storeMod.setDoc,
        deleteDoc: storeMod.deleteDoc,
      };
      return firestoreHandle;
    } catch {
      return null;
    }
  })();

  return firestoreInitPromise;
}

export async function fetchCloudProjects(): Promise<SavedProjectRecord[]> {
  const handle = await initFirebaseOptional();
  if (!handle) return [];
  try {
    const snap = await Promise.race([
      handle.getDocs(handle.collection(handle.db, 'projects')),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error('Cloud timeout')), 7000)),
    ]);
    const results: SavedProjectRecord[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      results.push({
        id: docSnap.id,
        name: String(data.name || 'Project Cloud'),
        source: 'cloud',
        updatedAt: String(data.updatedAt || new Date().toISOString()),
        state: data.state as SavedProjectRecord['state'],
        media: Array.isArray(data.media) ? (data.media as SavedProjectRecord['media']) : [],
      });
    });
    return results;
  } catch {
    return [];
  }
}

export async function saveCloudProject(record: SavedProjectRecord): Promise<string | null> {
  const handle = await initFirebaseOptional();
  if (!handle) return null;
  const payload = {
    name: record.name,
    state: record.state,
    clips: record.state.clips,
    editorLayers: record.state.editorLayers,
    audioClips: record.state.audioClips,
    clipTransitions: record.state.clipTransitions,
    media: record.media,
    updatedAt: new Date().toISOString(),
  };
  if (record.id && !record.id.startsWith('local-')) {
    await handle.setDoc(handle.doc(handle.db, 'projects', record.id), payload, { merge: true });
    return record.id;
  }
  const ref = await handle.addDoc(handle.collection(handle.db, 'projects'), payload);
  return ref.id;
}

export async function deleteCloudProject(id: string): Promise<boolean> {
  const handle = await initFirebaseOptional();
  if (!handle) return false;
  await handle.deleteDoc(handle.doc(handle.db, 'projects', id));
  return true;
}

export function downloadProjectJson(record: SavedProjectRecord): void {
  const blob = new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = (record.name || 'project').replace(/[\\/:*?"<>|]/g, '-');
  a.href = url;
  a.download = `${safeName}.videoeditor.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

// --- Google Drive Client Storage (no window.prompt; managed via React modal) ---
const DRIVE_CLIENT_ID_KEY = 'videoEditorGoogleDriveClientId';
const DRIVE_PICKER_KEY = 'videoEditorGoogleDrivePickerApiKey';
const DRIVE_APP_ID_KEY = 'videoEditorGoogleDrivePickerAppId';

export interface DriveConfig {
  clientId: string;
  pickerApiKey: string;
  pickerAppId: string;
}

export function loadDriveConfig(): DriveConfig {
  try {
    return {
      clientId: window.localStorage.getItem(DRIVE_CLIENT_ID_KEY) || '',
      pickerApiKey: window.localStorage.getItem(DRIVE_PICKER_KEY) || '',
      pickerAppId: window.localStorage.getItem(DRIVE_APP_ID_KEY) || '',
    };
  } catch {
    return { clientId: '', pickerApiKey: '', pickerAppId: '' };
  }
}

export function saveDriveConfig(cfg: DriveConfig): void {
  try {
    window.localStorage.setItem(DRIVE_CLIENT_ID_KEY, cfg.clientId.trim());
    window.localStorage.setItem(DRIVE_PICKER_KEY, cfg.pickerApiKey.trim());
    window.localStorage.setItem(DRIVE_APP_ID_KEY, cfg.pickerAppId.trim());
  } catch {
    // ignore
  }
}
