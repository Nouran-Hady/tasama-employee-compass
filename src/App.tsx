import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Navigation from "./components/Navigation";
import ChatAssistant from "./components/ChatAssistant";
import ProtectedRoute from "./components/ProtectedRoute";
import Landing from "./pages/Landing";
import EmployeeIntake from "./pages/EmployeeIntake";
import AdminDashboard from "./pages/AdminDashboard";
import MyProfile from "./pages/MyProfile";
import UserManagement from "./pages/admin/UserManagement";
import CustomizedAnalytics from "./pages/admin/CustomizedAnalytics";
import SavedAnalytics from "./pages/admin/SavedAnalytics";
import HRProfile from "./pages/admin/HRProfile";
import Auth from "./pages/Auth";
import Results from "./pages/Results";
import Unauthorized from "./pages/Unauthorized";
import EgyptianIdExtractor from "./pages/EgyptianIdExtractor";
import NotFound from "./pages/NotFound";
import { ErrorBoundary } from "./components/ui/error-boundary";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <ErrorBoundary>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Navigation />
          <Routes>
            {/* Public Routes */}
            <Route path="/" element={<Landing />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/unauthorized" element={<Unauthorized />} />
            <Route path="/egyptian-id-decoder" element={<EgyptianIdExtractor />} />
            
            {/* Employee Routes (any authenticated user) */}
            <Route 
              path="/my-profile" 
              element={
                <ProtectedRoute>
                  <MyProfile />
                </ProtectedRoute>
              } 
            />
            <Route 
              path="/employee/intake" 
              element={
                <ProtectedRoute>
                  <EmployeeIntake />
                </ProtectedRoute>
              } 
            />
            <Route 
              path="/employee/intake/linkedin" 
              element={
                <ProtectedRoute>
                  <EmployeeIntake />
                </ProtectedRoute>
              } 
            />
            <Route 
              path="/results" 
              element={
                <ProtectedRoute>
                  <Results />
                </ProtectedRoute>
              } 
            />
            
            {/* HR Dashboard (admin and hr_manager only) */}
            <Route 
              path="/admin" 
              element={
                <ProtectedRoute allowedRoles={['admin', 'hr_manager']}>
                  <AdminDashboard />
                </ProtectedRoute>
              } 
            />
            
            {/* User Management (admin only) */}
            <Route 
              path="/admin/users" 
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <UserManagement />
                </ProtectedRoute>
              } 
            />
            
            {/* Customized Analytics (admin and hr_manager only) */}
            <Route 
              path="/admin/analytics" 
              element={
                <ProtectedRoute allowedRoles={['admin', 'hr_manager']}>
                  <CustomizedAnalytics />
                </ProtectedRoute>
              } 
            />
            
            {/* Saved Analytics (admin and hr_manager only) */}
            <Route 
              path="/admin/saved" 
              element={
                <ProtectedRoute allowedRoles={['admin', 'hr_manager']}>
                  <SavedAnalytics />
                </ProtectedRoute>
              } 
            />
            
            {/* HR Profile (admin and hr_manager only) */}
            <Route 
              path="/admin/profile" 
              element={
                <ProtectedRoute allowedRoles={['admin', 'hr_manager']}>
                  <HRProfile />
                </ProtectedRoute>
              } 
            />
            
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
          <ChatAssistant />
        </BrowserRouter>
      </ErrorBoundary>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
