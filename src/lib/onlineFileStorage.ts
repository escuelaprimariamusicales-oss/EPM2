import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { auth, db, storage } from './firebase';
import { OnlineFileChunk, OnlineFileMeta } from '../types';

export const EPM_FILE_PREFIX = 'epm-file://';
const CHUNK_CHAR_SIZE = 420_000;
const MAX_FIRESTORE_BINARY_BYTES = 12 * 1024 * 1024; // 12 MB binary fallback cap (~16 MB base64 chunks)

export interface UploadedClassFile {
  url: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface ResolvedClassFile {
  objectUrl: string;
  mimeType: string;
  fileName: string;
  isObjectUrl: boolean;
}

const resolvedCache = new Map<string, ResolvedClassFile>();

export function isEpmFileRef(url?: string): boolean {
  return Boolean(url && url.startsWith(EPM_FILE_PREFIX));
}

export function extractEpmFileId(url: string): string {
  return url.slice(EPM_FILE_PREFIX.length).trim();
}

export function inferMimeTypeFromName(fileName?: string, explicitMime?: string): string {
  if (explicitMime && explicitMime !== 'application/octet-stream') {
    return explicitMime;
  }
  const lower = (fileName || '').toLowerCase();
  if (lower.endsWith('.mp4') || lower.endsWith('.m4v')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  if (lower.endsWith('.m4a')) return 'audio/mp4';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  return explicitMime || 'application/octet-stream';
}

export function classifyFileKind(
  fileName?: string,
  mimeType?: string,
  url?: string
): 'video' | 'audio' | 'pdf' | 'image' | 'other' {
  const mime = inferMimeTypeFromName(fileName || url, mimeType).toLowerCase();
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime === 'application/pdf') return 'pdf';
  if (mime.startsWith('image/')) return 'image';
  return 'other';
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const blockSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += blockSize) {
    const chunk = bytes.subarray(i, i + blockSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'application/octet-stream' });
}

async function tryFirebaseStorageUpload(
  file: File,
  branchId: string,
  fileId: string,
  onProgress?: (pct: number) => void
): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'archivo';
  const storageRef = ref(storage, `online_classes/${branchId}/${fileId}_${safeName}`);

  return new Promise((resolve, reject) => {
    let settled = false;
    const task = uploadBytesResumable(storageRef, file, {
      contentType: file.type || inferMimeTypeFromName(file.name),
    });

    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          task.cancel();
        } catch {
          // ignore
        }
        reject(new Error('storage_timeout'));
      }
    }, 5000);

    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.totalBytes > 0) {
          window.clearTimeout(timer);
          if (onProgress) {
            onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 85));
          }
        }
      },
      (err) => {
        window.clearTimeout(timer);
        if (!settled) {
          settled = true;
          reject(err);
        }
      },
      async () => {
        window.clearTimeout(timer);
        if (settled) return;
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          settled = true;
          onProgress?.(100);
          resolve(url);
        } catch (err) {
          settled = true;
          reject(err);
        }
      }
    );
  });
}

async function uploadToFirestoreChunks(
  file: File,
  branchId: string,
  fileId: string,
  mimeType: string,
  onProgress?: (pct: number) => void
): Promise<string> {
  if (file.size > MAX_FIRESTORE_BINARY_BYTES) {
    throw new Error(
      'El archivo supera 12 MB. Para archivos pesados comprímelo o habilita Firebase Storage en el proyecto.'
    );
  }
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Debes tener una sesión activa para subir archivos.');
  }

  onProgress?.(10);
  const buffer = await file.arrayBuffer();
  const base64 = arrayBufferToBase64(buffer);
  const totalChunks = Math.max(1, Math.ceil(base64.length / CHUNK_CHAR_SIZE));

  const meta: OnlineFileMeta = {
    id: fileId,
    branchId,
    uploadedByUid: uid,
    fileName: file.name.slice(0, 200),
    mimeType: mimeType.slice(0, 120),
    sizeBytes: file.size,
    chunkCount: totalChunks,
    createdAt: serverTimestamp(),
  };

  // Write metadata + chunks in batches of up to 8 operations to stay comfortably below payload limits
  const metaBatch = writeBatch(db);
  metaBatch.set(doc(db, 'online_files', fileId), meta);
  await metaBatch.commit();
  onProgress?.(25);

  for (let i = 0; i < totalChunks; i += 2) {
    const batch = writeBatch(db);
    for (let j = i; j < Math.min(totalChunks, i + 2); j++) {
      const slice = base64.slice(j * CHUNK_CHAR_SIZE, (j + 1) * CHUNK_CHAR_SIZE);
      const chunkDoc: OnlineFileChunk = { index: j, data: slice };
      batch.set(doc(db, 'online_files', fileId, 'chunks', String(j)), chunkDoc);
    }
    await batch.commit();
    onProgress?.(25 + Math.round(((i + 2) / totalChunks) * 75));
  }

  onProgress?.(100);
  return `${EPM_FILE_PREFIX}${fileId}`;
}

