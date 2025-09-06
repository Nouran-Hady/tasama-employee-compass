import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.56.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const supabase = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_ANON_KEY') ?? ''
);

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { accessToken, userId } = await req.json();

    if (!accessToken) {
      return new Response(
        JSON.stringify({ error: 'Access token is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('Fetching LinkedIn profile data for user:', userId);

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
      console.error('LinkedIn API error:', {
        profileStatus: profileResponse.status,
        emailStatus: emailResponse.status,
        profileText: await profileResponse.text(),
        emailText: await emailResponse.text()
      });
      
      return new Response(
        JSON.stringify({ error: 'Failed to fetch LinkedIn profile data' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const profileData = await profileResponse.json();
    const emailData = await emailResponse.json();

    console.log('LinkedIn profile data fetched successfully:', {
      profileId: profileData.id,
      hasEmail: emailData.elements?.length > 0
    });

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

    console.log('Enhanced LinkedIn profile constructed:', enhancedProfile);

    return new Response(
      JSON.stringify({ profile: enhancedProfile }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error in linkedin-profile-fetch function:', error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});