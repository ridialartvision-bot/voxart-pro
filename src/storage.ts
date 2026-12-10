export type VideoEffectType = 'none' | 'glitch' | 'vhs' | 'blur' | 'zoomPulse' | 'shake' | 'vignette';
export type VideoCutoutMode = 'none' | 'chroma' | 'lumaDark' | 'lumaLight' | 'circle' | 'portrait' | 'cinema';
export type VideoTransitionType =
  | 'none'
  | 'fade'
  | 'blackFade'
  | 'slideLeft'
  | 'slideRight'
  | 'slideUp'
  | 'zoomIn'
  | 'wipeLeft'
  | 'flash';

export interface VideoAdjustments {
  brightness: number; // -50 to +50
  contrast: number;   // -50 to +50
  saturation: number; // -100 to +100
  temperature: number;// -50 to +50
  vignette: number;   // 0 to 100
}

export interface StoredClip {
  id: string;
  name: string;
  duration: number;
  baseDuration?: number;
  speed?: number;
  flipH?: boolean;
  flipV?: boolean;
  rotation?: number;
  effect?: VideoEffectType;
  adjustments?: VideoAdjustments;
  cutoutMode?: VideoCutoutMode;
  cutoutColor?: string;
  cutoutTolerance?: number;
  transitionIn?: VideoTransitionType;
  transitionDuration?: number;
  thumbnail: string;
  thumbnails?: string[];
  sourceStart?: number;
  type: 'video' | 'image' | 'demo' | 'blank';
  demoVariant?: number;
  blob: Blob | null;
}

export interface StoredPipItem {
  id: string;
  name: string;
  mediaType: 'video' | 'image';
  duration: number;
  startTime: number;
  endTime: number;
  sourceStart?: number;
  speed?: number;
  xPercent: number;
  yPercent: number;
  scale: number; // 0.15 to 1.0
  rotation: number;
  opacity: number;
  flipH?: boolean;
  cutoutMode?: VideoCutoutMode;
  cutoutColor?: string;
  cutoutTolerance?: number;
  blob: Blob | null;
}

export interface StoredAudioTrack {
  id: string;
  name: string;
  startTime: number;
  duration: number;
  sourceStart?: number;
  volume: number;
  muted: boolean;
  fadeIn?: number;
  fadeOut?: number;
  lane?: number;
  type: 'voiceover' | 'music';
  waveformData: number[];
  blob: Blob | null;
}

export interface StoredTextOverlay {
  id: string;
  text: string;
  color: string;
  size: number;
  xPercent?: number;
  yPercent: number;
  bgStyle?: 'none' | 'dark' | 'gold' | 'white' | 'neon' | 'outline';
  opacity?: number;
  fontFamily?: string;
  fontWeight?: 'normal' | 'bold';
  fontStyle?: 'normal' | 'italic';
  animation?: 'none' | 'fade' | 'zoom' | 'slideUp' | 'typewriter' | 'pulse';
  rotation?: number;
  startTime: number;
  endTime: number;
}

export interface StoredStickerOverlay {
  id: string;
  content: string;
  xPercent: number;
  yPercent: number;
  size: number;
  startTime: number;
  endTime: number;
}

export interface DraftProject {
  id: string;
  name: string;
  updatedAt: number;
  duration: number;
  currentTime?: number;
  thumbnail: string;
  aspectRatio: '9:16' | '16:9' | '1:1' | '4:5';
  activeFilter: 'normal' | 'goldVintage' | 'neonCyan' | 'cyberpunk' | 'noir' | 'highContrast';
  isVideoMuted: boolean;
  clips: StoredClip[];
  pipItems?: StoredPipItem[];
  audioTracks: StoredAudioTrack[];
  texts: StoredTextOverlay[];
  stickers: StoredStickerOverlay[];
}

export interface SavedVideoRecord {
  id: string;
  name: string;
  createdAt: number;
  duration: number;
  thumbnail: string;
  blob: Blob;
}

const DB_NAME = 'voxart_pro_studio_db';
const DB_VERSION = 1;
const DRAFTS_STORE = 'drafts';
const VIDEOS_STORE = 'saved_videos';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DRAFTS_STORE)) {
        db.createObjectStore(DRAFTS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(VIDEOS_STORE)) {
        db.createObjectStore(VIDEOS_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function urlToBlobSafe(url: string): Promise<Blob | null> {
  if (!url) return null;
  try {
    const res = await fetch(url);
    return await res.blob();
  } catch {
    return null;
  }
}

export async function listDrafts(): Promise<DraftProject[]> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(DRAFTS_STORE, 'readonly');
      const store = tx.objectStore(DRAFTS_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as DraftProject[]) || [];
        items.sort((a, b) => b.updatedAt - a.updatedAt);
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function getDraftById(id: string): Promise<DraftProject | null> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(DRAFTS_STORE, 'readonly');
      const req = tx.objectStore(DRAFTS_STORE).get(id);
      req.onsuccess = () => resolve((req.result as DraftProject) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function saveDraft(draft: DraftProject): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(DRAFTS_STORE, 'readwrite');
    tx.objectStore(DRAFTS_STORE).put(draft);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteDraft(id: string): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(DRAFTS_STORE, 'readwrite');
    tx.objectStore(DRAFTS_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listSavedVideos(): Promise<SavedVideoRecord[]> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(VIDEOS_STORE, 'readonly');
      const store = tx.objectStore(VIDEOS_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as SavedVideoRecord[]) || [];
        items.sort((a, b) => b.createdAt - a.createdAt);
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveRecordedVideo(record: SavedVideoRecord): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(VIDEOS_STORE, 'readwrite');
    tx.objectStore(VIDEOS_STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteSavedVideo(id: string): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(VIDEOS_STORE, 'readwrite');
    tx.objectStore(VIDEOS_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
