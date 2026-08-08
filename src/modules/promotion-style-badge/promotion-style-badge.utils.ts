/** ASCII slug for promotion style badges (stored on listings). */
export const slugifyPromotionStyleBadge = (input: string, fallbackSeed = "BADGE") => {
  const ascii = input
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64);

  if (ascii) return ascii;

  const seed = fallbackSeed
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32);

  return `${seed || "BADGE"}_${Date.now().toString(36).toUpperCase()}`.slice(0, 64);
};
