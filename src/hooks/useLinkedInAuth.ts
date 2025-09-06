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
        .select('*')
        .eq('user_id', (await supabase.auth.getUser()).data.user?.id)
        .single();

      if (error && error.code !== 'PGRST116') {
        logError('useLinkedInAuth', error, { context: 'checkLinkedInConnection' });
        return;
      }

      // Since LinkedIn backend is removed, always show as disconnected
      setIsConnected(false);
      setLinkedInProfile(null);
    } catch (error) {
      logError('useLinkedInAuth', error, { context: 'checkLinkedInConnection' });
    }
  };

  const connectLinkedIn = async () => {
    setIsConnecting(true);
    
    try {
      // LinkedIn backend functionality has been removed
      // This will show a message to the user that the feature is not available
      toast({
        title: "Feature Not Available",
        description: "LinkedIn integration has been disabled.",
        variant: "destructive",
      });
      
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
      // Since LinkedIn backend is removed, just show message
      toast({
        title: "Feature Not Available", 
        description: "LinkedIn integration has been disabled.",
        variant: "destructive",
      });
    } catch (error) {
      logError('useLinkedInAuth', error, { context: 'disconnectLinkedIn' });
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