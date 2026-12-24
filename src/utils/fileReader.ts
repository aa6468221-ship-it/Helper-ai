import type { Attachment } from '../types';

const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

const TEXT_EXTENSIONS = new Set([
  'txt', 'md', 'markdown', 'csv', 'tsv', 'json', 'xml', 'html', 'css',
  'js', 'jsx', 'ts', 'tsx', 'py', 'java', 'c', 'cpp', 'h', 'rs', 'go',
  'sql', 'tex', 'yaml', 'yml', 'log',
]);

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error(`Failed to preview ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error(`Failed to read text from ${file.name}`));
    reader.readAsText(file);
  });
}

export async function processUploadedFile(file: File): Promise<Attachment> {
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error(`"${file.name}" exceeds the 15 MB upload limit.`);
  }

  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const id = `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  if (file.type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)) {
    const mimeType = file.type.startsWith('image/')
      ? file.type
      : ext === 'jpg'
      ? 'image/jpeg'
      : `image/${ext}`;
    const dataUrl = await readFileAsDataUrl(file);
    const comma = dataUrl.indexOf(',');
    const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
    return {
      id,
      name: file.name,
      mimeType,
      size: file.size,
      kind: 'image',
      base64,
      previewDataUrl: dataUrl,
    };
  }

  if (file.type === 'application/pdf' || ext === 'pdf') {
    const base64 = await readFileAsBase64(file);
    return {
      id,
      name: file.name,
      mimeType: 'application/pdf',
      size: file.size,
      kind: 'pdf',
      base64,
    };
  }

  if (ext === 'docx' || ext === 'pptx') {
    const base64 = await readFileAsBase64(file);
    const resp = await fetch('/api/documents/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ base64, filename: file.name }),
    });
    const data = (await resp.json()) as { text?: string; error?: string };
    if (!resp.ok || !data.text) {
      throw new Error(data.error || `Could not extract text from ${file.name}.`);
    }
    return {
      id,
      name: file.name,
      mimeType: file.type || `application/${ext}`,
      size: file.size,
      kind: 'document',
      extractedText: data.text,
    };
  }

  if (file.type.startsWith('text/') || TEXT_EXTENSIONS.has(ext)) {
    const text = await readFileAsText(file);
    return {
      id,
      name: file.name,
      mimeType: file.type || 'text/plain',
      size: file.size,
      kind: 'text',
      extractedText: text.slice(0, 60_000),
    };
  }

  throw new Error(
    `Unsupported file format for "${file.name}". Upload images (PNG/JPG/WEBP), PDFs, Word (.docx), PowerPoint (.pptx), or text files.`
  );
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
