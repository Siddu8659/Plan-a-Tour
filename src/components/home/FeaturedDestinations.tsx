
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Star, Users, Clock, TrendingUp } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Tables } from '@/integrations/supabase/types';
import TourPlanCard from '@/components/tour-plan/TourPlanCard';

type TourPlan = Tables<'tour_plans'> & {
  profiles?: {
    name: string | null;
    profile_picture_url: string | null;
  } | null;
};

const FeaturedDestinations = () => {
  const navigate = useNavigate();
  const [topRatedPlans, setTopRatedPlans] = useState<TourPlan[]>([]);
  const [mostLikedPlans, setMostLikedPlans] = useState<TourPlan[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchFeaturedPlans();
  }, []);

  const fetchFeaturedPlans = async () => {
    try {
      // Fetch top rated plans
      const { data: topRated, error: ratedError } = await supabase
        .from('tour_plans')
        .select(`
          *,
          profiles (name, profile_picture_url)
        `)
        .eq('is_published', true)
        .not('rating', 'is', null)
        .order('rating', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(4);

      if (ratedError) {
        console.error('Error fetching top rated plans:', ratedError);
      } else {
        setTopRatedPlans(topRated || []);
      }

      // Fetch most liked plans
      const { data: mostLiked, error: likedError } = await supabase
        .from('tour_plans')
        .select(`
          *,
          profiles (name, profile_picture_url)
        `)
        .eq('is_published', true)
        .not('likes_count', 'is', null)
        .order('likes_count', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(4);

      if (likedError) {
        console.error('Error fetching most liked plans:', likedError);
      } else {
        setMostLikedPlans(mostLiked || []);
      }

    } catch (error) {
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCardClick = (tourPlanId: string) => {
    navigate(`/tour-plan/${tourPlanId}`);
  };

  const getCategoryFromTripType = (tripType: string | null) => {
    const categories: { [key: string]: string } = {
      'Solo': 'Adventure',
      'Couple': 'Romance',
      'Family': 'Family',
      'Group': 'Group Travel'
    };
    return categories[tripType || 'Solo'] || 'Travel';
  };

  const renderTourPlanCard = (destination: TourPlan, showBadge?: string) => (
    <TourPlanCard 
      key={destination.id} 
      plan={destination} 
      showBadge={showBadge}
    />
  );

  if (loading) {
    return (
      <section className="py-16 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl font-bold text-gray-900 mb-4">
              Featured Travel Plans
            </h2>
            <p className="text-lg text-gray-600 max-w-2xl mx-auto">
              Discover hand-picked itineraries created by experienced travelers
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[...Array(4)].map((_, index) => (
              <div key={index} className="bg-white rounded-lg shadow-sm h-80 animate-pulse">
                <div className="h-48 bg-gray-200 rounded-t-lg"></div>
                <div className="p-4 space-y-3">
                  <div className="h-4 bg-gray-200 rounded w-3/4"></div>
                  <div className="h-3 bg-gray-200 rounded w-1/2"></div>
                  <div className="h-3 bg-gray-200 rounded w-2/3"></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  // Combine both arrays and deduplicate
  const allPlans = [...topRatedPlans, ...mostLikedPlans];
  const uniquePlans = allPlans.filter((plan, index, self) => 
    index === self.findIndex(p => p.id === plan.id)
  ).slice(0, 8);

  return (
    <section className="py-16 bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-12">
          <h2 className="text-3xl sm:text-4xl font-bold text-gray-900 mb-4">
            Featured Travel Plans
          </h2>
          <p className="text-lg text-gray-600 max-w-2xl mx-auto">
            Discover top-rated and most-loved itineraries from our community
          </p>
        </div>

        {/* Top Rated Section */}
        {topRatedPlans.length > 0 && (
          <div className="mb-12">
            <h3 className="text-2xl font-bold text-gray-900 mb-6 flex items-center">
              <TrendingUp className="h-6 w-6 mr-2 text-teal-600" />
              Top Rated Plans
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {topRatedPlans.slice(0, 4).map((plan) => renderTourPlanCard(plan, 'rating'))}
            </div>
          </div>
        )}

        {/* Most Liked Section */}
        {mostLikedPlans.length > 0 && (
          <div>
            <h3 className="text-2xl font-bold text-gray-900 mb-6 flex items-center">
              <Users className="h-6 w-6 mr-2 text-orange-500" />
              Most Liked Plans
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {mostLikedPlans.slice(0, 4).map((plan) => renderTourPlanCard(plan, 'likes'))}
            </div>
          </div>
        )}

        {/* Fallback if no plans */}
        {topRatedPlans.length === 0 && mostLikedPlans.length === 0 && (
          <div className="text-center py-12">
            <p className="text-gray-500 text-lg">No featured plans available yet.</p>
            <p className="text-gray-400 mt-2">Be the first to create and share your travel experience!</p>
          </div>
        )}
      </div>
    </section>
  );
};

export default FeaturedDestinations;
