import Navbar from "@/components/Navbar/navbar"
import Hero from "@/components/Hero/hero";
import ProductShowcase from "@/components/Showcase/ProductShowcase";
import Reviews from "@/components/Reviews/reviews";
import FAQ from "@/components/FAQ/faq";
import WornByCustomers from "@/components/WornByCustomers/wornByCustomers";
import Footer from "@/components/Footer/footer";
import { getProductsByTag } from "@/lib/products";

export default async function Home() {
  const newArrivals = (await getProductsByTag("new-arrival")).slice(0, 4);
  const bestsellers = (await getProductsByTag("bestseller")).slice(0, 4);

  return (
    <main>
      <Navbar />
      <Hero />
      <ProductShowcase
        title="New Arrivals"
        products={newArrivals}
        badgeLabel="New"
      />
      <ProductShowcase
        title="Best Sellers"
        products={bestsellers}
        badgeLabel="Bestseller"
        alt
      />
      <Reviews />
      <FAQ />
      <WornByCustomers />
      <Footer />
    </main>
  );
}