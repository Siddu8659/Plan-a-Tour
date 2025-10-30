import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    const url = new URL(req.url)
    const pathParts = url.pathname.split('/')
    const tourId = pathParts[2] // /tour-id/action
    const action = pathParts[3] // like, share, view, rate

    if (!tourId) {
      return new Response(
        JSON.stringify({ error: 'Tour ID is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Get auth user
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Authorization required' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const { data: { user }, error: authError } = await supabaseClient.auth.getUser(
      authHeader.replace('Bearer ', '')
    )

    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: 'Invalid authorization' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (req.method === 'POST') {
      switch (action) {
        case 'like': {
          // Toggle like - if exists, delete it; if not, create it
          const { data: existingLike } = await supabaseClient
            .from('tour_plan_likes')
            .select('id')
            .eq('tour_plan_id', tourId)
            .eq('user_id', user.id)
            .maybeSingle()

          if (existingLike) {
            await supabaseClient
              .from('tour_plan_likes')
              .delete()
              .eq('id', existingLike.id)
            
            return new Response(
              JSON.stringify({ success: true, action: 'unliked' }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
          } else {
            await supabaseClient
              .from('tour_plan_likes')
              .insert([{ tour_plan_id: tourId, user_id: user.id }])
            
            return new Response(
              JSON.stringify({ success: true, action: 'liked' }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
          }
        }

        case 'share': {
          const { platform } = await req.json()
          await supabaseClient
            .from('tour_plan_shares')
            .insert([{ 
              tour_plan_id: tourId, 
              user_id: user.id,
              platform: platform || 'unknown'
            }])
          
          return new Response(
            JSON.stringify({ success: true }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        case 'view': {
          // Idempotent unique view per user-plan
          await supabaseClient
            .from('tour_plan_views')
            .upsert({ tour_plan_id: tourId, user_id: user.id }, { onConflict: 'tour_plan_id,user_id' })
          
          return new Response(
            JSON.stringify({ success: true }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        case 'rate': {
          const { rating } = await req.json()
          
          if (!rating || rating < 1 || rating > 5) {
            return new Response(
              JSON.stringify({ error: 'Rating must be between 1 and 5' }),
              { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
          }

          // Upsert rating
          await supabaseClient
            .from('tour_plan_ratings')
            .upsert([{ 
              tour_plan_id: tourId, 
              user_id: user.id,
              rating: parseInt(rating)
            }], { onConflict: 'tour_plan_id,user_id' })
          
          return new Response(
            JSON.stringify({ success: true }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        default:
          return new Response(
            JSON.stringify({ error: 'Invalid action' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
      }
    }

    if (req.method === 'GET' && action === 'metrics') {
      // Fetch all metrics for the tour
      const { data: tourPlan } = await supabaseClient
        .from('tour_plans')
        .select('likes_count, shares_count, views_count, rating')
        .eq('id', tourId)
        .single()

      if (!tourPlan) {
        return new Response(
          JSON.stringify({ error: 'Tour plan not found' }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      return new Response(
        JSON.stringify({
          likes: tourPlan.likes_count || 0,
          shares: tourPlan.shares_count || 0,
          views: tourPlan.views_count || 0,
          avg_rating: Math.round((tourPlan.rating || 0) * 10) / 10 // Round to 1 decimal place
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    return new Response(
      JSON.stringify({ error: 'Method not allowed' }),
      { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error) {
    console.error('Error:', error)
    return new Response(
      JSON.stringify({ error: 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})