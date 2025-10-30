import React from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
const Index = React.lazy(() => import('./pages/Index'));
const TourPlanDetails = React.lazy(() => import('./pages/TourPlanDetails'));
const AuthPageWrapper = React.lazy(() => import('./pages/AuthPageWrapper'));
const Discover = React.lazy(() => import('./pages/Discover'));
const TravelPlans = React.lazy(() => import('./pages/TravelPlans'));
const TravelPartners = React.lazy(() => import('./pages/TravelPartners'));
const PartnerListingDetails = React.lazy(() => import('./pages/PartnerListingDetails'));
// Agencies removed
const CreatePlan = React.lazy(() => import('./pages/CreatePlan'));
const Profile = React.lazy(() => import('./pages/Profile'));
const NotFound = React.lazy(() => import('./pages/NotFound'));
const TripDashboardPage = React.lazy(() => import('./pages/TripDashboard'));
const ForgotPassword = React.lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = React.lazy(() => import('./pages/ResetPassword'));
import AuthRecoveryRedirect from "@/components/auth/AuthRecoveryRedirect";
import Communities from "./pages/Communities";
import CommunityDetails from "./pages/CommunityDetails";
import UserProfile from "./pages/UserProfile";
import DirectChat from "./pages/DirectChat";
import Inbox from "./pages/Inbox";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import FloatingSOS from "@/components/safety/FloatingSOS";
import EmergencyPanel from "@/components/safety/EmergencyPanel";
import { Helmet } from 'react-helmet-async';
import { SITE_META } from '@/lib/seo';
import GA4 from '@/components/analytics/GA4';
import SiteSchema from '@/components/seo/SiteSchema';
import { useI18n, applyTranslationsToDOM } from './i18n';


const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <TooltipProvider>
        <AuthProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
          {/* Global default SEO */}
          <Helmet prioritizeSeoTags>
            <title>{SITE_META.defaultTitle}</title>
            <meta name="description" content={SITE_META.defaultDescription} />
            <meta name="theme-color" content="#0f766e" />
            <link rel="manifest" href="/manifest.webmanifest" />
            <meta property="og:site_name" content={SITE_META.name} />
          </Helmet>
          <AuthRecoveryRedirect />
          {/* Global SOS */}
          <GlobalSafety />
          <GA4 />
          <SiteSchema />
          <I18nRouteSync />
          {/* Skip link for accessibility */}
          <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 bg-white text-black p-2 rounded">Skip to content</a>
          <React.Suspense fallback={<div role="status" aria-live="polite" className="p-6">Loading…</div>}>
          <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/discover" element={<Discover />} />
          <Route path="/plans" element={<ProtectedRoute><TravelPlans /></ProtectedRoute>} />
          <Route path="/partners" element={<TravelPartners />} />
          <Route path="/partners/:listingId" element={<PartnerListingDetails />} />
          {/* Agencies routes removed */}
          <Route path="/create-plan" element={<ProtectedRoute><CreatePlan /></ProtectedRoute>} />
          <Route path="/edit-plan/:id" element={<ProtectedRoute><CreatePlan /></ProtectedRoute>} />
          <Route path="/tour-plan/:id" element={<TourPlanDetails />} />
          <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
          <Route path="/auth" element={<AuthPageWrapper />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/communities" element={<ProtectedRoute><Communities /></ProtectedRoute>} />
          <Route path="/communities/:id" element={<ProtectedRoute><CommunityDetails /></ProtectedRoute>} />
          <Route path="/messages" element={<ProtectedRoute><Inbox /></ProtectedRoute>} />
          <Route path="/users/:id" element={<ProtectedRoute><UserProfile /></ProtectedRoute>} />
          <Route path="/chat/:userId" element={<ProtectedRoute><DirectChat /></ProtectedRoute>} />
          <Route path="/trip-dashboard" element={<ProtectedRoute><TripDashboardPage /></ProtectedRoute>} />
          {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes>
        </React.Suspense>
        
          </BrowserRouter>
        </AuthProvider>
      </TooltipProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;

const GlobalSafety: React.FC = () => {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <FloatingSOS onClick={() => setOpen(true)} />
      <EmergencyPanel open={open} onOpenChange={setOpen} />
    </>
  );
};

// Re-apply DOM translations on route changes (for elements using data-i18n)
const I18nRouteSync: React.FC = () => {
  const location = useLocation();
  const { translations } = useI18n();
  React.useEffect(() => {
    try { applyTranslationsToDOM(translations); } catch {}
  }, [location.pathname, translations]);
  return null;
};
