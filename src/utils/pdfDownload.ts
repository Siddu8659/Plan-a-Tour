
import { Tables } from '@/integrations/supabase/types';

type TourPlan = Tables<'tour_plans'> & {
  profiles?: Tables<'profiles'>;
  itinerary_days?: Tables<'itinerary_days'>[];
};

export const downloadTourPlanAsPDF = async (tourPlan: TourPlan) => {
  try {
    // Create HTML content for PDF
    const htmlContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>${tourPlan.title}</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 20px; }
            .header { text-align: center; margin-bottom: 30px; }
            .title { font-size: 24px; font-weight: bold; color: #0D9488; }
            .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin: 20px 0; }
            .info-card { border: 1px solid #ddd; padding: 15px; border-radius: 8px; }
            .info-title { font-weight: bold; color: #374151; margin-bottom: 10px; }
            .itinerary { margin-top: 30px; }
            .day { margin-bottom: 25px; padding: 15px; border-left: 4px solid #0D9488; }
            .day-title { font-size: 18px; font-weight: bold; margin-bottom: 10px; }
            .day-content { margin-left: 10px; }
            .section { margin-bottom: 15px; }
            .section-title { font-weight: bold; color: #374151; }
            .destinations { color: #059669; font-weight: bold; }
            .cost { color: #DC2626; font-weight: bold; font-size: 18px; }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="title">${tourPlan.title}</div>
            <p>Created by ${tourPlan.profiles?.name || 'Anonymous'}</p>
            <div class="destinations">📍 ${tourPlan.destinations?.join(' → ') || 'Multiple Destinations'}</div>
          </div>

          <div class="info-grid">
            <div class="info-card">
              <div class="info-title">Trip Details</div>
              <p><strong>Duration:</strong> ${tourPlan.duration_days} days</p>
              <p><strong>Trip Type:</strong> ${tourPlan.trip_type || 'N/A'}</p>
              <p><strong>Budget Range:</strong> ${tourPlan.budget_range || 'N/A'}</p>
              <p class="cost">Estimated Cost: ₹${tourPlan.estimated_cost?.toLocaleString() || 'N/A'}</p>
            </div>

            <div class="info-card">
              <div class="info-title">Travel Information</div>
              <p><strong>Best Time to Visit:</strong> ${tourPlan.best_time_to_visit || 'N/A'}</p>
              <p><strong>Visa Requirements:</strong> ${tourPlan.visa_requirements || 'N/A'}</p>
              <p><strong>Rating:</strong> ⭐ ${tourPlan.rating?.toFixed(1) || 'N/A'}</p>
            </div>
          </div>

          ${tourPlan.description ? `
            <div class="info-card">
              <div class="info-title">Description</div>
              <p>${tourPlan.description}</p>
            </div>
          ` : ''}

          <div class="itinerary">
            <h2>📅 Daily Itinerary</h2>
            ${tourPlan.itinerary_days?.map(day => `
              <div class="day">
                <div class="day-title">Day ${day.day_number}: ${day.title || 'Untitled'}</div>
                <div class="day-content">
                  ${day.places_visited && day.places_visited.length > 0 ? `
                    <div class="section">
                      <span class="section-title">📍 Places to Visit:</span>
                      <p>${day.places_visited.join(', ')}</p>
                    </div>
                  ` : ''}
                  
                  ${day.activities && day.activities.length > 0 ? `
                    <div class="section">
                      <span class="section-title">🎯 Activities:</span>
                      <p>${day.activities.join(', ')}</p>
                    </div>
                  ` : ''}
                  
                  ${day.accommodation_info ? `
                    <div class="section">
                      <span class="section-title">🏨 Accommodation:</span>
                      <p>${day.accommodation_info}</p>
                    </div>
                  ` : ''}
                  
                  ${day.transport_details ? `
                    <div class="section">
                      <span class="section-title">🚗 Transport:</span>
                      <p>${day.transport_details}</p>
                    </div>
                  ` : ''}
                  
                  ${day.food_recommendations ? `
                    <div class="section">
                      <span class="section-title">🍽️ Food Recommendations:</span>
                      <p>${day.food_recommendations}</p>
                    </div>
                  ` : ''}
                  
                  ${day.travel_tips ? `
                    <div class="section">
                      <span class="section-title">💡 Travel Tips:</span>
                      <p>${day.travel_tips}</p>
                    </div>
                  ` : ''}
                  
                  ${day.estimated_cost ? `
                    <div class="section">
                      <span class="section-title">💰 Day Cost:</span>
                      <span class="cost">₹${day.estimated_cost.toLocaleString()}</span>
                    </div>
                  ` : ''}
                </div>
              </div>
            `).join('') || '<p>No detailed itinerary available.</p>'}
          </div>

          ${tourPlan.cultural_tips ? `
            <div class="info-card">
              <div class="info-title">🎭 Cultural Tips</div>
              <p>${tourPlan.cultural_tips}</p>
            </div>
          ` : ''}

          ${tourPlan.language_tips ? `
            <div class="info-card">
              <div class="info-title">🗣️ Language Tips</div>
              <p>${tourPlan.language_tips}</p>
            </div>
          ` : ''}

          ${tourPlan.packing_checklist && tourPlan.packing_checklist.length > 0 ? `
            <div class="info-card">
              <div class="info-title">🎒 Packing Checklist</div>
              <ul>
                ${tourPlan.packing_checklist.map(item => `<li>${item}</li>`).join('')}
              </ul>
            </div>
          ` : ''}

          <div style="margin-top: 40px; text-align: center; color: #6B7280; font-size: 14px;">
            <p>Downloaded from Plan a Tour</p>
            <p>Generated on ${new Date().toLocaleDateString()}</p>
          </div>
        </body>
      </html>
    `;

    // Create blob and download
    const blob = new Blob([htmlContent], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${tourPlan.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_travel_plan.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    // Show success message
    return true;
  } catch (error) {
    console.error('Error downloading PDF:', error);
    return false;
  }
};
