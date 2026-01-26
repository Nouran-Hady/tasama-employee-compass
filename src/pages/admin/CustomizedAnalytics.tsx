import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Database, GitBranch, Table2 } from "lucide-react";
import { Link } from "react-router-dom";
import { AnalyticsChat } from "@/components/admin/AnalyticsChat";

const SCHEMA_DIAGRAM = `
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                              HR ANALYTICS STAR SCHEMA                                │
└─────────────────────────────────────────────────────────────────────────────────────┘

                              ┌──────────────────────┐
                              │   dim_skill_category │
                              ├──────────────────────┤
                              │ category_id (PK)     │
                              │ category_name        │
                              │ description          │
                              │ icon                 │
                              └──────────┬───────────┘
                                         │
                                         │ 1:N
                                         ▼
┌──────────────────────┐     ┌──────────────────────┐     ┌──────────────────────┐
│      dim_user        │     │      dim_skill       │     │    dim_location      │
├──────────────────────┤     ├──────────────────────┤     ├──────────────────────┤
│ user_id (PK)         │     │ skill_id (PK)        │     │ location_id (PK)     │
│ auth_user_id         │     │ skill_name           │     │ country              │
│ full_name            │     │ category_id (FK)     │     │ city                 │
│ email                │     │ description          │     │ area                 │
│ job_title            │     └──────────┬───────────┘     │ timezone             │
│ years_of_experience  │                │                 └──────────┬───────────┘
│ linkedin_url         │                │                            │
│ profile_photo_url    │                │                            │
└──────────┬───────────┘                │                            │
           │                            │                            │
           │                            │ 1:N                        │
           │ 1:N                        │                            │ 1:N
           │                            ▼                            │
           │            ┌───────────────────────────────┐            │
           └──────────► │       fact_user_skill         │ ◄──────────┘
                        ├───────────────────────────────┤
                        │ id (PK)                       │
                        │ user_id (FK → dim_user)       │
                        │ skill_id (FK → dim_skill)     │
                        │ location_id (FK → dim_location)│
                        │ proficiency_level (1-5)       │
                        │ years_of_experience           │
                        │ is_primary_skill              │
                        │ source                        │
                        │ extracted_at                  │
                        └───────────────────────────────┘

────────────────────────────────────────────────────────────────────────────────────────

                           ADDITIONAL DATA SOURCES

┌──────────────────────────────────────────────────────────────────────────────────────┐
│                              employee_results                                         │
├──────────────────────────────────────────────────────────────────────────────────────┤
│ id (PK)          │ user_id (FK)    │ structured_data (JSONB)  │ processing_status    │
├──────────────────┴─────────────────┴──────────────────────────┴──────────────────────┤
│ JSONB Structure:                                                                      │
│   ├─ 'Identity & Contact' → Full legal name, Work Email, Phone...                   │
│   ├─ 'Role & Employment' → Current job title, Current employer...                   │
│   ├─ 'Career History' (array) → Company, Title, Start date, End date...             │
│   ├─ 'Skills & Tools'                                                                │
│   │     ├─ 'Technical skills' (array) → { Skill, Proficiency (1-5) }                │
│   │     ├─ 'Business/Soft skills' (string array)                                     │
│   │     └─ 'Tools used' (string array)                                               │
│   ├─ 'Education & Credentials' → Degree, Field, University, Certifications          │
│   └─ 'Personal' → Nationality, Date of birth, Languages                             │
└──────────────────────────────────────────────────────────────────────────────────────┘
`;

const CustomizedAnalytics = () => {
  return (
    <div className="min-h-screen bg-secondary/20 py-8">
      <div className="container mx-auto px-4 space-y-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" asChild>
              <Link to="/admin">
                <ArrowLeft className="h-5 w-5" />
              </Link>
            </Button>
            <div>
              <h1 className="text-3xl font-bold flex items-center gap-2">
                <Database className="h-8 w-8 text-primary" />
                Customized Analytics
              </h1>
              <p className="text-muted-foreground mt-1">
                Explore the HR database schema and query your data with AI
              </p>
            </div>
          </div>
          <AnalyticsChat />
        </div>

        {/* Schema Info Cards */}
        <div className="grid md:grid-cols-3 gap-4">
          <Card className="border-primary/20 bg-primary/5">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <GitBranch className="h-4 w-4 text-primary" />
                Star Schema Design
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Optimized for fast analytical queries with fact and dimension tables
            </CardContent>
          </Card>
          
          <Card className="border-primary/20 bg-primary/5">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Table2 className="h-4 w-4 text-primary" />
                Fact Table
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              <code className="text-xs bg-muted px-1 py-0.5 rounded">fact_user_skill</code> tracks skills per employee with proficiency levels
            </CardContent>
          </Card>
          
          <Card className="border-primary/20 bg-primary/5">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Database className="h-4 w-4 text-primary" />
                JSONB Source
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              <code className="text-xs bg-muted px-1 py-0.5 rounded">employee_results</code> stores raw CV data for flexible querying
            </CardContent>
          </Card>
        </div>

        {/* Schema Diagram */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="h-5 w-5" />
              Database Schema Diagram
            </CardTitle>
            <CardDescription>
              This schema persists across your session. Use the AI Assistant to query this data.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="bg-muted/30 rounded-lg p-6 overflow-x-auto">
              <pre className="text-xs md:text-sm font-mono text-foreground whitespace-pre leading-relaxed">
                {SCHEMA_DIAGRAM}
              </pre>
            </div>
          </CardContent>
        </Card>

        {/* Query Examples */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Example Queries</CardTitle>
            <CardDescription>
              Try these natural language queries with the AI Assistant
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <h4 className="font-medium text-sm">Skills Analysis</h4>
                <ul className="text-sm text-muted-foreground space-y-1">
                  <li>• "Show me top 10 skills by employee count"</li>
                  <li>• "What tools are most commonly used?"</li>
                  <li>• "List employees with Python proficiency above 3"</li>
                </ul>
              </div>
              <div className="space-y-2">
                <h4 className="font-medium text-sm">Employee Insights</h4>
                <ul className="text-sm text-muted-foreground space-y-1">
                  <li>• "How many employees do we have?"</li>
                  <li>• "Show job title distribution"</li>
                  <li>• "Average years of experience by role"</li>
                </ul>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default CustomizedAnalytics;
