import { logError, logInfo } from '@/utils/errorLogger';

interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

interface StructuredDataValidation {
  personal?: {
    name?: string;
    email?: string;
    phone?: string;
  };
  employment?: {
    title?: string;
    department?: string;
  };
  experience?: Array<{
    company?: string;
    position?: string;
    duration?: string;
  }>;
  education?: Array<{
    institution?: string;
    degree?: string;
  }>;
  skills?: Array<{
    name?: string;
    level?: string;
  }>;
}

export const validateStructuredData = (data: any): ValidationResult => {
  const errors: string[] = [];
  const warnings: string[] = [];

  try {
    if (!data || typeof data !== 'object') {
      errors.push('Invalid data structure');
      return { isValid: false, errors, warnings };
    }

    // Validate personal information
    if (data.personal) {
      if (!data.personal.name || data.personal.name.trim().length < 2) {
        errors.push('Personal name is required and must be at least 2 characters');
      }
      
      if (data.personal.email && !isValidEmail(data.personal.email)) {
        errors.push('Invalid email format');
      }
      
      if (data.personal.phone && !isValidPhone(data.personal.phone)) {
        warnings.push('Phone number format may be invalid');
      }
    } else {
      warnings.push('No personal information found');
    }

    // Validate employment information
    if (data.employment) {
      if (!data.employment.title || data.employment.title.trim().length < 2) {
        warnings.push('Job title is missing or too short');
      }
      
      if (!data.employment.department) {
        warnings.push('Department information is missing');
      }
    } else {
      warnings.push('No employment information found');
    }

    // Validate experience
    if (data.experience && Array.isArray(data.experience)) {
      data.experience.forEach((exp: any, index: number) => {
        if (!exp.company || exp.company.trim().length < 2) {
          warnings.push(`Experience entry ${index + 1}: Company name is missing or too short`);
        }
        if (!exp.position || exp.position.trim().length < 2) {
          warnings.push(`Experience entry ${index + 1}: Position is missing or too short`);
        }
      });
    } else {
      warnings.push('No work experience found');
    }

    // Validate education
    if (data.education && Array.isArray(data.education)) {
      data.education.forEach((edu: any, index: number) => {
        if (!edu.institution || edu.institution.trim().length < 2) {
          warnings.push(`Education entry ${index + 1}: Institution name is missing`);
        }
        if (!edu.degree || edu.degree.trim().length < 2) {
          warnings.push(`Education entry ${index + 1}: Degree information is missing`);
        }
      });
    } else {
      warnings.push('No education information found');
    }

    // Validate skills
    if (data.skills && Array.isArray(data.skills)) {
      if (data.skills.length === 0) {
        warnings.push('No skills listed');
      } else {
        data.skills.forEach((skill: any, index: number) => {
          if (!skill.name || skill.name.trim().length < 2) {
            warnings.push(`Skill ${index + 1}: Skill name is missing or too short`);
          }
        });
      }
    } else {
      warnings.push('No skills information found');
    }

    logInfo('dataValidation', 'Data validation completed', {
      errorsCount: errors.length,
      warningsCount: warnings.length
    });

    return {
      isValid: errors.length === 0,
      errors,
      warnings
    };

  } catch (error) {
    logError('dataValidation', error, { context: 'validateStructuredData' });
    return {
      isValid: false,
      errors: ['Validation failed due to unexpected error'],
      warnings: []
    };
  }
};

const isValidEmail = (email: string): boolean => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

const isValidPhone = (phone: string): boolean => {
  // Basic phone validation - accepts various formats
  const phoneRegex = /^[\+]?[1-9][\d]{0,15}$/;
  const cleanPhone = phone.replace(/[\s\-\(\)]/g, '');
  return phoneRegex.test(cleanPhone);
};

export const getDataCompleteness = (data: any): { percentage: number; missingFields: string[] } => {
  const missingFields: string[] = [];
  let totalFields = 0;
  let completedFields = 0;

  const checkField = (value: any, fieldName: string, isRequired = false) => {
    totalFields++;
    if (value && (typeof value === 'string' ? value.trim().length > 0 : true)) {
      completedFields++;
    } else if (isRequired) {
      missingFields.push(fieldName);
    }
  };

  if (data) {
    // Check personal information
    if (data.personal) {
      checkField(data.personal.name, 'Full Name', true);
      checkField(data.personal.email, 'Email', true);
      checkField(data.personal.phone, 'Phone Number');
      checkField(data.personal.address, 'Address');
    }

    // Check employment information
    if (data.employment) {
      checkField(data.employment.title, 'Job Title', true);
      checkField(data.employment.department, 'Department', true);
      checkField(data.employment.startDate, 'Start Date');
    }

    // Check experience
    if (data.experience && Array.isArray(data.experience) && data.experience.length > 0) {
      completedFields++;
    }
    totalFields++;

    // Check education
    if (data.education && Array.isArray(data.education) && data.education.length > 0) {
      completedFields++;
    }
    totalFields++;

    // Check skills
    if (data.skills && Array.isArray(data.skills) && data.skills.length > 0) {
      completedFields++;
    }
    totalFields++;
  }

  const percentage = totalFields > 0 ? Math.round((completedFields / totalFields) * 100) : 0;

  return { percentage, missingFields };
};