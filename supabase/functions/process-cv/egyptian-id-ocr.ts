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
    // Convert image to JPG format as base64 (Raya API specifically requires JPG)
    const jpgBase64 = await convertToJpgBase64(imageBytes, contentType);
    console.log(`Image converted to JPG base64, length: ${jpgBase64.length} characters`);

    // Create FormData with only Base64Image (as JPG)
    const formData = new FormData();
    formData.append('Base64Image', jpgBase64);

    console.log(`Calling Raya OCR API for ${side} side at:`, endpoint);
    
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

// Helper function to convert any image format to JPG base64
async function convertToJpgBase64(imageBytes: Uint8Array, contentType: string): Promise<string> {
  try {
    // Create a blob from the image bytes
    const imageBlob = new Blob([imageBytes], { type: contentType });
    
    // Convert blob to data URL
    const dataUrl = await blobToDataUrl(imageBlob);
    
    // Create an image element to load the image
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = dataUrl;
    });

    // Create a canvas to convert the image to JPG
    const canvas = new OffscreenCanvas(img.width, img.height);
    const ctx = canvas.getContext('2d');
    
    if (!ctx) {
      throw new Error('Could not get canvas context');
    }

    // Draw the image on canvas with white background (JPG doesn't support transparency)
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);

    // Convert canvas to JPG blob
    const jpgBlob = await canvas.convertToBlob({
      type: 'image/jpeg',
      quality: 0.95
    });

    // Convert JPG blob to base64
    const jpgDataUrl = await blobToDataUrl(jpgBlob);
    
    // Extract base64 part (remove "data:image/jpeg;base64," prefix)
    const base64 = jpgDataUrl.split(',')[1];
    
    console.log(`Image conversion successful: ${contentType} -> image/jpeg`);
    return base64;
    
  } catch (error) {
    console.error('Error converting image to JPG base64:', error);
    // Fallback: return original as base64 if conversion fails
    console.log('Falling back to original image format');
    return btoa(String.fromCharCode(...imageBytes));
  }
}

// Helper function to convert blob to data URL
function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}