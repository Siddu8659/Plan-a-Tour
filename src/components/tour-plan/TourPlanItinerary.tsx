
import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { MapPin, Camera, Utensils, Car, Bed, DollarSign } from 'lucide-react';
import { Tables } from '@/integrations/supabase/types';

interface TourPlanItineraryProps {
  itineraryDays: Tables<'itinerary_days'>[];
}

const TourPlanItinerary: React.FC<TourPlanItineraryProps> = ({ itineraryDays }) => {
  if (!itineraryDays || itineraryDays.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Day-by-Day Itinerary</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-gray-500">No detailed itinerary available for this tour plan.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Day-by-Day Itinerary</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {itineraryDays.map((day, index) => (
          <div key={day.id} className="relative">
            {/* Timeline line */}
            {index < itineraryDays.length - 1 && (
              <div className="absolute left-6 top-12 w-px h-full bg-gray-200"></div>
            )}
            
            <div className="flex space-x-4">
              {/* Day number circle */}
              <div className="flex-shrink-0 w-12 h-12 bg-gradient-to-r from-teal-600 to-orange-500 rounded-full flex items-center justify-center">
                <span className="text-white font-bold">{day.day_number}</span>
              </div>
              
              {/* Day content */}
              <div className="flex-1 min-w-0">
                <div className="bg-gray-50 rounded-lg p-4">
                  {day.title && (
                    <h3 className="text-lg font-semibold text-gray-900 mb-3">{day.title}</h3>
                  )}
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Places to visit */}
                    {day.places_visited && day.places_visited.length > 0 && (
                      <div>
                        <div className="flex items-center space-x-2 mb-2">
                          <MapPin className="h-4 w-4 text-teal-600" />
                          <span className="font-medium text-gray-900">Places to Visit</span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {day.places_visited.map((place, idx) => (
                            <Badge key={idx} variant="secondary">{place}</Badge>
                          ))}
                        </div>
                      </div>
                    )}
                    
                    {/* Activities */}
                    {day.activities && day.activities.length > 0 && (
                      <div>
                        <div className="flex items-center space-x-2 mb-2">
                          <Camera className="h-4 w-4 text-orange-600" />
                          <span className="font-medium text-gray-900">Activities</span>
                        </div>
                        <ul className="text-sm text-gray-600 space-y-1">
                          {day.activities.map((activity, idx) => (
                            <li key={idx}>• {activity}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    
                    {/* Accommodation */}
                    {day.accommodation_info && (
                      <div>
                        <div className="flex items-center space-x-2 mb-2">
                          <Bed className="h-4 w-4 text-purple-600" />
                          <span className="font-medium text-gray-900">Accommodation</span>
                        </div>
                        <p className="text-sm text-gray-600">{day.accommodation_info}</p>
                      </div>
                    )}
                    
                    {/* Food recommendations */}
                    {day.food_recommendations && (
                      <div>
                        <div className="flex items-center space-x-2 mb-2">
                          <Utensils className="h-4 w-4 text-green-600" />
                          <span className="font-medium text-gray-900">Food & Dining</span>
                        </div>
                        <p className="text-sm text-gray-600">{day.food_recommendations}</p>
                      </div>
                    )}
                    
                    {/* Transport */}
                    {day.transport_details && (
                      <div>
                        <div className="flex items-center space-x-2 mb-2">
                          <Car className="h-4 w-4 text-blue-600" />
                          <span className="font-medium text-gray-900">Transportation</span>
                        </div>
                        <p className="text-sm text-gray-600">{day.transport_details}</p>
                      </div>
                    )}
                    
                    {/* Estimated cost */}
                    {day.estimated_cost && (
                      <div>
                        <div className="flex items-center space-x-2 mb-2">
                          <DollarSign className="h-4 w-4 text-teal-600" />
                          <span className="font-medium text-gray-900">Estimated Cost</span>
                        </div>
                        <p className="text-sm font-semibold text-teal-600">₹{day.estimated_cost.toLocaleString()}</p>
                      </div>
                    )}
                  </div>
                  
                  {/* Travel tips */}
                  {day.travel_tips && (
                    <div className="mt-4 p-3 bg-blue-50 rounded-lg">
                      <h4 className="font-medium text-blue-900 mb-1">💡 Travel Tips</h4>
                      <p className="text-sm text-blue-800">{day.travel_tips}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
};

export default TourPlanItinerary;
