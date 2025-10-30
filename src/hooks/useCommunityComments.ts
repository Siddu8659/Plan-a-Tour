import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import type { ReactionType } from './useCommunityPosts';

export interface CommunityCommentNode {
  id: string;
  post_id: string;
  user_id: string;
  parent_id: string | null;
  content: string;
  created_at: string;
  author?: { name: string | null; profile_picture_url: string | null };
  reactions?: Record<string, number>;
  myReaction?: string | null;
  children?: CommunityCommentNode[];
}

export function useCommunityComments(postId: string | null, enabled: boolean) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [comments, setComments] = useState<CommunityCommentNode[]>([]);
  const [supportsParent, setSupportsParent] = useState<boolean | null>(null);

  const load = useCallback(async () => {
    if (!postId || !enabled) return;
    setLoading(true);
    try {
      let data: any[] | null = null;
      let nestingSupported = true;
      // First attempt: assume parent_id exists
      const first = await supabase
        .from('community_comments')
        .select('id, post_id, user_id, parent_id, content, created_at')
        .eq('post_id', postId)
        .order('created_at', { ascending: true });
      if (first.error) {
        // If unknown column error, retry without parent_id and disable nesting
        if ((first.error as any).code === '42703' || /parent_id/i.test(first.error.message)) {
          nestingSupported = false;
          setSupportsParent(false);
          const fallback = await supabase
            .from('community_comments')
            .select('id, post_id, user_id, content, created_at')
            .eq('post_id', postId)
            .order('created_at', { ascending: true });
          if (fallback.error) throw fallback.error;
          data = fallback.data as any[];
        } else {
          throw first.error;
        }
      } else {
        data = first.data as any[];
        setSupportsParent(true);
      }
      if (!data) {
        setComments([]);
        setLoading(false);
        return;
      }
      if (!data) {
        setComments([]);
        setLoading(false);
        return;
      }
      let flat = data.map((r: any) => ({
        id: r.id,
        post_id: r.post_id,
        user_id: r.user_id,
        parent_id: (r as any).parent_id ?? null,
        content: r.content,
        created_at: r.created_at,
        author: { name: null as string | null, profile_picture_url: null as string | null }
      }));

      // Fetch distinct author profiles manually
      const authorIds = Array.from(new Set(flat.map(c => c.user_id)));
      if (authorIds.length) {
        const { data: profileRows } = await supabase
          .from('profiles')
          .select('id, name, profile_picture_url')
          .in('id', authorIds as string[]);
        const pMap: Record<string, { name: string | null; profile_picture_url: string | null }> = {};
        profileRows?.forEach((p: any) => { pMap[p.id] = { name: p.name || null, profile_picture_url: p.profile_picture_url || null }; });
        flat = flat.map(c => ({ ...c, author: pMap[c.user_id] || { name: null, profile_picture_url: null } }));
      }

      // Reactions
      const ids = flat.map(c => c.id);
      let reactionMap: Record<string, Record<string, number>> = {};
      let myReactionMap: Record<string, string> = {};
      if (ids.length) {
        const { data: reactRows } = await (supabase as any)
          .from('community_comment_reactions')
          .select('comment_id, reaction, user_id')
          .in('comment_id', ids);
        reactRows?.forEach((r: any) => {
          if (!reactionMap[r.comment_id]) reactionMap[r.comment_id] = {};
          reactionMap[r.comment_id][r.reaction] = (reactionMap[r.comment_id][r.reaction] || 0) + 1;
          if (r.user_id === user?.id) myReactionMap[r.comment_id] = r.reaction;
        });
      }

      // Build tree only if nesting supported
      const nodes = flat.map(c => ({
        ...c,
        reactions: reactionMap[c.id] || {},
        myReaction: myReactionMap[c.id] || null,
        children: [] as CommunityCommentNode[]
      }));
      if (!nestingSupported) {
        setComments(nodes); // flat
      } else {
        const byId: Record<string, CommunityCommentNode> = {};
        nodes.forEach(n => { byId[n.id] = n; });
        const roots: CommunityCommentNode[] = [];
        nodes.forEach(n => {
          if (n.parent_id && byId[n.parent_id]) byId[n.parent_id].children?.push(n); else roots.push(n);
        });
        setComments(roots);
      }
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Failed to load comments', variant: 'destructive' });
    } finally { setLoading(false); }
  }, [postId, enabled, user?.id, toast]);

  useEffect(() => { load(); }, [load]);

  const addComment = useCallback(async (content: string, parentId: string | null = null) => {
    if (!user || !postId) return;
    if (!content.trim()) return;
    try {
      let attemptError: any = null;
      if (supportsParent !== false) {
        const { error } = await supabase
          .from('community_comments')
          .insert([{ post_id: postId, user_id: user.id, content: content.trim(), parent_id: parentId }]);
        if (error) attemptError = error; else attemptError = null;
        if (attemptError && ((attemptError.code === '42703') || /parent_id/i.test(attemptError.message))) {
          // Switch off parent support and retry flat insert
          setSupportsParent(false);
        } else if (attemptError) {
          throw attemptError;
        }
      }
      if (supportsParent === false || attemptError) {
        const { error: fbErr } = await supabase
          .from('community_comments')
          .insert([{ post_id: postId, user_id: user.id, content: content.trim() }]);
        if (fbErr) throw fbErr;
      }
      toast({ title: 'Comment added' });
      await load();
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Failed to add comment', variant: 'destructive' });
    }
  }, [user, postId, load, toast, supportsParent]);

  const deleteComment = useCallback(async (commentId: string) => {
    try {
      const { error } = await supabase
        .from('community_comments')
        .delete()
        .eq('id', commentId);
      if (error) throw error;
      toast({ title: 'Comment deleted' });
      await load();
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Failed to delete comment', variant: 'destructive' });
    }
  }, [load, toast]);

  const react = useCallback(async (commentId: string, reaction: ReactionType) => {
    if (!user) return;
    try {
      const all = flatten(comments);
      const node = all.find(c => c.id === commentId);
      const current = node?.myReaction;
      if (current === reaction) {
        const { error } = await (supabase as any)
          .from('community_comment_reactions')
          .delete()
          .eq('comment_id', commentId)
          .eq('user_id', user.id);
        if (error) throw error;
      } else {
        await (supabase as any)
          .from('community_comment_reactions')
          .delete()
          .eq('comment_id', commentId)
          .eq('user_id', user.id);
        const { error: insErr } = await (supabase as any)
          .from('community_comment_reactions')
          .insert([{ comment_id: commentId, user_id: user.id, reaction }]);
        if (insErr) throw insErr;
      }
      await load();
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Reaction failed', variant: 'destructive' });
    }
  }, [user, comments, load, toast]);

  return { comments, loading, addComment, deleteComment, react, reload: load };
}

function flatten(nodes: CommunityCommentNode[]): CommunityCommentNode[] {
  const out: CommunityCommentNode[] = [];
  const stack = [...nodes];
  while (stack.length) {
    const n = stack.shift()!;
    out.push(n);
    if (n.children) stack.unshift(...n.children);
  }
  return out;
}
