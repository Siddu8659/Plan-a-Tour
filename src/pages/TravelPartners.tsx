import React from 'react';
import Header from '@/components/layout/Header';
import SEO from '@/components/seo/SEO';
import { supabase } from '@/integrations/supabase/client';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { Filter } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useI18n } from '@/i18n';

type PartnerProfile = {
  id: string;
  name: string | null;
  profile_picture_url: string | null;
};

type Listing = {
  id: string;
  partner_id: string;
  title: string;
  description: string | null;
  listing_type: 'package' | 'room' | 'menu_item' | 'vehicle';
  price: number | null;
  currency: string | null;
  availability_status: 'available' | 'unavailable' | 'limited' | string;
  images: any;
  features: any;
  location: string | null;
  max_capacity: number | null;
  duration_hours: number | null;
  created_at: string;
  partnerProfile?: PartnerProfile | null;
};

const currencySymbol = (code?: string | null) => {
  switch ((code || 'USD').toUpperCase()) {
    case 'INR':
      return '₹';
    case 'EUR':
      return '€';
    case 'GBP':
      return '£';
    case 'USD':
    default:
      return '$';
  }
};

const coerceImages = (raw: any): string[] => {
  if (!raw) return [];
  try {
    if (Array.isArray(raw)) {
      return raw.map((v) => (typeof v === 'string' ? v : v?.url)).filter(Boolean);
    }
    if (typeof raw === 'string') {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr.map((v) => (typeof v === 'string' ? v : v?.url)).filter(Boolean);
    }
  } catch {}
  return [];
};

const coerceFeatures = (raw: any): string[] => {
  if (!raw) return [];
  try {
    if (Array.isArray(raw)) return raw.map((v) => (typeof v === 'string' ? v : String(v))).filter(Boolean);
    if (typeof raw === 'string') {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr.map((v) => (typeof v === 'string' ? v : String(v))).filter(Boolean);
    }
  } catch {}
  return [];
};

const PAGE_SIZE = 12;

