import { useCallback, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { CommunityMember } from '@/types/community';

interface UseCommunityMembershipOptions {
  onChange?: (members: CommunityMember[] | null) => void;
}

export function useCommunityMembership(communityId: string | null, opts: UseCommunityMembershipOptions = {}) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [members, setMembers] = useState<CommunityMember[] | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const syncState = useCallback((rows: any[] | null) => {
    if (!rows) { setMembers(null); setIsAdmin(false); return; }
    const cast = rows as CommunityMember[];
    setMembers(cast);
    setIsAdmin(!!cast.find(m => m.user_id === user?.id && m.role === 'admin'));
    opts.onChange?.(cast);
  }, [user?.id, opts]);

  const fetchMembers = useCallback(async () => {
    if (!communityId) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('community_members')
        .select('*')
        .eq('community_id', communityId);
      if (error) throw error;
      syncState(data);
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Failed to load members', variant: 'destructive' });
    } finally { setLoading(false); }
  }, [communityId, syncState, toast]);

  const join = useCallback(async () => {
    if (!user) { toast({ title: 'Sign in required', variant: 'destructive' }); return; }
    if (!communityId) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('community_members')
        .insert([{ community_id: communityId, user_id: user.id }])
        .select()
        .single();
      if (error) {
        if ((error as any).code === '23505' || /duplicate/i.test(error.message)) {
          toast({ title: 'Already a member' });
        } else { throw error; }
      } else {
        toast({ title: 'Joined community' });
        await fetchMembers();
      }
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Failed to join', variant: 'destructive' });
    } finally { setLoading(false); }
  }, [user, communityId, fetchMembers, toast]);

  const leave = useCallback(async () => {
    if (!user || !communityId) return;
    setLoading(true);
    try {
      // Prevent leaving if admin and sole admin
      if (isAdmin && members) {
        const otherAdmin = members.find(m => m.user_id !== user.id && m.role === 'admin');
        if (!otherAdmin) {
          toast({ title: 'Transfer admin first', description: 'Assign another admin before leaving', variant: 'destructive' });
          setLoading(false);
          return;
        }
      }
      const { error } = await supabase
        .from('community_members')
        .delete()
        .eq('community_id', communityId)
        .eq('user_id', user.id);
      if (error) throw error;
      toast({ title: 'Left community' });
      await fetchMembers();
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Failed to leave', variant: 'destructive' });
    } finally { setLoading(false); }
  }, [user, communityId, isAdmin, members, fetchMembers, toast]);

  const transferAdmin = useCallback(async (targetUserId: string) => {
    if (!user || !communityId) return;
    if (!isAdmin) { toast({ title: 'Not authorized', variant: 'destructive' }); return; }
    setLoading(true);
    try {
      // Promote target to admin
      const { error: upErr } = await supabase
        .from('community_members')
        .update({ role: 'admin' })
        .eq('community_id', communityId)
        .eq('user_id', targetUserId);
      if (upErr) throw upErr;
      // Demote current user to member (optional: keep dual-admin if you prefer) 
      const { error: downErr } = await supabase
        .from('community_members')
        .update({ role: 'member' })
        .eq('community_id', communityId)
        .eq('user_id', user.id);
      if (downErr) throw downErr;
      toast({ title: 'Admin transferred' });
      await fetchMembers();
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Transfer failed', variant: 'destructive' });
    } finally { setLoading(false); }
  }, [user, communityId, isAdmin, fetchMembers, toast]);

  const removeMember = useCallback(async (targetUserId: string) => {
    if (!user || !communityId) return;
    if (!isAdmin) { toast({ title: 'Not authorized', variant: 'destructive' }); return; }
    setLoading(true);
    try {
      const target = members?.find(m => m.user_id === targetUserId);
      if (target?.role === 'admin') {
        toast({ title: 'Cannot remove admin', description: 'Demote admin first', variant: 'destructive' });
        setLoading(false);
        return;
      }
      const { error } = await supabase
        .from('community_members')
        .delete()
        .eq('community_id', communityId)
        .eq('user_id', targetUserId);
      if (error) throw error;
      toast({ title: 'Member removed' });
      await fetchMembers();
    } catch (e: any) {
      toast({ title: 'Error', description: e.message || 'Remove failed', variant: 'destructive' });
    } finally { setLoading(false); }
  }, [user, communityId, isAdmin, members, fetchMembers, toast]);

  return {
    loading,
    members,
    isAdmin,
    fetchMembers,
    join,
    leave,
    transferAdmin,
    removeMember,
  };
}
