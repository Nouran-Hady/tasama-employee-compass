import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';

interface EmployeeStats {
  totalEmployees: number;
  completedProfiles: number;
  pendingReview: number;
  needAttention: number;
}

interface SkillDistribution {
  skill_name: string;
  user_count: number;
  category_name: string | null;
}

interface CategoryDistribution {
  category_name: string;
  skill_count: number;
}

interface Employee {
  id: string;
  user_id: string;
  full_name: string;
  email: string | null;
  job_title: string | null;
  created_at: string;
  processing_status: string | null;
  skill_count: number;
  structured_data: any;
}

export const useAdminAnalytics = () => {
  const [stats, setStats] = useState<EmployeeStats>({
    totalEmployees: 0,
    completedProfiles: 0,
    pendingReview: 0,
    needAttention: 0
  });
  const [skillDistribution, setSkillDistribution] = useState<SkillDistribution[]>([]);
  const [categoryDistribution, setCategoryDistribution] = useState<CategoryDistribution[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAnalytics = async () => {
    setIsLoading(true);
    setError(null);

    try {
      // Fetch profiles (actual employee data)
      const { data: profilesData, error: profilesError } = await supabase
        .from('profiles')
        .select('*');

      if (profilesError) throw profilesError;

      // Fetch employee results for status breakdown
      const { data: resultsData, error: resultsError } = await supabase
        .from('employee_results')
        .select('*');

      if (resultsError) throw resultsError;

      // Calculate stats based on profiles and results
      const total = profilesData?.length || 0;
      const completed = resultsData?.filter(r => 
        r.processing_status === 'completed' || r.processing_status === 'processed'
      ).length || 0;
      const pending = resultsData?.filter(r => r.processing_status === 'pending').length || 0;
      const processing = resultsData?.filter(r => r.processing_status === 'processing').length || 0;

      setStats({
        totalEmployees: total,
        completedProfiles: completed,
        pendingReview: pending,
        needAttention: Math.max(0, total - completed - pending - processing)
      });

      // Build skill distribution dynamically from employee_results structured_data
      // Track which employees have each skill to avoid double-counting
      const skillAggregation: Record<string, { employees: Set<string>; category: string }> = {};
      
      resultsData?.forEach(result => {
        const structuredData = result.structured_data as any;
        const skillsAndTools = structuredData?.['Skills & Tools'] || {};
        const employeeId = result.user_id;
        
        // Technical skills
        const technicalSkills = skillsAndTools['Technical skills'] || [];
        technicalSkills.forEach((skill: any) => {
          const skillName = typeof skill === 'object' ? (skill.Skill || skill.name || skill.skill_name) : skill;
          if (skillName) {
            const normalizedName = skillName.trim();
            if (!skillAggregation[normalizedName]) {
              skillAggregation[normalizedName] = { employees: new Set(), category: 'Technical' };
            }
            skillAggregation[normalizedName].employees.add(employeeId);
          }
        });
        
        // Business/Soft skills
        const softSkills = skillsAndTools['Business/Soft skills'] || [];
        softSkills.forEach((skill: any) => {
          const skillName = typeof skill === 'string' ? skill : (skill?.name || skill?.Skill);
          if (skillName) {
            const normalizedName = skillName.trim();
            if (!skillAggregation[normalizedName]) {
              skillAggregation[normalizedName] = { employees: new Set(), category: 'Business/Soft' };
            }
            skillAggregation[normalizedName].employees.add(employeeId);
          }
        });
        
        // Tools used
        const toolsUsed = skillsAndTools['Tools used'] || [];
        toolsUsed.forEach((tool: any) => {
          const toolName = typeof tool === 'string' ? tool : (tool?.name || tool?.Tool);
          if (toolName) {
            const normalizedName = toolName.trim();
            if (!skillAggregation[normalizedName]) {
              skillAggregation[normalizedName] = { employees: new Set(), category: 'Tools' };
            }
            skillAggregation[normalizedName].employees.add(employeeId);
          }
        });
      });
      
      const distribution = Object.entries(skillAggregation)
        .map(([skill_name, data]) => ({
          skill_name,
          user_count: data.employees.size, // Count unique employees, not occurrences
          category_name: data.category
        }))
        .sort((a, b) => b.user_count - a.user_count);

      setSkillDistribution(distribution);

      // Calculate category distribution dynamically from skill aggregation
      const categoryAggregation: Record<string, number> = {};
      distribution.forEach(skill => {
        const category = skill.category_name || 'Uncategorized';
        categoryAggregation[category] = (categoryAggregation[category] || 0) + 1;
      });

      const catDistribution = Object.entries(categoryAggregation)
        .map(([category_name, skill_count]) => ({
          category_name,
          skill_count
        }))
        .sort((a, b) => b.skill_count - a.skill_count);

      setCategoryDistribution(catDistribution);

      // Build employee list from profiles + results
      // Match profiles with results and extract data
      const employeeList: Employee[] = profilesData?.map(p => {
        const result = resultsData?.find(r => r.user_id === p.user_id);
        const structuredData = result?.structured_data as any;
        
        // Extract name from various sources
        const personalInfo = structuredData?.['Personal Information'] || structuredData?.['Personal'] || {};
        const roleEmployment = structuredData?.['Role & Employment'] || {};
        const nameFromCV = personalInfo['Full name'] || personalInfo['CV Name'];
        const displayName = p.full_name || p.username || nameFromCV || 'Unknown';
        
        // Extract email from structured data if available
        const emailFromCV = personalInfo['Email'] || personalInfo['Contact email'];
        
        // Extract job title from Role & Employment section (correct path)
        const jobTitle = roleEmployment['Current job title'] || personalInfo['Current job title'] || null;
        
        // Extract skills count from structured_data - check actual path: Skills & Tools -> Technical skills
        const skillsAndTools = structuredData?.['Skills & Tools'] || {};
        const technicalSkills = skillsAndTools['Technical skills'] || [];
        const softSkills = skillsAndTools['Business/Soft skills'] || [];
        const toolsUsed = skillsAndTools['Tools used'] || [];
        
        // Count all skills
        const totalSkills = (Array.isArray(technicalSkills) ? technicalSkills.length : 0) +
                           (Array.isArray(softSkills) ? softSkills.length : 0) +
                           (Array.isArray(toolsUsed) ? toolsUsed.length : 0);
        
        return {
          id: p.id,
          user_id: p.user_id,
          full_name: displayName,
          email: (p as any).email || emailFromCV || null,
          job_title: jobTitle !== 'Not Provided' ? jobTitle : null,
          created_at: p.created_at,
          processing_status: result?.processing_status || 'not_started',
          skill_count: totalSkills,
          structured_data: structuredData
        };
      }) || [];

      setEmployees(employeeList);

    } catch (err) {
      console.error('Error fetching analytics:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch analytics');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, []);

  return {
    stats,
    skillDistribution,
    categoryDistribution,
    employees,
    isLoading,
    error,
    refetch: fetchAnalytics
  };
};