export async function uploadOnlineClassFile(
  file: File,
  branchId: string,
  onProgress?: (pct: number) => void
): Promise<UploadedClassFile> {
  const fileId = `OLF_${Date.now()}_${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const mimeType = inferMimeTypeFromName(file.name, file.type);

  // Try Firebase Storage first (supports arbitrarily large MP4/MP3/PDF), then fall back to chunked Firestore
  try {
    const downloadUrl = await tryFirebaseStorageUpload(file, branchId, fileId, onProgress);
    return {
      url: downloadUrl,
      fileName: file.name.slice(0, 200),
      mimeType: mimeType.slice(0, 120),
      sizeBytes: file.size,
    };
  } catch {
    const fallbackUrl = await uploadToFirestoreChunks(file, branchId, fileId, mimeType, onProgress);
    return {
      url: fallbackUrl,
      fileName: file.name.slice(0, 200),
      mimeType: mimeType.slice(0, 120),
      sizeBytes: file.size,
    };
  }
}

export async function resolveOnlineFileUrl(
  rawUrl?: string,
  fallbackFileName?: string,
  fallbackMimeType?: string
): Promise<ResolvedClassFile | null> {
  const url = (rawUrl || '').trim();
  if (!url) return null;

  if (!isEpmFileRef(url)) {
    return {
      objectUrl: url,
      fileName: fallbackFileName || 'Archivo adjunto',
      mimeType: inferMimeTypeFromName(fallbackFileName || url, fallbackMimeType),
      isObjectUrl: false,
    };
  }

  const cached = resolvedCache.get(url);
  if (cached) return cached;

  const fileId = extractEpmFileId(url);
  const metaSnap = await getDoc(doc(db, 'online_files', fileId));
  if (!metaSnap.exists()) {
    throw new Error('No se encontró el archivo adjunto en la base de datos.');
  }
  const meta = metaSnap.data() as OnlineFileMeta;
  const chunksSnap = await getDocs(collection(db, 'online_files', fileId, 'chunks'));
  const chunks: OnlineFileChunk[] = [];
  chunksSnap.forEach((d) => chunks.push(d.data() as OnlineFileChunk));
  chunks.sort((a, b) => a.index - b.index);

  const combinedBase64 = chunks.map((c) => c.data).join('');
  const effectiveMime = inferMimeTypeFromName(
    meta.fileName || fallbackFileName,
    meta.mimeType || fallbackMimeType
  );
  const blob = base64ToBlob(combinedBase64, effectiveMime);
  const objectUrl = URL.createObjectURL(blob);

  const resolved: ResolvedClassFile = {
    objectUrl,
    mimeType: effectiveMime,
    fileName: meta.fileName || fallbackFileName || 'archivo',
    isObjectUrl: true,
  };
  resolvedCache.set(url, resolved);
  return resolved;
}

export async function deleteOnlineClassFile(rawUrl?: string): Promise<void> {
  const url = (rawUrl || '').trim();
  if (!url) return;

  const cached = resolvedCache.get(url);
  if (cached) {
    if (cached.isObjectUrl) {
      try {
        URL.revokeObjectURL(cached.objectUrl);
      } catch {
        // ignore
      }
    }
    resolvedCache.delete(url);
  }

  if (isEpmFileRef(url)) {
    const fileId = extractEpmFileId(url);
    if (!fileId) return;
    try {
      const metaRef = doc(db, 'online_files', fileId);
      const metaSnap = await getDoc(metaRef);
      if (!metaSnap.exists()) return;

      // Delete chunk subcollection documents BEFORE meta doc (required by Firestore security rules)
      const chunksSnap = await getDocs(collection(db, 'online_files', fileId, 'chunks'));
      const chunkDocs = chunksSnap.docs;
      for (let i = 0; i < chunkDocs.length; i += 20) {
        const batch = writeBatch(db);
        for (const d of chunkDocs.slice(i, i + 20)) {
          batch.delete(d.ref);
        }
        await batch.commit();
      }

      await deleteDoc(metaRef);
    } catch {
      // Best-effort cleanup so removing content from class is never blocked by an orphan file error
    }
    return;
  }

  // Best-effort cleanup for Firebase Storage URLs
  if (url.includes('firebasestorage.googleapis.com')) {
    try {
      await deleteObject(ref(storage, url));
    } catch {
      // Ignore if external URL or Storage object already removed
    }
  }
}

export async function deleteOnlineClassFilesBatch(urls: (string | undefined)[]): Promise<void> {
  const unique = Array.from(new Set(urls.map((u) => (u || '').trim()).filter(Boolean)));
  for (const url of unique) {
    await deleteOnlineClassFile(url);
  }
}

