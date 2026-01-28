import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
  PieChart,
  Pie,
  RadialBarChart,
  RadialBar,
  AreaChart,
  Area,
} from "recharts";
import { Skeleton } from "@/components/ui/skeleton";
import { TrendingUp, Award, Target, Users, Briefcase } from "lucide-react";

interface ExperienceAnalyticsProps {
  employees: Array<{
    full_name: string;
    structured_data: any;
  }>;
  isLoading: boolean;
}

const COLORS = [
  "hsl(var(--primary))",
  "hsl(210, 70%, 50%)",
  "hsl(150, 70%, 40%)",
  "hsl(45, 90%, 50%)",
  "hsl(280, 70%, 50%)",
  "hsl(0, 70%, 50%)",
];

export const ExperienceAnalytics = ({ employees, isLoading }: ExperienceAnalyticsProps) => {
  if (isLoading) {
    return (
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {[...Array(3)].map((_, i) => (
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

  // Calculate skill count distribution (how many skills per employee)
  const skillCountDistribution: Record<string, number> = {
    '1-5 skills': 0,
    '6-10 skills': 0,
    '11-20 skills': 0,
    '21-30 skills': 0,
    '30+ skills': 0,
  };

  // Calculate category distribution per employee
  const employeeSkillData: Array<{
    name: string;
    technical: number;
    soft: number;
    tools: number;
    total: number;
  }> = [];

  // Top skill breadth employees
  const skillBreadthRanking: Array<{ name: string; skillCount: number }> = [];

  employees.forEach(emp => {
    const skillsAndTools = emp.structured_data?.['Skills & Tools'] || {};
    const technicalSkills = skillsAndTools['Technical skills'] || [];
    const softSkills = skillsAndTools['Business/Soft skills'] || [];
    const toolsUsed = skillsAndTools['Tools used'] || [];
    
    const techCount = Array.isArray(technicalSkills) ? technicalSkills.length : 0;
    const softCount = Array.isArray(softSkills) ? softSkills.length : 0;
    const toolsCount = Array.isArray(toolsUsed) ? toolsUsed.length : 0;
    const totalSkills = techCount + softCount + toolsCount;

    // Skill count distribution
    if (totalSkills >= 1 && totalSkills <= 5) skillCountDistribution['1-5 skills']++;
    else if (totalSkills >= 6 && totalSkills <= 10) skillCountDistribution['6-10 skills']++;
    else if (totalSkills >= 11 && totalSkills <= 20) skillCountDistribution['11-20 skills']++;
    else if (totalSkills >= 21 && totalSkills <= 30) skillCountDistribution['21-30 skills']++;
    else if (totalSkills > 30) skillCountDistribution['30+ skills']++;

    // Employee skill data
    if (totalSkills > 0) {
      employeeSkillData.push({
        name: emp.full_name?.length > 10 ? emp.full_name.slice(0, 10) + '...' : emp.full_name,
        technical: techCount,
        soft: softCount,
        tools: toolsCount,
        total: totalSkills,
      });

      skillBreadthRanking.push({
        name: emp.full_name || 'Unknown',
        skillCount: totalSkills,
      });
    }
  });

  // Sort employee skill data by total
  const sortedEmployeeData = employeeSkillData.sort((a, b) => b.total - a.total).slice(0, 8);

  // Sort breadth ranking
  const topBreadth = skillBreadthRanking.sort((a, b) => b.skillCount - a.skillCount).slice(0, 5);

  // Pie chart data for skill distribution
  const skillDistributionPie = Object.entries(skillCountDistribution)
    .filter(([_, count]) => count > 0)
    .map(([range, count], idx) => ({
      name: range,
      value: count,
      fill: COLORS[idx % COLORS.length],
    }));

  // Calculate totals for radial chart
  const totalTechnical = employeeSkillData.reduce((sum, emp) => sum + emp.technical, 0);
  const totalSoft = employeeSkillData.reduce((sum, emp) => sum + emp.soft, 0);
  const totalTools = employeeSkillData.reduce((sum, emp) => sum + emp.tools, 0);

  const categoryTotals = [
    { name: 'Technical', value: totalTechnical, fill: COLORS[0] },
    { name: 'Business/Soft', value: totalSoft, fill: COLORS[2] },
    { name: 'Tools', value: totalTools, fill: COLORS[1] },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Target className="h-5 w-5 text-primary" />
        <h2 className="text-xl font-semibold">Experience & Level Analytics</h2>
      </div>
      
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {/* Employee Skill Breakdown - Stacked Bar */}
        <Card className="lg:col-span-2 overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              Employee Skill Breakdown
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={sortedEmployeeData}
                  margin={{ top: 20, right: 30, left: 10, bottom: 60 }}
                >
                  <defs>
                    <linearGradient id="technicalGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={COLORS[0]} stopOpacity={1} />
                      <stop offset="100%" stopColor={COLORS[0]} stopOpacity={0.7} />
                    </linearGradient>
                    <linearGradient id="softGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={COLORS[2]} stopOpacity={1} />
                      <stop offset="100%" stopColor={COLORS[2]} stopOpacity={0.7} />
                    </linearGradient>
                    <linearGradient id="toolsGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={COLORS[1]} stopOpacity={1} />
                      <stop offset="100%" stopColor={COLORS[1]} stopOpacity={0.7} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted/30" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10 }}
                    angle={-45}
                    textAnchor="end"
                    height={60}
                    interval={0}
                  />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(var(--background))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="technical" name="Technical" stackId="a" fill="url(#technicalGrad)" />
                  <Bar dataKey="soft" name="Business/Soft" stackId="a" fill="url(#softGrad)" />
                  <Bar dataKey="tools" name="Tools" stackId="a" fill="url(#toolsGrad)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Skill Count Distribution - Pie */}
        <Card className="overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Award className="h-4 w-4 text-primary" />
              Skills Per Employee
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <defs>
                    {skillDistributionPie.map((_, idx) => (
                      <linearGradient key={idx} id={`exp-pie-${idx}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor={COLORS[idx % COLORS.length]} stopOpacity={1} />
                        <stop offset="100%" stopColor={COLORS[idx % COLORS.length]} stopOpacity={0.7} />
                      </linearGradient>
                    ))}
                  </defs>
                  <Pie
                    data={skillDistributionPie}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    innerRadius={45}
                    paddingAngle={3}
                    label={({ name, value }) => `${value}`}
                  >
                    {skillDistributionPie.map((_, idx) => (
                      <Cell key={idx} fill={`url(#exp-pie-${idx})`} stroke="hsl(var(--background))" strokeWidth={2} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(var(--background))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px',
                    }}
                    formatter={(value: number) => [`${value} employees`, 'Count']}
                  />
                  <Legend wrapperStyle={{ fontSize: 10 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Category Totals - Radial Bar */}
        <Card className="overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" />
              Total Skills by Category
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <RadialBarChart
                  cx="50%"
                  cy="50%"
                  innerRadius="25%"
                  outerRadius="90%"
                  data={categoryTotals}
                  startAngle={180}
                  endAngle={-180}
                >
                  <RadialBar
                    background
                    dataKey="value"
                    label={{ position: 'insideStart', fill: '#fff', fontSize: 10, fontWeight: 'bold' }}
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

        {/* Top Skill Breadth - Leaderboard */}
        <Card className="lg:col-span-2 overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-primary" />
              Most Versatile Employees (Skill Breadth)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {topBreadth.length > 0 ? (
                topBreadth.map((emp, idx) => (
                  <div key={idx} className="flex items-center gap-3">
                    <div className={`
                      h-8 w-8 rounded-full flex items-center justify-center font-bold text-sm
                      ${idx === 0 ? 'bg-amber-500/20 text-amber-500' : 
                        idx === 1 ? 'bg-gray-400/20 text-gray-500' :
                        idx === 2 ? 'bg-orange-600/20 text-orange-600' :
                        'bg-muted text-muted-foreground'}
                    `}>
                      {idx + 1}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium truncate max-w-[200px]">{emp.name}</span>
                        <Badge variant="secondary" className="bg-primary/10 text-primary border-primary/20">
                          {emp.skillCount} skills
                        </Badge>
                      </div>
                      <div className="mt-1 h-2 rounded-full bg-muted overflow-hidden">
                        <div 
                          className="h-full rounded-full bg-gradient-to-r from-primary to-primary/60 transition-all duration-500"
                          style={{ width: `${Math.min((emp.skillCount / (topBreadth[0]?.skillCount || 1)) * 100, 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-muted-foreground text-sm text-center py-8">No employee data available</p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
