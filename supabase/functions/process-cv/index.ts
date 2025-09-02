// Simplified Process CV Handler for Debugging
import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  const requestId = crypto.randomUUID();
  
  console.log('🚀 Process CV function called - BASIC TEST', { 
    requestId,
    method: req.method,
    userAgent: req.headers.get('user-agent')
  });

  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    console.log('✅ Handling CORS preflight request', { requestId });
    return new Response(null, { headers: CORS_HEADERS });
  }

  try {
    console.log('🔐 Basic function test started', { requestId });

    // Parse request body
    const body = await req.json();
    console.log('📥 Request body parsed successfully', { 
      requestId,
      hasCvFile: !!body.cvFile,
      hasLinkedInUrl: !!body.linkedinUrl
    });

    console.log('✅ Basic test completed successfully', { requestId });

    return new Response(JSON.stringify({ 
      success: true, 
      message: "Basic function test successful",
      requestId,
      timestamp: new Date().toISOString()
    }), {
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('❌ Basic function test failed', { requestId, error: error.message });
    
    return new Response(JSON.stringify({ 
      success: false, 
      error: error.message,
      requestId,
      message: "Basic function test failed"
    }), {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }
});