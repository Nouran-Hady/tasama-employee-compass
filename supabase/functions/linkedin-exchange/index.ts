import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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
    const { code, redirect_uri } = await req.json();
    
    if (!code) {
      throw new Error('Authorization code is required');
    }

    console.log('LinkedIn exchange started with code:', code.substring(0, 10) + '...');

    // Get LinkedIn credentials from environment
    const clientId = Deno.env.get('LINKEDIN_CLIENT_ID');
    const clientSecret = Deno.env.get('LINKEDIN_CLIENT_SECRET');
    
    if (!clientId || !clientSecret) {
      throw new Error('LinkedIn credentials not configured');
    }

    // Exchange code for access token
    const tokenResponse = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri,
        client_id: clientId,
        client_secret: clientSecret,
      }),
    });

    if (!tokenResponse.ok) {
      const errorText = await tokenResponse.text();
      console.error('Token exchange failed:', errorText);
      throw new Error(`LinkedIn token exchange failed: ${tokenResponse.status}`);
    }

    const tokenData = await tokenResponse.json();
    const accessToken = tokenData.access_token;

    if (!accessToken) {
      throw new Error('No access token received from LinkedIn');
    }

    console.log('Access token received, fetching profile...');

    // Fetch LinkedIn profile
    const profileResponse = await fetch('https://api.linkedin.com/v2/people/~:(id,firstName,lastName,headline,summary,industryName,positions)', {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'cache-control': 'no-cache',
        'X-Restli-Protocol-Version': '2.0.0',
      },
    });

    if (!profileResponse.ok) {
      throw new Error(`LinkedIn profile fetch failed: ${profileResponse.status}`);
    }

    const profileData = await profileResponse.json();

    // Fetch email
    const emailResponse = await fetch('https://api.linkedin.com/v2/emailAddress?q=members&projection=(elements*(handle~))', {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'cache-control': 'no-cache',
        'X-Restli-Protocol-Version': '2.0.0',
      },
    });

    let emailData = null;
    if (emailResponse.ok) {
      emailData = await emailResponse.json();
    }

    const linkedInProfile = {
      ...profileData,
      email: emailData?.elements?.[0]?.['handle~']?.emailAddress || null,
      connectedAt: new Date().toISOString(),
    };

    // Get user from authorization header
    const authHeader = req.headers.get('authorization');
    if (!authHeader) {
      throw new Error('Authorization header required');
    }

    // Create Supabase client with service role for user identification
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Verify the client token and get user
    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: userError } = await supabase.auth.getUser(token);

    if (userError || !user) {
      console.error('User verification failed:', userError);
      throw new Error('Invalid user session');
    }

    console.log('User verified:', user.id);

    // Save LinkedIn profile to database
    const { error: profileError } = await supabase
      .from('profiles')
      .upsert({
        user_id: user.id,
        linkedin_connected: true,
        linkedin_profile_data: linkedInProfile,
        linkedin_url: `https://www.linkedin.com/in/${profileData.id}`,
        updated_at: new Date().toISOString(),
      });

    if (profileError) {
      console.error('Profile save failed:', profileError);
      throw new Error('Failed to save LinkedIn profile');
    }

    console.log('LinkedIn profile saved successfully for user:', user.id);

    return new Response(
      JSON.stringify({ 
        success: true, 
        profile: linkedInProfile,
        message: 'LinkedIn profile connected successfully'
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200
      }
    );

  } catch (error) {
    console.error('LinkedIn exchange error:', error);
    
    return new Response(
      JSON.stringify({ 
        success: false,
        error: error.message || 'LinkedIn exchange failed'
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400
      }
    );
  }
});
