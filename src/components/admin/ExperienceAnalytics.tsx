import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  Cell,
  Tooltip,
  Legend,
  RadialBarChart,
  RadialBar,
} from "recharts";
import { Skeleton } from "@/components/ui/skeleton";
import { TrendingUp, Award, Target } from "lucide-react";

interface ExperienceAnalyticsProps {
  employees: Array<{
    structured_data: any;
  }>;
  isLoading: boolean;
}

const GRADIENT_COLORS = [
  { start: "hsl(var(--primary))", end: "hsl(var(--primary)/0.6)" },
  { start: "hsl(210, 70%, 50%)", end: "hsl(210, 70%, 70%)" },
  { start: "hsl(150, 70%, 40%)", end: "hsl(150, 70%, 60%)" },
  { start: "hsl(45, 90%, 50%)", end: "hsl(45, 90%, 70%)" },
  { start: "hsl(280, 70%, 50%)", end: "hsl(280, 70%, 70%)" },
];

const PROFICIENCY_COLORS = {
  Beginner: "hsl(45, 90%, 50%)",
  Intermediate: "hsl(210, 70%, 50%)",
  Advanced: "hsl(150, 70%, 40%)",
  Expert: "hsl(var(--primary))",
};

export const ExperienceAnalytics = ({ employees, isLoading }: ExperienceAnalyticsProps) => {
  if (isLoading) {
    return (
      <div className="grid gap-6 md:grid-cols-2">
        {[...Array(2)].map((_, i) => (
          <Card key={i}>
            <CardHeader>
              <Skeleton className="h-5 w-32" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-[250px] w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  // Calculate skill maturity distribution
  const skillMaturity: Record<string, { beginner: number; intermediate: number; advanced: number; expert: number }> = {};
  
  employees.forEach(emp => {
    const skillsAndTools = emp.structured_data?.['Skills & Tools'] || {};
    const technicalSkills = skillsAndTools['Technical skills'] || [];
    
    technicalSkills.forEach((skill: any) => {
      if (typeof skill === 'object') {
        const skillName = skill.Skill || skill.name || 'Unknown';
        const proficiency = skill['Proficiency (1-5)'] || skill.Proficiency || skill.proficiency || 3;
        
        if (!skillMaturity[skillName]) {
          skillMaturity[skillName] = { beginner: 0, intermediate: 0, advanced: 0, expert: 0 };
        }
        
        if (proficiency <= 2) skillMaturity[skillName].beginner++;
        else if (proficiency === 3) skillMaturity[skillName].intermediate++;
        else if (proficiency === 4) skillMaturity[skillName].advanced++;
        else skillMaturity[skillName].expert++;
      }
    });
  });

  // Get top skills by total users for maturity chart
  const maturityData = Object.entries(skillMaturity)
    .map(([skill, levels]) => ({
      skill: skill.length > 12 ? skill.slice(0, 12) + '...' : skill,
      fullSkill: skill,
      ...levels,
      total: levels.beginner + levels.intermediate + levels.advanced + levels.expert,
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 8);

  // Calculate average experience per category
  const categoryExperience: Record<string, { totalExp: number; count: number }> = {};
  
  employees.forEach(emp => {
    const skillsAndTools = emp.structured_data?.['Skills & Tools'] || {};
    const technicalSkills = skillsAndTools['Technical skills'] || [];
    
    technicalSkills.forEach((skill: any) => {
      if (typeof skill === 'object') {
        const exp = skill['Years of Experience'] || skill.experience || 0;
        const category = 'Technical';
        
        if (!categoryExperience[category]) {
          categoryExperience[category] = { totalExp: 0, count: 0 };
        }
        categoryExperience[category].totalExp += parseFloat(exp) || 0;
        categoryExperience[category].count++;
      }
    });
    
    const softSkills = skillsAndTools['Business/Soft skills'] || [];
    if (softSkills.length > 0) {
      if (!categoryExperience['Business/Soft']) {
        categoryExperience['Business/Soft'] = { totalExp: 0, count: 0 };
      }
      categoryExperience['Business/Soft'].count += softSkills.length;
    }
    
    const tools = skillsAndTools['Tools used'] || [];
    if (tools.length > 0) {
      if (!categoryExperience['Tools']) {
        categoryExperience['Tools'] = { totalExp: 0, count: 0 };
      }
      categoryExperience['Tools'].count += tools.length;
    }
  });

  // Radial bar data for category dominance
  const radialData = Object.entries(categoryExperience).map(([category, data], idx) => ({
    name: category,
    value: data.count,
    fill: Object.values(PROFICIENCY_COLORS)[idx % 4],
  }));

  // Overall proficiency distribution
  const overallProficiency = { beginner: 0, intermediate: 0, advanced: 0, expert: 0 };
  Object.values(skillMaturity).forEach(levels => {
    overallProficiency.beginner += levels.beginner;
    overallProficiency.intermediate += levels.intermediate;
    overallProficiency.advanced += levels.advanced;
    overallProficiency.expert += levels.expert;
  });

  const proficiencyData = [
    { level: 'Beginner', count: overallProficiency.beginner, fill: PROFICIENCY_COLORS.Beginner },
    { level: 'Intermediate', count: overallProficiency.intermediate, fill: PROFICIENCY_COLORS.Intermediate },
    { level: 'Advanced', count: overallProficiency.advanced, fill: PROFICIENCY_COLORS.Advanced },
    { level: 'Expert', count: overallProficiency.expert, fill: PROFICIENCY_COLORS.Expert },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Target className="h-5 w-5 text-primary" />
        <h2 className="text-xl font-semibold">Experience & Level Analytics</h2>
      </div>
      
      <div className="grid gap-6 md:grid-cols-2">
        {/* Skill Maturity Stacked Bar */}
        <Card className="overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Award className="h-4 w-4 text-primary" />
              Skill Maturity Distribution
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={maturityData}
                  layout="vertical"
                  margin={{ top: 10, right: 30, left: 10, bottom: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted/30" />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis dataKey="skill" type="category" tick={{ fontSize: 10 }} width={80} />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'hsl(var(--background))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px',
                    }}
                    formatter={(value: number, name: string) => [value, name.charAt(0).toUpperCase() + name.slice(1)]}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="beginner" stackId="a" fill={PROFICIENCY_COLORS.Beginner} name="Beginner" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="intermediate" stackId="a" fill={PROFICIENCY_COLORS.Intermediate} name="Intermediate" />
                  <Bar dataKey="advanced" stackId="a" fill={PROFICIENCY_COLORS.Advanced} name="Advanced" />
                  <Bar dataKey="expert" stackId="a" fill={PROFICIENCY_COLORS.Expert} name="Expert" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Overall Proficiency Radial */}
        <Card className="overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" />
              Overall Skill Levels
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <RadialBarChart
                  cx="50%"
                  cy="50%"
                  innerRadius="20%"
                  outerRadius="90%"
                  data={proficiencyData}
                  startAngle={180}
                  endAngle={0}
                >
                  <RadialBar
                    label={{ position: 'insideStart', fill: '#fff', fontSize: 11 }}
                    background
                    dataKey="count"
                  />
                  <Legend
                    iconSize={10}
                    layout="horizontal"
                    verticalAlign="bottom"
                    wrapperStyle={{ fontSize: 11 }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(var(--background))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px',
                    }}
                  />
                </RadialBarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
