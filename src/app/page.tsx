"use client";

import { useState } from "react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import Hero from "@/components/sections/Hero";
import About from "@/components/sections/About";
import FeaturedProducts from "@/components/sections/FeaturedProducts";
import CustomCake from "@/components/sections/CustomCake";
import WhyChooseUs from "@/components/sections/WhyChooseUs";
import Gallery from "@/components/sections/Gallery";
import Testimonials from "@/components/sections/Testimonials";
import OrderForm from "@/components/sections/OrderForm";
import Location from "@/components/sections/Location";
import FinalCTA from "@/components/sections/FinalCTA";

export default function Home() {
  const [selectedProduct, setSelectedProduct] = useState<string>("");

  const handleProductSelect = (productName: string) => {
    setSelectedProduct(productName);
  };

  return (
    <>
      <Navbar />
      <main id="main-content">
        <Hero />
        <About />
        <FeaturedProducts onSelectProduct={handleProductSelect} />
        <CustomCake />
        <WhyChooseUs />
        <Gallery />
        <Testimonials />
        <OrderForm selectedProduct={selectedProduct} />
        <Location />
        <FinalCTA />
      </main>
      <Footer />
    </>
  );
}
