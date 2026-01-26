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
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      {
        global: {
          headers: { Authorization: req.headers.get('Authorization')! },
        },
      }
    )

    // Get the current user
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser()
    
    if (userError || !user) {
      console.error('User authentication failed:', userError)
      return new Response(
        JSON.stringify({ error: 'Authentication required' }),
        { 
          status: 401, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Get the user's current session to access provider tokens
    const { data: { session }, error: sessionError } = await supabaseClient.auth.getSession()
    
    if (sessionError || !session) {
      console.error('Session retrieval failed:', sessionError)
      return new Response(
        JSON.stringify({ error: 'Session not found' }),
        { 
          status: 401, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Check if this was a LinkedIn OAuth session
    if (!session.provider_token && session.provider !== 'linkedin_oidc') {
      console.log('No LinkedIn provider token found')
      return new Response(
        JSON.stringify({ error: 'LinkedIn authentication required' }),
        { 
          status: 400, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    console.log('Fetching LinkedIn profile for user:', user.id)
    
    // Fetch LinkedIn profile data
    const profileData = await fetchLinkedInProfile(session.provider_token!)
    
    if (!profileData) {
      return new Response(
        JSON.stringify({ error: 'Failed to fetch LinkedIn profile' }),
        { 
          status: 500, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Save the profile data to Supabase
    const { error: saveError } = await supabaseClient
      .from('profiles')
      .upsert({
        user_id: user.id,
        linkedin_connected: true,
        linkedin_profile_data: profileData,
        linkedin_url: profileData.publicProfileUrl || `https://www.linkedin.com/in/${profileData.vanityName || profileData.id}`,
        full_name: profileData.localizedFirstName && profileData.localizedLastName 
          ? `${profileData.localizedFirstName} ${profileData.localizedLastName}` 
          : undefined,
        email: profileData.email || undefined,
        job_title: profileData.headline || undefined,
        updated_at: new Date().toISOString(),
      })

    if (saveError) {
      console.error('Failed to save LinkedIn profile:', saveError)
      return new Response(
        JSON.stringify({ error: 'Failed to save profile data' }),
        { 
          status: 500, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    console.log('LinkedIn profile saved successfully for user:', user.id)

    return new Response(
      JSON.stringify({ 
        success: true, 
        profile: profileData,
        message: 'LinkedIn profile connected successfully'
      }),
      { 
        status: 200, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )

  } catch (error) {
    console.error('LinkedIn profile function error:', error)
    return new Response(
      JSON.stringify({ error: 'Internal server error' }),
      { 
        status: 500, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )
  }
})

async function fetchLinkedInProfile(accessToken: string) {
  try {
    console.log('Fetching LinkedIn profile with access token')
    
    // Fetch basic profile information using LinkedIn v2 API
    const profileResponse = await fetch('https://api.linkedin.com/v2/people/~:(id,localizedFirstName,localizedLastName,headline,vanityName,publicProfileUrl)', {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'cache-control': 'no-cache',
        'X-Restli-Protocol-Version': '2.0.0',
      },
    })

    if (!profileResponse.ok) {
      console.error('LinkedIn profile API error:', profileResponse.status, await profileResponse.text())
      return null
    }

    const profileData = await profileResponse.json()
    console.log('LinkedIn profile data fetched:', profileData)
    
    // Fetch email address
    const emailResponse = await fetch('https://api.linkedin.com/v2/emailAddress?q=members&projection=(elements*(handle~))', {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'cache-control': 'no-cache',
        'X-Restli-Protocol-Version': '2.0.0',
      },
    })

    let emailData = null
    if (emailResponse.ok) {
      emailData = await emailResponse.json()
      console.log('LinkedIn email data fetched:', emailData)
    } else {
      console.warn('Failed to fetch LinkedIn email:', emailResponse.status)
    }

    return {
      ...profileData,
      email: emailData?.elements?.[0]?.['handle~']?.emailAddress || null,
      connectedAt: new Date().toISOString(),
    }
  } catch (error) {
    console.error('Error fetching LinkedIn profile:', error)
    return null
  }
}
