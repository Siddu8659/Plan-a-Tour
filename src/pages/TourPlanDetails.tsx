
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { AuthProvider } from '@/hooks/useAuth';
import Header from '@/components/layout/Header';
import TourPlanHeader from '@/components/tour-plan/TourPlanHeader';
import TourPlanItinerary from '@/components/tour-plan/TourPlanItinerary';
import TourPlanInfo from '@/components/tour-plan/TourPlanInfo';
import TourPlanComments from '@/components/tour-plan/TourPlanComments';
import TourPlanRating from '@/components/tour-plan/TourPlanRating';
import { supabase } from '@/integrations/supabase/client';
import { Tables } from '@/integrations/supabase/types';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import SEO from '@/components/seo/SEO';
import { buildCanonical } from '@/lib/seo';
// Agencies removed

type TourPlan = Tables<'tour_plans'> & {
  profiles?: Tables<'profiles'>;
  itinerary_days?: Tables<'itinerary_days'>[];
  businesses?: Array<{
    business_name: string;
    business_type: string;
    business_description: string;
    business_image_url: string;
    business_location: string;
  }>;
};

const TourPlanDetails = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [tourPlan, setTourPlan] = useState<TourPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewTracked, setViewTracked] = useState(false);
  const [activeImage, setActiveImage] = useState<string | null>(null);
  const [isZoomed, setIsZoomed] = useState(false);

  const ensureProfileExists = async (userId: string, email?: string | null, nameHint?: string | null) => {
    try {
      const { data: existing } = await supabase
        .from('profiles')
        .select('id')
        .eq('id', userId)
        .maybeSingle();
      if (!existing) {
        await supabase.from('profiles').insert([
          {
            id: userId,
            email: email ?? null,
            name: nameHint ?? (email ? email.split('@')[0] : null),
          },
        ]);
      }
    } catch (e) {
      // ignore; RLS might restrict inserts if trigger already exists server-side
    }
  };

  useEffect(() => {
    if (!id) {
      navigate('/');
      return;
    }

    fetchTourPlan();
  }, [id, navigate]);

  useEffect(() => {
    if (tourPlan && user && !viewTracked) {
      trackView();
    }
  }, [tourPlan, user, viewTracked]);

  // Set up real-time subscription for tour plan updates and view count
  useEffect(() => {
    if (!id) return;

    const channel = supabase
      .channel(`tour-plan-details-${id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'tour_plans',
          filter: `id=eq.${id}`,
        },
        (payload) => {
          // Update tour plan with new data while preserving profiles and itinerary_days
          setTourPlan(prev => prev ? {
            ...prev,
            ...payload.new,
            profiles: prev.profiles,
            itinerary_days: prev.itinerary_days
          } : null);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tour_plan_ratings',
          filter: `tour_plan_id=eq.${id}`,
        },
        () => {
          // Refetch tour plan data when ratings change to get updated average
          fetchTourPlan();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tour_plan_likes',
          filter: `tour_plan_id=eq.${id}`,
        },
        () => {
          // Refetch tour plan data when likes change to get updated count
          fetchTourPlan();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tour_plan_views',
          filter: `tour_plan_id=eq.${id}`,
        },
        () => {
          // any view change should refresh the plan to update counts
          fetchTourPlan();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id]);

  const fetchTourPlan = async () => {
    try {
      setLoading(true);
      
      // Fetch tour plan with profile and itinerary data
      const { data: tourPlanData, error: tourPlanError } = await supabase
        .from('tour_plans')
        .select(`
          *,
          profiles (*),
          itinerary_days (*)
        `)
        .eq('id', id)
        .eq('is_published', true)
        .single();

      if (tourPlanError) {
        console.error('Error fetching tour plan:', tourPlanError);
        setError('Tour plan not found');
        return;
      }

      // Sort itinerary days by day_number
      if (tourPlanData.itinerary_days) {
        tourPlanData.itinerary_days.sort((a, b) => a.day_number - b.day_number);
      }

      setTourPlan(tourPlanData);

    } catch (err) {
      console.error('Error:', err);
      setError('Failed to load tour plan');
    } finally {
      setLoading(false);
    }
  };

  const trackView = async () => {
    if (!user || !tourPlan) return;

    try {
      await ensureProfileExists(user.id, user.email, user.user_metadata?.name ?? null);
      // Avoid duplicate views per user by checking existence first
      const { data: existing, error: selectError } = await supabase
        .from('tour_plan_views')
        .select('id')
        .eq('user_id', user.id)
        .eq('tour_plan_id', tourPlan.id)
        .maybeSingle();

      if (selectError && selectError.code !== 'PGRST116') {
        console.error('Error checking existing view:', selectError);
      }

      if (!existing) {
        const { error: insertError } = await supabase
          .from('tour_plan_views')
          .insert([{ user_id: user.id, tour_plan_id: tourPlan.id }]);
        if (insertError) {
          console.error('Error inserting view:', insertError);
        }
      }

      setViewTracked(true);
      // Refresh tour plan to reflect updated counts
      setTimeout(() => {
        fetchTourPlan();
      }, 200);
    } catch (error) {
      console.log('View tracking error:', error);
      setViewTracked(true);
    }
  };

  if (loading) {
    return (
      <AuthProvider>
        <div className="min-h-screen bg-gray-50">
          <Header />
          <div className="flex items-center justify-center min-h-[60vh]">
            <Loader2 className="h-8 w-8 animate-spin text-teal-600" />
          </div>
        </div>
      </AuthProvider>
    );
  }

  if (error || !tourPlan) {
    return (
      <AuthProvider>
        <div className="min-h-screen bg-gray-50">
          <Header />
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            <div className="text-center">
              <h1 className="text-2xl font-bold text-gray-900 mb-4">
                {error || 'Tour plan not found'}
              </h1>
              <button
                onClick={() => navigate('/')}
                className="text-teal-600 hover:text-teal-700"
              >
                ← Back to Home
              </button>
            </div>
          </div>
        </div>
      </AuthProvider>
    );
  }

  // Famous Businesses section for array
  const businesses = Array.isArray(tourPlan.businesses) ? tourPlan.businesses : [];

  return (
    <AuthProvider>
      <div className="min-h-screen bg-gray-50">
        <Header />
        <SEO
          title={`${tourPlan.title || 'Tour Plan'} — Plan your trip`}
          description={tourPlan.description || 'View itinerary, destinations, and travel details for this tour plan.'}
          path={`/tour-plan/${tourPlan.id}`}
          schema={[
            {
              '@context': 'https://schema.org',
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: buildCanonical('/') },
                { '@type': 'ListItem', position: 2, name: 'Plans', item: buildCanonical('/plans') },
                { '@type': 'ListItem', position: 3, name: tourPlan.title, item: buildCanonical(`/tour-plan/${tourPlan.id}`) },
              ],
            },
            (tourPlan?.destinations && tourPlan.destinations.length > 0)
              ? {
                  '@context': 'https://schema.org',
                  '@type': 'TouristDestination',
                  name: tourPlan.destinations[0],
                  description: tourPlan.description || undefined,
                }
              : undefined,
            {
              '@context': 'https://schema.org',
              '@type': 'Offer',
              name: tourPlan.title,
              price: tourPlan.estimated_cost || undefined,
              priceCurrency: tourPlan.currency || 'INR',
              availability: 'https://schema.org/InStock',
              url: buildCanonical(`/tour-plan/${tourPlan.id}`),
            },
          ].filter(Boolean)}
        />
        <main id="main-content" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <TourPlanHeader tourPlan={tourPlan} onUpdate={fetchTourPlan} />

          {/* Famous Businesses Highlight Section (array) */}
          {businesses.length > 0 && (
            <section className="mb-8">
              <h2 className="text-2xl font-bold mb-4 text-primary">Famous Businesses</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {businesses.map((biz, idx) => (
                  <div key={idx} className="bg-yellow-50 border-l-4 border-yellow-400 shadow p-4 rounded-lg">
                    <div className="flex items-center mb-2">
                      {biz.business_image_url ? (
                        <button
                          onClick={() => { setActiveImage(biz.business_image_url); setIsZoomed(false); }}
                          aria-label={`Open image for ${biz.business_name}`}
                          className="w-12 h-12 rounded-full mr-3 overflow-hidden border border-yellow-300 focus:outline-none"
                        >
                          <img src={biz.business_image_url} alt={biz.business_name} className="w-full h-full object-cover" loading="lazy" decoding="async" width={48} height={48} />
                        </button>
                      ) : (
                        <div className="w-12 h-12 rounded-full mr-3 bg-yellow-100 flex items-center justify-center text-yellow-400">🏷️</div>
                      )}
                      <div>
                        <div className="font-semibold text-lg text-yellow-800">{biz.business_name}</div>
                        <div className="text-sm text-yellow-600">{biz.business_type}</div>
                      </div>
                    </div>
                    <div className="text-gray-700 mb-1">{biz.business_description}</div>
                    {biz.business_location && (
                      <div className="text-xs text-yellow-700">
                        📍{' '}
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(biz.business_location)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline"
                        >
                          {biz.business_location}
                        </a>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Travel Packages (Agencies) */}
          {/* Agencies UI removed */}

          {/* Image modal */}
          {activeImage && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => { setActiveImage(null); setIsZoomed(false); }}>
              <div className="p-4" onClick={(e) => e.stopPropagation()}>
                <div className="flex justify-end mb-2">
                  <button onClick={() => { setActiveImage(null); setIsZoomed(false); }} className="text-white">Close</button>
                </div>
                <img
                  src={activeImage}
                  alt="business"
                  onClick={() => setIsZoomed(prev => !prev)}
                  className={
                    `rounded-lg shadow-lg object-contain transition-transform duration-200 ${isZoomed ? 'cursor-zoom-out' : 'cursor-zoom-in'}` +
                    (isZoomed ? ' max-w-[95vw] max-h-[95vh] scale-100' : ' w-[60vw] max-w-3xl max-h-[80vh]')
                  }
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mt-8">
            <div className="lg:col-span-2 space-y-8">
              <TourPlanItinerary itineraryDays={tourPlan.itinerary_days || []} />
              <TourPlanComments tourPlanId={tourPlan.id} />
            </div>

            <div className="lg:col-span-1 space-y-6">
              <TourPlanInfo tourPlan={tourPlan} />
              <TourPlanRating 
                tourPlanId={tourPlan.id}
                currentRating={tourPlan.rating ?? 0}
                onRatingUpdate={fetchTourPlan}
              />
            </div>
          </div>
        </main>
      </div>
    </AuthProvider>
  );
};

export default TourPlanDetails;
