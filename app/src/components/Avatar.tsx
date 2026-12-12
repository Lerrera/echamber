// A generated avatar. The same address always gives the same colors.

/** FNV-1a hash of a string. The result is a 32-bit unsigned integer. */
function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    value ^= text.charCodeAt(i);
    value = Math.imul(value, 0x01000193);
  }
  return value >>> 0;
}

export function Avatar(props: { seed: string; name?: string; size?: number }) {
  const { seed, name, size = 40 } = props;
  const value = hash(seed);
  const hue1 = value % 360;
  const hue2 = (hue1 + 40 + ((value >>> 9) % 80)) % 360;
  const angle = (value >>> 17) % 360;
  const letter = name?.trim().charAt(0).toUpperCase() ?? "";
  return (
    <span
      className="avatar"
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.42,
        background: `linear-gradient(${angle}deg, hsl(${hue1} 70% 58%), hsl(${hue2} 75% 42%))`,
      }}
    >
      {letter}
    </span>
  );
}
