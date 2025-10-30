import React, { useEffect, useState } from 'react';
import Header from '@/components/layout/Header';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Pin, PinOff } from 'lucide-react';
import SEO from '@/components/seo/SEO';
import { buildCanonical } from '@/lib/seo';
import { useI18n } from '@/i18n';

interface Row { id: string; user_a: string; user_b: string }
interface Profile { id: string; name: string | null; profile_picture_url: string | null; updated_at?: string | null }
interface Message { id: string; conversation_id: string; sender_id: string; content: string; created_at: string; read_at: string | null }

const Inbox: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { t } = useI18n();
  const [searchParams] = useSearchParams();
  const communityId = searchParams.get('community');
  const userId = user?.id;
  const [rows, setRows] = useState<Row[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [lastByConv, setLastByConv] = useState<Record<string, Message | null>>({});
  const [unreadByConv, setUnreadByConv] = useState<Record<string, number>>({});
  const [sharedByConv, setSharedByConv] = useState<Record<string, string | null>>({});
  const [pinned, setPinned] = useState<Set<string>>(new Set());
  const [profilePreview, setProfilePreview] = useState<{ id: string; name: string | null; url: string | null; updated_at?: string | null } | null>(null);
  // Append cache-busting param based on updated_at to avoid stale avatars
  const withCacheBust = (url?: string | null, version?: string | number | null) => {
    if (!url) return undefined as unknown as string | undefined;
    const v = version ? (typeof version === 'number' ? version : Date.parse(String(version))) : undefined;
    if (!v || Number.isNaN(v)) return url;
    try {
      const u = new URL(url);
      u.searchParams.set('v', String(v));
      return u.toString();
    } catch {
      const sep = url.includes('?') ? '&' : '?';
      return `${url}${sep}v=${encodeURIComponent(String(v))}`;
    }
  };

  const previewFromContent = (content: string): string => {
    try {
      const obj = JSON.parse(content);
      if (!obj || typeof obj !== 'object') return content;
      if (obj.type === 'deleted') {
        return t('messageDeleted');
      }
      if (obj.type === 'itinerary') {
        const planTitle = obj?.plan?.title as string | undefined;
        return planTitle ? `${t('sharedItinerary')}: ${planTitle}` : t('sharedItinerary');
      }
      if (obj.type === 'location') {
        const name = obj?.location?.name as string | undefined;
        return name ? `${t('sharedLocation')}: ${name}` : t('sharedLocation');
      }
      if (obj.type === 'bucket_list') {
        const len = Array.isArray(obj?.list) ? obj.list.length : 0;
        return t('sharedBucketList').replace('{count}', String(len));
      }
      if (obj.type === 'album') {
        const title = (obj?.title as string) || 'Album';
        const count = Number(obj?.count) || (Array.isArray(obj?.photos) ? obj.photos.length : 0);
        return t('sharedAlbum').replace('{title}', title).replace('{count}', String(count));
      }
      if (obj.type === 'expenses_split') {
        const total = Number(obj?.total);
        return Number.isFinite(total) ? `${t('sharedExpenseSplit')}: ₹${Math.round(total).toLocaleString()}` : t('sharedExpenseSplit');
      }
      if (obj.type === 'deal') {
        const dealTitle = obj?.deal?.title as string | undefined;
        return dealTitle ? `${t('sharedDeal')}: ${dealTitle}` : t('sharedDeal');
      }
      return content;
    } catch {
      return content;
    }
  };

  useEffect(() => {
    (async () => {
      if (!userId) return;
      const { data: convs } = await supabase
        .from('dm_conversations')
        .select('id, user_a, user_b')
        .or(`user_a.eq.${userId},user_b.eq.${userId}`);
      const list = (convs as Row[] | null) ?? [];
      setRows(list);
      const ids = Array.from(new Set(list.map(c => c.user_a === userId ? c.user_b : c.user_a)));
      if (ids.length) {
  const { data: profs } = await supabase.from('profiles').select('id,name,profile_picture_url,updated_at').in('id', ids);
        const map: Record<string, Profile> = {};
        (profs as Profile[] | null)?.forEach((p) => { map[p.id] = p; });
        setProfiles(map);
      }
      // compute shared community per conversation for back navigation
      if (ids.length) {
        const { data: mems } = await supabase
          .from('community_members')
          .select('community_id,user_id')
          .in('user_id', [userId, ...ids]);
        const byUser = new Map<string, Set<string>>();
        (mems || []).forEach((m: any) => {
          const set = byUser.get(m.user_id) || new Set<string>();
          set.add(m.community_id);
          byUser.set(m.user_id, set);
        });
        const mine = byUser.get(userId) || new Set<string>();
        const mapShared: Record<string, string | null> = {};
        for (const c of list) {
          const other = c.user_a === userId ? c.user_b : c.user_a;
          const theirs = byUser.get(other) || new Set<string>();
          let found: string | null = null;
          for (const cid of mine) { if (theirs.has(cid)) { found = cid; break; } }
          mapShared[c.id] = found;
        }
        setSharedByConv(mapShared);
      }
      // fetch last messages (batched)
      const mapLast: Record<string, Message | null> = {};
      if (list.length) {
        const convIds = list.map(c => c.id);
        const { data: allMsgs } = await supabase
          .from('dm_messages')
          .select('id, conversation_id, sender_id, content, created_at, read_at')
          .in('conversation_id', convIds)
          .order('created_at', { ascending: false });
        (allMsgs as Message[] | null)?.forEach((m) => {
          if (!mapLast[m.conversation_id]) mapLast[m.conversation_id] = m;
        });
        // fetch unread counts (batched total rows per conversation, aggregated client-side)
        const mapUnread: Record<string, number> = {};
        const { data: unreadRows } = await supabase
          .from('dm_messages')
          .select('conversation_id')
          .in('conversation_id', convIds)
          .neq('sender_id', userId)
          .is('read_at', null);
        (unreadRows as { conversation_id: string }[] | null)?.forEach(r => {
          mapUnread[r.conversation_id] = (mapUnread[r.conversation_id] || 0) + 1;
        });
        // ensure keys exist
        for (const id of convIds) {
          if (!(id in mapLast)) mapLast[id] = null;
          if (!(id in mapUnread)) mapUnread[id] = 0;
        }
        setLastByConv(mapLast);
        setUnreadByConv(mapUnread);
      } else {
        setLastByConv({});
        setUnreadByConv({});
      }
    })();
  }, [userId]);

  // Load/save pinned conversations per user
  useEffect(() => {
    if (!userId) { setPinned(new Set()); return; }
    try {
      const raw = localStorage.getItem(`dm:pinned:${userId}`);
      const arr: string[] = raw ? JSON.parse(raw) : [];
      setPinned(new Set(arr));
    } catch { setPinned(new Set()); }
  }, [userId]);

  const savePinned = (next: Set<string>) => {
    if (!userId) return;
    try { localStorage.setItem(`dm:pinned:${userId}`, JSON.stringify(Array.from(next))); } catch {}
  };

  const togglePin = (convId: string) => {
    setPinned(prev => {
      const next = new Set(prev);
      if (next.has(convId)) next.delete(convId); else next.add(convId);
      savePinned(next);
      return next;
    });
  };

  // Realtime updates for last message and unread counts
  useEffect(() => {
    if (!userId) return;
    // Use the new Realtime v2 API for listening to postgres changes
    const channel = supabase
      .channel(`inbox:${userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'dm_messages' },
        (payload) => {
          const msg = payload.new as Message;
          setRows(prevRows => {
            const exists = prevRows.some(r => r.id === msg.conversation_id);
            if (!exists) return prevRows;
            setLastByConv(prev => {
              const current = prev[msg.conversation_id];
              if (!current || current.created_at < msg.created_at) {
                return { ...prev, [msg.conversation_id]: msg };
              }
              return prev;
            });
            if (msg.sender_id !== userId) {
              setUnreadByConv(prev => ({ ...prev, [msg.conversation_id]: (prev[msg.conversation_id] || 0) + 1 }));
            }
            return prevRows;
          });
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'dm_messages' },
        (payload) => {
          const after = payload.new as Message;
          const before = payload.old as Message;
          if (after.read_at && !before.read_at && after.sender_id !== userId) {
            setUnreadByConv(prev => {
              const current = prev[after.conversation_id] || 0;
              return { ...prev, [after.conversation_id]: Math.max(0, current - 1) };
            });
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'dm_conversations', filter: `user_a=eq.${userId}` },
        async (payload) => {
          const conv = payload.new as Row;
          setRows(prev => (prev.some(r => r.id === conv.id) ? prev : [...prev, conv]));
          const otherId = conv.user_a === userId ? conv.user_b : conv.user_a;
          supabase.from('profiles').select('id,name,profile_picture_url,updated_at').eq('id', otherId).maybeSingle().then(({ data }) => {
            if (data) setProfiles(prev => ({ ...prev, [otherId]: data as Profile }));
          });
          // compute shared community for this new conversation
          const { data: mems2 } = await supabase
            .from('community_members')
            .select('community_id,user_id')
            .in('user_id', [userId, otherId]);
          const byUser2 = new Map<string, Set<string>>();
          (mems2 || []).forEach((m: any) => {
            const set = byUser2.get(m.user_id) || new Set<string>();
            set.add(m.community_id);
            byUser2.set(m.user_id, set);
          });
          const mine2 = byUser2.get(userId) || new Set<string>();
          const theirs2 = byUser2.get(otherId) || new Set<string>();
          let shared: string | null = null;
          for (const cid of mine2) { if (theirs2.has(cid)) { shared = cid; break; } }
          setSharedByConv(prev => ({ ...prev, [conv.id]: shared }));
          setLastByConv(prev => ({ ...prev, [conv.id]: prev[conv.id] ?? null }));
          setUnreadByConv(prev => ({ ...prev, [conv.id]: prev[conv.id] ?? 0 }));
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'dm_conversations', filter: `user_b=eq.${userId}` },
        async (payload) => {
          const conv = payload.new as Row;
          setRows(prev => (prev.some(r => r.id === conv.id) ? prev : [...prev, conv]));
          const otherId = conv.user_a === userId ? conv.user_b : conv.user_a;
          supabase.from('profiles').select('id,name,profile_picture_url,updated_at').eq('id', otherId).maybeSingle().then(({ data }) => {
            if (data) setProfiles(prev => ({ ...prev, [otherId]: data as Profile }));
          });
          // compute shared community for this new conversation
          const { data: mems2 } = await supabase
            .from('community_members')
            .select('community_id,user_id')
            .in('user_id', [userId, otherId]);
          const byUser2 = new Map<string, Set<string>>();
          (mems2 || []).forEach((m: any) => {
            const set = byUser2.get(m.user_id) || new Set<string>()
            set.add(m.community_id);
            byUser2.set(m.user_id, set);
          });
          const mine2 = byUser2.get(userId) || new Set<string>();
          const theirs2 = byUser2.get(otherId) || new Set<string>();
          let shared: string | null = null;
          for (const cid of mine2) { if (theirs2.has(cid)) { shared = cid; break; } }
          setSharedByConv(prev => ({ ...prev, [conv.id]: shared }));
          setLastByConv(prev => ({ ...prev, [conv.id]: prev[conv.id] ?? null }));
          setUnreadByConv(prev => ({ ...prev, [conv.id]: prev[conv.id] ?? 0 }));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  const { pinnedRows, otherRows } = React.useMemo(() => {
    const getTs = (c: Row) => {
      const m = lastByConv[c.id];
      return m ? new Date(m.created_at).getTime() : 0;
    };
    const all = [...rows];
    const p: Row[] = []; const o: Row[] = [];
    for (const c of all) { (pinned.has(c.id) ? p : o).push(c); }
    p.sort((a, b) => getTs(b) - getTs(a));
    o.sort((a, b) => getTs(b) - getTs(a));
    return { pinnedRows: p, otherRows: o };
  }, [rows, lastByConv, pinned]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-background to-muted/30">
      <Header />
      <SEO
        title={t('messages')}
        description={t('seoMessagesDesc')}
        path="/messages"
        noIndex
        schema={{
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: t('home'), item: buildCanonical('/') },
            { '@type': 'ListItem', position: 2, name: t('messages'), item: buildCanonical('/messages') },
          ],
        }}
      />
      <main id="main-content" className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex items-center justify-between mb-3">
          <h1 className="text-xl font-semibold" data-i18n="messagesHeading">{t('messagesHeading')}</h1>
          <Link className="text-sm underline" to={communityId ? `/communities/${communityId}` : '/communities'}>
            {communityId ? t('backToCommunity') : t('backToCommunities')}
          </Link>
        </div>
        <div className="rounded-xl border bg-card/50">
          {pinnedRows.length === 0 && otherRows.length === 0 && (
            <div className="p-4 text-sm text-muted-foreground" data-i18n="noConversationsYet">{t('noConversationsYet')}</div>
          )}
          {pinnedRows.length > 0 && (
            <div className="divide-y">
              <div className="px-3 pt-3 pb-1 text-xs uppercase tracking-wide text-muted-foreground/80">{t('pinned')}</div>
              {pinnedRows.map(c => {
                const otherId = c.user_a === user?.id ? c.user_b : c.user_a;
                const p = profiles[otherId];
                const last = lastByConv[c.id];
                const unread = unreadByConv[c.id] || 0;
                return (
                  <button key={c.id} onClick={() => {
                    const cidForChat = communityId || sharedByConv[c.id] || undefined;
                    navigate(cidForChat ? `/chat/${otherId}?community=${cidForChat}` : `/chat/${otherId}`);
                  }} className="w-full text-left p-3 hover:bg-muted/40 transition flex items-center gap-3">
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setProfilePreview({ id: otherId, name: p?.name || null, url: p?.profile_picture_url || null, updated_at: p?.updated_at }); }}
                      className="rounded-full focus:outline-none focus:ring-2 focus:ring-ring"
                      title={t('viewProfilePhoto')}
                      aria-label={t('viewProfilePhoto')}
                    >
                      <Avatar className="h-9 w-9">
                        <AvatarImage src={withCacheBust(p?.profile_picture_url, p?.updated_at)} alt={p?.name || 'Profile'} />
                        <AvatarFallback>{(p?.name || 'U').slice(0,2).toUpperCase()}</AvatarFallback>
                      </Avatar>
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Link to={`/users/${otherId}`} onClick={(e) => e.stopPropagation()} className="font-medium truncate hover:underline">{p?.name || otherId.slice(0,8)}</Link>
                        {unread > 0 && <span className="text-[10px] rounded-full bg-teal-600 text-white px-2 py-0.5">{unread}</span>}
                      </div>
                      <div className="text-sm text-muted-foreground truncate">{last ? previewFromContent(last.content) : t('noMessagesYet')}</div>
                    </div>
                    <div className="flex items-center gap-3">
                      {last && <div className="text-[11px] text-muted-foreground">{new Date(last.created_at).toLocaleString()}</div>}
                      <button title={t('unpin')} onClick={(e) => { e.stopPropagation(); togglePin(c.id); }} className="p-1 rounded hover:bg-muted/60">
                        <PinOff className="h-4 w-4" />
                      </button>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
          {otherRows.length > 0 && (
            <div className={`divide-y ${pinnedRows.length>0 ? 'mt-3 pt-2 border-t' : ''}`}>
              {pinnedRows.length > 0 && (
                <div className="px-3 pb-1 text-xs uppercase tracking-wide text-muted-foreground/80">{t('all')}</div>
              )}
              {otherRows.map(c => {
            const otherId = c.user_a === user?.id ? c.user_b : c.user_a;
            const p = profiles[otherId];
            const last = lastByConv[c.id];
            const unread = unreadByConv[c.id] || 0;
            return (
              <button key={c.id} onClick={() => {
                const cidForChat = communityId || sharedByConv[c.id] || undefined;
                navigate(cidForChat ? `/chat/${otherId}?community=${cidForChat}` : `/chat/${otherId}`);
              }} className="w-full text-left p-3 hover:bg-muted/40 transition flex items-center gap-3">
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setProfilePreview({ id: otherId, name: p?.name || null, url: p?.profile_picture_url || null, updated_at: p?.updated_at }); }}
                  className="rounded-full focus:outline-none focus:ring-2 focus:ring-ring"
                  title={t('viewProfilePhoto')}
                  aria-label={t('viewProfilePhoto')}
                >
                  <Avatar className="h-9 w-9">
                    <AvatarImage src={withCacheBust(p?.profile_picture_url, p?.updated_at)} alt={p?.name || 'Profile'} />
                    <AvatarFallback>{(p?.name || 'U').slice(0,2).toUpperCase()}</AvatarFallback>
                  </Avatar>
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Link to={`/users/${otherId}`} onClick={(e) => e.stopPropagation()} className="font-medium truncate hover:underline">{p?.name || otherId.slice(0,8)}</Link>
                    {unread > 0 && <span className="text-[10px] rounded-full bg-teal-600 text-white px-2 py-0.5">{unread}</span>}
                  </div>
                  <div className="text-sm text-muted-foreground truncate">{last ? previewFromContent(last.content) : t('noMessagesYet')}</div>
                </div>
                    <div className="flex items-center gap-3">
                      {last && <div className="text-[11px] text-muted-foreground">{new Date(last.created_at).toLocaleString()}</div>}
                      <button title={t('pin')} onClick={(e) => { e.stopPropagation(); togglePin(c.id); }} className="p-1 rounded hover:bg-muted/60">
                        <Pin className="h-4 w-4" />
                      </button>
                    </div>
              </button>
              );})}
            </div>
          )}
        </div>
      </main>
      {/* Profile photo preview dialog */}
      <Dialog open={!!profilePreview} onOpenChange={(o) => { if (!o) setProfilePreview(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{profilePreview?.name || t('profilePhoto')}</DialogTitle>
          </DialogHeader>
          <div className="w-full animate-in fade-in-50 zoom-in-95 duration-200">
            {profilePreview?.url ? (
              <img src={withCacheBust(profilePreview.url, profilePreview?.updated_at)} alt={profilePreview?.name || t('profile') } className="w-full h-auto rounded-md object-contain bg-muted" />
            ) : (
              <div className="w-full aspect-square flex items-center justify-center bg-muted rounded-md">
                <span className="text-4xl font-semibold">{(profilePreview?.name || 'U').slice(0,2).toUpperCase()}</span>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default Inbox;
