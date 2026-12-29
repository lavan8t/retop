import React, { useState, useEffect, useRef } from 'react';
import { createDialog, type DialogComponent } from 'material';
import { getAppRoot } from '../../utils/bridge';
import { ensureMtrlSetup } from '../../utils/mtrlSetup';

export interface AlertDialogOptions {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  /** Destructive actions use the M3 error tonal role. */
  variant?: 'default' | 'error';
}

type DialogState = AlertDialogOptions & {
  resolve: (value: boolean) => void;
};

type InternalDialogState = DialogState | null;

let globalSetDialog: ((state: InternalDialogState) => void) | null = null;
let globalPendingResolve: ((value: boolean) => void) | null = null;

/**
 * Programmatically display a Material 3 Expressive alert / confirm dialog box.
 */
export function showAlertDialog(
  options: string | AlertDialogOptions,
): Promise<boolean> {
  const opts: AlertDialogOptions =
    typeof options === 'string' ? { message: options } : options;

  return new Promise<boolean>((resolve) => {
    if (globalSetDialog) {
      globalSetDialog({
        title: opts.title || 'Alert',
        message: opts.message,
        confirmText: opts.confirmText || 'OK',
        cancelText: opts.cancelText,
        variant: opts.variant || 'default',
        resolve,
      });
    } else {
      globalPendingResolve = resolve;
      window.dispatchEvent(
        new CustomEvent('retop-show-alert-dialog', {
          detail: { ...opts, resolve },
        }),
      );
    }
  });
}

/**
 * Global Alert Dialog Manager using `material` `createDialog` inside the closed
 * Shadow DOM (`layer: 'top'`, `container: getAppRoot()`).
 */
export const AlertDialogManager: React.FC = () => {
  const [dialog, setDialog] = useState<InternalDialogState>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const instRef = useRef<DialogComponent | null>(null);

  useEffect(() => {
    const rememberFocus = () => {
      returnFocusRef.current = document.activeElement as HTMLElement;
    };

    globalSetDialog = (st) => {
      rememberFocus();
      setDialog(st);
    };

    const handleEvent = (e: any) => {
      if (e.detail) {
        rememberFocus();
        setDialog({
          title: e.detail.title || 'Alert',
          message: e.detail.message,
          confirmText: e.detail.confirmText || 'OK',
          cancelText: e.detail.cancelText,
          variant: e.detail.variant || 'default',
          resolve: e.detail.resolve || globalPendingResolve || (() => {}),
        });
      }
    };

    window.addEventListener('retop-show-alert-dialog', handleEvent);
    return () => {
      globalSetDialog = null;
      window.removeEventListener('retop-show-alert-dialog', handleEvent);
    };
  }, []);

  useEffect(() => {
    if (!dialog || typeof document === 'undefined') return;
    const container = getAppRoot();
    if (!container) return;

    ensureMtrlSetup();

    let settled = false;
    const settle = (confirmed: boolean) => {
      if (settled) return;
      settled = true;
      dialog.resolve(confirmed);
      returnFocusRef.current?.focus();
      setDialog(null);
    };

    const isDestructive = dialog.variant === 'error';
    const buttons = [
      ...(dialog.cancelText
        ? [
            {
              text: dialog.cancelText,
              variant: 'text',
              closeDialog: true,
              onClick: () => settle(false),
            },
          ]
        : []),
      {
        text: dialog.confirmText || 'OK',
        variant: 'filled',
        closeDialog: true,
        autofocus: true,
        attributes: isDestructive
          ? {
              style:
                'background-color: var(--mtrl-sys-color-error); color: var(--mtrl-sys-color-on-error);',
            }
          : undefined,
        onClick: () => settle(true),
      },
    ];

    const instance = createDialog({
      title: dialog.title || 'Alert',
      content: '',
      role: dialog.cancelText ? 'dialog' : 'alertdialog',
      size: 'small',
      layer: 'top',
      container,
      closeOnOverlayClick: !dialog.cancelText,
      closeOnEscape: true,
      buttons,
      on: {
        close: () => settle(false),
      },
    });

    // Populate message safely via textContent so untrusted text is never parsed as HTML.
    const contentEl = instance.element.querySelector('.mtrl-dialog__content');
    if (contentEl) {
      contentEl.textContent = dialog.message;
      (contentEl as HTMLElement).style.whiteSpace = 'pre-wrap';
    }

    instRef.current = instance;
    instance.open();

    return () => {
      try {
        instance.close();
      } catch {}
      try {
        instance.destroy();
      } catch {}
      instRef.current = null;
    };
  }, [dialog]);

  return null;
};
