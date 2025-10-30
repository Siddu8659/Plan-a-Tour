
import React from 'react';
import { Helmet } from 'react-helmet-async';
import { AuthProvider } from '@/hooks/useAuth';
import Header from '@/components/layout/Header';
import HeroSection from '@/components/home/HeroSection';
const FeaturedDestinations = React.lazy(() => import('@/components/home/FeaturedDestinations'));
const HowItWorks = React.lazy(() => import('@/components/home/HowItWorks'));
import SEO from '@/components/seo/SEO';
import { SITE_META } from '@/lib/seo';
const FAQ = React.lazy(() => import('@/components/home/FAQ'));

const Index = () => {
  return (
    <AuthProvider>
      <div className="min-h-screen bg-white">
        <SEO
          title="Plan your trip with custom itineraries"
          description="Plan your trip, discover destinations, join travel communities, and create affordable, custom travel packages with Plan a Tour."
          path="/"
          schema={[
            {
              '@context': 'https://schema.org',
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_META.url + '/' },
              ],
            },
            {
              '@context': 'https://schema.org',
              '@type': 'FAQPage',
              mainEntity: [
                {
                  '@type': 'Question',
                  name: 'How do I plan a custom trip?',
                  acceptedAnswer: {
                    '@type': 'Answer',
                    text: 'Use the Create Plan tool to add destinations, dates, budget, and activities. Save and share your itinerary with friends or communities.',
                  },
                },
                {
                  '@type': 'Question',
                  name: 'Is Plan a Tour free to use?',
                  acceptedAnswer: {
                    '@type': 'Answer',
                    text: 'Yes, you can create and manage travel plans for free. Additional features may be added over time.',
                  },
                },
              ],
            },
          ]}
            />
           {/* Google Search Console verification: only on Home */}
           <Helmet>
             <meta name="google-site-verification" content="8kJXrLfQOKC_d7BZ6TtrId6MgAHyTNr6g_Pei0GyV8Y" />
           </Helmet>
        <Header />
        <main id="main-content">
          <HeroSection />
          <React.Suspense fallback={<div className="py-16 text-center text-gray-500">Loading…</div>}>
            <FeaturedDestinations />
          </React.Suspense>
          <React.Suspense fallback={<div className="py-8 text-center text-gray-500">Loading…</div>}>
            <HowItWorks />
          </React.Suspense>
          <React.Suspense fallback={<div className="py-8 text-center text-gray-500">Loading…</div>}>
            <FAQ />
          </React.Suspense>
        </main>
        
        {/* Footer */}
        <footer className="bg-gray-900 text-white py-12">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
              <div>
                <div className="flex items-center space-x-2 mb-4">
                  <div className="w-8 h-8 bg-gradient-to-r from-teal-600 to-orange-500 rounded-lg flex items-center justify-center">
                    <span className="text-white font-bold text-sm">PT</span>
                  </div>
                  <span className="text-xl font-bold" data-i18n="planATour">Plan a Tour</span>
                </div>
                <p className="text-gray-400">
                  Your ultimate travel planning companion. Create, share, and discover amazing travel experiences.
                </p>
              </div>
              
              <div>
                <h3 className="font-semibold mb-4" data-i18n="discover">Explore</h3>
                <ul className="space-y-2 text-gray-400">
                  <li><a href="/discover" className="hover:text-white transition-colors">Destinations</a></li>
                  <li><a href="/plans" className="hover:text-white transition-colors">Travel Plans</a></li>
                  <li><a href="/discover" className="hover:text-white transition-colors">Popular Routes</a></li>
                  <li><a href="/communities" className="hover:text-white transition-colors">Travel Tips</a></li>
                </ul>
              </div>
              
              <div>
                <h3 className="font-semibold mb-4" data-i18n="communities">Community</h3>
                <ul className="space-y-2 text-gray-400">
                  <li><a href="/communities" className="hover:text-white transition-colors">Travel Stories</a></li>
                  <li><a href="/communities" className="hover:text-white transition-colors">Forums</a></li>
                  <li><a href="/communities" className="hover:text-white transition-colors">Travel Buddies</a></li>
                  <li><a href="/discover" className="hover:text-white transition-colors">Events</a></li>
                </ul>
              </div>
              
              <div>
                <h3 className="font-semibold mb-4" data-i18n="language">Support</h3>
                <ul className="space-y-2 text-gray-400">
                  <li><a href="#" className="hover:text-white transition-colors">Help Center</a></li>
                  <li><a href="#" className="hover:text-white transition-colors">Contact Us</a></li>
                  <li><a href="#" className="hover:text-white transition-colors">Privacy Policy</a></li>
                  <li><a href="#" className="hover:text-white transition-colors">Terms of Service</a></li>
                </ul>
              </div>
            </div>
            
            <div className="border-t border-gray-800 mt-8 pt-8 text-center text-gray-400">
              <p data-i18n="planATour">&copy; 2024 Plan a Tour. All rights reserved.</p>
            </div>
          </div>
        </footer>
      </div>
    </AuthProvider>
  );
};

export default Index;
