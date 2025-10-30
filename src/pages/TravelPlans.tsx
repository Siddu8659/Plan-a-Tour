
import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from '@/hooks/useAuth';
import Header from '@/components/layout/Header';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Plus, Edit, Trash2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Tables } from '@/integrations/supabase/types';
import { useNavigate } from 'react-router-dom';
import { useToast } from '@/hooks/use-toast';
import TourPlanCard from '@/components/tour-plan/TourPlanCard';
// Agencies removed
import SEO from '@/components/seo/SEO';
import { buildCanonical } from '@/lib/seo';

type TourPlan = Tables<'tour_plans'>;

const TravelPlansContent = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [tourPlans, setTourPlans] = useState<TourPlan[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) {
      fetchUserTourPlans();
    }
  }, [user]);

  const fetchUserTourPlans = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('tour_plans')
        .select('*')
        .eq('user_id', user?.id)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching tour plans:', error);
        return;
      }

      setTourPlans(data || []);
    } catch (error) {
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (planId: string) => {
    if (!confirm('Are you sure you want to delete this travel plan?')) {
      return;
    }

    try {
      const { error } = await supabase
        .from('tour_plans')
        .delete()
        .eq('id', planId);

      if (error) {
        toast({
          title: "Error",
          description: "Failed to delete travel plan",
          variant: "destructive",
        });
        return;
      }

      toast({
        title: "Success",
        description: "Travel plan deleted successfully",
      });

      fetchUserTourPlans();
    } catch (error) {
      console.error('Error deleting plan:', error);
      toast({
        title: "Error",
        description: "Failed to delete travel plan",
        variant: "destructive",
      });
    }
  };

  const togglePublished = async (planId: string, currentStatus: boolean) => {
    try {
      const { error } = await supabase
        .from('tour_plans')
        .update({ is_published: !currentStatus })
        .eq('id', planId);

      if (error) {
        toast({
          title: "Error",
          description: "Failed to update plan status",
          variant: "destructive",
        });
        return;
      }

      toast({
        title: "Success",
        description: `Plan ${!currentStatus ? 'published' : 'unpublished'} successfully`,
      });

      fetchUserTourPlans();
    } catch (error) {
      console.error('Error updating plan:', error);
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Header />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-900 mb-4" data-i18n="pleaseSignIn">Please sign in to view your travel plans</h1>
            <Button onClick={() => navigate('/auth')} data-i18n="signIn">Sign In</Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />
      
      <SEO
        title="My travel plans"
        description="View, edit, and publish your saved travel itineraries. Manage custom trips and share with communities."
        path="/plans"
        schema={{
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: buildCanonical('/') },
            { '@type': 'ListItem', position: 2, name: 'My Plans', item: buildCanonical('/plans') },
          ],
        }}
      />
      <main id="main-content" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900" data-i18n="myPlans">My Travel Plans</h1>
            <p className="text-gray-600 mt-2" data-i18n="myPlans">Manage and edit your travel itineraries</p>
          </div>
          <Button 
            onClick={() => navigate('/create-plan')}
            className="bg-gradient-to-r from-teal-600 to-orange-500 hover:from-teal-700 hover:to-orange-600"
          >
            <Plus className="h-4 w-4 mr-2" />
            <span data-i18n="createPlan">Create New Plan</span>
          </Button>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[...Array(3)].map((_, index) => (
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
        ) : tourPlans.length > 0 ? (
          <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {tourPlans.map((plan) => (
              <div key={plan.id} className="relative">
                <TourPlanCard 
                  plan={plan} 
                  showAuthor={false}
                  showStats={true}
                />
                
                {/* Action buttons overlay */}
                <div className="absolute top-3 right-3 flex flex-col space-y-2">
                  <Badge className={plan.is_published ? "bg-green-500" : "bg-gray-500"}>
                    {plan.is_published ? 'Published' : 'Draft'}
                  </Badge>
                </div>
                
                {/* Bottom action bar */}
                <div className="absolute bottom-4 left-4 right-4 flex space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      navigate(`/edit-plan/${plan.id}`);
                    }}
                    className="bg-white/90 backdrop-blur-sm"
                  >
                    <Edit className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      togglePublished(plan.id, plan.is_published || false);
                    }}
                    className="bg-white/90 backdrop-blur-sm flex-1"
                  >
                    {plan.is_published ? 'Unpublish' : 'Publish'}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(plan.id);
                    }}
                    className="text-red-600 hover:text-red-700 bg-white/90 backdrop-blur-sm"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
          {/* Travel Packages */}
          <section className="mt-12">
            <h2 className="text-2xl font-bold mb-4 text-gray-900">Travel Packages</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {/* Agencies UI removed */}
            </div>
          </section>
          </>
        ) : (
          <div className="text-center py-12">
            <div className="max-w-md mx-auto">
              <h3 className="text-lg font-semibold text-gray-900 mb-2" data-i18n="noContactsYet">No travel plans yet</h3>
              <p className="text-gray-600 mb-6" data-i18n="createYourFirstPlan">Create your first travel plan and start sharing your adventures!</p>
              <Button 
                onClick={() => navigate('/create-plan')}
                className="bg-gradient-to-r from-teal-600 to-orange-500 hover:from-teal-700 hover:to-orange-600"
              >
                <Plus className="h-4 w-4 mr-2" />
                <span data-i18n="createYourFirstPlan">Create Your First Plan</span>
              </Button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

const TravelPlans = () => {
  return (
    <AuthProvider>
      <TravelPlansContent />
    </AuthProvider>
  );
};

export default TravelPlans;
