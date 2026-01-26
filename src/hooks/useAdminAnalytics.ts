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

      // Fetch skill distribution with category info
      const { data: skillsData, error: skillsError } = await supabase
        .from('dim_skill')
        .select(`
          skill_id,
          skill_name,
          dim_skill_category (
            category_name
          )
        `);

      if (skillsError) throw skillsError;

      // Fetch fact_user_skill counts
      const { data: factData, error: factError } = await supabase
        .from('fact_user_skill')
        .select('skill_id');

      if (factError) throw factError;

      // Count users per skill
      const skillCounts: Record<string, number> = {};
      factData?.forEach(f => {
        skillCounts[f.skill_id] = (skillCounts[f.skill_id] || 0) + 1;
      });

      const distribution = skillsData?.map(s => ({
        skill_name: s.skill_name,
        user_count: skillCounts[s.skill_id] || 0,
        category_name: (s.dim_skill_category as any)?.category_name || null
      })) || [];

      setSkillDistribution(distribution.sort((a, b) => b.user_count - a.user_count));

      // Calculate category distribution
      const { data: categoriesData, error: categoriesError } = await supabase
        .from('dim_skill_category')
        .select('category_id, category_name');

      if (categoriesError) throw categoriesError;

      const { data: skillsByCat, error: skillsByCatError } = await supabase
        .from('dim_skill')
        .select('category_id');

      if (skillsByCatError) throw skillsByCatError;

      const catCounts: Record<string, number> = {};
      skillsByCat?.forEach(s => {
        if (s.category_id) {
          catCounts[s.category_id] = (catCounts[s.category_id] || 0) + 1;
        }
      });

      const catDistribution = categoriesData?.map(c => ({
        category_name: c.category_name,
        skill_count: catCounts[c.category_id] || 0
      })) || [];

      setCategoryDistribution(catDistribution.sort((a, b) => b.skill_count - a.skill_count));

      // Build employee list from profiles + results
      // Match profiles with results and extract data
      const employeeList: Employee[] = profilesData?.map(p => {
        const result = resultsData?.find(r => r.user_id === p.user_id);
        const structuredData = result?.structured_data as any;
        
        // Extract name from various sources
        const personalInfo = structuredData?.['Personal Information'] || structuredData?.['Personal'] || {};
        const nameFromCV = personalInfo['Full name'] || personalInfo['CV Name'];
        const displayName = p.full_name || p.username || nameFromCV || 'Unknown';
        
        // Extract email from structured data if available
        const emailFromCV = personalInfo['Email'] || personalInfo['Contact email'];
        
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
          email: emailFromCV || null,
          job_title: personalInfo['Current job title'] || null,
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
