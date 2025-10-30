
import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from '@/hooks/useAuth';
import Header from '@/components/layout/Header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Plus, Trash2, Save } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useNavigate, useParams } from 'react-router-dom';
import { useToast } from '@/hooks/use-toast';
import { INDIA_STATES } from '@/lib/india-places';
import SEO from '@/components/seo/SEO';
import { buildCanonical } from '@/lib/seo';
import { useI18n } from '@/i18n';

interface ItineraryDay {
  day_number: number;
  title: string;
  places_visited: string[];
  activities: string[];
  accommodation_info: string;
  accommodation_url?: string;
  transport_details: string;
  food_recommendations: string;
  estimated_cost: number;
  travel_tips: string;
  images?: string[];
  business_name?: string;
  business_type?: string;
  business_description?: string;
  business_image_url?: string;
  business_location?: string;
}


const CreatePlanContent = () => {
  // OSM search state for each business
  const [businessLocationQueries, setBusinessLocationQueries] = useState<string[]>([""]);
  const [businessLocationResults, setBusinessLocationResults] = useState<Array<Array<{ display: string }>>>([[]]);
  const [businessLocationLoading, setBusinessLocationLoading] = useState<number|null>(null);

  // OSM search for a business location
  const searchBusinessLocation = async (query: string, idx: number) => {
    if (!query || query.length < 2) {
      setBusinessLocationResults(prev => prev.map((arr, i) => i === idx ? [] : arr));
      return;
    }
    setBusinessLocationLoading(idx);
    try {
      const params = new URLSearchParams({
        q: query,
        format: 'json',
        addressdetails: '1',
        limit: '10',
        countrycodes: 'in',
        dedupe: '1',
        'accept-language': 'en',
      });
      const resp = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`);
      if (resp.ok) {
        const data = await resp.json();
        const arr = Array.isArray(data) ? data : [];
        setBusinessLocationResults(prev => prev.map((old, i) => i === idx ? arr.map((it: any) => ({ display: it.display_name })) : old));
      }
    } catch (e) {
      setBusinessLocationResults(prev => prev.map((arr, i) => i === idx ? [] : arr));
    } finally {
      setBusinessLocationLoading(null);
    }
  };
  // Famous Businesses state (tied to tour plan, not per day)
  const [famousBusinesses, setFamousBusinesses] = useState([
    { business_name: '', business_type: '', business_description: '', business_image_url: '', business_location: '' }
  ]);
  const BUSINESS_TYPES = ['Handicrafts', 'Handlooms', 'Handmade', 'Food', 'Other'];

  const handleBusinessChange = (idx: number, field: string, value: string) => {
    setFamousBusinesses(prev => prev.map((b, i) => i === idx ? { ...b, [field]: value } : b));
  };
  const addBusiness = () => {
    setFamousBusinesses(prev => [...prev, { business_name: '', business_type: '', business_description: '', business_image_url: '', business_location: '' }]);
    setBusinessLocationQueries(prev => {
      const arr = [...prev];
      arr.length = famousBusinesses.length + 1;
      arr[arr.length - 1] = "";
      return arr;
    });
    setBusinessLocationResults(prev => {
      const arr = [...prev];
      arr.length = famousBusinesses.length + 1;
      arr[arr.length - 1] = [];
      return arr;
    });
  };
  const removeBusiness = (idx: number) => {
    setFamousBusinesses(prev => prev.length === 1 ? prev : prev.filter((_, i) => i !== idx));
    setBusinessLocationQueries(prev => {
      if (prev.length === 1) return prev;
      const arr = prev.filter((_, i) => i !== idx);
      return arr.length === 0 ? [""] : arr;
    });
    setBusinessLocationResults(prev => {
      if (prev.length === 1) return prev;
      const arr = prev.filter((_, i) => i !== idx);
      return arr.length === 0 ? [[]] : arr;
    });
  };
  const [uploadingIdx, setUploadingIdx] = useState<number|null>(null);
  const handleBusinessImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, idx: number) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingIdx(idx);
    const url = await uploadImageToStorage(file, 'business-images');
    setFamousBusinesses(prev => prev.map((b, i) => i === idx ? { ...b, business_image_url: url } : b));
    setUploadingIdx(null);
  };
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { id } = useParams();
  const { t } = useI18n();
  const isEditing = !!id;

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    destinations: '',
    duration_days: 1,
    trip_type: '',
    budget_range: '',
    estimated_cost: 0,
    cover_image_url: '',
    best_time_to_visit: '',
    visa_requirements: '',
    cultural_tips: '',
    language_tips: '',
    packing_checklist: '',
    emergency_contacts: '',
    group_size: undefined as number | undefined,
    family_size: undefined as number | undefined,
  });

  const [itineraryDays, setItineraryDays] = useState<ItineraryDay[]>([
    {
      day_number: 1,
      title: '',
      places_visited: [],
      activities: [],
      accommodation_info: '',
      transport_details: '',
      food_recommendations: '',
      estimated_cost: 0,
      travel_tips: '',
      images: [],
    }
  ]);

  const [loading, setLoading] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const coverInputRef = React.useRef<HTMLInputElement | null>(null);

  // State + OSM(Nominatim) search
  const [selectedState, setSelectedState] = useState<string>('');
  const [stateFilter, setStateFilter] = useState('');
  const [placeQuery, setPlaceQuery] = useState('');
  const [placeResults, setPlaceResults] = useState<Array<{ display: string }>>([]);
  const [searching, setSearching] = useState(false);
  const [dayUploading, setDayUploading] = useState<number | null>(null);
  const dayImageInputs = React.useRef<Array<HTMLInputElement | null>>([]);
  const [dayUrlInputs, setDayUrlInputs] = useState<string[]>([]);

  const uploadImageToStorage = async (file: File, folder: string): Promise<string | null> => {
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${Date.now()}.${fileExt}`;
      const filePath = `${folder}/${user?.id}/${fileName}`;
      const { error: uploadError } = await supabase.storage.from('images').upload(filePath, file, {
        cacheControl: '3600',
        upsert: false,
      });
      if (uploadError) {
        console.error('Upload error:', uploadError);
        return null;
      }
      const { data: publicUrlData } = supabase.storage.from('images').getPublicUrl(filePath);
      return publicUrlData?.publicUrl ?? null;
    } catch (e) {
      console.error('Upload exception:', e);
      return null;
    }
  };

  const handleCoverFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!user) return;
    setUploadingCover(true);
    const url = await uploadImageToStorage(file, 'tour-plans');
    setUploadingCover(false);
    if (url) {
      setFormData(prev => ({ ...prev, cover_image_url: url }));
      toast({ title: t('cp.success'), description: t('cp.coverUploaded') || 'Cover image uploaded successfully' });
    } else {
      toast({ title: t('cp.error'), description: t('cp.coverUploadFailed') || 'Could not upload cover image', variant: 'destructive' });
    }
  };

  const searchPlacesInState = async () => {
    if (!selectedState || !placeQuery) {
      setPlaceResults([]);
      return;
    }
    try {
      setSearching(true);
      let rows: Array<{ display: string }> = [];
      // 1) Try Vercel API route
      try {
        const resp = await fetch(`/api/place-search`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ q: placeQuery, state: selectedState })
        });
        if (resp.ok) {
          const d = await resp.json();
          rows = Array.isArray(d?.results) ? d.results : [];
        }
      } catch (_) {}
      // 2) Try Supabase Edge Function
      if (rows.length === 0) {
        try {
          const { data, error } = await supabase.functions.invoke('place-search', {
            body: { q: placeQuery, state: selectedState }
          });
          if (!error) {
            rows = Array.isArray(data?.results) ? data.results : [];
          }
        } catch (_) {}
      }

      if (rows.length === 0) {
        const params = new URLSearchParams({
          q: `${placeQuery}, ${selectedState}, India`,
          format: 'json',
          addressdetails: '1',
          limit: '25',
          countrycodes: 'in',
          dedupe: '1',
          'accept-language': 'en'
        });
        const resp = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`);
        if (resp.ok) {
          const data2 = await resp.json();
          const arr = Array.isArray(data2) ? data2 : [];
          const filtered = arr.filter((item: any) => {
            const addr = item.address || {};
            const st = (addr.state || addr.region || addr.county || '').toString();
            const disp = (item.display_name || '').toString();
            const matchState = st.toLowerCase().includes(selectedState.toLowerCase());
            const matchInDisplay = disp.toLowerCase().includes(selectedState.toLowerCase());
            return matchState || matchInDisplay;
          });
          rows = (filtered.length > 0 ? filtered : arr)
            .slice(0, 25)
            .map((it: any) => ({ display: it.display_name as string }));
        }
      }
      setPlaceResults(rows);
    } catch (e) {
      console.error('OSM search error', e);
  toast({ title: t('cp.error'), description: t('cp.searchFailed') || 'Could not fetch places. Please try again.', variant: 'destructive' });
      setPlaceResults([]);
    } finally {
      setSearching(false);
    }
  };

  // Debounced auto-search on typing
  useEffect(() => {
    if (!selectedState || placeQuery.trim().length < 2) {
      setPlaceResults([]);
      return;
    }
    const handle = setTimeout(() => {
      searchPlacesInState();
    }, 500);
    return () => clearTimeout(handle);
  }, [selectedState, placeQuery]);

  useEffect(() => {
    if (isEditing && user) {
      fetchTourPlan();
    } else {
      // On create, reset to one empty business
      setFamousBusinesses([{ business_name: '', business_type: '', business_description: '', business_image_url: '', business_location: '' }]);
    }
  }, [id, user]);

  const fetchTourPlan = async () => {
    if (!id || !user) return;


    try {
      setLoading(true);
      // Fetch tour plan
      const { data: tourPlan, error: tourPlanError } = await supabase
        .from('tour_plans')
        .select('*')
        .eq('id', id)
        .eq('user_id', user.id)
        .single();

      // Patch: add famous_businesses to the inferred type
      type TourPlanWithFamous = typeof tourPlan & { businesses?: Array<{
        business_name: string;
        business_type: string;
        business_description: string;
        business_image_url: string;
        business_location: string;
      }> };
      const tp = tourPlan as TourPlanWithFamous;

      if (tourPlanError) {
        toast({ title: t('cp.error'), description: t('cp.failFetch'), variant: 'destructive' });
        navigate('/plans');
        return;
      }

      // Populate form data
      setFormData({
        title: tp.title || '',
        description: tp.description || '',
        destinations: (tp.destinations || []).join(', '),
        duration_days: tp.duration_days || 1,
        trip_type: tp.trip_type || '',
        budget_range: tp.budget_range || '',
        estimated_cost: tp.estimated_cost || 0,
        cover_image_url: tp.cover_image_url || '',
        best_time_to_visit: tp.best_time_to_visit || '',
        visa_requirements: tp.visa_requirements || '',
        cultural_tips: tp.cultural_tips || '',
        language_tips: tp.language_tips || '',
        packing_checklist: (tp.packing_checklist || []).join(', '),
        emergency_contacts: tp.emergency_contacts ? JSON.stringify(tp.emergency_contacts) : '',
        group_size: (tp as any).group_size ?? undefined,
        family_size: (tp as any).family_size ?? undefined,
      });
      // Populate famousBusinesses from businesses array (jsonb)
      setFamousBusinesses(tp.businesses && Array.isArray(tp.businesses) && tp.businesses.length > 0
        ? tp.businesses
        : [{ business_name: '', business_type: '', business_description: '', business_image_url: '', business_location: '' }]);


  // Fetch itinerary days
      const { data: itinerary, error: itineraryError } = await supabase
        .from('itinerary_days')
        .select('*')
        .eq('tour_plan_id', id)
        .order('day_number');

      if (!itineraryError && itinerary) {
        setItineraryDays(
          itinerary.map((day: any) => {
            const imgs = Array.isArray(day.images)
              ? day.images.filter((x: any) => typeof x === 'string')
              : [];
            return {
              day_number: day.day_number,
              title: day.title || '',
              places_visited: Array.isArray(day.places_visited) ? day.places_visited : [],
              activities: Array.isArray(day.activities) ? day.activities : [],
              accommodation_info: day.accommodation_info || '',
              transport_details: day.transport_details || '',
              food_recommendations: day.food_recommendations || '',
              estimated_cost: day.estimated_cost || 0,
              travel_tips: day.travel_tips || '',
              images: imgs,
            } as ItineraryDay;
          })
        );
      }
    } catch (error) {
      console.error('Error fetching tour plan:', error);
      toast({ title: t('cp.error'), description: t('cp.failFetch'), variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (
    field: keyof typeof formData,
    value: string | number
  ) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleItineraryChange = (
    dayIndex: number,
    field: keyof ItineraryDay,
    value: string | number | string[]
  ) => {
    setItineraryDays(prev => 
      prev.map((day, index) => 
        index === dayIndex ? { ...day, [field]: value } : day
      )
    );
  };

  const addDay = () => {
    setItineraryDays(prev => [
      ...prev,
      {
        day_number: prev.length + 1,
        title: '',
        places_visited: [],
        activities: [],
        accommodation_info: '',
        transport_details: '',
        food_recommendations: '',
        estimated_cost: 0,
        travel_tips: '',
        images: [],
      }
    ]);
    setFormData(prev => ({ ...prev, duration_days: prev.duration_days + 1 }));
  };

  const removeDay = (dayIndex: number) => {
    if (itineraryDays.length <= 1) return;
    
    setItineraryDays(prev => 
      prev.filter((_, index) => index !== dayIndex)
        .map((day, index) => ({ ...day, day_number: index + 1 }))
    );
    setFormData(prev => ({ ...prev, duration_days: prev.duration_days - 1 }));
  };

  const handleSubmit = async (isDraft: boolean = false) => {
    if (!user) {
      toast({ title: t('cp.error'), description: t('cp.signInToCreate'), variant: 'destructive' });
      return;
    }

    if (!formData.title || !formData.destinations) {
      toast({ title: t('cp.error'), description: t('cp.requiredFields'), variant: 'destructive' });
      return;
    }

    setLoading(true);

    try {
      // Save all businesses as array in businesses jsonb field
      const tourPlanData = {
        user_id: user.id,
        title: formData.title,
        description: formData.description,
        destinations: formData.destinations.split(',').map(d => d.trim()),
        duration_days: formData.duration_days,
        trip_type: formData.trip_type,
        budget_range: formData.budget_range,
        estimated_cost: formData.estimated_cost,
        cover_image_url: formData.cover_image_url,
        best_time_to_visit: formData.best_time_to_visit,
        visa_requirements: formData.visa_requirements,
        cultural_tips: formData.cultural_tips,
        language_tips: formData.language_tips,
        packing_checklist: formData.packing_checklist ? formData.packing_checklist.split(',').map(item => item.trim()) : [],
        emergency_contacts: formData.emergency_contacts ? JSON.parse(formData.emergency_contacts) : [],
        is_published: !isDraft,
        group_size: formData.group_size ?? null,
        family_size: formData.family_size ?? null,
        businesses: famousBusinesses,
      };

      let tourPlanId: string;

      if (isEditing) {
        // Update existing tour plan
        const { error: tourPlanError } = await supabase
          .from('tour_plans')
          .update(tourPlanData)
          .eq('id', id);

        if (tourPlanError) {
          console.error('Error updating tour plan:', tourPlanError);
          toast({ title: t('cp.error'), description: t('cp.failUpdate'), variant: 'destructive' });
          return;
        }

        tourPlanId = id!;

        // Delete existing itinerary days
        await supabase
          .from('itinerary_days')
          .delete()
          .eq('tour_plan_id', id);
      } else {
        // Create new tour plan
        const { data: tourPlan, error: tourPlanError } = await supabase
          .from('tour_plans')
          .insert([tourPlanData])
          .select()
          .single();

        if (tourPlanError) {
          console.error('Error creating tour plan:', tourPlanError);
          toast({
            title: "Error",
            description: "Failed to create travel plan",
            variant: "destructive",
          });
          return;
        }

        tourPlanId = tourPlan.id;
      }

      // Create/Update itinerary days
      const itineraryData = itineraryDays.map((day, index) => ({
        tour_plan_id: tourPlanId,
        day_number: index + 1,
        title: day.title,
        places_visited: Array.isArray(day.places_visited) 
          ? day.places_visited 
          : (day.places_visited as string).split(',').map(p => p.trim()),
        activities: Array.isArray(day.activities) 
          ? day.activities 
          : (day.activities as string).split(',').map(a => a.trim()),
        accommodation_info: day.accommodation_info,
        transport_details: day.transport_details,
        food_recommendations: day.food_recommendations,
        estimated_cost: day.estimated_cost,
        travel_tips: day.travel_tips,
        images: Array.isArray(day.images) ? day.images : [],
      }));

      const { error: itineraryError } = await supabase
        .from('itinerary_days')
        .insert(itineraryData);

      if (itineraryError) {
        console.error('Error creating itinerary:', itineraryError);
        toast({ title: t('cp.warning'), description: t('cp.itineraryFailed'), variant: 'destructive' });
      }

      toast({ title: t('cp.success'), description: isEditing ? `${t('cp.travelPlan')} ${t('cp.updatedSuccessfully')}` : (isDraft ? `${t('cp.travelPlan')} ${t('cp.savedDraftSuccessfully')}` : `${t('cp.travelPlan')} ${t('cp.createdPublishedSuccessfully')}`) });

      navigate('/plans');
    } catch (error) {
      console.error('Error:', error);
      toast({ title: t('cp.error'), description: isEditing ? t('cp.failUpdate') : t('cp.failCreate'), variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Header />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-900 mb-4">{t('cp.signInToCreate')}</h1>
            <Button onClick={() => navigate('/auth')}>{t('signIn')}</Button>
          </div>
        </div>
      </div>
    );
  }

  if (isEditing && loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Header />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center">
            <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-teal-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">{t('cp.loadingPlan')}</p>
          </div>
        </div>
      </div>
    );
  }


  return (
    <div className="min-h-screen bg-gray-50">
      <Header />
      <SEO
        title={isEditing ? t('cp.seoEditTitle') : t('cp.seoCreateTitle')}
        description={isEditing ? t('cp.seoEditDesc') : t('cp.seoCreateDesc')}
        path={isEditing ? `/edit-plan/${id}` : '/create-plan'}
        noIndex
        schema={{
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: buildCanonical('/') },
            { '@type': 'ListItem', position: 2, name: isEditing ? t('cp.editPlan') : t('createPlan'), item: buildCanonical(isEditing ? `/edit-plan/${id}` : '/create-plan') },
          ],
        }}
      />
      
      <main id="main-content" className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">
            {isEditing ? t('cp.headingEdit') : t('cp.headingCreate')}
          </h1>
          <p className="text-gray-600 mt-2">
            {isEditing ? t('cp.subEdit') : t('cp.subCreate')}
          </p>
        </div>

        <form className="space-y-8">
        {/* Famous Businesses Section (Tour Plan Level) */}
        <Card className="border-2 border-yellow-400 shadow-lg bg-yellow-50">
          <CardHeader>
            <CardTitle className="text-yellow-700 flex items-center gap-2">
              <span>Famous Businesses</span>
              <span className="bg-yellow-400 text-white text-xs px-2 py-1 rounded-full">Promote Local Gems</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="text-sm text-yellow-800 mb-2">Showcase local businesses, handicrafts, handlooms, handmade objects, or famous foods from your destination. This section will be highlighted in your plan.</div>
            {famousBusinesses.map((b, idx) => (
              <div key={idx} className="border border-yellow-300 rounded-lg p-4 bg-white/80 relative mb-4">
                <div className="flex justify-between items-center mb-2">
                  <span className="font-semibold text-yellow-800">Business {idx + 1}</span>
                  <button type="button" className="text-xs text-red-600 hover:underline" onClick={() => removeBusiness(idx)} disabled={famousBusinesses.length === 1 && idx === 0}>Remove</button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label>Name *</Label>
                    <Input value={b.business_name} onChange={e => handleBusinessChange(idx, 'business_name', e.target.value)} placeholder="e.g. Kerala Handlooms" />
                  </div>
                  <div>
                    <Label>Type *</Label>
                    <select className="w-full border rounded px-2 py-1" value={b.business_type} onChange={e => handleBusinessChange(idx, 'business_type', e.target.value)}>
                      <option value="">Select type</option>
                      {BUSINESS_TYPES.map(type => <option key={type} value={type}>{type}</option>)}
                    </select>
                  </div>
                </div>
                <div className="mt-2">
                  <Label>Description</Label>
                  <Textarea value={b.business_description} onChange={e => handleBusinessChange(idx, 'business_description', e.target.value)} placeholder="What makes it special?" />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
                  <div>
                    <Label>Image URL</Label>
                    <Input value={b.business_image_url} onChange={e => handleBusinessChange(idx, 'business_image_url', e.target.value)} placeholder="https://..." />
                    <input type="file" accept="image/*" className="mt-1" onChange={e => handleBusinessImageUpload(e, idx)} />
                    {uploadingIdx === idx && <span className="text-xs text-yellow-700 ml-2">Uploading...</span>}
                    {b.business_image_url && <img src={b.business_image_url} alt="Business" className="h-16 w-16 object-cover rounded mt-2" />}
                  </div>
                  <div>
                    <Label>Location</Label>
                    <Input
                      value={b.business_location}
                      onChange={e => {
                        handleBusinessChange(idx, 'business_location', e.target.value);
                        setBusinessLocationQueries(prev => {
                          const arr = [...prev];
                          arr[idx] = e.target.value;
                          return arr;
                        });
                        searchBusinessLocation(e.target.value, idx);
                      }}
                      placeholder="Address, city, or coordinates"
                      autoComplete="off"
                    />
                    {businessLocationLoading === idx && <span className="text-xs text-yellow-700 ml-2">Searching...</span>}
                    {businessLocationResults[idx] && businessLocationResults[idx].length > 0 && (
                      <div className="absolute w-full left-0 border-2 border-yellow-400 bg-white shadow-lg rounded-lg mt-1 max-h-56 overflow-y-auto z-20 animate-fade-in">
                        {businessLocationResults[idx].map((res, i) => (
                          <div
                            key={i}
                            className="cursor-pointer px-3 py-2 text-sm transition-colors duration-100 hover:bg-yellow-100 hover:text-yellow-900 border-b last:border-b-0 border-yellow-100 flex items-center gap-2"
                            style={{ fontWeight: 500, letterSpacing: '0.01em' }}
                            onClick={() => {
                              handleBusinessChange(idx, 'business_location', res.display);
                              setBusinessLocationQueries(prev => prev.map((q, j) => j === idx ? res.display : q));
                              setBusinessLocationResults(prev => prev.map((arr, j) => j === idx ? [] : arr));
                            }}
                          >
                            <span className="inline-block w-1.5 h-1.5 bg-yellow-400 rounded-full mr-2"></span>
                            <span className="truncate" title={res.display}>{res.display}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
            <Button type="button" onClick={addBusiness} className="bg-yellow-500 hover:bg-yellow-600 text-white w-full">Add Another Business</Button>
            {famousBusinesses.length === 0 && <div className="text-xs text-yellow-700">No businesses added yet.</div>}
          </CardContent>
        </Card>
          {/* Famous Businesses UI removed; per-day business fields will be handled in itinerary days */}
          {/* Basic Information */}
          <Card>
            <CardHeader>
              <CardTitle>Basic Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="title">Title *</Label>
                <Input
                  id="title"
                  value={formData.title}
                  onChange={(e) => handleInputChange('title', e.target.value)}
                  placeholder="Amazing Kerala Backwaters Journey"
                />
              </div>

              <div>
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => handleInputChange('description', e.target.value)}
                  placeholder="Describe your travel experience, highlights, tips, and anything special..."
                  rows={6}
                  className="min-h-[120px] resize-y rounded-md border border-gray-300 focus:border-teal-500 focus:ring-2 focus:ring-teal-200 px-3 py-2 text-base"
                />
                <div className="text-xs text-gray-500 mt-1">Share details that will help others understand your plan. Markdown supported.</div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="destinations">Destinations * (comma separated)</Label>
                  <Input
                    id="destinations"
                    value={formData.destinations}
                    onChange={(e) => handleInputChange('destinations', e.target.value)}
                    placeholder="Kochi, Alleppey, Kumarakom"
                  />
                  <div className="mt-2 flex flex-wrap gap-2">
                    {formData.destinations
                      .split(',')
                      .map(d => d.trim())
                      .filter(Boolean)
                      .map((d) => (
                        <span key={d} className="inline-flex items-center gap-1 text-xs bg-teal-100 text-teal-800 px-2 py-0.5 rounded">
                          {d}
                          <button
                            type="button"
                            className="text-teal-700 hover:text-teal-900"
                            onClick={() => {
                              const list = formData.destinations
                                .split(',')
                                .map(x => x.trim())
                                .filter(Boolean)
                                .filter(x => x !== d);
                              handleInputChange('destinations', list.join(', '));
                            }}
                            aria-label={`Remove ${d}`}
                          >
                            ×
                          </button>
                        </span>
                      ))}
                  </div>
                </div>

                <div>
                  <Label>Quick Add by State</Label>
                  <div className="flex gap-2">
                    <Input
                      placeholder="Search state e.g. Kerala"
                      value={stateFilter}
                      onChange={(e) => setStateFilter(e.target.value)}
                    />
                    <Select value={selectedState} onValueChange={(v) => setSelectedState(v)}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select state" />
                      </SelectTrigger>
                      <SelectContent>
                        {INDIA_STATES.filter(s => s.toLowerCase().includes(stateFilter.trim().toLowerCase())).map(s => (
                          <SelectItem key={s} value={s}>{s}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {selectedState && (
                    <div className="mt-3 space-y-2">
                      <Label>Search places in {selectedState}</Label>
                      <div className="flex items-center gap-2">
                        <Input
                          placeholder={`e.g. Munnar, Fort Kochi`}
                          value={placeQuery}
                          onChange={(e) => setPlaceQuery(e.target.value)}
                        />
                        <Button type="button" variant="outline" size="sm" onClick={searchPlacesInState} disabled={searching}>
                          {searching ? 'Searching...' : 'Search'}
                        </Button>
                        <Button type="button" variant="ghost" size="sm" onClick={() => { setPlaceQuery(''); setPlaceResults([]); }}>Clear</Button>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            const place = placeQuery.trim();
                            if (!place) return;
                            const current = formData.destinations
                              ? formData.destinations.split(',').map(x => x.trim()).filter(Boolean)
                              : [];
                            const merged = Array.from(new Set([...current, place]));
                            handleInputChange('destinations', merged.join(', '));
                            toast({ title: 'Added to destinations', description: place });
                          }}
                        >Use typed</Button>
                      </div>
                      <div className="max-h-40 overflow-auto border rounded p-2 text-sm space-y-1">
                        {placeResults.length === 0 && (
                          <div className="text-gray-500">No results</div>
                        )}
                        {placeResults.map((r, idx) => (
                          <div key={idx} className="flex items-center justify-between gap-2 border rounded px-2 py-1">
                            <span className="truncate">{r.display}</span>
                            <div className="flex gap-2 shrink-0">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  const current = formData.destinations
                                    ? formData.destinations.split(',').map(x => x.trim()).filter(Boolean)
                                    : [];
                                  // Use first comma segment as the place title
                                  const place = r.display.split(',')[0].trim();
                                  const merged = Array.from(new Set([...current, place]));
                                  handleInputChange('destinations', merged.join(', '));
                                  toast({ title: 'Added to destinations', description: place });
                                }}
                              >Add</Button>
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => {
                                  const place = r.display.split(',')[0].trim();
                                  const newDay = {
                                    day_number: itineraryDays.length + 1,
                                    title: `Explore ${place}`,
                                    places_visited: [place],
                                    activities: [],
                                    accommodation_info: '',
                                    transport_details: '',
                                    food_recommendations: '',
                                    estimated_cost: 0,
                                    travel_tips: '',
                                  };
                                  setItineraryDays(prev => [...prev, newDay].map((d, i) => ({ ...d, day_number: i + 1 })));
                                  setFormData(prev => ({ ...prev, duration_days: itineraryDays.length + 1 }));
                                  toast({ title: 'Day added', description: newDay.title });
                                }}
                              >Create Day</Button>
                            </div>
                          </div>
                        ))}
                        <div className="text-[10px] text-gray-500 mt-2">Search by OpenStreetMap Nominatim</div>
                      </div>
                    </div>
                  )}

                  <Label htmlFor="cover_image_url" className="mt-4 block">Cover Image URL</Label>
                  <Input
                    id="cover_image_url"
                    value={formData.cover_image_url}
                    onChange={(e) => handleInputChange('cover_image_url', e.target.value)}
                    placeholder="https://example.com/image.jpg"
                  />
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      ref={coverInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleCoverFileChange}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => coverInputRef.current?.click()}
                      disabled={uploadingCover || !user}
                    >
                      {uploadingCover ? 'Uploading...' : 'Upload from device'}
                    </Button>
                    {formData.cover_image_url && (
                      <a href={formData.cover_image_url} target="_blank" rel="noopener noreferrer" className="text-xs text-teal-700 underline">
                        Preview
                      </a>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <Label htmlFor="trip_type">Trip Type</Label>
                  <Select value={formData.trip_type} onValueChange={(value) => handleInputChange('trip_type', value)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select trip type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Solo">Solo</SelectItem>
                      <SelectItem value="Couple">Couple</SelectItem>
                      <SelectItem value="Family">Family</SelectItem>
                      <SelectItem value="Group">Group</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="budget_range">Budget Range</Label>
                  <Select value={formData.budget_range} onValueChange={(value) => handleInputChange('budget_range', value)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select budget" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Budget">Budget</SelectItem>
                      <SelectItem value="Mid-range">Mid-range</SelectItem>
                      <SelectItem value="Luxury">Luxury</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="estimated_cost">Estimated Cost (₹)</Label>
                  <Input
                    id="estimated_cost"
                    type="number"
                    value={formData.estimated_cost}
                    onChange={(e) => handleInputChange('estimated_cost', parseInt(e.target.value) || 0)}
                    placeholder="25000"
                  />
                </div>
              </div>

              {(formData.trip_type === 'Group' || formData.trip_type === 'Family') && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {formData.trip_type === 'Group' && (
                    <div>
                      <Label htmlFor="group_size">Group Size</Label>
                      <Input
                        id="group_size"
                        type="number"
                        min={1}
                        value={formData.group_size ?? ''}
                        onChange={(e) => handleInputChange('group_size', Math.max(1, parseInt(e.target.value) || 1))}
                        placeholder="e.g. 8"
                      />
                    </div>
                  )}
                  {formData.trip_type === 'Family' && (
                    <div>
                      <Label htmlFor="family_size">Family Size</Label>
                      <Input
                        id="family_size"
                        type="number"
                        min={1}
                        value={formData.family_size ?? ''}
                        onChange={(e) => handleInputChange('family_size', Math.max(1, parseInt(e.target.value) || 1))}
                        placeholder="e.g. 4"
                      />
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Itinerary */}
          <Card>
            <CardHeader>
              <div className="flex justify-between items-center">
                <CardTitle>{t('cp.dailyItinerary')}</CardTitle>
                <Button type="button" onClick={addDay} variant="outline" size="sm">
                  <Plus className="h-4 w-4 mr-2" />
                  {t('cp.addDay')}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">

              {itineraryDays.map((day, dayIndex) => (
                <div key={dayIndex} className="border rounded-lg p-4 space-y-6">
                  <div className="flex justify-between items-center">
                    <h4 className="font-semibold">Day {day.day_number}</h4>
                    {itineraryDays.length > 1 && (
                      <Button
                        type="button"
                        onClick={() => removeDay(dayIndex)}
                        variant="outline"
                        size="sm"
                        className="text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>


                  {/* ...existing code for day fields... */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <Label>Day Title</Label>
                      <Input
                        value={day.title}
                        onChange={(e) => handleItineraryChange(dayIndex, 'title', e.target.value)}
                        placeholder="Arrival in Kochi"
                      />
                    </div>

                    <div>
                      <Label>Estimated Cost (₹)</Label>
                      <Input
                        type="number"
                        value={day.estimated_cost}
                        onChange={(e) => handleItineraryChange(dayIndex, 'estimated_cost', parseInt(e.target.value) || 0)}
                        placeholder="2000"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <Label>Places Visited (comma separated)</Label>
                      <Input
                        value={Array.isArray(day.places_visited) ? day.places_visited.join(', ') : day.places_visited}
                        onChange={(e) => handleItineraryChange(dayIndex, 'places_visited', e.target.value)}
                        placeholder="Fort Kochi, Chinese Fishing Nets"
                      />
                    </div>

                    <div>
                      <Label>Activities (comma separated)</Label>
                      <Input
                        value={Array.isArray(day.activities) ? day.activities.join(', ') : day.activities}
                        onChange={(e) => handleItineraryChange(dayIndex, 'activities', e.target.value)}
                        placeholder="Sightseeing, Photography"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <Label>Accommodation</Label>
                      <Input
                        value={day.accommodation_info}
                        onChange={(e) => handleItineraryChange(dayIndex, 'accommodation_info', e.target.value)}
                        placeholder="Hotel/Resort details"
                      />
                    </div>

                    <div>
                      <Label>Transport</Label>
                      <Input
                        value={day.transport_details}
                        onChange={(e) => handleItineraryChange(dayIndex, 'transport_details', e.target.value)}
                        placeholder="Flight, Taxi, Bus"
                      />
                    </div>
                  </div>

                  <div>
                    <Label>Food Recommendations</Label>
                    <Textarea
                      value={day.food_recommendations}
                      onChange={(e) => handleItineraryChange(dayIndex, 'food_recommendations', e.target.value)}
                      placeholder="Must-try local dishes and restaurants"
                      rows={2}
                    />
                  </div>

                  <div>
                    <Label>Travel Tips</Label>
                    <Textarea
                      value={day.travel_tips}
                      onChange={(e) => handleItineraryChange(dayIndex, 'travel_tips', e.target.value)}
                      placeholder="Helpful tips for this day"
                      rows={2}
                    />
                  </div>

                  <div>
                    <Label>Day Images</Label>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(day.images || []).map((img, i) => (
                        <div key={i} className="relative w-24 h-24 rounded overflow-hidden border">
                          <img src={img} alt={`Day ${day.day_number} ${i + 1}`} className="w-full h-full object-cover" />
                          <button
                            type="button"
                            className="absolute top-1 right-1 bg-white/80 text-red-600 rounded px-1 text-xs"
                            onClick={() => {
                              const next = [...(day.images || [])]
                              next.splice(i, 1)
                              handleItineraryChange(dayIndex, 'images', next)
                            }}
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <input
                        ref={(el) => { dayImageInputs.current[dayIndex] = el }}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0]
                          if (!file || !user) return
                          setDayUploading(dayIndex)
                          const url = await uploadImageToStorage(file, `tour-plans/day-${dayIndex + 1}`)
                          setDayUploading(null)
                          if (url) {
                            handleItineraryChange(dayIndex, 'images', [...(day.images || []), url])
                            toast({ title: 'Image added', description: `Day ${day.day_number} image uploaded` })
                          } else {
                            toast({ title: 'Upload failed', description: 'Could not upload image', variant: 'destructive' })
                          }
                        }}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => dayImageInputs.current[dayIndex]?.click()}
                        disabled={dayUploading === dayIndex || !user}
                      >
                        {dayUploading === dayIndex ? 'Uploading...' : 'Add Image'}
                      </Button>
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <Input
                        placeholder="https://example.com/photo.jpg"
                        value={dayUrlInputs[dayIndex] ?? ''}
                        onChange={(e) => {
                          const val = e.target.value
                          setDayUrlInputs((prev) => {
                            const next = [...prev]
                            next[dayIndex] = val
                            return next
                          })
                        }}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          const raw = (dayUrlInputs[dayIndex] ?? '').trim()
                          if (!raw) return
                          try {
                            const u = new URL(raw)
                            if (!['http:', 'https:'].includes(u.protocol)) throw new Error('Invalid protocol')
                            const current = day.images || []
                            if (current.includes(raw)) {
                              toast({ title: 'Already added', description: 'This image URL is already in the list' })
                              return
                            }
                            handleItineraryChange(dayIndex, 'images', [...current, raw])
                            setDayUrlInputs((prev) => {
                              const next = [...prev]
                              next[dayIndex] = ''
                              return next
                            })
                            toast({ title: 'Image added', description: 'URL added to this day' })
                          } catch {
                            toast({ title: 'Invalid URL', description: 'Please enter a valid http(s) image URL', variant: 'destructive' })
                          }
                        }}
                      >
                        Add URL
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Additional Information */}
          <Card>
            <CardHeader>
              <CardTitle>Additional Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="best_time_to_visit">Best Time to Visit</Label>
                  <Input
                    id="best_time_to_visit"
                    value={formData.best_time_to_visit}
                    onChange={(e) => handleInputChange('best_time_to_visit', e.target.value)}
                    placeholder="October to March"
                  />
                </div>

                <div>
                  <Label htmlFor="visa_requirements">Visa Requirements</Label>
                  <Input
                    id="visa_requirements"
                    value={formData.visa_requirements}
                    onChange={(e) => handleInputChange('visa_requirements', e.target.value)}
                    placeholder="Tourist visa required"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="cultural_tips">Cultural Tips</Label>
                <Textarea
                  id="cultural_tips"
                  value={formData.cultural_tips}
                  onChange={(e) => handleInputChange('cultural_tips', e.target.value)}
                  placeholder="Important cultural information for travelers"
                  rows={2}
                />
              </div>

              <div>
                <Label htmlFor="packing_checklist">Packing Checklist (comma separated)</Label>
                <Textarea
                  id="packing_checklist"
                  value={formData.packing_checklist}
                  onChange={(e) => handleInputChange('packing_checklist', e.target.value)}
                  placeholder="Sunscreen, Comfortable shoes, Camera"
                  rows={2}
                />
              </div>
            </CardContent>
          </Card>

          {/* Submit Buttons */}
          <div className="flex justify-end space-x-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleSubmit(true)}
              disabled={loading}
            >
              <Save className="h-4 w-4 mr-2" />
              {t('cp.saveDraft')}
            </Button>
            <Button
              type="button"
              onClick={() => handleSubmit(false)}
              disabled={loading}
              className="bg-gradient-to-r from-teal-600 to-orange-500 hover:from-teal-700 hover:to-orange-600"
            >
              {loading ? (isEditing ? t('cp.updating') : t('cp.publishing')) : (isEditing ? t('cp.updatePlan') : t('cp.publishPlan'))}
            </Button>
          </div>
        </form>
      </main>
    </div>
  );
};

const CreatePlan = () => {
  return (
    <AuthProvider>
      <CreatePlanContent />
    </AuthProvider>
  );
};

export default CreatePlan;
