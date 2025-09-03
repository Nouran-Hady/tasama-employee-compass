import { useState, useEffect } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { logError, logInfo } from '@/utils/errorLogger';

export const useAuth = () => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [userRole, setUserRole] = useState<string>('employee');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Get initial session
    const getInitialSession = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        if (error) {
          logError('useAuth', error, { context: 'getInitialSession' });
        } else {
          setSession(session);
          setUser(session?.user || null);
          if (session?.user) {
            await fetchUserRole(session.user.id);
          }
        }
      } catch (error) {
        logError('useAuth', error, { context: 'getInitialSession' });
      } finally {
        setLoading(false);
      }
    };

    getInitialSession();

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        logInfo('useAuth', `Auth state changed: ${event}`, { 
          hasSession: !!session, 
          userId: session?.user?.id 
        });
        
        setSession(session);
        setUser(session?.user || null);
        
        if (session?.user) {
          // Fetch role without blocking auth state update
          setTimeout(() => fetchUserRole(session.user.id), 0);
        } else {
          setUserRole('employee');
        }
        
        setLoading(false);
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  const fetchUserRole = async (userId: string) => {
    try {
      const { data: roleData, error } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', userId)
        .single();
      
      if (error) {
        logError('useAuth', error, { context: 'fetchUserRole', userId });
        setUserRole('employee'); // Default fallback
      } else if (roleData) {
        setUserRole(roleData.role);
      }
    } catch (error) {
      logError('useAuth', error, { context: 'fetchUserRole', userId });
      setUserRole('employee');
    }
  };

  const signOut = async () => {
    try {
      logInfo('useAuth', 'Signing out user');
      
      // Clear state immediately
      setUser(null);
      setSession(null);
      setUserRole('employee');
      
      const { error } = await supabase.auth.signOut();
      
      if (error) {
        logError('useAuth', error, { context: 'signOut' });
        throw error;
      }
      
      logInfo('useAuth', 'Sign out successful');
    } catch (error) {
      logError('useAuth', error, { context: 'signOut' });
      throw error;
    }
  };

  return {
    user,
    session,
    userRole,
    loading,
    signOut
  };
};