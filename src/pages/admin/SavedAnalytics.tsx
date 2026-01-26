import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Bookmark, Trash2, Calendar, BarChart3, PieChart, Table2, TrendingUp, Hash, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { useSavedAnalytics, SavedAnalytic } from "@/hooks/useSavedAnalytics";
import { QueryResultDisplay } from "@/components/admin/QueryResultDisplay";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

function ChartTypeIcon({ type }: { type: string | null }) {
  switch (type) {
    case "bar":
      return <BarChart3 className="h-4 w-4" />;
    case "pie":
      return <PieChart className="h-4 w-4" />;
    case "line":
      return <TrendingUp className="h-4 w-4" />;
    case "metric":
      return <Hash className="h-4 w-4" />;
    default:
      return <Table2 className="h-4 w-4" />;
  }
}

function SavedAnalyticCard({ analytic, onDelete }: { analytic: SavedAnalytic; onDelete: (id: string) => void }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1 flex-1">
            <CardTitle className="text-lg flex items-center gap-2">
              <ChartTypeIcon type={analytic.chart_type} />
              {analytic.title}
            </CardTitle>
            {analytic.description && (
              <CardDescription className="line-clamp-2">
                {analytic.description}
              </CardDescription>
            )}
          </div>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive shrink-0">
                <Trash2 className="h-4 w-4" />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete saved analytics?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will permanently delete "{analytic.title}". This action cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => onDelete(analytic.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground pt-1">
          <Calendar className="h-3 w-3" />
          {format(new Date(analytic.created_at), "MMM d, yyyy 'at' h:mm a")}
          {analytic.chart_type && (
            <Badge variant="secondary" className="text-xs">
              {analytic.chart_type}
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="bg-muted/30 rounded-lg p-3 mb-4">
          <p className="text-sm font-medium text-muted-foreground mb-1">Query:</p>
          <p className="text-sm">{analytic.query_text}</p>
        </div>
        
        {analytic.result_data && analytic.result_data.length > 0 && analytic.chart_type && (
          <QueryResultDisplay
            data={analytic.result_data}
            chartType={analytic.chart_type as "bar" | "pie" | "table" | "metric" | "line"}
            title={undefined}
          />
        )}
      </CardContent>
    </Card>
  );
}

function LoadingSkeleton() {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {[1, 2, 3, 4].map((i) => (
        <Card key={i}>
          <CardHeader className="pb-3">
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-4 w-1/2 mt-2" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-[200px] w-full" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

const SavedAnalytics = () => {
  const { savedAnalytics, isLoading, deleteAnalytic, refetch } = useSavedAnalytics();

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
                <Bookmark className="h-8 w-8 text-primary" />
                Saved Analytics
              </h1>
              <p className="text-muted-foreground mt-1">
                View and manage your saved query results and visualizations
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={refetch} disabled={isLoading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>

        {/* Content */}
        {isLoading ? (
          <LoadingSkeleton />
        ) : savedAnalytics.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="py-12 text-center">
              <Bookmark className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
              <h3 className="text-lg font-medium mb-2">No saved analytics yet</h3>
              <p className="text-muted-foreground mb-4">
                Use the Analytics Assistant to query your data and save the results here.
              </p>
              <Button asChild>
                <Link to="/admin">Go to Dashboard</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {savedAnalytics.map((analytic) => (
              <SavedAnalyticCard
                key={analytic.id}
                analytic={analytic}
                onDelete={deleteAnalytic}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default SavedAnalytics;