const TravelPartners: React.FC = () => {
  // Filters persisted in URL
  const [searchParams, setSearchParams] = useSearchParams();
  const [partnerType, setPartnerType] = React.useState<'all' | 'agency' | 'hotel' | 'restaurant' | 'rental'>(
    (searchParams.get('type') as any) || 'all'
  );
  const [priceMin, setPriceMin] = React.useState<string>(searchParams.get('pmin') || '');
  const [priceMax, setPriceMax] = React.useState<string>(searchParams.get('pmax') || '');
  const [durationMin, setDurationMin] = React.useState<string>(searchParams.get('dmin') || '');
  const [durationMax, setDurationMax] = React.useState<string>(searchParams.get('dmax') || '');
  const [locationTerm, setLocationTerm] = React.useState<string>(searchParams.get('loc') || '');
  const [sortBy, setSortBy] = React.useState<'newest' | 'price_low' | 'price_high'>(
    (searchParams.get('sort') as any) || 'newest'
  );
  const [showFilters, setShowFilters] = React.useState(false);

  // Sync URL when filters change
  React.useEffect(() => {
    const next = new URLSearchParams();
    if (partnerType && partnerType !== 'all') next.set('type', partnerType);
    if (priceMin) next.set('pmin', priceMin);
    if (priceMax) next.set('pmax', priceMax);
    if (durationMin) next.set('dmin', durationMin);
    if (durationMax) next.set('dmax', durationMax);
    if (locationTerm) next.set('loc', locationTerm);
    if (sortBy && sortBy !== 'newest') next.set('sort', sortBy);
    setSearchParams(next);
  }, [partnerType, priceMin, priceMax, durationMin, durationMax, locationTerm, sortBy]);

  // Fetch approved partner user IDs once
  const { data: approvedIds, isLoading: loadingApproved, isError: errApproved, error: approvedError } = useQuery({
    queryKey: ['partners', 'approved', 'user_ids', { partnerType }],
    queryFn: async () => {
      let q = supabase
        .from('partners')
        .select('user_id, type')
        .eq('status', 'approved');
      if (partnerType !== 'all') q = q.eq('type', partnerType);
      const { data, error } = await q;
      if (error) throw error;
      return (data || []).map((p: any) => p.user_id).filter(Boolean) as string[];
    },
    staleTime: 5 * 60_000,
  });

  // Infinite listings query with join to profiles
  const {
    data: pages,
    isLoading,
    isError,
    error,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
  queryKey: ['listings', 'packages', 'approved-only', { approvedIds, partnerType, priceMin, priceMax, durationMin, durationMax, locationTerm, sortBy }],
    enabled: !!approvedIds && approvedIds.length > 0,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const page = typeof pageParam === 'number' ? pageParam : 0;
      const from = page * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      let query = supabase
        .from('listings')
        .select('id, partner_id, title, description, listing_type, price, currency, availability_status, images, features, location, max_capacity, duration_hours, created_at', { count: 'exact' })
        .eq('listing_type', 'package')
        .eq('availability_status', 'available')
        .in('partner_id', approvedIds as string[]);

      // Apply filters server-side where possible
      if (priceMin) query = query.gte('price', Number(priceMin));
      if (priceMax) query = query.lte('price', Number(priceMax));
      if (durationMin) query = query.gte('duration_hours', Number(durationMin));
      if (durationMax) query = query.lte('duration_hours', Number(durationMax));
      if (locationTerm) query = query.ilike('location', `%${locationTerm}%`);

      // Sorting
      if (sortBy === 'newest') {
        query = query.order('created_at', { ascending: false });
      } else if (sortBy === 'price_low') {
        query = query.order('price', { ascending: true, nullsFirst: false }).order('created_at', { ascending: false });
      } else if (sortBy === 'price_high') {
        query = query.order('price', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false });
      }

      const { data: raw, error, count } = await query.range(from, to);
      if (error) throw error;
      const baseItems = (raw || []) as Listing[];
      // Fetch partner profiles for displayed listings
      const partnerIds = Array.from(new Set(baseItems.map((l) => l.partner_id))).filter(Boolean) as string[];
      let profileMap: Record<string, PartnerProfile> = {};
      if (partnerIds.length) {
        const { data: profs, error: profErr } = await supabase
          .from('profiles')
          .select('id, name, profile_picture_url')
          .in('id', partnerIds);
        if (profErr) throw profErr;
        profileMap = Object.fromEntries((profs || []).map((p: any) => [p.id as string, {
          id: p.id as string,
          name: (p.name as string) ?? null,
          profile_picture_url: (p.profile_picture_url as string) ?? null,
        }]));
      }
      const items = baseItems.map((l) => ({ ...l, partnerProfile: profileMap[l.partner_id] || null }));
      return { items, count: count ?? undefined, page } as { items: Listing[]; count?: number; page: number };
    },
    getNextPageParam: (lastPage: { items: Listing[]; count?: number; page: number }, allPages: { items: Listing[] }[]) => {
      if (!lastPage || lastPage.items.length < PAGE_SIZE) return undefined;
      return lastPage.page + 1;
    },
  });

  const flat: Listing[] = React.useMemo(() => (pages?.pages || []).flatMap((p: any) => p.items as Listing[]), [pages]);
  const pageCount = React.useMemo(() => ((pages as any)?.pages?.length ?? 0) as number, [pages]);
  const showSkeleton = loadingApproved || (isLoading && pageCount === 0);
  const { t } = useI18n();

  return (
    <div className="min-h-screen bg-background">
      <SEO
  title={t('travelPartners')}
  description={t('partnersExploreDescription')}
        path="/partners"
        schema={{
          '@context': 'https://schema.org',
          '@type': 'OfferCatalog',
          name: 'Travel Partner Packages',
          itemListElement: (flat || []).map((l, i) => ({
            '@type': 'Offer',
            position: i + 1,
            itemOffered: {
              '@type': 'Product',
              name: l.title,
              description: l.description || undefined,
              areaServed: l.location || undefined,
            },
            priceCurrency: l.currency || 'USD',
            price: l.price ?? undefined,
            availability: l.availability_status === 'available' ? 'https://schema.org/InStock' : 'https://schema.org/LimitedAvailability',
          })),
        }}
      />
      <Header />
      <main id="main-content" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-foreground">{t('travelPartnerPackages')}</h1>
          <p className="text-muted-foreground mt-2">{t('partnersIntro')}</p>
        </div>

        {/* Tips banner */}
        <Alert className="mb-4">
          <AlertTitle>{t('tips')}</AlertTitle>
          <AlertDescription>
            <ul className="list-disc pl-5 mt-1 space-y-1">
              <li>{t('tipsUseFilters')}</li>
              <li>{t('tipsClickTitle')}</li>
              <li>{t('tipsLoadMore')}</li>
            </ul>
          </AlertDescription>
        </Alert>

        {/* Filters toggle */}
        <div className="mb-4 flex items-center justify-between">
          <Button variant="outline" onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters} aria-controls="filters-panel">
            <Filter className="h-4 w-4 mr-2" />
            Filters
          </Button>
        </div>

        {/* Filters Panel */}
        {showFilters && (
          <section id="filters-panel" aria-label="Filters" className="mb-6">
            <Card>
              <CardContent className="pt-6">
                <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                  <div>
                    <Label className="mb-1 block text-sm text-muted-foreground">{t('partnerType')}</Label>
                    <Select value={partnerType} onValueChange={(v) => setPartnerType(v as any)}>
                      <SelectTrigger aria-label={t('partnerType')}>
                        <SelectValue placeholder={t('all')} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">{t('all')}</SelectItem>
                        <SelectItem value="agency">{t('agency')}</SelectItem>
                        <SelectItem value="hotel">{t('hotel')}</SelectItem>
                        <SelectItem value="restaurant">{t('restaurant')}</SelectItem>
                        <SelectItem value="rental">{t('rental')}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="mb-1 block text-sm text-muted-foreground">{t('minPrice')}</Label>
                    <Input type="number" value={priceMin} onChange={(e) => setPriceMin(e.target.value)} placeholder="0" />
                  </div>
                  <div>
                    <Label className="mb-1 block text-sm text-muted-foreground">{t('maxPrice')}</Label>
                    <Input type="number" value={priceMax} onChange={(e) => setPriceMax(e.target.value)} placeholder="5000" />
                  </div>
                  <div>
                    <Label className="mb-1 block text-sm text-muted-foreground">{t('minDurationHours')}</Label>
                    <Input type="number" value={durationMin} onChange={(e) => setDurationMin(e.target.value)} placeholder="1" />
                  </div>
                  <div>
                    <Label className="mb-1 block text-sm text-muted-foreground">{t('maxDurationHours')}</Label>
                    <Input type="number" value={durationMax} onChange={(e) => setDurationMax(e.target.value)} placeholder="48" />
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-1 md:grid-cols-5 gap-4">
                  <div className="md:col-span-2">
                    <Label className="mb-1 block text-sm text-muted-foreground">{t('location')}</Label>
                    <Input type="text" value={locationTerm} onChange={(e) => setLocationTerm(e.target.value)} placeholder={t('locationPlaceholder')} />
                  </div>
                  <div>
                    <Label className="mb-1 block text-sm text-muted-foreground">{t('sortBy')}</Label>
                    <Select value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
                      <SelectTrigger aria-label={t('sortBy')}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="newest">{t('newest')}</SelectItem>
                        <SelectItem value="price_low">{t('priceLowToHigh')}</SelectItem>
                        <SelectItem value="price_high">{t('priceHighToLow')}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardContent>
            </Card>
          </section>
        )}

        {showSkeleton && (
          <div role="status" aria-live="polite" className="py-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {Array.from({ length: 6 }).map((_, i) => (
                <Card key={i}>
                  <div className="w-full aspect-[16/9] overflow-hidden">
                    <Skeleton className="h-full w-full" />
                  </div>
                  <CardContent className="space-y-2">
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="h-3 w-1/2" />
                    <Skeleton className="h-3 w-3/4" />
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}
        {(errApproved || isError) && (
          <Alert variant="destructive" className="my-6">
            <AlertTitle>{t('failedToLoadPackages')}</AlertTitle>
            <AlertDescription>
              {(approvedError as any)?.message || (error as any)?.message || t('unknownError')}
            </AlertDescription>
          </Alert>
        )}

        {!isLoading && !isError && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {flat && flat.length === 0 && (
              <div className="col-span-full text-muted-foreground">{t('noPartnerPackages')}</div>
            )}
            {flat?.map((l) => {
              const images = coerceImages(l.images);
              const cover = images[0];
              const features = coerceFeatures(l.features).slice(0, 4);
              return (
                <Card key={l.id} className="relative overflow-hidden focus-within:ring-2 focus-within:ring-primary">
                  {/* Make whole card clickable */}
                  <Link to={`/partners/${l.id}`} className="absolute inset-0 z-[1]" aria-label={`View details for ${l.title}`} />
                  <div className="w-full aspect-[16/9] overflow-hidden bg-muted">
                    {cover ? (
                      <img
                        src={cover}
                        alt={l.title}
                        className="h-full w-full object-cover"
                        loading="lazy"
                        decoding="async"
                        width={640}
                        height={220}
                      />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center text-muted-foreground">No Image</div>
                    )}
                  </div>
                  <CardContent className="space-y-2">
                    <div className="flex items-center justify-between gap-4">
                      <h2 className="relative z-[2] text-lg font-semibold text-foreground line-clamp-2 hover:underline">{l.title}</h2>
                      <Badge
                        className={
                          l.availability_status === 'available'
                            ? 'bg-green-100 text-green-700 border-transparent'
                            : 'bg-yellow-100 text-yellow-700 border-transparent'
                        }
                      >
                        {l.availability_status}
                      </Badge>
                    </div>
                    {l.partnerProfile && (
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        {l.partnerProfile.profile_picture_url ? (
                          <img
                            src={l.partnerProfile.profile_picture_url}
                            alt={l.partnerProfile.name || 'Partner'}
                            className="w-6 h-6 rounded-full object-cover"
                            loading="lazy"
                            decoding="async"
                            width={24}
                            height={24}
                          />
                        ) : (
                          <span className="w-6 h-6 rounded-full bg-muted inline-flex items-center justify-center text-xs">🏷️</span>
                        )}
                        <span className="truncate max-w-[12rem]">{l.partnerProfile.name || 'Partner'}</span>
                      </div>
                    )}
                    {l.description && (
                      <p className="text-sm text-muted-foreground line-clamp-3">{l.description}</p>
                    )}
                    {features.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {features.map((f, i) => (
                          <span key={i} className="text-[11px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                            {f}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="flex items-center justify-between mt-2">
                      <div className="text-primary font-semibold">
                        {l.price != null ? (
                          <>
                            {currencySymbol(l.currency)}
                            {Number(l.price).toLocaleString()} {l.currency?.toUpperCase()}
                          </>
                        ) : (
                          <span className="text-muted-foreground">Contact for price</span>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {l.duration_hours
                          ? `${l.duration_hours}h`
                          : l.max_capacity
                          ? `Up to ${l.max_capacity} people`
                          : l.location || ''}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {/* Load more */}
        {flat && flat.length > 0 && (
          <div className="flex justify-center mt-8">
            <Button
              variant="outline"
              onClick={() => fetchNextPage()}
              disabled={!hasNextPage || isFetchingNextPage}
            >
              {isFetchingNextPage ? t('loading') : hasNextPage ? t('loadMore') : t('noMorePackages')}
            </Button>
          </div>
        )}
      </main>
    </div>
  );
};

export default TravelPartners;
