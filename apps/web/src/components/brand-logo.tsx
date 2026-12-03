import Image from "next/image";

interface BrandLogoProps {
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: { icon: 28, text: "text-lg" },
  md: { icon: 34, text: "text-xl" },
  lg: { icon: 44, text: "text-2xl" },
} as const;

export function BrandLogo({
  size = "md",
  showWordmark = true,
  className = "",
}: BrandLogoProps) {
  const dims = SIZE_MAP[size];

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <Image
        src="/brand/logo-mark.png"
        alt="ParrotRank"
        width={dims.icon}
        height={dims.icon}
        priority
        className="shrink-0 object-contain drop-shadow-[0_2px_10px_rgba(134,239,36,0.22)]"
      />
      {showWordmark ? (
        <span
          className={`${dims.text} font-bold tracking-[-0.035em] leading-none`}
        >
          <span className="text-ivory">Parrot</span>
          <span className="text-lime-gradient">Rank</span>
        </span>
      ) : null}
    </span>
  );
}
