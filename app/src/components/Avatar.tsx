// A 5 × 5 pixel mark made from an address. The same address always gives the same mark.
const SWATCHES = ["#ffffff", "#e3e5e8", "#c8ccd2"];

/** FNV-1a hash of a text. */
function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    value ^= text.charCodeAt(i);
    value = Math.imul(value, 0x01000193);
  }
  return value >>> 0;
}

export function Avatar({ seed, size = 40 }: { seed: string; size?: number }) {
  const bits = hash(seed);
  const cells: [number, number][] = [];
  // 3 columns × 5 rows. The mark mirrors columns 0 and 1 to columns 4 and 3.
  const filled = (index: number) => ((bits >>> index) & 1) === 1;
  let count = 0;
  for (let i = 0; i < 15; i++) if (filled(i)) count++;
  // Too few or too many pixels make a weak mark. Then use the inverse.
  const invert = count < 5 || count > 11;
  for (let i = 0; i < 15; i++) {
    if (filled(i) === invert) continue;
    const column = i % 3;
    const row = Math.floor(i / 3);
    cells.push([column, row]);
    if (column < 2) cells.push([4 - column, row]);
  }
  const background = SWATCHES[(bits >>> 15) % SWATCHES.length];
  return (
    <svg
      className="avatar"
      viewBox="0 0 7 7"
      width={size}
      height={size}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect width="7" height="7" fill={background} />
      {cells.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x + 1} y={y + 1} width="1" height="1" fill="#000" />
      ))}
    </svg>
  );
}
