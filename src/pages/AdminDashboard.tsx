import { Button } from "@/components/ui/button";
import { Settings, Download, RefreshCw, Shield, BarChart3, Bookmark, User } from "lucide-react";
import { useAdminAnalytics } from "@/hooks/useAdminAnalytics";
import { StatsCards } from "@/components/admin/StatsCards";
import { SkillsChart } from "@/components/admin/SkillsChart";
import { EmployeeTable } from "@/components/admin/EmployeeTable";
import { AnalyticsChat } from "@/components/admin/AnalyticsChat";
import { InsightsCards } from "@/components/admin/InsightsCards";
import { ExperienceAnalytics } from "@/components/admin/ExperienceAnalytics";
import { SkillsIntelligence } from "@/components/admin/SkillsIntelligence";
import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";

const AdminDashboard = () => {
  const { userRole } = useAuth();
  const { 
    stats, 
    skillDistribution, 
    categoryDistribution, 
    employees, 
    isLoading, 
    error,
    refetch 
  } = useAdminAnalytics();

  const isAdmin = userRole === 'admin';

  return (
    <div className="min-h-screen bg-secondary/20 py-8">
      <div className="container mx-auto px-4 space-y-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center">
          <div>
            <h1 className="text-3xl font-bold mb-2">HR Dashboard</h1>
            <p className="text-muted-foreground">
              Monitor employee profiles, skills, and onboarding progress
            </p>
          </div>
          <div className="flex items-center gap-3 mt-4 md:mt-0 flex-wrap">
            <AnalyticsChat />
            <Button variant="outline" size="sm" asChild>
              <Link to="/admin/profile">
                <User className="h-4 w-4 mr-2" />
                My Profile
              </Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link to="/admin/saved">
                <Bookmark className="h-4 w-4 mr-2" />
                Saved
              </Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link to="/admin/analytics">
                <BarChart3 className="h-4 w-4 mr-2" />
                Schema
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={refetch} disabled={isLoading}>
              <RefreshCw className={`h-4 w-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Button variant="outline" size="sm">
              <Settings className="h-4 w-4 mr-2" />
              Settings
            </Button>
            <Button variant="outline" size="sm">
              <Download className="h-4 w-4 mr-2" />
              Export
            </Button>
            {isAdmin && (
              <Button size="sm" asChild className="bg-gradient-primary">
                <Link to="/admin/users">
                  <Shield className="h-4 w-4 mr-2" />
                  Manage Users
                </Link>
              </Button>
            )}
          </div>
        </div>

        {/* Error State */}
        {error && (
          <div className="bg-destructive/10 text-destructive rounded-lg p-4">
            <p className="font-medium">Error loading analytics</p>
            <p className="text-sm">{error}</p>
          </div>
        )}

        {/* Insights Cards */}
        <InsightsCards employees={employees} isLoading={isLoading} />

        {/* Stats Cards */}
        <StatsCards stats={stats} isLoading={isLoading} />

        {/* Experience & Level Analytics */}
        <ExperienceAnalytics employees={employees} isLoading={isLoading} />

        {/* Skills Intelligence */}
        <SkillsIntelligence 
          employees={employees} 
          skillDistribution={skillDistribution}
          isLoading={isLoading} 
        />

        {/* Charts */}
        <SkillsChart 
          skillDistribution={skillDistribution}
          categoryDistribution={categoryDistribution}
          isLoading={isLoading}
        />

        {/* Employee Table */}
        <EmployeeTable employees={employees} isLoading={isLoading} onRefresh={refetch} />
      </div>
    </div>
  );
};

export default AdminDashboard;
