import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  LineChart,
  Line,
  CartesianGrid,
  Legend,
} from "recharts";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TrendingUp, Users, Hash } from "lucide-react";

interface QueryResultDisplayProps {
  data: any[];
  chartType: "bar" | "pie" | "table" | "metric" | "line";
  title?: string;
}

const COLORS = [
  "hsl(var(--primary))",
  "hsl(var(--secondary))",
  "hsl(210, 70%, 50%)",
  "hsl(150, 70%, 40%)",
  "hsl(45, 90%, 50%)",
  "hsl(280, 70%, 50%)",
  "hsl(0, 70%, 50%)",
  "hsl(180, 70%, 40%)",
];

export function QueryResultDisplay({
  data,
  chartType,
  title,
}: QueryResultDisplayProps) {
  if (!data || data.length === 0) {
    return (
      <Card className="bg-muted/30">
        <CardContent className="p-4 text-center text-muted-foreground">
          No data found for this query.
        </CardContent>
      </Card>
    );
  }

  // Get keys from first data item
  const keys = Object.keys(data[0]);
  const labelKey = keys[0];
  const valueKey = keys.length > 1 ? keys[1] : keys[0];

  // Metric display for single values
  if (chartType === "metric" || (data.length === 1 && keys.length === 1)) {
    const value = Object.values(data[0])[0];
    const numValue = typeof value === "number" ? value : parseInt(String(value), 10);
    
    return (
      <Card className="bg-gradient-to-br from-primary/10 to-primary/5 border-primary/20">
        <CardContent className="p-6 flex flex-col items-center justify-center">
          <div className="flex items-center gap-2 text-muted-foreground mb-2">
            {title?.toLowerCase().includes("employee") || title?.toLowerCase().includes("user") ? (
              <Users className="h-5 w-5" />
            ) : (
              <Hash className="h-5 w-5" />
            )}
            <span className="text-sm font-medium">{title || labelKey}</span>
          </div>
          <div className="text-5xl font-bold text-primary">
            {isNaN(numValue) ? String(value) : numValue.toLocaleString()}
          </div>
        </CardContent>
      </Card>
    );
  }

  // Bar chart
  if (chartType === "bar") {
    const chartConfig = {
      [valueKey]: {
        label: valueKey.replace(/_/g, " "),
        color: "hsl(var(--primary))",
      },
    };

    return (
      <Card>
        {title && (
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">{title}</CardTitle>
          </CardHeader>
        )}
        <CardContent className="pt-0">
          <ChartContainer config={chartConfig} className="h-[250px] w-full">
            <BarChart data={data} margin={{ top: 10, right: 10, left: 10, bottom: 40 }}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
              <XAxis
                dataKey={labelKey}
                tick={{ fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                angle={-45}
                textAnchor="end"
                height={60}
              />
              <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar
                dataKey={valueKey}
                fill="hsl(var(--primary))"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ChartContainer>
        </CardContent>
      </Card>
    );
  }

  // Pie chart
  if (chartType === "pie") {
    return (
      <Card>
        {title && (
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">{title}</CardTitle>
          </CardHeader>
        )}
        <CardContent className="pt-0">
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  dataKey={valueKey}
                  nameKey={labelKey}
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  label={({ name, percent }: { name: string; percent: number }) =>
                    `${name}: ${(percent * 100).toFixed(0)}%`
                  }
                  labelLine={false}
                >
                  {data.map((_, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={COLORS[index % COLORS.length]}
                    />
                  ))}
                </Pie>
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Line chart
  if (chartType === "line") {
    const chartConfig = {
      [valueKey]: {
        label: valueKey.replace(/_/g, " "),
        color: "hsl(var(--primary))",
      },
    };

    return (
      <Card>
        {title && (
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">{title}</CardTitle>
          </CardHeader>
        )}
        <CardContent className="pt-0">
          <ChartContainer config={chartConfig} className="h-[250px] w-full">
            <LineChart data={data} margin={{ top: 10, right: 10, left: 10, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
              <XAxis dataKey={labelKey} tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Line
                type="monotone"
                dataKey={valueKey}
                stroke="hsl(var(--primary))"
                strokeWidth={2}
                dot={{ fill: "hsl(var(--primary))" }}
              />
            </LineChart>
          </ChartContainer>
        </CardContent>
      </Card>
    );
  }

  // Table (default)
  return (
    <Card>
      {title && (
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">{title}</CardTitle>
        </CardHeader>
      )}
      <CardContent className="pt-0">
        <div className="max-h-[300px] overflow-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                {keys.map((key) => (
                  <TableHead key={key} className="font-medium">
                    {key.replace(/_/g, " ")}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.slice(0, 50).map((row, i) => (
                <TableRow key={i}>
                  {keys.map((key) => (
                    <TableCell key={key}>
                      {row[key] !== null && row[key] !== undefined
                        ? String(row[key])
                        : "-"}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        {data.length > 50 && (
          <p className="text-xs text-muted-foreground mt-2 text-center">
            Showing 50 of {data.length} results
          </p>
        )}
      </CardContent>
    </Card>
  );
}
