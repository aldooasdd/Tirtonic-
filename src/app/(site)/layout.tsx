import Navbar from "@/components/Navbar";
import { ShopCartProvider } from "@/components/ShopCartProvider";
import FloatingWhatsApp from "@/components/FloatingWhatsApp";
import { TirtonicSplash } from "@/components/TirtonicLoader";
import LanjutKatalog from "@/components/LanjutKatalog";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <ShopCartProvider>
      <Navbar />
      {/* navbar is fixed & floating; desktop needs top clearance. Mobile bottom
          clearance lives in the footer (kept black) so no white strip shows below it. */}
      <main className="sm:pt-20">{children}</main>
      <FloatingWhatsApp />
      <TirtonicSplash />
      <LanjutKatalog />
    </ShopCartProvider>
  );
}
