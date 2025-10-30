import React from 'react';
import { Helmet } from 'react-helmet-async';
import { SITE_META, buildCanonical } from '@/lib/seo';

type SEOProps = {
  title?: string;
  description?: string;
  path?: string; // current pathname
  image?: string;
  noIndex?: boolean;
  schema?: object | object[]; // JSON-LD
};

export const SEO: React.FC<SEOProps> = ({
  title,
  description,
  path = '/',
  image,
  noIndex = false,
  schema,
}) => {
  const canonical = buildCanonical(path);
  const pageTitle = title ? SITE_META.titleTemplate.replace('%s', title) : SITE_META.defaultTitle;
  const desc = description || SITE_META.defaultDescription;
  const img = image || SITE_META.socialImage;
  const jsonLd = Array.isArray(schema) ? schema : schema ? [schema] : [];

  return (
    <Helmet prioritizeSeoTags>
      <title>{pageTitle}</title>
      <meta name="description" content={desc} />
      <link rel="canonical" href={canonical} />
      {noIndex && <meta name="robots" content="noindex,nofollow" />}

      {/* Open Graph */}
      <meta property="og:type" content="website" />
      <meta property="og:title" content={pageTitle} />
      <meta property="og:description" content={desc} />
      <meta property="og:url" content={canonical} />
      <meta property="og:site_name" content={SITE_META.name} />
      <meta property="og:image" content={img} />

      {/* Twitter */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:site" content={SITE_META.twitter} />
      <meta name="twitter:title" content={pageTitle} />
      <meta name="twitter:description" content={desc} />
      <meta name="twitter:image" content={img} />

      {/* JSON-LD */}
      {jsonLd.map((obj, idx) => (
        <script key={idx} type="application/ld+json">{JSON.stringify(obj)}</script>
      ))}
    </Helmet>
  );
};

export default SEO;
