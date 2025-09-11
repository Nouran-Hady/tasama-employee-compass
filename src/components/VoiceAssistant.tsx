import React, { useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useToast } from '@/components/ui/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { Mic, MicOff, MessageCircle, Loader2 } from 'lucide-react';

interface VoiceAssistantProps {
  onEditSuggestion?: (section: string, field: string, value: string) => void;
  currentData?: any;
}

const VoiceAssistant: React.FC<VoiceAssistantProps> = ({ onEditSuggestion }) => {
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [conversation, setConversation] = useState<Array<{role: 'user' | 'assistant', content: string}>>([]);
  const [isVisible, setIsVisible] = useState(false);
  
  const { toast } = useToast();
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const startListening = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        }
      });

      // Try to use audio/wav for better OpenAI compatibility, fallback to webm
      let mimeType = 'audio/webm';
      if (MediaRecorder.isTypeSupported('audio/wav')) {
        mimeType = 'audio/wav';
      } else if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
        mimeType = 'audio/webm;codecs=opus';
      }

      mediaRecorderRef.current = new MediaRecorder(stream, {
        mimeType: mimeType,
      });

      audioChunksRef.current = [];
      
      mediaRecorderRef.current.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorderRef.current.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });
        await processAudioInput(audioBlob);
        
        // Stop all tracks to release microphone
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorderRef.current.start();
      setIsListening(true);
      
      toast({
        title: "Listening...",
        description: "Speak now, I'm listening!",
      });
    } catch (error) {
      console.error('Error accessing microphone:', error);
      toast({
        title: "Error",
        description: "Could not access microphone. Please check permissions.",
        variant: "destructive",
      });
    }
  };

  const stopListening = () => {
    if (mediaRecorderRef.current && isListening) {
      mediaRecorderRef.current.stop();
      setIsListening(false);
      setIsProcessing(true);
    }
  };

  const processAudioInput = async (audioBlob: Blob) => {
    console.log('Voice Assistant: Processing audio input...', audioBlob.size, 'bytes', audioBlob.type);
    
    // Add size validation
    if (audioBlob.size === 0) {
      throw new Error('Audio recording is empty');
    }
    
    if (audioBlob.size > 10 * 1024 * 1024) { // 10MB limit
      throw new Error('Audio file too large. Please record a shorter message.');
    }
    
    try {
      // Use FileReader for reliable base64 conversion
      const base64Audio = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = reader.result as string;
          // Remove the data URL prefix (e.g., "data:audio/webm;base64,")
          const base64Data = result.split(',')[1];
          resolve(base64Data);
        };
        reader.onerror = () => reject(new Error('Failed to read audio file'));
        reader.readAsDataURL(audioBlob);
      });
      
      console.log('Voice Assistant: Base64 length:', base64Audio.length);
      
      // Validate base64
      if (!base64Audio || base64Audio.length === 0) {
        throw new Error('Failed to convert audio to base64');
      }

      console.log('Voice Assistant: Calling transcription...');
      // Transcribe audio using HTTP call
      const transcriptionResponse = await fetch('https://buzlietnzgkfyguerqpw.supabase.co/functions/v1/voice-assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJ1emxpZXRuemdrZnlndWVycXB3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTY3MjIzNTgsImV4cCI6MjA3MjI5ODM1OH0.iHd0l6hFMQqeVugvaBvFfrZ4fNctX0M8ZEBV7oyu-5s',
        },
        body: JSON.stringify({
          action: 'transcribe',
          message: { audio: base64Audio }
        })
      });

      if (!transcriptionResponse.ok) {
        const errorText = await transcriptionResponse.text();
        console.error('Voice Assistant: Transcription HTTP error:', errorText);
        throw new Error(`Transcription failed: ${errorText}`);
      }

      const transcriptionData = await transcriptionResponse.json();

      console.log('Voice Assistant: Transcription successful:', transcriptionData);
      const transcription = transcriptionData.transcription;
      if (!transcription.trim()) {
        console.warn('Voice Assistant: No speech detected');
        toast({
          title: "No speech detected",
          description: "Please try speaking again.",
          variant: "destructive",
        });
        setIsProcessing(false);
        return;
      }

      // Add user message to conversation
      const newConversation = [...conversation, { role: 'user' as const, content: transcription }];
      setConversation(newConversation);

      console.log('Voice Assistant: Processing with AI...', transcription);
      // Process with AI using HTTP call
      const aiResponse = await fetch('https://buzlietnzgkfyguerqpw.supabase.co/functions/v1/voice-assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJ1emxpZXRuemdrZnlndWVycXB3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTY3MjIzNTgsImV4cCI6MjA3MjI5ODM1OH0.iHd0l6hFMQqeVugvaBvFfrZ4fNctX0M8ZEBV7oyu-5s',
        },
        body: JSON.stringify({
          action: 'process',
          message: transcription
        })
      });

      if (!aiResponse.ok) {
        const errorText = await aiResponse.text();
        console.error('Voice Assistant: AI processing HTTP error:', errorText);
        throw new Error(`AI processing failed: ${errorText}`);
      }

      const aiData = await aiResponse.json();

      console.log('Voice Assistant: AI response:', aiData);
      // Add AI response to conversation
      const finalConversation = [...newConversation, { role: 'assistant' as const, content: aiData.message }];
      setConversation(finalConversation);

      // Handle AI response
      if (aiData.action === 'edit' && onEditSuggestion) {
        console.log('Voice Assistant: Applying edit suggestion:', aiData);
        onEditSuggestion(aiData.section, aiData.field, aiData.value);
        toast({
          title: "Edit Suggested",
          description: aiData.message,
        });
      }

      // Synthesize AI response to speech
      if (aiData.message) {
        console.log('Voice Assistant: Synthesizing speech...');
        const audioResponse = await fetch('https://buzlietnzgkfyguerqpw.supabase.co/functions/v1/voice-assistant', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apikey': 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJ1emxpZXRuemdrZnlndWVycXB3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTY3MjIzNTgsImV4cCI6MjA3MjI5ODM1OH0.iHd0l6hFMQqeVugvaBvFfrZ4fNctX0M8ZEBV7oyu-5s',
          },
          body: JSON.stringify({
            action: 'synthesize',
            message: { text: aiData.message, voice: 'alloy' }
          })
        });

        if (audioResponse.ok) {
          const audioData = await audioResponse.json();
          if (audioData.audio) {
            console.log('Voice Assistant: Playing audio response');
            playAudio(audioData.audio);
          }
        } else {
          const errorText = await audioResponse.text();
          console.error('Voice Assistant: Audio synthesis HTTP error:', errorText);
        }
      }

    } catch (error) {
      console.error('Voice Assistant: Error processing audio:', error);
      toast({
        title: "Processing Error",
        description: "Failed to process voice input. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const playAudio = (base64Audio: string) => {
    try {
      const audioBlob = new Blob([
        Uint8Array.from(atob(base64Audio), c => c.charCodeAt(0))
      ], { type: 'audio/mp3' });
      
      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);
      
      audio.onended = () => URL.revokeObjectURL(audioUrl);
      audio.play().catch(console.error);
      
      toast({
        title: "🔊 Playing Response",
        description: "Voice response is now playing",
      });
    } catch (error) {
      console.error('Error playing audio:', error);
    }
  };

  return (
    <>
      {/* Floating Voice Button */}
      <div className="fixed bottom-6 right-6 z-50">
        <Button
          onClick={() => setIsVisible(!isVisible)}
          className="w-16 h-16 rounded-full bg-primary hover:bg-primary/90 text-primary-foreground shadow-elegant"
          size="lg"
        >
          <MessageCircle className="h-8 w-8" />
        </Button>
      </div>

      {/* Voice Assistant Panel */}
      {isVisible && (
        <Card className="fixed bottom-24 right-6 w-80 max-h-96 z-40 shadow-elegant bg-card">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-card-foreground">Voice Assistant</h3>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsVisible(false)}
                className="text-muted-foreground hover:text-foreground"
              >
                ×
              </Button>
            </div>

            {/* Conversation History */}
            <div className="max-h-40 overflow-y-auto mb-4 space-y-2 text-sm">
              {conversation.length === 0 ? (
                <div className="text-center text-muted-foreground py-4">
                  <MessageCircle className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p>Start a conversation!</p>
                </div>
              ) : (
                conversation.map((msg, index) => (
                  <div
                    key={index}
                    className={`p-2 rounded-md ${
                      msg.role === 'user' 
                        ? 'bg-primary/10 text-foreground ml-4' 
                        : 'bg-muted text-muted-foreground mr-4'
                    }`}
                  >
                    <strong>{msg.role === 'user' ? 'You: ' : 'AI: '}</strong>
                    {msg.content}
                  </div>
                ))
              )}
            </div>

            {/* Voice Controls */}
            <div className="flex items-center justify-center gap-3">
              <Button
                onClick={isListening ? stopListening : startListening}
                disabled={isProcessing}
                variant={isListening ? "destructive" : "default"}
                className={`flex-1 ${
                  isListening 
                    ? "bg-destructive hover:bg-destructive/90" 
                    : "bg-primary hover:bg-primary/90"
                }`}
              >
                {isProcessing ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : isListening ? (
                  <MicOff className="h-4 w-4 mr-2" />
                ) : (
                  <Mic className="h-4 w-4 mr-2" />
                )}
                {isProcessing ? "Processing..." : isListening ? "Stop" : "Talk"}
              </Button>
              
              <Button
                variant="outline"
                size="icon"
                onClick={() => setConversation([])}
                className="text-muted-foreground hover:text-foreground"
                title="Clear conversation"
              >
                ×
              </Button>
            </div>

            <p className="text-xs text-muted-foreground mt-2 text-center">
              💡 Say things like: "Update my job title to Senior Developer"
            </p>
          </CardContent>
        </Card>
      )}
    </>
  );
};

export default VoiceAssistant;