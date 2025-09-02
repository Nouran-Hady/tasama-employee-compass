import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

console.log('🟢 Process CV function starting up...');

serve(async (req) => {
  console.log('🚀 Function invoked!', { 
    method: req.method,
    url: req.url,
    timestamp: new Date().toISOString()
  });

  if (req.method === 'OPTIONS') {
    console.log('✅ CORS preflight');
    return new Response(null, { headers: corsHeaders });
  }

  try {
    console.log('📨 Processing request...');
    
    return new Response(JSON.stringify({ 
      success: true, 
      message: "Hello from process-cv function!",
      timestamp: new Date().toISOString()
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('❌ Error:', error);
    
    return new Response(JSON.stringify({ 
      success: false, 
      error: error.message
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});