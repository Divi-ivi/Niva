import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { shouldUseFirestore, storage } from '../firebase';
import { MAX_ATTACHMENTS } from '../utils/constants';
import { validateAttachmentFile } from '../utils/validators';

async function readFileAsDataUrl(file) {
  if (typeof FileReader !== 'undefined') {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(file);
    });
  }
  if (typeof file.arrayBuffer === 'function') {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    const base64 = btoa(binary);
    return `data:${file.type || 'application/octet-stream'};base64,${base64}`;
  }
  return '';
}

async function compressImageDataUrl(dataUrl, maxDim = 800) {
  if (
    typeof document === 'undefined' ||
    (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || ''))
  ) {
    return dataUrl;
  }

  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(dataUrl), 250);
    const img = new Image();
    img.onerror = () => {
      clearTimeout(timer);
      resolve(dataUrl);
    };
    img.onload = () => {
      clearTimeout(timer);
      try {
        const scale = Math.min(maxDim / img.width, maxDim / img.height, 1);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      } catch {
        resolve(dataUrl);
      }
    };
    img.src = dataUrl;
  });
}

export async function prepareAttachments(uid, scope, files = []) {
  if (!Array.isArray(files) || files.length === 0) return [];
  if (files.length > MAX_ATTACHMENTS) {
    throw new Error(`You can attach at most ${MAX_ATTACHMENTS} files.`);
  }

  const results = [];
  for (const file of files) {
    if (file && typeof file.url === 'string' && file.name) {
      results.push({
        name: file.name,
        type: file.type || 'application/octet-stream',
        size: Number(file.size || 0),
        url: file.url,
      });
      continue;
    }

    const useFirebaseStorage = shouldUseFirestore();
    const err = validateAttachmentFile(file, !useFirebaseStorage);
    if (err) throw new Error(err);

    if (useFirebaseStorage) {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const storageRef = ref(
        storage,
        `attachments/${scope}/${uid}/${Date.now()}_${safeName}`
      );
      await uploadBytes(storageRef, file);
      const url = await getDownloadURL(storageRef);
      results.push({
        name: file.name,
        type: file.type || 'application/octet-stream',
        size: file.size,
        url,
      });
    } else {
      let url = '';
      if (file.type?.startsWith('image/')) {
        const rawUrl = await readFileAsDataUrl(file);
        url = await compressImageDataUrl(rawUrl, 800);
      } else if (file.size <= 512 * 1024) {
        url = await readFileAsDataUrl(file);
      } else if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        url = URL.createObjectURL(file);
      }

      results.push({
        name: file.name,
        type: file.type || 'application/octet-stream',
        size: file.size,
        url,
      });
    }
  }

  return results;
}
