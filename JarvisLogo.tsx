interface JarvisLogoProps {
  size?: number;
  className?: string;
}

export function JarvisLogo({ size = 28, className = "" }: JarvisLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle cx="16" cy="16" r="13.5" stroke="rgba(56, 189, 248, 0.35)" strokeWidth="1.5" />
      <path
        d="M16 4.5A11.5 11.5 0 1 1 6.15 21.9"
        stroke="#38BDF8"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="16" cy="16" r="5" stroke="#E2E8F0" strokeWidth="1.75" />
      <circle cx="16" cy="16" r="1.8" fill="#38BDF8" />
    </svg>
  );
}
