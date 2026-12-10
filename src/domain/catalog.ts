export const products = [
  { slug: "tysha", name: "Скульптура «Тиша»", category: "Гіпсові фігурки", kopecks: 125000 },
  { slug: "arka", name: "Підсвічник «Арка»", category: "Декор", kopecks: 89000 },
  { slug: "tatsa", name: "Гіпсова таця", category: "Декор", kopecks: 148000 },
  { slug: "nabir", name: "Подарунковий набір", category: "Подарунки", kopecks: 165000 },
] as const;

export function money(kopecks: number) {
  const absolute = Math.abs(kopecks);
  const hryvnias = String(Math.trunc(absolute / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
  const fraction = String(absolute % 100).padStart(2, "0").replace(/0+$/, "");
  return `${kopecks < 0 ? "-" : ""}${hryvnias}${fraction ? `,${fraction}` : ""}\u00a0₴`;
}
