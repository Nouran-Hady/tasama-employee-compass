import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Users, FileText, Settings, Shield } from "lucide-react";

const Navigation = () => {
  const location = useLocation();
  
  const isActive = (path: string) => location.pathname === path;
  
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
          <Link
            to="/employee/intake"
            className={`text-sm font-medium transition-colors hover:text-primary ${
              isActive("/employee/intake") ? "text-primary" : "text-muted-foreground"
            }`}
          >
            Employee Portal
          </Link>
          <Link
            to="/admin"
            className={`text-sm font-medium transition-colors hover:text-primary ${
              isActive("/admin") ? "text-primary" : "text-muted-foreground"
            }`}
          >
            Admin Dashboard
          </Link>
        </nav>
        
        <div className="flex items-center space-x-3">
          <Button variant="outline" size="sm">
            Sign In
          </Button>
          <Button size="sm" className="bg-gradient-primary shadow-soft">
            Get Started
          </Button>
        </div>
      </div>
    </header>
  );
};

export default Navigation;