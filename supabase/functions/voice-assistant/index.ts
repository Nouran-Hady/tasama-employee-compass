import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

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
    const { message, action = "process" } = await req.json();
    const openAIApiKey = Deno.env.get('OPENAI_API_KEY');

    if (!openAIApiKey) {
      throw new Error('OpenAI API key not configured');
    }

    if (action === "transcribe" && message.audio) {
      // Handle speech-to-text
      const audioBlob = new Blob([Uint8Array.from(atob(message.audio), c => c.charCodeAt(0))], { 
        type: 'audio/webm' 
      });
      
      const formData = new FormData();
      formData.append('file', audioBlob, 'audio.webm');
      formData.append('model', 'whisper-1');

      const transcriptionResponse = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${openAIApiKey}`,
        },
        body: formData,
      });

      if (!transcriptionResponse.ok) {
        throw new Error(`Transcription failed: ${await transcriptionResponse.text()}`);
      }

      const transcriptionResult = await transcriptionResponse.json();
      return new Response(JSON.stringify({ 
        transcription: transcriptionResult.text,
        type: 'transcription'
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === "synthesize" && message.text) {
      // Handle text-to-speech
      const ttsResponse = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${openAIApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'tts-1',
          input: message.text,
          voice: message.voice || 'alloy',
          response_format: 'mp3',
        }),
      });

      if (!ttsResponse.ok) {
        throw new Error(`Text-to-speech failed: ${await ttsResponse.text()}`);
      }

      const audioBuffer = await ttsResponse.arrayBuffer();
      
      // Fix stack overflow: Process audio in chunks for large files
      const uint8Array = new Uint8Array(audioBuffer);
      let base64Audio = '';
      const chunkSize = 32768; // 32KB chunks
      
      for (let i = 0; i < uint8Array.length; i += chunkSize) {
        const chunk = uint8Array.subarray(i, i + chunkSize);
        base64Audio += btoa(String.fromCharCode.apply(null, Array.from(chunk)));
      }

      return new Response(JSON.stringify({ 
        audio: base64Audio,
        type: 'audio'
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Handle AI chat processing
    const systemPrompt = `You are a helpful voice assistant for an employee data management system. 
    Users can ask you to help them edit their employee information. 
    
    When users want to edit information, respond with instructions in this JSON format:
    {
      "action": "edit",
      "section": "Identity & Contact",
      "field": "Current job title", 
      "value": "new_value",
      "message": "Updated [field] to [value]"
    }

    When users ask questions or need help, respond with:
    {
      "action": "chat",
      "message": "your helpful response"
    }

    IMPORTANT FIELD MAPPING:
    - For job title updates: field should be "Current job title", section should be "Role & Employment"
    - For name updates: field should be "Full legal name" or "Preferred name", section should be "Identity & Contact"
    - For email updates: field should be "Email.Work" or "Email.Personal", section should be "Identity & Contact"
    - For phone updates: field should be "Phone", section should be "Identity & Contact" 
    - For address updates: field should be "Address.City", "Address.Country", etc., section should be "Identity & Contact"
    - For department: field should be "Department", section should be "Role & Employment"
    - For manager: field should be "Manager", section should be "Role & Employment"

    Available sections and fields:
    - "Identity & Contact": Full legal name, Preferred name, Date of birth, Nationality, Email.Work, Email.Personal, Phone, Address.City, Address.Country, etc.
    - "Role & Employment": Current job title, Department, Manager, Employment type, Start date, Work location, Shift, etc.
    - "Career History": Array of previous positions
    - "Education & Credentials": Degrees, Certifications, Licenses
    - "Skills & Tools": Technical skills, Business skills, Tools used
    - And other sections like Compliance, Availability, Health & Safety, Emergency contacts, etc.

    Examples:
    User: "Update my job title to Senior Developer"
    Response: {"action": "edit", "section": "Role & Employment", "field": "Current job title", "value": "Senior Developer", "message": "Updated job title to Senior Developer"}

    User: "Change my email to john@company.com"  
    Response: {"action": "edit", "section": "Identity & Contact", "field": "Email.Work", "value": "john@company.com", "message": "Updated work email to john@company.com"}

    Always be helpful, concise, and confirm what the user wants to change before making edit suggestions.`;

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openAIApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4.1-2025-04-14',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: message }
        ],
        max_completion_tokens: 1000,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`OpenAI API error: ${errorText}`);
    }

    const data = await response.json();
    const aiResponse = data.choices[0].message.content;

    // Try to parse as JSON for structured responses
    let parsedResponse;
    try {
      parsedResponse = JSON.parse(aiResponse);
    } catch {
      // If not JSON, return as simple chat message
      parsedResponse = {
        action: "chat",
        message: aiResponse
      };
    }

    return new Response(JSON.stringify(parsedResponse), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Error in voice assistant:', error);
    console.error('Voice assistant error details:', {
      name: error.name,
      message: error.message,
      stack: error.stack,
      action: req.url
    });
    
    return new Response(JSON.stringify({ 
      error: error.message,
      details: {
        errorName: error.name,
        timestamp: new Date().toISOString()
      }
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});