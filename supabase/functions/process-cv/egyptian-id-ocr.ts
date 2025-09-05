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

  const filename = `egyptian-id-${side}.jpg`;
  const formData = new FormData();
  formData.append('ImageFile', new Blob([imageBytes], { type: contentType }), filename);

  console.log(`Calling Raya OCR API for ${side} side at:`, endpoint);
  console.log(`Using ImageFile with filename: ${filename}`);
  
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
    console.error(`Raya OCR API error for ${side}:`, response.status, errorText);
    throw new Error(`OCR API request failed: ${response.status} - ${errorText}`);
  }

  const result = await response.json();
  console.log(`Egyptian ID ${side} OCR completed successfully:`, result);
  return result;
}