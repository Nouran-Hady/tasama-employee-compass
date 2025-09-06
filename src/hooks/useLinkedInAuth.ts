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
    logInfo('useLinkedInAuth', 'Initializing LinkedIn connection check');
    checkLinkedInConnection();
  }, []);

  const checkLinkedInConnection = async () => {
    try {
      logInfo('useLinkedInAuth', 'Checking existing LinkedIn connection');
      const { data: { user } } = await supabase.auth.getUser();
      logInfo('useLinkedInAuth', `User retrieved: ${user?.id || 'No user'}`);
      if (!user) return;

      const { data: profile, error } = await supabase
        .from('profiles')
        .select('linkedin_id, linkedin_headline, linkedin_profile_picture, linkedin_profile_url')
        .eq('user_id', user.id)
        .single();

      if (error && error.code !== 'PGRST116') {
        logError('useLinkedInAuth', error, { context: 'checkLinkedInConnection' });
        return;
      }

      if (profile) {
        logInfo('useLinkedInAuth', 'Existing LinkedIn profile found', { profile });
        setIsConnected(!!profile.linkedin_id);
        setLinkedInProfile({
          id: profile.linkedin_id,
          name: profile.linkedin_headline || '',
          headline: profile.linkedin_headline || '',
          publicProfileUrl: profile.linkedin_profile_url || '',
          profilePicture: profile.linkedin_profile_picture || '',
        });
      } else {
        logInfo('useLinkedInAuth', 'No existing LinkedIn profile found');
      }
    } catch (err) {
      logError('useLinkedInAuth', err, { context: 'checkLinkedInConnection' });
    }
  };

  const connectLinkedIn = async () => {
    setIsConnecting(true);
    try {
      logInfo('useLinkedInAuth', 'Starting LinkedIn OAuth connection');

      const redirectUrl = `${window.location.origin}/employee/intake/linkedin`;
      logInfo('useLinkedInAuth', `Redirect URL set to: ${redirectUrl}`);

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'linkedin_oidc',
        options: {
          redirectTo: redirectUrl,
          scopes: 'openid profile email',
          queryParams: { prompt: 'consent' },
        },
      });

      if (error) throw error;

      logInfo('useLinkedInAuth', 'LinkedIn OAuth initiated successfully');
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

      await new Promise((resolve) => setTimeout(resolve, 1500));
      let { data: { session }, error: sessionError } = await supabase.auth.getSession();
      logInfo('useLinkedInAuth', `Session retrieved: ${!!session}`);

      if (sessionError || !session) {
        logError('useLinkedInAuth', sessionError || 'No session found', {
          context: 'handleLinkedInCallback',
        });
        throw new Error('Session not established after LinkedIn sign-in');
      }

      if (!session.provider_token) {
        logInfo('useLinkedInAuth', 'No provider token found, attempting refresh');
        const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession();
        if (refreshError || !refreshed.session?.provider_token) {
          throw new Error('LinkedIn provider token unavailable after refresh');
        }
        session = refreshed.session;
        logInfo('useLinkedInAuth', 'Provider token refreshed successfully');
      }

      const accessToken = session.provider_token!;
      logInfo('useLinkedInAuth', 'Fetched LinkedIn provider token');

        const profileData = await fetchLinkedInProfile(accessToken);
        logInfo('useLinkedInAuth', 'LinkedIn profile data fetched', { profileData });

        if (!profileData) throw new Error('Failed to fetch LinkedIn profile data');

        const { data: { user } } = await supabase.auth.getUser();
        logInfo('useLinkedInAuth', `Authenticated user: ${user?.id}`);
        if (!user) throw new Error('User not authenticated');

        const { error: updateError } = await supabase.from('profiles').upsert(
          {
            user_id: user.id,
            full_name: profileData.name,
            email: profileData.email,
            job_title: profileData.headline,
            linkedin_profile_url: profileData.publicProfileUrl,
            linkedin_id: profileData.id,
            linkedin_headline: profileData.headline,
            linkedin_profile_picture: null,
            data_sources: ['CV', 'LinkedIn'],
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        );

      if (updateError) {
        logError('useLinkedInAuth', updateError, { context: 'updateProfile' });
        throw updateError;
      }

      logInfo('useLinkedInAuth', 'LinkedIn profile saved successfully in Supabase');

      setLinkedInProfile(profileData);
      setIsConnected(true);

      toast({
        title: 'LinkedIn Connected!',
        description: 'Your LinkedIn profile has been connected successfully.',
      });

      await checkLinkedInConnection();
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

  const fetchLinkedInProfile = async (accessToken: string) => {
    try {
      logInfo('useLinkedInAuth', 'Fetching LinkedIn profile data');

      const profileResponse = await fetch(
        'https://api.linkedin.com/v2/me?projection=(id,localizedFirstName,localizedLastName,headline,vanityName)',
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      logInfo('useLinkedInAuth', `Profile response: ${profileResponse.status}`);
      if (!profileResponse.ok) throw new Error(`LinkedIn profile API error: ${profileResponse.status}`);
      const profileData = await profileResponse.json();

      const emailResponse = await fetch(
        'https://api.linkedin.com/v2/emailAddress?q=members&projection=(elements*(handle~))',
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      logInfo('useLinkedInAuth', `Email response: ${emailResponse.status}`);

      let email = null;
      if (emailResponse.ok) {
        const emailData = await emailResponse.json();
        email = emailData.elements?.[0]?.['handle~']?.emailAddress;
      }

      const finalData = {
        id: profileData.id,
        name: `${profileData.localizedFirstName} ${profileData.localizedLastName}`,
        headline: profileData.headline || '',
        publicProfileUrl: `https://www.linkedin.com/in/${profileData.vanityName}`,
        email,
        connectedAt: new Date().toISOString(),
      };
      logInfo('useLinkedInAuth', 'Constructed LinkedIn profile data', finalData);
      return finalData;
    } catch (err) {
      logError('useLinkedInAuth', err, { context: 'fetchLinkedInProfile' });
      return null;
    }
  };

  const disconnectLinkedIn = async () => {
    try {
      logInfo('useLinkedInAuth', 'Disconnecting LinkedIn account');
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('User not authenticated');

      const { error } = await supabase
        .from('profiles')
        .update({
          linkedin_id: null,
          linkedin_headline: null,
          linkedin_profile_picture: null,
          linkedin_profile_url: null,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', user.id);

      if (error) throw error;

      logInfo('useLinkedInAuth', 'LinkedIn disconnected successfully');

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
