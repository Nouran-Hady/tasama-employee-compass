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
): Promise<EgyptianIdOcrResponse> {
  console.log(`Starting Egyptian ID ${side} OCR processing`);
  console.log(`Original image size: ${imageBytes?.length || 0} bytes, Content type: ${contentType}`);

  if (!imageBytes || imageBytes.length === 0) {
    return { success: false, error: 'No image data provided.' };
  }

  const endpoint = side === 'front'
    ? 'https://prod.rayaswteam.com:3443/Ocr/EgyptianIDFrontend'
    : 'https://prod.rayaswteam.com:3443/Ocr/EgyptianIDBackend';

  const extension = contentType.split('/')[1] || 'jpg';
  const filename = `egyptian-id-${side}.${extension}`;

  // Create FormData
  const formData = new FormData();

  // Convert Uint8Array to Blob/File properly
  const blob = new Blob([imageBytes], { type: contentType });
  formData.append('ImageFile', blob, filename);

  // Debugging: Check form data before sending
  for (const [key, value] of formData.entries()) {
    console.log(`FormData entry → ${key}:`, value instanceof Blob ? `Blob(${value.size} bytes)` : value);
  }

  console.log(`Calling Raya OCR API at: ${endpoint}`);

  // Make the request
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'ApiKey': apiKey,
      'accept': 'application/json'
      // Do NOT set Content-Type manually
    },
    body: formData,
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error(`Raya OCR API error for ${side}:`, response.status, errorText);
    return { success: false, error: `OCR API request failed: ${response.status} - ${errorText}` };
  }

  try {
    const result = await response.json();
    console.log(`Egyptian ID ${side} OCR completed successfully:`, result);
    return { success: true, data: result };
  } catch (parseError) {
    console.error('Failed to parse OCR API response:', parseError);
    return { success: false, error: 'Invalid JSON response from Raya OCR API' };
  }
}