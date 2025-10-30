import React from 'react';
import TripDashboard from '@/components/trip/TripDashboard';
import Header from '@/components/layout/Header';
import SEO from '@/components/seo/SEO';
import { buildCanonical } from '@/lib/seo';

const TripDashboardPage: React.FC = () => (
  <div className="min-h-screen bg-gray-50">
    <Header />
    <SEO
      title="Trip dashboard"
      description="View your trip timeline, tasks, and shared items."
      path="/trip-dashboard"
      noIndex
      schema={{
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: buildCanonical('/') },
          { '@type': 'ListItem', position: 2, name: 'Trip Dashboard', item: buildCanonical('/trip-dashboard') },
        ],
      }}
    />
    <main id="main-content" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <TripDashboard />
    </main>
  </div>
);

export default TripDashboardPage;
