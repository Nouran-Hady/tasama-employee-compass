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
      
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'linkedin_oidc',
        options: {
          redirectTo: `${window.location.origin}/employee/intake/linkedin`,
          scopes: 'profile email openid'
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
    try {
      logInfo('useLinkedInAuth', 'Processing LinkedIn OAuth callback');
      
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      
      if (sessionError) {
        logError('useLinkedInAuth', sessionError, { context: 'handleLinkedInCallback' });
        throw sessionError;
      }

      if (session?.provider_token) {
        // Fetch LinkedIn profile data using the provider token
        const profileData = await fetchLinkedInProfile(session.provider_token);
        
        if (profileData) {
          await saveLinkedInProfile(profileData, session.user.id);
          setLinkedInProfile(profileData);
          setIsConnected(true);
          
          toast({
            title: "LinkedIn Connected!",
            description: "Your LinkedIn profile has been connected successfully.",
          });
          
          return true;
        }
      }
      
      return false;
    } catch (error) {
      logError('useLinkedInAuth', error, { context: 'handleLinkedInCallback' });
      
      toast({
        title: "Connection Error",
        description: "Failed to process LinkedIn connection. Please try again.",
        variant: "destructive",
      });
      
      return false;
    }
  };

  const fetchLinkedInProfile = async (accessToken: string) => {
    try {
      // Fetch basic profile information
      const profileResponse = await fetch('https://api.linkedin.com/v2/people/~:(id,firstName,lastName,headline,summary,industryName,positions)', {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'cache-control': 'no-cache',
          'X-Restli-Protocol-Version': '2.0.0',
        },
      });

      if (!profileResponse.ok) {
        throw new Error(`LinkedIn API error: ${profileResponse.status}`);
      }

      const profileData = await profileResponse.json();
      
      // Fetch email address
      const emailResponse = await fetch('https://api.linkedin.com/v2/emailAddress?q=members&projection=(elements*(handle~))', {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'cache-control': 'no-cache',
          'X-Restli-Protocol-Version': '2.0.0',
        },
      });

      let emailData = null;
      if (emailResponse.ok) {
        emailData = await emailResponse.json();
      }

      return {
        ...profileData,
        email: emailData?.elements?.[0]?.['handle~']?.emailAddress || null,
        connectedAt: new Date().toISOString(),
      };
    } catch (error) {
      logError('useLinkedInAuth', error, { context: 'fetchLinkedInProfile' });
      return null;
    }
  };

  const saveLinkedInProfile = async (profileData: any, userId: string) => {
    try {
      const { error } = await supabase
        .from('profiles')
        .upsert({
          user_id: userId,
          linkedin_connected: true,
          linkedin_profile_data: profileData,
          linkedin_url: `https://www.linkedin.com/in/${profileData.id}`,
          updated_at: new Date().toISOString(),
        });

      if (error) {
        logError('useLinkedInAuth', error, { context: 'saveLinkedInProfile' });
        throw error;
      }

      logInfo('useLinkedInAuth', 'LinkedIn profile saved successfully');
    } catch (error) {
      logError('useLinkedInAuth', error, { context: 'saveLinkedInProfile' });
      throw error;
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
    handleLinkedInCallback,
    handleLinkedInServerCallback,
    checkLinkedInConnection,
  };
};