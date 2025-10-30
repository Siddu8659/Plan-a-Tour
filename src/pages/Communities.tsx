import React, { useEffect, useState } from 'react';
import Header from '@/components/layout/Header';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { Community, CommunityMember } from '@/types/community';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { useNavigate } from 'react-router-dom';
import { Users, ArrowRight, PlusCircle } from 'lucide-react';
import { cacheGet, cacheSet } from '@/lib/cache';
import SEO from '@/components/seo/SEO';
import { buildCanonical } from '@/lib/seo';
import { useI18n } from '@/i18n';

const CommunitiesPage: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const { t } = useI18n();
  const [communities, setCommunities] = useState<Community[]>([]);
  const [memberships, setMemberships] = useState<Record<string, CommunityMember>>({});
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: '', description: '' });
  const [showCreate, setShowCreate] = useState(false);
  // Using generated Supabase client with updated community table types

  useEffect(() => { fetchCommunities(); }, [user?.id]);

  const fetchCommunities = async () => {
    // show cached data instantly while refreshing in background
    const cached = cacheGet<any>('communities:list');
    if (cached) {
      setCommunities(cached.communities as Community[]);
      setMemberships(cached.memberships as Record<string, CommunityMember>);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      // Fetch communities (no join; FK to profiles may not exist yet)
      const { data, error } = await supabase
        .from('communities')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      let enriched: any[] = (data as any[]) || [];

      // Member counts
      if (enriched.length) {
        const ids = enriched.map(c => c.id);
        const { data: memberRows } = await supabase.from('community_members').select('community_id').in('community_id', ids);
        const counts: Record<string, number> = {};
        memberRows?.forEach(m => { counts[(m as any).community_id] = (counts[(m as any).community_id] || 0) + 1; });
        enriched = enriched.map(c => ({ ...c, _memberCount: counts[c.id] || 0 }));
      }

      // Creator profiles (manual fetch since join failed due to missing FK relationship)
      const creatorIds = Array.from(new Set(enriched.map(c => c.creator_id).filter(Boolean)));
      if (creatorIds.length) {
        const { data: creatorsData } = await supabase
          .from('profiles')
          .select('id, name, profile_picture_url')
          .in('id', creatorIds as string[]);
        const creatorsMap: Record<string, any> = {};
        creatorsData?.forEach(p => { creatorsMap[(p as any).id] = p; });
        enriched = enriched.map(c => ({
          ...c,
            creator: creatorsMap[c.creator_id] ? {
              name: (creatorsMap[c.creator_id] as any).name,
              profile_picture_url: (creatorsMap[c.creator_id] as any).profile_picture_url
            } : null
        }));
      }

  setCommunities(enriched as Community[]);
      if (user) {
        const { data: memberRows, error: mErr } = await supabase.from('community_members').select('*').eq('user_id', user.id);
        if (!mErr && memberRows) {
          const map: Record<string, CommunityMember> = {};
          (memberRows as CommunityMember[]).forEach((m: CommunityMember) => { map[m.community_id] = m; });
          setMemberships(map);
        }
  }
  cacheSet('communities:list', { communities: enriched as Community[], memberships });
    } catch (e: any) {
      console.error(e);
      toast({ title: t('error'), description: e.message || t('failedToLoadCommunities'), variant: 'destructive' });
    } finally { setLoading(false); }
  };

  const handleCreate = async () => {
    if (!user) { toast({ title: t('signInRequired'), variant: 'destructive' }); return; }
    if (!form.name.trim()) { toast({ title: t('nameRequired'), variant: 'destructive' }); return; }
    setCreating(true);
    try {
  const { data, error } = await supabase.from('communities').insert([{ name: form.name.trim(), description: form.description || null, creator_id: user.id }]).select().single();
      if (error) throw error;
      toast({ title: t('communityCreated') });
      setForm({ name: '', description: '' });
      if (data) {
        // Insert membership before refetch to avoid brief window where Join button appears
        const { data: membershipRow, error: memErr } = await supabase
          .from('community_members')
          .insert([{ community_id: data.id, user_id: user.id, role: 'admin' }])
          .select()
          .single();
        if (!memErr && membershipRow) {
          setMemberships(prev => ({ ...prev, [data.id]: membershipRow as CommunityMember }));
        }
        // Optimistically add new community to list immediately
        setCommunities(prev => [{ ...(data as Community) }, ...prev]);
      }
      // Final sync (optional) – can be commented out if unnecessary
      fetchCommunities();
    } catch (e: any) {
      console.error(e);
      toast({ title: t('error'), description: e.message || t('failedToCreate'), variant: 'destructive' });
    } finally { setCreating(false); }
  };

  const handleJoin = async (communityId: string) => {
    if (!user) { toast({ title: t('signInRequired'), variant: 'destructive' }); return; }
    try {
      const { error } = await supabase
        .from('community_members')
        .insert([{ community_id: communityId, user_id: user.id }]);
      let membershipRow: any = null;
      if (error) {
        // Duplicate membership (user already joined) – treat as success
        if ((error as any).code === '23505' || /duplicate key/i.test(error.message) || /already exists/i.test(error.message)) {
          toast({ title: t('alreadyMember') });
          // Ensure local state reflects membership through a quick fetch of that row
          const { data: existing } = await supabase
            .from('community_members')
            .select('*')
            .eq('community_id', communityId)
            .eq('user_id', user.id)
            .maybeSingle();
          if (existing) {
            setMemberships(prev => ({ ...prev, [communityId]: existing as CommunityMember }));
          }
        } else {
          throw error;
        }
      } else {
        // Fetch the inserted row explicitly (now allowed after insert)
        const { data: inserted } = await supabase
          .from('community_members')
          .select('*')
          .eq('community_id', communityId)
          .eq('user_id', user.id)
          .maybeSingle();
        if (inserted) {
          membershipRow = inserted;
          setMemberships(prev => ({ ...prev, [communityId]: inserted as CommunityMember }));
          // Optimistic member count increment
          setCommunities(prev => prev.map(c => c.id === communityId ? ({ ...(c as any), _memberCount: ((c as any)._memberCount || 0) + 1 }) : c) as Community[]);
        }
        toast({ title: t('joinedCommunity') });
      }
      // Optionally refetch to sync counts
      fetchCommunities();
    } catch (e: any) {
      toast({ title: t('error'), description: e.message || t('failedToJoin'), variant: 'destructive' });
    }
  };

  const handleLeave = async (communityId: string) => {
    if (!user) return;
    try {
      const membership = memberships[communityId];
      if (membership?.role === 'admin') {
        toast({ title: t('transferAdminFirst'), description: t('transferAdminHint'), variant: 'destructive' });
        return;
      }
  const { error } = await supabase.from('community_members').delete().eq('community_id', communityId).eq('user_id', user.id);
      if (error) throw error;
      toast({ title: t('leftCommunity') });
      setCommunities(prev => prev.map(c => c.id === communityId ? ({ ...(c as any), _memberCount: Math.max(0, ((c as any)._memberCount || 1) - 1) }) : c) as Community[]);
      fetchCommunities();
    } catch (e: any) {
      toast({ title: t('error'), description: e.message || t('failedToLeave'), variant: 'destructive' });
    }
  };

  return (
    <div className='min-h-screen bg-gradient-to-b from-background via-background to-muted/30'>
      <Header />
      <SEO
        title={t('communities')}
        description={t('seoCommunitiesDesc')}
        path="/communities"
        noIndex
        schema={{
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: t('home'), item: buildCanonical('/') },
            { '@type': 'ListItem', position: 2, name: t('communities'), item: buildCanonical('/communities') },
          ],
        }}
      />
      <main id='main-content' className='max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8'>
        <section className='relative overflow-hidden rounded-2xl mb-8 gradient-hero text-white'>
          <div className='relative p-6 sm:p-8'>
            <div className='flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4'>
              <div>
                <h1 className='text-2xl sm:text-3xl font-bold tracking-tight'>{t('discoverCommunities')}</h1>
                <p className='text-white/80 mt-1'>{t('communitiesHeroSub')}</p>
              </div>
              {user && (
                <Button
                  variant='secondary'
                  onClick={() => {
                    setShowCreate(true);
                    requestAnimationFrame(() => document.getElementById('create-community')?.scrollIntoView({ behavior: 'smooth' }));
                  }}
                  className='gap-2'
                >
                  <PlusCircle className='h-4 w-4' /> {t('createCommunity')}
                </Button>
              )}
            </div>
          </div>
        </section>

        {user && showCreate && (
          <Card id='create-community' className='mb-8 border-primary/20 hover:border-primary/40 transition'>
            <CardHeader className='bg-muted/40 rounded-t-xl'>
              <CardTitle className='tracking-tight'>{t('createCommunityTitle')}</CardTitle>
            </CardHeader>
            <CardContent className='space-y-4'>
              <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
                <Input placeholder={t('communityNamePlaceholder')} value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
                <Textarea className='md:col-span-2' placeholder={t('communityDescPlaceholder')} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
              </div>
              <div className='flex flex-col sm:flex-row gap-3'>
                <Button className='w-full sm:w-auto gap-2' disabled={creating} onClick={handleCreate}>{creating ? t('creating') : (<><PlusCircle className='h-4 w-4' /> {t('create')}</>)}</Button>
                <Button type='button' variant='outline' className='w-full sm:w-auto' onClick={() => setShowCreate(false)}>{t('cancel')}</Button>
              </div>
            </CardContent>
          </Card>
        )}

        {loading ? (
          <div className='grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6'>
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className='h-44 rounded-xl bg-muted/30 animate-pulse' />
            ))}
          </div>
        ) : (
          <div className='grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6'>
            {communities.map(c => {
              const membership = memberships[c.id];
              const memberCount = (c as any)._memberCount ?? 0;
              return (
                <Card key={c.id} className='group border-muted hover:border-primary/30 hover:shadow-lg transition duration-200 cursor-pointer'>
                  <CardContent className='p-5 flex flex-col h-full' onClick={() => navigate(`/communities/${c.id}`)}>
                    <div className='flex-1 space-y-2'>
                      <h2 className='text-lg font-semibold tracking-tight break-words group-hover:text-primary transition-colors'>{c.name}</h2>
                      <p className='text-sm text-muted-foreground line-clamp-3 break-words'>{c.description}</p>
                      <div className='mt-1 text-xs text-muted-foreground flex flex-wrap gap-3 items-center'>
                        <span className='inline-flex items-center gap-1'><Users className='h-3.5 w-3.5' /> {t('membersCount').replace('{count}', String(memberCount))}</span>
                        {(c as any).creator?.name && <span className='truncate max-w-[160px]'>• {t('admin')}: {(c as any).creator.name}</span>}
                      </div>
                      {membership && (
                        <div className='mt-1'>
                          <Badge variant={membership.role === 'admin' ? 'default' : 'secondary'} className='uppercase tracking-wide'>{membership.role}</Badge>
                        </div>
                      )}
                    </div>
                    <div className='mt-4 flex flex-wrap gap-2'>
                      {!membership && <Button size='sm' variant='outline' onClick={(e) => { e.stopPropagation(); handleJoin(c.id); }}>{t('join')}</Button>}
                      {membership && membership.role !== 'admin' && (
                        <Button size='sm' variant='outline' onClick={(e) => { e.stopPropagation(); handleLeave(c.id); }}>{t('leave')}</Button>
                      )}
                      {membership && (
                        <Button size='sm' className='gap-1' onClick={(e) => { e.stopPropagation(); navigate(`/communities/${c.id}`); }}>
                          {t('enter')} <ArrowRight className='h-4 w-4' />
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};

export default CommunitiesPage;
