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

  const endpoint = side === 'front' 
    ? 'https://prod.rayaswteam.com:3443/Ocr/EgyptianIDFrontend'
    : 'https://prod.rayaswteam.com:3443/Ocr/EgyptianIDBackend';

  // Convert bytes to base64 for API submission
  const base64Image = btoa(String.fromCharCode(...imageBytes));

  const formData = new FormData();
  formData.append('imageFile', new Blob([imageBytes], { type: contentType }));
  formData.append('Base64Image', base64Image);

  try {
    console.log(`Calling Raya OCR API for ${side} side at:`, endpoint);
    console.log(`Image size: ${imageBytes.length} bytes, Content type: ${contentType}`);
    
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'APIKey': apiKey,
      },
      body: formData,
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`Raya OCR API error for ${side}:`, response.status, errorText);
      throw new Error(`OCR API request failed: ${response.status} - ${errorText}`);
    }

    const result = await response.json();
    console.log(`Egyptian ID ${side} OCR completed successfully:`, result);

    return result;
  } catch (error) {
    console.error(`Error in Egyptian ID ${side} OCR:`, error);
    throw new Error(`Failed to process Egyptian ID ${side}: ${error.message}`);
  }
}