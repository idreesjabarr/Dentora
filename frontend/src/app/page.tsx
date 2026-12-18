import { AudienceSections } from "@/components/marketing/AudienceSections";
import { CapabilitiesSection } from "@/components/marketing/CapabilitiesSection";
import { CtaSection } from "@/components/marketing/CtaSection";
import { Footer } from "@/components/marketing/Footer";
import { Header } from "@/components/marketing/Header";
import { Hero } from "@/components/marketing/Hero";
import { PlatformSection } from "@/components/marketing/PlatformSection";
import { SkipLink } from "@/components/layout/SkipLink";

export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col bg-paper">
      <SkipLink />
      <Header />
      <main id="main-content" className="flex-1">
        <Hero />
        <PlatformSection />
        <AudienceSections />
        <CapabilitiesSection />
        <CtaSection />
      </main>
      <Footer />
    </div>
  );
}
