import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Input validation
const LINKEDIN_URL_REGEX = /^https?:\/\/(www\.)?linkedin\.com\/in\/[\w\-]{3,100}\/?$/;
const MAX_URL_LENGTH = 200;

interface RequestBody {
  linkedinUrl: string;
}

interface ScrapingDogResponse {
  name?: string;
  headline?: string;
  location?: string;
  about?: string;
  experience?: any[];
  education?: any[];
  skills?: string[];
  [key: string]: any;
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Authentication check
    const authHeader = req.headers.get('authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ 
        success: false, 
        error: 'Authentication required' 
      }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    
    const { data: { user }, error: authError } = await supabase.auth.getUser(
      authHeader.replace('Bearer ', '')
    );
    
    if (authError || !user) {
      console.error('LinkedIn Scraper: Authentication failed:', authError?.message);
      return new Response(JSON.stringify({ 
        success: false, 
        error: 'Invalid or expired token' 
      }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log('LinkedIn Scraper: Authenticated user:', user.id);

    const scrapingDogApiKey = Deno.env.get('SCRAPINGDOG_API_KEY');
    const openAIApiKey = Deno.env.get('OPENAI_API_KEY');

    if (!scrapingDogApiKey) {
      console.error('LinkedIn Scraper: SCRAPINGDOG_API_KEY not configured');
      return new Response(JSON.stringify({ 
        success: false, 
        error: 'Service configuration error' 
      }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!openAIApiKey) {
      console.error('LinkedIn Scraper: OPENAI_API_KEY not configured');
      return new Response(JSON.stringify({ 
        success: false, 
        error: 'Service configuration error' 
      }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Parse and validate request body
    let body: RequestBody;
    try {
      body = await req.json();
    } catch {
      return new Response(JSON.stringify({ 
        success: false, 
        error: 'Invalid JSON payload' 
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { linkedinUrl } = body;

    // Validate LinkedIn URL
    if (!linkedinUrl || typeof linkedinUrl !== 'string') {
      return new Response(JSON.stringify({ 
        success: false, 
        error: 'LinkedIn URL is required' 
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (linkedinUrl.length > MAX_URL_LENGTH) {
      return new Response(JSON.stringify({ 
        success: false, 
        error: 'LinkedIn URL is too long' 
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Normalize URL for validation
    const normalizedUrl = linkedinUrl.trim().toLowerCase();
    if (!LINKEDIN_URL_REGEX.test(normalizedUrl)) {
      return new Response(JSON.stringify({ 
        success: false, 
        error: 'Invalid LinkedIn URL format. Expected: https://linkedin.com/in/username' 
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log('LinkedIn Scraper: Processing URL for user:', user.id);

    // Extract LinkedIn profile ID from URL
    const linkIdMatch = linkedinUrl.match(/\/in\/([^\/]+)/);
    if (!linkIdMatch) {
      return new Response(JSON.stringify({ 
        success: false, 
        error: 'Could not extract profile ID from URL' 
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const linkId = encodeURIComponent(linkIdMatch[1]);

    console.log('LinkedIn Scraper: Extracted profile ID:', linkId);

    // Call ScrapingDog API
    const scrapingDogUrl = `https://api.scrapingdog.com/linkedin?api_key=${scrapingDogApiKey}&type=profile&linkId=${linkId}&premium=true`;
    
    const scrapingResponse = await fetch(scrapingDogUrl, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
    });

    if (!scrapingResponse.ok) {
      console.error('LinkedIn Scraper: ScrapingDog API failed:', scrapingResponse.status);
      return new Response(JSON.stringify({ 
        success: false, 
        error: 'Failed to fetch LinkedIn profile. Please try again later.' 
      }), {
        status: 503,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const linkedinData: ScrapingDogResponse = await scrapingResponse.json();
    console.log('LinkedIn Scraper: Data scraped successfully for user:', user.id);

    // Process the data with OpenAI
    const openAIResponse = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openAIApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4.1-2025-04-14',
        messages: [
          {
            role: 'system',
            content: `You are a professional data processor that extracts and structures LinkedIn profile information. 
            
            Your task is to analyze the provided LinkedIn profile data and return a structured JSON object with the following fields:
            - name: Full name of the person
            - headline: Professional headline/title
            - location: Geographic location
            - about: Professional summary/about section
            - skills: Array of skills mentioned
            - experience: Array of work experience with company, title, duration, description
            - education: Array of educational background
            - connections: Number of connections if available
            - profilePicture: URL to profile picture if available
            
            Ensure all data is clean, properly formatted, and professional. Return only valid JSON.`
          },
          {
            role: 'user',
            content: `Please process this LinkedIn profile data and return structured information: ${JSON.stringify(linkedinData)}`
          }
        ],
        max_completion_tokens: 1500,
      }),
    });

    if (!openAIResponse.ok) {
      console.error('LinkedIn Scraper: OpenAI API failed');
      return new Response(JSON.stringify({ 
        success: false, 
        error: 'Failed to process profile data. Please try again.' 
      }), {
        status: 503,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const openAIResult = await openAIResponse.json();
    let processedData;
    try {
      processedData = JSON.parse(openAIResult.choices[0].message.content);
    } catch {
      console.error('LinkedIn Scraper: Failed to parse OpenAI response');
      return new Response(JSON.stringify({ 
        success: false, 
        error: 'Failed to parse profile data' 
      }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log('LinkedIn Scraper: Data processed successfully for user:', user.id);

    return new Response(
      JSON.stringify({
        success: true,
        rawData: linkedinData,
        processedData: processedData,
        message: 'LinkedIn profile data extracted and processed successfully'
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );

  } catch (error) {
    console.error('LinkedIn Scraper: Unexpected error:', error.message);
    
    return new Response(
      JSON.stringify({
        success: false,
        error: 'An unexpected error occurred. Please try again.'
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
