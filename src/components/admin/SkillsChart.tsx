import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { Skeleton } from "@/components/ui/skeleton";

interface SkillDistribution {
  skill_name: string;
  user_count: number;
  category_name: string | null;
}

interface CategoryDistribution {
  category_name: string;
  skill_count: number;
}

interface SkillsChartProps {
  skillDistribution: SkillDistribution[];
  categoryDistribution: CategoryDistribution[];
  isLoading: boolean;
}

const COLORS = [
  'hsl(var(--primary))',
  'hsl(221, 83%, 53%)',
  'hsl(262, 83%, 58%)',
  'hsl(316, 70%, 50%)',
  'hsl(24, 95%, 53%)',
  'hsl(142, 71%, 45%)',
  'hsl(47, 95%, 53%)',
  'hsl(199, 89%, 48%)'
];

export const SkillsChart = ({ skillDistribution, categoryDistribution, isLoading }: SkillsChartProps) => {
  const chartConfig = {
    user_count: {
      label: "Employees",
      color: "hsl(var(--primary))"
    },
    skill_count: {
      label: "Skills",
      color: "hsl(var(--primary))"
    }
  };

  if (isLoading) {
    return (
      <div className="grid lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-4 w-60" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-64 w-full" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-4 w-60" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-64 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  const topSkills = skillDistribution.slice(0, 8);
  const hasSkillData = topSkills.some(s => s.user_count > 0);
  const hasCategoryData = categoryDistribution.length > 0;

  return (
    <div className="grid lg:grid-cols-2 gap-6">
      {/* Skills Bar Chart */}
      <Card>
        <CardHeader>
          <CardTitle>Top Skills</CardTitle>
          <CardDescription>
            {hasSkillData 
              ? 'Most common skills among employees' 
              : 'Skills available in the system'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {topSkills.length > 0 ? (
            <ChartContainer config={chartConfig} className="h-64">
              <BarChart data={topSkills} layout="vertical" margin={{ left: 0, right: 20 }}>
                <XAxis type="number" />
                <YAxis 
                  type="category" 
                  dataKey="skill_name" 
                  width={100}
                  tick={{ fontSize: 12 }}
                />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar 
                  dataKey="user_count" 
                  fill="hsl(var(--primary))" 
                  radius={[0, 4, 4, 0]}
                  name="Employees"
                />
              </BarChart>
            </ChartContainer>
          ) : (
            <div className="h-64 flex items-center justify-center text-muted-foreground">
              No skills data available
            </div>
          )}
        </CardContent>
      </Card>

      {/* Category Pie Chart */}
      <Card>
        <CardHeader>
          <CardTitle>Skill Categories</CardTitle>
          <CardDescription>Distribution of skills by category</CardDescription>
        </CardHeader>
        <CardContent>
          {hasCategoryData ? (
            <ChartContainer config={chartConfig} className="h-64">
              <PieChart>
                <Pie
                  data={categoryDistribution}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  outerRadius={80}
                  dataKey="skill_count"
                  nameKey="category_name"
                  label={({ category_name, percent }) => 
                    `${category_name} (${(percent * 100).toFixed(0)}%)`
                  }
                >
                  {categoryDistribution.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <ChartTooltip content={<ChartTooltipContent />} />
              </PieChart>
            </ChartContainer>
          ) : (
            <div className="h-64 flex items-center justify-center text-muted-foreground">
              No category data available
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
