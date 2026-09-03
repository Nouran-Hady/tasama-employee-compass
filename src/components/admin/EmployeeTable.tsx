import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SourcesPanel } from "@/components/SourcesPanel";
import { DocumentsPanel } from "@/components/DocumentsPanel";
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
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Search, Eye, Pencil, Save, Loader2, Download, Trash2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/components/ui/use-toast";
import { generateEmployeeExcel, formatSkillValue } from "@/utils/excelExport";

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
  onRefresh?: () => void;
}

export const EmployeeTable = ({ employees, isLoading, onRefresh }: EmployeeTableProps) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [deletingEmployee, setDeletingEmployee] = useState<Employee | null>(null);
  const [editForm, setEditForm] = useState<Record<string, any>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const { toast } = useToast();

  // formatSkillValue is imported from utils/excelExport

  // Format any value for display
  const formatDisplayValue = (key: string, value: any): string => {
    if (!value) return 'Not provided';
    if (typeof value === 'string') return value;
    
    // Special handling for skills arrays
    if (key.toLowerCase().includes('skill') && Array.isArray(value)) {
      return formatSkillValue(value);
    }
    
    if (Array.isArray(value)) {
      return formatSkillValue(value);
    }
    
    if (typeof value === 'object') {
      return JSON.stringify(value);
    }
    
    return String(value);
  };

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

  const handleEditClick = (employee: Employee) => {
    setEditingEmployee(employee);
    // Initialize edit form with Personal Information section
    const personalInfo = employee.structured_data?.['Personal Information'] || {};
    setEditForm({
      fullName: personalInfo['Full name'] || personalInfo['CV Name'] || employee.full_name,
      email: personalInfo['Email'] || personalInfo['Contact email'] || employee.email || '',
      jobTitle: personalInfo['Current job title'] || employee.job_title || '',
      phone: personalInfo['Phone'] || personalInfo['Contact phone'] || '',
      linkedIn: personalInfo['LinkedIn URL'] || '',
      summary: personalInfo['Professional summary'] || '',
    });
  };

  const handleSaveEdit = async () => {
    if (!editingEmployee) return;
    
    setIsSaving(true);
    try {
      // Update structured_data with new values
      const updatedStructuredData = {
        ...editingEmployee.structured_data,
        'Personal Information': {
          ...editingEmployee.structured_data?.['Personal Information'],
          'Full name': editForm.fullName,
          'Email': editForm.email,
          'Current job title': editForm.jobTitle,
          'Phone': editForm.phone,
          'LinkedIn URL': editForm.linkedIn,
          'Professional summary': editForm.summary,
        }
      };

      const { error } = await supabase
        .from('employee_results')
        .update({ structured_data: updatedStructuredData })
        .eq('user_id', editingEmployee.user_id);

      if (error) throw error;

      toast({
        title: "Profile updated",
        description: "Employee profile has been successfully updated.",
      });

      setEditingEmployee(null);
      onRefresh?.();
    } catch (error) {
      console.error('Error updating employee:', error);
      toast({
        title: "Update failed",
        description: "Failed to update employee profile. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteClick = (employee: Employee) => {
    setDeletingEmployee(employee);
  };

  const handleConfirmDelete = async () => {
    if (!deletingEmployee) return;
    
    setIsDeleting(true);
    try {
      const { error } = await supabase
        .from('employee_results')
        .delete()
        .eq('id', deletingEmployee.id);

      if (error) throw error;

      toast({
        title: "Employee deleted",
        description: `${deletingEmployee.full_name}'s record has been removed.`,
      });

      setDeletingEmployee(null);
      onRefresh?.();
    } catch (error) {
      console.error('Error deleting employee:', error);
      toast({
        title: "Delete failed",
        description: "Failed to delete employee record. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDownloadEmployee = async (employee: Employee) => {
    try {
      const blob = await generateEmployeeExcel({
        full_name: employee.full_name,
        email: employee.email,
        job_title: employee.job_title,
        structured_data: employee.structured_data,
      });
      
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${employee.full_name.replace(/\s+/g, '_')}_profile.xlsx`;
      link.click();
      window.URL.revokeObjectURL(url);

      toast({
        title: "Download Complete",
        description: `Profile exported for ${employee.full_name}`,
      });
    } catch (error) {
      console.error('Download error:', error);
      toast({
        title: "Download Failed",
        description: "Failed to export employee profile.",
        variant: "destructive",
      });
    }
  };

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
                    <div className="flex gap-2">
                      <Button 
                        variant="outline" 
                        size="sm"
                        onClick={() => setSelectedEmployee(employee)}
                      >
                        <Eye className="h-4 w-4 mr-1" />
                        View
                      </Button>
                      <Button 
                        variant="outline" 
                        size="sm"
                        onClick={() => handleEditClick(employee)}
                      >
                        <Pencil className="h-4 w-4 mr-1" />
                        Edit
                      </Button>
                      <Button 
                        variant="outline" 
                        size="sm"
                        onClick={() => handleDownloadEmployee(employee)}
                      >
                        <Download className="h-4 w-4" />
                      </Button>
                      <Button 
                        variant="destructive" 
                        size="sm"
                        onClick={() => handleDeleteClick(employee)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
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
            <Tabs defaultValue="profile">
              <TabsList>
                <TabsTrigger value="profile">Profile</TabsTrigger>
                <TabsTrigger value="sources">Sources</TabsTrigger>
                <TabsTrigger value="documents">Documents</TabsTrigger>
              </TabsList>
              <TabsContent value="profile">
                <ScrollArea className="max-h-[55vh] pr-4">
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
                                    <span>{formatDisplayValue(key, value)}</span>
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
              </TabsContent>
              <TabsContent value="sources">
                <ScrollArea className="max-h-[55vh] pr-4">
                  {selectedEmployee?.user_id && <SourcesPanel userId={selectedEmployee.user_id} compact />}
                </ScrollArea>
              </TabsContent>
              <TabsContent value="documents">
                <ScrollArea className="max-h-[55vh] pr-4">
                  {selectedEmployee?.user_id && <DocumentsPanel userId={selectedEmployee.user_id} compact />}
                </ScrollArea>
              </TabsContent>
            </Tabs>
          </DialogContent>
        </Dialog>

        {/* Employee Edit Dialog */}
        <Dialog open={!!editingEmployee} onOpenChange={() => setEditingEmployee(null)}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Edit Employee Profile</DialogTitle>
              <DialogDescription>
                Update the employee's personal information.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="fullName">Full Name</Label>
                <Input
                  id="fullName"
                  value={editForm.fullName || ''}
                  onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={editForm.email || ''}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="jobTitle">Job Title</Label>
                <Input
                  id="jobTitle"
                  value={editForm.jobTitle || ''}
                  onChange={(e) => setEditForm({ ...editForm, jobTitle: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">Phone</Label>
                <Input
                  id="phone"
                  value={editForm.phone || ''}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="linkedIn">LinkedIn URL</Label>
                <Input
                  id="linkedIn"
                  value={editForm.linkedIn || ''}
                  onChange={(e) => setEditForm({ ...editForm, linkedIn: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="summary">Professional Summary</Label>
                <Textarea
                  id="summary"
                  rows={3}
                  value={editForm.summary || ''}
                  onChange={(e) => setEditForm({ ...editForm, summary: e.target.value })}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditingEmployee(null)}>
                Cancel
              </Button>
              <Button onClick={handleSaveEdit} disabled={isSaving}>
                {isSaving ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4 mr-2" />
                    Save Changes
                  </>
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Delete Confirmation Dialog */}
        <AlertDialog open={!!deletingEmployee} onOpenChange={() => setDeletingEmployee(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Employee Record</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to delete <strong>{deletingEmployee?.full_name}</strong>'s record? 
                This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={(e) => {
                  e.preventDefault();
                  handleConfirmDelete();
                }}
                disabled={isDeleting}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4 mr-2" />
                    Delete
                  </>
                )}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  );
};
