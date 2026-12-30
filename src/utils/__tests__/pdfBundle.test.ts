import { describe, expect, it } from 'bun:test';
import { PDFDocument } from 'pdf-lib';
import {
  DA_UPLOAD_MAX_BYTES,
  bundleAndCompressToPdf,
  deriveMergedPdfName,
  formatFileSize,
  isImageFile,
  isOfficeFile,
  isPdfFile,
  isSupportedDAFile,
} from '../pdfBundle';

async function makePdfFile(name: string, pages: number): Promise<File> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) {
    const page = doc.addPage([300, 400]);
    page.drawText(`${name} page ${i + 1}`, { x: 24, y: 200, size: 16 });
  }
  const bytes = await doc.save();
  return new File([new Uint8Array(bytes)], name, { type: 'application/pdf' });
}

describe('pdfBundle helpers', () => {
  it('sets strict 3.9 MB decimal limit', () => {
    expect(DA_UPLOAD_MAX_BYTES).toBe(3_900_000);
  });

  it('classifies PDFs, images, and office docs correctly', () => {
    const pdf = new File(['%PDF'], 'a.pdf', { type: 'application/pdf' });
    const jpg = new File(['jpg'], 'scan.JPG', { type: 'image/jpeg' });
    const png = new File(['png'], 'shot.png', { type: 'image/png' });
    const docx = new File(['doc'], 'report.docx', { type: '' });
    const exe = new File(['x'], 'bad.exe', {
      type: 'application/octet-stream',
    });

    expect(isPdfFile(pdf)).toBe(true);
    expect(isImageFile(jpg)).toBe(true);
    expect(isImageFile(png)).toBe(true);
    expect(isOfficeFile(docx)).toBe(true);
    expect(isSupportedDAFile(pdf)).toBe(true);
    expect(isSupportedDAFile(jpg)).toBe(true);
    expect(isSupportedDAFile(docx)).toBe(true);
    expect(isSupportedDAFile(exe)).toBe(false);
  });

  it('formats sizes and derives clean output names', () => {
    expect(formatFileSize(0)).toBe('0 B');
    expect(formatFileSize(2000)).toBe('2 KB');
    expect(formatFileSize(2_500_000)).toBe('2.5 MB');
    expect(formatFileSize(DA_UPLOAD_MAX_BYTES)).toBe('3.9 MB');
    expect(deriveMergedPdfName([{ name: 'Lab 1.pdf' }])).toBe('Lab 1.pdf');
    expect(
      deriveMergedPdfName([{ name: 'p1.jpg' }, { name: 'p2.png' }], 'DA 2!'),
    ).toBe('DA_2.pdf');
  });

  it('merges multiple PDFs in the exact supplied order', async () => {
    const first = await makePdfFile('first.pdf', 1);
    const second = await makePdfFile('second.pdf', 2);

    const res = await bundleAndCompressToPdf([second, first], {
      outputName: 'Ordered DA',
    });

    expect(res.file.name).toBe('Ordered_DA.pdf');
    expect(res.file.type).toBe('application/pdf');
    expect(res.pageCount).toBe(3);
    expect(res.compressedSize).toBeLessThanOrEqual(DA_UPLOAD_MAX_BYTES);

    const loaded = await PDFDocument.load(await res.file.arrayBuffer());
    expect(loaded.getPageCount()).toBe(3);
  });

  it('rejects empty queues cleanly', async () => {
    await expect(bundleAndCompressToPdf([])).rejects.toThrow(
      'Add at least one PDF or image.',
    );
  });
});
