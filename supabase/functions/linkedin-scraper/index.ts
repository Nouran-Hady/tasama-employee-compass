import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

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
    const scrapingDogApiKey = Deno.env.get('SCRAPINGDOG_API_KEY');
    const openAIApiKey = Deno.env.get('OPENAI_API_KEY');

    if (!scrapingDogApiKey) {
      throw new Error('SCRAPINGDOG_API_KEY is not configured');
    }

    if (!openAIApiKey) {
      throw new Error('OPENAI_API_KEY is not configured');
    }

    const { linkedinUrl }: RequestBody = await req.json();

    if (!linkedinUrl) {
      throw new Error('LinkedIn URL is required');
    }

    console.log('Processing LinkedIn URL:', linkedinUrl);

    // Extract LinkedIn profile ID from URL
    const linkIdMatch = linkedinUrl.match(/\/in\/([^\/]+)/);
    if (!linkIdMatch) {
      throw new Error('Invalid LinkedIn URL format');
    }
    const linkId = linkIdMatch[1];

    console.log('Extracted LinkedIn ID:', linkId);

    // Call ScrapingDog API
    const scrapingDogUrl = `https://api.scrapingdog.com/linkedin?api_key=${scrapingDogApiKey}&type=profile&linkId=${linkId}&premium=true`;
    
    console.log('Calling ScrapingDog API...');
    const scrapingResponse = await fetch(scrapingDogUrl, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
    });
  console.log("scrapingResponse:", scrapingResponse)
    if (!scrapingResponse.ok) {
      const errorText = await scrapingResponse.text();
      console.error('ScrapingDog API error:', errorText);
      throw new Error(`ScrapingDog API failed: ${scrapingResponse.status} - ${errorText}`);
    }

    const linkedinData: ScrapingDogResponse = await scrapingResponse.json();
    console.log('LinkedIn data scraped successfully');

    // Process the data with OpenAI
    console.log('Processing data with OpenAI...');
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
      const errorText = await openAIResponse.text();
      console.error('OpenAI API error:', errorText);
      throw new Error(`OpenAI API failed: ${openAIResponse.status} - ${errorText}`);
    }

    const openAIResult = await openAIResponse.json();
    const processedData = JSON.parse(openAIResult.choices[0].message.content);

    console.log('Data processed successfully with OpenAI');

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
    console.error('Error in linkedin-scraper function:', error);
    
    return new Response(
      JSON.stringify({
        success: false,
        error: error.message || 'An unexpected error occurred',
        message: 'Failed to process LinkedIn profile'
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});