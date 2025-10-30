import React, { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';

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

const TripTracker: React.FC = () => {
  const [origin, setOrigin] = useState<{ lat: number; long: number } | null>(null);
  const [startTime, setStartTime] = useState<Date | null>(null);
  const [destination, setDestination] = useState<{ lat: number; long: number } | null>(null);
  const [endTime, setEndTime] = useState<Date | null>(null);
  const [distance, setDistance] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState({
    mode: '',
    purpose: '',
    companions: 0,
    frequency: '',
    cost: ''
  });
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleStartTrip = () => {
    setError(null);
    if (!navigator.geolocation) {
      setError('Geolocation not supported.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOrigin({ lat: pos.coords.latitude, long: pos.coords.longitude });
        setStartTime(new Date());
        setDestination(null);
        setEndTime(null);
        setDistance(null);
        setFormOpen(false);
        setSuccess(false);
      },
      () => setError('Failed to get current location.')
    );
  };

  const handleEndTrip = () => {
    setError(null);
    if (!navigator.geolocation) {
      setError('Geolocation not supported.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setDestination({ lat: pos.coords.latitude, long: pos.coords.longitude });
        setEndTime(new Date());
        if (origin) {
          const d = haversine(origin.lat, origin.long, pos.coords.latitude, pos.coords.longitude);
          setDistance(d);
        }
        setFormOpen(true);
      },
      () => setError('Failed to get current location.')
    );
  };

  const handleFormChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(false);
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData?.user) {
      setError('Not logged in.');
      setSaving(false);
      return;
    }
    const userId = userData.user.id;
    try {
      const { error } = await supabase.from('trips').insert([
        {
          user_id: userId,
          origin_lat: origin?.lat,
          origin_long: origin?.long,
          start_time: startTime?.toISOString(),
          destination_lat: destination?.lat,
          destination_long: destination?.long,
          end_time: endTime?.toISOString(),
          mode: form.mode,
          distance,
          purpose: form.purpose,
          companions: Number(form.companions),
          frequency: form.frequency,
          cost: Number(form.cost)
        }
      ]);
      if (error) throw error;
      setSuccess(true);
      setFormOpen(false);
      setOrigin(null);
      setStartTime(null);
      setDestination(null);
      setEndTime(null);
      setDistance(null);
      setForm({ mode: '', purpose: '', companions: 0, frequency: '', cost: '' });
    } catch (e: any) {
      setError(e.message || 'Failed to save trip.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-md mx-auto my-8 p-6 bg-white rounded shadow">
      <h2 className="text-xl font-bold mb-4">Trip Tracker</h2>
      {error && <div className="text-red-600 mb-2">{error}</div>}
      {success && <div className="text-green-600 mb-2">Trip saved successfully!</div>}
      <div className="flex gap-4 mb-4">
        <Button onClick={handleStartTrip} disabled={!!origin && !destination}>Start Trip</Button>
        <Button onClick={handleEndTrip} disabled={!origin || !!destination}>End Trip</Button>
      </div>
      <div className="mb-2 text-sm text-gray-700">
        {origin && <div>Start: {origin.lat.toFixed(5)}, {origin.long.toFixed(5)} ({startTime?.toLocaleString()})</div>}
        {destination && <div>End: {destination.lat.toFixed(5)}, {destination.long.toFixed(5)} ({endTime?.toLocaleString()})</div>}
        {distance && <div>Distance: {distance.toFixed(2)} km</div>}
      </div>
      {formOpen && (
        <form onSubmit={handleSubmit} className="space-y-3 mt-4">
          <div>
            <label className="block text-sm font-medium">Mode</label>
            <input name="mode" value={form.mode} onChange={handleFormChange} className="w-full border rounded px-2 py-1" required />
          </div>
          <div>
            <label className="block text-sm font-medium">Purpose</label>
            <input name="purpose" value={form.purpose} onChange={handleFormChange} className="w-full border rounded px-2 py-1" required />
          </div>
          <div>
            <label className="block text-sm font-medium">Companions</label>
            <input name="companions" type="number" min="0" value={form.companions} onChange={handleFormChange} className="w-full border rounded px-2 py-1" required />
          </div>
          <div>
            <label className="block text-sm font-medium">Frequency</label>
            <input name="frequency" value={form.frequency} onChange={handleFormChange} className="w-full border rounded px-2 py-1" required />
          </div>
          <div>
            <label className="block text-sm font-medium">Cost (₹)</label>
            <input name="cost" type="number" min="0" value={form.cost} onChange={handleFormChange} className="w-full border rounded px-2 py-1" required />
          </div>
          <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Trip'}</Button>
        </form>
      )}
    </div>
  );
};

export default TripTracker;
