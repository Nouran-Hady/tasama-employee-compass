import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/components/ui/use-toast';
import { logError, logInfo } from '@/utils/errorLogger';

export const useLinkedInAuth = () => {
  const [isConnecting, setIsConnecting] = useState(false);
  const [linkedInProfile, setLinkedInProfile] = useState<any>(null);
  const [isConnected, setIsConnected] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    checkLinkedInConnection();
  }, []);

  const checkLinkedInConnection = async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { data: profile, error } = await supabase
        .from('profiles')
        .select('linkedin_connected, linkedin_profile_data, linkedin_url')
        .eq('user_id', user.id)
        .single();

      if (error && error.code !== 'PGRST116') {
        logError('useLinkedInAuth', error, { context: 'checkLinkedInConnection' });
        return;
      }

      if (profile) {
        setIsConnected(profile.linkedin_connected || false);
        setLinkedInProfile(profile.linkedin_profile_data);
      }
    } catch (err) {
      logError('useLinkedInAuth', err, { context: 'checkLinkedInConnection' });
    }
  };

  const connectLinkedIn = async () => {
    setIsConnecting(true);
    try {
      logInfo('useLinkedInAuth', 'Starting LinkedIn OAuth connection');

      // Use a dedicated LinkedIn callback route
      const redirectUrl = `${window.location.origin}/employee/intake/linkedin`;

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'linkedin_oidc',
        options: {
          redirectTo: redirectUrl,
          scopes: 'openid profile email',
          queryParams: { prompt: 'consent' }, // ensures fresh token
        },
      });

      if (error) {
        throw error;
      }

      // Redirect handled by Supabase automatically
    } catch (err) {
      logError('useLinkedInAuth', err, { context: 'connectLinkedIn' });
      toast({
        title: 'Connection Failed',
        description: 'Failed to connect to LinkedIn. Please try again.',
        variant: 'destructive',
      });
      setIsConnecting(false);
    }
  };

  const handleLinkedInCallback = async () => {
    try {
      logInfo('useLinkedInAuth', 'Processing LinkedIn OAuth callback');
      setIsConnecting(true);

      // Check for LinkedIn callback code in URL
      const url = new URL(window.location.href);
      const code = url.searchParams.get('code');
      
      if (code) {
        // Use server-side exchange via edge function
        const result = await handleLinkedInServerCallback(code);
        if (result) {
          // Success - update local state
          setLinkedInProfile(result.profile);
          setIsConnected(true);
          
          toast({
            title: 'LinkedIn Connected!',
            description: 'Your LinkedIn profile has been connected successfully.',
          });

          await checkLinkedInConnection();
          logInfo('useLinkedInAuth', 'LinkedIn profile connected successfully via server exchange');
          return true;
        }
      }

      // Fallback to old method if no code or server exchange fails
      return await handleLinkedInCallbackLegacy();
    } catch (err) {
      logError('useLinkedInAuth', err, { context: 'handleLinkedInCallback' });
      toast({
        title: 'Connection Error',
        description: 'Failed to process LinkedIn connection. Please try again.',
        variant: 'destructive',
      });
      return false;
    } finally {
      setIsConnecting(false);
    }
  };

  const handleLinkedInServerCallback = async (code: string) => {
    try {
      // Get current supabase session (must exist)
      let { data: { session } } = await supabase.auth.getSession();
      
      if (!session) {
        console.warn('No supabase session client-side; attempting to get session from URL');
        // Try to get session from URL if available
        if ((supabase.auth as any).getSessionFromUrl) {
          await (supabase.auth as any).getSessionFromUrl({ storeSession: true });
        }
        // Re-get session after possible store
        const { data: { session: session2 } } = await supabase.auth.getSession();
        session = session2;
      }

      const clientAccessToken = session?.access_token;
      if (!clientAccessToken) {
        throw new Error('No client session access token available to identify user.');
      }

      // Call edge function using supabase functions
      const redirect_uri = `${window.location.origin}/employee/intake/linkedin`;
      
      const { data, error } = await supabase.functions.invoke('linkedin-exchange', {
        body: { code, redirect_uri },
        headers: { 
          'Authorization': `Bearer ${clientAccessToken}`,
          'Content-Type': 'application/json'
        }
      });

      if (error) {
        console.error('LinkedIn exchange failed:', error);
        throw new Error(error.message || 'LinkedIn exchange failed');
      }

      console.log('LinkedIn exchange succeeded', data);
      
      // Clear URL params
      window.history.replaceState({}, document.title, window.location.pathname);

      return data;
    } catch (err) {
      console.error('handleLinkedInServerCallback error', err);
      logError('useLinkedInAuth', err, { context: 'handleLinkedInServerCallback' });
      return null;
    }
  };

  const handleLinkedInCallbackLegacy = async () => {
    try {
      // Allow Supabase to finalize session
      await new Promise((resolve) => setTimeout(resolve, 1500));

      let { data: { session }, error: sessionError } = await supabase.auth.getSession();

      if (sessionError || !session) {
        logError('useLinkedInAuth', sessionError || 'No session found', {
          context: 'handleLinkedInCallbackLegacy',
        });
        throw new Error('Session not established after LinkedIn sign-in');
      }

      // If provider token not present, try refreshing
      if (!session.provider_token) {
        const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession();
        if (refreshError || !refreshed.session?.provider_token) {
          throw new Error('LinkedIn provider token unavailable after refresh');
        }
        session = refreshed.session;
      }

      const accessToken = session.provider_token!;
      const profileData = await fetchLinkedInProfile(accessToken);
      if (!profileData) throw new Error('Failed to fetch LinkedIn profile data');

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('User not authenticated');

      const { error: updateError } = await supabase.from('profiles').upsert(
        {
          user_id: user.id,
          full_name: profileData.name,
          email: profileData.email,
          job_title: profileData.headline,
          linkedin_url: profileData.publicProfileUrl,
          linkedin_connected: true,
          linkedin_profile_data: profileData,
          data_sources: ['CV', 'LinkedIn'],
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );

      if (updateError) throw updateError;

      setLinkedInProfile(profileData);
      setIsConnected(true);

      toast({
        title: 'LinkedIn Connected!',
        description: 'Your LinkedIn profile has been connected successfully.',
      });

      await checkLinkedInConnection();
      logInfo('useLinkedInAuth', 'LinkedIn profile connected successfully (legacy method)');
      return true;
    } catch (err) {
      logError('useLinkedInAuth', err, { context: 'handleLinkedInCallbackLegacy' });
      throw err;
    }
  };

  const fetchLinkedInProfile = async (accessToken: string) => {
    try {
      logInfo('useLinkedInAuth', 'Fetching LinkedIn profile data');

      const profileResponse = await fetch(
        'https://api.linkedin.com/v2/me?projection=(id,localizedFirstName,localizedLastName,headline,vanityName)',
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
      if (!profileResponse.ok) throw new Error(`LinkedIn profile API error: ${profileResponse.status}`);
      const profileData = await profileResponse.json();

      const emailResponse = await fetch(
        'https://api.linkedin.com/v2/emailAddress?q=members&projection=(elements*(handle~))',
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
      let email = null;
      if (emailResponse.ok) {
        const emailData = await emailResponse.json();
        email = emailData.elements?.[0]?.['handle~']?.emailAddress;
      }

      return {
        id: profileData.id,
        name: `${profileData.localizedFirstName} ${profileData.localizedLastName}`,
        headline: profileData.headline || '',
        publicProfileUrl: `https://www.linkedin.com/in/${profileData.vanityName}`,
        email,
        connectedAt: new Date().toISOString(),
      };
    } catch (err) {
      logError('useLinkedInAuth', err, { context: 'fetchLinkedInProfile' });
      return null;
    }
  };

  const disconnectLinkedIn = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('User not authenticated');

      const { error } = await supabase
        .from('profiles')
        .update({
          linkedin_connected: false,
          linkedin_profile_data: null,
          linkedin_url: null,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', user.id);

      if (error) throw error;

      setIsConnected(false);
      setLinkedInProfile(null);
      toast({
        title: 'LinkedIn Disconnected',
        description: 'Your LinkedIn account has been disconnected.',
      });
    } catch (err) {
      logError('useLinkedInAuth', err, { context: 'disconnectLinkedIn' });
      toast({
        title: 'Disconnection Failed',
        description: 'Failed to disconnect LinkedIn. Please try again.',
        variant: 'destructive',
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