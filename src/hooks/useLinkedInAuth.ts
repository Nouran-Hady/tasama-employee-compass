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
      (event, session) => {
        if (event === 'SIGNED_IN' && session?.user?.app_metadata?.provider === 'linkedin_oidc') {
          handleLinkedInSession(session);
        }
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  const checkLinkedInConnection = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (session?.user?.app_metadata?.provider === 'linkedin_oidc') {
        handleLinkedInSession(session);
      } else {
        setIsConnected(false);
        setLinkedInProfile(null);
      }
    } catch (error) {
      logError('useLinkedInAuth', error, { context: 'checkLinkedInConnection' });
      setIsConnected(false);
      setLinkedInProfile(null);
    }
  };

  const handleLinkedInSession = async (session: any) => {
    try {
      const user = session.user;
      const linkedInData = {
        id: user.user_metadata?.sub || user.id,
        name: user.user_metadata?.name || `${user.user_metadata?.given_name || ''} ${user.user_metadata?.family_name || ''}`.trim(),
        email: user.email,
        picture: user.user_metadata?.picture,
        profile_url: user.user_metadata?.profile_url
      };

      // Update user profile with LinkedIn data
      const { error: updateError } = await supabase
        .from('profiles')
        .upsert({
          user_id: user.id,
          linkedin_profile_picture: user.user_metadata?.picture,
          linkedin_username: user.user_metadata?.name,
          linkedin_profile_url: user.user_metadata?.profile_url
        }, { onConflict: 'user_id' });

      if (updateError) {
        console.error('Failed to update profile with LinkedIn data:', updateError);
      }

      setLinkedInProfile(linkedInData);
      setIsConnected(true);
      
      logInfo('useLinkedInAuth', 'LinkedIn profile connected successfully', linkedInData);
    } catch (error) {
      logError('useLinkedInAuth', error, { context: 'handleLinkedInSession' });
    }
  };

  const connectLinkedIn = async () => {
    setIsConnecting(true);
    
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'linkedin_oidc',
        options: {
          redirectTo: `${window.location.origin}${window.location.pathname}`,
          scopes: 'openid profile email'
        }
      });

      if (error) {
        logError('useLinkedInAuth', error, { context: 'connectLinkedIn' });
        toast({
          title: "Connection Failed",
          description: "Failed to connect to LinkedIn. Please try again.",
          variant: "destructive",
        });
      }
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
      await supabase.auth.signOut();
      setIsConnected(false);
      setLinkedInProfile(null);
      
      toast({
        title: "Disconnected",
        description: "Successfully disconnected from LinkedIn.",
      });
    } catch (error) {
      logError('useLinkedInAuth', error, { context: 'disconnectLinkedIn' });
      toast({
        title: "Error",
        description: "Failed to disconnect from LinkedIn.",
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