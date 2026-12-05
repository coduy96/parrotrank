import Image from "next/image";

interface BrandLogoProps {
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
  priority?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: { icon: 24, text: "text-[16px]" },
  md: { icon: 30, text: "text-lg" },
  lg: { icon: 38, text: "text-2xl" },
} as const;

export function BrandLogo({
  size = "md",
  showWordmark = true,
  priority = true,
  className = "",
}: BrandLogoProps) {
  const dims = SIZE_MAP[size];

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <Image
        src="/brand/logo-mark.png"
        alt={showWordmark ? "" : "ParrotRank"}
        aria-hidden={showWordmark ? true : undefined}
        width={dims.icon}
        height={dims.icon}
        sizes={`${dims.icon}px`}
        priority={priority}
        decoding="async"
        className="shrink-0 object-contain grayscale-[20%] brightness-95"
      />
      {showWordmark ? (
        <span
          className={`${dims.text} font-semibold tracking-[-0.035em] leading-none`}
        >
          <span className="text-ink">Parrot</span>
          <span className="text-ink-muted">Rank</span>
        </span>
      ) : null}
    </span>
  );
}
