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
      console.log('Voice Assistant: Processing transcription request, audio length:', message.audio.length);
      
      // Validate base64 input
      if (!message.audio || typeof message.audio !== 'string') {
        throw new Error('Invalid audio data: Missing or invalid base64 string');
      }
      
      // Basic base64 validation
      const base64Regex = /^[A-Za-z0-9+/]*={0,2}$/;
      if (!base64Regex.test(message.audio)) {
        throw new Error('Invalid audio data: Malformed base64 string');
      }
      
      try {
        console.log('Voice Assistant: Decoding base64 audio...');
        const binaryString = atob(message.audio);
        console.log('Voice Assistant: Decoded binary length:', binaryString.length);
        
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        
        // Create blob with appropriate MIME type
        const audioBlob = new Blob([bytes], { type: 'audio/wav' });
        console.log('Voice Assistant: Created audio blob, size:', audioBlob.size);
        
        const formData = new FormData();
        formData.append('file', audioBlob, 'audio.wav');
        formData.append('model', 'whisper-1');

        console.log('Voice Assistant: Sending to OpenAI transcription...');
        const transcriptionResponse = await fetch('https://api.openai.com/v1/audio/transcriptions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${openAIApiKey}`,
          },
          body: formData,
        });

        if (!transcriptionResponse.ok) {
          const errorText = await transcriptionResponse.text();
          console.error('Voice Assistant: Transcription API error:', errorText);
          throw new Error(`Transcription failed: ${errorText}`);
        }

        const transcriptionResult = await transcriptionResponse.json();
        console.log('Voice Assistant: Transcription successful:', transcriptionResult.text);
        
        return new Response(JSON.stringify({ 
          transcription: transcriptionResult.text,
          type: 'transcription'
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
        
      } catch (decodeError) {
        console.error('Voice Assistant: Base64 decode error:', decodeError);
        throw new Error(`Invalid audio data: Failed to decode base64 - ${decodeError.message}`);
      }
    }

    if (action === "synthesize" && message.text) {
      console.log('Voice Assistant: Processing TTS request for text:', message.text.substring(0, 100) + '...');
      
      if (!message.text || typeof message.text !== 'string') {
        throw new Error('Invalid text data for synthesis');
      }
      
      try {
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
          const errorText = await ttsResponse.text();
          console.error('Voice Assistant: TTS API error:', errorText);
          throw new Error(`Text-to-speech failed: ${errorText}`);
        }

        console.log('Voice Assistant: TTS response received, converting to base64...');
        const audioBuffer = await ttsResponse.arrayBuffer();
        
        // Convert to base64 properly - build binary string first, then encode once
        const uint8Array = new Uint8Array(audioBuffer);
        let binaryString = '';
        const chunkSize = 32768; // Process in chunks to avoid call stack overflow
        
        for (let i = 0; i < uint8Array.length; i += chunkSize) {
          const chunk = uint8Array.subarray(i, i + chunkSize);
          binaryString += String.fromCharCode.apply(null, Array.from(chunk));
        }
        
        const base64Audio = btoa(binaryString);
        console.log('Voice Assistant: TTS base64 conversion complete, length:', base64Audio.length);

        return new Response(JSON.stringify({ 
          audio: base64Audio,
          type: 'synthesis'
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
        
      } catch (ttsError) {
        console.error('Voice Assistant: TTS processing error:', ttsError);
        throw new Error(`Text-to-speech failed: ${ttsError.message}`);
      }
    }

    // Handle AI chat processing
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