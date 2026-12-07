export const products = [
  { slug: "tysha", name: "Скульптура «Тиша»", category: "Гіпсові фігурки", kopecks: 125000 },
  { slug: "arka", name: "Підсвічник «Арка»", category: "Декор", kopecks: 89000 },
  { slug: "tatsa", name: "Гіпсова таця", category: "Декор", kopecks: 148000 },
  { slug: "nabir", name: "Подарунковий набір", category: "Подарунки", kopecks: 165000 },
] as const;

const formatter = new Intl.NumberFormat("uk-UA", { style: "currency", currency: "UAH", maximumFractionDigits: 2, minimumFractionDigits: 0 });
export const money = (kopecks: number) => formatter.format(kopecks / 100);
