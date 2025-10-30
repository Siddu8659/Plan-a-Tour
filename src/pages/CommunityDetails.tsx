import React, { useEffect, useState, useCallback } from 'react';
import Header from '@/components/layout/Header';
import { supabase } from '@/integrations/supabase/client';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { Community, CommunityMember } from '@/types/community';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { PostList } from '@/components/community/PostList';
import { ItinerariesList } from '@/components/community/ItinerariesList';
import { PollsList } from '@/components/community/PollsList';
import { Users, MoreVertical, MessageSquare, ShieldCheck, Trash2, PencilLine, PlusCircle } from 'lucide-react';
import { cacheGet, cacheSet } from '@/lib/cache';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import SEO from '@/components/seo/SEO';
import { buildCanonical } from '@/lib/seo';

const CommunityDetails: React.FC = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [community, setCommunity] = useState<Community | null>(null);
  const [members, setMembers] = useState<CommunityMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({ name: '', description: '' });
  const [saving, setSaving] = useState(false);
  const [joining, setJoining] = useState(false);
  const [showComposer, setShowComposer] = useState(false);
  // Tabs state (must be declared before any conditional return to avoid hook order issues)
  const [tab, setTab] = useState<'posts' | 'itineraries' | 'polls' | 'members'>(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const t = sp.get('tab');
      if (t === 'posts' || t === 'itineraries' || t === 'polls' || t === 'members') return t;
    } catch {}
    return 'posts';
  });

  const focusId = (() => {
    try { return new URLSearchParams(location.search).get('focus') || undefined; } catch { return undefined; }
  })();

  useEffect(() => {
    try {
      const sp = new URLSearchParams(location.search);
      const t = sp.get('tab');
      if (t === 'posts' || t === 'itineraries' || t === 'polls' || t === 'members') setTab(t);
    } catch {}
  }, [location.search]);

  const setTabAndUrl = (t: 'posts'|'itineraries'|'members'|'polls') => {
    setTab(t);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', t);
      url.searchParams.delete('focus');
      window.history.replaceState({}, '', url.toString());
    } catch {}
  };

  const isAdmin = !!members.find(m => m.user_id === user?.id && m.role === 'admin');
  const isMember = !!members.find(m => m.user_id === user?.id);
  const isCreator = !!community && user?.id === community.creator_id;

  const load = useCallback(async () => {
    if (!id) return;
    // show cached snapshot instantly while refreshing
    const snap = cacheGet<any>(`community:${id}`);
    if (snap) {
      setCommunity(snap.community as Community);
      setMembers(snap.members as CommunityMember[]);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const { data, error } = await supabase.from('communities').select('*').eq('id', id).maybeSingle();
      if (error) throw error;
      setCommunity(data as unknown as Community);
      if (data) {
        // Fetch members without implicit join (no FK to profiles in schema cache)
        const { data: memberRows, error: memErr } = await supabase
          .from('community_members')
          .select('id, community_id, user_id, role, joined_at')
          .eq('community_id', data.id);
        if (!memErr && memberRows) {
          const baseMembers = memberRows as any[];
          // Fetch distinct profile records
            const profileIds = Array.from(new Set(baseMembers.map(r => r.user_id)));
            let profilesMap: Record<string, { name: string | null; profile_picture_url: string | null }> = {};
            if (profileIds.length) {
              const { data: profileRows } = await supabase
                .from('profiles')
                .select('id, name, profile_picture_url')
                .in('id', profileIds as string[]);
              profileRows?.forEach((p: any) => {
                profilesMap[p.id] = { name: p.name || null, profile_picture_url: p.profile_picture_url || null };
              });
            }
            let enriched = baseMembers.map(r => ({
              id: r.id,
              community_id: r.community_id,
              user_id: r.user_id,
              role: r.role,
              joined_at: r.joined_at,
              profile: profilesMap[r.user_id] || { name: null, profile_picture_url: null }
            })) as CommunityMember[];
            // Fallback: ensure creator is an admin member
            if (data.creator_id) {
              const creatorMember = enriched.find(m => m.user_id === data.creator_id);
              if (!creatorMember && user?.id === data.creator_id) {
                // Auto insert membership as admin
                const { data: inserted, error: insErr } = await supabase
                  .from('community_members')
                  .insert([{ community_id: data.id, user_id: data.creator_id, role: 'admin' }])
                  .select()
                  .maybeSingle();
                if (!insErr && inserted) {
                  enriched.push({
                    id: (inserted as any).id,
                    community_id: data.id,
                    user_id: data.creator_id,
                    role: 'admin',
                    joined_at: (inserted as any).joined_at || new Date().toISOString(),
                    profile: profilesMap[data.creator_id] || { name: null, profile_picture_url: null }
                  });
                }
              } else if (creatorMember && creatorMember.role !== 'admin' && user?.id === data.creator_id) {
                // Attempt self-upgrade if somehow not admin
                const { error: upErr } = await supabase
                  .from('community_members')
                  .update({ role: 'admin' })
                  .eq('id', creatorMember.id);
                if (!upErr) {
                  enriched = enriched.map(m => m.id === creatorMember.id ? { ...m, role: 'admin' } : m);
                }
              }
            }
            setMembers(enriched);
            cacheSet(`community:${data.id}`, { community: data, members: enriched });
        }
      }
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Failed to load community', variant: 'destructive' });
    } finally { setLoading(false); }
  }, [id, toast]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (community && !editing) {
      setEditForm({ name: community.name, description: community.description || '' });
    }
  }, [community, editing]);

  const handleJoin = async () => {
    if (!user || !community) return;
    setJoining(true);
    try {
      const { error } = await supabase.from('community_members').insert([{ community_id: community.id, user_id: user.id }]);
      if (error) {
        const msg = error.message || '';
        if ((error as any).code === '23505' || /duplicate key/i.test(msg) || /already exists/i.test(msg)) {
          toast({ title: 'Already a member' });
        } else {
          throw error;
        }
      } else {
        toast({ title: 'Joined community' });
        // Optimistic update
        setMembers(prev => {
          if (prev.some(m => m.user_id === user.id)) return prev;
          return [...prev, { id: 'temp-' + user.id, community_id: community.id, user_id: user.id, role: 'member', joined_at: new Date().toISOString(), profile: { name: null, profile_picture_url: null } } as CommunityMember];
        });
      }
      await load();
    } catch (e: any) { toast({ title: 'Error', description: e.message || 'Join failed', variant: 'destructive' }); }
    finally { setJoining(false); }
  };

  const handleLeave = async () => {
    if (!user || !community) return;
    const me = members.find(m => m.user_id === user.id);
    if (me?.role === 'admin') {
      toast({ title: 'Transfer admin first', description: 'Assign another admin before leaving', variant: 'destructive' });
      return;
    }
    try {
      const { error } = await supabase.from('community_members').delete().eq('community_id', community.id).eq('user_id', user.id);
      if (error) throw error;
      toast({ title: 'Left community' });
  // Optimistic removal
  setMembers(prev => prev.filter(m => m.user_id !== user.id));
  load();
    } catch (e: any) { toast({ title: 'Error', description: e.message || 'Failed to leave', variant: 'destructive' }); }
  };

  const handleRemoveMember = async (memberId: string) => {
    if (!community || !isAdmin) return;
    try {
      const member = members.find(m => m.id === memberId);
      if (!member) return;
      if (member.role === 'admin') {
        toast({ title: 'Cannot remove admin', variant: 'destructive' });
        return;
      }
      // Optimistic local removal
      setMembers(prev => prev.filter(m => m.id !== memberId));
      const { error } = await supabase
        .from('community_members')
        .delete()
        .eq('id', memberId);
      if (error) throw error;
      // Treat absence of return data as success (PostgREST may omit body)
      toast({ title: 'Member removed' });
    } catch (e: any) { toast({ title: 'Error', description: e.message || 'Failed to remove', variant: 'destructive' }); load(); }
  };

  const handleTransferAdmin = async (memberId: string) => {
    if (!community || !isAdmin || !user) return;
    try {
      // Promote target first (we still have admin rights), then demote self
      const { error: promoteErr } = await supabase.from('community_members').update({ role: 'admin' }).eq('id', memberId);
      if (promoteErr) throw promoteErr;
      const { error } = await supabase.from('community_members').update({ role: 'member' }).eq('community_id', community.id).eq('user_id', user.id);
      if (error) throw error;
      toast({ title: 'Admin transferred' });
      load();
    } catch (e: any) { toast({ title: 'Error', description: e.message || 'Transfer failed', variant: 'destructive' }); }
  };

  const handleClaimAdmin = async () => {
    if (!community || !user || !isCreator || isAdmin) return;
    try {
      // If user lacks membership, insert; else upgrade role
      let existing = members.find(m => m.user_id === user.id);
      if (!existing) {
        // Re-fetch directly in case local state stale
        const { data: fresh, error: fetchErr } = await supabase
          .from('community_members')
          .select('*')
          .eq('community_id', community.id)
          .eq('user_id', user.id)
          .maybeSingle();
        if (!fetchErr && fresh) {
          existing = fresh as any;
        }
      }
      if (!existing) {
        const { error: insErr } = await supabase
          .from('community_members')
          .insert([{ community_id: community.id, user_id: user.id, role: 'admin' }]);
        if (insErr) throw insErr;
      } else if (existing.role !== 'admin') {
        const { error: upErr } = await supabase
          .from('community_members')
          .update({ role: 'admin' })
          .eq('id', existing.id);
        if (upErr) throw upErr;
      }
      toast({ title: 'Admin claimed' });
      await load();
    } catch (e: any) { toast({ title: 'Error', description: e.message || 'Failed to claim admin', variant: 'destructive' }); }
  };

  const handleSave = async () => {
    if (!community || !isAdmin) return;
    setSaving(true);
    try {
      const { error } = await supabase.from('communities').update({ name: editForm.name, description: editForm.description || null }).eq('id', community.id);
      if (error) throw error;
      toast({ title: 'Community updated' });
      setEditing(false);
      load();
    } catch (e: any) { toast({ title: 'Error', description: e.message || 'Update failed', variant: 'destructive' }); }
    finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!community || !isAdmin) return;
    if (!confirm('Delete this community? This cannot be undone.')) return;
    try {
      const { error } = await supabase.from('communities').delete().eq('id', community.id);
      if (error) throw error;
      toast({ title: 'Community deleted' });
      navigate('/communities');
    } catch (e: any) { toast({ title: 'Error', description: e.message || 'Delete failed', variant: 'destructive' }); }
  };

  if (loading) {
    return (
      <div className='min-h-screen bg-gradient-to-b from-background via-background to-muted/30'>
        <Header />
  <main id='main-content' className='max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8'>
          <div className='space-y-4'>
            <div className='h-32 rounded-2xl bg-muted/40 animate-pulse' />
            <div className='h-10 w-40 bg-muted/30 rounded animate-pulse' />
            <div className='space-y-3'>
              <div className='h-24 rounded-lg bg-muted/30 animate-pulse' />
              <div className='h-24 rounded-lg bg-muted/30 animate-pulse' />
              <div className='h-24 rounded-lg bg-muted/30 animate-pulse' />
            </div>
          </div>
        </main>
      </div>
    );
  }
  if (!community) {
    return <div className='min-h-screen bg-gray-50'><Header /><div className='max-w-4xl mx-auto p-8 text-gray-600'>Not found</div></div>;
  }
  const adminMember = members.find(m => m.role === 'admin');
  const memberCount = members.length;
  return (
    <div className='min-h-screen bg-gradient-to-b from-background via-background to-muted/30'>
      <Header />
      <SEO
        title={community?.name ? `${community.name} community` : 'Community'}
        description={community?.description || 'View community posts, itineraries, polls, and members.'}
        path={`/communities/${community?.id || ''}`}
        noIndex
        schema={{
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: buildCanonical('/') },
            { '@type': 'ListItem', position: 2, name: 'Communities', item: buildCanonical('/communities') },
            community?.name ? { '@type': 'ListItem', position: 3, name: community.name, item: buildCanonical(`/communities/${community.id}`) } : undefined,
          ].filter(Boolean),
        }}
      />
      <main id='main-content' className='max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8'>
        <div className='flex flex-col gap-6'>
          {!editing && (
            <section className='relative overflow-hidden rounded-2xl animate-in fade-in-50 slide-in-from-bottom-2'>
              <div className='bg-gradient-to-r from-teal-600 to-orange-500 p-6 sm:p-8 text-white'>
                <div className='flex flex-col md:flex-row md:items-end md:justify-between gap-4'>
                  <div className='min-w-0'>
                    <h1 className='text-2xl sm:text-3xl font-bold tracking-tight break-words'>{community.name}</h1>
                    <div className='mt-2 flex flex-wrap items-center gap-3 text-sm text-white/90'>
                      <span className='inline-flex items-center gap-1'><Users className='h-4 w-4' /> {memberCount} member{memberCount === 1 ? '' : 's'}</span>
                      {adminMember && (
                        <span className='flex items-center gap-1'>
                          <span className='text-white/70'>Admin:</span>
                          <span className='font-medium'>{adminMember.profile?.name || adminMember.user_id.slice(0,8)}</span>
                        </span>
                      )}
                    </div>
                  </div>
                  <div className='flex flex-wrap gap-2'>
                    {isMember && (
                      <Badge variant={isAdmin ? 'secondary' : 'outline'} className='self-center uppercase tracking-wide bg-white/20 text-white border-white/30'>
                        {isAdmin ? 'Admin' : 'Member'}
                      </Badge>
                    )}
                    {isCreator && !isAdmin && (
                      <Button variant='secondary' onClick={handleClaimAdmin}>Claim Admin</Button>
                    )}
                    {!isMember && <Button variant='secondary' onClick={handleJoin} disabled={joining}>{joining ? 'Joining...' : 'Join'}</Button>}
                    {isMember && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant='secondary' className='inline-flex items-center'>
                            Actions
                            <MoreVertical className='ml-2 h-4 w-4' />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align='end' className='w-56'>
                          <DropdownMenuItem onSelect={() => setShowComposer(v => !v)}>
                            <PlusCircle className='mr-2 h-4 w-4' />
                            {showComposer ? 'Hide Post Form' : 'Create Post'}
                          </DropdownMenuItem>
                          {isAdmin && !editing && (
                            <DropdownMenuItem onSelect={() => setEditing(true)}>
                              <PencilLine className='mr-2 h-4 w-4' />
                              Edit
                            </DropdownMenuItem>
                          )}
                          {isAdmin && (
                            <DropdownMenuItem onSelect={handleDelete} className='text-red-600 focus:text-red-600'>
                              <Trash2 className='mr-2 h-4 w-4' />
                              Delete
                            </DropdownMenuItem>
                          )}
                          {!isAdmin && (
                            <DropdownMenuItem onSelect={handleLeave}>
                              Leave
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </div>
                {community.description && (
                  <p className='mt-3 text-white/90 whitespace-pre-line break-words'>{community.description}</p>
                )}
              </div>
            </section>
          )}
          {editing && (
            <div className='flex flex-col gap-4 animate-in fade-in-50 slide-in-from-bottom-2'>
              <div className='flex flex-col md:flex-row md:items-start md:justify-between gap-4'>
                <div className='flex-1 min-w-0'>
                  <Input className='max-w-md w-full' value={editForm.name} onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))} />
                </div>
                <div className='flex flex-wrap gap-2'>
                  <Button onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save'}</Button>
                  <Button variant='destructive' onClick={handleDelete}>Delete</Button>
                </div>
              </div>
              <Textarea rows={4} value={editForm.description} onChange={e => setEditForm(f => ({ ...f, description: e.target.value }))} />
            </div>
          )}
          <div className='border-b flex gap-6 overflow-x-auto no-scrollbar' role='tablist' aria-label='Community sections'>
            <button
              role='tab'
              aria-selected={tab === 'posts'}
              className={`pb-2 -mb-px border-b-2 ${tab === 'posts' ? 'border-transparent bg-clip-text text-transparent bg-gradient-to-r from-teal-600 to-orange-500' : 'border-transparent text-muted-foreground'} font-semibold transition-colors`}
              onClick={() => setTabAndUrl('posts')}
            >Posts</button>
            <button
              role='tab'
              aria-selected={tab === 'itineraries'}
              className={`pb-2 -mb-px border-b-2 ${tab === 'itineraries' ? 'border-transparent bg-clip-text text-transparent bg-gradient-to-r from-teal-600 to-orange-500' : 'border-transparent text-muted-foreground'} font-semibold transition-colors`}
              onClick={() => setTabAndUrl('itineraries')}
            >Itineraries</button>
            <button
              role='tab'
              aria-selected={tab === 'members'}
              className={`pb-2 -mb-px border-b-2 ${tab === 'members' ? 'border-transparent bg-clip-text text-transparent bg-gradient-to-r from-teal-600 to-orange-500' : 'border-transparent text-muted-foreground'} font-semibold transition-colors`}
              onClick={() => setTabAndUrl('members')}
            >Members</button>
            <button
              role='tab'
              aria-selected={tab === 'polls'}
              className={`pb-2 -mb-px border-b-2 ${tab === 'polls' ? 'border-transparent bg-clip-text text-transparent bg-gradient-to-r from-teal-600 to-orange-500' : 'border-transparent text-muted-foreground'} font-semibold transition-colors`}
              onClick={() => setTabAndUrl('polls')}
            >Polls & Q&A</button>
          </div>
          <div>
            {tab === 'posts' && (
              <section role='tabpanel' aria-label='Posts list' className='space-y-4 animate-in fade-in-50 slide-in-from-bottom-2'>
                <PostList
                  key={`posts:${focusId || ''}`}
                  communityId={community.id}
                  isMember={isMember}
                  isAdmin={isAdmin}
                  showComposer={showComposer}
                  onPost={() => setShowComposer(false)}
                  focusId={focusId}
                />
              </section>
            )}
            {tab === 'itineraries' && (
              <section role='tabpanel' aria-label='Itineraries' className='space-y-4 animate-in fade-in-50 slide-in-from-bottom-2'>
                <ItinerariesList key={`itins:${focusId || ''}`} communityId={community.id} isMember={isMember} isAdmin={isAdmin} focusId={focusId} />
              </section>
            )}
            {tab === 'members' && (
              <section role='tabpanel' aria-label='Members list' className='animate-in fade-in-50 slide-in-from-bottom-2'>
                <Card className='mb-8 border-muted'>
                  <CardHeader><CardTitle>Members</CardTitle></CardHeader>
                  <CardContent>
                    <div className='space-y-3'>
                      {members.map(m => {
                        const adminBadge = m.role === 'admin';
                        return (
                          <div key={m.id} className='flex flex-col sm:flex-row sm:items-center justify-between gap-3 border rounded-lg p-3 bg-card/50 hover:border-primary/40 hover:shadow-md transition'>
                            <button className='flex items-center gap-3 min-w-0 text-left flex-1' onClick={() => navigate(`/users/${m.user_id}`)}>
                              <Avatar className='h-8 w-8'>
                                <AvatarImage src={m.profile?.profile_picture_url || undefined} />
                                <AvatarFallback>{m.profile?.name?.charAt(0) || 'U'}</AvatarFallback>
                              </Avatar>
                              <div className='min-w-0'>
                                <div className='font-medium text-gray-900 break-words hover:underline'>{m.profile?.name || m.user_id.slice(0,8)}</div>
                                <div className='text-xs text-gray-500 capitalize'>{m.role}</div>
                              </div>
                              {adminBadge && <Badge>Admin</Badge>}
                            </button>
                            {(() => {
                              const canMessage = m.user_id !== user?.id;
                              const canAdminister = isAdmin && m.user_id !== user?.id;
                              if (!canMessage && !canAdminister) return null;
                              return (
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button variant='ghost' size='icon' className='h-8 w-8'>
                                      <MoreVertical className='h-4 w-4' />
                                      <span className='sr-only'>Open member actions</span>
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align='end' className='w-44'>
                                    {canMessage && (
                                      <DropdownMenuItem onSelect={() => navigate(`/chat/${m.user_id}?community=${community.id}`)}>
                                        <MessageSquare className='mr-2 h-4 w-4' />
                                        Message
                                      </DropdownMenuItem>
                                    )}
                                    {canMessage && canAdminister && <DropdownMenuSeparator />}
                                    {canAdminister && (
                                      <>
                                        <DropdownMenuItem onSelect={() => handleTransferAdmin(m.id)}>
                                          <ShieldCheck className='mr-2 h-4 w-4' />
                                          Make Admin
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onSelect={() => handleRemoveMember(m.id)} className='text-red-600 focus:text-red-600'>
                                          <Trash2 className='mr-2 h-4 w-4' />
                                          Remove
                                        </DropdownMenuItem>
                                      </>
                                    )}
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              );
                            })()}
                          </div>
                        );
                      })}
                      {!members.length && <div className='text-sm text-gray-500'>No members yet.</div>}
                    </div>
                  </CardContent>
                </Card>
              </section>
            )}
            {tab === 'polls' && (
              <section role='tabpanel' aria-label='Polls and Q&A' className='space-y-4 animate-in fade-in-50 slide-in-from-bottom-2'>
                <PollsList key={`polls:${focusId || ''}`} communityId={community.id} isMember={isMember} isAdmin={isAdmin} focusId={focusId} />
              </section>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default CommunityDetails;
