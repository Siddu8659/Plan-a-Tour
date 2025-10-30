-- Clear all existing tour plan data
DELETE FROM tour_plan_comments;
DELETE FROM tour_plan_ratings;
DELETE FROM tour_plan_likes;
DELETE FROM tour_plan_shares;
DELETE FROM tour_plan_views;
DELETE FROM itinerary_days;
DELETE FROM tour_plans;

-- Reset the stats columns to ensure clean state
-- The existing schema already supports the TourEngagement functionality
-- tour_plans table has: likes_count, shares_count, views_count, rating
-- Individual interaction tables: tour_plan_likes, tour_plan_shares, tour_plan_views, tour_plan_ratings