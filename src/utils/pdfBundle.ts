/**
 * Local, CSP-safe PDF & image bundler/compressor for Digital Assignments.
 * Uses already-installed `pdf-lib` and `pdfjs-dist` with zero CDN or WASM fetches.
 * Runs pdf.js via its main-thread worker handler to avoid cross-origin Worker errors
 * inside extension content scripts injected onto VTOP origins.
 */

// Strict decimal 3.9 MB cap keeps safe headroom under VTOP's 4,000,000 B limit.
export const DA_UPLOAD_MAX_BYTES = 3_900_000;

export const DA_OFFICE_EXTENSIONS = ['doc', 'docx', 'xls', 'xlsx'] as const;
export const DA_IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'] as const;
export const DA_ALLOWED_EXTENSIONS = [
  'pdf',
  ...DA_OFFICE_EXTENSIONS,
  ...DA_IMAGE_EXTENSIONS,
] as const;

export const DA_FILE_ACCEPT =
  '.pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp';

export const getFileExtension = (filename: string): string =>
  filename.split('.').pop()?.toLowerCase() || '';

export const isPdfFile = (file: Pick<File, 'name' | 'type'>): boolean =>
  getFileExtension(file.name) === 'pdf' || file.type === 'application/pdf';

export const isImageFile = (file: Pick<File, 'name' | 'type'>): boolean => {
  const ext = getFileExtension(file.name);
  return (
    (DA_IMAGE_EXTENSIONS as readonly string[]).includes(ext) ||
    file.type.startsWith('image/')
  );
};

export const isOfficeFile = (file: Pick<File, 'name'>): boolean =>
  (DA_OFFICE_EXTENSIONS as readonly string[]).includes(
    getFileExtension(file.name),
  );

export const isSupportedDAFile = (file: Pick<File, 'name' | 'type'>): boolean =>
  isPdfFile(file) || isImageFile(file) || isOfficeFile(file);

export const formatFileSize = (bytes: number): string => {
  if (bytes <= 0) return '0 B';
  if (bytes >= 1_000_000) {
    return `${(bytes / 1_000_000).toFixed(2).replace(/\.?0+$/, '')} MB`;
  }
  if (bytes >= 1_000) return `${Math.max(1, Math.round(bytes / 1_000))} KB`;
  return `${bytes} B`;
};

export const deriveMergedPdfName = (
  files: Pick<File, 'name'>[],
  fallbackTitle?: string,
): string => {
  if (files.length === 1 && files[0].name.toLowerCase().endsWith('.pdf')) {
    return files[0].name;
  }
  const baseSource =
    fallbackTitle?.trim() ||
    files[0]?.name.replace(/\.[^.]+$/, '') ||
    'assignment';
  const slug = baseSource
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return `${slug || 'assignment'}.pdf`;
};

export interface PdfBundleProgress {
  phase: 'merging' | 'compressing';
  message: string;
  progress: number;
}

export interface PdfBundleResult {
  file: File;
  originalSize: number;
  compressedSize: number;
  pageCount: number;
  didCompress: boolean;
}

interface ImageEncodeSpec {
  maxDim: number;
  quality: number;
}

interface RasterizeTier {
  maxDim: number;
  quality: number;
}

const IMAGE_TIERS: ImageEncodeSpec[] = [
  { maxDim: 2200, quality: 0.88 },
  { maxDim: 1800, quality: 0.78 },
  { maxDim: 1440, quality: 0.68 },
  { maxDim: 1200, quality: 0.56 },
  { maxDim: 960, quality: 0.46 },
];

const RASTER_TIERS: RasterizeTier[] = [
  { maxDim: 1650, quality: 0.72 },
  { maxDim: 1400, quality: 0.62 },
  { maxDim: 1180, quality: 0.52 },
  { maxDim: 980, quality: 0.42 },
  { maxDim: 820, quality: 0.34 },
];

const A4_SHORT = 595.28;
const A4_LONG = 841.89;

