import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

const base = { viewBox: "0 0 20 20", fill: "none", "aria-hidden": true } as const;

export function GridIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <rect x="3" y="3" width="5.5" height="5.5" rx="1.2" stroke="currentColor" strokeWidth="1.3" />
      <rect x="11.5" y="3" width="5.5" height="5.5" rx="1.2" stroke="currentColor" strokeWidth="1.3" />
      <rect x="3" y="11.5" width="5.5" height="5.5" rx="1.2" stroke="currentColor" strokeWidth="1.3" />
      <rect x="11.5" y="11.5" width="5.5" height="5.5" rx="1.2" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
}

export function UserIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <circle cx="10" cy="7" r="3.2" stroke="currentColor" strokeWidth="1.3" />
      <path d="M3.8 16.5c.7-3 3.1-4.6 6.2-4.6s5.5 1.6 6.2 4.6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

export function BellIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M5 8.2a5 5 0 0 1 10 0c0 4 1.6 4.8 1.6 4.8H3.4S5 12.2 5 8.2Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M8.3 15.6a1.8 1.8 0 0 0 3.4 0" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

export function ShieldIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M10 2.8 16 5v4.6c0 3.4-2.3 6.1-6 7.6-3.7-1.5-6-4.2-6-7.6V5l6-2.2Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  );
}

export function UsersIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <circle cx="7.2" cy="7.5" r="2.6" stroke="currentColor" strokeWidth="1.3" />
      <path d="M2.6 15.8c.5-2.3 2.3-3.5 4.6-3.5s4.1 1.2 4.6 3.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M12.6 5.2a2.5 2.5 0 0 1 0 4.8M14 12.6c1.7.4 2.9 1.5 3.4 3.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

export function KeyIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <circle cx="6.8" cy="13.2" r="3.3" stroke="currentColor" strokeWidth="1.3" />
      <path d="m9.2 10.8 7-7M13.4 5.8l2.4 2.4M15 4.2l2.2 2.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

export function ListIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M7 5.2h9.5M7 10h9.5M7 14.8h9.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="3.6" cy="5.2" r="0.9" fill="currentColor" />
      <circle cx="3.6" cy="10" r="0.9" fill="currentColor" />
      <circle cx="3.6" cy="14.8" r="0.9" fill="currentColor" />
    </svg>
  );
}

export function ArrowIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M15 10H4.5M9 5.5 4.5 10 9 14.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function LogoutIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M8 3.8H4.8a1 1 0 0 0-1 1v10.4a1 1 0 0 0 1 1H8M12.8 13.2 16 10l-3.2-3.2M16 10H8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function MenuIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M3.5 6h13M3.5 10h13M3.5 14h13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M4.5 4.5l11 11M15.5 4.5l-11 11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function ChevronIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="m5.5 7.5 4.5 4.5 4.5-4.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function BookIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M3.5 4.5c2.2-.6 4.4-.4 6.5.9 2.1-1.3 4.3-1.5 6.5-.9v10.2c-2.2-.6-4.4-.4-6.5.9-2.1-1.3-4.3-1.5-6.5-.9V4.5Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M10 5.4v10.2" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
}

export function ClipboardIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <rect x="4" y="4.5" width="12" height="12.5" rx="1.6" stroke="currentColor" strokeWidth="1.3" />
      <path d="M7.5 3.5h5v2.2h-5V3.5ZM7.5 9h5M7.5 12.3h3.4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ChatIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M3.6 5.2A1.7 1.7 0 0 1 5.3 3.5h9.4a1.7 1.7 0 0 1 1.7 1.7v6.6a1.7 1.7 0 0 1-1.7 1.7H8.4l-3.5 2.8V13.5h-.6a.7.7 0 0 1-.7-.7V5.2Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="m4.5 10.4 3.4 3.4 7.6-7.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M10 4.5v11M4.5 10h11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function TrashIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M4.5 6h11M8 6V4.4h4V6M5.8 6l.7 9.6h7l.7-9.6M8.4 9v4M11.6 9v4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function EditIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="m4 16 1-3.6 8.4-8.4a1.6 1.6 0 0 1 2.3 0l.3.3a1.6 1.6 0 0 1 0 2.3L7.6 15 4 16Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  );
}

export function HeartIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M10 16.2S3.8 12.6 3.8 8.2A3.3 3.3 0 0 1 10 6.3a3.3 3.3 0 0 1 6.2 1.9c0 4.4-6.2 8-6.2 8Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  );
}

export function FlagIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M5.2 3.6v12.8M5.2 4.4h9l-1.8 3 1.8 3h-9" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ClockIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <circle cx="10" cy="10" r="6.6" stroke="currentColor" strokeWidth="1.3" />
      <path d="M10 6.2V10l2.5 1.6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

export function DownloadIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M10 3.8v8.4M6.8 9.2 10 12.4l3.2-3.2M4 15.6h12" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PlayIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <circle cx="10" cy="10" r="6.6" stroke="currentColor" strokeWidth="1.3" />
      <path d="m8.4 7.2 4.2 2.8-4.2 2.8V7.2Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  );
}

export function LockIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <rect x="4.5" y="8.8" width="11" height="7.4" rx="1.4" stroke="currentColor" strokeWidth="1.3" />
      <path d="M7 8.8V7a3 3 0 0 1 6 0v1.8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}
