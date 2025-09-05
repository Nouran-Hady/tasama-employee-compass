// Egyptian National ID OCR processing using Raya API

interface EgyptianIdOcrResponse {
  success: boolean;
  data?: any;
  error?: string;
}

export async function extractEgyptianIdData(
  imageBytes: Uint8Array,
  contentType: string,
  side: 'front' | 'back',
  apiKey: string
): Promise<any> {
  console.log(`Starting Egyptian ID ${side} OCR processing`);
  console.log(`Original image size: ${imageBytes.length} bytes, Content type: ${contentType}`);

  const endpoint = side === 'front' 
    ? 'https://prod.rayaswteam.com:3443/Ocr/EgyptianIDFrontend'
    : 'https://prod.rayaswteam.com:3443/Ocr/EgyptianIDBackend';

  try {
    // First attempt: Use ImageFile approach (based on working example)
    const filename = `egyptian-id-${side}.jpg`;
    const formData = new FormData();
    formData.append('ImageFile', new Blob([imageBytes], { type: contentType }), filename);

    console.log(`Calling Raya OCR API for ${side} side at:`, endpoint);
    console.log(`Using ImageFile approach with filename: ${filename}`);
    
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'ApiKey': apiKey, // Fixed header name
        'accept': 'text/plain', // Added accept header
      },
      body: formData,
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`Raya OCR API error for ${side} (ImageFile approach):`, response.status, errorText);
      
      // Fallback: Try Base64lmage approach (note the lowercase 'l')
      console.log(`Attempting fallback with Base64lmage approach for ${side}`);
      return await tryBase64Approach(imageBytes, contentType, side, apiKey, endpoint);
    }

    const result = await response.json();
    console.log(`Egyptian ID ${side} OCR completed successfully with ImageFile:`, result);
    return result;

  } catch (error) {
    console.error(`Error in Egyptian ID ${side} OCR (ImageFile approach):`, error);
    
    // Fallback: Try Base64lmage approach
    try {
      console.log(`Attempting fallback with Base64lmage approach for ${side}`);
      return await tryBase64Approach(imageBytes, contentType, side, apiKey, endpoint);
    } catch (fallbackError) {
      console.error(`Both approaches failed for ${side}:`, fallbackError);
      throw new Error(`Failed to process Egyptian ID ${side}: ${error.message}`);
    }
  }
}

// Fallback function to try Base64lmage approach
async function tryBase64Approach(
  imageBytes: Uint8Array,
  contentType: string,
  side: 'front' | 'back',
  apiKey: string,
  endpoint: string
): Promise<any> {
  const base64Image = btoa(String.fromCharCode(...imageBytes));
  const formData = new FormData();
  formData.append('Base64lmage', base64Image); // Note: lowercase 'l' in 'lmage'

  console.log(`Trying Base64lmage approach for ${side}, base64 length: ${base64Image.length}`);

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'ApiKey': apiKey,
      'accept': 'text/plain',
    },
    body: formData,
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error(`Raya OCR API error for ${side} (Base64lmage approach):`, response.status, errorText);
    throw new Error(`OCR API request failed: ${response.status} - ${errorText}`);
  }

  const result = await response.json();
  console.log(`Egyptian ID ${side} OCR completed successfully with Base64lmage:`, result);
  return result;
}