async function encodeImageFileToJpeg(
  file: File,
  spec: ImageEncodeSpec,
): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  let width = 0;
  let height = 0;
  let drawSource: CanvasImageSource;
  let cleanup: () => void = () => {};

  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    width = bitmap.width;
    height = bitmap.height;
    drawSource = bitmap;
    cleanup = () => bitmap.close();
  } else {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error(`Could not decode ${file.name}.`));
        el.src = url;
      });
      width = img.naturalWidth || img.width;
      height = img.naturalHeight || img.height;
      drawSource = img;
    } finally {
      cleanup = () => URL.revokeObjectURL(url);
    }
  }

  try {
    const longest = Math.max(width, height, 1);
    const scale = Math.min(1, spec.maxDim / longest);
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context is unavailable.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(drawSource, 0, 0, targetW, targetH);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) =>
          b ? resolve(b) : reject(new Error(`Failed to encode ${file.name}.`)),
        'image/jpeg',
        spec.quality,
      );
    });
    return {
      bytes: new Uint8Array(await blob.arrayBuffer()),
      width: targetW,
      height: targetH,
    };
  } finally {
    cleanup();
  }
}

async function buildMergedPdf(
  files: File[],
  imageSpec: ImageEncodeSpec,
  onProgress?: (info: PdfBundleProgress) => void,
  phase: 'merging' | 'compressing' = 'merging',
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const { PDFDocument } = await import('pdf-lib');
  const merged = await PDFDocument.create();

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    onProgress?.({
      phase,
      message:
        phase === 'merging'
          ? `Combining ${i + 1} of ${files.length}…`
          : `Optimizing images (${i + 1}/${files.length})…`,
      progress: Math.round(((i + 0.5) / files.length) * 100),
    });

    if (isPdfFile(file)) {
      const buf = await file.arrayBuffer();
      const srcDoc = await PDFDocument.load(buf, { ignoreEncryption: true });
      const copied = await merged.copyPages(srcDoc, srcDoc.getPageIndices());
      for (const page of copied) {
        merged.addPage(page);
      }
    } else if (isImageFile(file)) {
      const jpg = await encodeImageFileToJpeg(file, imageSpec);
      const embedded = await merged.embedJpg(jpg.bytes);
      const isLandscape = jpg.width > jpg.height;
      const pageW = isLandscape ? A4_LONG : A4_SHORT;
      const pageH = isLandscape ? A4_SHORT : A4_LONG;
      const fitScale = Math.min(pageW / jpg.width, pageH / jpg.height);
      const drawW = jpg.width * fitScale;
      const drawH = jpg.height * fitScale;
      const page = merged.addPage([pageW, pageH]);
      page.drawImage(embedded, {
        x: (pageW - drawW) / 2,
        y: (pageH - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    } else {
      throw new Error(`Unsupported file for PDF merge: ${file.name}`);
    }
  }

  const bytes = await merged.save({ useObjectStreams: true });
  return { bytes, pageCount: merged.getPageCount() };
}

async function rasterizeAndCompressPdf(
  pdfBytes: Uint8Array,
  tier: RasterizeTier,
  tierIndex: number,
  onProgress?: (info: PdfBundleProgress) => void,
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const [pdfjsLib, workerMod, { PDFDocument }] = await Promise.all([
    import('pdfjs-dist'),
    // @ts-expect-error pdfjs worker ESM bundle has no type definitions
    import('pdfjs-dist/build/pdf.worker.mjs'),
    import('pdf-lib'),
  ]);

  // Setting pdfjsWorker runs pdf.js on the main-thread handler without spawning
  // a cross-origin Worker or fetching from a CDN.
  if (!(globalThis as any).pdfjsWorker?.WorkerMessageHandler) {
    (globalThis as any).pdfjsWorker = workerMod;
  }

  const loadingTask = pdfjsLib.getDocument({
    data: pdfBytes.slice(),
    useWorkerFetch: false,
    isEvalSupported: false,
    verbosity: 0,
  });

  const srcPdf = await loadingTask.promise;
  try {
    const outDoc = await PDFDocument.create();
    const total = srcPdf.numPages;

    for (let pageNum = 1; pageNum <= total; pageNum++) {
      onProgress?.({
        phase: 'compressing',
        message: `Compressing page ${pageNum} of ${total} (pass ${tierIndex + 1})…`,
        progress: Math.round(((pageNum - 0.5) / total) * 100),
      });

      const page = await srcPdf.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1 });
      const longest = Math.max(baseViewport.width, baseViewport.height, 1);
      const scale = Math.max(0.25, tier.maxDim / longest);
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context is unavailable.');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvasContext: ctx, viewport }).promise;
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) =>
            b
              ? resolve(b)
              : reject(new Error(`Failed to compress page ${pageNum}.`)),
          'image/jpeg',
          tier.quality,
        );
      });
      const jpgBytes = new Uint8Array(await blob.arrayBuffer());
      const embedded = await outDoc.embedJpg(jpgBytes);
      const outPage = outDoc.addPage([baseViewport.width, baseViewport.height]);
      outPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: baseViewport.width,
        height: baseViewport.height,
      });
      page.cleanup();
    }

    const bytes = await outDoc.save({ useObjectStreams: true });
    return { bytes, pageCount: total };
  } finally {
    await loadingTask.destroy();
  }
}

