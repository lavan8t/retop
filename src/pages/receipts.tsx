import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Close,
  Download,
  ReceiptLong,
  Search,
  Visibility,
} from '@nine-thirty-five/material-symbols-react/rounded/700/filled';
import { VTOPNetwork } from '../utils/network';
import { EmptyState } from '../components/EmptyState';
import { showAlertDialog } from '../components/ui/AlertDialog';
import { PaymentReceipt, PaymentReceiptsData } from '../types/vtop';
import { parseReceiptImageDataUrl } from '../parsers/receipts';
import { refreshEventFor } from '../utils/routes';

interface ReceiptsPageProps {
  network: VTOPNetwork;
}

const formatCurrency = (amount: number): string => {
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `INR ${amount.toFixed(2)}`;
  }
};

export const ReceiptsPage: React.FC<ReceiptsPageProps> = ({ network }) => {
  const [data, setData] = useState<PaymentReceiptsData>({
    applno: '',
    regno: '',
    receipts: [],
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [loadingInvoice, setLoadingInvoice] = useState<string | null>(null);
  const [preview, setPreview] = useState<{
    receipt: PaymentReceipt;
    imageUrl: string;
  } | null>(null);

  const loadReceipts = useCallback(
    async (force = false) => {
      setLoading(true);
      try {
        // The endpoint parses and caches before returning; never re-parse.
        setData(await network.getStudentReceipts(force));
      } catch (e) {
        console.error('Receipts load error:', e);
      } finally {
        setLoading(false);
      }
    },
    [network],
  );

  useEffect(() => {
    void loadReceipts(false);
    const onRefresh = () => void loadReceipts(true);
    const event = refreshEventFor('receipts');
    window.addEventListener(event, onRefresh);
    return () => window.removeEventListener(event, onRefresh);
  }, [loadReceipts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data.receipts;
    return data.receipts.filter(
      (r) =>
        r.invoiceNumber.toLowerCase().includes(q) ||
        r.receiptNumber.toLowerCase().includes(q) ||
        r.date.toLowerCase().includes(q) ||
        r.campus.toLowerCase().includes(q),
    );
  }, [data.receipts, search]);

  const totalAmount = useMemo(
    () => filtered.reduce((acc, r) => acc + r.amount, 0),
    [filtered],
  );

  const handleViewReceipt = async (receipt: PaymentReceipt) => {
    setLoadingInvoice(receipt.invoiceNumber);
    try {
      const html = await network.getFinanceReceiptHtml(
        receipt.invoiceNumber,
        data.applno,
        data.regno,
      );
      const imageUrl = parseReceiptImageDataUrl(html);
      if (!imageUrl) {
        await showAlertDialog({
          title: 'Receipt Unavailable',
          message:
            'VTOP did not return a receipt image for this invoice. Try refreshing the page.',
          variant: 'error',
        });
        return;
      }
      setPreview({ receipt, imageUrl });
    } catch (e: any) {
      await showAlertDialog({
        title: 'Receipt Load Failed',
        message: e?.message || 'Unable to load receipt from VTOP.',
        variant: 'error',
      });
    } finally {
      setLoadingInvoice(null);
    }
  };

  const handleDownloadPreview = () => {
    if (!preview) return;
    const ext = preview.imageUrl.includes('image/png') ? 'png' : 'jpg';
    const a = document.createElement('a');
    a.href = preview.imageUrl;
    a.download = `VTOP_Receipt_${preview.receipt.receiptNumber || preview.receipt.invoiceNumber}.${ext}`;
    a.click();
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-4 md:px-6 pb-20 pt-3 flex flex-col gap-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-(--bg-surface) border border-(--border-dim)/40 rounded-3xl p-4">
          <p className="text-xs font-semibold text-(--text-muted)">
            Total Receipts
          </p>
          <p className="text-2xl font-bold font-expanded text-(--text-main) mt-1">
            {filtered.length}
          </p>
        </div>
        <div className="bg-(--bg-surface) border border-(--border-dim)/40 rounded-3xl p-4">
          <p className="text-xs font-semibold text-(--text-muted)">
            Total Paid
          </p>
          <p className="text-2xl font-bold font-expanded text-(--text-main) mt-1">
            {formatCurrency(totalAmount)}
          </p>
        </div>
        <div className="bg-(--bg-surface) border border-(--border-dim)/40 rounded-3xl p-4 flex items-center gap-2.5">
          <Search className="w-4 h-4 text-(--text-muted) shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter invoice, receipt no, date..."
            className="w-full bg-transparent text-sm text-(--text-main) outline-none"
          />
        </div>
      </div>

      {loading && data.receipts.length === 0 ? (
        <div className="py-16 text-center text-sm text-(--text-muted)">
          Loading payment receipts...
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={ReceiptLong}
          msg="No payment receipts found"
          subMsg="Your VTOP fee receipts will appear here once recorded."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((receipt) => (
            <div
              key={`${receipt.invoiceNumber}-${receipt.receiptNumber}`}
              className="bg-(--bg-surface) border border-(--border-dim)/40 rounded-3xl p-4 md:p-5 flex items-center justify-between gap-4 hover:bg-(--bg-highlight)/50 transition-colors"
            >
              <div className="min-w-0 flex flex-col gap-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-base font-bold font-expanded text-(--text-main)">
                    {formatCurrency(receipt.amount)}
                  </span>
                  {receipt.campus && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-(--bg-main) text-(--text-muted) border border-(--border-dim)/40">
                      {receipt.campus}
                    </span>
                  )}
                </div>
                <p className="text-xs font-semibold text-(--text-main) truncate">
                  Receipt #{receipt.receiptNumber || '—'}
                </p>
                <p className="text-xs text-(--text-muted) truncate">
                  Invoice {receipt.invoiceNumber} • {receipt.date || '—'}
                </p>
              </div>

              <button
                type="button"
                disabled={loadingInvoice === receipt.invoiceNumber}
                onClick={() => handleViewReceipt(receipt)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-(--accent-base) text-(--text-inverse) text-xs font-bold shrink-0 disabled:opacity-50 hover:opacity-95 transition-opacity cursor-pointer"
              >
                <Visibility className="w-4 h-4" />
                <span>
                  {loadingInvoice === receipt.invoiceNumber
                    ? 'Loading...'
                    : 'View'}
                </span>
              </button>
            </div>
          ))}
        </div>
      )}

      {preview && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setPreview(null)}
        >
          <div
            className="bg-(--bg-surface) border border-(--border-dim)/60 rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-(--border-dim)/40">
              <div className="min-w-0">
                <p className="text-sm font-bold text-(--text-main) truncate">
                  Receipt #{preview.receipt.receiptNumber}
                </p>
                <p className="text-xs text-(--text-muted) truncate">
                  {preview.receipt.invoiceNumber} • {preview.receipt.date}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadPreview}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-(--accent-base) text-(--text-inverse) text-xs font-bold cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Save</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  className="p-2 rounded-xl hover:bg-(--bg-highlight) text-(--text-muted) cursor-pointer"
                  aria-label="Close receipt preview"
                >
                  <Close className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-4 overflow-auto flex justify-center bg-white">
              <img
                src={preview.imageUrl}
                alt={`Receipt ${preview.receipt.receiptNumber}`}
                className="max-w-full h-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
