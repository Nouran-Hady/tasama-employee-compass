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
  console.log(`Original image size: ${imageBytes.length} bytes, Content type: ${contentType}`);

  const endpoint = side === 'front'
    ? 'https://prod.rayaswteam.com:3443/Ocr/EgyptianIDFrontend'
    : 'https://prod.rayaswteam.com:3443/Ocr/EgyptianIDBackend';

  const filename = `egyptian-id-${side}.${contentType.split('/')[1]}`;
  const formData = new FormData();
  formData.append('ImageFile', new Blob([imageBytes], { type: contentType }), filename);

  console.log(`Calling Raya OCR API for ${side} side at:`, endpoint);

console.log("=== OCR Debug Start ===");
console.log("Image bytes length:", imageBytes?.length);
console.log("First 20 bytes:", imageBytes?.slice(0, 20));
console.log("FormData entries:");
const fd = new FormData();
fd.append('ImageFile', new Blob([imageBytes], { type: contentType }), filename);
for (const [k, v] of fd.entries()) {
  console.log(k, v instanceof Blob ? `Blob(${v.size} bytes)` : v);
}
console.log("=== OCR Debug End ===");

  
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'ApiKey': apiKey,
      'accept': 'application/json', // FIXED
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
    console.error(`Failed to parse OCR API response:`, parseError);
    return { success: false, error: 'Invalid JSON response from Raya OCR API' };
  }
}
