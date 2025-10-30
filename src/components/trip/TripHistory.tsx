import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Polyline, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import { supabase } from '@/integrations/supabase/client';

// Fix default icon for leaflet markers
// (repeat for this file)
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

const MAPTILER_API_KEY = 'jjdAFSUNvpAIJM3jYebC';

const COLORS = [
  'teal', 'orange', 'blue', 'purple', 'red', 'green', 'magenta', 'gold', 'brown', 'navy',
];

const TripHistory: React.FC = () => {
  const [trips, setTrips] = useState<any[]>([]);
  const [selectedTrip, setSelectedTrip] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchTrips = async () => {
      setLoading(true);
      setError(null);
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData?.user) {
        setError('Not logged in.');
        setLoading(false);
        return;
      }
      const { data, error } = await supabase
        .from('trips')
        .select('*')
        .eq('user_id', userData.user.id)
        .order('start_time', { ascending: false });
      if (!error && data) {
        setTrips(data);
      } else {
        setError('Failed to fetch trips.');
      }
      setLoading(false);
    };
    fetchTrips();
  }, []);

  return (
    <div className="max-w-3xl mx-auto my-8 p-6 bg-white rounded shadow">
      <h2 className="text-xl font-bold mb-4">Trip History</h2>
      {error && <div className="text-red-600 mb-2">{error}</div>}
      {loading ? (
        <div>Loading...</div>
      ) : trips.length === 0 ? (
        <div>No trips found.</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {trips.map((trip, i) => (
            <div key={trip.trip_id} className="bg-white rounded-lg shadow-lg p-4 flex flex-col gap-3 border border-teal-100">
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono text-gray-400">Trip #{trips.length - i}</span>
                <span className="ml-auto text-xs text-gray-400">{trip.start_time ? new Date(trip.start_time).toLocaleString() : ''} - {trip.end_time ? new Date(trip.end_time).toLocaleString() : ''}</span>
              </div>
              <div className="text-base font-semibold text-teal-700 flex items-center gap-2">
                <span>{trip.origin_address || 'Unknown origin'}</span>
                <span className="text-lg">→</span>
                <span>{trip.destination_address || 'Unknown destination'}</span>
              </div>
              <div className="flex flex-wrap gap-2 text-xs text-gray-600">
                <span className="bg-teal-50 px-2 py-1 rounded">Mode: <span className="font-semibold text-teal-800">{trip.mode}</span></span>
                <span className="bg-orange-50 px-2 py-1 rounded">Companions: <span className="font-semibold text-orange-800">{trip.companions_count}</span></span>
                <span className="bg-blue-50 px-2 py-1 rounded">Purpose: <span className="font-semibold text-blue-800">{trip.purpose}</span></span>
                <span className="bg-purple-50 px-2 py-1 rounded">Frequency: <span className="font-semibold text-purple-800">{trip.frequency}</span></span>
                <span className="bg-green-50 px-2 py-1 rounded">Cost: <span className="font-semibold text-green-800">₹{trip.cost}</span></span>
                <span className="bg-pink-50 px-2 py-1 rounded">Distance: <span className="font-semibold text-pink-800">{trip.distance_km ? trip.distance_km.toFixed(2) : '-'} km</span></span>
              </div>
              <div className="rounded overflow-hidden border border-teal-100">
                <MapContainer
                  center={trip.origin_lat && trip.origin_long ? [trip.origin_lat, trip.origin_long] : [0,0]}
                  zoom={14}
                  scrollWheelZoom={true}
                  style={{ height: '220px', width: '100%' }}
                >
                  <TileLayer
                    attribution='&copy; <a href="https://www.maptiler.com/copyright/">MapTiler</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url={`https://api.maptiler.com/maps/streets/{z}/{x}/{y}.png?key=${MAPTILER_API_KEY}`}
                  />
                  {/* Origin marker */}
                  {trip.origin_lat && trip.origin_long && (
                    <Marker position={[trip.origin_lat, trip.origin_long]}>
                      <Popup>Origin<br/>{trip.origin_address}</Popup>
                    </Marker>
                  )}
                  {/* Destination marker */}
                  {trip.destination_lat && trip.destination_long && (
                    <Marker position={[trip.destination_lat, trip.destination_long]}>
                      <Popup>Destination<br/>{trip.destination_address}</Popup>
                    </Marker>
                  )}
                  {/* Path polyline */}
                  {trip.path && trip.path.length > 1 && (
                    <Polyline positions={trip.path.map((p: any) => [p.lat, p.long])} color={COLORS[trip.trip_id ? trip.trip_id.length % COLORS.length : 0] || 'teal'} weight={5} />
                  )}
                  {/* Path points as colored markers */}
                  {trip.path && trip.path.length > 0 && trip.path.map((p: any, idx: number) => (
                    <Marker key={idx} position={[p.lat, p.long]}>
                      <Popup>
                        {p.address || ''}<br/>
                        <span className="text-xs">{p.timestamp ? new Date(p.timestamp).toLocaleString() : ''}</span>
                      </Popup>
                    </Marker>
                  ))}
                </MapContainer>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default TripHistory;
