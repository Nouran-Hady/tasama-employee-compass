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
      
      const redirectUrl = 'https://buzlietnzgkfyguerqpw.supabase.co/auth/v1/callback';
      
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'linkedin_oidc',
        options: {
          redirectTo: redirectUrl,
          scopes: 'openid profile email',
          queryParams: { prompt: 'consent' }
        }
      });

      if (error) {
        logError('useLinkedInAuth', error, { context: 'connectLinkedIn' });
        throw error;
      }

      logInfo('useLinkedInAuth', 'LinkedIn OAuth initiated successfully');
      
    } catch (error) {
      logError('useLinkedInAuth', error, { context: 'connectLinkedIn' });
      
      toast({
        title: "Connection Failed",
        description: "Failed to connect to LinkedIn. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsConnecting(false);
    }
  };

  const handleLinkedInServerCallback = async () => {
    try {
      const url = new URL(window.location.href);
      const code = url.searchParams.get('code');
      if (!code) return null;

      logInfo('useLinkedInAuth', 'Processing LinkedIn server callback with code');

      // Get current supabase session
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        logError('useLinkedInAuth', 'No supabase session found for server callback');
        throw new Error('No active session found');
      }

      const clientAccessToken = session.access_token;
      if (!clientAccessToken) {
        throw new Error('No client session access token available');
      }

      // Call edge function for server-side exchange
      const redirect_uri = `${window.location.origin}/employee/intake/linkedin`;
      const { data: result, error } = await supabase.functions.invoke('linkedin-exchange', {
        body: { code, redirect_uri }
      });

      if (error) {
        logError('useLinkedInAuth', error, { context: 'LinkedIn server exchange failed' });
        throw new Error(error.message || 'LinkedIn exchange failed');
      }

      if (result?.success) {
        logInfo('useLinkedInAuth', 'LinkedIn server exchange succeeded');
        
        // Clear URL params
        window.history.replaceState({}, document.title, window.location.pathname);
        
        // Update local state
        await checkLinkedInConnection();
        
        toast({
          title: "LinkedIn Connected!",
          description: "Your LinkedIn profile has been connected successfully.",
        });
        
        return true;
      }

      return false;
    } catch (error) {
      logError('useLinkedInAuth', error, { context: 'handleLinkedInServerCallback' });
      
      toast({
        title: "Connection Error",
        description: "Failed to process LinkedIn connection. Please try again.",
        variant: "destructive",
      });
      
      return false;
    }
  };

  const handleLinkedInCallback = async () => {
    // Legacy callback handler - now redirects to server-side flow
    logInfo('useLinkedInAuth', 'Redirecting to server-side LinkedIn flow');
    return await handleLinkedInServerCallback();
  };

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
    handleLinkedInServerCallback,
    checkLinkedInConnection,
  };
};