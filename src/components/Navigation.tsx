import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Users, LogOut, User, Shield, Briefcase } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { useAuth } from "@/hooks/useAuth";

const Navigation = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user, userRole, signOut } = useAuth();
  
  const isActive = (path: string) => location.pathname === path;

  const handleSignOut = async () => {
    try {
      await signOut();
      navigate('/');
      toast({
        title: "Signed out",
        description: "You have been successfully signed out.",
      });
    } catch (error: any) {
      navigate('/auth');
      toast({
        title: "Session ended",
        description: "Please sign in again.",
        variant: "destructive",
      });
    }
  };

  // Determine which links to show based on role
  const isAdmin = userRole === 'admin';
  const isHR = userRole === 'hr_manager';
  const isEmployee = userRole === 'employee';
  
  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container mx-auto flex h-16 items-center justify-between px-4">
        <div className="flex items-center space-x-2">
          <div className="flex items-center space-x-2">
            <div className="h-8 w-8 rounded-lg bg-gradient-primary flex items-center justify-center">
              <Users className="h-5 w-5 text-white" />
            </div>
            <span className="text-xl font-bold">KYE</span>
            <span className="text-sm text-muted-foreground hidden sm:inline">Know Your Employee</span>
          </div>
        </div>
        
        <nav className="flex items-center space-x-6">
          <Link
            to="/"
            className={`text-sm font-medium transition-colors hover:text-primary ${
              isActive("/") ? "text-primary" : "text-muted-foreground"
            }`}
          >
            Home
          </Link>
          
          {/* Employee links */}
          {user && isEmployee && (
            <>
              <Link
                to="/my-profile"
                className={`text-sm font-medium transition-colors hover:text-primary flex items-center gap-1 ${
                  isActive("/my-profile") ? "text-primary" : "text-muted-foreground"
                }`}
              >
                <User className="h-4 w-4" />
                My Profile
              </Link>
              <Link
                to="/employee/intake"
                className={`text-sm font-medium transition-colors hover:text-primary ${
                  isActive("/employee/intake") ? "text-primary" : "text-muted-foreground"
                }`}
              >
                Upload CV
              </Link>
            </>
          )}
          
          {/* HR Manager links */}
          {user && isHR && (
            <>
              <Link
                to="/admin"
                className={`text-sm font-medium transition-colors hover:text-primary flex items-center gap-1 ${
                  isActive("/admin") ? "text-primary" : "text-muted-foreground"
                }`}
              >
                <Briefcase className="h-4 w-4" />
                HR Dashboard
              </Link>
              <Link
                to="/admin/profile"
                className={`text-sm font-medium transition-colors hover:text-primary flex items-center gap-1 ${
                  isActive("/admin/profile") ? "text-primary" : "text-muted-foreground"
                }`}
              >
                <User className="h-4 w-4" />
                My Profile
              </Link>
            </>
          )}
          
          {/* Admin links */}
          {user && isAdmin && (
            <>
              <Link
                to="/admin"
                className={`text-sm font-medium transition-colors hover:text-primary flex items-center gap-1 ${
                  isActive("/admin") ? "text-primary" : "text-muted-foreground"
                }`}
              >
                <Briefcase className="h-4 w-4" />
                HR Dashboard
              </Link>
              <Link
                to="/admin/users"
                className={`text-sm font-medium transition-colors hover:text-primary flex items-center gap-1 ${
                  isActive("/admin/users") ? "text-primary" : "text-muted-foreground"
                }`}
              >
                <Shield className="h-4 w-4" />
                Manage Users
              </Link>
              <Link
                to="/admin/profile"
                className={`text-sm font-medium transition-colors hover:text-primary flex items-center gap-1 ${
                  isActive("/admin/profile") ? "text-primary" : "text-muted-foreground"
                }`}
              >
                <User className="h-4 w-4" />
                My Profile
              </Link>
            </>
          )}
        </nav>
        
        <div className="flex items-center space-x-3">
          {user ? (
            <div className="flex items-center space-x-3">
              <span className="text-sm text-muted-foreground hidden md:inline">
                {user.email}
              </span>
              <Button variant="outline" size="sm" onClick={handleSignOut}>
                <LogOut className="h-4 w-4 mr-1" />
                Sign Out
              </Button>
            </div>
          ) : (
            <>
              <Button variant="outline" size="sm" onClick={() => navigate('/auth')}>
                Sign In
              </Button>
              <Button size="sm" className="bg-gradient-primary shadow-soft" onClick={() => navigate('/auth')}>
                Get Started
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
};

export default Navigation;
