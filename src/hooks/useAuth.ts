import { useState, useEffect } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { logError, logInfo } from '@/utils/errorLogger';
import type { AppRole, UserRole } from '@/types/database';

export const useAuth = () => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [userRole, setUserRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [roleLoading, setRoleLoading] = useState(false);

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
          // Fetch role - loading state managed by roleLoading
          fetchUserRole(session.user.id);
        } else {
          setUserRole(null);
        }
        
        setLoading(false);
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  const fetchUserRole = async (userId: string) => {
    setRoleLoading(true);
    try {
      logInfo('useAuth', 'Fetching user role', { userId });
      
      const { data: roleData, error } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', userId)
        .maybeSingle();
      
      if (error) {
        logError('useAuth', error, { context: 'fetchUserRole', userId, errorCode: error.code });
        setUserRole('employee'); // Default fallback
        return;
      }
      
      if (roleData && roleData.role) {
        logInfo('useAuth', 'User role fetched successfully', { userId, role: roleData.role });
        setUserRole(roleData.role as AppRole);
      } else {
        logInfo('useAuth', 'No role found, defaulting to employee', { userId });
        setUserRole('employee');
      }
    } catch (error) {
      logError('useAuth', error, { context: 'fetchUserRole', userId });
      setUserRole('employee');
    } finally {
      setRoleLoading(false);
    }
  };

  const signOut = async () => {
    try {
      logInfo('useAuth', 'Signing out user');
      
      // Clear state immediately
      setUser(null);
      setSession(null);
      setUserRole('employee');

      // Drop any in-progress onboarding data so it never leaks into the next session
      sessionStorage.removeItem('onboarding_progress');
      sessionStorage.removeItem('unsavedData');

      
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
    userRole: userRole || 'employee',
    // Only block rendering during the initial session load. Later role refreshes
    // (token refresh, tab focus) must not unmount protected pages and wipe their state.
    loading: loading || (roleLoading && userRole === null),
    signOut
  };
};