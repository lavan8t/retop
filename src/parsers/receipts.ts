import { PaymentReceipt, PaymentReceiptsData } from '../types/vtop';
import {
  parseHTMLFast,
  validateParsed,
  Versioned,
} from '../utils/parser-utils';

const clean = (s: string | null | undefined): string =>
  (s || '').replace(/\s+/g, ' ').trim();

/**
 * Parses `/vtop/finance/getStudentReceipts` HTML table and hidden metadata.
 */
export function parseStudentReceipts(
  html: string,
): Versioned<PaymentReceiptsData> {
  if (!html) {
    return validateParsed({ applno: '', regno: '', receipts: [] }, 'receipts');
  }
  const doc = parseHTMLFast(html);
  const applno =
    (
      doc.querySelector(
        '#applno, input[name="applno"]',
      ) as HTMLInputElement | null
    )
      ?.getAttribute('value')
      ?.trim() || '';
  const regno =
    (
      doc.querySelector(
        '#regno, input[name="regno"]',
      ) as HTMLInputElement | null
    )
      ?.getAttribute('value')
      ?.trim() || '';

  const table =
    doc.getElementById('dataTable') ||
    Array.from(doc.querySelectorAll('table')).find((t) => {
      const text = (t.textContent || '').toLowerCase();
      return text.includes('invoice') || text.includes('receipt');
    });

  if (!table) {
    return validateParsed({ applno, regno, receipts: [] }, 'receipts');
  }

  let headerCells = Array.from(table.querySelectorAll('thead th, tr th')).map(
    (th) => clean(th.textContent).toLowerCase(),
  );
  if (headerCells.length === 0) {
    const firstRow = table.querySelector('tr');
    if (firstRow) {
      headerCells = Array.from(firstRow.querySelectorAll('td, th')).map((c) =>
        clean(c.textContent).toLowerCase(),
      );
    }
  }
  const colIdx = (match: string) =>
    headerCells.findIndex((h) => h.includes(match));

  const invoiceIdx = colIdx('invoice');
  const receiptIdx = colIdx('receipt');
  const dateIdx = colIdx('date');
  const amountIdx = colIdx('amount');
  const campusIdx = colIdx('campus');
  const hasInvoiceCol = invoiceIdx >= 0;

  const bodyRows = Array.from(table.querySelectorAll('tbody tr'));
  const rows =
    bodyRows.length > 0 ? bodyRows : Array.from(table.querySelectorAll('tr'));

  const receipts: PaymentReceipt[] = [];
  for (const row of rows) {
    const cols = Array.from(row.querySelectorAll('td'));
    if (cols.length < 5) continue;
    const cell = (idx: number, fallback: number) =>
      clean(cols[idx >= 0 ? idx : fallback]?.textContent);

    const dupOnclick =
      row
        .querySelector('[onclick*="doDuplicateReceipt"]')
        ?.getAttribute('onclick') || '';
    const dupMatch = dupOnclick.match(
      /doDuplicateReceipt\s*\(\s*['"]([^'"]+)['"]/i,
    );
    const duplicateReceiptNo = dupMatch?.[1]?.trim() || undefined;

    const receiptNumber = cell(receiptIdx, hasInvoiceCol ? 1 : 0);
    const invoiceNumber = hasInvoiceCol
      ? cell(invoiceIdx, 0)
      : duplicateReceiptNo || receiptNumber;
    if (!invoiceNumber) continue;
    if (
      /^receipt\s*(number|no\.?)$/i.test(receiptNumber) ||
      /^invoice\s*(number|no\.?)$/i.test(invoiceNumber)
    ) {
      continue;
    }

    const amountRaw = cell(amountIdx, hasInvoiceCol ? 3 : 2).replace(/,/g, '');
    const amount = Number.parseFloat(amountRaw);

    receipts.push({
      invoiceNumber,
      receiptNumber,
      date: cell(dateIdx, hasInvoiceCol ? 2 : 1),
      amount: Number.isFinite(amount) ? amount : 0,
      campus: cell(campusIdx, hasInvoiceCol ? 4 : 3),
      ...(duplicateReceiptNo ? { duplicateReceiptNo } : {}),
    });
  }

  return validateParsed({ applno, regno, receipts }, 'receipts');
}

/**
 * Extracts the embedded `data:image/...` source from `/vtop/finance/getFinanceReceipt`.
 */
export function parseReceiptImageDataUrl(html: string): string | null {
  if (!html) return null;
  const doc = parseHTMLFast(html);
  const imgs = Array.from(doc.querySelectorAll('img[src]'));
  for (const img of imgs) {
    const src = (img.getAttribute('src') || '').trim();
    if (src.startsWith('data:image/')) {
      return src;
    }
  }
  return null;
}
