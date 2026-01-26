import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Search, Eye, X } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";

interface Employee {
  id: string;
  user_id: string;
  full_name: string;
  email: string | null;
  job_title: string | null;
  created_at: string;
  processing_status: string | null;
  skill_count: number;
  structured_data: any;
}

interface EmployeeTableProps {
  employees: Employee[];
  isLoading: boolean;
}

export const EmployeeTable = ({ employees, isLoading }: EmployeeTableProps) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);

  const getStatusBadge = (status: string | null) => {
    switch (status) {
      case "completed":
        return <Badge className="bg-primary/10 text-primary hover:bg-primary/10">Completed</Badge>;
      case "pending":
        return <Badge className="bg-accent text-accent-foreground hover:bg-accent">Pending</Badge>;
      case "processing":
        return <Badge className="bg-secondary text-secondary-foreground hover:bg-secondary">Processing</Badge>;
      case "not_started":
        return <Badge variant="secondary">Not Started</Badge>;
      default:
        return <Badge variant="outline">{status || 'Unknown'}</Badge>;
    }
  };

  const filteredEmployees = employees.filter(employee => {
    const matchesSearch = 
      employee.full_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (employee.email?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false);
    const matchesStatus = statusFilter === "all" || employee.processing_status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-4 w-60" />
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {[...Array(5)].map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <CardTitle>Employee Profiles</CardTitle>
            <CardDescription>
              {employees.length === 0 
                ? 'No employees registered yet' 
                : `${employees.length} employees registered`}
            </CardDescription>
          </div>
          <div className="flex items-center gap-3 w-full md:w-auto">
            <div className="relative flex-1 md:w-64">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search employees..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-40">
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="processing">Processing</SelectItem>
                <SelectItem value="not_started">Not Started</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {employees.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            <p>No employees have signed up yet.</p>
            <p className="text-sm mt-2">Share the signup link to get started.</p>
          </div>
        ) : filteredEmployees.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            <p>No employees match your search criteria.</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee</TableHead>
                <TableHead>Job Title</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Skills</TableHead>
                <TableHead>Joined</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredEmployees.map((employee) => (
                <TableRow key={employee.id}>
                  <TableCell>
                    <div>
                      <div className="font-medium">{employee.full_name}</div>
                      <div className="text-sm text-muted-foreground">{employee.email || 'No email'}</div>
                    </div>
                  </TableCell>
                  <TableCell>{employee.job_title || '-'}</TableCell>
                  <TableCell>{getStatusBadge(employee.processing_status)}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{employee.skill_count} skills</Badge>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {format(new Date(employee.created_at), 'MMM d, yyyy')}
                  </TableCell>
                  <TableCell>
                    <Button 
                      variant="outline" 
                      size="sm"
                      onClick={() => setSelectedEmployee(employee)}
                    >
                      <Eye className="h-4 w-4 mr-1" />
                      View
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        {/* Employee Detail Dialog */}
        <Dialog open={!!selectedEmployee} onOpenChange={() => setSelectedEmployee(null)}>
          <DialogContent className="max-w-3xl max-h-[80vh]">
            <DialogHeader>
              <DialogTitle className="flex items-center justify-between">
                {selectedEmployee?.full_name}
              </DialogTitle>
              <DialogDescription>
                {selectedEmployee?.job_title || 'No job title'} • {selectedEmployee?.email || 'No email'}
              </DialogDescription>
            </DialogHeader>
            <ScrollArea className="max-h-[60vh] pr-4">
              {selectedEmployee?.structured_data ? (
                <div className="space-y-6">
                  {Object.entries(selectedEmployee.structured_data).map(([section, data]) => (
                    <div key={section} className="space-y-2">
                      <h3 className="font-semibold text-lg border-b pb-1">{section}</h3>
                      {typeof data === 'object' && data !== null ? (
                        Array.isArray(data) ? (
                          <ul className="list-disc list-inside space-y-1">
                            {data.map((item, idx) => (
                              <li key={idx} className="text-sm">
                                {typeof item === 'object' ? JSON.stringify(item, null, 2) : String(item)}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <div className="grid gap-2">
                            {Object.entries(data as Record<string, any>).map(([key, value]) => (
                              <div key={key} className="text-sm">
                                <span className="font-medium text-muted-foreground">{key}:</span>{' '}
                                <span>
                                  {Array.isArray(value) 
                                    ? value.join(', ') || 'None'
                                    : typeof value === 'object' && value !== null
                                    ? JSON.stringify(value)
                                    : String(value || 'Not provided')}
                                </span>
                              </div>
                            ))}
                          </div>
                        )
                      ) : (
                        <p className="text-sm text-muted-foreground">{String(data)}</p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  <p>No profile data available.</p>
                  <p className="text-sm mt-2">This employee hasn't completed their intake form yet.</p>
                </div>
              )}
            </ScrollArea>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
};
