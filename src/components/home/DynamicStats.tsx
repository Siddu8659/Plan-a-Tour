
import React, { useState, useEffect } from 'react';
import { Star } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

const DynamicStats = () => {
  const [stats, setStats] = useState({
    totalPlans: 0,
    totalTravelers: 0,
    averageRating: 0,
    totalViews: 0,
  });

  useEffect(() => {
    fetchStats();
    
    // Set up real-time subscriptions for dynamic updates
    const channel = supabase
      .channel('stats-updates')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tour_plans',
        },
        () => {
          fetchStats();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tour_plan_ratings',
        },
        () => {
          fetchStats();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tour_plan_views',
        },
        () => {
          fetchStats();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const fetchStats = async () => {
    try {
      // Get total published tour plans
      const { count: plansCount } = await supabase
        .from('tour_plans')
        .select('*', { count: 'exact', head: true })
        .eq('is_published', true);

      // Get total unique travelers (users with at least one published plan)
      const { data: travelers } = await supabase
        .from('tour_plans')
        .select('user_id')
        .eq('is_published', true);

      const uniqueTravelers = new Set(travelers?.map(t => t.user_id) || []).size;

      // Get average rating from tour_plan_ratings table
      const { data: ratingsData } = await supabase
        .from('tour_plan_ratings')
        .select('rating');

      let averageRating = 0;
      if (ratingsData && ratingsData.length > 0) {
        const totalRating = ratingsData.reduce((sum, rating) => sum + rating.rating, 0);
        averageRating = totalRating / ratingsData.length;
      }

      // Get total unique views
      const { count: viewsCount } = await supabase
        .from('tour_plan_views')
        .select('*', { count: 'exact', head: true });

      setStats({
        totalPlans: plansCount || 0,
        totalTravelers: uniqueTravelers,
        averageRating: Math.round(averageRating * 10) / 10,
        totalViews: viewsCount || 0,
      });
    } catch (error) {
      console.error('Error fetching stats:', error);
      // Keep default values on error
    }
  };

  const formatNumber = (num: number) => {
    if (num >= 1000) {
      return (num / 1000).toFixed(1) + 'K+';
    }
    return num.toString() + '+';
  };

  return (
    <div className="grid grid-cols-3 gap-8 max-w-lg mx-auto">
      <div className="text-center">
        <div className="text-2xl sm:text-3xl font-bold text-white">
          {formatNumber(stats.totalPlans)}
        </div>
        <div className="text-gray-300 text-sm sm:text-base">Travel Plans</div>
      </div>
      <div className="text-center">
        <div className="text-2xl sm:text-3xl font-bold text-white">
          {formatNumber(stats.totalTravelers)}
        </div>
        <div className="text-gray-300 text-sm sm:text-base">Travelers</div>
      </div>
      <div className="text-center">
        <div className="flex items-center justify-center mb-1">
          <Star className="h-5 w-5 text-yellow-400 fill-current" />
          <span className="text-2xl sm:text-3xl font-bold text-white ml-1">
            {stats.averageRating}
          </span>
        </div>
        <div className="text-gray-300 text-sm sm:text-base">Rating</div>
      </div>
    </div>
  );
};

export default DynamicStats;
