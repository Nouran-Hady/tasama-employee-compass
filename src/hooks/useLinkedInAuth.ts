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

      logInfo('useLinkedInAuth', 'Session found, fetching LinkedIn profile directly');
      
      // Check if we have the provider token for LinkedIn API calls
      const providerToken = session.provider_token;
      if (!providerToken) {
        logError('useLinkedInAuth', 'No provider token found in session', { context: 'handleLinkedInCallback' });
        throw new Error('LinkedIn access token not available');
      }

      // Fetch LinkedIn profile data directly from client
      const profileData = await fetchLinkedInProfile(providerToken);
      
      if (!profileData) {
        throw new Error('Failed to fetch LinkedIn profile data');
      }

      // Save profile data to Supabase profiles table
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        throw new Error('User not authenticated');
      }

      const { error: updateError } = await supabase
        .from('profiles')
        .upsert({
          user_id: user.id,
          full_name: profileData.name,
          email: profileData.email,
          job_title: profileData.headline,
          linkedin_url: profileData.publicProfileUrl,
          linkedin_connected: true,
          linkedin_profile_data: profileData,
          data_sources: ['CV', 'LinkedIn'],
          updated_at: new Date().toISOString(),
        }, {
          onConflict: 'user_id'
        });

      if (updateError) {
        logError('useLinkedInAuth', updateError, { context: 'saveLinkedInProfile' });
        throw updateError;
      }

      setLinkedInProfile(profileData);
      setIsConnected(true);
      
      toast({
        title: "LinkedIn Connected!",
        description: "Your LinkedIn profile has been connected successfully.",
      });
      
      // Refresh the connection status
      await checkLinkedInConnection();
      
      logInfo('useLinkedInAuth', 'LinkedIn profile connected successfully');
      return true;
      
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

  const fetchLinkedInProfile = async (accessToken: string) => {
    try {
      logInfo('useLinkedInAuth', 'Fetching LinkedIn profile data');
      
      // Fetch basic profile information
      const profileResponse = await fetch('https://api.linkedin.com/v2/people/~?projection=(id,firstName,lastName,headline,publicProfileUrl)', {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      });

      if (!profileResponse.ok) {
        logError('useLinkedInAuth', `LinkedIn profile API error: ${profileResponse.status}`, { context: 'fetchLinkedInProfile' });
        throw new Error(`LinkedIn API error: ${profileResponse.status}`);
      }

      const profileData = await profileResponse.json();
      
      // Fetch email address
      const emailResponse = await fetch('https://api.linkedin.com/v2/emailAddress?q=members&projection=(elements*(handle~))', {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      });

      let email = null;
      if (emailResponse.ok) {
        const emailData = await emailResponse.json();
        email = emailData.elements?.[0]?.['handle~']?.emailAddress;
      }

      // Format the profile data
      const formattedProfile = {
        id: profileData.id,
        name: `${profileData.firstName?.localized?.en_US || ''} ${profileData.lastName?.localized?.en_US || ''}`.trim(),
        headline: profileData.headline?.localized?.en_US || '',
        publicProfileUrl: profileData.publicProfileUrl,
        email: email,
        connectedAt: new Date().toISOString(),
      };

      logInfo('useLinkedInAuth', 'LinkedIn profile data fetched successfully');
      return formattedProfile;
      
    } catch (error) {
      logError('useLinkedInAuth', error, { context: 'fetchLinkedInProfile' });
      return null;
    }
  };

  // Note: LinkedIn profile fetching is now handled directly on the client
  // during the OAuth callback when the provider token is available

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