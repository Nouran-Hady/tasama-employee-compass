import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TrendingUp, TrendingDown, Users, Clock, Award, Briefcase } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

interface InsightsCardsProps {
  employees: Array<{
    processing_status: string | null;
    created_at: string;
    job_title: string | null;
    skill_count: number;
  }>;
  isLoading: boolean;
}

export const InsightsCards = ({ employees, isLoading }: InsightsCardsProps) => {
  if (isLoading) {
    return (
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {[...Array(4)].map((_, i) => (
          <Card key={i}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-4" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-8 w-16" />
              <Skeleton className="h-3 w-32 mt-2" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  // Calculate insights
  const now = new Date();
  const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const oneMonthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const newThisWeek = employees.filter(
    e => new Date(e.created_at) >= oneWeekAgo
  ).length;

  const newThisMonth = employees.filter(
    e => new Date(e.created_at) >= oneMonthAgo
  ).length;

  const completedProfiles = employees.filter(
    e => e.processing_status === 'completed' || e.processing_status === 'processed'
  ).length;

  const completionRate = employees.length > 0 
    ? Math.round((completedProfiles / employees.length) * 100) 
    : 0;

  const avgSkills = employees.length > 0
    ? Math.round(employees.reduce((sum, e) => sum + e.skill_count, 0) / employees.length)
    : 0;

  // Count unique job titles
  const jobTitles = new Set(employees.filter(e => e.job_title).map(e => e.job_title));
  const uniqueRoles = jobTitles.size;

  // Pending reviews
  const pendingReviews = employees.filter(
    e => e.processing_status === 'pending' || e.processing_status === 'processing'
  ).length;

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">New This Week</CardTitle>
          <Users className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{newThisWeek}</div>
          <p className="text-xs text-muted-foreground flex items-center gap-1">
            {newThisMonth > 0 && (
              <>
                <TrendingUp className="h-3 w-3 text-primary" />
                {newThisMonth} new this month
              </>
            )}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Completion Rate</CardTitle>
          <Award className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{completionRate}%</div>
          <p className="text-xs text-muted-foreground">
            {completedProfiles} of {employees.length} profiles complete
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Avg Skills/Employee</CardTitle>
          <TrendingUp className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{avgSkills}</div>
          <p className="text-xs text-muted-foreground">
            {uniqueRoles} unique job roles
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Pending Review</CardTitle>
          <Clock className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{pendingReviews}</div>
          <p className="text-xs text-muted-foreground">
            {pendingReviews > 0 ? (
              <span className="flex items-center gap-1">
                <TrendingDown className="h-3 w-3 text-destructive" />
                Requires attention
              </span>
            ) : (
              "All caught up!"
            )}
          </p>
        </CardContent>
      </Card>
    </div>
  );
};
