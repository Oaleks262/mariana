import { getDatabase } from "../src/server/db.ts";
import { stagingDemoEnabled } from "../src/server/staging-demo.ts";

const catalog = [
  {
    slug: "hipsovi-fihurky", name: "Гіпсові фігурки", code: "FIG", basePrice: 320,
    names: ["Скульптура «Тиша»", "Фігурка «Хмаринка»", "Скульптура «Схил»", "Фігурка «Місяць»",
      "Скульптура «Дотик»", "Фігурка «Лис»", "Скульптура «Хвиля»", "Фігурка «Зайчик»", "Скульптура «Обрій»", "Фігурка «Гірка»"],
  },
  {
    slug: "dekor", name: "Декор", code: "DEC", basePrice: 390,
    names: ["Підсвічник «Арка»", "Таця «Бухта»", "Ваза «Форма №4»", "Підставка «Хвиля»",
      "Таця «Крапля»", "Декоративна чаша «Тихий ранок»", "Підставка «Пелюстка»", "Ваза «Дюна»", "Таця «Півмісяць»", "Декоративна панель «Ритм»"],
  },
  {
    slug: "podarunky", name: "Подарунки", code: "GFT", basePrice: 660,
    names: ["Набір «Ботаніка»", "Набір «Ранковий»", "Набір «Затишок»", "Набір «Теплий пісковик»",
      "Набір «Північ»", "Набір «Лляний»", "Набір «Дві форми»", "Набір «Гірський берег»", "Набір «Світла кімната»", "Набір «Творча пауза»"],
  },
] as const;

if (!stagingDemoEnabled()) throw new Error("Демодані дозволені лише в окремій базі vovkun_stage з STORE_STAGING_DEMO=1.");
const db = getDatabase()!;
const homeTitle = "Краса, створена руками.";
const homeBody = "Скульптурні вироби з натурального гіпсу з матовою фактурою та теплим денним світлом.";

try {
  await db.$transaction(async (tx) => {
    const existing = await tx.product.count({ where: { NOT: { slug: { startsWith: "demo-vovkun-" } } } });
    const homepage = await tx.storePage.findUnique({ where: { slug: "home" }, select: { draftHeroProductSlug: true } });
    if (existing || (homepage && !homepage.draftHeroProductSlug?.startsWith("demo-vovkun-"))) {
      throw new Error("У базі є справжній каталог або головна сторінка. Імпорт зупинено.");
    }

    for (const [group, category] of catalog.entries()) {
      const record = await tx.category.upsert({ where: { slug: category.slug }, update: {}, create: { slug: category.slug, name: category.name } });
      for (const [position, name] of category.names.entries()) {
        const number = group * 10 + position + 1;
        const slug = `demo-vovkun-${category.code.toLowerCase()}-${position + 1}`;
        const sku = `DEMO-${category.code}-${String(position + 1).padStart(2, "0")}`;
        const description = `${name} з демонстраційної гіпсової колекції. Матова поверхня кольору алебастру. Орієнтовні габарити ${8 + position} × ${10 + position} см. Зображення ілюстративне.`;
        const data = { categoryId: record.id, name, description, status: "PUBLISHED" as const };
        const product = await tx.product.upsert({ where: { slug }, update: data, create: { slug, ...data } });
        const variant = {
          name: "Алебастровий · стандарт", priceKopecks: (category.basePrice + position * 55) * 100,
          availableQuantity: 5 + (number % 12), active: true,
        };
        await tx.productVariant.upsert({ where: { sku }, update: variant, create: { productId: product.id, sku, ...variant } });
        for (const [index, imageNumber] of [number, 100 + number, 200 + number, 300 + number].entries()) {
          const imageId = `d0000000-0000-4000-8d00-${String(imageNumber).padStart(12, "0")}`;
          await tx.productImage.upsert({ where: { id: imageId }, update: { removedAt: null }, create: {
            id: imageId, productId: product.id, width: 1200, height: 800, position: index,
            alt: "Ілюстративна композиція з білого гіпсового декору",
          } });
        }
      }
    }

    const home = {
      draftTitle: homeTitle, draftBody: homeBody, publishedTitle: homeTitle, publishedBody: homeBody,
      publishedAt: new Date(), draftHeroProductSlug: "demo-vovkun-fig-1", publishedHeroProductSlug: "demo-vovkun-fig-1",
    };
    await tx.storePage.upsert({ where: { slug: "home" }, update: home, create: { slug: "home", ...home } });
  }, { maxWait: 20_000, timeout: 120_000 });
  console.log("Заповнено 3 категорії по 10 демонстраційних товарів.");
} finally {
  await db.$disconnect();
}
