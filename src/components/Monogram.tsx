interface MonogramProps {
  size?: "sm" | "lg";
}

/**
 * Geometric D monogram set in Cormorant Garamond inside a matte 1px Platinum hairline.
 */
export function Monogram({ size = "sm" }: MonogramProps) {
  if (size === "lg") {
    return (
      <div
        aria-hidden="true"
        className="flex h-16 w-16 items-center justify-center border"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--hairline-strong)",
          borderRadius: "var(--radius-md)",
        }}
      >
        <span
          className="font-display select-none text-[38px] leading-none font-medium"
          style={{ color: "var(--accent-gold)" }}
        >
          D
        </span>
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="flex h-7 w-7 shrink-0 items-center justify-center border"
      style={{
        backgroundColor: "var(--bg-canvas)",
        borderColor: "var(--hairline-strong)",
        borderRadius: "var(--radius-sm)",
      }}
    >
      <span
        className="font-display select-none text-[18px] leading-none font-medium"
        style={{ color: "var(--accent-gold)" }}
      >
        D
      </span>
    </div>
  );
}
