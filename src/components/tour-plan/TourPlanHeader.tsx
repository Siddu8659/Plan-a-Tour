
import React, { useState, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Heart, Share2, Eye, Users, Clock, MapPin, Download } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Tables } from '@/integrations/supabase/types';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { downloadTourPlanAsPDF } from '@/utils/pdfDownload';
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from '@/components/ui/carousel';

interface TourPlanProfile {
  name: string | null;
  profile_picture_url: string | null;
}

type TourPlan = Tables<'tour_plans'> & {
  profiles?: TourPlanProfile | null;
  itinerary_days?: Tables<'itinerary_days'>[];
  group_size?: number | null;
  family_size?: number | null;
};

interface TourPlanHeaderProps {
  tourPlan: TourPlan;
  onUpdate: () => void;
}

const TourPlanHeader: React.FC<TourPlanHeaderProps> = ({ tourPlan, onUpdate }) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [isLiked, setIsLiked] = useState(false);
  const [likesCount, setLikesCount] = useState(tourPlan.likes_count || 0);
  const [sharesCount, setSharesCount] = useState(tourPlan.shares_count || 0);
  const [viewsCount, setViewsCount] = useState(tourPlan.views_count || 0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (user) {
      checkIfLiked();
    }
  }, [user, tourPlan.id]);

  // Update all counts when tourPlan prop changes
  useEffect(() => {
    setLikesCount(tourPlan.likes_count || 0);
    setSharesCount(tourPlan.shares_count || 0);
    setViewsCount(tourPlan.views_count || 0);
  }, [tourPlan.likes_count, tourPlan.shares_count, tourPlan.views_count]);

  // Set up real-time subscription for likes, shares, and views updates
  useEffect(() => {
    const channel = supabase
      .channel('tour-plan-interactions-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tour_plan_likes',
          filter: `tour_plan_id=eq.${tourPlan.id}`,
        },
        () => {
          // Refetch updated counts when likes change
          fetchUpdatedCounts();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tour_plan_shares',
          filter: `tour_plan_id=eq.${tourPlan.id}`,
        },
        () => {
          // Refetch updated counts when shares change
          fetchUpdatedCounts();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tour_plan_views',
          filter: `tour_plan_id=eq.${tourPlan.id}`,
        },
        () => {
          // Refetch updated counts when views change
          fetchUpdatedCounts();
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'tour_plans',
          filter: `id=eq.${tourPlan.id}`,
        },
        (payload) => {
          // Update counts directly from the tour_plans update
          if (payload.new.likes_count !== undefined) {
            setLikesCount(payload.new.likes_count || 0);
          }
          if (payload.new.shares_count !== undefined) {
            setSharesCount(payload.new.shares_count || 0);
          }
          if (payload.new.views_count !== undefined) {
            setViewsCount(payload.new.views_count || 0);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [tourPlan.id]);

  // Ensure counts are accurate on initial mount and when tour plan changes
  useEffect(() => {
    fetchUpdatedCounts();
  }, [tourPlan.id]);

  const checkIfLiked = async () => {
    if (!user) return;

    try {
      const { data, error } = await supabase
        .from('tour_plan_likes')
        .select('id')
        .eq('user_id', user.id)
        .eq('tour_plan_id', tourPlan.id)
        .maybeSingle();

      if (error && error.code !== 'PGRST116') {
        console.error('Error checking like status:', error);
        return;
      }

      setIsLiked(!!data);
    } catch (error) {
      console.error('Error:', error);
    }
  };

  const fetchUpdatedCounts = async () => {
    try {
      const [likesRes, sharesRes, viewsRes] = await Promise.all([
        supabase
          .from('tour_plan_likes')
          .select('id', { count: 'exact', head: true })
          .eq('tour_plan_id', tourPlan.id),
        supabase
          .from('tour_plan_shares')
          .select('id', { count: 'exact', head: true })
          .eq('tour_plan_id', tourPlan.id),
        supabase
          .from('tour_plan_views')
          .select('id', { count: 'exact', head: true })
          .eq('tour_plan_id', tourPlan.id),
      ]);

      if (likesRes.error) console.error('likes count error', likesRes.error);
      if (sharesRes.error) console.error('shares count error', sharesRes.error);
      if (viewsRes.error) console.error('views count error', viewsRes.error);

      setLikesCount(likesRes.count ?? 0);
      setSharesCount(sharesRes.count ?? 0);
      setViewsCount(viewsRes.count ?? 0);
    } catch (error) {
      console.error('Error fetching updated counts:', error);
    }
  };

  const handleLike = async () => {
    if (!user) {
      toast({
        title: "Sign in required",
        description: "Please sign in to like this travel plan",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);

    try {
      if (isLiked) {
        // Unlike
        const { error } = await supabase
          .from('tour_plan_likes')
          .delete()
          .eq('user_id', user.id)
          .eq('tour_plan_id', tourPlan.id);

        if (error) {
          console.error('Error unliking:', error);
          toast({
            title: "Error",
            description: "Failed to unlike",
            variant: "destructive",
          });
          return;
        }

        setIsLiked(false);
        await fetchUpdatedCounts();
        onUpdate();
      } else {
        // Like (idempotent)
        const { error } = await supabase
          .from('tour_plan_likes')
          .upsert(
            {
              user_id: user.id,
              tour_plan_id: tourPlan.id,
            },
            { onConflict: 'user_id,tour_plan_id' }
          );

        if (error) {
          console.error('Error liking:', error);
          toast({
            title: "Error",
            description: "Failed to like",
            variant: "destructive",
          });
          return;
        }

        setIsLiked(true);
        await fetchUpdatedCounts();
        onUpdate();
      }
    } catch (error) {
      console.error('Error:', error);
      toast({
        title: "Error",
        description: "Something went wrong",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleShare = async () => {
    const shareData = {
      title: tourPlan.title,
      text: `Check out this amazing travel plan: ${tourPlan.title}`,
      url: window.location.href,
    };

    try {
      // Track the share for signed-in users only (to attribute uniqueness)
      if (user) {
        await supabase
          .from('tour_plan_shares')
          .insert([{
            user_id: user.id,
            tour_plan_id: tourPlan.id,
            platform: navigator.share ? 'native' : 'link'
          }]);
        await fetchUpdatedCounts();
      }

      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        // Fallback: copy to clipboard
        await navigator.clipboard.writeText(window.location.href);
        toast({
          title: "Link copied!",
          description: "Travel plan link copied to clipboard",
        });
      }
    } catch (error) {
      console.error('Error sharing:', error);
      toast({
        title: "Link copied!",
        description: "Travel plan link copied to clipboard",
      });
    }
  };

  const handleDownload = async () => {
    const success = await downloadTourPlanAsPDF(tourPlan);
    if (success) {
      toast({
        title: "Download started",
        description: "Your travel plan is being downloaded",
      });
    } else {
      toast({
        title: "Download failed",
        description: "Failed to download travel plan",
        variant: "destructive",
      });
    }
  };

  const galleryImages = useMemo(() => {
    const dayImgs = (tourPlan.itinerary_days || [])
      .flatMap((d) => (Array.isArray(d.images) ? d.images : []))
      .filter((u): u is string => !!u && typeof u === 'string');
    if (dayImgs.length > 0) return dayImgs;
    if (tourPlan.cover_image_url) return [tourPlan.cover_image_url];
    return ['https://images.unsplash.com/photo-1488646953014-85cb44e25828?ixlib=rb-4.0.3&auto=format&fit=crop&w=1200&q=80'];
  }, [tourPlan.itinerary_days, tourPlan.cover_image_url]);

  return (
    <div className="bg-white rounded-lg shadow-sm overflow-hidden">
      {/* Cover Image */}
      <div className="relative h-64 sm:h-80 lg:h-96">
        <Carousel className="h-full">
          <CarouselContent className="h-full">
            {galleryImages.map((src, idx) => (
              <CarouselItem key={idx} className="h-64 sm:h-80 lg:h-96">
                <img src={src} alt={`${tourPlan.title} ${idx + 1}`} className="w-full h-full object-cover" />
              </CarouselItem>
            ))}
          </CarouselContent>
          {galleryImages.length > 1 && (
            <>
              <CarouselPrevious className="left-2 top-1/2 -translate-y-1/2 bg-black/40 text-white border-white/20 hover:bg-black/60" />
              <CarouselNext className="right-2 top-1/2 -translate-y-1/2 bg-black/40 text-white border-white/20 hover:bg-black/60" />
            </>
          )}
        </Carousel>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 to-transparent"></div>
        
        {/* Floating Info */}
        <div className="absolute bottom-4 left-4 right-4 text-white pointer-events-none">
          <div className="flex flex-wrap gap-2 mb-3">
            <Badge className="bg-white/20 backdrop-blur-sm text-white border-white/30">
              {tourPlan.trip_type || 'Travel'}
            </Badge>
            <Badge className="bg-white/20 backdrop-blur-sm text-white border-white/30">
              {tourPlan.budget_range || 'Mid-range'}
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold mb-2">{tourPlan.title}</h1>
          <div className="flex items-center space-x-4 text-sm sm:text-base">
            <div className="flex items-center space-x-1">
              <MapPin className="h-4 w-4" />
              <span>{tourPlan.destinations?.join(' → ') || 'Multiple Destinations'}</span>
            </div>
            <div className="flex items-center space-x-1">
              <Clock className="h-4 w-4" />
              <span>{tourPlan.duration_days} days</span>
            </div>
            {tourPlan.trip_type === 'Group' && tourPlan.group_size ? (
              <div className="flex items-center space-x-1">
                <Users className="h-4 w-4" />
                <span>{tourPlan.group_size} people</span>
              </div>
            ) : null}
            {tourPlan.trip_type === 'Family' && tourPlan.family_size ? (
              <div className="flex items-center space-x-1">
                <Users className="h-4 w-4" />
                <span>{tourPlan.family_size} people</span>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-6">
        {/* Author and Stats */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center space-x-3">
            <Avatar>
              <AvatarImage src={tourPlan.profiles?.profile_picture_url} />
              <AvatarFallback>
                {tourPlan.profiles?.name ? tourPlan.profiles.name.charAt(0).toUpperCase() : 'A'}
              </AvatarFallback>
            </Avatar>
            <div>
              <div className="font-semibold text-gray-900">{tourPlan.profiles?.name || 'Anonymous'}</div>
              <div className="text-sm text-gray-600">
                {new Date(tourPlan.created_at || '').toLocaleDateString()}
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-4 text-sm text-gray-600">
            <div className="flex items-center space-x-1">
              <Eye className="h-4 w-4" />
              <span>{viewsCount}</span>
            </div>
            <div className="flex items-center space-x-1">
              <Heart className="h-4 w-4" />
              <span>{likesCount}</span>
            </div>
            <div className="flex items-center space-x-1">
              <Share2 className="h-4 w-4" />
              <span>{sharesCount}</span>
            </div>
          </div>
        </div>

        {/* Description */}
        {tourPlan.description && (
          <div className="mb-6">
            <p className="text-gray-700 leading-relaxed">{tourPlan.description}</p>
          </div>
        )}

        {/* Cost */}
        <div className="mb-6">
          <div className="text-sm text-gray-600 mb-1">Estimated Total Cost</div>
          <div className="text-3xl font-bold text-teal-600">
            ₹{tourPlan.estimated_cost?.toLocaleString() || 'N/A'}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap gap-3">
          <Button
            onClick={handleLike}
            disabled={loading}
            variant={isLiked ? "default" : "outline"}
            className={isLiked ? "bg-red-500 hover:bg-red-600" : ""}
          >
            <Heart className={`h-4 w-4 mr-2 ${isLiked ? 'fill-current' : ''}`} />
            {isLiked ? 'Liked' : 'Like'} ({likesCount})
          </Button>

          <Button onClick={handleShare} variant="outline">
            <Share2 className="h-4 w-4 mr-2" />
            Share ({sharesCount})
          </Button>

          <Button onClick={handleDownload} variant="outline">
            <Download className="h-4 w-4 mr-2" />
            Download PDF
          </Button>
        </div>
      </div>
    </div>
  );
};

export default TourPlanHeader;
