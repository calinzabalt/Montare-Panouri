import type { Metadata } from "next";
import "./globals.css";
import { Inter } from "next/font/google";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import Breadcrumbs from "@/components/layout/Breadcrumbs";
import FloatingWhatsAppButton from "@/components/ui/FloatingWhatsAppButton";
import CookieBanner from "@/components/ui/CookieBanner";
import GoogleAnalytics from "@/components/ui/GoogleAnalytics";
import ScrollToTop from "@/components/layout/ScrollToTop";
import companyData from "@/data/company.json";
import blogData from "@/data/blog.json";
import servicesData from "@/data/services.json";
import { DEFAULT_SHARE_IMAGE } from "@/lib/seo";

const inter = Inter({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(companyData.website),
  title: {
    default: "Montaj Panouri Solare & Baterii la Cheie | MontarePanouri.ro",
    template: "%s | MontarePanouri.ro",
  },
  keywords: [
    "montaj panouri solare",
    "montaj panouri fotovoltaice",
    "baterii stocare",
    "bancuri de stocare",
    "panouri solare Arad",
    "panouri solare Timișoara",
    "montaj panouri Vest România",
    "sisteme hibrid fotovoltaice",
  ],
  authors: [{ name: companyData.name }],
  openGraph: {
    siteName: companyData.name,
    locale: "ro_RO",
    type: "website",
    images: [DEFAULT_SHARE_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    images: [DEFAULT_SHARE_IMAGE.url],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const breadcrumbBlogEntries = blogData.map((entry) => ({
    slug: entry.slug,
    title: entry.title,
  }));

  const breadcrumbServiceEntries = servicesData.map((entry) => ({
    slug: entry.slug,
    title: entry.title,
  }));

  const localBusinessSchema = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "@id": `${companyData.website}/#business`,
    name: companyData.name,
    legalName: companyData.legalName,
    taxID: companyData.cui,
    identifier: companyData.tradeRegister,
    description: companyData.description,
    url: companyData.website,
    telephone: companyData.phone,
    email: companyData.email,
    image: `${companyData.website}/images/panouri-pe-acoperis-tila.jpg`,
    logo: `${companyData.website}/icon.svg`,
    priceRange: "$$",
    areaServed: [
      {
        "@type": "AdministrativeArea",
        name: "Vestul României",
      },
      ...companyData.primaryCities.map((city) => ({
        "@type": "City",
        name: city,
      })),
      {
        "@type": "Country",
        name: "Romania",
      },
    ],
    address: {
      "@type": "PostalAddress",
      streetAddress: "Nr. 84",
      addressLocality: "Zăbalț, Comuna Ususău",
      addressRegion: "Arad",
      addressCountry: "RO",
    },
    openingHoursSpecification: [
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
        opens: "08:00",
        closes: "18:00",
      },
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: "Saturday",
        opens: "09:00",
        closes: "14:00",
      },
    ],
    knowsAbout: companyData.servicesOffered,
  };

  return (
    <html lang="ro">
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(localBusinessSchema) }}
        />
      </head>
      <body className={`${inter.className} antialiased selection:bg-emerald-500 selection:text-white`}>
        <ScrollToTop />
        <Header />
        <Breadcrumbs
          blogEntries={breadcrumbBlogEntries}
          serviceEntries={breadcrumbServiceEntries}
        />
        <main>{children}</main>
        <Footer />
        <FloatingWhatsAppButton />
        <CookieBanner />
        <GoogleAnalytics />
      </body>
    </html>
  );
}
