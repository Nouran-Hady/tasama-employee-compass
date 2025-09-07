import React from 'react';
import { Button } from '@/components/ui/button';
import { Download } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import * as ExcelJS from 'exceljs';

interface ExcelExportProps {
  data: any[];
  filename?: string;
}

export const ExcelExport: React.FC<ExcelExportProps> = ({ data, filename = 'employee_data.xlsx' }) => {
  const { toast } = useToast();

  const exportToExcel = async () => {
    try {
      const workbook = new ExcelJS.Workbook();
      
      // Create worksheets for different sections
      const identitySheet = workbook.addWorksheet('Identity & Contact');
      const employmentSheet = workbook.addWorksheet('Employment');
      const educationSheet = workbook.addWorksheet('Education');
      const skillsSheet = workbook.addWorksheet('Skills');

      // Helper function to add headers
      const addHeaders = (worksheet: ExcelJS.Worksheet, headers: string[]) => {
        const headerRow = worksheet.addRow(headers);
        headerRow.font = { bold: true };
        headerRow.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFE0E0E0' }
        };
      };

      // Identity & Contact sheet
      addHeaders(identitySheet, [
        'Username', 'LinkedIn Username', 'National ID Name', 'CV Name',
        'Full Legal Name', 'Date of Birth', 'Nationality', 'National ID',
        'Work Email', 'Personal Email', 'Phone', 'City', 'State', 'Country'
      ]);

      data.forEach((employee) => {
        const identity = employee.structured_data?.['Identity & Contact'] || {};
        identitySheet.addRow([
          employee.username || '',
          employee.linkedin_username || '',
          employee.national_id_name || '',
          employee.cv_name || '',
          identity['Full legal name'] || '',
          identity['Date of birth'] || '',
          identity['Nationality'] || '',
          identity['National ID number & issuer'] || '',
          identity['Email']?.['Work'] || '',
          identity['Email']?.['Personal'] || '',
          identity['Phone'] || '',
          identity['Address']?.['City'] || '',
          identity['Address']?.['Governorate/State'] || '',
          identity['Address']?.['Country'] || ''
        ]);
      });

      // Employment sheet
      addHeaders(employmentSheet, [
        'Employee ID', 'Job Title', 'Department', 'Manager', 'Employment Type',
        'Start Date', 'Work Location', 'Shift', 'Visa Status'
      ]);

      data.forEach((employee) => {
        const employment = employee.structured_data?.['Role & Employment'] || {};
        employmentSheet.addRow([
          employee.user_id,
          employment['Current job title'] || '',
          employment['Department'] || '',
          employment['Manager'] || '',
          employment['Employment type'] || '',
          employment['Start date'] || '',
          employment['Work location'] || '',
          employment['Shift'] || '',
          employment['Work eligibility / visa status'] || ''
        ]);
      });

      // Education sheet
      addHeaders(educationSheet, [
        'Employee ID', 'Institution', 'Major', 'Level', 'Graduation Year', 'GPA'
      ]);

      data.forEach((employee) => {
        const education = employee.structured_data?.['Education & Credentials']?.['Degrees'] || [];
        if (education.length === 0) {
          educationSheet.addRow([employee.user_id, '', '', '', '', '']);
        } else {
          education.forEach((degree: any) => {
            educationSheet.addRow([
              employee.user_id,
              degree.Institution || '',
              degree.Major || '',
              degree.Level || '',
              degree['Graduation Year'] || '',
              degree.GPA || ''
            ]);
          });
        }
      });

      // Skills sheet
      addHeaders(skillsSheet, [
        'Employee ID', 'Technical Skills', 'Business Skills'
      ]);

      data.forEach((employee) => {
        const skills = employee.structured_data?.['Skills & Tools'] || {};
        skillsSheet.addRow([
          employee.user_id,
          Array.isArray(skills['Technical skills']) ? skills['Technical skills'].join(', ') : '',
          Array.isArray(skills['Business/Soft skills']) ? skills['Business/Soft skills'].join(', ') : ''
        ]);
      });

      // Auto-size columns
      [identitySheet, employmentSheet, educationSheet, skillsSheet].forEach(sheet => {
        sheet.columns.forEach(column => {
          column.width = 15;
        });
      });

      // Generate buffer and download
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { 
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' 
      });
      
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      window.URL.revokeObjectURL(url);

      toast({
        title: "Export Successful",
        description: `Data exported to ${filename}`,
      });
    } catch (error) {
      console.error('Excel export error:', error);
      toast({
        title: "Export Failed",
        description: "Failed to export data to Excel",
        variant: "destructive",
      });
    }
  };

  return (
    <Button 
      onClick={exportToExcel}
      variant="outline"
      className="flex items-center gap-2"
    >
      <Download className="h-4 w-4" />
      Save to Excel
    </Button>
  );
};