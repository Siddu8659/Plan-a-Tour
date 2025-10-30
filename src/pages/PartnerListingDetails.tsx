import React from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import Header from '@/components/layout/Header';
import SEO from '@/components/seo/SEO';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

const parseImages = (raw: any): string[] => {
  if (!raw) return [];
  try {
    if (Array.isArray(raw)) return raw.map((v) => (typeof v === 'string' ? v : v?.url)).filter(Boolean);
    if (typeof raw === 'string') {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr.map((v) => (typeof v === 'string' ? v : v?.url)).filter(Boolean);
    }
  } catch {}
  return [];
};

const PartnerListingDetails: React.FC = () => {
  const { listingId } = useParams<{ listingId: string }>();
  const location = useLocation();
  const { user } = useAuth();

  const [loading, setLoading] = React.useState(true);
  const [err, setErr] = React.useState<string | null>(null);
  const [listing, setListing] = React.useState<any>(null);
  const [partner, setPartner] = React.useState<any>(null);

  const [bookingSubmitting, setBookingSubmitting] = React.useState(false);
  const [bookingSuccess, setBookingSuccess] = React.useState<string | null>(null);
  const [bookingError, setBookingError] = React.useState<string | null>(null);
  const [bookingDetails, setBookingDetails] = React.useState({
    name: '',
    email: '',
    phone: '',
    travelers: 1,
    start_date: '',
    notes: '',
  });

  const [myBookings, setMyBookings] = React.useState<any[]>([]);
  const [loadingBookings, setLoadingBookings] = React.useState(false);

  const [showBookingForm, setShowBookingForm] = React.useState(false);
  const bookRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const { data: l, error } = await supabase
          .from('listings')
          .select('*')
          .eq('id', listingId)
          .maybeSingle();
        if (error) throw error;
        if (!l) { setErr('Listing not found'); return; }
        setListing(l);
        const { data: prof, error: perr } = await supabase
          .from('profiles')
          .select('id, name, profile_picture_url')
          .eq('id', l.partner_id)
          .maybeSingle();
        if (perr) throw perr;
        setPartner(prof);
      } catch (e: any) {
        setErr(e?.message || 'Failed to load listing');
      } finally {
        setLoading(false);
      }
    })();
  }, [listingId]);

  // Auto-open booking form when linked with #book
  React.useEffect(() => {
    if (location.hash === '#book') {
      setShowBookingForm(true);
      setTimeout(() => {
        bookRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    }
  }, [location.hash]);

  // Load current user's bookings for this listing's partner (customer view)
  React.useEffect(() => {
    (async () => {
      if (!user) return;
      if (!listing?.partner_id) return;
      setLoadingBookings(true);
      try {
        const { data, error } = await supabase
          .from('bookings')
          .select('*')
          .eq('partner_id', listing.partner_id)
          .eq('customer_id', user.id)
          .order('booking_date', { ascending: false });
        if (error) throw error;
        setMyBookings(data || []);
      } catch (e: any) {
        // ignore silently for now
      } finally {
        setLoadingBookings(false);
      }
    })();
  }, [user, listing?.partner_id]);

  const submitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookingError(null);
    setBookingSuccess(null);
    if (!user) { setBookingError('Please sign in to book.'); return; }
    if (!listing) { setBookingError('Package not loaded.'); return; }
    setBookingSubmitting(true);
    try {
      const payload = {
        partner_id: listing.partner_id,
        customer_id: user.id,
        details: {
          listing_id: listing.id,
          listing_title: listing.title,
          name: bookingDetails.name,
          email: bookingDetails.email,
          phone: bookingDetails.phone,
          travelers: Number(bookingDetails.travelers) || 1,
          start_date: bookingDetails.start_date || null,
          notes: bookingDetails.notes || null,
          currency: listing.currency,
          price: listing.price,
          duration_hours: listing.duration_hours,
          location: listing.location,
        },
      } as any;
      const { data, error } = await supabase.from('bookings').insert(payload).select('*').single();
      if (error) throw error;
      setBookingSuccess('Booking submitted! We will notify the partner.');
      setMyBookings((prev) => [data, ...prev]);
      setBookingDetails((d) => ({ ...d, notes: '' }));
    } catch (e: any) {
      setBookingError(e?.message || 'Failed to submit booking');
    } finally {
      setBookingSubmitting(false);
    }
  };

  const imgs = parseImages(listing?.images);

  return (
    <div className="min-h-screen bg-white">
      <SEO
        title={listing?.title || 'Listing'}
        description={listing?.description || 'Partner package details'}
        path={`/partners/${listingId}`}
      />
      <Header />
      <main id="main-content" className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="mb-4">
          <Link to="/partners" className="text-sm text-teal-700 hover:underline">← Back to packages</Link>
        </div>
        {loading && <div role="status" className="py-10">Loading…</div>}
        {err && <div role="alert" className="text-red-600">{err}</div>}
        {!loading && !err && listing && (
          <article className="space-y-6">
            <h1 className="text-3xl font-bold">{listing.title}</h1>
            {partner && (
              <div className="flex items-center gap-2 text-sm text-gray-600">
                {partner.profile_picture_url ? (
                  <img src={partner.profile_picture_url} alt={partner.name || 'Partner'} className="w-8 h-8 rounded-full object-cover" loading="lazy" decoding="async" width={32} height={32} />
                ) : (
                  <span className="w-8 h-8 rounded-full bg-gray-200 inline-flex items-center justify-center">🏷️</span>
                )}
                <span>{partner.name || 'Partner'}</span>
              </div>
            )}
            {imgs.length > 0 && (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {imgs.map((src, i) => (
                  <img key={i} src={src} alt="Package" className="w-full h-44 object-cover rounded" loading="lazy" decoding="async" />
                ))}
              </div>
            )}
            {listing.description && <p className="text-gray-700 whitespace-pre-line">{listing.description}</p>}

            <div className="flex gap-4 items-center">
              {listing.price != null && (
                <div className="text-xl font-semibold text-teal-700">{listing.currency || 'USD'} {Number(listing.price).toLocaleString()}</div>
              )}
              <span className="text-sm px-2 py-1 rounded-full border capitalize">{listing.availability_status}</span>
            </div>

            {listing.location && <div className="text-gray-600">📍 {listing.location}</div>}
            <div className="text-gray-600 text-sm">
              {listing.duration_hours ? `${listing.duration_hours} hours` : ''}
              {listing.max_capacity ? ` • Up to ${listing.max_capacity} people` : ''}
            </div>

            <div className="flex flex-wrap gap-3">
              <Link to={`/chat/${listing.partner_id}?from=partners&return=${encodeURIComponent(location.pathname + location.search)}`} className="inline-flex items-center px-4 py-2 rounded-md bg-gray-100 text-gray-800 hover:bg-gray-200">Contact Partner</Link>
              <button
                type="button"
                className="inline-flex items-center px-4 py-2 rounded-md bg-teal-600 text-white hover:bg-teal-700"
                onClick={() => {
                  setShowBookingForm(true);
                  setTimeout(() => {
                    bookRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    const first = bookRef.current?.querySelector('input');
                    (first as HTMLInputElement | null)?.focus?.();
                  }, 50);
                }}
                aria-expanded={showBookingForm}
                aria-controls="book"
              >
                Book Package
              </button>
            </div>

            {showBookingForm && (
              <section id="book" ref={bookRef} aria-label="Book package" className="mt-4 border rounded-md p-4">
                <h2 className="text-xl font-semibold mb-3">Enter your details</h2>
                {!user && (
                  <div className="mb-3 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded p-2">
                    Please sign in to book this package.
                  </div>
                )}
                {bookingSuccess && <div className="mb-3 text-green-700 bg-green-50 border border-green-200 rounded p-2">{bookingSuccess}</div>}
                {bookingError && <div className="mb-3 text-red-700 bg-red-50 border border-red-200 rounded p-2">{bookingError}</div>}
                <form onSubmit={submitBooking} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm text-gray-600 mb-1">Full name</label>
                    <input className="w-full border rounded-md p-2" value={bookingDetails.name} onChange={(e) => setBookingDetails({ ...bookingDetails, name: e.target.value })} required disabled={!user} />
                  </div>
                  <div>
                    <label className="block text-sm text-gray-600 mb-1">Email</label>
                    <input type="email" className="w-full border rounded-md p-2" value={bookingDetails.email} onChange={(e) => setBookingDetails({ ...bookingDetails, email: e.target.value })} required disabled={!user} />
                  </div>
                  <div>
                    <label className="block text-sm text-gray-600 mb-1">Phone</label>
                    <input className="w-full border rounded-md p-2" value={bookingDetails.phone} onChange={(e) => setBookingDetails({ ...bookingDetails, phone: e.target.value })} disabled={!user} />
                  </div>
                  <div>
                    <label className="block text-sm text-gray-600 mb-1">Travelers</label>
                    <input type="number" min={1} className="w-full border rounded-md p-2" value={bookingDetails.travelers} onChange={(e) => setBookingDetails({ ...bookingDetails, travelers: Number(e.target.value) })} required disabled={!user} />
                  </div>
                  <div>
                    <label className="block text-sm text-gray-600 mb-1">Start date</label>
                    <input type="date" className="w-full border rounded-md p-2" value={bookingDetails.start_date} onChange={(e) => setBookingDetails({ ...bookingDetails, start_date: e.target.value })} disabled={!user} />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm text-gray-600 mb-1">Notes</label>
                    <textarea className="w-full border rounded-md p-2" rows={4} value={bookingDetails.notes} onChange={(e) => setBookingDetails({ ...bookingDetails, notes: e.target.value })} disabled={!user} />
                  </div>
                  <div className="md:col-span-2 flex items-center gap-3">
                    <button type="submit" disabled={!user || bookingSubmitting} className="px-4 py-2 rounded-md bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-60">
                      {bookingSubmitting ? 'Submitting…' : 'Submit booking'}
                    </button>
                    <button type="button" onClick={() => setShowBookingForm(false)} className="px-4 py-2 rounded-md border">Cancel</button>
                  </div>
                </form>
              </section>
            )}

            {user && (
              <section aria-label="Your bookings" className="mt-6">
                <h2 className="text-xl font-semibold mb-2">Your bookings for this partner</h2>
                {loadingBookings ? (
                  <div>Loading bookings…</div>
                ) : myBookings.length === 0 ? (
                  <div className="text-sm text-gray-600">No bookings yet.</div>
                ) : (
                  <div className="overflow-auto border rounded-md">
                    <table className="min-w-full text-sm">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="text-left p-2">Booking date</th>
                          <th className="text-left p-2">Status</th>
                          <th className="text-left p-2">Package</th>
                          <th className="text-left p-2">Travelers</th>
                        </tr>
                      </thead>
                      <tbody>
                        {myBookings.map((b) => (
                          <tr key={b.id} className="border-t">
                            <td className="p-2">{new Date(b.booking_date || b.created_at).toLocaleString()}</td>
                            <td className="p-2 capitalize">{b.status}</td>
                            <td className="p-2">{b.details?.listing_title || b.details?.listing_id}</td>
                            <td className="p-2">{b.details?.travelers || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}
          </article>
        )}
      </main>
    </div>
  );
};

export default PartnerListingDetails;
