
-- Create users/profiles table
CREATE TABLE public.profiles (
  id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  name TEXT,
  email TEXT UNIQUE,
  profile_picture_url TEXT,
  bio TEXT,
  interests TEXT[],
  travel_style TEXT CHECK (travel_style IN ('Budget', 'Luxury', 'Solo', 'Family')),
  social_links JSONB DEFAULT '{}',
  average_rating FLOAT DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  PRIMARY KEY (id)
);

-- Create tour_plans table
CREATE TABLE public.tour_plans (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  destinations TEXT[] NOT NULL,
  start_date DATE,
  end_date DATE,
  duration_days INTEGER,
  trip_type TEXT CHECK (trip_type IN ('Solo', 'Couple', 'Family', 'Group')),
  budget_range TEXT CHECK (budget_range IN ('Budget', 'Mid-range', 'Luxury')),
  estimated_cost INTEGER,
  currency TEXT DEFAULT 'INR',
  season_requirements TEXT,
  visa_requirements TEXT,
  best_time_to_visit TEXT,
  packing_checklist TEXT[],
  emergency_contacts JSONB DEFAULT '[]',
  language_tips TEXT,
  cultural_tips TEXT,
  cover_image_url TEXT,
  images JSONB DEFAULT '[]',
  likes_count INTEGER DEFAULT 0,
  comments_count INTEGER DEFAULT 0,
  views_count INTEGER DEFAULT 0,
  rating FLOAT DEFAULT 0,
  is_featured BOOLEAN DEFAULT false,
  is_published BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  PRIMARY KEY (id)
);

-- Create itinerary_days table
CREATE TABLE public.itinerary_days (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  tour_plan_id UUID REFERENCES public.tour_plans(id) ON DELETE CASCADE,
  day_number INTEGER NOT NULL,
  title TEXT,
  places_visited TEXT[],
  activities TEXT[],
  accommodation_info TEXT,
  accommodation_url TEXT,
  transport_details TEXT,
  food_recommendations TEXT,
  estimated_cost INTEGER,
  travel_tips TEXT,
  images JSONB DEFAULT '[]',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  PRIMARY KEY (id)
);

-- Create tour_plan_likes table
CREATE TABLE public.tour_plan_likes (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  tour_plan_id UUID REFERENCES public.tour_plans(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  PRIMARY KEY (id),
  UNIQUE(user_id, tour_plan_id)
);

-- Create tour_plan_comments table
CREATE TABLE public.tour_plan_comments (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  tour_plan_id UUID REFERENCES public.tour_plans(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  PRIMARY KEY (id)
);

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tour_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.itinerary_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tour_plan_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tour_plan_comments ENABLE ROW LEVEL SECURITY;

-- RLS Policies for profiles
CREATE POLICY "Public profiles are viewable by everyone" ON public.profiles FOR SELECT USING (true);
CREATE POLICY "Users can insert their own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "Users can update their own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);

-- RLS Policies for tour_plans
CREATE POLICY "Published tour plans are viewable by everyone" ON public.tour_plans FOR SELECT USING (is_published = true);
CREATE POLICY "Users can view their own tour plans" ON public.tour_plans FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own tour plans" ON public.tour_plans FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own tour plans" ON public.tour_plans FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their own tour plans" ON public.tour_plans FOR DELETE USING (auth.uid() = user_id);

-- RLS Policies for itinerary_days
CREATE POLICY "Itinerary days are viewable by everyone" ON public.itinerary_days FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.tour_plans WHERE id = tour_plan_id AND is_published = true)
);
CREATE POLICY "Users can manage itinerary days for their tour plans" ON public.itinerary_days FOR ALL USING (
  EXISTS (SELECT 1 FROM public.tour_plans WHERE id = tour_plan_id AND user_id = auth.uid())
);

-- RLS Policies for likes
CREATE POLICY "Likes are viewable by everyone" ON public.tour_plan_likes FOR SELECT USING (true);
CREATE POLICY "Users can manage their own likes" ON public.tour_plan_likes FOR ALL USING (auth.uid() = user_id);

-- RLS Policies for comments
CREATE POLICY "Comments are viewable by everyone" ON public.tour_plan_comments FOR SELECT USING (true);
CREATE POLICY "Users can insert their own comments" ON public.tour_plan_comments FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own comments" ON public.tour_plan_comments FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their own comments" ON public.tour_plan_comments FOR DELETE USING (auth.uid() = user_id);

-- Create function to handle new user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, name, email)
  VALUES (
    new.id,
    COALESCE(new.raw_user_meta_data ->> 'name', new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.email
  );
  RETURN new;
END;
$$;

-- Create trigger for new user signup
CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Insert some sample data
INSERT INTO public.tour_plans (
  user_id, title, description, destinations, duration_days, trip_type, budget_range, 
  estimated_cost, cover_image_url, best_time_to_visit, is_featured, rating, likes_count, views_count
) VALUES 
(
  (SELECT id FROM auth.users LIMIT 1),
  'Kerala Backwaters Adventure',
  'Experience the serene beauty of Kerala backwaters with houseboat cruises, spice plantation visits, and Ayurvedic treatments.',
  ARRAY['Alleppey', 'Kumarakom', 'Kochi'],
  7,
  'Family',
  'Mid-range',
  25000,
  'https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80',
  'October to March',
  true,
  4.8,
  156,
  1240
),
(
  (SELECT id FROM auth.users LIMIT 1),
  'Rajasthan Royal Heritage',
  'Discover the royal heritage of Rajasthan with palace visits, desert safaris, and cultural performances.',
  ARRAY['Jaipur', 'Udaipur', 'Jodhpur', 'Jaisalmer'],
  10,
  'Couple',
  'Luxury',
  45000,
  'https://images.unsplash.com/photo-1609920658906-8223bd289001?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80',
  'October to March',
  true,
  4.9,
  203,
  1850
);
