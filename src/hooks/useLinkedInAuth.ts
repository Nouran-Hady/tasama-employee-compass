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

    // Listen for auth state changes to detect LinkedIn login
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (event === 'SIGNED_IN' && session?.user) {
          // Check if this was a LinkedIn login by checking the provider
          const provider = session.user.app_metadata?.provider;
          if (provider === 'linkedin_oidc') {
            logInfo('useLinkedInAuth', 'LinkedIn authentication detected, updating profile');
            
            // Wait a moment for the profile to be processed, then refresh
            setTimeout(() => {
              checkLinkedInConnection();
              toast({
                title: "LinkedIn Connected!",
                description: "Your LinkedIn profile has been connected successfully.",
              });
            }, 1000);
          }
        }
      }
    );

    return () => subscription.unsubscribe();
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
    checkLinkedInConnection,
  };
};