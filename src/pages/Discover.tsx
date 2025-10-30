
import React, { useState, useEffect } from 'react';
import { AuthProvider } from '@/hooks/useAuth';
import Header from '@/components/layout/Header';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Search, Filter } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Tables } from '@/integrations/supabase/types';
import { useNavigate } from 'react-router-dom';
import TourPlanCard from '@/components/tour-plan/TourPlanCard';
import SEO from '@/components/seo/SEO';
import { buildCanonical } from '@/lib/seo';
import { useI18n } from '@/i18n';

interface TourPlanProfile {
  name: string | null;
  profile_picture_url: string | null;
}

type TourPlan = Tables<'tour_plans'> & {
  profiles?: TourPlanProfile | null;
};

const Discover = () => {
  const navigate = useNavigate();
  const { t } = useI18n();
  const [tourPlans, setTourPlans] = useState<TourPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [tripTypeFilter, setTripTypeFilter] = useState('all');
  const [budgetFilter, setBudgetFilter] = useState('all');
  const [durationFilter, setDurationFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  useEffect(() => {
    fetchTourPlans();
  }, [searchTerm, tripTypeFilter, budgetFilter, durationFilter, categoryFilter]);

  const CATEGORY_KEYWORDS: Record<string, string[]> = {
    beaches: ['beach','coast','sea','shore','bay','sand','island','goa','andaman','lakshadweep','kovalam','varkala','gokarna','marina'],
    hill: ['hill','hills','mountain','mountains','peak','valley','ghat','ooty','manali','darjeeling','shimla','munnar','kodaikanal','coorg','nainital','mussoorie'],
    temples: ['temple','mandir','kovil','tirupati','varanasi','kashi','ayodhya','madurai','meenakshi','somnath','dwarka','puri','rameswaram'],
    waterfalls: ['waterfall','falls','jog','athirapally','hogenakkal','dudhsagar','soochipara','meghalaya','nuranang','chitrakote','abbey falls'],
    wildlife: ['wildlife','sanctuary','sanctuaries','national park','tiger','safari','kaziranga','ranthambore','bandhavgarh','gir','periyar','corbett','kanha','pench','bandipur'],
    forts: ['fort','qila','citadel','bastion','agra fort','amer','amber','gwalior','chittorgarh','sinhagad','rajgad','jaigarh','kumbhalgarh','golconda','raigad','red fort'],
    adventure: ['adventure','trek','trekking','hike','hiking','rafting','bungee','paragliding','parasailing','scuba','snorkel','surf','ski','zipline','rappelling'],
    deserts: ['desert','dunes','thar','jaisalmer','bikaner','khuri','sam dunes','rajasthan'],
    lakes: ['lake','dal','pangong','vembanad','loktak','naini','pichola','sambhar','hoskote','bhimtal'],
    boating: ['boating','boat ride','shikara','houseboat','cruise','backwaters','ferry','kayak','canoe'],
    islands: ['island','islands','andaman','nicobar','lakshadweep','elephanta','majuli','diu','chorao']
  };

  const matchesCategory = (plan: TourPlan, category: string) => {
    if (category === 'all') return true;
    const keys = CATEGORY_KEYWORDS[category];
    if (!keys) return true;
    const title = (plan.title || '').toString();
    const dests = Array.isArray((plan as any).destinations) ? (plan as any).destinations.join(' ') : ((plan as any).destinations || '');
    const hay = `${title} ${dests}`.toLowerCase();
    return keys.some(k => hay.includes(k));
  };

  const fetchTourPlans = async () => {
    try {
      setLoading(true);
      let query = supabase
        .from('tour_plans')
        .select(`
          *,
          profiles (name, profile_picture_url)
        `)
        .eq('is_published', true)
        .order('created_at', { ascending: false });

      if (searchTerm) {
        query = query.or(`title.ilike.%${searchTerm}%,destinations.cs.{${searchTerm}}`);
      }
      
      if (tripTypeFilter !== 'all') {
        query = query.eq('trip_type', tripTypeFilter);
      }
      
      if (budgetFilter !== 'all') {
        query = query.eq('budget_range', budgetFilter);
      }

      const { data, error } = await query;

      if (error) {
        console.error('Error fetching tour plans:', error);
        return;
      }

      let filteredData = data || [];

      // Filter by duration
      if (durationFilter !== 'all') {
        filteredData = filteredData.filter(plan => {
          const duration = plan.duration_days || 0;
          switch (durationFilter) {
            case 'short': return duration <= 3;
            case 'medium': return duration >= 4 && duration <= 7;
            case 'long': return duration > 7;
            default: return true;
          }
        });
      }

      // Filter by destination category (client-side heuristic)
      if (categoryFilter !== 'all') {
        filteredData = filteredData.filter(plan => matchesCategory(plan as TourPlan, categoryFilter));
      }

      setTourPlans(filteredData as TourPlan[]);
    } catch (error) {
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCardClick = (tourPlanId: string) => {
    navigate(`/tour-plan/${tourPlanId}`);
  };

  return (
    <AuthProvider>
      <div className="min-h-screen bg-gradient-to-b from-background via-background to-muted/30">
        <Header />
        
        <SEO
          title={t('seoDiscoverTitle')}
          description={t('seoDiscoverDesc')}
          path="/discover"
          schema={{
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: t('home'), item: buildCanonical('/') },
              { '@type': 'ListItem', position: 2, name: t('discover'), item: buildCanonical('/discover') },
            ],
          }}
        />
        <main id="main-content" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {/* Header */}
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-foreground mb-4">{t('discoverHeading')}</h1>
            <p className="text-lg text-muted-foreground">{t('discoverSubheading')}</p>
          </div>

          {/* Search and Filters */}
          <div className="bg-card rounded-lg shadow-sm p-6 mb-8 border">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4">
              <div className="lg:col-span-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                  <Input
                    placeholder={t('searchPlaceholder')}
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>
              
              <Select value={tripTypeFilter} onValueChange={setTripTypeFilter}>
                <SelectTrigger>
                  <SelectValue placeholder={t('tripType')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('allTypes')}</SelectItem>
                  <SelectItem value="Solo">{t('solo')}</SelectItem>
                  <SelectItem value="Couple">{t('couple')}</SelectItem>
                  <SelectItem value="Family">{t('family')}</SelectItem>
                  <SelectItem value="Group">{t('group')}</SelectItem>
                </SelectContent>
              </Select>

              <Select value={budgetFilter} onValueChange={setBudgetFilter}>
                <SelectTrigger>
                  <SelectValue placeholder={t('budget')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('allBudgets')}</SelectItem>
                  <SelectItem value="Budget">{t('budgetLow')}</SelectItem>
                  <SelectItem value="Mid-range">{t('budgetMid')}</SelectItem>
                  <SelectItem value="Luxury">{t('budgetHigh')}</SelectItem>
                </SelectContent>
              </Select>

              <Select value={durationFilter} onValueChange={setDurationFilter}>
                <SelectTrigger>
                  <SelectValue placeholder={t('duration')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('anyDuration')}</SelectItem>
                  <SelectItem value="short">{t('duration1to3')}</SelectItem>
                  <SelectItem value="medium">{t('duration4to7')}</SelectItem>
                  <SelectItem value="long">{t('duration8plus')}</SelectItem>
                </SelectContent>
              </Select>

              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger>
                  <SelectValue placeholder={t('destinationType')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('allDestinations')}</SelectItem>
                  <SelectItem value="beaches">{t('beaches')}</SelectItem>
                  <SelectItem value="hill">{t('hillStations')}</SelectItem>
                  <SelectItem value="temples">{t('temples')}</SelectItem>
                  <SelectItem value="waterfalls">{t('waterfalls')}</SelectItem>
                  <SelectItem value="wildlife">{t('wildlifeSanctuaries')}</SelectItem>
                  <SelectItem value="forts">{t('historicalForts')}</SelectItem>
                  <SelectItem value="adventure">{t('adventureSpots')}</SelectItem>
                  <SelectItem value="deserts">{t('deserts')}</SelectItem>
                  <SelectItem value="lakes">{t('lakes')}</SelectItem>
                  <SelectItem value="boating">{t('boatingSpots')}</SelectItem>
                  <SelectItem value="islands">{t('islands')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Results */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[...Array(6)].map((_, index) => (
                <div key={index} className="bg-white rounded-lg shadow-sm h-80 animate-pulse">
                  <div className="h-48 bg-gray-200 rounded-t-lg"></div>
                  <div className="p-4 space-y-3">
                    <div className="h-4 bg-gray-200 rounded w-3/4"></div>
                    <div className="h-3 bg-gray-200 rounded w-1/2"></div>
                    <div className="h-3 bg-gray-200 rounded w-2/3"></div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <>
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-semibold text-foreground">
                  {t('travelPlansFound').replace('{count}', String(tourPlans.length))}
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {tourPlans.map((plan) => (
                  <TourPlanCard key={plan.id} plan={plan} />
                ))}
              </div>

              {tourPlans.length === 0 && (
                <div className="text-center py-12">
                  <p className="text-muted-foreground text-lg">{t('noPlansFound')}</p>
                  <p className="text-muted-foreground mt-2">{t('tryAdjustFilters')}</p>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </AuthProvider>
  );
};

export default Discover;
