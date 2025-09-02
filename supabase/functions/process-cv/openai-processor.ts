// OpenAI Processing Module  
// Single Responsibility: AI-powered data extraction and structuring

import { ProcessCvConfig, OPENAI_CONFIG, ERROR_MESSAGES } from './config.ts';
import { createOperationLogger } from './logger.ts';

export type DataSource = 'CV' | 'LinkedIn';

export class OpenAIProcessor {
  private config: ProcessCvConfig;
  
  constructor(config: ProcessCvConfig) {
    this.config = config;
  }

  async extractDataWithGPT(content: string, source: DataSource, userId: string): Promise<any> {
    const opLogger = createOperationLogger('OpenAIProcessor', 'extractDataWithGPT', userId);
    
    try {
      opLogger.info('Starting GPT data extraction', { 
        source,
        contentLength: content.length 
      });

      const prompt = this.buildExtractionPrompt(content);
      opLogger.debug('Extraction prompt built', { promptLength: prompt.length });

      const extractedText = await this.callOpenAIAPI(prompt, source, opLogger);
      const structuredData = this.parseGPTResponse(extractedText, source, opLogger);
      
      opLogger.complete(`GPT data extraction completed for ${source}`);
      return structuredData;

    } catch (error) {
      opLogger.error(`Failed to extract data with GPT for ${source}`, error);
      throw error;
    }
  }

  private buildExtractionPrompt(content: string): string {
    return `You are an AI assistant specialized in Employee 360° data extraction.  
Your task is to extract structured employee data from the provided document (e.g., CV, resume, HR profile) and return the result in a *clean, well-formatted JSON structure*.  
The JSON should strictly follow the fields below, marking each as *Required* or *Optional/With Consent* exactly as defined.  
If data is missing, leave the value as an empty string ("") or an empty array [].

⚠ IMPORTANT RULES:
- Do NOT summarize, rewrite, or modify data. Keep it EXACTLY as in the source.
- Return dates in YYYY-MM-DD format if available.
- If a field does not exist, leave it empty ("").
- Include all roles, certifications, and projects — do NOT skip anything.
- Always return a single valid JSON object.

-------------------------
OUTPUT JSON STRUCTURE:
-------------------------

{
  "Identity & Contact": {
    "Full legal name": "",
    "Preferred name": "",
    "Date of birth": "",
    "Nationality": "",
    "National ID number & issuer": "",
    "Passport number & expiry": "",
    "Email": {
      "Work": "",
      "Personal": ""
    },
    "Phone": "",
    "Address": {
      "City": "",
      "Governorate/State": "",
      "Country": "",
      "Postal Code": ""
    }
  },
  "Role & Employment": {
    "Current job title": "",
    "Department": "",
    "Manager": "",
    "Employment type": "",
    "Start date": "",
    "Probation end date": "",
    "Work location": "",
    "Shift": "",
    "Work eligibility / visa status": ""
  },
  "Career History": [
    {
      "Company": "",
      "Title": "",
      "Start date": "",
      "End date": "",
      "Responsibilities": [],
      "Achievements": []
    }
  ],
  "Manager/Supervisor References": [
    {
      "Name": "",
      "Email": ""
    }
  ],
  "Education & Credentials": {
    "Degrees": [
      {
        "Institution": "",
        "Major": "",
        "Level": "",
        "Graduation Year": ""
      }
    ],
    "Certifications": [
      {
        "Name": "",
        "Issuer": "",
        "ID": "",
        "Validity": "",
        "Expiry": "",
        "Evidence": ""
      }
    ],
    "Licenses/Regulatory Registrations": []
  },
  "Skills & Tools": {
    "Technical skills": [
      {
        "Skill": "",
        "Proficiency (1-5)": ""
      }
    ],
    "Business/Soft skills": [],
    "Tools used": []
  },
  "Compliance & Security": {
    "Background check status/date": "",
    "Sanctions/PEP screening result": "",
    "NDA signed date/version": "",
    "Security training completion/certifications": [],
    "Equipment/assets assigned": []
  },
  "Availability & Work Patterns": {
    "Preferred working hours/timezone": "",
    "On-call eligibility": "",
    "Travel readiness %": ""
  },
  "Health & Safety": {
    "Fitness-for-work attestation": "",
    "PPE sizing": ""
  },
  "Emergency & Payroll-lite": {
    "Emergency contacts": [
      {
        "Name": "",
        "Relation": "",
        "Phone": "",
        "Locality": ""
      }
    ],
    "Bank details": {
      "IBAN": "",
      "SWIFT": ""
    },
    "Tax ID": ""
  },
  "Public Social/Professional": {
    "LinkedIn profile": "",
    "GitHub/Portfolio/Behance": ""
  },
  "Personal": {
    "Marital status": "",
    "Dependents count": "",
    "Accessibility accommodations needed": ""
  }
}

-------------------------
INSTRUCTIONS:
-------------------------
1. Use only the data in the provided CV, resume, or profile.
2. Do not infer or guess missing data.
3. Always return the result as one valid JSON object.
4. Follow the required vs optional tagging based on the provided policies.

Now, here is the document content:

${content}`;
  }

  private async callOpenAIAPI(prompt: string, source: DataSource, opLogger: any): Promise<string> {
    opLogger.debug('Calling OpenAI API', { 
      model: OPENAI_CONFIG.MODEL,
      temperature: OPENAI_CONFIG.TEMPERATURE,
      maxTokens: OPENAI_CONFIG.MAX_TOKENS 
    });

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.config.openAIApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: OPENAI_CONFIG.MODEL,
        messages: [
          { 
            role: 'user', 
            content: prompt
          }
        ],
        temperature: OPENAI_CONFIG.TEMPERATURE,
        max_tokens: OPENAI_CONFIG.MAX_TOKENS
      }),
    });

    if (!response.ok) {
      const errorData = await response.text();
      opLogger.error('OpenAI API error', null, { 
        status: response.status,
        errorData 
      });
      throw new Error(`OpenAI API error: ${response.status}`);
    }

    const data = await response.json();
    const extractedText = data.choices[0].message.content;
    
    opLogger.info('OpenAI API response received', { 
      source,
      responseLength: extractedText.length,
      tokensUsed: data.usage?.total_tokens 
    });

    return extractedText;
  }

  private parseGPTResponse(extractedText: string, source: DataSource, opLogger: any): any {
    opLogger.debug('Parsing GPT response', { 
      source,
      responseLength: extractedText.length 
    });

    try {
      const parsedData = JSON.parse(extractedText);
      opLogger.info('GPT response parsed successfully', { 
        source,
        sectionsCount: Object.keys(parsedData).length 
      });
      return parsedData;
    } catch (parseError) {
      opLogger.error('Failed to parse GPT response as JSON', parseError, { 
        source,
        rawResponsePreview: extractedText.substring(0, 200) 
      });
      throw new Error(ERROR_MESSAGES.JSON_PARSE_ERROR);
    }
  }
}