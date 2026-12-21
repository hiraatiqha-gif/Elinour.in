"use client";

import { useState, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import SearchBar from "@/components/Shop/SearchBar";
import FilterBar from "@/components/Shop/FilterBar";
import ProductGrid from "@/components/Shop/ProductGrid";
import { filterProductList } from "@/lib/productHelpers";
import styles from "@/components/Shop/shop.module.css";

export default function ShopContent({ products, categories }) {
  const searchParams = useSearchParams();
  const [searchQuery, setSearchQuery] = useState(searchParams.get("search") || "");
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get("category") || "");
  const [selectedTag, setSelectedTag] = useState(searchParams.get("tag") || "");

  const filteredProducts = useMemo(() => {
    return filterProductList(products, {
      category: selectedCategory,
      tag: selectedTag,
      search: searchQuery,
      inStock: true,
    });
  }, [products, searchQuery, selectedCategory, selectedTag]);

  return (
    <div className={styles.shopContainer}>
      <div className={styles.shopHeader}>
        <h1 className={styles.shopTitle}>Our Collection</h1>
        <p className={styles.shopSubtitle}>
          Explore our curated selection of luxury jewelry pieces
        </p>
      </div>

      <SearchBar value={searchQuery} onSearch={setSearchQuery} />

      <FilterBar
        categories={categories}
        selectedCategory={selectedCategory}
        onCategoryChange={setSelectedCategory}
        selectedTag={selectedTag}
        onTagChange={setSelectedTag}
      />

      <ProductGrid products={filteredProducts} />
    </div>
  );
}
