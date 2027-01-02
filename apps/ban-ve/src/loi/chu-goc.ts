export function chuGoc(d: number): string {
  const g = Math.round(d * 3600) % 1296000, h = (n: number) => String(n).padStart(2, "0");
  return `${Math.floor(g / 3600)}°${h(Math.floor(g / 60) % 60)}′${h(g % 60)}″`;
}
