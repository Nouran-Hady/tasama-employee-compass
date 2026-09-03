import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Input validation constants
const MAX_AUDIO_SIZE = 10 * 1024 * 1024; // 10MB base64 encoded
const MAX_TEXT_LENGTH = 5000;

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Authentication check
    const authHeader = req.headers.get('authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Authentication required' }), {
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
      console.error('Voice Assistant: Authentication failed:', authError?.message);
      return new Response(JSON.stringify({ error: 'Invalid or expired token' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log('Voice Assistant: Authenticated user:', user.id);

    // Parse and validate request body
    let body: { message?: any; action?: string };
    try {
      body = await req.json();
    } catch {
      return new Response(JSON.stringify({ error: 'Invalid JSON payload' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { message, action = "process" } = body;

    // Validate action
    if (!['transcribe', 'synthesize', 'process'].includes(action)) {
      return new Response(JSON.stringify({ error: 'Invalid action' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const openAIApiKey = Deno.env.get('LOVABLE_API_KEY');
    if (!openAIApiKey) {
      console.error('Voice Assistant: LOVABLE_API_KEY not configured');
      return new Response(JSON.stringify({ error: 'Service configuration error' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === "transcribe" && message?.audio) {
      // Validate audio input
      if (typeof message.audio !== 'string') {
        return new Response(JSON.stringify({ error: 'Invalid audio data type' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (message.audio.length > MAX_AUDIO_SIZE) {
        return new Response(JSON.stringify({ error: 'Audio data too large (max 10MB)' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Basic base64 validation
      const base64Regex = /^[A-Za-z0-9+/]*={0,2}$/;
      if (!base64Regex.test(message.audio)) {
        return new Response(JSON.stringify({ error: 'Invalid audio format' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      console.log('Voice Assistant: Processing transcription for user:', user.id);
      
      try {
        const binaryString = atob(message.audio);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        
        const audioBlob = new Blob([bytes], { type: 'audio/wav' });
        const formData = new FormData();
        formData.append('file', audioBlob, 'audio.wav');
        formData.append('model', 'openai/gpt-4o-mini-transcribe');

        const transcriptionResponse = await fetch('https://ai.gateway.lovable.dev/v1/audio/transcriptions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${openAIApiKey}`,
          },
          body: formData,
        });

        if (!transcriptionResponse.ok) {
          console.error('Voice Assistant: Transcription API failed', transcriptionResponse.status, await transcriptionResponse.text());
          return new Response(JSON.stringify({ error: 'Transcription service unavailable' }), {
            status: 503,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        const transcriptionResult = await transcriptionResponse.json();
        console.log('Voice Assistant: Transcription successful for user:', user.id);
        
        return new Response(JSON.stringify({ 
          transcription: transcriptionResult.text,
          type: 'transcription'
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
        
      } catch (decodeError) {
        console.error('Voice Assistant: Audio decode error');
        return new Response(JSON.stringify({ error: 'Failed to process audio data' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    if (action === "synthesize" && message?.text) {
      // Validate text input
      if (typeof message.text !== 'string') {
        return new Response(JSON.stringify({ error: 'Invalid text data type' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (message.text.length > MAX_TEXT_LENGTH) {
        return new Response(JSON.stringify({ error: `Text too long (max ${MAX_TEXT_LENGTH} characters)` }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (message.text.trim().length === 0) {
        return new Response(JSON.stringify({ error: 'Text cannot be empty' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      console.log('Voice Assistant: Processing TTS for user:', user.id);
      
      try {
        const ttsResponse = await fetch('https://ai.gateway.lovable.dev/v1/audio/speech', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${openAIApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: 'openai/gpt-4o-mini-tts',
            input: message.text,
            voice: message.voice || 'alloy',
            response_format: 'mp3',
          }),
        });

        if (!ttsResponse.ok) {
          console.error('Voice Assistant: TTS API failed', ttsResponse.status, await ttsResponse.text());
          return new Response(JSON.stringify({ error: 'Text-to-speech service unavailable' }), {
            status: 503,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        const audioBuffer = await ttsResponse.arrayBuffer();
        const uint8Array = new Uint8Array(audioBuffer);
        let binaryString = '';
        const chunkSize = 32768;
        
        for (let i = 0; i < uint8Array.length; i += chunkSize) {
          const chunk = uint8Array.subarray(i, i + chunkSize);
          binaryString += String.fromCharCode.apply(null, Array.from(chunk));
        }
        
        const base64Audio = btoa(binaryString);
        console.log('Voice Assistant: TTS successful for user:', user.id);

        return new Response(JSON.stringify({ 
          audio: base64Audio,
          type: 'synthesis'
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
        
      } catch (ttsError) {
        console.error('Voice Assistant: TTS processing error');
        return new Response(JSON.stringify({ error: 'Text-to-speech processing failed' }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    // Handle AI chat processing
    if (!message || typeof message !== 'string') {
      return new Response(JSON.stringify({ error: 'Message is required for chat processing' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (message.length > MAX_TEXT_LENGTH) {
      return new Response(JSON.stringify({ error: `Message too long (max ${MAX_TEXT_LENGTH} characters)` }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const systemPrompt = `You are a helpful voice assistant for an employee data management system. 
    Users can ask you to help them edit their employee information. 
    
    When users want to edit information, respond with instructions in this JSON format:
    {
      "action": "edit",
      "section": "Identity & Contact",
      "field": "National ID number & issuer", 
      "value": "new_value",
      "message": "Updated [field] to [value]"
    }

    When users ask questions or need help, respond with:
    {
      "action": "chat",
      "message": "your helpful response"
    }

    COMPREHENSIVE FIELD MAPPING - Use these EXACT field names:

    IDENTITY & CONTACT SECTION:
    - Names: "Full legal name", "Preferred name"
    - IDs: "National ID number & issuer", "Passport number & expiry"
    - Personal: "Date of birth", "Nationality"
    - Contact: "Phone"
    - Email: "Email.Personal", "Email.Work" 
    - Address: "Address.City", "Address.Governorate/State", "Address.Country", "Address.Postal Code"

    ROLE & EMPLOYMENT SECTION:
    - Job: "Current job title", "Department", "Manager"
    - Employment: "Employment type", "Start date", "Salary"
    - Work details: "Work location", "Work schedule"

    EDUCATION SECTION:
    - Academic: "Degree", "Institution", "Graduation year", "GPA"
    - Certifications: "Certification name", "Issuer", "Date obtained"

    OTHER INFORMATION SECTION:
    - Personal: "Marital status", "Emergency contact"
    - Skills: "Technical skills", "Language skills"
    - Social: "LinkedIn profile", "GitHub profile"

    FIELD NAME ALIASES (map these user inputs to exact field names):
    - "National ID" → "National ID number & issuer"
    - "Passport" → "Passport number & expiry" 
    - "DOB", "birth date", "birthday" → "Date of birth"
    - "Job title", "position", "role" → "Current job title"
    - "Personal email" → "Email.Personal"
    - "Work email", "business email" → "Email.Work"
    - "City" → "Address.City"
    - "State", "governorate" → "Address.Governorate/State"
    - "Country" → "Address.Country"
    - "Postal code", "zip code" → "Address.Postal Code"
    - "Full name", "legal name" → "Full legal name"
    - "Nickname", "preferred" → "Preferred name"

    EXAMPLES:
    User: "update my National ID to 30212012102889"
    Response: {"action": "edit", "section": "Identity & Contact", "field": "National ID number & issuer", "value": "30212012102889", "message": "Updated National ID to 30212012102889"}
    
    User: "change my job title to Senior Developer"
    Response: {"action": "edit", "section": "Role & Employment", "field": "Current job title", "value": "Senior Developer", "message": "Updated job title to Senior Developer"}

    Always be helpful, concise, and confirm what the user wants to change before making edit suggestions.`;

    const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openAIApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'google/gemini-3.7-flash',
        messages: [
          { role: 'system', content: systemPrompt + '\n\nAlways respond with a single JSON object only.' },
          { role: 'user', content: message }
        ],
        response_format: { type: 'json_object' },
      }),
    });

    if (!response.ok) {
      console.error('Voice Assistant: Chat API failed', response.status, await response.text());
      return new Response(JSON.stringify({ error: 'Chat service unavailable' }), {
        status: 503,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const data = await response.json();
    const aiResponse = data.choices[0].message.content;

    let parsedResponse;
    try {
      parsedResponse = JSON.parse(aiResponse);
    } catch {
      parsedResponse = {
        action: "chat",
        message: aiResponse
      };
    }

    return new Response(JSON.stringify(parsedResponse), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Voice Assistant: Unexpected error:', error.message);
    return new Response(JSON.stringify({ error: 'An unexpected error occurred' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
