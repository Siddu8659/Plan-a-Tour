
-- Add shares tracking table
CREATE TABLE public.tour_plan_shares (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  tour_plan_id UUID REFERENCES public.tour_plans(id) ON DELETE CASCADE,
  shared_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  platform TEXT -- 'link', 'social', etc.
);

-- Add comment replies system
ALTER TABLE public.tour_plan_comments ADD COLUMN parent_comment_id UUID REFERENCES public.tour_plan_comments(id) ON DELETE CASCADE;
ALTER TABLE public.tour_plan_comments ADD COLUMN replies_count INTEGER DEFAULT 0;

-- Enable RLS on shares
ALTER TABLE public.tour_plan_shares ENABLE ROW LEVEL SECURITY;

-- RLS Policies for shares
CREATE POLICY "Shares are viewable by everyone" ON public.tour_plan_shares FOR SELECT USING (true);
CREATE POLICY "Users can manage their own shares" ON public.tour_plan_shares FOR ALL USING (auth.uid() = user_id);

-- Add shares_count column to tour_plans
ALTER TABLE public.tour_plans ADD COLUMN shares_count INTEGER DEFAULT 0;

-- Update the stats function to handle shares and comments count
CREATE OR REPLACE FUNCTION update_tour_plan_stats()
RETURNS TRIGGER AS $$
BEGIN
  -- Update rating for the tour plan
  IF TG_TABLE_NAME = 'tour_plan_ratings' THEN
    UPDATE public.tour_plans 
    SET rating = (
      SELECT ROUND(AVG(rating)::numeric, 1)
      FROM public.tour_plan_ratings 
      WHERE tour_plan_id = COALESCE(NEW.tour_plan_id, OLD.tour_plan_id)
    )
    WHERE id = COALESCE(NEW.tour_plan_id, OLD.tour_plan_id);
  END IF;

  -- Update views count for the tour plan
  IF TG_TABLE_NAME = 'tour_plan_views' THEN
    UPDATE public.tour_plans 
    SET views_count = (
      SELECT COUNT(*)
      FROM public.tour_plan_views 
      WHERE tour_plan_id = NEW.tour_plan_id
    )
    WHERE id = NEW.tour_plan_id;
  END IF;

  -- Update shares count for the tour plan
  IF TG_TABLE_NAME = 'tour_plan_shares' THEN
    UPDATE public.tour_plans 
    SET shares_count = (
      SELECT COUNT(*)
      FROM public.tour_plan_shares 
      WHERE tour_plan_id = COALESCE(NEW.tour_plan_id, OLD.tour_plan_id)
    )
    WHERE id = COALESCE(NEW.tour_plan_id, OLD.tour_plan_id);
  END IF;

  -- Update comments count for the tour plan
  IF TG_TABLE_NAME = 'tour_plan_comments' THEN
    UPDATE public.tour_plans 
    SET comments_count = (
      SELECT COUNT(*)
      FROM public.tour_plan_comments 
      WHERE tour_plan_id = COALESCE(NEW.tour_plan_id, OLD.tour_plan_id)
        AND parent_comment_id IS NULL -- Only count main comments, not replies
    )
    WHERE id = COALESCE(NEW.tour_plan_id, OLD.tour_plan_id);
    
    -- Update replies count for parent comment
    IF NEW.parent_comment_id IS NOT NULL THEN
      UPDATE public.tour_plan_comments 
      SET replies_count = (
        SELECT COUNT(*)
        FROM public.tour_plan_comments 
        WHERE parent_comment_id = NEW.parent_comment_id
      )
      WHERE id = NEW.parent_comment_id;
    END IF;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- Create trigger for shares
CREATE TRIGGER update_share_stats
  AFTER INSERT OR DELETE ON public.tour_plan_shares
  FOR EACH ROW EXECUTE FUNCTION update_tour_plan_stats();

-- Create trigger for comments (including replies)
CREATE TRIGGER update_comment_stats
  AFTER INSERT OR DELETE ON public.tour_plan_comments
  FOR EACH ROW EXECUTE FUNCTION update_tour_plan_stats();
