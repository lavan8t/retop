import React, { useEffect, useRef } from 'react';
import {
  createButton,
  createIconButton,
  createFab,
  createExtendedFab,
  createSwitch,
  createCheckbox,
  createSelect,
  createButtonGroup,
  createLoadingIndicator,
  createTooltip,
  type ButtonComponent,
  type ButtonVariant,
  type IconButtonComponent,
  type FabComponent,
  type FabVariant,
  type ExtendedFabComponent,
  type ExtendedFabVariant,
  type SwitchComponent,
  type CheckboxComponent,
  type SelectComponent,
  type SelectOption,
  type ButtonGroupComponent,
  type LoadingIndicatorComponent,
  type TooltipComponent,
} from 'material';
import { ensureMtrlSetup, mtrlIconMarkup } from '../../utils/mtrlSetup';

const useMountHost = (
  create: (host: HTMLElement) => {
    element: HTMLElement;
    destroy?: () => void;
    lifecycle?: { destroy?: () => void };
  },
  deps: React.DependencyList,
) => {
  const hostRef = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    ensureMtrlSetup();
    const host = hostRef.current;
    if (!host) return;
    const instance = create(host);
    host.replaceChildren(instance.element);
    return () => {
      if (typeof instance.destroy === 'function') instance.destroy();
      else instance.lifecycle?.destroy?.();
      host.replaceChildren();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return hostRef;
};

export interface MtrlButtonProps {
  text?: string;
  icon?: string;
  iconFilled?: boolean;
  variant?: ButtonVariant;
  size?: 'xs' | 's' | 'm' | 'l' | 'xl';
  shape?: 'round' | 'square';
  disabled?: boolean;
  type?: 'button' | 'submit' | 'reset';
  ariaLabel?: string;
  title?: string;
  className?: string;
  style?: React.CSSProperties;
  onClick?: (e: MouseEvent) => void;
}

export const MtrlButton: React.FC<MtrlButtonProps> = ({
  text,
  icon,
  iconFilled,
  variant = 'filled',
  size = 's',
  shape = 'round',
  disabled = false,
  type = 'button',
  ariaLabel,
  title,
  className = '',
  style,
  onClick,
}) => {
  const instRef = useRef<ButtonComponent | null>(null);
  const onClickRef = useRef(onClick);
  onClickRef.current = onClick;

  const hostRef = useMountHost(() => {
    const btn = createButton({
      variant,
      size,
      shape,
      disabled,
      text: text ?? '',
      icon: icon ? mtrlIconMarkup(icon, iconFilled) : undefined,
      ariaLabel,
      type,
      class: className,
    });
    if (title) btn.element.title = title;
    btn.element.addEventListener('click', (e) => onClickRef.current?.(e));
    instRef.current = btn;
    return btn;
  }, [variant, size, shape, type, icon, iconFilled, className]);

  useEffect(() => {
    const btn = instRef.current;
    if (!btn) return;
    if (text !== undefined) btn.text.setText(text);
    if (disabled) btn.disabled.disable();
    else btn.disabled.enable();
    if (ariaLabel) btn.element.setAttribute('aria-label', ariaLabel);
    if (title !== undefined) btn.element.title = title;
  }, [text, disabled, ariaLabel, title]);

  return (
    <span ref={hostRef} className="inline-flex items-center" style={style} />
  );
};

export interface MtrlIconButtonProps {
  icon: string;
  selectedIcon?: string;
  filled?: boolean;
  toggle?: boolean;
  selected?: boolean;
  disabled?: boolean;
  variant?: 'standard' | 'filled' | 'tonal' | 'outlined';
  size?: 'xs' | 's' | 'm' | 'l' | 'xl';
  ariaLabel: string;
  title?: string;
  id?: string;
  className?: string;
  style?: React.CSSProperties;
  tooltip?: string;
  onClick?: (e: MouseEvent) => void;
  onMouseEnter?: (e: MouseEvent) => void;
  onToggle?: (selected: boolean) => void;
}

export const MtrlIconButton: React.FC<MtrlIconButtonProps> = ({
  icon,
  selectedIcon,
  filled = true,
  toggle = false,
  selected = false,
  disabled = false,
  variant = 'standard',
  size = 's',
  ariaLabel,
  title,
  id,
  className = '',
  style,
  tooltip,
  onClick,
  onMouseEnter,
  onToggle,
}) => {
  const instRef = useRef<IconButtonComponent | null>(null);
  const tipRef = useRef<TooltipComponent | null>(null);
  const onClickRef = useRef(onClick);
  const onEnterRef = useRef(onMouseEnter);
  const onToggleRef = useRef(onToggle);
  onClickRef.current = onClick;
  onEnterRef.current = onMouseEnter;
  onToggleRef.current = onToggle;

  const hostRef = useMountHost(
    (host) => {
      const btn = createIconButton({
        variant,
        size,
        disabled,
        toggle,
        selected,
        icon: mtrlIconMarkup(icon, filled),
        selectedIcon: selectedIcon
          ? mtrlIconMarkup(selectedIcon, true)
          : undefined,
        ariaLabel,
        class: className,
      });
      if (id) btn.element.id = id;
      if (title) btn.element.title = title;
      btn.element.addEventListener('click', (e) => {
        onClickRef.current?.(e);
        if (toggle && onToggleRef.current) {
          onToggleRef.current(Boolean((btn as any).isSelected?.()));
        }
      });
      btn.element.addEventListener('mouseenter', (e) =>
        onEnterRef.current?.(e),
      );
      instRef.current = btn;
      if (tooltip) {
        const tip = createTooltip({
          target: btn.element,
          text: tooltip,
          layer: 'top',
        });
        // Mount inside the closed Shadow DOM root so .mtrl-tooltip styles and
        // theme tokens apply (otherwise material appends to document.body).
        const root = host.getRootNode();
        const mountParent =
          root instanceof ShadowRoot
            ? (root.querySelector('#retop-root') as HTMLElement | null) || root
            : document.getElementById('retop-root') || document.body;
        mountParent.appendChild(tip.element);
        tipRef.current = tip;
      }
      return {
        element: btn.element,
        destroy: () => {
          tipRef.current?.element?.remove();
          tipRef.current?.destroy?.();
          tipRef.current = null;
          btn.destroy?.();
          instRef.current = null;
        },
      };
    },
    [variant, size, toggle, icon, selectedIcon, filled, id, className],
  );

  useEffect(() => {
    const btn = instRef.current;
    if (!btn) return;
    if (disabled) btn.disabled.disable();
    else btn.disabled.enable();
    if (toggle) {
      btn.element.setAttribute('aria-pressed', String(selected));
      (btn as any).setSelected?.(selected);
    }
    btn.element.setAttribute('aria-label', ariaLabel);
    if (title !== undefined) btn.element.title = title;
  }, [disabled, toggle, selected, ariaLabel, title]);

  useEffect(() => {
    if (tipRef.current && tooltip !== undefined) {
      (tipRef.current as any).setText?.(tooltip);
    }
  }, [tooltip]);

  return (
    <span
      ref={hostRef}
      className="inline-flex items-center justify-center shrink-0"
      style={style}
    />
  );
};

export interface MtrlFabProps {
  icon: string;
  label?: string;
  extended?: boolean;
  variant?: FabVariant | ExtendedFabVariant;
  size?: 'small' | 'default' | 'medium' | 'large';
  ariaLabel: string;
  title?: string;
  className?: string;
  style?: React.CSSProperties;
  onClick?: (e: MouseEvent) => void;
}

export const MtrlFab: React.FC<MtrlFabProps> = ({
  icon,
  label,
  extended = false,
  variant = 'primary-container',
  size = 'small',
  ariaLabel,
  title,
  className = '',
  style,
  onClick,
}) => {
  const onClickRef = useRef(onClick);
  onClickRef.current = onClick;

  const hostRef = useMountHost(() => {
    const inst: FabComponent | ExtendedFabComponent = extended
      ? createExtendedFab({
          variant: variant as ExtendedFabVariant,
          size: size === 'default' ? 'small' : (size as any),
          icon: mtrlIconMarkup(icon),
          text: label || ariaLabel,
          ariaLabel,
          class: className,
        })
      : createFab({
          variant: variant as FabVariant,
          size,
          icon: mtrlIconMarkup(icon),
          ariaLabel,
          class: className,
        });
    if (title) inst.element.title = title;
    inst.element.addEventListener('click', (e) => onClickRef.current?.(e));
    return inst;
  }, [extended, variant, size, icon, label, ariaLabel, title, className]);

  return (
    <span
      ref={hostRef}
      className={
        extended ? 'flex w-full' : 'inline-flex items-center justify-center'
      }
      style={style}
    />
  );
};

export interface MtrlSwitchProps {
  selected?: boolean;
  disabled?: boolean;
  label?: string;
  ariaLabel?: string;
  className?: string;
  style?: React.CSSProperties;
  onChange?: (checked: boolean) => void;
}

export const MtrlSwitch: React.FC<MtrlSwitchProps> = ({
  selected = false,
  disabled = false,
  label,
  ariaLabel,
  className = '',
  style,
  onChange,
}) => {
  const instRef = useRef<SwitchComponent | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const hostRef = useMountHost(() => {
    const sw = createSwitch({
      checked: selected,
      disabled,
      label,
      ariaLabel: ariaLabel || label || 'Toggle',
      class: className,
    });
    sw.element.addEventListener('click', (e) => e.stopPropagation());
    sw.on('change', () => {
      onChangeRef.current?.(sw.isChecked());
    });
    instRef.current = sw;
    return sw;
  }, [label, ariaLabel, className]);

  useEffect(() => {
    const sw = instRef.current;
    if (!sw) return;
    if (sw.isChecked() !== selected) sw.setValue(selected);
    if (disabled) sw.disable();
    else sw.enable();
  }, [selected, disabled]);

  return (
    <span ref={hostRef} className="inline-flex items-center" style={style} />
  );
};

export interface MtrlCheckboxProps {
  checked?: boolean;
  disabled?: boolean;
  label?: string;
  className?: string;
  onChange?: (checked: boolean) => void;
}

export const MtrlCheckbox: React.FC<MtrlCheckboxProps> = ({
  checked = false,
  disabled = false,
  label,
  className = '',
  onChange,
}) => {
  const instRef = useRef<CheckboxComponent | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const hostRef = useMountHost(() => {
    const cb = createCheckbox({
      checked,
      disabled,
      label,
      class: className,
    });
    cb.on('change', () => onChangeRef.current?.(cb.isChecked()));
    instRef.current = cb;
    return cb;
  }, [label, className]);

  useEffect(() => {
    const cb = instRef.current;
    if (!cb) return;
    if (cb.isChecked() !== checked) cb.setValue(checked);
    if (disabled) cb.disable();
    else cb.enable();
  }, [checked, disabled]);

  return <span ref={hostRef} className="inline-flex items-center" />;
};

export interface MtrlSelectProps {
  options: SelectOption[];
  value?: string;
  label?: string;
  placeholder?: string;
  disabled?: boolean;
  variant?: 'outlined' | 'filled' | 'baseline';
  density?: 'default' | 'compact';
  className?: string;
  style?: React.CSSProperties;
  onChange: (value: string) => void;
}

const selectOptionsKey = (options: SelectOption[]): string =>
  options
    .map(
      (opt) =>
        `${opt.id}\0${opt.text}\0${opt.disabled ? 1 : 0}\0${opt.icon ?? ''}`,
    )
    .join('\n');

export const MtrlSelect: React.FC<MtrlSelectProps> = ({
  options,
  value = '',
  label,
  placeholder,
  disabled = false,
  variant = 'outlined',
  density = 'default',
  className = '',
  style,
  onChange,
}) => {
  const instRef = useRef<SelectComponent | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const lastOptionsKeyRef = useRef('');

  const hostRef = useMountHost(() => {
    const initialOptions = optionsRef.current;
    const initialValue =
      value && initialOptions.some((o) => o.id === value) ? value : undefined;

    const sel = createSelect({
      variant,
      density,
      label: label || '',
      ariaLabel: placeholder || label || 'Select...',
      value: initialValue,
      options: initialOptions,
      disabled,
      layer: 'top',
      class: `w-full ${className}`,
      menu: {
        variant: 'vertical',
        density: -3,
        targetSize: 'compact',
        maxHeight: '320px',
      },
      on: {
        change: (event) => {
          if (event.value != null) onChangeRef.current(event.value);
        },
      },
    });
    lastOptionsKeyRef.current = selectOptionsKey(initialOptions);
    instRef.current = sel;
    return sel;
  }, [variant, density, label, placeholder, className]);

  useEffect(() => {
    const sel = instRef.current;
    if (!sel) return;
    const nextKey = selectOptionsKey(options);
    if (nextKey !== lastOptionsKeyRef.current) {
      sel.setOptions(options);
      lastOptionsKeyRef.current = nextKey;
    }
    const hasMatch = Boolean(value && options.some((o) => o.id === value));
    const currentVal = sel.getValue() ?? '';
    if (hasMatch && currentVal !== value) {
      sel.setValue(value);
    } else if (!hasMatch && currentVal !== '') {
      sel.clear();
    }
    if (disabled) sel.disable();
    else sel.enable();
  }, [options, value, disabled]);

  return (
    <span ref={hostRef} className={`block w-full ${className}`} style={style} />
  );
};

export interface MtrlButtonGroupOption<T extends string> {
  value: T;
  label: string;
  icon?: string;
  text?: string;
}

export function MtrlButtonGroup<T extends string>({
  ariaLabel,
  options,
  value,
  onChange,
  size = 'm',
  variant = 'tonal',
  allowEmpty = false,
  className = '',
}: {
  ariaLabel: string;
  options: readonly MtrlButtonGroupOption<T>[];
  value: T | null;
  onChange: (next: T) => void;
  size?: 'xs' | 's' | 'm' | 'l' | 'xl';
  variant?: 'filled' | 'tonal' | 'outlined' | 'text' | 'elevated';
  allowEmpty?: boolean;
  className?: string;
}) {
  const instRef = useRef<ButtonGroupComponent | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const valueRef = useRef(value);
  valueRef.current = value;

  const hostRef = useMountHost(() => {
    const group = createButtonGroup({
      kind: 'connected',
      selection: 'single',
      size,
      variant,
      ariaLabel,
      class: className,
      buttons: options.map((opt) => ({
        id: opt.value,
        value: opt.value,
        text: opt.text,
        icon: opt.icon ? mtrlIconMarkup(opt.icon) : undefined,
        selectedIcon: opt.icon ? mtrlIconMarkup(opt.icon, true) : undefined,
        ariaLabel: opt.label,
        selected: value !== null && opt.value === value,
      })),
    });
    group.on('change', (ev) => {
      if (typeof ev?.value === 'string' && ev.value) {
        onChangeRef.current(ev.value as T);
      } else if (valueRef.current !== null) {
        // Keep the active selection on re-tap so toggles never clear unexpectedly.
        queueMicrotask(() => {
          const cur = valueRef.current;
          if (cur !== null && group.getValue() !== cur) {
            group.select(cur);
          }
        });
      }
    });
    instRef.current = group;
    return group;
  }, [
    ariaLabel,
    size,
    variant,
    allowEmpty,
    className,
    options.map((o) => `${o.value}:${o.icon ?? ''}:${o.text ?? ''}`).join('|'),
  ]);

  useEffect(() => {
    const group = instRef.current;
    if (!group) return;
    const current = group.getValue();
    if (value === null) {
      if (typeof current === 'string' && current) {
        group.deselect(current);
      }
      return;
    }
    if (current !== value) {
      group.select(value);
    }
  }, [value]);

  return (
    <span ref={hostRef} className={`inline-flex items-center ${className}`} />
  );
}

export interface MtrlActionButtonGroupItem {
  id: string;
  icon?: string;
  text?: string;
  ariaLabel: string;
  disabled?: boolean;
}

export function MtrlActionButtonGroup({
  ariaLabel,
  items,
  onAction,
  size = 's',
  variant = 'tonal',
  className = '',
}: {
  ariaLabel: string;
  items: readonly MtrlActionButtonGroupItem[];
  onAction: (id: string, index: number) => void;
  size?: 'xs' | 's' | 'm' | 'l' | 'xl';
  variant?: 'filled' | 'tonal' | 'outlined' | 'text' | 'elevated';
  className?: string;
}) {
  const instRef = useRef<ButtonGroupComponent | null>(null);
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const hostRef = useMountHost(() => {
    const group = createButtonGroup({
      kind: 'connected',
      selection: 'none',
      size,
      variant,
      ariaLabel,
      class: className,
      buttons: itemsRef.current.map((item) => ({
        id: item.id,
        value: item.id,
        text: item.text,
        icon: item.icon ? mtrlIconMarkup(item.icon) : undefined,
        ariaLabel: item.ariaLabel,
        disabled: item.disabled,
      })),
    });
    group.on('click', (ev) => {
      const idx = ev?.index;
      const item = typeof idx === 'number' ? itemsRef.current[idx] : undefined;
      if (item) onActionRef.current(item.id, idx);
    });
    instRef.current = group;
    return group;
  }, [
    ariaLabel,
    size,
    variant,
    className,
    items.map((i) => `${i.id}:${i.icon ?? ''}:${i.text ?? ''}`).join('|'),
  ]);

  useEffect(() => {
    const group = instRef.current;
    if (!group) return;
    items.forEach((item, idx) => {
      if (item.disabled) group.disableButton(idx);
      else group.enableButton(idx);
      const btn = group.getButton(idx);
      if (btn) btn.element.setAttribute('aria-label', item.ariaLabel);
    });
  }, [items]);

  return (
    <span ref={hostRef} className={`inline-flex items-center ${className}`} />
  );
}

export interface MtrlLoadingIndicatorProps {
  /** Width and height in pixels (24 to 240, default 24). */
  size?: number;
  contained?: boolean;
  ariaLabel?: string;
  className?: string;
}

export const MtrlLoadingIndicator: React.FC<MtrlLoadingIndicatorProps> = ({
  size = 24,
  contained = false,
  ariaLabel = 'Loading',
  className = '',
}) => {
  const instRef = useRef<LoadingIndicatorComponent | null>(null);

  const hostRef = useMountHost(() => {
    const indicator = createLoadingIndicator({
      size,
      contained,
      ariaLabel,
      class: className,
    });
    instRef.current = indicator;
    return indicator;
  }, [size, contained, className]);

  useEffect(() => {
    const indicator = instRef.current;
    if (!indicator) return;
    indicator.setLabel(ariaLabel);
    indicator.setSize(size);
  }, [ariaLabel, size]);

  return (
    <span
      ref={hostRef}
      className={`inline-flex items-center justify-center ${className}`}
    />
  );
};
