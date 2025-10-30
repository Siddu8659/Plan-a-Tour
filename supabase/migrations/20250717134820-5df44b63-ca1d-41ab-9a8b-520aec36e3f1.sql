
-- First, let's make sure we have the correct triggers set up
-- Drop existing triggers if they exist
DROP TRIGGER IF EXISTS update_rating_stats ON public.tour_plan_ratings;
DROP TRIGGER IF EXISTS update_view_stats ON public.tour_plan_views;
DROP TRIGGER IF EXISTS update_share_stats ON public.tour_plan_shares;
DROP TRIGGER IF EXISTS update_like_stats ON public.tour_plan_likes;
DROP TRIGGER IF EXISTS update_comment_stats ON public.tour_plan_comments;

-- Update the function to handle all stats properly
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

  -- Update likes count for the tour plan
  IF TG_TABLE_NAME = 'tour_plan_likes' THEN
    UPDATE public.tour_plans 
    SET likes_count = (
      SELECT COUNT(*)
      FROM public.tour_plan_likes 
      WHERE tour_plan_id = COALESCE(NEW.tour_plan_id, OLD.tour_plan_id)
    )
    WHERE id = COALESCE(NEW.tour_plan_id, OLD.tour_plan_id);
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

-- Create triggers for all tables
CREATE TRIGGER update_rating_stats
  AFTER INSERT OR UPDATE OR DELETE ON public.tour_plan_ratings
  FOR EACH ROW EXECUTE FUNCTION update_tour_plan_stats();

CREATE TRIGGER update_view_stats
  AFTER INSERT ON public.tour_plan_views
  FOR EACH ROW EXECUTE FUNCTION update_tour_plan_stats();

CREATE TRIGGER update_like_stats
  AFTER INSERT OR DELETE ON public.tour_plan_likes
  FOR EACH ROW EXECUTE FUNCTION update_tour_plan_stats();

CREATE TRIGGER update_share_stats
  AFTER INSERT OR DELETE ON public.tour_plan_shares
  FOR EACH ROW EXECUTE FUNCTION update_tour_plan_stats();

CREATE TRIGGER update_comment_stats
  AFTER INSERT OR DELETE ON public.tour_plan_comments
  FOR EACH ROW EXECUTE FUNCTION update_tour_plan_stats();
