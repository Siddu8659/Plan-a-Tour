import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';

export interface CommunityItinerary {
  id: string;
  community_id: string;
  user_id: string;
  tour_plan_id: string;
  note?: string | null;
  created_at: string;
  author?: { name: string | null; profile_picture_url: string | null };
  plan?: {
    id: string;
    title: string | null;
    cover_image_url: string | null;
  };
  suggestions?: Suggestion[];
}

export interface Suggestion {
  id: string;
  itinerary_id: string;
  user_id: string;
  suggestion: string;
  created_at: string;
  author?: { name: string | null; profile_picture_url: string | null };
}

export function useCommunityItineraries(communityId: string | null, enabled: boolean) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [mutating, setMutating] = useState(false);
  const [itins, setItins] = useState<CommunityItinerary[]>([]);

  const load = useCallback(async () => {
    if (!communityId || !enabled) return;
    setLoading(true);
    try {
      const { data, error } = await (supabase as any)
        .from('community_itineraries')
        .select('id, community_id, user_id, tour_plan_id, note, created_at')
        .eq('community_id', communityId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      const base = (data || []).map(r => ({
        id: (r as any).id,
        community_id: (r as any).community_id,
        user_id: (r as any).user_id,
        tour_plan_id: (r as any).tour_plan_id,
        note: (r as any).note ?? null,
        created_at: (r as any).created_at,
      })) as CommunityItinerary[];

      const authorIds = Array.from(new Set(base.map(b => b.user_id)));
      const planIds = Array.from(new Set(base.map(b => b.tour_plan_id)));
      const itinIds = base.map(b => b.id);

      let profilesMap: Record<string, { name: string | null; profile_picture_url: string | null }> = {};
      if (authorIds.length) {
        const { data: profileRows } = await supabase
          .from('profiles')
          .select('id, name, profile_picture_url')
          .in('id', authorIds as string[]);
        profileRows?.forEach((p: any) => {
          profilesMap[p.id] = { name: p.name || null, profile_picture_url: p.profile_picture_url || null };
        });
      }

      let planMap: Record<string, { id: string; title: string | null; cover_image_url: string | null }> = {};
      if (planIds.length) {
        const { data: planRows } = await supabase
          .from('tour_plans')
          .select('id, title, cover_image_url')
          .in('id', planIds as string[]);
        planRows?.forEach((p: any) => {
          planMap[p.id] = { id: p.id, title: p.title ?? null, cover_image_url: p.cover_image_url ?? null };
        });
      }

      // Load suggestions in bulk
      let suggestions: Suggestion[] = [];
      if (itinIds.length) {
        const { data: suggRows } = await (supabase as any)
          .from('community_itinerary_suggestions')
          .select('id, itinerary_id, user_id, suggestion, created_at')
          .in('itinerary_id', itinIds);
        suggestions = (suggRows || []).map((s: any) => ({
          id: s.id,
          itinerary_id: s.itinerary_id,
          user_id: s.user_id,
          suggestion: s.suggestion,
          created_at: s.created_at,
        }));
        const suggAuthorIds = Array.from(new Set(suggestions.map(s => s.user_id)));
        if (suggAuthorIds.length) {
          const { data: prof2 } = await supabase
            .from('profiles')
            .select('id, name, profile_picture_url')
            .in('id', suggAuthorIds as string[]);
          const map2: Record<string, { name: string | null; profile_picture_url: string | null }> = {};
          prof2?.forEach((p: any) => { map2[p.id] = { name: p.name || null, profile_picture_url: p.profile_picture_url || null }; });
          suggestions = suggestions.map(s => ({ ...s, author: map2[s.user_id] || { name: null, profile_picture_url: null } }));
        }
      }

      const groupedSugg = suggestions.reduce<Record<string, Suggestion[]>>((acc, s) => {
        (acc[s.itinerary_id] ||= []).push(s);
        return acc;
      }, {});

      setItins(base.map(b => ({
        ...b,
        author: profilesMap[b.user_id] || { name: null, profile_picture_url: null },
        plan: planMap[b.tour_plan_id] || undefined,
        suggestions: groupedSugg[b.id] || [],
      })));
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Failed to load itineraries', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [communityId, enabled, toast]);

  useEffect(() => { load(); }, [load]);

  const shareItinerary = useCallback(async (tour_plan_id: string, note?: string) => {
    if (!user || !communityId) return;
    setMutating(true);
    try {
      const { error } = await (supabase as any)
        .from('community_itineraries')
        .insert([{ community_id: communityId, user_id: user.id, tour_plan_id, note: note || null }]);
      if (error) throw error;
      toast({ title: 'Itinerary shared' });
      await load();
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Share failed', variant: 'destructive' });
    } finally { setMutating(false); }
  }, [user, communityId, load, toast]);

  const deleteItinerary = useCallback(async (id: string) => {
    setMutating(true);
    try {
  const { error } = await (supabase as any).from('community_itineraries').delete().eq('id', id);
      if (error) throw error;
      toast({ title: 'Itinerary removed' });
      setItins(prev => prev.filter(i => i.id !== id));
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Delete failed', variant: 'destructive' });
    } finally { setMutating(false); }
  }, [toast]);

  const addSuggestion = useCallback(async (itinerary_id: string, suggestion: string) => {
    if (!user || !suggestion.trim()) return;
    try {
      const { error } = await (supabase as any)
        .from('community_itinerary_suggestions')
        .insert([{ itinerary_id, user_id: user.id, suggestion: suggestion.trim() }]);
      if (error) throw error;
      await load();
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Failed to add suggestion', variant: 'destructive' });
    }
  }, [user, load, toast]);

  const deleteSuggestion = useCallback(async (id: string) => {
    try {
  const { error } = await (supabase as any).from('community_itinerary_suggestions').delete().eq('id', id);
      if (error) throw error;
      await load();
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Failed to remove suggestion', variant: 'destructive' });
    }
  }, [load, toast]);

  return { itineraries: itins, loading, mutating, shareItinerary, deleteItinerary, addSuggestion, deleteSuggestion, reload: load };
}
