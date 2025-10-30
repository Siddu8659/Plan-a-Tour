import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';

export interface PollOption { id: string; option_text: string; votes: number; myVote: boolean; }
export interface CommunityPoll {
  id: string;
  community_id: string;
  user_id: string;
  question: string;
  allow_multiple: boolean;
  closes_at: string | null;
  created_at: string;
  author?: { name: string | null; profile_picture_url: string | null };
  options: PollOption[];
}

export function useCommunityPolls(communityId: string | null, enabled: boolean) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [mutating, setMutating] = useState(false);
  const [polls, setPolls] = useState<CommunityPoll[]>([]);

  const load = useCallback(async () => {
    if (!communityId || !enabled) return;
    setLoading(true);
    try {
      const { data: pollRows, error } = await (supabase as any)
        .from('community_polls')
        .select('id, community_id, user_id, question, allow_multiple, closes_at, created_at')
        .eq('community_id', communityId)
        .order('created_at', { ascending: false });
      if (error) throw error;

      const base = (pollRows || []).map((p: any) => ({
        id: p.id,
        community_id: p.community_id,
        user_id: p.user_id,
        question: p.question,
        allow_multiple: !!p.allow_multiple,
        closes_at: p.closes_at || null,
        created_at: p.created_at,
        options: [] as PollOption[],
      })) as CommunityPoll[];

      const authorIds = Array.from(new Set(base.map(b => b.user_id)));
      let profiles: Record<string, { name: string | null; profile_picture_url: string | null }> = {};
      if (authorIds.length) {
        const { data: profRows } = await supabase
          .from('profiles')
          .select('id, name, profile_picture_url')
          .in('id', authorIds as string[]);
        profRows?.forEach((pr: any) => { profiles[pr.id] = { name: pr.name || null, profile_picture_url: pr.profile_picture_url || null }; });
      }

      const pollIds = base.map(b => b.id);
      let options: any[] = [];
      if (pollIds.length) {
        const { data: optRows } = await (supabase as any)
          .from('community_poll_options')
          .select('id, poll_id, option_text')
          .in('poll_id', pollIds);
        options = optRows || [];
      }

      let votes: any[] = [];
      if (pollIds.length) {
        const { data: voteRows } = await (supabase as any)
          .from('community_poll_votes')
          .select('poll_id, option_id, user_id')
          .in('poll_id', pollIds);
        votes = voteRows || [];
      }

      const voteCount: Record<string, number> = {};
      const myVotes: Record<string, boolean> = {};
      votes.forEach((v: any) => {
        voteCount[v.option_id] = (voteCount[v.option_id] || 0) + 1;
        if (v.user_id === user?.id) myVotes[v.option_id] = true;
      });

      const optionsByPoll = options.reduce<Record<string, PollOption[]>>((acc, o: any) => {
        (acc[o.poll_id] ||= []).push({ id: o.id, option_text: o.option_text, votes: voteCount[o.id] || 0, myVote: !!myVotes[o.id] });
        return acc;
      }, {});

      setPolls(base.map(b => ({
        ...b,
        author: profiles[b.user_id] || { name: null, profile_picture_url: null },
        options: optionsByPoll[b.id] || [],
      })));
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Failed to load polls', variant: 'destructive' });
    } finally { setLoading(false); }
  }, [communityId, enabled, user?.id, toast]);

  useEffect(() => { load(); }, [load]);

  const createPoll = useCallback(async (question: string, optionTexts: string[], allowMultiple: boolean, closesAt?: string | null) => {
    if (!user || !communityId) return;
    if (!question.trim() || optionTexts.filter(o => o.trim()).length < 2) return;
    setMutating(true);
    try {
      const { data: created, error } = await (supabase as any)
        .from('community_polls')
        .insert([{ community_id: communityId, user_id: user.id, question: question.trim(), allow_multiple: !!allowMultiple, closes_at: closesAt || null }])
        .select('id')
        .maybeSingle();
      if (error) throw error;
      const pollId = (created as any)?.id;
      if (pollId) {
        const rows = optionTexts.filter(o => o.trim()).map(t => ({ poll_id: pollId, option_text: t.trim() }));
        const { error: optErr } = await (supabase as any)
          .from('community_poll_options')
          .insert(rows);
        if (optErr) throw optErr;
      }
      toast({ title: 'Poll created' });
      await load();
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Failed to create poll', variant: 'destructive' });
    } finally { setMutating(false); }
  }, [user, communityId, load, toast]);

  const updatePoll = useCallback(async (
    pollId: string,
    updates: { question?: string; allow_multiple?: boolean; closes_at?: string | null },
    optionsUpdate?: { toAdd?: string[]; toUpdate?: Array<{ id: string; option_text: string }>; toDelete?: string[] }
  ) => {
    try {
      if (updates && Object.keys(updates).length) {
        const { error } = await (supabase as any)
          .from('community_polls')
          .update(updates)
          .eq('id', pollId);
        if (error) throw error;
      }
      if (optionsUpdate) {
        if (optionsUpdate.toAdd && optionsUpdate.toAdd.length) {
          const rows = optionsUpdate.toAdd.filter(t => t.trim()).map(t => ({ poll_id: pollId, option_text: t.trim() }));
          if (rows.length) {
            const { error } = await (supabase as any).from('community_poll_options').insert(rows);
            if (error) throw error;
          }
        }
        if (optionsUpdate.toUpdate && optionsUpdate.toUpdate.length) {
          for (const row of optionsUpdate.toUpdate) {
            const { error } = await (supabase as any)
              .from('community_poll_options')
              .update({ option_text: row.option_text })
              .eq('id', row.id);
            if (error) throw error;
          }
        }
        if (optionsUpdate.toDelete && optionsUpdate.toDelete.length) {
          const { error } = await (supabase as any)
            .from('community_poll_options')
            .delete()
            .in('id', optionsUpdate.toDelete);
          if (error) throw error;
        }
      }
      await load();
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Failed to update poll', variant: 'destructive' });
    }
  }, [load, toast]);

  const vote = useCallback(async (pollId: string, optionId: string, allowMultiple: boolean) => {
    if (!user) return;
    try {
      // Insert vote; DB trigger and partial unique index enforce single-choice
      const { error } = await (supabase as any)
        .from('community_poll_votes')
        .insert([{ poll_id: pollId, option_id: optionId, user_id: user.id }]);
      if (error) {
        const msg = (error as any).message || '';
        if (/duplicate key value violates unique constraint/i.test(msg)) {
          // In single-choice, duplicate means user already voted another option; refresh to reflect state
          await load();
          return;
        }
        throw error;
      }
      await load();
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Vote failed', variant: 'destructive' });
    }
  }, [user, load, toast]);

  const deletePoll = useCallback(async (pollId: string) => {
    try {
      const { error } = await (supabase as any).from('community_polls').delete().eq('id', pollId);
      if (error) throw error;
      await load();
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Failed to delete poll', variant: 'destructive' });
    }
  }, [load, toast]);

  return { polls, loading, mutating, createPoll, updatePoll, vote, deletePoll, reload: load };
}
