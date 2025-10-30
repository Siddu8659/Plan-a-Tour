import React, { useState, useEffect } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Star, Heart, Clock, MapPin, Eye, Users } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Tables } from '@/integrations/supabase/types';
import { useNavigate } from 'react-router-dom';

interface TourPlanProfile {
  name: string | null;
  profile_picture_url: string | null;
}

type TourPlan = Tables<'tour_plans'> & {
  profiles?: TourPlanProfile | null;
  group_size?: number | null;
  family_size?: number | null;
};

interface TourPlanCardProps {
  plan: TourPlan;
  showBadge?: string;
  showAuthor?: boolean;
  showStats?: boolean;
}

const TourPlanCard: React.FC<TourPlanCardProps> = ({ 
  plan, 
  showBadge, 
  showAuthor = true, 
  showStats = true 
}) => {
  const navigate = useNavigate();
  const [currentPlan, setCurrentPlan] = useState(plan);
  const [avgRating, setAvgRating] = useState<number>(plan.rating ?? 0);
  const [likesCount, setLikesCount] = useState<number>(plan.likes_count || 0);
  const [viewsCount, setViewsCount] = useState<number>(plan.views_count || 0);

  // Set up real-time subscription for this specific tour plan
  useEffect(() => {
    const channel = supabase
      .channel(`tour-plan-card-${plan.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'tour_plans',
          filter: `id=eq.${plan.id}`,
        },
        (payload) => {
          // Update the plan data with new values
          setCurrentPlan(prev => ({
            ...prev,
            ...payload.new,
            profiles: prev.profiles // Keep the profiles data
          }));
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tour_plan_ratings',
          filter: `tour_plan_id=eq.${plan.id}`,
        },
        () => {
          fetchAverageRating();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tour_plan_likes',
          filter: `tour_plan_id=eq.${plan.id}`,
        },
        () => {
          fetchLikesCount();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tour_plan_views',
          filter: `tour_plan_id=eq.${plan.id}`,
        },
        () => {
          fetchViewsCount();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [plan.id]);

  // Update local state when prop changes
  useEffect(() => {
    setCurrentPlan(plan);
    setAvgRating(plan.rating ?? 0);
    setLikesCount(plan.likes_count || 0);
    setViewsCount(plan.views_count || 0);
  }, [plan]);

  const fetchAverageRating = async () => {
    try {
      const { data, error, count } = await supabase
        .from('tour_plan_ratings')
        .select('rating', { count: 'exact' })
        .eq('tour_plan_id', plan.id);

      if (!error) {
        const rows = Array.isArray(data) ? data : [] as { rating: number }[];
        const total = count ?? rows.length;
        const sum = rows.reduce((acc: number, r: any) => acc + r.rating, 0);
        const avg = total > 0 ? sum / total : 0;
        setAvgRating(avg);
      }
    } catch (e) {
      // ignore
    }
  };

  // Initial average rating load
  useEffect(() => {
    fetchAverageRating();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan.id]);

  const fetchLikesCount = async () => {
    try {
      const { count, error } = await supabase
        .from('tour_plan_likes')
        .select('id', { count: 'exact', head: true })
        .eq('tour_plan_id', plan.id);
      if (!error) {
        setLikesCount(count ?? 0);
      }
    } catch (e) {
      // ignore
    }
  };

  // Initial likes count load
  useEffect(() => {
    fetchLikesCount();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan.id]);

  const fetchViewsCount = async () => {
    try {
      const { count, error } = await supabase
        .from('tour_plan_views')
        .select('id', { count: 'exact', head: true })
        .eq('tour_plan_id', plan.id);
      if (!error) {
        setViewsCount(count ?? 0);
      }
    } catch (e) {
      // ignore
    }
  };

  // Initial views count load
  useEffect(() => {
    fetchViewsCount();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan.id]);

  const handleCardClick = () => {
    navigate(`/tour-plan/${currentPlan.id}`);
  };

  const getBadgeContent = () => {
    switch (showBadge) {
      case 'rating':
        return `⭐ ${avgRating > 0 ? avgRating.toFixed(1) : '0.0'}`;
      case 'likes':
        return `❤️ ${likesCount}`;
      case 'views':
        return `👁️ ${viewsCount}`;
      default:
        return currentPlan.trip_type || 'Travel';
    }
  };

  return (
    <Card 
      className="group cursor-pointer overflow-hidden hover:shadow-xl transition-all duration-300 transform hover:-translate-y-2"
      onClick={handleCardClick}
    >
      <div className="relative overflow-hidden">
        <img
          src={currentPlan.cover_image_url || 'https://images.unsplash.com/photo-1488646953014-85cb44e25828?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80'}
          alt={currentPlan.title}
          className="w-full h-48 object-cover group-hover:scale-110 transition-transform duration-300"
          loading="lazy"
          decoding="async"
        />
        <div className="absolute top-3 left-3">
          <Badge className="bg-white/90 text-gray-900">
            {getBadgeContent()}
          </Badge>
        </div>
        <div className="absolute top-3 right-3 bg-white/90 rounded-full px-3 py-1 flex items-center space-x-1">
          <Star className="h-4 w-4 text-yellow-500 fill-current" />
          <span className="text-sm font-semibold text-gray-900">
            {avgRating > 0 ? avgRating.toFixed(1) : '0.0'}
          </span>
        </div>
      </div>
      <CardContent className="p-4">
        <h3 className="font-bold text-lg mb-2 text-gray-900 group-hover:text-teal-600 transition-colors">
          {currentPlan.title}
        </h3>
        {showStats && (
          <div className="mb-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-y-2 gap-x-4 text-sm text-gray-600">
              <div className="flex items-center gap-1">
                <Clock className="h-4 w-4" />
                <span>{currentPlan.duration_days} days</span>
              </div>
              <div className="flex items-center gap-1">
                <Heart className="h-4 w-4" />
                <span>{likesCount}</span>
              </div>
              <div className="flex items-center gap-1">
                <Eye className="h-4 w-4" />
                <span>{viewsCount}</span>
              </div>
              <div className="flex items-center gap-1">
                <MapPin className="h-4 w-4" />
                <span>{currentPlan.destinations?.length || 0} places</span>
              </div>
            </div>
            {(currentPlan.trip_type === 'Group' && currentPlan.group_size) && (
              <div className="mt-2 text-xs text-gray-600 flex items-center gap-1">
                <Users className="h-3 w-3" />
                <span>Group size: {currentPlan.group_size}</span>
              </div>
            )}
            {(currentPlan.trip_type === 'Family' && currentPlan.family_size) && (
              <div className="mt-2 text-xs text-gray-600 flex items-center gap-1">
                <Users className="h-3 w-3" />
                <span>Family size: {currentPlan.family_size}</span>
              </div>
            )}
          </div>
        )}
        <div className="mb-3">
          <div className="text-sm text-gray-500 mb-1">Starting from</div>
          <div className="text-xl font-bold text-teal-600">
            ₹{currentPlan.estimated_cost?.toLocaleString() || '15,000'}
          </div>
        </div>
        {showAuthor && (
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <img
                src={currentPlan.profiles?.profile_picture_url || 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?ixlib=rb-4.0.3&auto=format&fit=crop&w=32&h=32&q=80'}
                alt="Author"
                className="w-6 h-6 rounded-full"
                loading="lazy"
                decoding="async"
              />
              <span className="text-sm text-gray-600">
                {currentPlan.profiles?.name || 'Anonymous'}
              </span>
            </div>
            <Badge variant="outline" className="text-xs">
              {currentPlan.budget_range}
            </Badge>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default TourPlanCard;