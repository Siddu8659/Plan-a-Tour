import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

interface DMMessage { id: string; conversation_id: string; sender_id: string; read_at: string | null }
interface DMConversation { id: string; user_a: string; user_b: string }

export function useUnreadDMCount() {
  const { user } = useAuth();
  const userId = user?.id;
  const [count, setCount] = useState<number>(0);

  useEffect(() => {
    let isMounted = true;
    (async () => {
      if (!userId) { if (isMounted) setCount(0); return; }
      // Get conversations for this user
      const { data: convs } = await supabase
        .from('dm_conversations')
        .select('id, user_a, user_b')
        .or(`user_a.eq.${userId},user_b.eq.${userId}`);
      const allConvs = ((convs as DMConversation[] | null) ?? []);
      const convIds = allConvs.map(c => c.id);
      if (convIds.length === 0) { if (isMounted) setCount(0); return; }
      // Exclude conversations I muted
      const { data: muteRows } = await supabase
        .from('dm_mutes')
        .select('conversation_id')
        .eq('user_id', userId)
        .in('conversation_id', convIds);
      const mutedSet = new Set(((muteRows as any[] | null) ?? []).map(r => r.conversation_id));
      const visibleConvIds = convIds.filter(id => !mutedSet.has(id));
      if (visibleConvIds.length === 0) { if (isMounted) setCount(0); return; }
      // Count unread messages not sent by me across these conversations
      const { data: rows } = await supabase
        .from('dm_messages')
        .select('id, conversation_id')
        .in('conversation_id', visibleConvIds)
        .neq('sender_id', userId)
        .is('read_at', null);
      if (!isMounted) return;
      setCount((rows as any[] | null)?.length || 0);
    })();
    return () => { isMounted = false; };
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`unread-count:${userId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'dm_messages' }, (payload) => {
        const msg = payload.new as DMMessage;
        if (msg.sender_id === userId || msg.read_at !== null) return;
        // Ignore if conversation is muted
        (async () => {
          const { data: m } = await supabase
            .from('dm_mutes')
            .select('id')
            .eq('user_id', userId)
            .eq('conversation_id', msg.conversation_id)
            .maybeSingle();
          if (!m) setCount(prev => prev + 1);
        })();
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'dm_messages' }, (payload) => {
        const after = payload.new as DMMessage;
        const before = payload.old as DMMessage;
        if (after.sender_id !== userId && !before.read_at && !!after.read_at) {
          setCount(prev => Math.max(0, prev - 1));
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [userId]);

  return useMemo(() => ({ count }), [count]);
}
