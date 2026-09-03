import { useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface EmployeeCandidate {
  userId: string;
  name: string;
  title?: string | null;
  employer?: string | null;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode?: "person" | "aggregate";
  answer?: string;
  matchedEmployee?: EmployeeCandidate;
  candidates?: EmployeeCandidate[];
  data?: any[];
  chartType?: "bar" | "pie" | "table" | "metric" | "line";
  sql?: string;
  title?: string;
  isLoading?: boolean;
  error?: boolean;
}

export function useAnalyticsChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const sendMessage = useCallback(async (question: string) => {
    if (!question.trim() || isLoading) return;

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: question.trim(),
    };

    const assistantPlaceholder: ChatMessage = {
      id: crypto.randomUUID(),
      role: "assistant",
      content: "",
      isLoading: true,
    };

    setMessages((prev) => [...prev, userMessage, assistantPlaceholder]);
    setIsLoading(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session?.access_token) {
        throw new Error("Please log in to use analytics chat");
      }

      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/analytics-chat`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ question: question.trim() }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to get response");
      }

      const isPerson = result.mode === "person";
      const assistantMessage: ChatMessage = {
        id: assistantPlaceholder.id,
        role: "assistant",
        content: isPerson ? "" : result.description || "Here are the results:",
        mode: isPerson ? "person" : "aggregate",
        answer: isPerson ? result.answer : undefined,
        matchedEmployee: result.matchedEmployee || undefined,
        candidates: result.candidates || undefined,
        data: result.data,
        chartType: result.chartType,
        sql: result.sql || undefined,
        title: result.title,
        isLoading: false,
      };

      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === assistantPlaceholder.id ? assistantMessage : msg
        )
      );
    } catch (error) {
      console.error("Analytics chat error:", error);
      const errorMessage = error instanceof Error ? error.message : "An error occurred";
      
      toast.error(errorMessage);

      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === assistantPlaceholder.id
            ? {
                ...msg,
                content: errorMessage,
                isLoading: false,
                error: true,
              }
            : msg
        )
      );
    } finally {
      setIsLoading(false);
    }
  }, [isLoading]);

  const clearMessages = useCallback(() => {
    setMessages([]);
  }, []);

  return {
    messages,
    isLoading,
    sendMessage,
    clearMessages,
  };
}
