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
  Treemap,
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
} from "recharts";
import { Skeleton } from "@/components/ui/skeleton";
import { Sparkles, Users, Gem, Layers, GitMerge } from "lucide-react";

interface Employee {
  full_name: string;
  structured_data: any;
}

interface SkillDistribution {
  skill_name: string;
  user_count: number;
  category_name: string | null;
}

interface SkillsIntelligenceProps {
  employees: Employee[];
  skillDistribution: SkillDistribution[];
  isLoading: boolean;
}

const COLORS = [
  "hsl(var(--primary))",
  "hsl(210, 70%, 50%)",
  "hsl(150, 70%, 40%)",
  "hsl(45, 90%, 50%)",
  "hsl(280, 70%, 50%)",
  "hsl(0, 70%, 50%)",
  "hsl(180, 70%, 40%)",
  "hsl(330, 70%, 50%)",
];

const CATEGORY_COLORS: Record<string, string> = {
  'Technical': 'hsl(var(--primary))',
  'Business/Soft': 'hsl(150, 70%, 40%)',
  'Tools': 'hsl(210, 70%, 50%)',
  'Uncategorized': 'hsl(45, 90%, 50%)',
};

export const SkillsIntelligence = ({ employees, skillDistribution, isLoading }: SkillsIntelligenceProps) => {
  if (isLoading) {
    return (
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {[...Array(4)].map((_, i) => (
          <Card key={i}>
            <CardHeader>
              <Skeleton className="h-5 w-32" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-[200px] w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  // Top 10 skills
  const topSkills = skillDistribution.slice(0, 10);

  // Rare skills (fewer than 3 people)
  const rareSkills = skillDistribution.filter(s => s.user_count <= 2 && s.user_count > 0).slice(0, 10);

  // Category dominance
  const categoryStats: Record<string, number> = {};
  skillDistribution.forEach(skill => {
    const cat = skill.category_name || 'Uncategorized';
    categoryStats[cat] = (categoryStats[cat] || 0) + skill.user_count;
  });
  
  const categoryData = Object.entries(categoryStats)
    .map(([name, value]) => ({ name, value, fill: CATEGORY_COLORS[name] || COLORS[0] }))
    .sort((a, b) => b.value - a.value);

  // Skill combinations - find employees with both Python and LLM related skills
  const skillCombinations: Record<string, string[]> = {};
  const pythonLLMUsers: string[] = [];
  
  employees.forEach(emp => {
    const skillsAndTools = emp.structured_data?.['Skills & Tools'] || {};
    const allSkills: string[] = [];
    
    const technicalSkills = skillsAndTools['Technical skills'] || [];
    technicalSkills.forEach((skill: any) => {
      const skillName = typeof skill === 'object' ? (skill.Skill || skill.name) : skill;
      if (skillName) allSkills.push(skillName.toLowerCase());
    });
    
    const tools = skillsAndTools['Tools used'] || [];
    tools.forEach((tool: any) => {
      const toolName = typeof tool === 'string' ? tool : (tool?.name || tool?.Tool);
      if (toolName) allSkills.push(toolName.toLowerCase());
    });
    
    const hasPython = allSkills.some(s => s.includes('python'));
    const hasLLM = allSkills.some(s => s.includes('llm') || s.includes('gpt') || s.includes('langchain') || s.includes('openai'));
    
    if (hasPython && hasLLM) {
      pythonLLMUsers.push(emp.full_name);
    }
  });

  // Treemap data for skill categories
  const treemapData = categoryData.map((cat, idx) => ({
    name: cat.name,
    size: cat.value,
    fill: COLORS[idx % COLORS.length],
  }));

  // Radar chart data for category comparison
  const radarData = categoryData.map(cat => ({
    category: cat.name,
    employees: cat.value,
    fullMark: Math.max(...categoryData.map(c => c.value)),
  }));

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Sparkles className="h-5 w-5 text-primary" />
        <h2 className="text-xl font-semibold">Skills Intelligence</h2>
      </div>
      
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {/* Top 10 Skills - 3D-like Bar */}
        <Card className="lg:col-span-2 overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              Top 10 Most Popular Skills
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={topSkills}
                  margin={{ top: 20, right: 30, left: 10, bottom: 60 }}
                >
                  <defs>
                    {COLORS.map((color, idx) => (
                      <linearGradient key={idx} id={`gradient-${idx}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={color} stopOpacity={1} />
                        <stop offset="100%" stopColor={color} stopOpacity={0.6} />
                      </linearGradient>
                    ))}
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted/30" />
                  <XAxis
                    dataKey="skill_name"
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
                    formatter={(value: number) => [value, 'Employees']}
                  />
                  <Bar dataKey="user_count" radius={[8, 8, 0, 0]}>
                    {topSkills.map((_, idx) => (
                      <Cell key={idx} fill={`url(#gradient-${idx % COLORS.length})`} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Rare Skills */}
        <Card className="overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Gem className="h-4 w-4 text-amber-500" />
              Rare Skills (≤2 people)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 max-h-[260px] overflow-y-auto">
              {rareSkills.length > 0 ? (
                rareSkills.map((skill, idx) => (
                  <div key={idx} className="flex items-center justify-between p-2 rounded-lg bg-muted/50 hover:bg-muted transition-colors">
                    <span className="text-sm truncate flex-1">{skill.skill_name}</span>
                    <Badge variant="secondary" className="ml-2 bg-amber-500/10 text-amber-600 border-amber-500/20">
                      {skill.user_count} {skill.user_count === 1 ? 'person' : 'people'}
                    </Badge>
                  </div>
                ))
              ) : (
                <p className="text-muted-foreground text-sm text-center py-8">No rare skills found</p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Category Dominance - Pie Chart */}
        <Card className="overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Layers className="h-4 w-4 text-primary" />
              Skill Category Dominance
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <defs>
                    {categoryData.map((entry, idx) => (
                      <linearGradient key={idx} id={`pie-gradient-${idx}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor={COLORS[idx % COLORS.length]} stopOpacity={1} />
                        <stop offset="100%" stopColor={COLORS[idx % COLORS.length]} stopOpacity={0.7} />
                      </linearGradient>
                    ))}
                  </defs>
                  <Pie
                    data={categoryData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    innerRadius={40}
                    paddingAngle={2}
                    label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                    labelLine={false}
                  >
                    {categoryData.map((_, idx) => (
                      <Cell key={idx} fill={`url(#pie-gradient-${idx})`} stroke="hsl(var(--background))" strokeWidth={2} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(var(--background))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Radar Chart for Categories */}
        <Card className="overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Layers className="h-4 w-4 text-primary" />
              Category Comparison Radar
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarData}>
                  <PolarGrid className="stroke-muted/50" />
                  <PolarAngleAxis dataKey="category" tick={{ fontSize: 10 }} />
                  <PolarRadiusAxis tick={{ fontSize: 9 }} />
                  <Radar
                    name="Employees"
                    dataKey="employees"
                    stroke="hsl(var(--primary))"
                    fill="hsl(var(--primary))"
                    fillOpacity={0.5}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(var(--background))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px',
                    }}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Skill Combinations */}
        <Card className="overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <GitMerge className="h-4 w-4 text-primary" />
              Python + LLM Experts
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 max-h-[230px] overflow-y-auto">
              {pythonLLMUsers.length > 0 ? (
                <>
                  <div className="flex items-center gap-2 mb-3">
                    <Badge className="bg-primary/10 text-primary border-primary/20">
                      {pythonLLMUsers.length} employees
                    </Badge>
                    <span className="text-xs text-muted-foreground">have both skills</span>
                  </div>
                  {pythonLLMUsers.map((name, idx) => (
                    <div key={idx} className="flex items-center gap-2 p-2 rounded-lg bg-primary/5">
                      <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-medium text-sm">
                        {name.charAt(0).toUpperCase()}
                      </div>
                      <span className="text-sm">{name}</span>
                    </div>
                  ))}
                </>
              ) : (
                <p className="text-muted-foreground text-sm text-center py-8">
                  No employees with Python + LLM combination found
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
