// Helper: Keep map centered on user position
function RecenterMap({ position }: { position: { lat: number; long: number } }) {
  const map = useMap();
  useEffect(() => {
    if (position) {
      map.setView([position.lat, position.long]);
    }
  }, [position, map]);
  return null;
}

import React, { useEffect, useState, useRef } from 'react';
// Helper: Detect shake using DeviceMotion
function useShakeToEndTrip(onShake: () => void, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let lastX = null, lastY = null, lastZ = null, lastTime = 0;
    let shakeThreshold = 15; // Adjust for sensitivity
    function handleMotion(e) {
      const { x, y, z } = e.accelerationIncludingGravity || {};
      if (x === null || y === null || z === null) return;
      const now = Date.now();
      if (lastX !== null && lastY !== null && lastZ !== null) {
        const delta = Math.abs(x - lastX) + Math.abs(y - lastY) + Math.abs(z - lastZ);
        if (delta > shakeThreshold && now - lastTime > 1000) {
          lastTime = now;
          onShake();
        }
      }
      lastX = x; lastY = y; lastZ = z;
    }
    window.addEventListener('devicemotion', handleMotion);
    return () => window.removeEventListener('devicemotion', handleMotion);
  }, [onShake, enabled]);
}
// Simple toast component
function Toast({ message, onClose }: { message: string; onClose: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onClose, 3500);
    return () => clearTimeout(timer);
  }, [onClose]);
  return (
  <div className="fixed bottom-4 left-1/2 w-[90vw] max-w-xs sm:max-w-sm transform -translate-x-1/2 bg-teal-700 text-white px-4 py-2 rounded shadow-lg z-50 animate-fade-in text-center text-base sm:text-sm">
      {message}
    </div>
  );
}

// Helper: Send browser notification
function sendNotification(title: string, body: string) {
  if (window.Notification && Notification.permission === 'granted') {
    new Notification(title, { body });
  }
}
import TripHistory from './TripHistory';
import { MapContainer, TileLayer, Marker, Polyline, Popup, useMap } from 'react-leaflet';
// === CONFIGURABLE API KEYS ===
const GEOAPIFY_API_KEY = '47389242707b4e74a4048f4d43394289';
const MAPTILER_API_KEY = 'jjdAFSUNvpAIJM3jYebC';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

// Fix default icon for leaflet markers
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});
import { supabase } from '@/integrations/supabase/client';

