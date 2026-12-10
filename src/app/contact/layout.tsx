import type { Metadata } from "next";
import { DEFAULT_SHARE_IMAGE } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Contact Montaj Panouri Solare & Baterii",
  description:
    "Contactează MontarePanouri.ro pentru oferte de montaj panouri solare și baterii / bancuri de stocare în Arad, Timișoara și Vestul României.",
  alternates: {
    canonical: "/contact",
  },
  openGraph: {
    title: "Contact Montaj Panouri Solare & Baterii",
    description:
      "Telefonează sau scrie-ne pentru o ofertă de montaj panouri solare și stocare.",
    url: "/contact",
    images: [DEFAULT_SHARE_IMAGE],
  },
};

export default function ContactLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
