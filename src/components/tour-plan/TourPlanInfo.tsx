
import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Calendar, DollarSign, MapPin, Users, Clock, Globe, AlertTriangle, Thermometer, Package, Phone } from 'lucide-react';
import { Tables } from '@/integrations/supabase/types';

type EmergencyContact = {
  name?: string;
  phone?: string;
  number?: string;
};

interface TourPlanWithFamous extends Tables<'tour_plans'> {
  famous_businesses?: Array<{
    name: string;
    type: string;
    description: string;
    image_url?: string;
    location?: string;
  }>;
}

interface TourPlanInfoProps {
  tourPlan: TourPlanWithFamous;
}

const TourPlanInfo: React.FC<TourPlanInfoProps> = ({ tourPlan }) => {
  // Famous Businesses Map Display
  const famousBusinesses = (tourPlan.famous_businesses || []) as Array<{
    name: string;
    type: string;
    description: string;
    image_url?: string;
    location?: string;
  }>;
  return (
    <div className="space-y-6">
      {/* Quick Info */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Trip Overview</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Calendar className="h-4 w-4 text-gray-500" />
              <span className="text-sm">Duration</span>
            </div>
            <span className="font-medium">{tourPlan.duration_days} days</span>
          </div>
          
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <DollarSign className="h-4 w-4 text-gray-500" />
              <span className="text-sm">Budget</span>
            </div>
            <Badge variant="outline">{tourPlan.budget_range}</Badge>
          </div>
          
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Users className="h-4 w-4 text-gray-500" />
              <span className="text-sm">Trip Type</span>
            </div>
            <span className="font-medium">{tourPlan.trip_type}</span>
          </div>
          
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Globe className="h-4 w-4 text-gray-500" />
              <span className="text-sm">Currency</span>
            </div>
            <span className="font-medium">{tourPlan.currency}</span>
          </div>
        </CardContent>
      </Card>

      {/* Best Time to Visit */}
      {tourPlan.best_time_to_visit && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center space-x-2">
              <Thermometer className="h-5 w-5" />
              <span>Best Time to Visit</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-gray-700">{tourPlan.best_time_to_visit}</p>
          </CardContent>
        </Card>
      )}

      {/* Season Requirements */}
      {tourPlan.season_requirements && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center space-x-2">
              <Clock className="h-5 w-5" />
              <span>Season Requirements</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-gray-700">{tourPlan.season_requirements}</p>
          </CardContent>
        </Card>
      )}

      {/* Visa Requirements */}
      {tourPlan.visa_requirements && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center space-x-2">
              <AlertTriangle className="h-5 w-5" />
              <span>Visa Requirements</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-gray-700">{tourPlan.visa_requirements}</p>
          </CardContent>
        </Card>
      )}

      {/* Packing Checklist */}
      {tourPlan.packing_checklist && tourPlan.packing_checklist.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center space-x-2">
              <Package className="h-5 w-5" />
              <span>Packing Checklist</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {tourPlan.packing_checklist.map((item, index) => (
                <li key={index} className="flex items-center space-x-2">
                  <div className="w-2 h-2 bg-teal-500 rounded-full"></div>
                  <span className="text-sm text-gray-700">{item}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* Language Tips */}
      {tourPlan.language_tips && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Language Tips</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-gray-700">{tourPlan.language_tips}</p>
          </CardContent>
        </Card>
      )}

      {/* Cultural Tips */}
      {tourPlan.cultural_tips && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Cultural Tips</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-gray-700">{tourPlan.cultural_tips}</p>
          </CardContent>
        </Card>
      )}

      {/* Emergency Contacts */}
      {tourPlan.emergency_contacts && Array.isArray(tourPlan.emergency_contacts) && tourPlan.emergency_contacts.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center space-x-2">
              <Phone className="h-5 w-5" />
              <span>Emergency Contacts</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {(tourPlan.emergency_contacts as unknown as EmergencyContact[]).map((contact, index) => (
                <div key={index} className="text-sm">
                  <div className="font-medium">{contact.name || 'Emergency Contact'}</div>
                  <div className="text-gray-600">{contact.phone || contact.number}</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default TourPlanInfo;
