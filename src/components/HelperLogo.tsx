interface HelperLogoProps {
  size?: number;
  className?: string;
}

export function HelperLogo({ size = 24, className = '' }: HelperLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <rect width="32" height="32" rx="8" className="fill-blue-700 dark:fill-blue-600" />
      <path
        d="M8.5 10.5C8.5 9.67 9.17 9 10 9H13.5C14.88 9 16 10.12 16 11.5V22.5C16 21.4 15.1 20.5 14 20.5H10C9.17 20.5 8.5 19.83 8.5 19V10.5Z"
        stroke="white"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path
        d="M23.5 10.5C23.5 9.67 22.83 9 22 9H18.5C17.12 9 16 10.12 16 11.5V22.5C16 21.4 16.9 20.5 18 20.5H22C22.83 20.5 23.5 19.83 23.5 19V10.5Z"
        stroke="white"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
    </svg>
  );
}
