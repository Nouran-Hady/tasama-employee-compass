import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

interface LinkedInProfile {
  id: string;
  firstName: {
    localized: { [key: string]: string };
    preferredLocale: { country: string; language: string };
  };
  lastName: {
    localized: { [key: string]: string };
    preferredLocale: { country: string; language: string };
  };
  profilePicture?: {
    displayImage: string;
  };
  headline?: {
    localized: { [key: string]: string };
  };
}

export const useLinkedInAuth = () => {
  const [isConnecting, setIsConnecting] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [linkedInProfile, setLinkedInProfile] = useState<LinkedInProfile | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    checkLinkedInConnection();
  }, []);

  const checkLinkedInConnection = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: profile } = await supabase
        .from('profiles')
        .select('linkedin_connected, linkedin_profile_data')
        .eq('user_id', user.id)
        .single();

      if (profile?.linkedin_connected && profile?.linkedin_profile_data) {
        setIsConnected(true);
        setLinkedInProfile(profile.linkedin_profile_data as unknown as LinkedInProfile);
      }
    } catch (error) {
      console.error('Error checking LinkedIn connection:', error);
    }
  };

  const connectLinkedIn = async () => {
    try {
      setIsConnecting(true);
      
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'linkedin_oidc',
        options: {
          scopes: 'openid profile email',
          redirectTo: `${window.location.origin}/employee/intake?step=2&linkedin=connected`
        }
      });

      if (error) {
        throw error;
      }

      // The actual connection will be handled by the auth state change
      toast({
        title: "LinkedIn Connection",
        description: "Redirecting to LinkedIn for authorization...",
      });

    } catch (error: any) {
      console.error('LinkedIn connection error:', error);
      toast({
        title: "Connection Failed",
        description: error.message || "Failed to connect to LinkedIn",
        variant: "destructive"
      });
      setIsConnecting(false);
    }
  };

  const disconnectLinkedIn = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Update profile to remove LinkedIn connection
      const { error } = await supabase
        .from('profiles')
        .update({
          linkedin_connected: false,
          linkedin_profile_data: null,
          data_sources: ['CV']
        })
        .eq('user_id', user.id);

      if (error) throw error;

      setIsConnected(false);
      setLinkedInProfile(null);

      toast({
        title: "LinkedIn Disconnected",
        description: "Your LinkedIn account has been disconnected successfully.",
      });

    } catch (error: any) {
      console.error('LinkedIn disconnection error:', error);
      toast({
        title: "Disconnection Failed",
        description: error.message || "Failed to disconnect LinkedIn",
        variant: "destructive"
      });
    }
  };

  return {
    isConnecting,
    isConnected,
    linkedInProfile,
    connectLinkedIn,
    disconnectLinkedIn,
    checkLinkedInConnection
  };
};