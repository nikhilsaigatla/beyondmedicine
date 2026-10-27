export const mapHeatScale = [
  { min: 1, label: "1", color: "#D5EEE4" },
  { min: 2, label: "2–4", color: "#5EC9B5" },
  { min: 5, label: "5–9", color: "#38BDF8" },
  { min: 10, label: "10–24", color: "#A78BFA" },
  { min: 25, label: "25+", color: "#FBBF78" },
] as const;

export const emptyMapColor = "rgba(158, 197, 171, 0.24)";

export function getMapHeatColor(count: number) {
  for (let index = mapHeatScale.length - 1; index >= 0; index -= 1) {
    if (count >= mapHeatScale[index].min) return mapHeatScale[index].color;
  }
  return emptyMapColor;
}
