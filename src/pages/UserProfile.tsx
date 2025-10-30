import React, { useEffect, useState } from 'react';
import Header from '@/components/layout/Header';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import SEO from '@/components/seo/SEO';
import { buildCanonical } from '@/lib/seo';

interface ProfileRow { id: string; name: string | null; profile_picture_url: string | null; bio?: string | null }

const UserProfile: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [profile, setProfile] = useState<ProfileRow | null>(null);

  useEffect(() => {
    (async () => {
      if (!id) return;
      const { data } = await supabase.from('profiles').select('id, name, profile_picture_url').eq('id', id).maybeSingle();
      setProfile(data as any);
    })();
  }, [id]);

  if (!id) return null;

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-background to-muted/30">
      <Header />
      <SEO
        title={profile?.name ? `${profile.name} — Profile` : 'User profile'}
        description="View a traveler’s profile and connect via messages."
        path={`/users/${id}`}
        noIndex
        schema={{
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: buildCanonical('/') },
            { '@type': 'ListItem', position: 2, name: 'Community', item: buildCanonical('/communities') },
            { '@type': 'ListItem', position: 3, name: profile?.name || 'User', item: buildCanonical(`/users/${id}`) },
          ],
        }}
      />
      <main id="main-content" className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Card className="animate-in fade-in-50 slide-in-from-bottom-2">
          <CardContent className="p-6 flex items-center gap-4">
            <Avatar className="h-16 w-16">
              <AvatarImage src={profile?.profile_picture_url || undefined} />
              <AvatarFallback>{(profile?.name || 'U').slice(0,2).toUpperCase()}</AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <div className="text-xl font-semibold truncate">{profile?.name || id.slice(0,8)}</div>
              <div className="text-sm text-muted-foreground">User ID: {id}</div>
            </div>
            {user?.id !== id && (
              <Button onClick={() => navigate(`/chat/${id}`)}>Message</Button>
            )}
          </CardContent>
        </Card>
        <div className="mt-4 text-sm text-muted-foreground">
          <Link to="/communities" className="underline">Back to communities</Link>
        </div>
      </main>
    </div>
  );
};

export default UserProfile;
