
import React, { useState, useEffect } from 'react';
import { Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';

interface TourPlanRatingProps {
  tourPlanId: string;
  currentRating: number;
  onRatingUpdate: () => void;
}

const TourPlanRating: React.FC<TourPlanRatingProps> = ({
  tourPlanId,
  currentRating,
  onRatingUpdate,
}) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [userRating, setUserRating] = useState<number>(0);
  const [hoveredRating, setHoveredRating] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [displayRating, setDisplayRating] = useState(currentRating);
  const [ratingsCount, setRatingsCount] = useState<number>(0);

  useEffect(() => {
    if (user) {
      fetchUserRating();
    }
  }, [user, tourPlanId]);

  useEffect(() => {
    setDisplayRating(currentRating);
  }, [currentRating]);

  // Set up real-time subscription for rating updates
  useEffect(() => {
    const channel = supabase
      .channel('tour-plan-ratings-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tour_plan_ratings',
          filter: `tour_plan_id=eq.${tourPlanId}`,
        },
        () => {
          // Refetch updated rating when any rating changes
          fetchUpdatedRating();
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'tour_plans',
          filter: `id=eq.${tourPlanId}`,
        },
        (payload) => {
          // Update rating directly from the tour_plans update
          if (payload.new.rating !== undefined) {
            setDisplayRating(payload.new.rating || 0);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [tourPlanId]);

  // Initial average and count load
  useEffect(() => {
    fetchUpdatedRating();
  }, [tourPlanId]);

  const fetchUserRating = async () => {
    if (!user) return;

    try {
      const { data, error } = await supabase
        .from('tour_plan_ratings')
        .select('rating')
        .eq('user_id', user.id)
        .eq('tour_plan_id', tourPlanId)
        .maybeSingle();

      if (error && error.code !== 'PGRST116') {
        console.error('Error fetching user rating:', error);
        return;
      }

      if (data) {
        setUserRating(data.rating);
      }
    } catch (error) {
      console.error('Error:', error);
    }
  };

  const fetchUpdatedRating = async () => {
    try {
      const { data, error, count } = await supabase
        .from('tour_plan_ratings')
        .select('rating', { count: 'exact' })
        .eq('tour_plan_id', tourPlanId);

      if (!error) {
        const rows = Array.isArray(data) ? data : [] as { rating: number }[];
        const total = count ?? rows.length;
        const sum = rows.reduce((acc: number, r: any) => acc + r.rating, 0);
        const avg = total > 0 ? sum / total : 0;
        setDisplayRating(avg);
        setRatingsCount(total);
      }
    } catch (error) {
      console.error('Error fetching updated rating:', error);
    }
  };

  const handleRating = async (rating: number) => {
    if (!user) {
      toast({
        title: "Sign in required",
        description: "Please sign in to rate this travel plan",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);

    try {
      // Use upsert to handle both insert and update cases
      const { error } = await supabase
        .from('tour_plan_ratings')
        .upsert(
          {
            user_id: user.id,
            tour_plan_id: tourPlanId,
            rating: rating,
            updated_at: new Date().toISOString(),
          },
          {
            onConflict: 'user_id,tour_plan_id'
          }
        );

      if (error) {
        console.error('Error rating tour plan:', error);
        toast({
          title: "Error",
          description: "Failed to submit rating",
          variant: "destructive",
        });
        return;
      }

      setUserRating(rating);
      
      // Wait for database trigger to update and then fetch the latest rating
      setTimeout(async () => {
        await fetchUpdatedRating();
        onRatingUpdate();
      }, 200);

      toast({
        title: "Rating submitted",
        description: `You rated this plan ${rating} star${rating > 1 ? 's' : ''}`,
      });
    } catch (error) {
      console.error('Error:', error);
      toast({
        title: "Error",
        description: "Failed to submit rating",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-lg p-6 shadow-sm">
      <h3 className="text-lg font-semibold mb-4">Rate this Travel Plan</h3>
      
      <div className="flex items-center space-x-2 mb-2">
        <div className="flex items-center space-x-1">
          <Star className="h-5 w-5 text-yellow-500 fill-current" />
          <span className="text-xl font-bold">{displayRating > 0 ? displayRating.toFixed(1) : '0.0'}</span>
        </div>
        <span className="text-gray-600">average rating</span>
      </div>
      <div className="text-xs text-gray-500 mb-4">from {ratingsCount} {ratingsCount === 1 ? 'rating' : 'ratings'}</div>

      {user ? (
        <div>
          <p className="text-sm text-gray-600 mb-3">
            {userRating > 0 ? `Your rating: ${userRating} star${userRating > 1 ? 's' : ''}` : 'Click to rate'}
          </p>
          <div className="flex space-x-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                onClick={() => handleRating(star)}
                onMouseEnter={() => setHoveredRating(star)}
                onMouseLeave={() => setHoveredRating(0)}
                disabled={loading}
                className="p-1 transition-colors hover:scale-110 disabled:opacity-50"
              >
                <Star
                  className={`h-6 w-6 transition-colors ${
                    star <= (hoveredRating || userRating)
                      ? 'text-yellow-500 fill-current'
                      : 'text-gray-300'
                  }`}
                />
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className="text-sm text-gray-600">Sign in to rate this travel plan</p>
      )}
    </div>
  );
};

export default TourPlanRating;
