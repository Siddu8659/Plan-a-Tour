
import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from '@/hooks/useAuth';
import Header from '@/components/layout/Header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { User, Mail, Star, MapPin, Calendar, Edit, Save, Eye, Heart, Share2, Image as ImageIcon } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

import { useNavigate } from 'react-router-dom';
import { useToast } from '@/hooks/use-toast';
import { Tables } from '@/integrations/supabase/types';
import SEO from '@/components/seo/SEO';
import { buildCanonical } from '@/lib/seo';

type Profile = Tables<'profiles'>;
type TourPlan = Tables<'tour_plans'>;

const ProfileContent = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  
  const [profile, setProfile] = useState<Profile | null>(null);
  const [tourPlans, setTourPlans] = useState<TourPlan[]>([]);
  // We only need tourPlans; stats derived dynamically from them. Removed separate interaction totals.
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    bio: '',
    interests: '',
    travel_style: '',
    profile_picture_url: '',
  });
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarInputRef = React.useRef<HTMLInputElement | null>(null);
  const [newContact, setNewContact] = useState({ name: '', phone: '', channel: 'sms' as 'sms'|'whatsapp' });
  const [emContacts, setEmContacts] = useState<Array<{ id: string; contact_name: string; phone: string; channel: 'sms'|'whatsapp' }>>([]);
  
  // Compute stats (not a hook) early so hook order is stable
  const stats = (() => {
    const totalPlans = tourPlans.length;
    if (!totalPlans) {
      return {
        totalPlans: 0,
        totalLikes: 0,
        totalViews: 0,
        totalShares: 0,
        averageLikes: 0,
        averageViews: 0,
        averageShares: 0,
        averageRating: 0,
      };
    }
    let likes = 0, views = 0, shares = 0; const ratings: number[] = [];
    for (const plan of tourPlans) {
      likes += plan.likes_count || 0;
      views += plan.views_count || 0;
      shares += plan.shares_count || 0;
      if (typeof plan.rating === 'number' && !isNaN(plan.rating)) ratings.push(plan.rating);
    }
    const averageRating = ratings.length ? (ratings.reduce((a,b)=>a+b,0) / ratings.length) : 0;
    return {
      totalPlans,
      totalLikes: likes,
      totalViews: views,
      totalShares: shares,
      averageLikes: likes / totalPlans,
      averageViews: views / totalPlans,
      averageShares: shares / totalPlans,
      averageRating
    };
  })();

  useEffect(() => {
    if (user) {
      fetchProfile();
      fetchUserTourPlans();
      fetchEmergencyContacts();
    }
  }, [user]);

  // Helper: refresh counts for a specific plan id (likes, views, shares, rating if needed)
  const refreshSinglePlanCounts = async (planId: string) => {
    try {
      // Pull the latest row from tour_plans (assuming triggers keep counts in the table)
      const { data, error } = await supabase
        .from('tour_plans')
        .select('*')
        .eq('id', planId)
        .maybeSingle();
      if (!error && data) {
        setTourPlans(prev => prev.map(p => (p.id === planId ? { ...p, ...data } : p)));
      }
    } catch (e) {
      console.error('Failed refreshing plan counts', e);
    }
  };

  const fetchProfile = async () => {
    try {
      setErrorState(null);
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user?.id)
        .single();

      if (error && error.code !== 'PGRST116') {
        console.error('Error fetching profile:', error);
        setErrorState('Failed fetching profile');
        return;
      }

      if (data) {
        setProfile(data);
        setFormData({
          name: data.name || '',
          bio: data.bio || '',
          interests: data.interests?.join(', ') || '',
          travel_style: data.travel_style || '',
          profile_picture_url: data.profile_picture_url || '',
        });
      }
    } catch (error) {
      console.error('Error:', error);
      setErrorState('Unexpected profile load error');
    } finally {
      setLoading(false);
    }
  };

  const fetchUserTourPlans = async () => {
    try {
      setErrorState(null);
      const { data, error } = await supabase
        .from('tour_plans')
        .select('*')
        .eq('user_id', user?.id)
        .eq('is_published', true)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching tour plans:', error);
        setErrorState('Failed fetching tour plans');
        return;
      }

      setTourPlans(data || []);
      if (data && data.length) {
        // After initial load, fetch authoritative interaction counts
        refreshPlanMetricsBatch(data.map(d => d.id));
      }
    } catch (error) {
      console.error('Error:', error);
      setErrorState('Unexpected tour plans load error');
    }
  };

  const fetchEmergencyContacts = async () => {
    try {
      if (!user?.id) return;
  const { data, error } = await (supabase as any).from('emergency_contacts').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
      if (!error) setEmContacts(data as any);
    } catch (e) { /* ignore */ }
  };

  const addEmergencyContact = async () => {
    if (!user?.id || !newContact.phone || !newContact.name) return;
  const { error } = await (supabase as any).from('emergency_contacts').insert({ user_id: user.id, contact_name: newContact.name, phone: newContact.phone, channel: newContact.channel });
    if (error) {
      toast({ title: 'Failed to add contact', description: error.message, variant: 'destructive' });
    } else {
      setNewContact({ name: '', phone: '', channel: 'sms' });
      fetchEmergencyContacts();
      toast({ title: 'Emergency contact added' });
    }
  };

  const removeEmergencyContact = async (id: string) => {
  const { error } = await (supabase as any).from('emergency_contacts').delete().eq('id', id);
    if (error) toast({ title: 'Delete failed', description: error.message, variant: 'destructive' });
    else { fetchEmergencyContacts(); toast({ title: 'Deleted' }); }
  };

  // Batch fetch metrics from interaction tables and merge into tourPlans state.
  const refreshPlanMetricsBatch = async (planIds: string[]) => {
    try {
      if (!planIds.length) return;
      // Per-plan parallel counting using head count queries for clarity & correctness.
      const perPlanCounts = await Promise.all(planIds.map(async id => {
        const [likes, shares, views] = await Promise.all([
          supabase.from('tour_plan_likes').select('id', { count: 'exact', head: true }).eq('tour_plan_id', id),
          supabase.from('tour_plan_shares').select('id', { count: 'exact', head: true }).eq('tour_plan_id', id),
          supabase.from('tour_plan_views').select('id', { count: 'exact', head: true }).eq('tour_plan_id', id),
        ]);
        return {
          id,
          likes: likes.count ?? 0,
          shares: shares.count ?? 0,
            views: views.count ?? 0,
        };
      }));

      setTourPlans(prev => prev.map(p => {
        const found = perPlanCounts.find(c => c.id === p.id);
        if (!found) return p;
        return { ...p, likes_count: found.likes, shares_count: found.shares, views_count: found.views } as TourPlan;
      }));
    } catch (e) {
      console.error('Batch metrics refresh failed', e);
    }
  };

  // Realtime subscription to user's tour plans to update metrics live
  useEffect(() => {
    if (!user) return;
    console.log('[Profile] Subscribing to realtime updates for user', user.id);
    const channel = supabase
      .channel('user-tour-plans-metrics')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tour_plans', filter: `user_id=eq.${user.id}` },
        (payload) => {
          try {
            console.log('[Profile] Realtime payload', payload);
          setTourPlans(prev => {
            if (payload.eventType === 'DELETE') {
              return prev.filter(p => p.id !== (payload.old as any).id);
            }
            const newRow = payload.new as TourPlan;
            const exists = prev.some(p => p.id === newRow.id);
            if (exists) {
              return prev.map(p => (p.id === newRow.id ? { ...p, ...newRow } : p));
            }
            // INSERT
            return [newRow, ...prev];
          });
          } catch (e) {
            console.error('Realtime update handling error', e);
          }
        }
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user?.id]);

  // Realtime subscriptions for interaction tables (likes, views, shares) limited to this user's plans
  useEffect(() => {
    if (!user || !tourPlans.length) return;
    const planIds = tourPlans.map(p => p.id);
    // Using separate channels to avoid large payload mixing
    const makeChannel = (table: string) => supabase
      .channel(`rt-${table}-profile`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table, filter: planIds.map(id => `tour_plan_id=eq.${id}`).join(',') },
        (payload) => {
          const planId = (payload.new as any)?.tour_plan_id || (payload.old as any)?.tour_plan_id;
          if (planId) refreshSinglePlanCounts(planId);
        }
      )
      .subscribe();
    const likesCh = makeChannel('tour_plan_likes');
    const sharesCh = makeChannel('tour_plan_shares');
    const viewsCh = makeChannel('tour_plan_views');
    return () => {
      supabase.removeChannel(likesCh);
      supabase.removeChannel(sharesCh);
      supabase.removeChannel(viewsCh);
    };
  }, [user?.id, tourPlans.map(p => p.id).join(',')]);

  const handleSaveProfile = async () => {
    if (!user) return;

    try {
      const interestsArray = formData.interests
        ? formData.interests.split(',').map(i => i.trim()).filter(Boolean)
        : [];

      const baseProfile = {
        name: formData.name || null,
        bio: formData.bio || null,
        interests: interestsArray.length ? interestsArray : null,
        travel_style: formData.travel_style || null,
        profile_picture_url: formData.profile_picture_url || null,
        email: user.email,
        updated_at: new Date().toISOString(),
      } as Partial<Profile>;

      let error;
      if (profile) {
        // Update existing profile
        const { error: updateError } = await supabase
          .from('profiles')
          .update(baseProfile)
          .eq('id', user.id);
        error = updateError || undefined;
      } else {
        // Insert new profile
        const { error: insertError } = await supabase
          .from('profiles')
          .insert([{ id: user.id, created_at: new Date().toISOString(), ...baseProfile }]);
        error = insertError || undefined;
      }

      if (error) {
        console.error('Error updating profile:', error);
        toast({
            title: 'Update failed',
            description: error.message || 'Failed to update profile',
            variant: 'destructive'
        });
        return;
      }

      toast({
        title: "Success",
        description: "Profile updated successfully",
      });

      setEditing(false);
      fetchProfile();
    } catch (error) {
      console.error('Error:', error);
      toast({
        title: "Error",
        description: (error as any)?.message || "Failed to update profile",
        variant: "destructive",
      });
    }
  };

  const uploadAvatarToStorage = async (file: File): Promise<string | null> => {
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${Date.now()}.${fileExt}`;
      const filePath = `avatars/${user?.id}/${fileName}`;
      const { error: uploadError } = await supabase.storage.from('images').upload(filePath, file, {
        cacheControl: '3600',
        upsert: false,
      });
      if (uploadError) {
        console.error('Avatar upload error:', uploadError);
        return null;
      }
      const { data: publicUrlData } = supabase.storage.from('images').getPublicUrl(filePath);
      return publicUrlData?.publicUrl ?? null;
    } catch (e) {
      console.error('Avatar upload exception:', e);
      return null;
    }
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploadingAvatar(true);
    const url = await uploadAvatarToStorage(file);
    setUploadingAvatar(false);
    if (url) {
      setFormData(prev => ({ ...prev, profile_picture_url: url }));
      toast({ title: 'Profile image uploaded', description: 'Image uploaded successfully' });
    } else {
      toast({ title: 'Upload failed', description: 'Could not upload profile image', variant: 'destructive' });
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Header />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-900 mb-4">Please sign in to view your profile</h1>
            <Button onClick={() => navigate('/auth')}>Sign In</Button>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Header />
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="animate-pulse space-y-8">
            <div className="h-32 bg-gray-200 rounded-lg"></div>
            <div className="h-64 bg-gray-200 rounded-lg"></div>
          </div>
          {errorState && (
            <div className="mt-6 text-sm text-red-600">{errorState}</div>
          )}
        </div>
      </div>
    );
  }

  if (errorState) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Header />
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 text-center">
          <h2 className="text-xl font-semibold mb-4">Something went wrong loading your profile.</h2>
          <p className="text-gray-600 mb-6">{errorState}</p>
          <Button onClick={() => { setLoading(true); fetchProfile(); fetchUserTourPlans(); }}>Retry</Button>
        </div>
      </div>
    );
  }

  // Removed useMemo to avoid hook order changes after conditional early returns.

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />
      <SEO
        title="My profile"
        description="Manage your profile, travel preferences, and emergency contacts."
        path="/profile"
        noIndex
        schema={{
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: buildCanonical('/') },
            { '@type': 'ListItem', position: 2, name: 'Profile', item: buildCanonical('/profile') },
          ],
        }}
      />
      
      <main id="main-content" className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Profile Header */}
        <Card className="mb-8">
          <CardContent className="p-6">
            <div className="flex flex-col sm:flex-row sm:items-start gap-4 sm:gap-6">
              <Avatar className="w-24 h-24 sm:w-24 sm:h-24 mx-auto sm:mx-0">
                <AvatarImage src={formData.profile_picture_url} />
                <AvatarFallback className="text-2xl">
                  {formData.name ? formData.name.charAt(0).toUpperCase() : user.email?.charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              
              <div className="flex-1 min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-4">
                  <div className="min-w-0">
                    <h1 className="text-2xl font-bold text-gray-900 break-words">{formData.name || 'Anonymous User'}</h1>
                    <div className="flex items-center text-gray-600 mt-1 text-sm break-all">
                      <Mail className="h-4 w-4 mr-2 shrink-0" />
                      <span className="truncate max-w-[240px] sm:max-w-xs md:max-w-sm" title={user.email || ''}>{user.email}</span>
                    </div>
                  </div>
                  <div className="flex sm:self-start">
                    <Button
                      onClick={() => editing ? handleSaveProfile() : setEditing(true)}
                      variant={editing ? "default" : "outline"}
                      className="w-full sm:w-auto"
                    >
                      {editing ? <Save className="h-4 w-4 mr-2" /> : <Edit className="h-4 w-4 mr-2" />}
                      {editing ? 'Save' : 'Edit Profile'}
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-2 xs:grid-cols-3 md:grid-cols-5 gap-4 mb-4">
                  <div className="text-center">
                    <div className="text-2xl font-bold text-teal-600">{stats.totalPlans}</div>
                    <div className="text-sm text-gray-600">Travel Plans</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-orange-600">{stats.totalLikes}</div>
                    <div className="text-sm text-gray-600">Likes (Total)</div>
                    <div className="text-xs text-gray-500">Avg {(stats.averageLikes||0).toFixed(1)}</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-blue-600">{stats.totalViews}</div>
                    <div className="text-sm text-gray-600">Views (Total)</div>
                    <div className="text-xs text-gray-500">Avg {(stats.averageViews||0).toFixed(1)}</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-green-600">{stats.totalShares}</div>
                    <div className="text-sm text-gray-600">Shares (Total)</div>
                    <div className="text-xs text-gray-500">Avg {(stats.averageShares||0).toFixed(1)}</div>
                  </div>
                  <div className="text-center">
                    <div className="flex items-center justify-center">
                      <Star className="h-5 w-5 text-yellow-500 fill-current mr-1" />
                      <div className="text-2xl font-bold text-yellow-600">{stats.averageRating.toFixed(1)}</div>
                    </div>
                    <div className="text-sm text-gray-600">Avg Rating</div>
                  </div>
                </div>

                {(editing ? formData.bio : profile?.bio) && (
                  <p className="text-gray-700 mb-4 whitespace-pre-line break-words">{editing ? formData.bio : profile?.bio}</p>
                )}

                <div className="flex flex-wrap gap-2 max-w-full">
                  {(editing ? formData.travel_style : profile?.travel_style) && (
                    <Badge variant="secondary">{editing ? formData.travel_style : profile?.travel_style}</Badge>
                  )}
                  {(editing ? formData.interests : profile?.interests?.join(', '))
                    ?.split(',')
                    .map(i => i.trim())
                    .filter(Boolean)
                    .map((interest, index) => (
                      <Badge key={index} variant="outline">{interest}</Badge>
                    ))}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Emergency Contacts */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle data-i18n="communityActivity">Emergency Contacts</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <Label data-i18n="profile">Name</Label>
                <Input value={newContact.name} onChange={e => setNewContact(c => ({ ...c, name: e.target.value }))} placeholder="Contact name" />
              </div>
              <div>
                <Label data-i18n="profile">Phone</Label>
                <Input value={newContact.phone} onChange={e => setNewContact(c => ({ ...c, phone: e.target.value }))} placeholder="+91XXXXXXXXXX" />
              </div>
              <div>
                <Label data-i18n="profile">Channel</Label>
                <Select value={newContact.channel} onValueChange={(v: any) => setNewContact(c => ({ ...c, channel: v }))}>
                  <SelectTrigger><SelectValue placeholder="Channel" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sms">SMS</SelectItem>
                    <SelectItem value="whatsapp">WhatsApp</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex justify-end"><Button onClick={addEmergencyContact}>Add Contact</Button></div>
            <div className="space-y-2">
              {emContacts.map(c => (
                <div key={c.id} className="flex items-center justify-between rounded-md border p-3">
                  <div>
                    <div className="font-medium">{c.contact_name}</div>
                    <div className="text-sm text-muted-foreground">{c.phone} · {c.channel.toUpperCase()}</div>
                  </div>
                  <Button variant="destructive" size="sm" onClick={() => removeEmergencyContact(c.id)}>Remove</Button>
                </div>
              ))}
              {!emContacts.length && <div className="text-sm text-muted-foreground">No contacts yet.</div>}
            </div>
          </CardContent>
        </Card>

        {/* Edit Profile Form */}
        {editing && (
          <Card className="mb-8">
            <CardHeader>
              <CardTitle data-i18n="profile">Edit Profile</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="name" data-i18n="profile">Name</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="Your name"
                  />
                </div>
                <div>
                  <Label htmlFor="profile_picture_url" data-i18n="profile">Profile Picture URL</Label>
                  <Input
                    id="profile_picture_url"
                    value={formData.profile_picture_url}
                    onChange={(e) => setFormData(prev => ({ ...prev, profile_picture_url: e.target.value }))}
                    placeholder="https://example.com/photo.jpg"
                  />
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleAvatarFileChange}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => avatarInputRef.current?.click()}
                      disabled={uploadingAvatar || !user}
                    >
                      {uploadingAvatar ? 'Uploading...' : 'Upload from device'}
                    </Button>
                    {formData.profile_picture_url && (
                      <a href={formData.profile_picture_url} target="_blank" rel="noopener noreferrer" className="text-xs text-teal-700 underline">
                        Preview
                      </a>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <Label htmlFor="bio" data-i18n="profile">Bio</Label>
                <Textarea
                  id="bio"
                  value={formData.bio}
                  onChange={(e) => setFormData(prev => ({ ...prev, bio: e.target.value }))}
                  placeholder="Tell us about yourself and your travel experiences..."
                  rows={3}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="travel_style" data-i18n="profile">Travel Style</Label>
                  <Select value={formData.travel_style} onValueChange={(value) => setFormData(prev => ({ ...prev, travel_style: value }))}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select travel style" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Budget">Budget</SelectItem>
                      <SelectItem value="Luxury">Luxury</SelectItem>
                      <SelectItem value="Solo">Solo</SelectItem>
                      <SelectItem value="Family">Family</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="interests" data-i18n="profile">Interests (comma separated)</Label>
                  <Input
                    id="interests"
                    value={formData.interests}
                    onChange={(e) => setFormData(prev => ({ ...prev, interests: e.target.value }))}
                    placeholder="Photography, Adventure, Culture"
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Travel Plans */}
        <Card>
          <CardHeader>
            <CardTitle>My Travel Plans</CardTitle>
          </CardHeader>
          <CardContent>
            {tourPlans.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {tourPlans.map((plan) => (
                  <div
                    key={plan.id}
                    onClick={() => navigate(`/tour-plan/${plan.id}`)}
                    className="cursor-pointer border rounded-lg p-4 hover:shadow-md transition-shadow"
                  >
                    <div className="flex items-start space-x-3">
                      <img
                        src={plan.cover_image_url || 'https://images.unsplash.com/photo-1488646953014-85cb44e25828?ixlib=rb-4.0.3&auto=format&fit=crop&w=100&q=80'}
                        alt={plan.title}
                        className="w-16 h-16 object-cover rounded"
                        loading="lazy" decoding="async"
                      />
                      <div className="flex-1">
                        <h4 className="font-semibold text-gray-900 mb-2">{plan.title}</h4>
                        <div className="grid grid-cols-2 gap-2 text-xs text-gray-600 mb-2">
                          <div className="flex items-center space-x-1">
                            <Eye className="h-3 w-3" />
                            <span>{plan.views_count || 0}</span>
                          </div>
                          <div className="flex items-center space-x-1">
                            <Heart className="h-3 w-3" />
                            <span>{plan.likes_count || 0}</span>
                          </div>
                          <div className="flex items-center space-x-1">
                            <Share2 className="h-3 w-3" />
                            <span>{plan.shares_count || 0}</span>
                          </div>
                          <div className="flex items-center space-x-1">
                            <Star className="h-3 w-3 text-yellow-500" />
                            <span>{plan.rating?.toFixed(1) || '0.0'}</span>
                          </div>
                        </div>
                        <div className="text-sm">
                          <span className="text-gray-600">{plan.duration_days} days • </span>
                          <span className="text-teal-600 font-semibold">
                            ₹{plan.estimated_cost?.toLocaleString() || '0'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8">
                <p className="text-gray-600 mb-4">You haven't created any travel plans yet.</p>
                <Button onClick={() => navigate('/create-plan')}>Create Your First Plan</Button>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

const Profile = () => {
  return (
    <AuthProvider>
      <ProfileContent />
    </AuthProvider>
  );
};

export default Profile;
