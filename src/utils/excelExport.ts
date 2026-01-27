import * as ExcelJS from 'exceljs';

// Helper to extract skill names from array
export const formatSkillValue = (value: any): string => {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    return value.map(item => {
      if (typeof item === 'string') return item;
      if (typeof item === 'object' && item !== null) {
        return item.Skill || item.name || item.skill_name || item.Name || item.title || '';
      }
      return String(item);
    }).filter(Boolean).join(', ');
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
};

// Style helpers
const applyHeaderStyle = (row: ExcelJS.Row) => {
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  row.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF4F46E5' }
  };
  row.alignment = { vertical: 'middle', horizontal: 'center' };
  row.height = 25;
};

const applySectionHeaderStyle = (row: ExcelJS.Row) => {
  row.font = { bold: true, size: 12 };
  row.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFE5E7EB' }
  };
  row.height = 22;
};

const applySubHeaderStyle = (row: ExcelJS.Row) => {
  row.font = { bold: true, size: 10 };
  row.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFF3F4F6' }
  };
};

export interface EmployeeData {
  full_name: string;
  email: string | null;
  job_title: string | null;
  structured_data: any;
}

export async function generateEmployeeExcel(employee: EmployeeData): Promise<Blob> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'HR Dashboard';
  workbook.created = new Date();

  const data = employee.structured_data || {};

  // ============= SUMMARY SHEET =============
  const summarySheet = workbook.addWorksheet('Summary');
  summarySheet.columns = [
    { header: 'Field', key: 'field', width: 25 },
    { header: 'Value', key: 'value', width: 50 }
  ];
  
  const summaryHeader = summarySheet.getRow(1);
  applyHeaderStyle(summaryHeader);

  const identity = data['Identity & Contact'] || {};
  const roleEmployment = data['Role & Employment'] || {};
  const personal = data['Personal'] || {};

  const summaryData = [
    { field: 'Full Name', value: identity['Full legal name'] || identity['cv_name'] || employee.full_name },
    { field: 'Preferred Name', value: identity['Preferred name'] || '' },
    { field: 'Current Job Title', value: roleEmployment['Current job title'] || employee.job_title || '' },
    { field: 'Department', value: roleEmployment['Department'] || '' },
    { field: 'Manager', value: roleEmployment['Manager'] || '' },
    { field: 'Employment Type', value: roleEmployment['Employment type'] || '' },
    { field: 'Start Date', value: roleEmployment['Start date'] || '' },
    { field: 'Email (Work)', value: identity['Email']?.['Work'] || identity['Work Email'] || employee.email || '' },
    { field: 'Email (Personal)', value: identity['Email']?.['Personal'] || '' },
    { field: 'Phone', value: identity['Phone'] || '' },
    { field: 'Nationality', value: personal['Nationality'] || identity['Nationality'] || '' },
    { field: 'Date of Birth', value: personal['Date of birth'] || identity['Date of birth'] || '' },
  ];

  summaryData.forEach(item => {
    summarySheet.addRow(item);
  });

  // ============= CONTACT & ADDRESS SHEET =============
  const contactSheet = workbook.addWorksheet('Contact');
  contactSheet.columns = [
    { header: 'Field', key: 'field', width: 30 },
    { header: 'Value', key: 'value', width: 50 }
  ];
  
  const contactHeader = contactSheet.getRow(1);
  applyHeaderStyle(contactHeader);

  const address = identity['Address'] || {};
  const contactData = [
    { field: 'Full Legal Name', value: identity['Full legal name'] || '' },
    { field: 'National ID', value: identity['National ID number & issuer'] || '' },
    { field: 'Passport', value: identity['Passport number & expiry'] || '' },
    { field: 'Date of Birth', value: personal['Date of birth'] || identity['Date of birth'] || '' },
    { field: 'Nationality', value: personal['Nationality'] || identity['Nationality'] || '' },
    { field: 'Phone', value: identity['Phone'] || '' },
    { field: 'Work Email', value: identity['Email']?.['Work'] || '' },
    { field: 'Personal Email', value: identity['Email']?.['Personal'] || '' },
    { field: 'City', value: address['City'] || '' },
    { field: 'State/Governorate', value: address['Governorate/State'] || '' },
    { field: 'Country', value: address['Country'] || '' },
    { field: 'Postal Code', value: address['Postal Code'] || '' },
  ];

  contactData.forEach(item => {
    if (item.value) contactSheet.addRow(item);
  });

  // ============= CAREER HISTORY SHEET =============
  const careerSheet = workbook.addWorksheet('Career History');
  careerSheet.columns = [
    { header: '#', key: 'num', width: 5 },
    { header: 'Company', key: 'company', width: 25 },
    { header: 'Job Title', key: 'title', width: 30 },
    { header: 'Start Date', key: 'start', width: 12 },
    { header: 'End Date', key: 'end', width: 12 },
    { header: 'Responsibilities', key: 'responsibilities', width: 60 },
    { header: 'Achievements', key: 'achievements', width: 40 },
  ];
  
  const careerHeader = careerSheet.getRow(1);
  applyHeaderStyle(careerHeader);

  const careerHistory = data['Career History'] || [];
  careerHistory.forEach((job: any, idx: number) => {
    careerSheet.addRow({
      num: idx + 1,
      company: job.Company || '',
      title: job.Title || '',
      start: job['Start date'] || '',
      end: job['End date'] || '',
      responsibilities: Array.isArray(job.Responsibilities) ? job.Responsibilities.join('; ') : '',
      achievements: Array.isArray(job.Achievements) ? job.Achievements.join('; ') : '',
    });
  });

  // Wrap text for responsibilities column
  careerSheet.getColumn('responsibilities').alignment = { wrapText: true, vertical: 'top' };
  careerSheet.getColumn('achievements').alignment = { wrapText: true, vertical: 'top' };

  // ============= EDUCATION SHEET =============
  const educationSheet = workbook.addWorksheet('Education');
  educationSheet.columns = [
    { header: 'Degree', key: 'degree', width: 30 },
    { header: 'Major/Field', key: 'major', width: 25 },
    { header: 'Institution', key: 'institution', width: 30 },
    { header: 'Graduation Year', key: 'year', width: 15 },
    { header: 'GPA', key: 'gpa', width: 10 },
  ];
  
  const eduHeader = educationSheet.getRow(1);
  applyHeaderStyle(eduHeader);

  const education = data['Education & Credentials'] || {};
  const degrees = education['Degrees'] || [];
  degrees.forEach((deg: any) => {
    educationSheet.addRow({
      degree: deg.Level || deg.Degree || '',
      major: deg.Major || deg.Field || '',
      institution: deg.Institution || '',
      year: deg['Graduation Year'] || deg['Year'] || '',
      gpa: deg.GPA || '',
    });
  });

  // Add certifications section
  const certifications = education['Certifications'] || [];
  if (certifications.length > 0) {
    educationSheet.addRow({});
    const certHeaderRow = educationSheet.addRow({ degree: 'CERTIFICATIONS' });
    applySectionHeaderStyle(certHeaderRow);
    
    certifications.forEach((cert: any) => {
      educationSheet.addRow({
        degree: cert.Name || '',
        major: cert.Issuer || '',
        institution: cert.ID || '',
        year: cert.Validity || cert.Expiry || '',
      });
    });
  }

  // ============= SKILLS SHEET =============
  const skillsSheet = workbook.addWorksheet('Skills');
  skillsSheet.columns = [
    { header: 'Category', key: 'category', width: 25 },
    { header: 'Skill/Tool', key: 'skill', width: 50 },
    { header: 'Proficiency', key: 'proficiency', width: 15 },
  ];
  
  const skillsHeader = skillsSheet.getRow(1);
  applyHeaderStyle(skillsHeader);

  const skillsData = data['Skills & Tools'] || {};
  
  // Technical skills
  const techSkills = skillsData['Technical skills'] || [];
  techSkills.forEach((skill: any) => {
    const skillName = typeof skill === 'string' ? skill : (skill.Skill || skill.name || '');
    const proficiency = typeof skill === 'object' ? (skill['Proficiency (1-5)'] || skill.Proficiency || '') : '';
    skillsSheet.addRow({
      category: 'Technical',
      skill: skillName,
      proficiency: proficiency ? `${proficiency}/5` : '',
    });
  });

  // Business/Soft skills
  const softSkills = skillsData['Business/Soft skills'] || [];
  softSkills.forEach((skill: any) => {
    const skillName = typeof skill === 'string' ? skill : (skill.Skill || skill.name || '');
    skillsSheet.addRow({
      category: 'Business/Soft',
      skill: skillName,
      proficiency: '',
    });
  });

  // Tools
  const tools = skillsData['Tools used'] || [];
  tools.forEach((tool: any) => {
    const toolName = typeof tool === 'string' ? tool : (tool.name || tool.Tool || '');
    skillsSheet.addRow({
      category: 'Tools',
      skill: toolName,
      proficiency: '',
    });
  });

  // ============= LANGUAGES SHEET =============
  const personal2 = data['Personal'] || {};
  const languages = personal2['Languages'] || [];
  if (languages.length > 0) {
    const langSheet = workbook.addWorksheet('Languages');
    langSheet.columns = [
      { header: 'Language', key: 'language', width: 25 },
      { header: 'Proficiency', key: 'proficiency', width: 20 },
    ];
    
    const langHeader = langSheet.getRow(1);
    applyHeaderStyle(langHeader);

    languages.forEach((lang: any) => {
      const langName = typeof lang === 'string' ? lang : (lang.Language || lang.name || '');
      const proficiency = typeof lang === 'object' ? (lang.Proficiency || lang.Level || '') : '';
      langSheet.addRow({
        language: langName,
        proficiency: proficiency,
      });
    });
  }

  // ============= ADDITIONAL INFO SHEET =============
  const additionalSheet = workbook.addWorksheet('Additional Info');
  additionalSheet.columns = [
    { header: 'Section', key: 'section', width: 25 },
    { header: 'Field', key: 'field', width: 30 },
    { header: 'Value', key: 'value', width: 50 },
  ];
  
  const addHeader = additionalSheet.getRow(1);
  applyHeaderStyle(addHeader);

  // Availability & Work Patterns
  const availability = data['Availability & Work Patterns'] || {};
  Object.entries(availability).forEach(([key, value]) => {
    if (value && value !== 'Not Provided') {
      additionalSheet.addRow({
        section: 'Availability',
        field: key,
        value: formatSkillValue(value),
      });
    }
  });

  // Compliance & Security
  const compliance = data['Compliance & Security'] || {};
  Object.entries(compliance).forEach(([key, value]) => {
    if (value && value !== 'Not Provided' && (!Array.isArray(value) || value.length > 0)) {
      additionalSheet.addRow({
        section: 'Compliance',
        field: key,
        value: formatSkillValue(value),
      });
    }
  });

  // Social & Professional profiles
  const social = data['Social & Professional Profiles'] || data['Social & Professional'] || {};
  Object.entries(social).forEach(([key, value]) => {
    if (value) {
      additionalSheet.addRow({
        section: 'Social/Professional',
        field: key,
        value: formatSkillValue(value),
      });
    }
  });

  // Generate buffer
  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], { 
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' 
  });
}
