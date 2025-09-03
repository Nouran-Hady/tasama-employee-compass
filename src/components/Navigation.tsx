import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Users, FileText, Settings, Shield, LogOut } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useState, useEffect } from "react";
import { useToast } from "@/components/ui/use-toast";

const Navigation = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [user, setUser] = useState(null);
  const [userRole, setUserRole] = useState('employee');
  
  const isActive = (path: string) => location.pathname === path;

  useEffect(() => {
    const getSession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      setUser(session?.user || null);
      
      if (session?.user) {
        const { data: roleData } = await supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', session.user.id)
          .single();
        
        if (roleData) {
          setUserRole(roleData.role);
        }
      }
    };

    getSession();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        console.log('🔄 Auth state change:', { event, session: !!session, userId: session?.user?.id });
        setUser(session?.user || null);
        
        if (session?.user) {
          const { data: roleData } = await supabase
            .from('user_roles')
            .select('role')
            .eq('user_id', session.user.id)
            .single();
          
          if (roleData) {
            setUserRole(roleData.role);
          }
        } else {
          console.log('🔄 No session, resetting user role to employee');
          setUserRole('employee');
        }
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  const handleSignOut = async () => {
    console.log('🚪 Signout button clicked');
    try {
      console.log('🚪 Calling supabase.auth.signOut() with timeout...');
      
      // Add timeout to prevent hanging
      const signOutResult = await Promise.race([
        supabase.auth.signOut(),
        new Promise<never>((_, reject) => 
          setTimeout(() => reject(new Error('Signout timeout after 10 seconds')), 10000)
        )
      ]);
      
      console.log('🚪 Signout response:', signOutResult);
      
      if (signOutResult.error) throw signOutResult.error;
      
      console.log('🚪 Signout successful, clearing state and navigating to /');
      
      // Clear user state immediately
      setUser(null);
      setUserRole('employee');
      
      navigate('/');
      toast({
        title: "Signed out",
        description: "You have been successfully signed out.",
      });
    } catch (error: any) {
      console.error('🚪 Signout error:', error);
      
      // If timeout, try to clear state anyway
      if (error.message.includes('timeout')) {
        console.log('🚪 Signout timed out, clearing state anyway');
        setUser(null);
        setUserRole('employee');
        navigate('/');
        toast({
          title: "Signed out",
          description: "Session cleared due to timeout.",
        });
      } else {
        toast({
          title: "Error",  
          description: error.message || "Failed to sign out",
          variant: "destructive",
        });
      }
    }
  };
  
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
          {user && (
            <Link
              to="/employee/intake"
              className={`text-sm font-medium transition-colors hover:text-primary ${
                isActive("/employee/intake") ? "text-primary" : "text-muted-foreground"
              }`}
            >
              Employee Portal
            </Link>
          )}
          {user && (
            <Link
              to="/results"
              className={`text-sm font-medium transition-colors hover:text-primary ${
                isActive("/results") ? "text-primary" : "text-muted-foreground"
              }`}
            >
              Results
            </Link>
          )}
          {userRole === 'admin' && (
            <Link
              to="/admin"
              className={`text-sm font-medium transition-colors hover:text-primary ${
                isActive("/admin") ? "text-primary" : "text-muted-foreground"
              }`}
            >
              Admin Dashboard
            </Link>
          )}
        </nav>
        
        <div className="flex items-center space-x-3">
          {user ? (
            <div className="flex items-center space-x-3">
              <span className="text-sm text-muted-foreground">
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