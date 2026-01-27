import { useState, useCallback, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface SavedAnalytic {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  query_text: string;
  sql_query: string | null;
  chart_type: string | null;
  result_data: any[] | null;
  created_at: string;
  updated_at: string;
}

// Helper to re-execute SQL queries to get fresh data (uses role-protected function)
async function executeQuery(sqlQuery: string): Promise<any[] | null> {
  try {
    const { data, error } = await supabase.rpc('execute_analytics_query', {
      query_text: sqlQuery
    });
    if (error) throw error;
    return data as any[];
  } catch (err) {
    console.error('Failed to refresh query:', err);
    return null;
  }
}

export function useSavedAnalytics() {
  const [savedAnalytics, setSavedAnalytics] = useState<SavedAnalytic[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Refresh saved analytics data by re-running their SQL queries
  const refreshSavedAnalyticsData = useCallback(async (analytics: SavedAnalytic[]) => {
    const refreshedAnalytics = await Promise.all(
      analytics.map(async (analytic) => {
        if (analytic.sql_query) {
          const freshData = await executeQuery(analytic.sql_query);
          if (freshData) {
            return { ...analytic, result_data: freshData };
          }
        }
        return analytic;
      })
    );
    setSavedAnalytics(refreshedAnalytics);
  }, []);

  const fetchSavedAnalytics = useCallback(async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from("saved_analytics")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;
      
      // Re-run queries to get fresh data for saved analytics
      await refreshSavedAnalyticsData((data as SavedAnalytic[]) || []);
    } catch (error) {
      console.error("Error fetching saved analytics:", error);
      toast.error("Failed to load saved analytics");
    } finally {
      setIsLoading(false);
    }
  }, [refreshSavedAnalyticsData]);

  useEffect(() => {
    fetchSavedAnalytics();
  }, [fetchSavedAnalytics]);

  const saveAnalytic = useCallback(
    async (data: {
      title: string;
      description?: string;
      query_text: string;
      sql_query?: string;
      chart_type?: string;
      result_data?: any[];
    }) => {
      try {
        const { data: session } = await supabase.auth.getSession();
        if (!session.session?.user) {
          throw new Error("Not authenticated");
        }

        const { data: newAnalytic, error } = await supabase
          .from("saved_analytics")
          .insert({
            user_id: session.session.user.id,
            title: data.title,
            description: data.description || null,
            query_text: data.query_text,
            sql_query: data.sql_query || null,
            chart_type: data.chart_type || null,
            result_data: data.result_data || null,
          })
          .select()
          .single();

        if (error) throw error;

        setSavedAnalytics((prev) => [newAnalytic as SavedAnalytic, ...prev]);
        toast.success("Analytics saved successfully!");
        return newAnalytic;
      } catch (error) {
        console.error("Error saving analytic:", error);
        toast.error("Failed to save analytics");
        throw error;
      }
    },
    []
  );

  const deleteAnalytic = useCallback(async (id: string) => {
    try {
      const { error } = await supabase
        .from("saved_analytics")
        .delete()
        .eq("id", id);

      if (error) throw error;

      setSavedAnalytics((prev) => prev.filter((a) => a.id !== id));
      toast.success("Analytics deleted");
    } catch (error) {
      console.error("Error deleting analytic:", error);
      toast.error("Failed to delete analytics");
    }
  }, []);

  return {
    savedAnalytics,
    isLoading,
    saveAnalytic,
    deleteAnalytic,
    refetch: fetchSavedAnalytics,
  };
}
