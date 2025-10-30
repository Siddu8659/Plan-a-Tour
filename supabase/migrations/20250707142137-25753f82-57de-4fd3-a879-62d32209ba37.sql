
-- Create a table to store individual user ratings for tour plans
CREATE TABLE public.tour_plan_ratings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  tour_plan_id UUID REFERENCES public.tour_plans(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  UNIQUE(user_id, tour_plan_id)
);

-- Create a table to track unique views per user
CREATE TABLE public.tour_plan_views (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  tour_plan_id UUID REFERENCES public.tour_plans(id) ON DELETE CASCADE,
  viewed_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  UNIQUE(user_id, tour_plan_id)
);

-- Enable RLS on new tables
ALTER TABLE public.tour_plan_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tour_plan_views ENABLE ROW LEVEL SECURITY;

-- RLS Policies for ratings
CREATE POLICY "Ratings are viewable by everyone" ON public.tour_plan_ratings FOR SELECT USING (true);
CREATE POLICY "Users can manage their own ratings" ON public.tour_plan_ratings FOR ALL USING (auth.uid() = user_id);

-- RLS Policies for views
CREATE POLICY "Views are viewable by everyone" ON public.tour_plan_views FOR SELECT USING (true);
CREATE POLICY "Users can insert their own views" ON public.tour_plan_views FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Function to update tour plan rating and views count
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

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- Create triggers to automatically update stats
CREATE TRIGGER update_rating_stats
  AFTER INSERT OR UPDATE OR DELETE ON public.tour_plan_ratings
  FOR EACH ROW EXECUTE FUNCTION update_tour_plan_stats();

CREATE TRIGGER update_view_stats
  AFTER INSERT ON public.tour_plan_views
  FOR EACH ROW EXECUTE FUNCTION update_tour_plan_stats();
