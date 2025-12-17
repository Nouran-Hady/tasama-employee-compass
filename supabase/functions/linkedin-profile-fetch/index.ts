import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.56.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Authentication check - require valid JWT
    const authHeader = req.headers.get('authorization');
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Authentication required' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Verify user JWT
    const { data: { user }, error: authError } = await supabase.auth.getUser(
      authHeader.replace('Bearer ', '')
    );

    if (authError || !user) {
      console.error('LinkedIn Profile Fetch: Authentication failed:', authError?.message);
      return new Response(
        JSON.stringify({ error: 'Invalid or expired token' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('LinkedIn Profile Fetch: Authenticated user:', user.id);

    // Parse request body
    let body: { accessToken?: string };
    try {
      body = await req.json();
    } catch {
      return new Response(
        JSON.stringify({ error: 'Invalid JSON payload' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { accessToken } = body;

    if (!accessToken || typeof accessToken !== 'string') {
      return new Response(
        JSON.stringify({ error: 'LinkedIn access token is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Validate access token format (basic check)
    if (accessToken.length < 10 || accessToken.length > 2000) {
      return new Response(
        JSON.stringify({ error: 'Invalid access token format' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('LinkedIn Profile Fetch: Fetching profile data for user:', user.id);

    const headers = {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    };

    // Fetch basic profile data
    const profileResponse = await fetch(
      'https://api.linkedin.com/v2/me?projection=(id,localizedFirstName,localizedLastName,localizedHeadline,vanityName,profilePicture(displayImage~:playableStreams))',
      { headers }
    );

    // Fetch email address
    const emailResponse = await fetch(
      'https://api.linkedin.com/v2/emailAddress?q=members&projection=(elements*(handle~))',
      { headers }
    );

    if (!profileResponse.ok || !emailResponse.ok) {
      console.error('LinkedIn Profile Fetch: LinkedIn API error:', {
        profileStatus: profileResponse.status,
        emailStatus: emailResponse.status
      });
      
      return new Response(
        JSON.stringify({ error: 'Failed to fetch LinkedIn profile. Please try again.' }),
        { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const profileData = await profileResponse.json();
    const emailData = await emailResponse.json();

    console.log('LinkedIn Profile Fetch: Data fetched successfully for user:', user.id);

    // Extract profile picture URL
    let profilePictureUrl = null;
    if (profileData.profilePicture?.displayImage?.elements?.length > 0) {
      const elements = profileData.profilePicture.displayImage.elements;
      // Get the largest available image
      const largestImage = elements[elements.length - 1];
      profilePictureUrl = largestImage.identifiers?.[0]?.identifier;
    }

    // Extract email
    const email = emailData.elements?.[0]?.['handle~']?.emailAddress;

    const enhancedProfile = {
      linkedin_id: profileData.id,
      first_name: profileData.localizedFirstName,
      last_name: profileData.localizedLastName,
      email: email,
      full_name: `${profileData.localizedFirstName || ''} ${profileData.localizedLastName || ''}`.trim(),
      linkedin_headline: profileData.localizedHeadline,
      linkedin_profile_picture: profilePictureUrl,
      linkedin_profile_url: profileData.vanityName ? `https://linkedin.com/in/${profileData.vanityName}` : null,
      data_sources: ['LinkedIn']
    };

    console.log('LinkedIn Profile Fetch: Profile constructed for user:', user.id);

    return new Response(
      JSON.stringify({ profile: enhancedProfile }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('LinkedIn Profile Fetch: Unexpected error:', error.message);
    return new Response(
      JSON.stringify({ error: 'Failed to fetch LinkedIn profile. Please try again.' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