function haversine(lat1: number, lon1: number, lat2: number, lon2: number) {
  const toRad = (x: number) => (x * Math.PI) / 180;
  const R = 6371; // km
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

const TripDashboard: React.FC = () => {
  const [trip, setTrip] = useState<any>(null);
  const [tripNumber, setTripNumber] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [position, setPosition] = useState<{ lat: number; long: number } | null>(null);
  const [watchId, setWatchId] = useState<number | null>(null);
  const [form, setForm] = useState({
    companions_count: '',
    mode: '',
    purpose: '',
    frequency: '',
    cost: ''
  });
  const [distanceTravelled, setDistanceTravelled] = useState<number>(0);
  const [tracking, setTracking] = useState(false);
  const [sensorFallback, setSensorFallback] = useState(false);
  const [fallbackTimer, setFallbackTimer] = useState<NodeJS.Timeout | null>(null);
  const [path, setPath] = useState<Array<{ lat: number; long: number; address?: string; timestamp?: string }>>([]);
  const [address, setAddress] = useState<string>('');
  const [originAddress, setOriginAddress] = useState<string>('');
  const [destinationAddress, setDestinationAddress] = useState<string>('');
  const prevPosition = useRef<{ lat: number; long: number } | null>(null);
  // Helper: Reverse geocode using Geoapify
  async function fetchAddress(lat: number, lon: number) {
    try {
      const url = `https://api.geoapify.com/v1/geocode/reverse?lat=${lat}&lon=${lon}&apiKey=${GEOAPIFY_API_KEY}`;
      const res = await fetch(url);
      const data = await res.json();
      if (data.features && data.features.length > 0) {
        return data.features[0].properties.formatted;
      }
      return '';
    } catch {
      return '';
    }
  }

  // Fetch latest trip (or by ?trip= param)

  useEffect(() => {
    // Request notification permission on mount
    if (window.Notification && Notification.permission !== 'granted') {
      Notification.requestPermission();
    }
    const fetchTrip = async () => {
      setLoading(true);
      setError(null);
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData?.user) {
        setError('Not logged in.');
        setLoading(false);
        return;
      }
      const params = new URLSearchParams(window.location.search);
      const tripId = params.get('trip');
      let tripData = null;
      let allTrips = [];
      // Fetch all trips for this user, ordered by start_time
      const { data: tripsData, error: tripsError } = await supabase
        .from('trips')
        .select('id, start_time')
        .eq('user_id', userData.user.id)
        .order('start_time', { ascending: true });
      if (!tripsError && tripsData) {
        allTrips = tripsData;
      }
      if (tripId) {
        const { data, error } = await supabase.from('trips').select('*').eq('id', tripId).single();
        if (!error && data) tripData = data;
      } else {
        const { data, error } = await supabase
          .from('trips')
          .select('*')
          .eq('user_id', userData.user.id)
          .order('start_time', { ascending: false })
          .limit(1)
          .single();
        if (!error && data) tripData = data;
      }
      if (!tripData) {
        setError('No active trip found.');
        setLoading(false);
        // Nudge user to start a trip
        sendNotification('Ready to start your trip?', 'Tap to begin tracking your journey!');
        return;
      }
      setTrip(tripData);
      setForm({
        companions_count: (tripData.companions_count ?? '').toString(),
        mode: tripData.mode || '',
        purpose: tripData.purpose || '',
        frequency: tripData.frequency || '',
        cost: tripData.cost?.toString() || ''
      });
      // Find trip number (1-based index in allTrips)
      if (allTrips && tripData.id) {
        const idx = allTrips.findIndex((t: any) => t.id === tripData.id);
        setTripNumber(idx >= 0 ? idx + 1 : null);
      } else {
        setTripNumber(null);
      }
      setLoading(false);
    };
    fetchTrip();
    // eslint-disable-next-line
  }, []);

  // Live GPS tracking
  useEffect(() => {
    if (!tracking) return;
    if (!navigator.geolocation) {
      setError('Geolocation not supported.');
      return;
    }
    let gotLocation = false;
    const id = navigator.geolocation.watchPosition(
      async (pos) => {
        gotLocation = true;
        setSensorFallback(false);
        if (fallbackTimer) clearTimeout(fallbackTimer);
        const coords = { lat: pos.coords.latitude, long: pos.coords.longitude };
        // Fetch address for new position
        const addr = await fetchAddress(coords.lat, coords.long);
        setPosition(coords);
        setAddress(addr);
        setPath((prev) => [...prev, { ...coords, address: addr, timestamp: new Date().toISOString() }]);
        if (prevPosition.current) {
          setDistanceTravelled((d) => d + haversine(prevPosition.current!.lat, prevPosition.current!.long, coords.lat, coords.long));
        }
        prevPosition.current = coords;
      },
      () => {
        setError('Failed to get current location.');
        // If location fails, enable sensor fallback after 5s
        if (!sensorFallback) {
          setFallbackTimer(setTimeout(() => setSensorFallback(true), 5000));
        }
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 }
    );
    setWatchId(id);
    // If no location after 5s, enable sensor fallback
    if (!sensorFallback) {
      setFallbackTimer(setTimeout(() => setSensorFallback(true), 5000));
    }
    return () => {
      navigator.geolocation.clearWatch(id);
      setWatchId(null);
      if (fallbackTimer) clearTimeout(fallbackTimer);
    };
  }, [tracking]);

  // DeviceMotion shake-to-end fallback
  useShakeToEndTrip(() => {
    if (sensorFallback && tracking) {
      setTracking(false);
      setError(null);
      showToast('Trip ended by shake (sensor fallback)');
      // Optionally, call handleEndTrip logic here or prompt user to confirm
    }
  }, sensorFallback && tracking);

  // Update trip in Supabase
  const updateTrip = async (fields: any) => {
  if (!trip) return;
  const { error } = await supabase.from('trips').update(fields).eq('trip_id', trip.trip_id);
  if (!error) setTrip({ ...trip, ...fields });
  };

  const handleStartTrip = async () => {
    // Require all form fields before starting
    const missing: string[] = [];
    if (!form.mode) missing.push('Mode');
    if (!form.purpose) missing.push('Purpose');
    if (!form.companions_count) missing.push('Companions');
    if (!form.frequency) missing.push('Frequency');
    if (!form.cost) missing.push('Cost');
    if (missing.length > 0) {
      showToast(`Please fill in: ${missing.join(', ')}`);
      return;
    }
    sendNotification('Trip started', 'Your trip tracking has begun!');
    if (!navigator.geolocation) {
      setError('Geolocation not supported.');
      showToast('Geolocation not supported.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords = { lat: pos.coords.latitude, long: pos.coords.longitude };
        setPosition(coords);
        prevPosition.current = coords;
        setTracking(true);
        // Fetch address for origin
        const addr = await fetchAddress(coords.lat, coords.long);
        setOriginAddress(addr);
        // Insert new trip in Supabase with all form details and start info, including origin_address
        const { data: userData } = await supabase.auth.getUser();
        if (!userData?.user) {
          setError('Not logged in.');
          showToast('Not logged in.');
          return;
        }
        const { data, error } = await supabase.from('trips').insert([
          {
            user_id: userData.user.id,
            origin_lat: coords.lat,
            origin_long: coords.long,
            origin_address: addr,
            start_time: new Date().toISOString(),
            mode: form.mode,
            purpose: form.purpose,
            companions_count: Number(form.companions_count),
            frequency: form.frequency,
            cost: Number(form.cost)
          }
        ]).select('*').single();
        if (error) {
          setError('Failed to create trip: ' + error.message);
          showToast('Failed to create trip: ' + error.message);
          return;
        }
        setTrip(data);
        setTripNumber(null); // will be set by fetchTrip
      },
      () => {
        setError('Failed to get current location.');
        showToast('Failed to get current location.');
      }
    );
  };

  const handleEndTrip = async () => {
    if (!trip) {
      setError('No active trip to end.');
      return;
    }
    sendNotification('Trip ended', 'Your trip has ended. Don\'t forget to review your trip details!');
    if (!navigator.geolocation) {
      setError('Geolocation not supported.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords = { lat: pos.coords.latitude, long: pos.coords.longitude };
        setPosition(coords);
        setTracking(false);
        // Fetch address for destination
        const addr = await fetchAddress(coords.lat, coords.long);
        setDestinationAddress(addr);
        // Update trip in Supabase with end info, including destination_address
        const { error } = await supabase.from('trips').update({
          destination_lat: coords.lat,
          destination_long: coords.long,
          destination_address: addr,
          end_time: new Date().toISOString(),
          distance_km: distanceTravelled,
        }).eq('trip_id', trip.trip_id);
        if (error) {
          setError('Failed to end trip: ' + error.message);
          return;
        }
        // Optionally, refetch trip to update UI
        setTrip({ ...trip, destination_lat: coords.lat, destination_long: coords.long, destination_address: addr, end_time: new Date().toISOString(), distance_km: distanceTravelled });
        // Reset state so user can start a new trip
        setTimeout(() => {
          setTrip(null);
          setForm({ companions_count: '', mode: '', purpose: '', frequency: '', cost: '' });
          setDistanceTravelled(0);
          setPath([]);
          setOriginAddress('');
          setDestinationAddress('');
        }, 500);
      },
      () => setError('Failed to get current location.')
    );
  };

  const handleFormChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Only allow updating details if a trip exists
    if (!trip) {
      showToast('Please start a trip first.');
      return;
    }
    if (trip.end_time) {
      showToast('Trip already ended. Start a new trip to update details.');
      return;
    }
    const { error } = await supabase.from('trips').update({
      companions_count: Number(form.companions_count),
      mode: form.mode,
      purpose: form.purpose,
      frequency: form.frequency,
      cost: Number(form.cost)
    }).eq('trip_id', trip.trip_id);
    if (!error) {
      setTrip({ ...trip, ...form });
      showToast('Trip details updated!');
    } else {
      showToast('Failed to update trip: ' + error.message);
    }
  };

  const [tab, setTab] = useState<'tracker' | 'history'>('tracker');
  const [toast, setToast] = useState<string | null>(null);

  // Helper: Show toast
  function showToast(msg: string) {
    setToast(msg);
  }

  return (
  <div className="max-w-3xl mx-auto my-4 p-2 sm:p-6 bg-white rounded shadow relative min-h-screen sm:min-h-0">
      {toast && <Toast message={toast} onClose={() => setToast(null)} />}
      <div className="flex gap-2 sm:gap-4 mb-4 sm:mb-6 border-b">
        <button
          className={`flex-1 px-3 py-3 sm:px-4 sm:py-2 font-semibold border-b-2 transition-colors duration-150 rounded-t-lg focus:outline-none focus:ring-2 focus:ring-teal-400 ${tab === 'tracker' ? 'border-teal-600 text-teal-700 bg-teal-50' : 'border-transparent text-gray-500 hover:text-teal-600'}`}
          style={{ touchAction: 'manipulation' }}
          onClick={() => setTab('tracker')}
        >
          Trip Tracker
        </button>
        <button
          className={`flex-1 px-3 py-3 sm:px-4 sm:py-2 font-semibold border-b-2 transition-colors duration-150 rounded-t-lg focus:outline-none focus:ring-2 focus:ring-teal-400 ${tab === 'history' ? 'border-teal-600 text-teal-700 bg-teal-50' : 'border-transparent text-gray-500 hover:text-teal-600'}`}
          style={{ touchAction: 'manipulation' }}
          onClick={() => setTab('history')}
        >
          Trip History
        </button>
      </div>
      {tab === 'tracker' && (
        <div>
          <h2 className="text-xl font-bold mb-4">Trip Tracker</h2>
          {error && <div className="text-red-600 mb-2">{error}</div>}
          {loading ? (
            <div>Loading...</div>
          ) : (
            <>
              {/* --- Trip Tracker Section --- */}
              {trip && (
                <div className="mb-4">
                  {tracking && position && (
                    <div className="mb-4 h-56 sm:h-64 w-full rounded overflow-hidden shadow">
                      <MapContainer center={[position.lat, position.long]} zoom={16} scrollWheelZoom={true} style={{ height: '100%', width: '100%' }}>
                        <TileLayer
                          attribution='&copy; <a href="https://www.maptiler.com/copyright/">MapTiler</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                          url={`https://api.maptiler.com/maps/streets/{z}/{x}/{y}.png?key=${MAPTILER_API_KEY}`}
                        />
                        <Marker position={[position.lat, position.long]}>
                          <Popup>{address || 'Fetching address...'}</Popup>
                        </Marker>
                        <RecenterMap position={position} />
                        {path.length > 1 && (
                          <Polyline positions={path.map(p => [p.lat, p.long])} color="teal" />
                        )}
                      </MapContainer>
                    </div>
                  )}
                  <div className="text-sm text-gray-700">Trip Number: <span className="font-mono">{tripNumber ?? '-'}</span></div>
                  <div className="text-sm text-gray-700">Trip ID: <span className="font-mono">{trip.id}</span></div>
                  <div className="text-sm text-gray-700">Origin: {trip.origin_lat ? `${trip.origin_lat.toFixed(5)}, ${trip.origin_long.toFixed(5)}` : '-'}</div>
                  <div className="text-sm text-gray-700">Start Time: {trip.start_time ? new Date(trip.start_time).toLocaleString() : '-'}</div>
                  <div className="text-sm text-gray-700">Destination: {trip.destination_lat ? `${trip.destination_lat.toFixed(5)}, ${trip.destination_long.toFixed(5)}` : '-'}</div>
                  <div className="text-sm text-gray-700">End Time: {trip.end_time ? new Date(trip.end_time).toLocaleString() : '-'}</div>
                  <div className="text-sm text-gray-700">Current Location: {position ? `${position.lat.toFixed(5)}, ${position.long.toFixed(5)}` : '-'}</div>
                  {tracking && <div className="text-xs text-gray-500">Live GPS tracking enabled</div>}
                  <div className="text-sm text-gray-700">Distance Travelled: {distanceTravelled.toFixed(2)} km</div>
                  <div className="text-sm text-gray-700">Total Distance: {trip.distance ? `${trip.distance.toFixed(2)} km` : '-'}</div>
                </div>
              )}
              <div className="flex gap-2 sm:gap-4 mb-4">
                <button
                  className="flex-1 px-3 py-3 sm:px-4 sm:py-2 bg-teal-600 text-white rounded-lg text-lg sm:text-base font-semibold shadow active:scale-95 transition-transform duration-75 focus:outline-none focus:ring-2 focus:ring-teal-400 disabled:opacity-60"
                  onClick={handleStartTrip}
                  disabled={tracking || (trip && !!trip.origin_lat)}
                  style={{ touchAction: 'manipulation' }}
                >
                  Start Trip
                </button>
                <button
                  className="flex-1 px-3 py-3 sm:px-4 sm:py-2 bg-orange-600 text-white rounded-lg text-lg sm:text-base font-semibold shadow active:scale-95 transition-transform duration-75 focus:outline-none focus:ring-2 focus:ring-orange-400 disabled:opacity-60"
                  onClick={sensorFallback ? () => {
                    setTracking(false);
                    setError(null);
                    showToast('Trip ended by sensor fallback.');
                    // Optionally, call handleEndTrip logic here or prompt user to confirm
                  } : handleEndTrip}
                  disabled={!tracking || (trip && !!trip.end_time)}
                  style={{ touchAction: 'manipulation' }}
                >
                  {sensorFallback ? 'End Trip (Sensor Fallback)' : 'End Trip'}
                </button>
              {sensorFallback && tracking && (
                <div className="text-xs text-orange-600 mb-2">Sensor fallback active: Shake your device or tap End Trip to finish while stationary.</div>
              )}
                <button
                  className="px-3 py-3 sm:px-4 sm:py-2 bg-gray-300 text-gray-800 rounded-lg text-lg sm:text-base font-semibold shadow active:scale-95 transition-transform duration-75 focus:outline-none focus:ring-2 focus:ring-gray-400"
                  onClick={() => {
                    setTrip(null);
                    setForm({ companions_count: '', mode: '', purpose: '', frequency: '', cost: '' });
                    setDistanceTravelled(0);
                    setPath([]);
                    setOriginAddress('');
                    setDestinationAddress('');
                    setTracking(false);
                  }}
                  type="button"
                >
                  Reset
                </button>
              </div>
              <form onSubmit={handleFormSubmit} className="space-y-4 mt-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Mode</label>
                  <select name="mode" value={form.mode} onChange={handleFormChange} className="w-full border rounded-lg px-3 py-3 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-400" required>
                    <option value="">Select mode</option>
                    <option value="walk">Walk</option>
                    <option value="cycle">Cycle</option>
                    <option value="car">Car</option>
                    <option value="bus">Bus</option>
                    <option value="train">Train</option>
                    <option value="metro">Metro</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Purpose</label>
                  <input name="purpose" value={form.purpose} onChange={handleFormChange} className="w-full border rounded-lg px-3 py-3 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-400" required autoComplete="off" inputMode="text" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Companions</label>
                  <input name="companions_count" type="number" min="0" value={form.companions_count} onChange={handleFormChange} className="w-full border rounded-lg px-3 py-3 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-400" required autoComplete="off" inputMode="numeric" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Frequency</label>
                  <input name="frequency" value={form.frequency} onChange={handleFormChange} className="w-full border rounded-lg px-3 py-3 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-400" required autoComplete="off" inputMode="text" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Cost (₹)</label>
                  <input name="cost" type="number" min="0" value={form.cost} onChange={handleFormChange} className="w-full border rounded-lg px-3 py-3 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-400" required autoComplete="off" inputMode="numeric" />
                </div>
                <button type="submit" className="w-full px-4 py-3 sm:py-2 bg-blue-600 text-white rounded-lg text-lg sm:text-base font-semibold shadow active:scale-95 transition-transform duration-75 focus:outline-none focus:ring-2 focus:ring-blue-400">Update Trip Details</button>
              </form>
            </>
          )}
        </div>
      )}
      {tab === 'history' && (
        <div>
          <h2 className="text-xl font-bold mb-4">Trip History</h2>
          <TripHistory />
        </div>
      )}
    </div>
  );
};

export default TripDashboard;