export interface BundlePdfOptions {
  maxBytes?: number;
  outputName?: string;
  onProgress?: (info: PdfBundleProgress) => void;
}

/**
 * Merges ordered PDF/image files into a single PDF and iteratively compresses
 * until strictly within `maxBytes` (default 3.9 MB decimal).
 */
export async function bundleAndCompressToPdf(
  files: File[],
  options: BundlePdfOptions = {},
): Promise<PdfBundleResult> {
  if (files.length === 0) {
    throw new Error('Add at least one PDF or image.');
  }

  const maxBytes = options.maxBytes ?? DA_UPLOAD_MAX_BYTES;
  const outputName = deriveMergedPdfName(files, options.outputName);
  const originalSize = files.reduce((sum, f) => sum + f.size, 0);
  const hasImages = files.some((f) => isImageFile(f));

  // Fast path: merge directly preserving original vector PDF content.
  let best = await buildMergedPdf(
    files,
    IMAGE_TIERS[0],
    options.onProgress,
    'merging',
  );
  let didCompress = files.length > 1 || hasImages;

  if (best.bytes.byteLength <= maxBytes) {
    const file = new File([new Uint8Array(best.bytes)], outputName, {
      type: 'application/pdf',
    });
    return {
      file,
      originalSize,
      compressedSize: file.size,
      pageCount: best.pageCount,
      didCompress: didCompress || file.size < originalSize,
    };
  }

  didCompress = true;

  // Step 2: Re-encode source images with lower resolution/quality before touching vector PDFs.
  if (hasImages) {
    for (let i = 1; i < IMAGE_TIERS.length; i++) {
      const candidate = await buildMergedPdf(
        files,
        IMAGE_TIERS[i],
        options.onProgress,
        'compressing',
      );
      if (candidate.bytes.byteLength < best.bytes.byteLength) {
        best = candidate;
      }
      if (best.bytes.byteLength <= maxBytes) {
        const file = new File([new Uint8Array(best.bytes)], outputName, {
          type: 'application/pdf',
        });
        return {
          file,
          originalSize,
          compressedSize: file.size,
          pageCount: best.pageCount,
          didCompress: true,
        };
      }
    }
  }

  // Step 3: Rasterize pages via local pdf.js and re-encode JPEG progressively.
  const sourceForRaster = best.bytes;
  for (let i = 0; i < RASTER_TIERS.length; i++) {
    const candidate = await rasterizeAndCompressPdf(
      sourceForRaster,
      RASTER_TIERS[i],
      i,
      options.onProgress,
    );
    if (candidate.bytes.byteLength < best.bytes.byteLength) {
      best = candidate;
    }
    if (best.bytes.byteLength <= maxBytes) {
      const file = new File([new Uint8Array(best.bytes)], outputName, {
        type: 'application/pdf',
      });
      return {
        file,
        originalSize,
        compressedSize: file.size,
        pageCount: best.pageCount,
        didCompress: true,
      };
    }
  }

  throw new Error(
    `Still ${formatFileSize(best.bytes.byteLength)} after compression (limit is ${formatFileSize(maxBytes)}). Try fewer pages or lower-resolution files.`,
  );
}
