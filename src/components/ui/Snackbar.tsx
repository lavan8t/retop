import React, { useEffect, useRef } from 'react';
import { createSnackbar, type SnackbarComponent } from 'material';
import { useAppStore, SnackbarData } from '../../store/appStore';
import { ensureMtrlSetup } from '../../utils/mtrlSetup';

export const Snackbar: React.FC<{
  snackbar: SnackbarData;
  onDismiss: () => void;
}> = ({ snackbar, onDismiss }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    ensureMtrlSetup();

    const sb: SnackbarComponent = createSnackbar({
      message: snackbar.message,
      duration: 5000,
      action: snackbar.action?.label,
      position: 'start',
      queueBehavior: 'replace',
      onAction: () => snackbar.action?.onClick(),
      onClose: () => onDismissRef.current(),
    });

    // Render inside the shadow-scoped host rather than document.body so VTOP
    // never receives extension DOM or styles.
    sb.element.setAttribute(
      'role',
      snackbar.type === 'error' ? 'alert' : 'status',
    );
    sb.element.setAttribute(
      'aria-live',
      snackbar.type === 'error' ? 'assertive' : 'polite',
    );
    sb.element.classList.add('mtrl-snackbar--visible');
    sb.element.style.position = 'relative';
    sb.element.style.inset = 'auto';
    sb.element.style.transform = 'none';
    sb.element.style.opacity = '1';
    sb.element.style.pointerEvents = 'auto';
    if (snackbar.type === 'error') {
      sb.element.style.borderLeft = '4px solid var(--mtrl-sys-color-error)';
    } else if (snackbar.type === 'success') {
      sb.element.style.borderLeft = '4px solid var(--mtrl-sys-color-success)';
    }

    host.replaceChildren(sb.element);

    const timer = window.setTimeout(() => onDismissRef.current(), 5000);
    return () => {
      window.clearTimeout(timer);
      try {
        sb.destroy?.();
      } catch {}
      host.replaceChildren();
    };
  }, [snackbar.id, snackbar.message, snackbar.type, snackbar.action]);

  return <div ref={hostRef} className="pointer-events-auto" />;
};

export const SnackbarManager: React.FC = () => {
  const snackbars = useAppStore((s) => s.snackbars);
  const removeSnackbar = useAppStore((s) => s.removeSnackbar);

  useEffect(() => {
    const handleToast = (e: any) => {
      const toastData = e.detail;
      useAppStore.getState().addSnackbar({
        message: toastData.message || toastData.title || 'Something went wrong',
        type:
          toastData.type === 'error'
            ? 'error'
            : toastData.type === 'success'
              ? 'success'
              : 'default',
      });
    };

    window.addEventListener('retop-toast', handleToast);
    return () => window.removeEventListener('retop-toast', handleToast);
  }, []);

  return (
    <div className="fixed bottom-6 left-6 md:bottom-8 md:left-8 z-10000 flex flex-col-reverse gap-2.5 pointer-events-none items-start max-w-[calc(100vw-3rem)]">
      {snackbars.slice(0, 3).map((sb) => (
        <Snackbar
          key={sb.id}
          snackbar={sb}
          onDismiss={() => removeSnackbar(sb.id)}
        />
      ))}
    </div>
  );
};
