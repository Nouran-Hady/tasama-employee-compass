import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const LINKEDIN_CLIENT_ID = Deno.env.get('LINKEDIN_CLIENT_ID')!;
const LINKEDIN_CLIENT_SECRET = Deno.env.get('LINKEDIN_CLIENT_SECRET')!;
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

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
    if (req.method !== 'POST') {
      return new Response('Method Not Allowed', { 
        status: 405,
        headers: corsHeaders 
      });
    }

    const body = await req.json();
    const { code, redirect_uri } = body;
    
    // The client MUST include their Supabase session access token in Authorization header:
    const authHeader = req.headers.get('authorization') || '';
    if (!code || !redirect_uri || !authHeader.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ 
        error: 'Missing code, redirect_uri or Authorization header' 
      }), { 
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }
    const clientAccessToken = authHeader.split(' ')[1];

    console.log('Starting LinkedIn token exchange for code:', code.substring(0, 10) + '...');

    // 1) Exchange code <-> LinkedIn access token
    const params = new URLSearchParams();
    params.append('grant_type', 'authorization_code');
    params.append('code', code);
    params.append('redirect_uri', redirect_uri);
    params.append('client_id', LINKEDIN_CLIENT_ID);
    params.append('client_secret', LINKEDIN_CLIENT_SECRET);

    const tokenRes = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });

    if (!tokenRes.ok) {
      const txt = await tokenRes.text();
      console.error('LinkedIn token exchange failed:', tokenRes.status, txt);
      return new Response(JSON.stringify({ 
        error: 'LinkedIn token exchange failed', 
        detail: txt 
      }), { 
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }
    
    const tokenJson = await tokenRes.json();
    const linkedInAccessToken = tokenJson.access_token;
    if (!linkedInAccessToken) {
      return new Response(JSON.stringify({ 
        error: 'No LinkedIn access token returned' 
      }), { 
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    console.log('Successfully obtained LinkedIn access token');

    // 2) Fetch LinkedIn profile (server-side)
    const profileRes = await fetch('https://api.linkedin.com/v2/me?projection=(id,localizedFirstName,localizedLastName,vanityName,headline)', {
      headers: { Authorization: `Bearer ${linkedInAccessToken}` }
    });
    
    if (!profileRes.ok) {
      const txt = await profileRes.text();
      console.error('LinkedIn /me failed:', profileRes.status, txt);
      return new Response(JSON.stringify({ 
        error: 'LinkedIn profile fetch failed', 
        detail: txt 
      }), { 
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }
    
    const profile = await profileRes.json();
    console.log('Successfully fetched LinkedIn profile for user:', profile.id);

    // 3) Fetch email (optional)
    let email = null;
    try {
      const emailRes = await fetch('https://api.linkedin.com/v2/emailAddress?q=members&projection=(elements*(handle~))', {
        headers: { Authorization: `Bearer ${linkedInAccessToken}` }
      });
      if (emailRes.ok) {
        const emailJson = await emailRes.json();
        email = emailJson?.elements?.[0]?.['handle~']?.emailAddress ?? null;
        console.log('Successfully fetched LinkedIn email');
      } else {
        console.warn('LinkedIn email fetch non-OK', emailRes.status, await emailRes.text());
      }
    } catch (e) {
      console.warn('LinkedIn email fetch error', e);
    }

    // 4) Determine Supabase user by validating clientAccessToken with Supabase Auth
    const userRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${clientAccessToken}`,
        'apikey': SUPABASE_SERVICE_ROLE_KEY
      },
    });

    if (!userRes.ok) {
      const txt = await userRes.text();
      console.error('Supabase auth user fetch failed:', userRes.status, txt);
      return new Response(JSON.stringify({ 
        error: 'Invalid or expired Supabase session token' 
      }), { 
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const supabaseUser = await userRes.json();
    const user_id = supabaseUser?.id;
    if (!user_id) {
      return new Response(JSON.stringify({ 
        error: 'Unable to determine supabase user id' 
      }), { 
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    console.log('Successfully validated Supabase user:', user_id);

    // 5) Upsert into profiles using service role key
    const profileUpsert = {
      user_id,
      full_name: `${profile.localizedFirstName ?? ''} ${profile.localizedLastName ?? ''}`.trim(),
      email,
      job_title: profile.headline ?? null,
      linkedin_url: profile.vanityName ? `https://www.linkedin.com/in/${profile.vanityName}` : null,
      linkedin_connected: true,
      linkedin_profile_data: profile,
      updated_at: new Date().toISOString(),
      data_sources: ['LinkedIn']
    };

    const upsertRes = await fetch(`${SUPABASE_URL}/rest/v1/profiles`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': SUPABASE_SERVICE_ROLE_KEY,
        'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        'Prefer': 'resolution=merge-duplicates'
      },
      body: JSON.stringify(profileUpsert),
    });

    const upsertText = await upsertRes.text();
    if (!upsertRes.ok) {
      console.error('Profiles upsert failed:', upsertRes.status, upsertText);
      return new Response(JSON.stringify({ 
        error: 'Failed to upsert profile', 
        detail: upsertText 
      }), { 
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    console.log('Successfully upserted profile to database');

    // 6) Return profile to client
    return new Response(JSON.stringify({ 
      ok: true, 
      profile, 
      email, 
      upsert: upsertText 
    }), { 
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });

  } catch (err) {
    console.error('linkedin-exchange error', err);
    return new Response(JSON.stringify({ 
      error: 'Internal server error', 
      detail: String(err) 
    }), { 
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
});