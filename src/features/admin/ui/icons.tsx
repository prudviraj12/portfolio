/** The few signs the dashboard needs. Always decorative: the control next to them carries the name. */
function Sign({ d, size = 20 }: { d: string; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} />
    </svg>
  );
}

export const UpIcon = () => <Sign d="M12 19V5.5M6 11l6-6 6 6" />;
export const DownIcon = () => <Sign d="M12 5v13.5M6 13l6 6 6-6" />;
export const PlusIcon = () => <Sign d="M12 5.5v13M5.5 12h13" />;
export const CloseIcon = () => <Sign d="m6.5 6.5 11 11m0-11-11 11" />;
export const MenuIcon = () => <Sign d="M4.5 7.5h15M4.5 12h15M4.5 16.5h15" />;
export const BackIcon = () => <Sign d="M19 12H5.5M11 6l-6 6 6 6" size={18} />;
export const NewTabIcon = () => <Sign d="M9 6.5h8.5V15M17 7 6.5 17.5" size={16} />;
export const ChevronIcon = () => <Sign d="m7 10 5 5 5-5" />;

export const InfoIcon = () => <Sign d="M12 11v5.5M12 7.6v.2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />;
export const SuccessIcon = () => <Sign d="m8 12.3 2.7 2.7L16 9.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />;
export const WarningIcon = () => <Sign d="M12 10v4.5M12 17.3v.1M12 3.8 2.8 19.7h18.4L12 3.8Z" />;
export const ErrorIcon = () => (
  <Sign d="M12 7.5v5.5M12 16.3v.1M8.3 3h7.4L21 8.3v7.4L15.7 21H8.3L3 15.7V8.3L8.3 3Z" />
);
