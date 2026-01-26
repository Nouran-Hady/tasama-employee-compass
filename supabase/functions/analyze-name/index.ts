import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

console.log("Analyze-Name function starting...");

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const openAIApiKey = Deno.env.get('OPENAI_API_KEY');

function generateRequestId(): string {
  return `analyze_req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const requestId = generateRequestId();
  const timestamp = new Date().toISOString();
  console.log(`Analyze-Name function invoked - Request ID: ${requestId}`);

  try {
    if (!openAIApiKey) {
      throw new Error('OpenAI API key not configured');
    }

    // Parse body safely
    let body;
    try {
      body = await req.json();
    } catch {
      return new Response(JSON.stringify({ 
        success: false, 
        error: 'Invalid JSON payload',
        requestId,
        timestamp,
        message: 'Failed to parse request body'
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    console.log(`Request ${requestId} - Body keys:`, Object.keys(body));

    const { extractedText } = body;

    if (!extractedText || typeof extractedText !== 'string') {
      throw new Error('No extracted text provided for analysis');
    }

    console.log(`Request ${requestId} - Analyzing text length: ${extractedText.length} characters`);

    // Call OpenAI GPT-4 to analyze the name
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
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
            content: 'You are an AI assistant that analyzes CV text to extract and verify names. Be precise and helpful.'
          },
          {
            role: 'user',
            content: `Check the Name\n\nCV Text:\n${extractedText}`
          }
        ],
        max_tokens: 500,
        temperature: 0.3
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`Request ${requestId} - OpenAI API error:`, errorText);
      throw new Error(`OpenAI API error (${response.status}): ${errorText}`);
    }

    const data = await response.json();
    const analysis = data.choices[0].message.content;

    console.log(`Request ${requestId} - Analysis completed successfully`);

    return new Response(JSON.stringify({ 
      success: true, 
      data: {
        analysis,
        textLength: extractedText.length,
        processedAt: timestamp
      },
      requestId,
      timestamp,
      message: 'Name analysis completed successfully'
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error(`Request ${requestId} - Analyze-Name error:`, error);
    return new Response(JSON.stringify({ 
      success: false, 
      error: error.message,
      requestId,
      timestamp,
      message: 'Failed to analyze name'
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
