import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/components/ui/use-toast';
import { logError, logInfo } from '@/utils/errorLogger';

export const useLinkedInAuth = () => {
  const [isConnecting, setIsConnecting] = useState(false);
  const [linkedInProfile, setLinkedInProfile] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    checkLinkedInConnection();
  }, []);

  const checkLinkedInConnection = async () => {
    try {
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('linkedin_connected, linkedin_profile_data, linkedin_url')
        .eq('user_id', (await supabase.auth.getUser()).data.user?.id)
        .single();

      if (error && error.code !== 'PGRST116') {
        logError('useLinkedInAuth', error, { context: 'checkLinkedInConnection' });
        return;
      }

      if (profile) {
        setIsConnected(profile.linkedin_connected || false);
        setLinkedInProfile(profile.linkedin_profile_data);
      }
    } catch (error) {
      logError('useLinkedInAuth', error, { context: 'checkLinkedInConnection' });
    }
  };

  const connectLinkedIn = async () => {
    setIsConnecting(true);
    
    try {
      logInfo('useLinkedInAuth', 'Starting LinkedIn OAuth connection');
      
      // Use current route to maintain context after OAuth callback
      const currentPath = window.location.pathname + window.location.search;
      const baseUrl = currentPath.includes('?') 
        ? currentPath.split('?')[0] 
        : currentPath;
      
      const redirectUrl = `${window.location.origin}${baseUrl}?linkedin=callback`;
      
      logInfo('useLinkedInAuth', 'LinkedIn OAuth redirect URL', { redirectUrl });
      
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'linkedin_oidc',
        options: {
          redirectTo: redirectUrl,
          scopes: 'profile email openid'
        }
      });

      if (error) {
        logError('useLinkedInAuth', error, { context: 'connectLinkedIn' });
        setIsConnecting(false);
        throw error;
      }

      logInfo('useLinkedInAuth', 'LinkedIn OAuth initiated successfully');
      // Note: Don't set isConnecting to false here as the redirect will happen
      
    } catch (error) {
      logError('useLinkedInAuth', error, { context: 'connectLinkedIn' });
      setIsConnecting(false);
      
      toast({
        title: "Connection Failed",
        description: "Failed to connect to LinkedIn. Please try again.",
        variant: "destructive",
      });
      
      throw error; // Re-throw for caller handling
    }
  };

  const handleLinkedInCallback = async () => {
    try {
      logInfo('useLinkedInAuth', 'Processing LinkedIn OAuth callback');
      setIsConnecting(true);
      
      // Wait a moment for auth state to settle after OAuth redirect
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      
      if (sessionError) {
        logError('useLinkedInAuth', sessionError, { context: 'handleLinkedInCallback' });
        throw sessionError;
      }

      if (!session) {
        logError('useLinkedInAuth', 'No session found after LinkedIn OAuth', { context: 'handleLinkedInCallback' });
        throw new Error('No session found after LinkedIn OAuth');
      }

      logInfo('useLinkedInAuth', 'Session found, calling edge function to process LinkedIn profile');
      
      // Call edge function to securely fetch and save LinkedIn profile
      const { data, error } = await supabase.functions.invoke('linkedin-profile', {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      if (error) {
        logError('useLinkedInAuth', error, { context: 'linkedin-profile-function' });
        throw error;
      }

      if (data?.success) {
        setLinkedInProfile(data.profile);
        setIsConnected(true);
        
        toast({
          title: "LinkedIn Connected!",
          description: data.message || "Your LinkedIn profile has been connected successfully.",
        });
        
        // Refresh the connection status
        await checkLinkedInConnection();
        
        logInfo('useLinkedInAuth', 'LinkedIn profile connected successfully');
        return true;
      } else {
        throw new Error(data?.error || 'Failed to process LinkedIn profile');
      }
      
    } catch (error) {
      logError('useLinkedInAuth', error, { context: 'handleLinkedInCallback' });
      
      toast({
        title: "Connection Error",
        description: "Failed to process LinkedIn connection. Please try again.",
        variant: "destructive",
      });
      
      return false;
    } finally {
      setIsConnecting(false);
    }
  };

  // Note: LinkedIn profile fetching is now handled by edge function
  // for better security and token management

  const disconnectLinkedIn = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        throw new Error('User not authenticated');
      }

      const { error } = await supabase
        .from('profiles')
        .update({
          linkedin_connected: false,
          linkedin_profile_data: null,
          linkedin_url: null,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', user.id);

      if (error) {
        logError('useLinkedInAuth', error, { context: 'disconnectLinkedIn' });
        throw error;
      }

      setIsConnected(false);
      setLinkedInProfile(null);
      
      toast({
        title: "LinkedIn Disconnected",
        description: "Your LinkedIn account has been disconnected.",
      });

      logInfo('useLinkedInAuth', 'LinkedIn profile disconnected successfully');
    } catch (error) {
      logError('useLinkedInAuth', error, { context: 'disconnectLinkedIn' });
      
      toast({
        title: "Disconnection Failed",
        description: "Failed to disconnect LinkedIn. Please try again.",
        variant: "destructive",
      });
    }
  };

  return {
    isConnecting,
    isConnected,
    linkedInProfile,
    connectLinkedIn,
    disconnectLinkedIn,
    handleLinkedInCallback,
    checkLinkedInConnection,
  };
};