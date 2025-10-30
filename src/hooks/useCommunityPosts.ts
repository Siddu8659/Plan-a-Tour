import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';

export interface CommunityPostWithMeta {
  id: string;
  community_id: string;
  user_id: string;
  content: string;
  post_type?: 'text'|'image'|'blog'|'newsletter';
  title?: string | null;
  media_urls?: string[];
  created_at: string;
  updated_at: string | null;
  author?: { name: string | null; profile_picture_url: string | null };
  reactions?: Record<string, number>; // reaction -> count
  myReaction?: string | null;
  comments_count?: number;
}

const REACTION_TYPES = ['like','love','insightful','funny','wow'] as const;
export type ReactionType = typeof REACTION_TYPES[number];

export function useCommunityPosts(communityId: string | null, enabled: boolean) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [mutating, setMutating] = useState(false);
  const [posts, setPosts] = useState<CommunityPostWithMeta[]>([]);

  const load = useCallback(async () => {
    if (!communityId || !enabled) return;    
    setLoading(true);
    try {
      // Fetch posts (no implicit profile join due to missing FK relationship in cache)
      const { data, error } = await supabase
        .from('community_posts')
        .select('id, community_id, user_id, content, post_type, title, media_urls, created_at, updated_at')
        .eq('community_id', communityId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      if (!data) {
        setPosts([]);
        return;
      }
      let base = (data as any[]).map(r => ({
        id: r.id,
        community_id: r.community_id,
        user_id: r.user_id,
        content: r.content,
        post_type: r.post_type,
        title: r.title ?? null,
        media_urls: r.media_urls || [],
        created_at: r.created_at,
        updated_at: r.updated_at,
        author: { name: null as string | null, profile_picture_url: null as string | null }
      })) as CommunityPostWithMeta[];

      // Fetch distinct author profiles in a separate query
      const authorIds = Array.from(new Set(base.map(p => p.user_id)));
      if (authorIds.length) {
        const { data: profileRows } = await supabase
          .from('profiles')
          .select('id, name, profile_picture_url')
          .in('id', authorIds as string[]);
        const map: Record<string, { name: string | null; profile_picture_url: string | null }> = {};
        profileRows?.forEach(pr => { map[(pr as any).id] = { name: (pr as any).name || null, profile_picture_url: (pr as any).profile_picture_url || null }; });
        base = base.map(p => ({ ...p, author: map[p.user_id] || { name: null, profile_picture_url: null } }));
      }

      // Fetch reactions in one query for all posts
      const ids = base.map(p => p.id);
      let reactionMap: Record<string, Record<string, number>> = {};
      let myReactionMap: Record<string, string> = {};
      if (ids.length) {
        const { data: reactionsData } = await (supabase as any)
          .from('community_post_reactions')
          .select('post_id, reaction, user_id')
          .in('post_id', ids);
        if (reactionsData) {
          reactionsData.forEach((r: any) => {
            if (!reactionMap[r.post_id]) reactionMap[r.post_id] = {};
            reactionMap[r.post_id][r.reaction] = (reactionMap[r.post_id][r.reaction] || 0) + 1;
            if (r.user_id === user?.id) myReactionMap[r.post_id] = r.reaction;
          });
        }
      }

      // Comments counts
      let commentsCount: Record<string, number> = {};
      if (ids.length) {
        const { data: commentsRaw } = await (supabase as any)
          .from('community_comments')
          .select('post_id, id')
          .in('post_id', ids);
        if (commentsRaw) {
          commentsRaw.forEach((c: any) => {
            commentsCount[c.post_id] = (commentsCount[c.post_id] || 0) + 1;
          });
        }
      }

      setPosts(base.map(p => ({
        ...p,
        reactions: reactionMap[p.id] || {},
        myReaction: myReactionMap[p.id] || null,
        comments_count: commentsCount[p.id] || 0
      })));
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Failed to load posts', variant: 'destructive' });
    } finally { setLoading(false); }
  }, [communityId, enabled, user?.id, toast]);

  useEffect(() => { load(); }, [load]);

  const createPost = useCallback(async (content: string, options?: { post_type?: 'text'|'image'|'blog'|'newsletter'; title?: string; media_urls?: string[] }) => {
    if (!user || !communityId) return;
    const hasText = !!content?.trim();
    const hasMedia = !!options?.media_urls && options.media_urls.length > 0;
    if (!hasText && !hasMedia) return;
    setMutating(true);
    try {
      const effectiveType = options?.post_type || (hasMedia ? 'image' : 'text');
      const { error } = await supabase
        .from('community_posts')
        .insert([{ community_id: communityId, user_id: user.id, content: hasText ? content.trim() : '', post_type: effectiveType, title: options?.title ?? null, media_urls: options?.media_urls || [] }]);
      if (error) throw error;
      toast({ title: 'Post created' });
      await load();
      return undefined;
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Failed to create post', variant: 'destructive' });
    } finally { setMutating(false); }
  }, [user, communityId, load, toast]);

  const updatePost = useCallback(async (postId: string, content: string) => {
    if (!user) return;
    setMutating(true);
    try {
      const { error } = await supabase
        .from('community_posts')
        .update({ content: content.trim(), updated_at: new Date().toISOString() })
        .eq('id', postId);
      if (error) throw error;
      toast({ title: 'Post updated' });
      setPosts(prev => prev.map(p => p.id === postId ? { ...p, content: content.trim(), updated_at: new Date().toISOString() } : p));
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Failed to update post', variant: 'destructive' });
    } finally { setMutating(false); }
  }, [user, toast]);

  const deletePost = useCallback(async (postId: string) => {
    setMutating(true);
    try {
      const { error } = await supabase.from('community_posts').delete().eq('id', postId);
      if (error) throw error;
      toast({ title: 'Post deleted' });
      setPosts(prev => prev.filter(p => p.id !== postId));
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Failed to delete post', variant: 'destructive' });
    } finally { setMutating(false); }
  }, [toast]);

  const react = useCallback(async (postId: string, reaction: ReactionType) => {
    if (!user) return;
    try {
      const post = posts.find(p => p.id === postId);
      const current = post?.myReaction;
      if (current === reaction) {
        // remove reaction
        const { error } = await (supabase as any)
          .from('community_post_reactions')
          .delete()
          .eq('post_id', postId)
          .eq('user_id', user.id);
        if (error) throw error;
      } else {
        // upsert: delete old then insert new
        await (supabase as any)
          .from('community_post_reactions')
          .delete()
          .eq('post_id', postId)
          .eq('user_id', user.id);
        const { error: insErr } = await (supabase as any)
          .from('community_post_reactions')
          .insert([{ post_id: postId, user_id: user.id, reaction }]);
        if (insErr) throw insErr;
      }
      await load();
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Reaction failed', variant: 'destructive' });
    }
  }, [user, posts, load, toast]);

  return { posts, loading, mutating, createPost, updatePost, deletePost, react, reload: load, REACTION_TYPES };
}
