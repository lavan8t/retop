import { MtrlIconButton } from '../mtrl';

/**
 * Icon-only action with its required accessible name, tooltip and Material 3 states.
 */
export const M3eIconAction = ({
  icon,
  label,
  onClick,
  disabled = false,
  variant = 'standard',
}: {
  icon: string;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  variant?: 'standard' | 'filled' | 'tonal' | 'outlined';
}) => (
  <MtrlIconButton
    icon={icon}
    ariaLabel={label}
    title={label}
    onClick={onClick}
    disabled={disabled}
    variant={variant}
    size="s"
  />
);
