import React from 'react';
import { Helmet } from 'react-helmet-async';
import { SITE_META } from '@/lib/seo';

const SiteSchema: React.FC = () => {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'TravelAgency',
    name: SITE_META.name,
    url: SITE_META.url,
    sameAs: [
      'https://twitter.com/plana_tour'
    ],
    image: SITE_META.socialImage,
    description: SITE_META.defaultDescription,
    offers: {
      '@type': 'OfferCatalog',
      name: 'Custom travel packages',
    },
  };
  return (
    <Helmet>
      <script type="application/ld+json">{JSON.stringify(data)}</script>
    </Helmet>
  );
};

export default SiteSchema;
