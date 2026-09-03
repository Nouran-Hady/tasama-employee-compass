import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  MessageSquare,
  Send,
  Sparkles,
  Loader2,
  Trash2,
  Code,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  UserRound,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import { useAnalyticsChat, ChatMessage, EmployeeCandidate } from "@/hooks/useAnalyticsChat";
import { useSavedAnalytics } from "@/hooks/useSavedAnalytics";
import { QueryResultDisplay } from "./QueryResultDisplay";
import { cn } from "@/lib/utils";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";

const EXAMPLE_QUESTIONS = [
  "How many employees do we have?",
  "Show me top 10 skills by employee count",
  "Write a summary about an employee by name",
  "List employees with Python skills",
  "Show average years of experience by job title",
];

function MessageBubble({ 
  message, 
  onSave,
  onPickCandidate,
}: { 
  message: ChatMessage; 
  onSave?: (message: ChatMessage) => void;
  onPickCandidate?: (message: ChatMessage, candidate: EmployeeCandidate) => void;
}) {
  const [showSql, setShowSql] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const isUser = message.role === "user";

  const handleSave = () => {
    if (onSave && !isSaved) {
      onSave(message);
      setIsSaved(true);
    }
  };

  return (
    <div
      className={cn(
        "flex gap-3 mb-4",
        isUser ? "flex-row-reverse" : "flex-row"
      )}
    >
      <div
        className={cn(
          "w-8 h-8 rounded-full flex items-center justify-center shrink-0",
          isUser
            ? "bg-primary text-primary-foreground"
            : "bg-muted text-muted-foreground"
        )}
      >
        {isUser ? "U" : <Sparkles className="h-4 w-4" />}
      </div>

      <div
        className={cn(
          "max-w-[85%] min-w-0 space-y-2",
          isUser ? "items-end" : "items-start"
        )}
      >
        <div
          className={cn(
            "rounded-lg px-4 py-2",
            isUser
              ? "bg-primary text-primary-foreground"
              : message.error
              ? "bg-destructive/10 text-destructive border border-destructive/20"
              : "bg-muted"
          )}
        >
          {message.isLoading ? (
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Analyzing your question...</span>
            </div>
          ) : message.error ? (
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4" />
              <span>{message.content}</span>
            </div>
          ) : message.mode === "person" && message.answer ? (
            <div className="text-sm space-y-2">
              {message.matchedEmployee && (
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <UserRound className="h-3 w-3" />
                  <span>
                    Matched: <span className="font-medium text-foreground">{message.matchedEmployee.name}</span>
                    {message.matchedEmployee.title ? ` (${message.matchedEmployee.title}` : ""}
                    {message.matchedEmployee.title && message.matchedEmployee.employer
                      ? ` at ${message.matchedEmployee.employer})`
                      : message.matchedEmployee.title
                      ? ")"
                      : ""}
                  </span>
                </div>
              )}
              <div className="prose prose-sm dark:prose-invert max-w-none [&_a]:text-primary [&_a]:underline [&_a]:break-all [&_p]:my-1 [&_ul]:my-1 [&_li]:my-0">
                <ReactMarkdown
                  components={{
                    a: ({ node, ...props }) => (
                      <a {...props} target="_blank" rel="noopener noreferrer" />
                    ),
                  }}
                >
                  {message.answer}
                </ReactMarkdown>
              </div>
              {message.candidates && message.candidates.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {message.candidates.map((c) => (
                    <Button
                      key={c.userId}
                      variant="outline"
                      size="sm"
                      className="h-auto py-1 px-2 text-xs"
                      onClick={() => onPickCandidate?.(message, c)}
                    >
                      {c.name}
                      {c.title ? ` · ${c.title}` : ""}
                    </Button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm">{message.content}</p>
          )}
        </div>

        {/* Show data visualization */}
        {message.data && message.data.length > 0 && message.chartType && (
          <QueryResultDisplay
            data={message.data}
            chartType={message.chartType}
            title={message.title}
          />
        )}

        {/* Actions: Save and SQL toggle */}
        {!message.error && !message.isLoading && !isUser && message.data && message.data.length > 0 && (
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              className={cn(
                "text-xs",
                isSaved 
                  ? "text-primary hover:text-primary" 
                  : "text-muted-foreground hover:text-foreground"
              )}
              onClick={handleSave}
              disabled={isSaved}
            >
              {isSaved ? (
                <>
                  <BookmarkCheck className="h-3 w-3 mr-1" />
                  Saved
                </>
              ) : (
                <>
                  <Bookmark className="h-3 w-3 mr-1" />
                  Save
                </>
              )}
            </Button>
            
            {message.sql && (
              <Collapsible open={showSql} onOpenChange={setShowSql}>
                <CollapsibleTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs text-muted-foreground hover:text-foreground"
                  >
                    <Code className="h-3 w-3 mr-1" />
                    {showSql ? "Hide" : "Show"} SQL
                    {showSql ? (
                      <ChevronUp className="h-3 w-3 ml-1" />
                    ) : (
                      <ChevronDown className="h-3 w-3 ml-1" />
                    )}
                  </Button>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <pre className="mt-2 p-3 bg-muted/50 rounded-md text-xs overflow-x-auto font-mono">
                    {message.sql}
                  </pre>
                </CollapsibleContent>
              </Collapsible>
            )}
          </div>
        )}
        
        {/* Show SQL for messages without data */}
        {message.sql && !message.error && !message.isLoading && (!message.data || message.data.length === 0) && (
          <Collapsible open={showSql} onOpenChange={setShowSql}>
            <CollapsibleTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                <Code className="h-3 w-3 mr-1" />
                {showSql ? "Hide" : "Show"} SQL
                {showSql ? (
                  <ChevronUp className="h-3 w-3 ml-1" />
                ) : (
                  <ChevronDown className="h-3 w-3 ml-1" />
                )}
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <pre className="mt-2 p-3 bg-muted/50 rounded-md text-xs overflow-x-auto font-mono">
                {message.sql}
              </pre>
            </CollapsibleContent>
          </Collapsible>
        )}
      </div>
    </div>
  );
}

export function AnalyticsChat() {
  const { messages, isLoading, sendMessage, clearMessages } = useAnalyticsChat();
  const { saveAnalytic } = useSavedAnalytics();
  const [input, setInput] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Find the user message that preceded an assistant message
  const findUserQuery = (assistantMsgId: string): string => {
    const msgIndex = messages.findIndex(m => m.id === assistantMsgId);
    if (msgIndex > 0) {
      const prevMsg = messages[msgIndex - 1];
      if (prevMsg.role === "user") {
        return prevMsg.content;
      }
    }
    return "";
  };

  const handleSaveMessage = async (message: ChatMessage) => {
    const queryText = findUserQuery(message.id);
    try {
      await saveAnalytic({
        title: message.title || queryText.slice(0, 50) || "Untitled Query",
        description: message.content,
        query_text: queryText,
        sql_query: message.sql,
        chart_type: message.chartType,
        result_data: message.data,
      });
    } catch (error) {
      // Error is handled in the hook
    }
  };

  // Re-send the original question with the chosen employee's name
  const handlePickCandidate = (message: ChatMessage, candidate: EmployeeCandidate) => {
    const original = findUserQuery(message.id);
    const question = original
      ? `${original} (the employee named exactly "${candidate.name}")`
      : `Tell me about ${candidate.name}`;
    sendMessage(question);
  };

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  // Focus input when sheet opens
  useEffect(() => {
    if (isOpen && inputRef.current) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (input.trim() && !isLoading) {
      sendMessage(input);
      setInput("");
    }
  };

  const handleExampleClick = (question: string) => {
    setInput(question);
    inputRef.current?.focus();
  };

  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetTrigger asChild>
        <Button className="gap-2">
          <MessageSquare className="h-4 w-4" />
          Ask AI
          <Badge variant="secondary" className="ml-1 text-xs">
            Beta
          </Badge>
        </Button>
      </SheetTrigger>
      <SheetContent className="w-full sm:max-w-xl flex flex-col p-0">
        <SheetHeader className="px-6 py-4 border-b">
          <div className="flex items-center justify-between">
            <SheetTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              Analytics Assistant
            </SheetTitle>
            {messages.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={clearMessages}
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        </SheetHeader>

        <ScrollArea className="flex-1 px-6 py-4" ref={scrollRef}>
          {messages.length === 0 ? (
            <div className="space-y-4">
              <Card className="bg-muted/30 border-dashed">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-primary" />
                    Ask questions about your HR data
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-muted-foreground">
                  <p className="mb-3">
                    I can help you analyze employee data, skills, and more.
                    Just ask a question in plain English!
                  </p>
                  <p className="text-xs font-medium text-foreground mb-2">
                    Try these examples:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {EXAMPLE_QUESTIONS.map((q, i) => (
                      <Button
                        key={i}
                        variant="outline"
                        size="sm"
                        className="text-xs h-auto py-1.5 px-2"
                        onClick={() => handleExampleClick(q)}
                      >
                        {q}
                      </Button>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          ) : (
            <div>
              {messages.map((msg) => (
                <MessageBubble 
                  key={msg.id} 
                  message={msg} 
                  onSave={msg.role === "assistant" ? handleSaveMessage : undefined}
                  onPickCandidate={handlePickCandidate}
                />
              ))}
            </div>
          )}
        </ScrollArea>

        <div className="border-t px-6 py-4">
          <form onSubmit={handleSubmit} className="flex gap-2">
            <Input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a question about your data..."
              disabled={isLoading}
              className="flex-1"
            />
            <Button type="submit" disabled={isLoading || !input.trim()}>
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </form>
        </div>
      </SheetContent>
    </Sheet>
  );
}
