import Image from "next/image";
import Link from "next/link";
import { PAYMENT_LABEL_UK } from "../domain/payment";
import { productMediaUrl } from "../domain/product-media";
import { getCategories, getProduct, listProducts } from "../server/catalog";
import { getDatabase } from "../server/db";
import { storeQuestions, studioInstagram } from "../domain/store-content";
import { getArticles, getInformation } from "../server/storefront-content";
import { publicMetadata } from "../server/seo";
import { stagingDemoEnabled } from "../server/staging-demo";
import { StoreFooter, StoreHeader } from "./store-header";
import { ProductCard } from "./product-card";

export const dynamic = "force-dynamic";

export function generateMetadata() {
  return publicMetadata("Vovkun Gypsum Studio — майстерня гіпсового декору", "/", "Гіпсові вироби Vovkun Gypsum Studio. Каталог, доставка та оплата при отриманні.");
}

export default async function Home() {
  const db = getDatabase();
  const demo = stagingDemoEnabled();
  const [about, articles, home, categories, featured] = await Promise.all([
    getInformation("about"), getArticles(0, 3),
    db?.storePage.findFirst({ where: { slug: "home", publishedAt: { not: null } },
      select: { publishedTitle: true, publishedBody: true, publishedHeroProductSlug: true } }),
    getCategories(),
    listProducts({ query: "", category: "", sort: "", page: 1 }, 4),
  ]);
  const visibleHome = !demo && home?.publishedHeroProductSlug?.startsWith("demo-vovkun-") ? null : home;
  const heroProduct = visibleHome?.publishedHeroProductSlug ? await getProduct(visibleHome.publishedHeroProductSlug) : null;
  const cover = heroProduct?.images[0];
  const collections = categories.slice(0, 3);

  return <>
    <StoreHeader />
    <main>
      <section className="section home-hero">
        <div className={cover ? "shell editorial" : "shell"}>
          <div className="home-hero-copy">
            <p className="store-badge">{demo ? "Демо-колекція майстерні" : "Майстерня гіпсового декору"}</p>
            <h1>{visibleHome?.publishedTitle ?? "Краса, створена руками."}</h1>
            <p className="intro">{visibleHome?.publishedBody ?? "Гіпсові вироби для особливих моментів, творчості та затишку вашого дому."}</p>
            <div className="actions"><Link className="primary" href="/catalog">Перейти до каталогу</Link><span className="store-badge">{PAYMENT_LABEL_UK}</span></div>
          </div>
          {cover && <div className="photo catalog-photo"><Image src={productMediaUrl(cover.id)} alt={cover.alt} fill preload unoptimized />
            {demo && <span className="image-badge">Демо-фото</span>}</div>}
        </div>
      </section>
      {collections.length > 0 && <section id="collections" className="section">
        <div className="shell">
          <div className="home-section-title"><h2><span className="desktop-collections-title">Добірки майстерні</span><span className="mobile-collections-title">Добірки</span></h2><Link href="/catalog">Усі вироби</Link></div>
          <div className="collection-grid">{collections.map(item => <article key={item.slug}>
            <Link className="collection-link" href={`/catalog/${item.slug}`}>
              {item.cover && <div className="photo catalog-photo"><Image src={productMediaUrl(item.cover.id, true)} alt="" fill unoptimized /></div>}
              <div className="card-copy"><h3>{item.name}</h3><span aria-hidden="true">→</span></div>
            </Link>
          </article>)}</div>
        </div>
      </section>}
      {featured.cards.length > 0 && <section className="section home-featured"><div className="shell">
        <div className="home-section-title"><h2>Вибрані позиції</h2><Link href="/catalog">Усі вироби →</Link></div>
        <div className="collection-grid featured-grid">{featured.cards.map(product => <ProductCard key={product.slug} product={product} />)}</div>
      </div></section>}
      <section id="workshop" className="section">
        <div className={demo && cover ? "shell editorial workshop" : "shell"}>
          {demo && cover && <div className="photo catalog-photo"><Image src={productMediaUrl(cover.id)} alt={cover.alt} fill unoptimized /></div>}
          <div><p className="eyebrow">Про майстерню</p><h2>Природна фактура гіпсу без зайвого блиску</h2>
            {about && <p className="intro">{about.body.split("\n\n")[0]}</p>}
            <div className="actions"><Link className="store-badge" href="/about">Детальніше про нас</Link><a href={studioInstagram}>Instagram майстерні</a></div>
          </div>
        </div>
      </section>
      <section id="payment" className="section home-featured"><div className="shell"><h2>Доставка й оплата</h2><div className="collection-grid">
        <article className="card-copy"><h3>Оплата при отриманні</h3><p>Єдиний спосіб оплати — післяплата.</p></article>
        <article className="card-copy"><h3>Доставка у відділення</h3><p>Нова пошта та Укрпошта.</p></article>
        <article className="card-copy"><h3>Вартість доставки</h3><p>Доставка й комісія за післяплату визначаються за тарифами перевізника.</p></article>
      </div><p className="section-link"><Link href="/delivery-payment">Детальніше про доставку й оплату →</Link></p></div></section>
      {articles.length > 0 && <section className="section"><div className="shell">
        <div className="home-section-title"><h2>Блог майстерні</h2><Link href="/blog">Усі статті →</Link></div>
        <div className="editorial-cards">{articles.map(article => <article key={article.slug}>
          <h3><Link href={`/${article.slug}`}>{article.publishedTitle}</Link></h3>
          {article.excerpt && <p>{article.excerpt}</p>}
        </article>)}</div>
      </div></section>}
      <section className="section home-featured"><div className="shell">
        <div className="home-section-title"><h2>Поширені запитання</h2><Link href="/faq">Усі відповіді →</Link></div>
        <div className="store-faq">{storeQuestions.slice(0, 3).map(({ question, answer }) =>
          <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div>
      </div></section>
    </main>
    <StoreFooter />
  </>;
}
