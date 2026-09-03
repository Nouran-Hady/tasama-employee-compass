import React, { useState, useRef, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { Mic, MicOff, Bot, Send, Loader2, X, Minimize2, Maximize2 } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  isVoice?: boolean;
}

interface ChatAssistantProps {
  onEditSuggestion?: (section: string, field: string, value: string) => void;
  currentData?: any;
}

const ChatAssistant: React.FC<ChatAssistantProps> = ({ onEditSuggestion, currentData }) => {
  const [isVisible, setIsVisible] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [textInput, setTextInput] = useState('');
  const [transcription, setTranscription] = useState('');
  
  const { toast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom of messages
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Convert audio blob to base64 with chunking to prevent stack overflow
  const convertAudioToBase64 = async (audioBlob: Blob): Promise<string> => {
    const arrayBuffer = await audioBlob.arrayBuffer();
    const uint8Array = new Uint8Array(arrayBuffer);
    let base64Audio = '';
    const chunkSize = 32768; // 32KB chunks to prevent stack overflow
    
    for (let i = 0; i < uint8Array.length; i += chunkSize) {
      const chunk = uint8Array.subarray(i, Math.min(i + chunkSize, uint8Array.length));
      base64Audio += btoa(String.fromCharCode.apply(null, Array.from(chunk)));
    }
    
    return base64Audio;
  };

  const startListening = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        }
      });

      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      mediaRecorderRef.current = new MediaRecorder(stream, { mimeType });

      audioChunksRef.current = [];
      setTranscription('');
      
      mediaRecorderRef.current.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorderRef.current.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });
        await processVoiceInput(audioBlob);
        
        // Stop all tracks to release microphone
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorderRef.current.start();
      setIsListening(true);
      
      toast({
        title: "🎙️ Listening...",
        description: "Speak now, I'm ready to help!",
      });
    } catch (error) {
      console.error('Error accessing microphone:', error);
      toast({
        title: "Microphone Error",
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

  const processVoiceInput = async (audioBlob: Blob) => {
    try {
      setIsProcessing(true);
      
      // Convert to base64 safely with chunking
      const base64Audio = await convertAudioToBase64(audioBlob);

      console.log('ChatAssistant: Processing audio, size:', audioBlob.size);

      // Transcribe audio
      const transcriptionResponse = await supabase.functions.invoke('voice-assistant', {
        body: {
          action: 'transcribe',
          message: { audio: base64Audio, mimeType: audioBlob.type }
        }
      });

      if (transcriptionResponse.error) {
        throw new Error(transcriptionResponse.error.message);
      }

      const transcriptionText = transcriptionResponse.data.transcription;
      
      if (!transcriptionText?.trim()) {
        toast({
          title: "No speech detected",
          description: "Please try speaking again clearly.",
          variant: "destructive",
        });
        return;
      }

      console.log('ChatAssistant: Transcription:', transcriptionText);
      setTranscription(transcriptionText);
      
      // Add user message
      const userMessage: ChatMessage = {
        role: 'user',
        content: transcriptionText,
        timestamp: new Date(),
        isVoice: true
      };
      
      setMessages(prev => [...prev, userMessage]);
      await processMessage(transcriptionText, true);

    } catch (error) {
      console.error('Error processing voice input:', error);
      toast({
        title: "Processing Error",
        description: "Failed to process voice input. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const sendTextMessage = async () => {
    if (!textInput.trim()) return;
    
    const userMessage: ChatMessage = {
      role: 'user',
      content: textInput,
      timestamp: new Date(),
      isVoice: false
    };
    
    setMessages(prev => [...prev, userMessage]);
    const messageText = textInput;
    setTextInput('');
    
    await processMessage(messageText, false);
  };

  const processMessage = async (messageText: string, isVoiceInput: boolean = false) => {
    try {
      setIsTyping(true);
      
      const contextualMessage = currentData
        ? `${messageText}\n\nCurrent data context: ${JSON.stringify(currentData, null, 2)}`
        : messageText;

      // Send the recent conversation so the assistant remembers context
      const history = messages.slice(-12).map(m => ({ role: m.role, content: m.content }));

      const aiResponse = await supabase.functions.invoke('voice-assistant', {
        body: {
          action: 'process',
          message: contextualMessage,
          history,
          page: location.pathname,
        }
      });

      if (aiResponse.error) {
        let detail = aiResponse.error.message;
        try {
          const ctx = (aiResponse.error as any).context;
          if (ctx && typeof ctx.json === 'function') detail = (await ctx.json()).error || detail;
        } catch { /* ignore */ }
        throw new Error(detail);
      }

      const aiData = aiResponse.data;
      if (aiData?.error) throw new Error(aiData.error);
      console.log('ChatAssistant: AI response:', aiData);
      
      // Add AI response
      const assistantMessage: ChatMessage = {
        role: 'assistant',
        content: aiData.message || 'I understand. How can I help you further?',
        timestamp: new Date()
      };
      
      setMessages(prev => [...prev, assistantMessage]);

      // Handle different actions
      if (aiData.action === 'edit' && aiData.applied) {
        // The change is already saved on the server; tell open pages to reload their data
        window.dispatchEvent(new CustomEvent('profileDataChanged', {
          detail: { section: aiData.section, field: aiData.field, value: aiData.value, resultId: aiData.resultId }
        }));
        toast({
          title: "✏️ Profile updated",
          description: aiData.message,
        });
      } else if (aiData.action === 'navigate' && aiData.path) {
        navigate(aiData.path);
        toast({
          title: "🧭 Navigation",
          description: aiData.message,
        });
      }

      // Synthesize speech for AI response if it was a voice input
      if (isVoiceInput && aiData.message) {
        try {
          const audioResponse = await supabase.functions.invoke('voice-assistant', {
            body: {
              action: 'synthesize',
              message: { text: aiData.message, voice: 'alloy' }
            }
          });

          if (!audioResponse.error && audioResponse.data.audio) {
            playAudio(audioResponse.data.audio);
          }
        } catch (audioError) {
          console.warn('Audio synthesis failed:', audioError);
          // Don't throw error for TTS failure, just continue
        }
      }

    } catch (error) {
      console.error('Error processing message:', error);
      const detail = error instanceof Error ? error.message : 'Please try again.';
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: `Sorry, something went wrong: ${detail}`,
        timestamp: new Date(),
      }]);
    } finally {
      setIsTyping(false);
    }
  };

  const playAudio = (base64Audio: string) => {
    try {
      // Convert base64 to blob safely
      const binaryString = atob(base64Audio);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      
      const audioBlob = new Blob([bytes], { type: 'audio/mp3' });
      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);
      
      audio.onended = () => URL.revokeObjectURL(audioUrl);
      audio.play().catch(console.error);
      
    } catch (error) {
      console.error('Error playing audio:', error);
    }
  };

  const clearMessages = () => {
    setMessages([]);
    setTranscription('');
  };

  return (
    <>
      {/* Floating Chat Button - Uses Bot icon to distinguish from Analytics (MessageSquare) */}
      <div className="fixed bottom-6 right-6 z-50">
        <Button
          onClick={() => setIsVisible(!isVisible)}
          className="w-14 h-14 rounded-full shadow-lg transition-all duration-200 bg-info hover:bg-info/90 text-info-foreground"
          size="lg"
          title="Voice & Chat Assistant"
        >
          <Bot className="h-6 w-6" />
        </Button>
      </div>

      {/* Chat Assistant Panel */}
      {isVisible && (
        <Card className={`fixed bottom-24 right-6 w-96 shadow-xl z-40 transition-all duration-200 ${
          isMinimized ? 'h-16' : 'h-[500px]'
        }`}>
          <CardContent className="p-0 h-full flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b bg-secondary/10 rounded-t-lg">
              <div className="flex items-center gap-2">
                <Bot className="h-5 w-5 text-secondary-foreground" />
                <h3 className="font-semibold text-sm">KYE Assistant</h3>
                {location.pathname !== '/' && (
                  <span className="text-xs text-muted-foreground">
                    • {location.pathname.replace('/', '') || 'home'}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsMinimized(!isMinimized)}
                  className="h-8 w-8 p-0"
                >
                  {isMinimized ? <Maximize2 className="h-4 w-4" /> : <Minimize2 className="h-4 w-4" />}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsVisible(false)}
                  className="h-8 w-8 p-0"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {!isMinimized && (
              <>
                {/* Messages Area */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {messages.length === 0 ? (
                    <div className="text-center text-muted-foreground py-8">
                      <Bot className="h-12 w-12 mx-auto mb-3 opacity-30" />
                      <p className="text-sm mb-2">Hi! I'm your KYE Assistant</p>
                      <p className="text-xs">Ask how the app works, ask about your data, or tell me what to change — by text or voice.</p>
                      <p className="text-xs mt-2 opacity-70">
                        💡 Try: "Change my job title to AI Engineer", "What's my LinkedIn?", "How do I re-upload my ID?"
                      </p>
                    </div>
                  ) : (
                    messages.map((msg, index) => (
                      <div
                        key={index}
                        className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[80%] p-3 rounded-lg text-sm ${
                            msg.role === 'user'
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-muted text-foreground'
                          }`}
                        >
                          {msg.isVoice && (
                            <div className="flex items-center gap-1 mb-1 opacity-70">
                              <Mic className="h-3 w-3" />
                              <span className="text-xs">Voice</span>
                            </div>
                          )}
                          <p className="whitespace-pre-wrap">{msg.content}</p>
                          <div className="text-xs opacity-70 mt-1">
                            {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                  
                  {isTyping && (
                    <div className="flex justify-start">
                      <div className="bg-muted p-3 rounded-lg">
                        <div className="flex items-center gap-1">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          <span className="text-sm text-muted-foreground">AI is thinking...</span>
                        </div>
                      </div>
                    </div>
                  )}
                  
                  <div ref={messagesEndRef} />
                </div>

                {/* Transcription Display */}
                {(isListening || isProcessing || transcription) && (
                  <div className="px-4 py-2 bg-muted/50 border-t border-b">
                    <div className="flex items-center gap-2">
                      <Mic className={`h-4 w-4 ${
                        isListening ? 'text-red-500 animate-pulse' : 
                        isProcessing ? 'text-yellow-500' : 'text-muted-foreground'
                      }`} />
                      <span className="text-sm text-muted-foreground">
                        {isListening ? 'Listening...' : 
                         isProcessing ? 'Processing...' : 
                         transcription || 'Ready to listen'}
                      </span>
                    </div>
                  </div>
                )}

                {/* Input Area */}
                <div className="p-4 border-t bg-background/50">
                  <div className="flex items-center gap-2 mb-2">
                    <Input
                      placeholder="Type a message..."
                      value={textInput}
                      onChange={(e) => setTextInput(e.target.value)}
                      onKeyPress={(e) => e.key === 'Enter' && !e.shiftKey && sendTextMessage()}
                      disabled={isProcessing || isListening}
                      className="flex-1"
                    />
                    <Button
                      onClick={sendTextMessage}
                      disabled={!textInput.trim() || isProcessing || isListening}
                      size="sm"
                      className="px-3"
                    >
                      <Send className="h-4 w-4" />
                    </Button>
                  </div>
                  
                  <div className="flex items-center gap-2">
                    <Button
                      onClick={isListening ? stopListening : startListening}
                      disabled={isProcessing}
                      variant={isListening ? "destructive" : "outline"}
                      size="sm"
                      className="flex-1"
                    >
                      {isProcessing ? (
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      ) : isListening ? (
                        <MicOff className="h-4 w-4 mr-2" />
                      ) : (
                        <Mic className="h-4 w-4 mr-2" />
                      )}
                      {isProcessing ? "Processing..." : isListening ? "Stop" : "Voice"}
                    </Button>
                    
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={clearMessages}
                      disabled={messages.length === 0}
                      className="px-3"
                    >
                      Clear
                    </Button>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}
    </>
  );
};

export default ChatAssistant;