export const storePages = {
  about: "Про майстерню",
  "delivery-payment": "Доставка й оплата",
  returns: "Повернення",
  contacts: "Контакти",
  faq: "Поширені запитання",
  privacy: "Політика конфіденційності",
  "terms-of-use": "Правила користування",
  "public-offer": "Публічна оферта",
} as const;

export type StorePageSlug = keyof typeof storePages;
export const isStorePage = (slug: unknown): slug is StorePageSlug =>
  typeof slug === "string" && Object.hasOwn(storePages, slug);

export const isArticleSlug = (value: unknown): value is string =>
  typeof value === "string" && value.length <= 64 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);

export const isContentKey = (value: unknown): value is string =>
  value === "home" || isStorePage(value) || (typeof value === "string" && value.startsWith("blog/") && isArticleSlug(value.slice(5)));
