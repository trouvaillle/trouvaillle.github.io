import { Head } from "vite-react-ssg";
import { absoluteUrl, site } from "../../site.config";

type PageHeadProps = {
  title?: string;
  description?: string;
  pathname: string;
  type?: "website" | "article";
  published?: string;
  noindex?: boolean;
};

export function PageHead({
  title,
  description = site.description,
  pathname,
  type = "website",
  published,
  noindex = false,
}: PageHeadProps) {
  const fullTitle = title ? `${title} — ${site.title}` : site.title;
  const canonical = absoluteUrl(pathname);

  return (
    <Head>
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={canonical} />
      {noindex ? <meta name="robots" content="noindex, follow" /> : null}
      <meta property="og:site_name" content={site.title} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:type" content={type} />
      <meta property="og:url" content={canonical} />
      <meta property="og:locale" content="ko_KR" />
      <meta name="twitter:card" content="summary" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={description} />
      {published ? <meta property="article:published_time" content={published} /> : null}
      <script type="application/ld+json">
        {JSON.stringify(
          type === "article"
            ? {
                "@context": "https://schema.org",
                "@type": "BlogPosting",
                headline: title,
                datePublished: published,
                url: canonical,
                author: { "@type": "Person", name: site.author.name },
                publisher: { "@type": "Organization", name: site.title },
              }
            : {
                "@context": "https://schema.org",
                "@type": "WebSite",
                name: site.title,
                url: site.url,
                author: { "@type": "Person", name: site.author.name },
              },
        )}
      </script>
    </Head>
  );
}
