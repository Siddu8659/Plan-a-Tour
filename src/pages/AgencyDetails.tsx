import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Header from '@/components/layout/Header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const PACKAGES: Record<string, any> = {
  'goa': {
    name: 'Goa',
    agency: 'Sunrise Travels',
    duration: '4 Days / 3 Nights',
    price: '₹7,999',
    description: 'Beachside relaxation, water sports and lively nightlife. Includes beach time and city exploration.',
    itinerary: [
      'Day 1: Arrival & beach',
      'Day 2: Water sports & local markets',
      'Day 3: South Goa sightseeing',
      'Day 4: Departure'
    ]
  },
  'jammu-kashmir': {
    name: 'Enchanting Jammu & Kashmir Escape',
    agency: 'Himalayan Getaways',
    duration: '8 Days / 7 Nights',
    price: '₹40,000',
    description: 'A scenic escape through valleys, lakes and high-altitude passes. Includes guided treks and local cuisine experiences.',
    itinerary: [
      'Day 1: Arrival in Srinagar',
      'Day 2: Dal Lake & local markets',
      'Day 3: Gulmarg day trip',
      'Day 4-6: Valley explorations',
      'Day 7: Local culture',
      'Day 8: Departure'
    ]
  },
  'anantagiri-hills': {
    name: 'Anantagiri Hills (Vikarabad, Telangana)',
    agency: 'Hilltop Retreats',
    duration: '2 Days / 1 Night',
    price: '₹5,000',
    description: 'Short hill station getaway with nature walks, viewpoints and peaceful stays.',
    itinerary: [
      'Day 1: Arrival & nature walk',
      'Day 2: Sunrise viewpoint & departure'
    ]
  },
  'tamil-nadu-heritage': {
    name: 'Enchanting Tamil Nadu Heritage & Coastal Journey',
    agency: 'Heritage Trails Co.',
    duration: '7 Days / 6 Nights',
    price: '₹18,500',
    description: 'A mix of temple architecture, coastal towns and heritage accommodations.',
    itinerary: [
      'Day 1: Arrival & city tour',
      'Day 2-4: Temple circuits & heritage sites',
      'Day 5-6: Coastal towns',
      'Day 7: Departure'
    ]
  },
  'bangalore-city': {
    name: 'Vibrant Bangalore City Experience',
    agency: 'Urban Explorer Tours',
    duration: '3 Days / 2 Nights',
    price: '₹18,000',
    description: 'City exploration, cafes, tech hub visits and local nightlife.',
    itinerary: [
      'Day 1: Arrival & local food tour',
      'Day 2: City landmarks & markets',
      'Day 3: Parks & departure'
    ]
  },
  'kerala-backwaters': {
    name: 'Amazing Kerala Backwaters Journey',
    agency: 'Backwater Voyages',
    duration: '4 Days / 3 Nights',
    price: '₹15,000',
    description: 'Relaxing houseboat experience, spice markets and local cuisine.',
    itinerary: [
      'Day 1: Arrival & houseboat check-in',
      'Day 2: Backwater cruise & local market',
      'Day 3: Village visit',
      'Day 4: Departure'
    ]
  }
};

const AgencyDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const pkg = id ? PACKAGES[id] : null;


  return null;
};

export default AgencyDetails;
