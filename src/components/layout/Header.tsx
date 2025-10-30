import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import ThemeToggle from '@/components/ui/theme-toggle';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { User, Menu, X, Bell, Globe } from 'lucide-react';
import { useUnreadDMCount } from '@/hooks/useUnreadDMCount';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from '@/components/ui/dropdown-menu';
import { useI18n } from '@/i18n';

type ActivityItem = {
  id: string;
  type: 'post' | 'poll' | 'itinerary';
  community_id: string;
  community_name?: string;
  title: string;
  user_id?: string;
  created_at: string;
  item_id: string;
  targetTab: 'posts' | 'polls' | 'itineraries';
};

const Header = () => {
  const { user, session } = useAuth();
  const navigate = useNavigate();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { count: unreadDMs } = useUnreadDMCount();
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [loadingNotif, setLoadingNotif] = useState(false);
  const { locale, setLocale } = useI18n(); // moved hook to top

  const unseenCount = useMemo(() => {
    const ts = localStorage.getItem('notifications:lastOpenedAt');
    const last = ts ? Date.parse(ts) : 0;
    return activity.filter((a) => Date.parse(a.created_at) > last).length;
  }, [activity]);

  const openNotifications = () => {
    localStorage.setItem('notifications:lastOpenedAt', new Date().toISOString());
  };

  useEffect(() => {
    (async () => {
      if (!user?.id) {
        setActivity([]);
        return;
      }
      try {
        setLoadingNotif(true);
        const TWO_WEEKS_MS = 14 * 24 * 60 * 60 * 1000;
        const sinceIso = new Date(Date.now() - TWO_WEEKS_MS).toISOString();

        const { data: memberships } = await supabase
          .from('community_members')
          .select('community_id, communities!inner(name)')
          .eq('user_id', user.id);

        const comms = (memberships || []).map((m: any) => ({
          id: m.community_id as string,
          name: m.communities?.name as string | undefined,
        }));

        const ids = comms.map((c) => c.id);
        if (!ids.length) {
          setActivity([]);
          return;
        }

        const nameMap = Object.fromEntries(comms.map((c) => [c.id, c.name] as const));

        // Fetch posts
        const { data: posts } = await supabase
          .from('community_posts')
          .select('id, community_id, title, content, created_at')
          .in('community_id', ids)
          .gte('created_at', sinceIso)
          .order('created_at', { ascending: false })
          .limit(50);

        // Fetch polls
        const { data: polls } = await supabase
          .from('community_polls')
          .select('id, community_id, question, created_at')
          .in('community_id', ids)
          .gte('created_at', sinceIso)
          .order('created_at', { ascending: false })
          .limit(50);

        // Fetch itineraries
        const { data: itins } = await supabase
          .from('community_itineraries')
          .select('id, community_id, created_at')
          .in('community_id', ids)
          .gte('created_at', sinceIso)
          .order('created_at', { ascending: false })
          .limit(50);

        const items: ActivityItem[] = [];

        (posts || []).forEach((p: any) =>
          items.push({
            id: `post:${p.id}`,
            type: 'post',
            community_id: p.community_id,
            community_name: nameMap[p.community_id],
            title: p.title || (p.content ? String(p.content).slice(0, 60) : 'New post'),
            created_at: p.created_at,
            item_id: p.id,
            targetTab: 'posts',
          })
        );

        (polls || []).forEach((p: any) =>
          items.push({
            id: `poll:${p.id}`,
            type: 'poll',
            community_id: p.community_id,
            community_name: nameMap[p.community_id],
            title: p.question || 'New poll',
            created_at: p.created_at,
            item_id: p.id,
            targetTab: 'polls',
          })
        );

        (itins || []).forEach((i: any) =>
          items.push({
            id: `itinerary:${i.id}`,
            type: 'itinerary',
            community_id: i.community_id,
            community_name: nameMap[i.community_id],
            title: 'New itinerary shared',
            created_at: i.created_at,
            item_id: i.id,
            targetTab: 'itineraries',
          })
        );

        const sinceTs = Date.parse(sinceIso);
        const withinWindow = items.filter((i) => Date.parse(i.created_at) >= sinceTs);
        withinWindow.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));

        setActivity(withinWindow);
      } finally {
        setLoadingNotif(false);
      }
    })();
  }, [user?.id]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  // Helper to route guests to auth with redirect
  const linkTo = (path: string) => (session ? path : `/auth?redirect=${encodeURIComponent(path)}`);

  const languages = [
    { code: 'en', label: 'English' },
    { code: 'te', label: 'తెలుగు' },
    { code: 'hi', label: 'हिन्दी' },
    { code: 'kn', label: 'ಕನ್ನಡ' },
    { code: 'ta', label: 'தமிழ்' },
    { code: 'ml', label: 'മലയാളം' },
  ];

  return (
    <header className="bg-background shadow-sm border-b sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-2 sm:px-4 lg:px-6">
        <div className="flex justify-between items-center h-16">
          {/* Logo */}
          <Link to="/" className="flex items-center space-x-2 -ml-2 sm:-ml-4 lg:-ml-6">
            <img
              src="https://res.cloudinary.com/dfnpgl0bb/image/upload/v1754735932/ChatGPT_Image_Aug_9_2025_04_08_32_PM_ekvene.png"
              alt="Plan a Tour Logo"
              className="w-10 h-10 rounded-full object-cover ring-2 ring-teal-600/80"
              loading="lazy"
              decoding="async"
            />
            <span className="hidden lg:inline text-xl lg:text-2xl font-bold bg-gradient-to-r from-teal-600 to-orange-500 bg-clip-text text-transparent" data-i18n="planATour">
              Plan a Tour
            </span>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center space-x-6" role="navigation" aria-label="Primary">
            {/* Public links: always visible */}
            <Link to="/discover" className="text-muted-foreground hover:text-primary transition-colors">
              <span data-i18n="discover">Discover</span>
            </Link>
            <Link to="/communities" className="text-muted-foreground hover:text-primary transition-colors">
              <span data-i18n="communities">Communities</span>
            </Link>
            <Link to="/partners" className="text-muted-foreground hover:text-primary transition-colors">
              <span data-i18n="travelPartners">Travel Partners</span>
            </Link>

            {/* Show key destinations even for guests (redirect to auth when needed) */}
            <Link to={linkTo('/plans')} className="text-muted-foreground hover:text-primary transition-colors">
              <span data-i18n="myPlans">My Plans</span>
            </Link>
            <Link to={linkTo('/create-plan')} className="text-muted-foreground hover:text-primary transition-colors">
              <span data-i18n="createPlan">Create Plan</span>
            </Link>
            <Link to={linkTo('/trip-dashboard')} className="text-muted-foreground hover:text-primary transition-colors">
              <span data-i18n="dashboard">Dashboard</span>
            </Link>
            <Link to={linkTo('/messages')} className="relative text-muted-foreground hover:text-primary transition-colors">
              <span data-i18n="messages">Messages</span>
              {session && unreadDMs > 0 && (
                <span className="absolute -top-2 -right-3 text-[10px] rounded-full bg-teal-600 text-white px-2 py-0.5">
                  {unreadDMs}
                </span>
              )}
            </Link>
            <Link to={linkTo('/profile')} className="text-muted-foreground hover:text-primary transition-colors">
              <span data-i18n="profile">Profile</span>
            </Link>

            {/* Auth-only links (none here now; My Plans shown above with redirect) */}
            {session && <></>}

            {!session && (
              <>
                <Button variant="outline" className="px-6 py-2" onClick={() => navigate('/auth')}>
                  <span data-i18n="signIn">Sign In</span>
                </Button>
                <Button variant="default" className="bg-gradient-to-r from-orange-500 to-teal-600 hover:from-orange-600 hover:to-teal-700 text-white px-6 py-2" onClick={() => navigate('/auth?getstarted=1')}>
                  <span data-i18n="getStarted">Get Started</span>
                </Button>
              </>
            )}

            {session && (
              <>
                <Link to="/profile" aria-label="Profile" className="flex items-center">
                  <Button variant="ghost" size="icon" className="relative">
                    <User className="h-5 w-5" />
                  </Button>
                </Link>

                
                {/* Notifications bell visible for everyone; guests go to sign-in */}
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Notifications"
                  className="relative"
                  onClick={() => navigate(session ? '/communities' : '/auth?redirect=%2Fcommunities')}
                >
                  <Bell className="h-5 w-5" />
                  {session && unseenCount > 0 && (
                    <span className="absolute -top-1 -right-1 text-[10px] rounded-full bg-teal-600 text-white px-1.5 py-0.5">
                      {unseenCount}
                    </span>
                  )}
                </Button>

                <Button variant="ghost" size="icon" aria-label="Sign Out" onClick={handleSignOut} className="group flex items-center px-3 py-2 transition-colors hover:bg-orange-500 hover:text-white">
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="h-5 w-5 mr-1">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6A2.25 2.25 0 005.25 5.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m-6-3h12m0 0l-3-3m3 3l-3 3" />
                  </svg>
                  <span className="hidden sm:inline" data-i18n="signOut">Sign Out</span>
                </Button>
              </>
            )}
          </nav>

          {/* Theme + Language */}
          <div className="ml-2 flex items-center gap-2">
            <ThemeToggle />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Language">
                  <Globe className="h-5 w-5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuLabel data-i18n="language">Language</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuRadioGroup value={locale} onValueChange={(v) => setLocale(v as any)}>
                  {languages.map((l) => (
                    <DropdownMenuRadioItem key={l.code} value={l.code} className="flex items-center justify-between">
                      <span>{l.label}</span>
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Mobile menu button */}
          <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setIsMenuOpen(!isMenuOpen)} aria-label="Open menu">
            {isMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </Button>
        </div>

        {/* Mobile menu */}
        {isMenuOpen && (
          <div className="md:hidden py-4 border-t">
            <div className="flex flex-col space-y-3">
              {/* Public links: always visible */}
              <Link to="/discover" className="text-muted-foreground hover:text-primary transition-colors py-2">
                <span data-i18n="discover">Discover</span>
              </Link>
              <Link to="/partners" className="text-muted-foreground hover:text-primary transition-colors py-2">
                <span data-i18n="travelPartners">Travel Partners</span>
              </Link>
              <Link to="/communities" className="text-muted-foreground hover:text-primary transition-colors py-2">
                <span data-i18n="communities">Communities</span>
              </Link>

              {/* Key links visible even when logged out (redirects to auth) */}
              <Link to={session ? '/plans' : '/auth?redirect=%2Fplans'} className="text-muted-foreground hover:text-primary transition-colors py-2" onClick={() => setIsMenuOpen(false)}>
                <span data-i18n="myPlans">My Plans</span>
              </Link>
              <Link to={session ? '/create-plan' : '/auth?redirect=%2Fcreate-plan'} className="text-muted-foreground hover:text-primary transition-colors py-2" onClick={() => setIsMenuOpen(false)}>
                <span data-i18n="createPlan">Create Plan</span>
              </Link>
              <Link to={session ? '/trip-dashboard' : '/auth?redirect=%2Ftrip-dashboard'} className="text-muted-foreground hover:text-primary transition-colors py-2" onClick={() => setIsMenuOpen(false)}>
                <span data-i18n="dashboard">Dashboard</span>
              </Link>
              <Link to={session ? '/messages' : '/auth?redirect=%2Fmessages'} className="relative text-muted-foreground hover:text-primary transition-colors py-2" onClick={() => setIsMenuOpen(false)}>
                <span data-i18n="messages">Messages</span>
                {session && unreadDMs > 0 && (
                  <span className="ml-2 inline-block text-[10px] rounded-full bg-teal-600 text-white px-2 py-0.5">{unreadDMs}</span>
                )}
              </Link>
              <Link to={session ? '/profile' : '/auth?redirect=%2Fprofile'} className="text-muted-foreground hover:text-primary transition-colors py-2" onClick={() => setIsMenuOpen(false)}>
                <span data-i18n="profile">Profile</span>
              </Link>

              {/* Auth-only links (none here now; My Plans shown above with redirect) */}
              {session && <></>}

              {/* Notifications (mobile) visible for everyone */}
              <button
                onClick={() => {
                  setIsMenuOpen(false);
                  if (session) {
                    navigate('/communities');
                    openNotifications();
                  } else {
                    navigate('/auth?redirect=%2Fcommunities');
                  }
                }}
                className="flex items-center text-left text-muted-foreground hover:text-primary transition-colors py-2"
              >
                <Bell className="h-4 w-4 mr-2" />
                <span data-i18n="notifications">Notifications</span> {session && unseenCount > 0 ? `(${unseenCount})` : ''}
              </button>

              {!session && (
                <>
                  <Link to="/auth" onClick={() => setIsMenuOpen(false)} className="flex items-center text-muted-foreground hover:text-primary transition-colors py-2">
                    <User className="h-4 w-4 mr-2" />
                    <span data-i18n="signIn">Sign In</span>
                  </Link>
                  <button
                    onClick={() => {
                      setIsMenuOpen(false);
                      navigate('/auth?getstarted=1');
                    }}
                    className="flex items-center text-left text-orange-600 border border-orange-600 rounded-md px-4 py-2 mt-1 hover:bg-orange-50 transition-colors"
                  >
                    <span data-i18n="getStarted">Get Started</span>
                  </button>
                </>
              )}

              {session && (
                <>
                  <Link to="/profile" onClick={() => setIsMenuOpen(false)} className="flex items-center text-muted-foreground hover:text-primary transition-colors py-2">
                    <User className="h-4 w-4 mr-2" />
                    <span data-i18n="profile">Profile</span>
                  </Link>
                  <button
                    onClick={() => {
                      setIsMenuOpen(false);
                      handleSignOut();
                    }}
                    className="flex items-center text-left text-muted-foreground hover:text-primary transition-colors py-2"
                    data-i18n="signOut"
                  >
                    <span className="h-4 w-4 mr-2">🚪</span>
                    <span data-i18n="signOut">Sign Out</span>
                  </button>
                  <button
                    onClick={() => {
                      navigate('/communities');
                      openNotifications();
                    }}
                    className="flex items-center text-left text-muted-foreground hover:text-primary transition-colors py-2"
                  >
                    <Bell className="h-4 w-4 mr-2" />
                    <span data-i18n="notifications">Notifications</span> {unseenCount > 0 ? `(${unseenCount})` : ''}
                  </button>
                  <div className="flex items-center py-2">
                    <ThemeToggle />
                    <span className="ml-2 text-sm text-muted-foreground">Theme</span>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
};

export default Header;
