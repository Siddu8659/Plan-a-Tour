import React, { useEffect, useRef, useState } from 'react';
import Header from '@/components/layout/Header';
import { useParams, useNavigate, Link, useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { MapPin, Clock, Share2, ListChecks, Calculator, Images, ChevronLeft, ChevronRight, Download, Tag, Paperclip, MoreVertical, BellOff, ShieldBan, ChevronDown, Check, CheckCheck } from 'lucide-react';
import JSZip from 'jszip';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

import { useToast } from '@/hooks/use-toast';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import ThemeToggle from '@/components/ui/theme-toggle';
import SEO from '@/components/seo/SEO';
import { useI18n } from '@/i18n';

interface Profile { id: string; name: string | null; profile_picture_url: string | null; updated_at?: string | null }

interface Message { id: string; conversation_id: string; sender_id: string; content: string; created_at: string; read_at?: string | null }

import { Tables } from '@/integrations/supabase/types';
type TourPlan = Tables<'tour_plans'>;

interface NominatimResult {
  display_name: string;
  lat: string;
  lon: string;
}

async function getOrCreateConversation(targetId: string): Promise<string | null> {
  const me = (await supabase.auth.getUser()).data.user?.id;
  if (!me || !targetId || me === targetId) return null;

  // Look for an existing conversation where (user_a=me AND user_b=target) OR (user_a=target AND user_b=me)
  const { data: existing } = await supabase
    .from('dm_conversations')
    .select('id')
    .or(`and(user_a.eq.${me},user_b.eq.${targetId}),and(user_a.eq.${targetId},user_b.eq.${me})`)
    .maybeSingle();

  if (existing?.id) return existing.id as unknown as string;

  // Create if not exists (unique index protects duplicates)
  const { data: created, error: insErr } = await supabase
    .from('dm_conversations')
    .insert([{ user_a: me, user_b: targetId }])
    .select('id')
    .maybeSingle();

  if (created?.id) return created.id as unknown as string;

  // If unique violation raced, read again
  if (insErr && (insErr as { code?: string })?.code === '23505') {
    const { data: again } = await supabase
      .from('dm_conversations')
      .select('id')
      .or(`and(user_a.eq.${me},user_b.eq.${targetId}),and(user_a.eq.${targetId},user_b.eq.${me})`)
      .maybeSingle();
    if (again?.id) return again.id as unknown as string;
  }
  return null;
}

const DirectChat: React.FC = () => {
  const { userId } = useParams();
  const { user } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const communityId = searchParams.get('community');
  const from = searchParams.get('from');
  const rawReturnTo = searchParams.get('return');
  const safeReturnTo = rawReturnTo && rawReturnTo.startsWith('/') ? rawReturnTo : null;
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [targetProfile, setTargetProfile] = useState<Profile | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [otherTyping, setOtherTyping] = useState(false);
  const [otherOnline, setOtherOnline] = useState(false);
  const [fallbackCommunityId, setFallbackCommunityId] = useState<string | null>(null);
  const backHref = React.useMemo(() => (
    (from === 'partners' && safeReturnTo)
      ? safeReturnTo
      : (communityId ? `/communities/${communityId}` : (fallbackCommunityId ? `/communities/${fallbackCommunityId}` : '/communities'))
  ), [from, safeReturnTo, communityId, fallbackCommunityId]);
  const [isMuted, setIsMuted] = useState(false);
  const [isBlocked, setIsBlocked] = useState<{ iBlockedThem: boolean; theyBlockedMe: boolean }>({ iBlockedThem: false, theyBlockedMe: false });
  const endRef = useRef<HTMLDivElement | null>(null);
  const chanRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [myPlans, setMyPlans] = useState<TourPlan[]>([]);
  const [plansLoading, setPlansLoading] = useState(false);
  const [shareLocOpen, setShareLocOpen] = useState(false);
  const [locQuery, setLocQuery] = useState('');
  const [locResults, setLocResults] = useState<NominatimResult[]>([]);
  const [locLoading, setLocLoading] = useState(false);
  const [bucketOpen, setBucketOpen] = useState(false);
  const [bucketInput, setBucketInput] = useState('');
  const [myBucket, setMyBucket] = useState<string[]>([]);
  const { toast } = useToast();

  type ExpenseCategory = 'flight' | 'hotel' | 'taxi' | 'food' | 'other';
  type ExpenseItem = { id: string; label: string; category: ExpenseCategory; amount: number };
  const [splitOpen, setSplitOpen] = useState(false);
  const [expItems, setExpItems] = useState<ExpenseItem[]>([]);
  const [expLabel, setExpLabel] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('flight');
  const [expAmount, setExpAmount] = useState('');
  const [expPeople, setExpPeople] = useState<number>(2);

  type AlbumPhoto = { id: string; url: string; caption?: string };
  const [albumOpen, setAlbumOpen] = useState(false);
  const [albumTitle, setAlbumTitle] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [photoCaption, setPhotoCaption] = useState('');
  const [albumPhotos, setAlbumPhotos] = useState<AlbumPhoto[]>([]);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxTitle, setLightboxTitle] = useState('');
  const [lightboxPhotos, setLightboxPhotos] = useState<{ url: string; caption?: string }[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [profileImageOpen, setProfileImageOpen] = useState(false);
  const albumFileRef = React.useRef<HTMLInputElement | null>(null);
  const [uploadingAlbum, setUploadingAlbum] = useState(false);
  // Helper to append a stable cache-busting param based on updated_at
  const withCacheBust = (url?: string | null, version?: string | number | null) => {
    if (!url) return undefined;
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
  type DealCategory = 'flight' | 'hotel' | 'activity' | 'package' | 'other';
  const [dealOpen, setDealOpen] = useState(false);
  const [dealTitle, setDealTitle] = useState('');
  const [dealCategory, setDealCategory] = useState<DealCategory>('flight');
  const [dealPrice, setDealPrice] = useState('');
  const [dealOriginal, setDealOriginal] = useState('');
  const [dealCurrency, setDealCurrency] = useState('INR');
  const [dealProvider, setDealProvider] = useState('');
  const [dealUrl, setDealUrl] = useState('');
  const [dealCode, setDealCode] = useState('');
  const [dealValid, setDealValid] = useState('');
  const [dealDesc, setDealDesc] = useState('');
  const [albumUploadTotal, setAlbumUploadTotal] = useState(0);
  const [albumUploadDone, setAlbumUploadDone] = useState(0);
  const [hiddenByMe, setHiddenByMe] = useState<Set<string>>(new Set());
  const [actionsFor, setActionsFor] = useState<string | null>(null);
  const [editingFor, setEditingFor] = useState<{ id: string; text: string } | null>(null);
  const [editingSplitFor, setEditingSplitFor] = useState<string | null>(null);
  const [editingAlbumFor, setEditingAlbumFor] = useState<string | null>(null);
  const [editingBucketFor, setEditingBucketFor] = useState<string | null>(null);
  const [editingBucketOpen, setEditingBucketOpen] = useState(false);
  const [editingBucketList, setEditingBucketList] = useState<string[]>([]);
  const [editingBucketInput, setEditingBucketInput] = useState('');
  const longPressTimer = useRef<number | null>(null);

  useEffect(() => {
    (async () => {
      if (!userId) return;
  const { data: p } = await supabase.from('profiles').select('id, name, profile_picture_url, updated_at').eq('id', userId).maybeSingle();
  setTargetProfile((p as Profile | null) ?? null);
      const cid = await getOrCreateConversation(userId);
      setConversationId(cid);
      if (cid) {
        const { data: initial } = await supabase
          .from('dm_messages')
          .select('id, conversation_id, sender_id, content, created_at, read_at')
          .eq('conversation_id', cid)
          .order('created_at', { ascending: true });
        setMessages(((initial as unknown) as Message[] | null) ?? []);

        // Load mute state for me on this conversation
        if (user?.id) {
          const { data: muteRow } = await supabase
            .from('dm_mutes')
            .select('id')
            .eq('conversation_id', cid)
            .eq('user_id', user.id)
            .maybeSingle();
          setIsMuted(!!muteRow);
        }
      }
      // If no community query param, try to infer a shared community for Back
      if (!communityId && user?.id) {
        const other = userId;
        const { data: memberships } = await supabase
          .from('community_members')
          .select('community_id, user_id')
          .in('user_id', [user.id, other]);
        if (memberships && memberships.length) {
          const counts = new Map<string, number>();
          const rows = memberships as Array<{ community_id: string; user_id: string }>; // narrow type to avoid any
          rows.forEach(m => counts.set(m.community_id, (counts.get(m.community_id) || 0) + 1));
          for (const [cid2, cnt] of counts.entries()) {
            if (cnt >= 2) { setFallbackCommunityId(cid2); break; }
          }
        }
      }
    })();
  }, [userId]);

  // Check block state both ways
  useEffect(() => {
    (async () => {
      if (!user?.id || !userId) return;
      const me = user.id;
      const other = userId;
      const { data: rows } = await supabase
        .from('dm_blocks')
        .select('blocker_id, blocked_id')
        .or(`and(blocker_id.eq.${me},blocked_id.eq.${other}),and(blocker_id.eq.${other},blocked_id.eq.${me})`);
      const list = (rows as Array<{ blocker_id: string; blocked_id: string }> | null) || [];
      const iBlockedThem = list.some(r => r.blocker_id === me && r.blocked_id === other);
      const theyBlockedMe = list.some(r => r.blocker_id === other && r.blocked_id === me);
      setIsBlocked({ iBlockedThem, theyBlockedMe });
    })();
  }, [user?.id, userId]);

  const toggleMute = async () => {
    if (!conversationId || !user?.id) return;
    if (isMuted) {
      await supabase.from('dm_mutes').delete().eq('conversation_id', conversationId).eq('user_id', user.id);
      setIsMuted(false);
      toast({ title: 'Unmuted', description: 'You will receive notifications for this chat.' });
    } else {
      await supabase.from('dm_mutes').insert([{ conversation_id: conversationId, user_id: user.id }]);
      setIsMuted(true);
      toast({ title: 'Muted', description: 'Notifications are silenced for this chat.' });
    }
  };

  const toggleBlock = async () => {
    if (!user?.id || !userId) return;
    const me = user.id; const other = userId;
    if (isBlocked.iBlockedThem) {
      await supabase.from('dm_blocks').delete().eq('blocker_id', me).eq('blocked_id', other);
      setIsBlocked(prev => ({ ...prev, iBlockedThem: false }));
      toast({ title: 'Unblocked', description: 'You can exchange messages again.' });
    } else {
      const { error } = await supabase.from('dm_blocks').insert([{ blocker_id: me, blocked_id: other }]);
      if (!error) {
        setIsBlocked({ iBlockedThem: true, theyBlockedMe: false });
        toast({ title: 'Blocked', description: 'They can’t message you and you can’t message them.' });
      } else {
        toast({ title: 'Block failed', description: error.message, variant: 'destructive' });
      }
    }
  };

  useEffect(() => {
    if (!conversationId) return;
    const channel = (supabase.channel(`dm:${conversationId}`, { config: { presence: { key: user?.id || 'anon' } } }) as any)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'dm_messages', filter: `conversation_id=eq.${conversationId}` }, (evt: { new: Message }) => {
        setMessages(prev => (prev.some(m => m.id === evt.new.id) ? prev : [...prev, evt.new]));
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'dm_messages', filter: `conversation_id=eq.${conversationId}` }, (evt: { new: Message; old: Message }) => {
        const after = evt.new as Message & { content?: string };
        setMessages(prev => prev.map(m => m.id === after.id ? { ...m, read_at: after.read_at, content: (typeof after.content === 'string' ? after.content : m.content) } : m));
      })
      .on('broadcast', { event: 'new_message' }, (evt: { payload?: Message }) => {
        const msg = evt?.payload;
        if (!msg) return;
        if (msg.conversation_id !== conversationId) return;
        if (msg.sender_id === (user?.id || '')) return;
        setMessages(prev => (prev.some(m => m.id === msg.id) ? prev : [...prev, msg]));
      })
      .on('broadcast', { event: 'message_updated' }, (evt: { payload?: { id: string; content?: string } }) => {
        const payload = evt?.payload; if (!payload?.id) return;
        setMessages(prev => prev.map(m => m.id === payload.id && typeof payload.content === 'string' ? { ...m, content: payload.content } : m));
      })
      .on('broadcast', { event: 'typing' }, (evt: { payload?: { sender?: string } }) => {
        const sender = evt?.payload?.sender;
        if (sender && sender !== user?.id) {
          setOtherTyping(true);
          setTimeout(() => setOtherTyping(false), 1500);
        }
      })
      .subscribe();
    chanRef.current = channel;

    // Presence: track other user online in this conversation
    channel.track({ online: true });
    channel.on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState();
      const others = Object.keys(state || {}).filter(k => k !== (user?.id || 'anon'));
      setOtherOnline(others.length > 0);
    });
    return () => { chanRef.current = null; supabase.removeChannel(channel); };
  }, [conversationId, user?.id]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages.length]);

  // Load hidden-by-me message IDs per conversation
  useEffect(() => {
    try {
      if (!conversationId || !user?.id) { setHiddenByMe(new Set()); return; }
      const k = `dm:hidden:${conversationId}:${user.id}`;
      const raw = localStorage.getItem(k);
      const arr: string[] = raw ? JSON.parse(raw) : [];
      setHiddenByMe(new Set(arr));
    } catch { setHiddenByMe(new Set()); }
  }, [conversationId, user?.id]);

  const saveHidden = (next: Set<string>) => {
    if (!conversationId || !user?.id) return;
    const k = `dm:hidden:${conversationId}:${user.id}`;
    try { localStorage.setItem(k, JSON.stringify(Array.from(next))); } catch {}
  };

  // Load user's plans when opening Share dialog
  useEffect(() => {
    (async () => {
      if (!shareOpen || !user) return;
      try {
        setPlansLoading(true);
        const { data, error } = await supabase
          .from('tour_plans')
          .select('id, title, cover_image_url, duration_days, destinations, estimated_cost, budget_range')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false });
        if (!error) setMyPlans((data as TourPlan[]) || []);
      } finally {
        setPlansLoading(false);
      }
    })();
  }, [shareOpen, user]);

  // Load bucket list from localStorage when dialog opens or user changes
  useEffect(() => {
    if (!user) return;
    const key = `bucket_list:${user.id}`;
    try {
      const raw = localStorage.getItem(key);
      if (raw) setMyBucket(JSON.parse(raw));
    } catch {
      setMyBucket([]);
    }
  }, [bucketOpen, user?.id]);

  const saveBucket = (next: string[]) => {
    if (!user) return;
    setMyBucket(next);
    try { localStorage.setItem(`bucket_list:${user.id}`, JSON.stringify(next)); } catch {}
  };

  const addBucketItem = () => {
    const v = bucketInput.trim();
    if (!v) return;
    const exists = myBucket.some(x => x.toLowerCase() === v.toLowerCase());
    if (exists) { setBucketInput(''); return; }
    const next = [...myBucket, v];
    saveBucket(next);
    setBucketInput('');
  };

  const addExpenseItem = () => {
    const label = expLabel.trim() || expCategory.charAt(0).toUpperCase() + expCategory.slice(1);
    const amount = Number(expAmount);
    if (!Number.isFinite(amount) || amount <= 0) return;
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setExpItems(prev => [...prev, { id, label, category: expCategory, amount }]);
    setExpLabel('');
    setExpAmount('');
  };

  const removeExpenseItem = (id: string) => {
    setExpItems(prev => prev.filter(it => it.id !== id));
  };

  const clearExpenses = () => {
    setExpItems([]);
    setExpLabel('');
    setExpAmount('');
    setExpCategory('flight');
    setExpPeople(2);
  };

  const addPhotoToAlbum = () => {
    const url = photoUrl.trim();
    if (!/^https?:\/\//i.test(url)) return;
    const id = `${Date.now()}-${Math.random().toString(36).slice(2,8)}`;
    setAlbumPhotos(prev => [...prev, { id, url, caption: photoCaption.trim() || undefined }]);
    setPhotoUrl('');
    setPhotoCaption('');
  };

  const removeAlbumPhoto = (id: string) => {
    setAlbumPhotos(prev => prev.filter(p => p.id !== id));
  };

  const clearAlbum = () => {
    setAlbumTitle('');
    setPhotoUrl('');
    setPhotoCaption('');
    setAlbumPhotos([]);
  };

  const shareAlbum = async () => {
    if (!conversationId || !user) return;
    if (albumPhotos.length === 0) return;
    const payload = {
      type: 'album',
      version: 1,
      title: albumTitle.trim() || 'Trip Album',
      photos: albumPhotos.map(p => ({ url: p.url, caption: p.caption })),
      count: albumPhotos.length,
    };
    const content = JSON.stringify(payload);
    if (editingAlbumFor) {
      const id = editingAlbumFor;
      const { error } = await supabase.from('dm_messages').update({ content }).eq('id', id).eq('sender_id', user.id);
      if (error) { toast({ title: 'Update failed', description: error.message, variant: 'destructive' }); return; }
      setMessages(prev => prev.map(m => m.id === id ? { ...m, content } : m));
      chanRef.current?.send({ type: 'broadcast', event: 'message_updated', payload: { id, content } });
      setEditingAlbumFor(null);
      setAlbumOpen(false);
      toast({ title: 'Album updated', description: `${albumPhotos.length} photo(s)` });
      clearAlbum();
    } else {
      const { data: inserted } = await supabase
        .from('dm_messages')
    .insert([{ conversation_id: conversationId, sender_id: user.id, content }])
    .select('id, conversation_id, sender_id, content, created_at, read_at')
        .maybeSingle();
      if (inserted) {
        const msg = inserted as unknown as Message;
        setMessages(prev => (prev.some(m => m.id === msg.id) ? prev : [...prev, msg]));
        chanRef.current?.send({ type: 'broadcast', event: 'new_message', payload: msg });
        setAlbumOpen(false);
        toast({ title: 'Album shared', description: `${albumPhotos.length} photo(s) sent` });
        clearAlbum();
      }
    }
  };

  const onPickAlbumFiles = () => albumFileRef.current?.click();
  const onAlbumFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files; if (!files || !files.length) return;
    const uploaded: string[] = [];
    const arr = Array.from(files);
    try {
      setAlbumUploadTotal(arr.length);
      setAlbumUploadDone(0);
      setUploadingAlbum(true);
      const storage = supabase.storage.from('images');
      for (const f of arr) {
        try {
          // Optional: basic size/type guard
          if (!f.type.startsWith('image/')) {
            toast({ title: 'Unsupported file', description: `${f.name} is not an image`, variant: 'destructive' });
            continue;
          }
          const ext = (f.name.split('.').pop() || 'jpg').toLowerCase();
          const uid = user?.id || 'anon';
          const path = `dm-albums/${uid}/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
          const { error } = await storage.upload(path, f, { upsert: false, contentType: f.type, cacheControl: '3600' });
          if (error) {
            toast({ title: 'Upload failed', description: error.message || 'Storage denied or bucket missing', variant: 'destructive' });
            continue;
          }
          const { data } = storage.getPublicUrl(path);
          if (data?.publicUrl) uploaded.push(data.publicUrl);
        } catch (innerErr: any) {
          toast({ title: 'Upload error', description: innerErr?.message || 'Unexpected error during upload', variant: 'destructive' });
        } finally {
          setAlbumUploadDone(prev => prev + 1);
        }
      }
      if (!uploaded.length) {
        toast({ title: 'No images added', description: 'Uploads failed or were blocked', variant: 'destructive' });
      }
      setAlbumPhotos(prev => ([
        ...prev,
        ...uploaded.map(u => ({ id: `${Date.now()}-${Math.random().toString(36).slice(2,8)}`, url: u }))
      ]));
    } catch (err: any) {
      toast({ title: 'Upload failed', description: err?.message || 'Could not upload images', variant: 'destructive' });
    } finally {
      setUploadingAlbum(false);
      setAlbumUploadTotal(0);
      setAlbumUploadDone(0);
      if (albumFileRef.current) albumFileRef.current.value = '';
    }
  };

  const shareExpenses = async () => {
    if (!conversationId || !user) return;
    const people = Math.max(1, Math.floor(expPeople || 1));
    const items = expItems.map(it => ({ category: it.category, label: it.label, amount: it.amount }));
    const total = items.reduce((s, it) => s + (Number(it.amount) || 0), 0);
    const perPerson = people > 0 ? total / people : total;
    if (total <= 0) return;
    const payload = {
      type: 'expenses_split',
      version: 1,
      currency: 'INR',
      people,
      items,
      total,
      per_person: perPerson,
    };
    const content = JSON.stringify(payload);
    if (editingSplitFor) {
      const id = editingSplitFor;
      const { error } = await supabase.from('dm_messages').update({ content }).eq('id', id).eq('sender_id', user.id);
      if (error) { toast({ title: 'Update failed', description: error.message, variant: 'destructive' }); return; }
      setMessages(prev => prev.map(m => m.id === id ? { ...m, content } : m));
      chanRef.current?.send({ type: 'broadcast', event: 'message_updated', payload: { id, content } });
      setEditingSplitFor(null);
      setSplitOpen(false);
      toast({ title: 'Split updated', description: `₹${Math.round(perPerson).toLocaleString()} per person for ${people} people` });
    } else {
      const { data: inserted } = await supabase
        .from('dm_messages')
        .insert([{ conversation_id: conversationId, sender_id: user.id, content }])
  .select('id, conversation_id, sender_id, content, created_at, read_at')
        .maybeSingle();
      if (inserted) {
        const msg = inserted as unknown as Message;
        setMessages(prev => (prev.some(m => m.id === msg.id) ? prev : [...prev, msg]));
        chanRef.current?.send({ type: 'broadcast', event: 'new_message', payload: msg });
        setSplitOpen(false);
        toast({ title: 'Shared expense split', description: `₹${Math.round(perPerson).toLocaleString()} per person for ${people} people` });
        clearExpenses();
      }
    }
  };

  const shareDeal = async () => {
    if (!conversationId || !user) return;
    const title = dealTitle.trim();
    const url = dealUrl.trim();
    const provider = dealProvider.trim();
    if (!title || !url) return;
    const price = Number(dealPrice) || undefined;
    const original = Number(dealOriginal) || undefined;
    const payload = {
      type: 'deal',
      version: 1,
      deal: {
        title,
        category: dealCategory,
        price,
        original,
        currency: dealCurrency || 'INR',
        provider: provider || undefined,
        url,
        code: dealCode.trim() || undefined,
        valid_until: dealValid || undefined,
        description: dealDesc.trim() || undefined,
      }
    };
    const content = JSON.stringify(payload);
    const { data: inserted } = await supabase
      .from('dm_messages')
      .insert([{ conversation_id: conversationId, sender_id: user.id, content }])
      .select('id, conversation_id, sender_id, content, created_at, read_at')
      .maybeSingle();
    if (inserted) {
      const msg = inserted as unknown as Message;
      setMessages(prev => (prev.some(m => m.id === msg.id) ? prev : [...prev, msg]));
      chanRef.current?.send({ type: 'broadcast', event: 'new_message', payload: msg });
      setDealOpen(false);
      setDealTitle(''); setDealPrice(''); setDealOriginal(''); setDealProvider(''); setDealUrl(''); setDealCode(''); setDealValid(''); setDealDesc(''); setDealCategory('flight'); setDealCurrency('INR');
    }
  };

  const removeBucketItem = (val: string) => {
    const next = myBucket.filter(x => x.toLowerCase() !== val.toLowerCase());
    saveBucket(next);
  };

  const send = async () => {
    if (!text.trim() || !conversationId || !user) return;
    if (isBlocked.iBlockedThem || isBlocked.theyBlockedMe) {
      toast({ title: 'Messaging blocked', description: 'This conversation is blocked. Unblock to send messages.', variant: 'destructive' });
      return;
    }
    const content = text.trim();
    setText('');
    const { data: inserted } = await supabase
      .from('dm_messages')
      .insert([{ conversation_id: conversationId, sender_id: user.id, content }])
      .select('id, conversation_id, sender_id, content, created_at, read_at')
      .maybeSingle();
    if (inserted) {
      const msg = inserted as unknown as Message;
      setMessages(prev => (prev.some(m => m.id === msg.id) ? prev : [...prev, msg]));
      // Broadcast as a fallback in case DB realtime isn't enabled
      const ch = chanRef.current;
      ch?.send({ type: 'broadcast', event: 'new_message', payload: msg });
    }
  };

  const isPlainTextMessage = (m: Message): boolean => {
    try { const p = JSON.parse(m.content); return !(p && typeof p === 'object' && p.type); } catch { return true; }
  };

  const handleEditMessage = (m: Message) => {
    if (m.sender_id !== user?.id) return;
    try {
      const p = JSON.parse(m.content);
      if (p && typeof p === 'object' && p.type === 'expenses_split') {
        const people = Number(p.people) || 2;
        const items = Array.isArray(p.items) ? p.items as Array<{ label?: string; category?: ExpenseCategory; amount?: number }> : [];
        setExpItems(items.map((it, i) => ({ id: `${Date.now()}-${i}`, label: it.label || '', category: (it.category as ExpenseCategory) || 'other', amount: Number(it.amount||0) })));
        setExpPeople(Math.max(1, Math.floor(people)));
        setSplitOpen(true);
        setEditingSplitFor(m.id);
        return;
      }
      if (p && typeof p === 'object' && p.type === 'album') {
        const title = String(p.title || 'Trip Album');
        const photos: Array<{ url: string; caption?: string }> = Array.isArray(p.photos) ? p.photos : [];
        setAlbumTitle(title);
        setAlbumPhotos(photos.map(ph => ({ id: `${Date.now()}-${Math.random().toString(36).slice(2,8)}`, url: ph.url, caption: ph.caption })));
        setAlbumOpen(true);
        setEditingAlbumFor(m.id);
        return;
      }
      if (p && typeof p === 'object' && p.type === 'bucket_list') {
        const list: string[] = Array.isArray(p.list) ? p.list : [];
        setEditingBucketList(list);
        setEditingBucketFor(m.id);
        setEditingBucketOpen(true);
        return;
      }
    } catch {}
    if (!isPlainTextMessage(m)) { toast({ title: 'Cannot edit', description: 'This message type is not editable.', variant: 'destructive' }); return; }
    setEditingFor({ id: m.id, text: m.content });
  };

  const saveEditMessage = async () => {
    if (!editingFor || !user) return;
    const text = editingFor.text.trim();
    if (!text) return;
    const id = editingFor.id;
    const { error } = await supabase.from('dm_messages').update({ content: text }).eq('id', id).eq('sender_id', user.id);
    if (error) { toast({ title: 'Edit failed', description: error.message, variant: 'destructive' }); return; }
    setMessages(prev => prev.map(m => m.id === id ? { ...m, content: text } : m));
    chanRef.current?.send({ type: 'broadcast', event: 'message_updated', payload: { id, content: text } });
    setEditingFor(null);
  };

  const deleteForMe = (m: Message) => {
    if (!user) return;
    const next = new Set(hiddenByMe);
    next.add(m.id);
    setHiddenByMe(next);
    saveHidden(next);
  };

  const deleteForEveryone = async (m: Message) => {
    if (m.sender_id !== user?.id) return;
    const payload = { type: 'deleted', version: 1, at: new Date().toISOString() };
    const content = JSON.stringify(payload);
    const { error } = await supabase.from('dm_messages').update({ content }).eq('id', m.id).eq('sender_id', user?.id || '');
    if (error) { toast({ title: 'Delete failed', description: error.message, variant: 'destructive' }); return; }
    setMessages(prev => prev.map(x => x.id === m.id ? { ...x, content } : x));
    chanRef.current?.send({ type: 'broadcast', event: 'message_updated', payload: { id: m.id, content } });
  };

  const sharePlan = async (plan: TourPlan) => {
    if (!conversationId || !user) return;
    const payload = {
      type: 'itinerary',
      version: 1,
      plan: {
        id: plan.id,
        title: plan.title,
        cover_image_url: plan.cover_image_url,
        duration_days: plan.duration_days,
        destinations: plan.destinations,
        estimated_cost: plan.estimated_cost,
        budget_range: plan.budget_range,
      },
    };
    const content = JSON.stringify(payload);
    const { data: inserted } = await supabase
      .from('dm_messages')
      .insert([{ conversation_id: conversationId, sender_id: user.id, content }])
      .select('id, conversation_id, sender_id, content, created_at, read_at')
      .maybeSingle();
    if (inserted) {
      const msg = inserted as unknown as Message;
      setMessages(prev => (prev.some(m => m.id === msg.id) ? prev : [...prev, msg]));
      const ch = chanRef.current;
      ch?.send({ type: 'broadcast', event: 'new_message', payload: msg });
      setShareOpen(false);
    }
  };

  const searchLocations = async () => {
    if (!locQuery.trim()) return;
    try {
      setLocLoading(true);
      setLocResults([]);
      const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(locQuery)}&addressdetails=0&limit=8`;
      const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
      if (!res.ok) throw new Error('Location search failed');
      const data = (await res.json()) as NominatimResult[];
      setLocResults(Array.isArray(data) ? data : []);
    } catch (e) {
      setLocResults([]);
    } finally {
      setLocLoading(false);
    }
  };

  const shareLocation = async (r: NominatimResult) => {
    if (!conversationId || !user) return;
    const lat = parseFloat(r.lat);
    const lon = parseFloat(r.lon);
    const payload = {
      type: 'location',
      version: 1,
      location: { lat, lon, name: r.display_name, address: r.display_name },
    };
    const content = JSON.stringify(payload);
    const { data: inserted } = await supabase
      .from('dm_messages')
      .insert([{ conversation_id: conversationId, sender_id: user.id, content }])
      .select('id, conversation_id, sender_id, content, created_at, read_at')
      .maybeSingle();
    if (inserted) {
      const msg = inserted as unknown as Message;
      setMessages(prev => (prev.some(m => m.id === msg.id) ? prev : [...prev, msg]));
      chanRef.current?.send({ type: 'broadcast', event: 'new_message', payload: msg });
      setShareLocOpen(false);
      setLocQuery('');
      setLocResults([]);
    }
  };

  const renderMessage = (m: Message) => {
    const mine = m.sender_id === user?.id;
    const ReadTicks = () => (
      mine ? (
        <span className="inline-flex items-center gap-0.5 ml-1 align-middle" title={m.read_at ? `Read ${new Date(m.read_at as string).toLocaleString()}` : 'Sent'}>
          {m.read_at ? (
            <CheckCheck className="h-3.5 w-3.5 text-sky-600" />
          ) : (
            <Check className="h-3.5 w-3.5 opacity-60" />
          )}
        </span>
      ) : null
    );
    // Try to detect itinerary payload
    try {
      const parsed = JSON.parse(m.content);
      if (parsed && parsed.type === 'deleted') {
        return (
          <div className={`max-w-[80%] rounded-lg px-3 py-2 text-xs italic ${mine ? 'ml-auto bg-muted/60 text-muted-foreground' : 'mr-auto bg-muted/60 text-muted-foreground'}`}>
            Message deleted
            <div className="text-[10px] opacity-70 mt-1 flex items-center">{new Date(m.created_at).toLocaleString()} <ReadTicks /></div>
          </div>
        );
      }
      if (parsed && parsed.type === 'itinerary' && parsed.plan) {
        const p = parsed.plan as Partial<TourPlan> & { id: string };
        return (
          <div className={`max-w-[90%] rounded-lg overflow-hidden ${m.sender_id === user?.id ? 'ml-auto bg-white' : 'mr-auto bg-white'} shadow`}> 
            <div className="flex">
              {p.cover_image_url && (
                <img src={p.cover_image_url} alt={p.title || 'Itinerary'} className="w-28 h-28 object-cover" />
              )}
              <div className="p-3 min-w-0">
                <div className="font-semibold truncate max-w-[18rem]">{p.title || 'Travel Itinerary'}</div>
                <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
                          {typeof p.duration_days === 'number' && (
                              <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> {p.duration_days} {t('chat.days')}</span>
                            )}
                            {Array.isArray(p.destinations) && (
                              <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" /> {(p.destinations as any[]).length} {t('chat.places')}</span>
                            )}
                </div>
                {p.estimated_cost != null && (
                  <div className="mt-1 text-sm font-medium text-teal-700">₹{Number(p.estimated_cost).toLocaleString()}</div>
                )}
                <div className="mt-2">
                  <Button size="sm" variant="secondary" onClick={() => navigate(`/tour-plan/${p.id}`)}>{t('chat.viewPlan')}</Button>
                </div>
              </div>
            </div>
            <div className="text-[10px] opacity-70 px-3 pb-2 flex items-center">{new Date(m.created_at).toLocaleString()} <ReadTicks /></div>
          </div>
        );
      }
      if (parsed && parsed.type === 'location' && parsed.location) {
        const { lat, lon, name } = parsed.location as { lat: number; lon: number; name?: string };
        const delta = 0.005;
        const bbox = `${lon - delta}%2C${lat - delta}%2C${lon + delta}%2C${lat + delta}`;
        const mapSrc = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat}%2C${lon}`;
        const mapsLink = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=15/${lat}/${lon}`;
        return (
          <div className={`max-w-[90%] rounded-lg overflow-hidden ${m.sender_id === user?.id ? 'ml-auto bg-white' : 'mr-auto bg-white'} shadow`}> 
            <div className="p-3">
              <div className="font-semibold truncate max-w-[18rem] flex items-center gap-2">
                <MapPin className="h-4 w-4 text-teal-700" />
                <span>{name || t('chat.sharedLocation')}</span>
              </div>
              <div className="mt-2 rounded overflow-hidden border">
                <iframe title={t('chat.sharedLocation')} src={mapSrc} className="w-[300px] h-[180px]" loading="lazy" />
              </div>
              <div className="mt-2">
                <a href={mapsLink} target="_blank" rel="noopener noreferrer" className="text-sm text-teal-700 underline">Open in OpenStreetMap</a>
              </div>
            </div>
            <div className="text-[10px] opacity-70 px-3 pb-2 flex items-center">{new Date(m.created_at).toLocaleString()} <ReadTicks /></div>
          </div>
        );
      }
      if (parsed && parsed.type === 'bucket_list' && Array.isArray(parsed.list)) {
        const theirList: string[] = parsed.list;
        const mySet = new Set(myBucket.map(x => x.toLowerCase()));
        const overlap = theirList.filter(x => mySet.has(x.toLowerCase()));
        const uniqueFromThem = theirList.filter(x => !mySet.has(x.toLowerCase()));
        const addAll = () => {
          const lower = new Set(myBucket.map(x => x.toLowerCase()));
          const added: string[] = [];
          const merged = [...myBucket];
          theirList.forEach(x => { if (!lower.has(x.toLowerCase())) { merged.push(x); added.push(x); lower.add(x.toLowerCase()); } });
          saveBucket(merged);
          if (added.length) toast({ title: 'Bucket updated', description: `${added.length} destination(s) added` });
          else toast({ title: 'No changes', description: 'All their items are already in your list' });
        };
        const addMissing = () => {
          const lower = new Set(myBucket.map(x => x.toLowerCase()));
          const added: string[] = [];
          const merged = [...myBucket];
          uniqueFromThem.forEach(x => { if (!lower.has(x.toLowerCase())) { merged.push(x); added.push(x); lower.add(x.toLowerCase()); } });
          saveBucket(merged);
          if (added.length) toast({ title: 'Added missing items', description: `${added.length} destination(s) added` });
          else toast({ title: 'No missing items', description: 'You already have all of theirs' });
        };
        return (
          <div className={`max-w-[90%] rounded-lg overflow-hidden ${m.sender_id === user?.id ? 'ml-auto bg-white' : 'mr-auto bg-white'} shadow`}> 
            <div className="p-3">
              <div className="font-semibold">Travel Bucket List</div>
              <div className="mt-2 text-xs text-muted-foreground">{theirList.length} destinations</div>
              <div className="mt-2 flex flex-wrap gap-1">
                {theirList.slice(0,12).map((d, i) => (
                  <Badge key={i} variant="outline">{d}</Badge>
                ))}
                {theirList.length > 12 && <span className="text-xs text-muted-foreground">+{theirList.length - 12} more</span>}
              </div>
              {m.sender_id !== user?.id && (
                <div className="mt-3">
                  {overlap.length > 0 ? (
                    <div className="text-sm">Overlap: <span className="font-medium">{overlap.join(', ')}</span></div>
                  ) : (
                    <div className="text-sm text-muted-foreground">No overlap with your list yet</div>
                  )}
                  {uniqueFromThem.length > 0 ? (
                    <div className="text-sm text-muted-foreground">You don't have: {uniqueFromThem.slice(0,6).join(', ')}{uniqueFromThem.length>6?'…':''}</div>
                  ) : (
                    <div className="text-sm text-muted-foreground">You already have all of their items</div>
                  )}
                  <div className="mt-2 flex gap-2">
                    <Button size="sm" variant="secondary" onClick={addAll}>Add all</Button>
                    {uniqueFromThem.length > 0 && <Button size="sm" onClick={addMissing}>Add missing</Button>}
                  </div>
                </div>
              )}
            </div>
            <div className="text-[10px] opacity-70 px-3 pb-2 flex items-center">{new Date(m.created_at).toLocaleString()} <ReadTicks /></div>
          </div>
        );
      }

      if (parsed && parsed.type === 'album' && Array.isArray(parsed.photos)) {
        const photos: Array<{ url: string; caption?: string }> = parsed.photos;
        const title: string = parsed.title || 'Album';
        const count = Number(parsed.count) || photos.length;
        const downloadOne = async (url: string, filename?: string) => {
          try {
            const res = await fetch(url, { mode: 'cors' });
            const blob = await res.blob();
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = filename || url.split('/').pop() || 'photo.jpg';
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 1500);
          } catch (e: any) {
            toast({ title: 'Download failed', description: e?.message || 'Could not download image', variant: 'destructive' });
          }
        };
        const downloadAll = async () => {
          try {
            const zip = new JSZip();
            let index = 1;
            for (const ph of photos) {
              try {
                const res = await fetch(ph.url, { mode: 'cors' });
                const blob = await res.blob();
                const ext = (blob.type.split('/')[1] || 'jpg').replace(/[^a-z0-9]/gi,'');
                const name = `${title.replace(/[^a-z0-9-_ ]/gi,'').trim() || 'album'}_${index}.${ext || 'jpg'}`;
                zip.file(name, blob);
                index++;
              } catch {}
            }
            const zipBlob = await zip.generateAsync({ type: 'blob' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(zipBlob);
            a.download = `${title.replace(/[^a-z0-9-_ ]/gi,'').trim() || 'album'}.zip`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 1500);
          } catch (e: any) {
            toast({ title: 'Download failed', description: e?.message || 'Could not prepare zip', variant: 'destructive' });
          }
        };
        const openViewer = (start: number) => {
          setLightboxTitle(title);
          setLightboxPhotos(photos);
          setLightboxIndex(start);
          setLightboxOpen(true);
        };
        const thumbs = photos.slice(0, 4);
        return (
          <div className={`max-w-[90%] rounded-lg overflow-hidden ${m.sender_id === user?.id ? 'ml-auto bg-white' : 'mr-auto bg-white'} shadow`}>
            <div className="p-3">
              <div className="font-semibold flex items-center justify-between gap-2">
                <span className="truncate">{title}</span>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={downloadAll}>
                    <Download className="h-4 w-4 mr-1" /> Download album
                  </Button>
                </div>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1 w-[320px]">
                {thumbs.map((ph, idx) => (
                  <div key={idx} className="relative group cursor-pointer">
                    <img onClick={() => openViewer(idx)} src={ph.url} alt={ph.caption || `Photo ${idx+1}`} className="h-28 w-full object-cover rounded" />
                    <button onClick={(e) => { e.stopPropagation(); downloadOne(ph.url); }} className="absolute bottom-1 right-1 opacity-0 group-hover:opacity-100 transition bg-black/50 text-white text-[10px] px-1.5 py-0.5 rounded">
                      Download
                    </button>
                    {idx === 3 && count > 4 && (
                      <div className="absolute inset-0 bg-black/50 text-white flex items-center justify-center text-lg font-semibold rounded">
                        +{count - 3}
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <div className="mt-2 text-xs text-muted-foreground">{count} photo{count===1?'':'s'}</div>
            </div>
            <div className="text-[10px] opacity-70 px-3 pb-2 flex items-center">{new Date(m.created_at).toLocaleString()} <ReadTicks /></div>
          </div>
        );
      }

      if (parsed && parsed.type === 'expenses_split') {
        const people = Number(parsed.people) || 1;
        const items = Array.isArray(parsed.items) ? parsed.items as Array<{ label?: string; category?: string; amount?: number }> : [];
        const total = Number(parsed.total) || items.reduce((s, it) => s + (Number(it.amount) || 0), 0);
        const per = Number(parsed.per_person) || (people > 0 ? total / people : total);
        return (
          <div className={`max-w-[90%] rounded-lg overflow-hidden ${m.sender_id === user?.id ? 'ml-auto bg-white' : 'mr-auto bg-white'} shadow`}>
            <div className="p-3">
              <div className="font-semibold flex items-center gap-2"><Calculator className="h-4 w-4 text-teal-700" /> Expense Split</div>
              <div className="mt-1 text-xs text-muted-foreground">People: {people}</div>
              <div className="mt-2 border rounded">
                <div className="grid grid-cols-3 text-xs font-medium px-2 py-1 bg-muted/50">
                  <div>Category</div>
                  <div>Label</div>
                  <div className="text-right">Amount</div>
                </div>
                <div className="divide-y">
                  {items.map((it, idx) => (
                    <div key={idx} className="grid grid-cols-3 px-2 py-1 text-sm">
                      <div className="truncate capitalize">{(it.category || 'other')}</div>
                      <div className="truncate">{it.label || '-'}</div>
                      <div className="text-right">₹{Number(it.amount||0).toLocaleString()}</div>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-3 px-2 py-1 text-sm font-semibold">
                  <div>Total</div>
                  <div></div>
                  <div className="text-right">₹{Number(total).toLocaleString()}</div>
                </div>
              </div>
              <div className="mt-2 text-sm">Each pays: <span className="font-semibold text-teal-700">₹{Math.round(per).toLocaleString()}</span></div>
            </div>
            <div className="text-[10px] opacity-70 px-3 pb-2 flex items-center">{new Date(m.created_at).toLocaleString()} <ReadTicks /></div>
          </div>
        );
      }
      if (parsed && parsed.type === 'deal' && parsed.deal) {
        const d = parsed.deal as {
          title: string; category?: string; price?: number; original?: number; currency?: string; provider?: string; url: string; code?: string; valid_until?: string; description?: string;
        };
        const showDiscount = d.original && d.price && d.original > d.price;
        const percent = showDiscount ? Math.round(((d.original! - d.price!) / d.original!) * 100) : undefined;
        const openLink = () => { window.open(d.url, '_blank', 'noopener,noreferrer'); };
        const copyCode = async () => { try { if (d.code) { await navigator.clipboard.writeText(d.code); toast({ title: 'Copied', description: 'Code copied to clipboard' }); } } catch {} };
        return (
          <div className={`max-w-[90%] rounded-lg overflow-hidden ${m.sender_id === user?.id ? 'ml-auto bg-white' : 'mr-auto bg-white'} shadow`}>
            <div className="p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold truncate flex items-center gap-2">
                    <Tag className="h-4 w-4 text-teal-700" />
                    <span className="truncate">{d.title}</span>
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground flex items-center gap-3">
                    {d.category && <span className="capitalize">{d.category}</span>}
                    {d.provider && <span className="truncate max-w-[10rem]">By {d.provider}</span>}
                  </div>
                </div>
                {showDiscount && (
                  <div className="text-xs bg-teal-600 text-white px-2 py-1 rounded-full">{percent}% OFF</div>
                )}
              </div>
              <div className="mt-2 flex items-end gap-3">
                {typeof d.price === 'number' && (
                  <div className="text-lg font-semibold text-teal-700">{d.currency || 'INR'} {Math.round(d.price).toLocaleString()}</div>
                )}
                {typeof d.original === 'number' && d.original > (d.price || 0) && (
                  <div className="text-sm text-muted-foreground line-through">{d.currency || 'INR'} {Math.round(d.original).toLocaleString()}</div>
                )}
              </div>
              {d.description && <div className="mt-2 text-sm text-muted-foreground whitespace-pre-wrap">{d.description}</div>}
              <div className="mt-3 flex items-center gap-2">
                <Button size="sm" onClick={openLink}>View Deal</Button>
                {d.code && <Button size="sm" variant="secondary" onClick={copyCode}>Copy Code</Button>}
                {d.valid_until && <div className="ml-auto text-xs text-muted-foreground">Valid until: {new Date(d.valid_until).toLocaleDateString()}</div>}
              </div>
            </div>
            <div className="text-[10px] opacity-70 px-3 pb-2">{new Date(m.created_at).toLocaleString()}</div>
          </div>
        );
      }
    } catch {
      // not JSON or not itinerary
    }
    // Fallback to plain text bubble
    return (
      <div className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${mine ? 'ml-auto bg-teal-600 text-white' : 'mr-auto bg-muted'}`}>
        {m.content}
        <div className="text-[10px] opacity-70 mt-1 flex items-center">{new Date(m.created_at).toLocaleString()} <ReadTicks /></div>
      </div>
    );
  };

  // Typing indicator
  useEffect(() => {
    if (!conversationId || !text) return;
    const ch = chanRef.current;
    ch?.send({ type: 'broadcast', event: 'typing', payload: { sender: user?.id } });
  }, [text, conversationId, user?.id]);

  // Mark messages as read when viewing
  useEffect(() => {
    (async () => {
      if (!conversationId || !user) return;
      const unread = messages.filter(m => m.sender_id !== user.id);
      if (!unread.length) return;
      // Best-effort: update all unread to read
      await supabase
        .from('dm_messages')
        .update({ read_at: new Date().toISOString() })
        .eq('conversation_id', conversationId)
        .neq('sender_id', user.id)
        .is('read_at', null);
    })();
  }, [messages, conversationId, user]);

  if (!userId) return null;

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-background to-muted/30">
      <Header />
      <SEO
        title={targetProfile?.name ? `Chat with ${targetProfile.name}` : 'Direct chat'}
        description="Private conversation between two users."
        path={`/chat/${userId || ''}`}
        noIndex
      />
  <main id="main-content" className="mx-auto w-full max-w-4xl md:max-w-5xl xl:max-w-6xl px-3 sm:px-6 lg:px-8 py-4 sm:py-6 lg:py-8">
        <div className="rounded-xl border bg-card/50 p-4 sm:p-5 md:p-6 animate-in fade-in-50">
          {/* Profile image preview dialog */}
          <Dialog open={profileImageOpen} onOpenChange={setProfileImageOpen}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>{targetProfile?.name || 'Profile photo'}</DialogTitle>
              </DialogHeader>
              <div className="w-full animate-in fade-in-50 zoom-in-95 duration-200">
                {targetProfile?.profile_picture_url ? (
                  <img
                    src={withCacheBust(targetProfile.profile_picture_url, targetProfile?.updated_at)}
                    alt={targetProfile?.name || 'Profile'}
                    className="w-full h-auto rounded-md object-contain bg-muted"
                  />
                ) : (
                  <div className="w-full aspect-square flex items-center justify-center bg-muted rounded-md">
                    <span className="text-4xl font-semibold">{(targetProfile?.name || 'U').slice(0,2).toUpperCase()}</span>
                  </div>
                )}
              </div>
              <div className="flex justify-end">
                <Button variant="secondary" onClick={() => setProfileImageOpen(false)}>Close</Button>
              </div>
            </DialogContent>
          </Dialog>
          <div className="flex items-center gap-3 pb-3 border-b">
            <button
              type="button"
              className="rounded-full focus:outline-none focus:ring-2 focus:ring-ring"
              onClick={() => setProfileImageOpen(true)}
              title="View profile photo"
              aria-label="View profile photo"
            >
              <Avatar className="h-8 w-8">
                <AvatarImage src={withCacheBust(targetProfile?.profile_picture_url, targetProfile?.updated_at)} alt={targetProfile?.name || 'Profile'} />
                <AvatarFallback>{(targetProfile?.name || 'U').slice(0,2).toUpperCase()}</AvatarFallback>
              </Avatar>
            </button>
            <div className="flex-1 min-w-0">
              <div className="font-semibold truncate flex items-center gap-2">
                <Link to={`/users/${userId || ''}`} className="hover:underline">
                  <span>{targetProfile?.name || userId.slice(0,8)}</span>
                </Link>
                <span className={`inline-block h-2 w-2 rounded-full ${otherOnline ? 'bg-green-500' : 'bg-gray-400'}`} title={otherOnline ? 'Online' : 'Offline'} />
              </div>
              {otherTyping && <div className="text-xs text-muted-foreground">typing…</div>}
            </div>
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-9 w-9" title="More">
                    <MoreVertical className="h-5 w-5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuItem onClick={() => navigate(backHref)}>Back</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => navigate(`/users/${userId}`)}>View Profile</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={toggleMute}>
                    <BellOff className="mr-2 h-4 w-4" /> {isMuted ? 'Unmute Chat' : 'Mute Chat'}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={toggleBlock} className="text-red-600 focus:text-red-700">
                    <ShieldBan className="mr-2 h-4 w-4" /> {isBlocked.iBlockedThem ? 'Unblock User' : 'Block User'}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          {(isBlocked.iBlockedThem || isBlocked.theyBlockedMe) && (
            <div className="mt-3 mb-1 px-3 py-2 rounded border border-destructive/50 bg-destructive/10 text-sm">
              {isBlocked.iBlockedThem && isBlocked.theyBlockedMe ? (
                <span>Both users have blocked each other. Messaging is disabled.</span>
              ) : isBlocked.iBlockedThem ? (
                <span>You blocked this user. Unblock to send messages.</span>
              ) : (
                <span>This user has blocked you. You can’t send messages.</span>
              )}
            </div>
          )}
          {isMuted && !isBlocked.theyBlockedMe && !isBlocked.iBlockedThem && (
            <div className="mt-2 mb-1 px-3 py-2 rounded border bg-muted/40 text-sm">Chat is muted. You won’t get notifications.</div>
          )}
          <div className="h-[58vh] sm:h-[62vh] md:h-[66vh] lg:h-[70vh] xl:h-[74vh] overflow-y-auto py-3 space-y-2">
            {messages.map(m => {
              if (hiddenByMe.has(m.id)) return null;
              const mine = m.sender_id === user?.id;
              const openActions = () => setActionsFor(m.id);
              const onPointerDown = (e: React.PointerEvent) => {
                if (e.pointerType !== 'touch') return;
                if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
                // @ts-ignore
                longPressTimer.current = window.setTimeout(() => setActionsFor(m.id), 550);
              };
              const clearTimer = () => { if (longPressTimer.current) { window.clearTimeout(longPressTimer.current); longPressTimer.current = null; } };
              return (
                <div key={m.id} className="group relative" onPointerDown={onPointerDown} onPointerUp={clearTimer} onPointerCancel={clearTimer} onPointerLeave={clearTimer}>
                  {/* Desktop hover dropdown trigger for own messages */}
                  {/* Desktop hover dropdown for own messages */}
                  {mine && (
                    <div className={`absolute left-0 -top-2 opacity-0 group-hover:opacity-100 transition`}>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-7 w-7">
                            <ChevronDown className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44">
                          <DropdownMenuItem onClick={() => handleEditMessage(m)}>Edit</DropdownMenuItem>
                          <DropdownMenuItem onClick={() => deleteForMe(m)}>Delete for me</DropdownMenuItem>
                          <DropdownMenuItem className="text-red-600 focus:text-red-600" onClick={() => deleteForEveryone(m)}>Delete for everyone</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  )}
                  {/* Desktop hover dropdown for received messages (Delete for me only) */}
                  {!mine && (
                    <div className={`absolute right-0 -top-2 opacity-0 group-hover:opacity-100 transition`}>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-7 w-7">
                            <ChevronDown className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" className="w-44">
                          <DropdownMenuItem onClick={() => deleteForMe(m)}>Delete for me</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  )}
                  {renderMessage(m)}
                </div>
              );
            })}
            <div ref={endRef} />
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t">
            {/* Mobile actions dialog */}
            <Dialog open={!!actionsFor} onOpenChange={(o) => setActionsFor(o ? actionsFor : null)}>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>Message actions</DialogTitle>
                </DialogHeader>
                {(() => {
                  const m = messages.find(x => x.id === actionsFor);
                  const mine = m?.sender_id === user?.id;
                  if (!m) return null;
                  return (
                    <div className="flex flex-col gap-2">
                      {mine && <Button onClick={() => { handleEditMessage(m); setActionsFor(null); }}>Edit</Button>}
                      <Button variant={mine ? 'outline' : 'default'} onClick={() => { deleteForMe(m); setActionsFor(null); }}>Delete for me</Button>
                      {mine && <Button variant="destructive" onClick={() => { deleteForEveryone(m); setActionsFor(null); }}>Delete for everyone</Button>}
                    </div>
                  );
                })()}
              </DialogContent>
            </Dialog>
            {/* Edit dialog */}
            <Dialog open={!!editingFor} onOpenChange={(o) => setEditingFor(o ? editingFor : null)}>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>Edit message</DialogTitle>
                </DialogHeader>
                <Input value={editingFor?.text || ''} onChange={e => setEditingFor(prev => prev ? { ...prev, text: e.target.value } : prev)} placeholder={t('chat.editYourMessage')} />
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => setEditingFor(null)}>Cancel</Button>
                  <Button onClick={saveEditMessage} disabled={!editingFor?.text.trim()}>Save</Button>
                </div>
              </DialogContent>
            </Dialog>
            {/* Edit Bucket List dialog */}
            <Dialog open={editingBucketOpen} onOpenChange={(o) => { setEditingBucketOpen(o); if (!o) { setEditingBucketFor(null); setEditingBucketInput(''); setEditingBucketList([]); } }}>
              <DialogContent className="max-w-lg">
                <DialogHeader>
                  <DialogTitle>Edit bucket list</DialogTitle>
                </DialogHeader>
                <div className="flex gap-2">
                  <Input value={editingBucketInput} onChange={e => setEditingBucketInput(e.target.value)} placeholder={t('chat.addDestination')} />
                  <Button type="button" onClick={() => { const v = editingBucketInput.trim(); if (!v) return; if (editingBucketList.some(x => x.toLowerCase() === v.toLowerCase())) { setEditingBucketInput(''); return; } setEditingBucketList(prev => [...prev, v]); setEditingBucketInput(''); }}>Add</Button>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {editingBucketList.length === 0 && <div className="text-sm text-muted-foreground">Empty list</div>}
                  {editingBucketList.map((d, i) => (
                    <div key={`${d}-${i}`} className="inline-flex items-center gap-2 border rounded px-2 py-1 text-sm">
                      <span>{d}</span>
                      <button className="text-red-500 hover:underline" onClick={() => setEditingBucketList(prev => prev.filter((_, idx) => idx !== i))}>remove</button>
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <div className="ml-auto" />
                  <Button type="button" onClick={async () => {
                    if (!editingBucketFor || !user) { setEditingBucketOpen(false); return; }
                    const content = JSON.stringify({ type: 'bucket_list', version: 1, list: editingBucketList });
                    const id = editingBucketFor;
                    const { error } = await supabase.from('dm_messages').update({ content }).eq('id', id).eq('sender_id', user.id);
                    if (error) { toast({ title: 'Update failed', description: error.message, variant: 'destructive' }); return; }
                    setMessages(prev => prev.map(m => m.id === id ? { ...m, content } : m));
                    chanRef.current?.send({ type: 'broadcast', event: 'message_updated', payload: { id, content } });
                    setEditingBucketOpen(false);
                    setEditingBucketFor(null);
                    setEditingBucketList([]);
                    setEditingBucketInput('');
                  }}>Save</Button>
                </div>
              </DialogContent>
            </Dialog>
            <Dialog open={dealOpen} onOpenChange={setDealOpen}>
              <DialogContent className="max-w-lg">
                <DialogHeader>
                  <DialogTitle>Share a travel deal</DialogTitle>
                  <DialogDescription>Send a structured flight, hotel, activity or package deal.</DialogDescription>
                </DialogHeader>
                <div className="flex items-center gap-2">
                  <div className="w-full animate-in fade-in-50 zoom-in-95 duration-200">
                    <Select value={dealCategory} onValueChange={(v: DealCategory) => setDealCategory(v)}>
                      <SelectTrigger className="h-9">
                        <SelectValue placeholder="Category" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="flight">Flight</SelectItem>
                        <SelectItem value="hotel">Hotel</SelectItem>
                        <SelectItem value="activity">Activity</SelectItem>
                        <SelectItem value="package">Package</SelectItem>
                        <SelectItem value="other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Input className="flex-1" placeholder="Title (e.g., Hyderabad ⇄ Goa return)" value={dealTitle} onChange={e => setDealTitle(e.target.value)} />
                </div>
                <div className="flex items-center gap-2">
                  <Input className="w-28" placeholder="Currency" value={dealCurrency} onChange={e => setDealCurrency(e.target.value.toUpperCase())} />
                  <Input className="w-40" inputMode="decimal" placeholder="Price" value={dealPrice} onChange={e => setDealPrice(e.target.value.replace(/[^\d.]/g,''))} />
                  <Input className="w-40" inputMode="decimal" placeholder="Original (optional)" value={dealOriginal} onChange={e => setDealOriginal(e.target.value.replace(/[^\d.]/g,''))} />
                </div>
                <div className="flex items-center gap-2">
                  <Input className="flex-1" placeholder="Provider (e.g., Indigo, Booking.com)" value={dealProvider} onChange={e => setDealProvider(e.target.value)} />
                  <Input className="flex-1" placeholder="Deal URL (https://...)" value={dealUrl} onChange={e => setDealUrl(e.target.value)} />
                </div>
                <div className="flex items-center gap-2">
                  <Input className="flex-1" placeholder="Coupon code (optional)" value={dealCode} onChange={e => setDealCode(e.target.value)} />
                  <Input className="w-48" type="date" value={dealValid} onChange={e => setDealValid(e.target.value)} />
                </div>
                <textarea className="border rounded px-3 py-2 text-sm min-h-[84px]" placeholder="Description (optional)" value={dealDesc} onChange={e => setDealDesc(e.target.value)} />
                <div className="flex items-center gap-2">
                  <div className="ml-auto" />
                  <Button type="button" onClick={shareDeal} disabled={!dealTitle.trim() || !/^https?:\/\//i.test(dealUrl.trim())}>Share Deal</Button>
                </div>
              </DialogContent>
            </Dialog>
            {/* Lightbox Viewer */}
            <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
              <DialogContent className="max-w-4xl">
                <div className="flex flex-col items-center gap-3">
                  <div className="text-sm font-medium truncate w-full text-center">{lightboxTitle}</div>
                  <div className="relative w-full flex items-center justify-center">
                    <button className="absolute left-0 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/30 text-white" onClick={() => setLightboxIndex((i) => (i - 1 + lightboxPhotos.length) % lightboxPhotos.length)}>
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    {lightboxPhotos[lightboxIndex] && (
                      <img src={lightboxPhotos[lightboxIndex].url} alt={lightboxPhotos[lightboxIndex].caption || 'Photo'} className="max-h-[70vh] object-contain rounded" />
                    )}
                    <button className="absolute right-0 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/30 text-white" onClick={() => setLightboxIndex((i) => (i + 1) % lightboxPhotos.length)}>
                      <ChevronRight className="h-5 w-5" />
                    </button>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {lightboxIndex + 1} / {lightboxPhotos.length} {lightboxPhotos[lightboxIndex]?.caption ? `– ${lightboxPhotos[lightboxIndex].caption}` : ''}
                  </div>
                </div>
              </DialogContent>
            </Dialog>
            <Dialog open={albumOpen} onOpenChange={(o) => { setAlbumOpen(o); if (!o) { setEditingAlbumFor(null); } }}>
              <DialogContent className="max-w-lg">
                <DialogHeader>
                  <DialogTitle>Share a photo album</DialogTitle>
                  <DialogDescription>Add photo URLs and captions, then share.</DialogDescription>
                </DialogHeader>
                <Input value={albumTitle} onChange={e => setAlbumTitle(e.target.value)} placeholder="Album title (e.g., Goa Trip)" />
                <div className="flex items-center gap-2">
                  <Input className="flex-1" value={photoUrl} onChange={e => setPhotoUrl(e.target.value)} placeholder="Image URL (https://...)" />
                  <Input className="w-48" value={photoCaption} onChange={e => setPhotoCaption(e.target.value)} placeholder="Caption (optional)" />
                  <Button type="button" onClick={addPhotoToAlbum} disabled={!/^https?:\/\//i.test(photoUrl.trim())}>Add</Button>
                </div>
                <div className="flex items-center gap-2">
                  <input ref={albumFileRef} type="file" accept="image/*" multiple className="hidden" onChange={onAlbumFiles} />
                  <Button type="button" variant="outline" onClick={onPickAlbumFiles} disabled={uploadingAlbum}>
                    {uploadingAlbum ? `Uploading… (${albumUploadDone}/${albumUploadTotal})` : 'Upload Images'}
                  </Button>
                </div>
                <div className="max-h-56 overflow-y-auto border rounded p-2 grid grid-cols-2 gap-2">
                  {albumPhotos.length === 0 && (
                    <div className="col-span-2 text-sm text-muted-foreground">No photos yet. Paste image links to add.</div>
                  )}
                  {albumPhotos.map(ph => (
                    <div key={ph.id} className="relative">
                      <img src={ph.url} alt={ph.caption || 'Photo'} className="h-24 w-full object-cover rounded" />
                      {ph.caption && <div className="absolute bottom-0 left-0 right-0 text-[11px] bg-black/50 text-white px-1 py-0.5 rounded-b truncate">{ph.caption}</div>}
                      <button className="absolute top-1 right-1 text-xs bg-white/90 rounded px-1 py-0.5" onClick={() => removeAlbumPhoto(ph.id)}>remove</button>
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" onClick={clearAlbum}>Clear</Button>
                  <div className="ml-auto" />
                  <Button type="button" onClick={shareAlbum} disabled={albumPhotos.length === 0}>Share Album</Button>
                </div>
              </DialogContent>
            </Dialog>
            <Dialog open={splitOpen} onOpenChange={(o) => { setSplitOpen(o); if (!o) { setEditingSplitFor(null); } }}>
              <DialogContent className="max-w-lg">
                <DialogHeader>
                  <DialogTitle>Split trip expenses</DialogTitle>
                  <DialogDescription>Add costs and split equally among people.</DialogDescription>
                </DialogHeader>
                <div className="flex items-center gap-2">
                  <div className="w-24">
                    <Select value={expCategory} onValueChange={(v: ExpenseCategory) => setExpCategory(v)}>
                      <SelectTrigger className="h-9"><SelectValue placeholder="Category" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="flight">Flight</SelectItem>
                        <SelectItem value="hotel">Hotel</SelectItem>
                        <SelectItem value="taxi">Taxi</SelectItem>
                        <SelectItem value="food">Food</SelectItem>
                        <SelectItem value="other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Input className="flex-1" value={expLabel} onChange={e => setExpLabel(e.target.value)} placeholder="Label (e.g., Mumbai flights)" />
                  <Input className="w-32" inputMode="decimal" value={expAmount} onChange={e => setExpAmount(e.target.value.replace(/[^\d.]/g,''))} placeholder="Amount" />
                  <Button type="button" onClick={addExpenseItem} disabled={!expAmount.trim()}>Add</Button>
                </div>
                <div className="max-h-56 overflow-y-auto border rounded">
                  {expItems.length === 0 ? (
                    <div className="text-sm text-muted-foreground p-3">No items yet. Add flights, hotels, taxis…</div>
                  ) : (
                    <div className="divide-y">
                      {expItems.map(it => (
                        <div key={it.id} className="grid grid-cols-5 items-center px-3 py-2 text-sm">
                          <div className="capitalize">{it.category}</div>
                          <div className="col-span-2 truncate">{it.label}</div>
                          <div className="text-right">₹{it.amount.toLocaleString()}</div>
                          <div className="text-right">
                            <button className="text-red-500 hover:underline" onClick={() => removeExpenseItem(it.id)}>remove</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-sm">People</div>
                  <Input className="w-24" inputMode="numeric" value={String(expPeople)} onChange={e => setExpPeople(Math.max(1, parseInt(e.target.value || '1') || 1))} />
                  <div className="ml-auto text-sm">
                    {(() => {
                      const total = expItems.reduce((s, it) => s + it.amount, 0);
                      const per = (Math.max(1, Math.floor(expPeople || 1)));
                      const each = per > 0 ? total / per : total;
                      return (
                        <div className="flex items-center gap-6">
                          <span>Total: <span className="font-semibold">₹{total.toLocaleString()}</span></span>
                          <span>Each: <span className="font-semibold">₹{Math.round(each).toLocaleString()}</span></span>
                        </div>
                      );
                    })()}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button type="button" variant="secondary" onClick={() => {
                    // Quick presets for convenience
                    setExpItems(prev => ([
                      ...prev,
                      { id: `${Date.now()}-f`, label: 'Flights', category: 'flight', amount: 0 },
                      { id: `${Date.now()}-h`, label: 'Hotels', category: 'hotel', amount: 0 },
                      { id: `${Date.now()}-t`, label: 'Taxis', category: 'taxi', amount: 0 },
                    ]));
                  }}>Add presets</Button>
                  <Button type="button" variant="outline" onClick={clearExpenses}>Clear</Button>
                  <div className="ml-auto" />
                  <Button type="button" onClick={shareExpenses} disabled={expItems.length === 0}>Share Split</Button>
                </div>
              </DialogContent>
            </Dialog>
            <Dialog open={shareOpen} onOpenChange={setShareOpen}>
              <DialogContent className="max-w-lg">
                <DialogHeader>
                  <DialogTitle>Share a travel itinerary</DialogTitle>
                  <DialogDescription>Select one of your plans to share in chat.</DialogDescription>
                </DialogHeader>
                <div className="max-h-80 overflow-y-auto space-y-2">
                  {plansLoading && <div className="text-sm text-muted-foreground">Loading your plans…</div>}
                  {!plansLoading && myPlans.length === 0 && (
                    <div className="text-sm text-muted-foreground">You don’t have any travel plans yet.</div>
                  )}
                  {!plansLoading && myPlans.map(p => (
                    <Card key={p.id} className="hover:border-teal-600/50 transition">
                      <CardContent className="p-3 flex items-center gap-3">
                        {p.cover_image_url && (
                          <img src={p.cover_image_url} alt={p.title} className="w-16 h-16 rounded object-cover" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="font-medium truncate">{p.title}</div>
                          <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-3">
                            {typeof p.duration_days === 'number' && (
                              <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> {p.duration_days} days</span>
                            )}
                            {Array.isArray(p.destinations) && (
                              <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" /> {(p.destinations as any[]).length} places</span>
                            )}
                          </div>
                        </div>
                        <Button size="sm" onClick={() => sharePlan(p)}>Share</Button>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </DialogContent>
            </Dialog>
            <Dialog open={bucketOpen} onOpenChange={setBucketOpen}>
              <DialogContent className="max-w-lg">
                <DialogHeader>
                  <DialogTitle>Travel Bucket List</DialogTitle>
                  <DialogDescription>Add destinations you want to visit and share them.</DialogDescription>
                </DialogHeader>
                <div className="flex gap-2">
                  <Input value={bucketInput} onChange={e => setBucketInput(e.target.value)} placeholder="Add destination (e.g., Bali)" />
                  <Button type="button" onClick={addBucketItem} disabled={!bucketInput.trim()}>Add</Button>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {myBucket.length === 0 && <div className="text-sm text-muted-foreground">No items yet</div>}
                  {myBucket.map((d, i) => (
                    <div key={`${d}-${i}`} className="inline-flex items-center gap-2 border rounded px-2 py-1 text-sm">
                      <span>{d}</span>
                      <button className="text-red-500 hover:underline" onClick={() => removeBucketItem(d)}>remove</button>
                    </div>
                  ))}
                </div>
                <div className="mt-2">
                  <Button type="button" onClick={async () => {
                    const payload = { type: 'bucket_list', version: 1, list: myBucket };
                    if (!conversationId || !user) return;
                    const content = JSON.stringify(payload);
                    const { data: inserted } = await supabase
                      .from('dm_messages')
                      .insert([{ conversation_id: conversationId, sender_id: user.id, content }])
                      .select('id, conversation_id, sender_id, content, created_at, read_at')
                      .maybeSingle();
                    if (inserted) {
                      const msg = inserted as unknown as Message;
                      setMessages(prev => (prev.some(m => m.id === msg.id) ? prev : [...prev, msg]));
                      chanRef.current?.send({ type: 'broadcast', event: 'new_message', payload: msg });
                      setBucketOpen(false);
                    }
                  }}>Share My Bucket List</Button>
                </div>
                {/* Optional: show latest overlap preview from this chat */}
                <div className="mt-3">
                  {(() => {
                    // find latest bucket_list from other user
                    const otherId = userId || '';
                    const latest = [...messages].reverse().find(m => m.sender_id === otherId && (() => { try { const p = JSON.parse(m.content); return p?.type === 'bucket_list' && Array.isArray(p.list); } catch { return false; } })());
                    if (!latest) return <div className="text-sm text-muted-foreground">No bucket list shared by the other member yet.</div>;
                    try {
                      const p = JSON.parse(latest.content);
                      const their: string[] = p.list;
                      const mySet = new Set(myBucket.map(x => x.toLowerCase()));
                      const overlap = their.filter(x => mySet.has(x.toLowerCase()));
                      return (
                        <div>
                          <div className="text-sm">Latest from them: {their.slice(0,8).join(', ')}{their.length>8?'…':''}</div>
                          {overlap.length > 0 ? (
                            <div className="text-sm mt-1">Overlap now: <span className="font-medium">{overlap.join(', ')}</span></div>
                          ) : (
                            <div className="text-sm mt-1 text-muted-foreground">No overlap yet</div>
                          )}
                        </div>
                      );
                    } catch { return null; }
                  })()}
                </div>
              </DialogContent>
            </Dialog>
            <Dialog open={shareLocOpen} onOpenChange={setShareLocOpen}>
              <DialogContent className="max-w-lg">
                <DialogHeader>
                  <DialogTitle>Share a location</DialogTitle>
                  <DialogDescription>Search for a place and share its location.</DialogDescription>
                </DialogHeader>
                <div className="flex gap-2 items-center">
                  <Input value={locQuery} onChange={e => setLocQuery(e.target.value)} placeholder="Search places (e.g., Hyderabad Charminar)" />
                  <Button type="button" onClick={searchLocations} disabled={locLoading || !locQuery.trim()}>Search</Button>
                </div>
                <div className="max-h-80 overflow-y-auto space-y-2 mt-2">
                  {locLoading && <div className="text-sm text-muted-foreground">Searching…</div>}
                  {!locLoading && locResults.length === 0 && <div className="text-sm text-muted-foreground">No results</div>}
                  {!locLoading && locResults.map((r, idx) => (
                    <Card key={`${r.lat}-${r.lon}-${idx}`} className="hover:border-teal-600/50 transition">
                      <CardContent className="p-3 flex items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="font-medium truncate">{r.display_name.split(',')[0]}</div>
                          <div className="text-xs text-muted-foreground truncate">{r.display_name}</div>
                        </div>
                        <Button size="sm" onClick={() => shareLocation(r)}>Share</Button>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </DialogContent>
            </Dialog>
            <div className="flex-1 flex items-center gap-2">
              <div className="relative flex-1">
                <Input value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') send(); }} placeholder={t('chat.typeMessage')} className="pr-12" />
                <div className="absolute right-2 top-1/2 -translate-y-1/2">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-8 w-8" title="Attach">
                        <Paperclip className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuLabel>Attach</DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => setDealOpen(true)}>
                        <Tag className="mr-2 h-4 w-4" /> Share Deal
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setAlbumOpen(true)}>
                        <Images className="mr-2 h-4 w-4" /> Share Album
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setSplitOpen(true)}>
                        <Calculator className="mr-2 h-4 w-4" /> Split Expenses
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setShareOpen(true)}>
                        <Share2 className="mr-2 h-4 w-4" /> Share Itinerary
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setBucketOpen(true)}>
                        <ListChecks className="mr-2 h-4 w-4" /> Bucket List
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setShareLocOpen(true)}>
                        <MapPin className="mr-2 h-4 w-4" /> Share Location
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
              <Button onClick={send} disabled={!text.trim() || isBlocked.iBlockedThem || isBlocked.theyBlockedMe}>Send</Button>
            </div>
          </div>
        </div>
        <div className="mt-3 text-sm text-muted-foreground">
          <Link to={backHref} className="underline">
            {from === 'partners' && safeReturnTo ? 'Back to partners' : (communityId || fallbackCommunityId ? 'Back to community' : 'Back to communities')}
          </Link>
        </div>
      </main>
    </div>
  );
};

export default DirectChat;
