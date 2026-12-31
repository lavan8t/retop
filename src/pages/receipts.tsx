import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MtrlButton, MtrlIcon, MtrlIconButton } from '../components/mtrl';
import { VTOPNetwork } from '../utils/network';
import { EmptyState } from '../components/EmptyState';
import { showAlertDialog } from '../components/ui/AlertDialog';
import { PaymentReceipt, PaymentReceiptsData } from '../types/vtop';
import { parseReceiptImageDataUrl } from '../parsers/receipts';
import { refreshEventFor } from '../utils/routes';
import { useAppStore } from '../store/appStore';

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
  const search = useAppStore((s) => s.pageSearchQueries.receipts || '');
  const [loadingInvoice, setLoadingInvoice] = useState<string | null>(null);
  const [preview, setPreview] = useState<{
    receipt: PaymentReceipt;
    imageUrl: string;
  } | null>(null);

  const loadReceipts = useCallback(
    async (force = false) => {
      setLoading(true);
      try {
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
        false,
        receipt.duplicateReceiptNo,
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

  const groupedReceipts = useMemo(() => {
    const map = new Map<string, PaymentReceipt[]>();
    for (const r of filtered) {
      const yearMatch = (r.date || '').match(/\b(20\d{2})\b/);
      const year = yearMatch ? yearMatch[1] : 'Other';
      const list = map.get(year) || [];
      list.push(r);
      map.set(year, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => b.localeCompare(a));
  }, [filtered]);

  return (
    <div className="h-full w-full overflow-y-auto custom-scrollbar">
      <div className="w-full max-w-4xl mx-auto px-5 md:px-8 pb-24 pt-3 flex flex-col gap-5">
        {/* Total paid strip (search moved to top bar) */}
        {filtered.length > 0 && (
          <div className="flex items-baseline justify-end gap-2 px-1 shrink-0">
            <span className="text-xs font-medium text-(--mtrl-sys-color-on-surface-variant)">
              Total Paid
            </span>
            <span className="text-lg font-bold font-expanded text-(--mtrl-sys-color-on-surface)">
              {formatCurrency(totalAmount)}
            </span>
          </div>
        )}

        {loading && data.receipts.length === 0 ? (
          <div className="flex flex-col gap-[2px] animate-pulse">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-16 bg-(--mtrl-sys-color-surface-container) first:rounded-t-2xl last:rounded-b-2xl rounded-[4px]"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={() => (
              <MtrlIcon name="receipt_long" className="text-[40px]" />
            )}
            msg="No payment receipts found"
            subMsg="Your fee receipts will appear here once recorded."
          />
        ) : (
          <div className="flex flex-col gap-4">
            {groupedReceipts.map(([year, items]) => (
              <section key={year} className="flex flex-col gap-[2px]">
                {/* Year header strip matching retop-app YearHeaderStrip */}
                <div className="px-4 py-2 rounded-t-2xl rounded-b-[4px] bg-(--mtrl-sys-color-surface-container-low)">
                  <span className="text-xs font-semibold text-(--mtrl-sys-color-on-surface-variant)">
                    {year}
                  </span>
                </div>
                {items.map((receipt, idx) => {
                  const isLast = idx === items.length - 1;
                  const isBusy = loadingInvoice === receipt.invoiceNumber;
                  return (
                    <button
                      key={`${receipt.invoiceNumber}-${receipt.receiptNumber}`}
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleViewReceipt(receipt)}
                      className={`w-full text-left border-0 cursor-pointer px-4 md:px-5 py-3.5 bg-(--mtrl-sys-color-surface-container) hover:bg-(--mtrl-sys-color-surface-container-high) transition-colors flex items-center justify-between gap-4 disabled:opacity-60 ${
                        isLast
                          ? 'rounded-t-[4px] rounded-b-2xl'
                          : 'rounded-[4px]'
                      }`}
                    >
                      <div className="min-w-0 flex flex-col gap-0.5">
                        <p className="text-[15px] font-semibold text-(--mtrl-sys-color-on-surface) truncate">
                          {receipt.receiptNumber
                            ? `Receipt #${receipt.receiptNumber}`
                            : receipt.invoiceNumber}
                        </p>
                        <p className="text-xs text-(--mtrl-sys-color-on-surface-variant) truncate">
                          {[receipt.date, receipt.invoiceNumber, receipt.campus]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[15px] font-bold text-(--mtrl-sys-color-on-surface)">
                          {isBusy
                            ? 'Loading...'
                            : formatCurrency(receipt.amount)}
                        </span>
                        <MtrlIcon
                          name="chevron_right"
                          className="text-[18px] text-(--mtrl-sys-color-on-surface-variant)"
                        />
                      </div>
                    </button>
                  );
                })}
              </section>
            ))}
          </div>
        )}

        {preview && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 bg-(--mtrl-sys-color-scrim)/70 flex items-center justify-center p-4"
            onClick={() => setPreview(null)}
          >
            <div
              className="mtrl-card mtrl-card--elevated rounded-[28px] max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-5 py-4 border-b border-(--mtrl-sys-color-outline-variant)/50">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-(--mtrl-sys-color-on-surface) truncate">
                    Receipt #{preview.receipt.receiptNumber}
                  </p>
                  <p className="text-xs text-(--mtrl-sys-color-on-surface-variant) truncate">
                    {preview.receipt.invoiceNumber} • {preview.receipt.date}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <MtrlButton
                    variant="filled"
                    size="xs"
                    icon="download"
                    text="Save"
                    onClick={handleDownloadPreview}
                  />
                  <MtrlIconButton
                    icon="close"
                    size="xs"
                    variant="standard"
                    ariaLabel="Close receipt preview"
                    onClick={() => setPreview(null)}
                  />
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
    </div>
  );
};
