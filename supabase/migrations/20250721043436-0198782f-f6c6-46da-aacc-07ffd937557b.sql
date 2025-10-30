-- Enable realtime for tour_plans table
ALTER TABLE public.tour_plans REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.tour_plans;

-- Enable realtime for interaction tables
ALTER TABLE public.tour_plan_likes REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.tour_plan_likes;

ALTER TABLE public.tour_plan_ratings REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.tour_plan_ratings;

ALTER TABLE public.tour_plan_shares REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.tour_plan_shares;

ALTER TABLE public.tour_plan_views REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.tour_plan_views;