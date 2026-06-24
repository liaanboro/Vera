import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Gift, Share, Plus, Mic, ArrowUp, MoreHorizontal, Menu, X, AudioLines, MessageSquarePlus } from 'lucide-react';
import Message from './Message';
import veraLogo from '../assets/vera-logo.png';

const generateImageWithCloudflare = async (imagePrompt) => {
  const cfWorkerUrl = import.meta.env.VITE_CLOUDFLARE_WORKER_URL || import.meta.env.VITE_CLOUDFLARE_API_URL || import.meta.env.VITE_CLOUDFLARE_API;
  const cfApiKey = import.meta.env.VITE_CLOUDFLARE_API_KEY || import.meta.env.VITE_CLOUDFLARE_TOKEN;
  const cfAccountId = import.meta.env.VITE_CLOUDFLARE_ACCOUNT_ID;
  
  let cfResponse;
  if (cfWorkerUrl) {
     cfResponse = await fetch(cfWorkerUrl, {
       method: 'POST',
       headers: { 
         'Content-Type': 'application/json',
         ...(cfApiKey ? { 'Authorization': `Bearer ${cfApiKey}` } : {})
       },
       body: JSON.stringify({ prompt: imagePrompt })
     });
  } else if (cfApiKey && cfAccountId) {
     cfResponse = await fetch(`/cf-api/client/v4/accounts/${cfAccountId}/ai/run/@cf/stabilityai/stable-diffusion-xl-base-1.0`, {
       method: 'POST',
       headers: {
         'Authorization': `Bearer ${cfApiKey}`,
         'Content-Type': 'application/json'
       },
       body: JSON.stringify({ prompt: imagePrompt })
     });
  } else {
     throw new Error("Missing Cloudflare API configuration in .env. Please ensure VITE_CLOUDFLARE_API_URL or both VITE_CLOUDFLARE_API_KEY and VITE_CLOUDFLARE_ACCOUNT_ID are set.");
  }

  if (!cfResponse.ok) {
    const errText = await cfResponse.text().catch(() => '');
    throw new Error(`Cloudflare API error ${cfResponse.status}: ${errText}`);
  }

  const contentType = cfResponse.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
     const data = await cfResponse.json();
     let url = data.url || data.image || data.link || data.result?.image;
     if (!url && data.result) {
        if (typeof data.result === 'string') url = `data:image/jpeg;base64,${data.result}`;
        else if (data.result.image) url = `data:image/jpeg;base64,${data.result.image}`;
     }
     return url;
  } else {
     const blob = await cfResponse.blob();
     return URL.createObjectURL(blob);
  }
};

const generateVideoWithKie = async (videoPrompt) => {
  const kieKey = import.meta.env.VITE_KIE_API_KEY;
  if (!kieKey) {
    throw new Error("Missing VITE_KIE_API_KEY in .env");
  }

  const createRes = await fetch("/runway-api/api/v1/runway/generate", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${kieKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      prompt: videoPrompt,
      duration: "5",
      quality: "720p",
      aspectRatio: "16:9"
    })
  });

  if (!createRes.ok) {
    const errText = await createRes.text().catch(() => '');
    throw new Error(`Kie.ai API error ${createRes.status}: ${errText}`);
  }

  const taskData = await createRes.json();
  if (taskData.code !== 200 || !taskData.data?.taskId) {
    throw new Error(`Failed to start video task: ${taskData.msg || 'Unknown error'}`);
  }
  const taskId = taskData.data.taskId;

  let state = "pending";
  let outputUrl = null;
  
  while (state !== "success" && state !== "fail" && state !== "failed") {
    await new Promise(r => setTimeout(r, 5000));
    const statusRes = await fetch(`/runway-api/api/v1/runway/record-detail?taskId=${taskId}`, {
      method: "GET",
      headers: {
        "Authorization": `Bearer ${kieKey}`,
      }
    });
    if (!statusRes.ok) {
      const errText = await statusRes.text().catch(() => '');
      throw new Error(`Kie.ai Task API error ${statusRes.status}: ${errText}`);
    }
    const statusData = await statusRes.json();
    if (statusData.code !== 200) {
      throw new Error(`Kie.ai Task error: ${statusData.msg}`);
    }
    
    state = statusData.data?.state || "pending";
    if (state === "success") {
      outputUrl = statusData.data.videoInfo?.videoUrl || null;
    } else if (state === "fail" || state === "failed") {
      throw new Error(statusData.data?.failMsg || "Video generation failed");
    }
  }

  return outputUrl;
};

const ChatArea = ({ currentChat, updateChatMessages, isSidebarOpen, toggleSidebar, createNewChat }) => {
  const messages = currentChat?.messages || [];
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [selectedImage, setSelectedImage] = useState(null);
  const [isListening, setIsListening] = useState(false);
  const [isTalkingMode, setIsTalkingMode] = useState(false);
  const [cooldownTime, setCooldownTime] = useState(0);
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const currentAudioRef = useRef(null);
  const isTalkingModeRef = useRef(false);
  const transcriptRef = useRef('');
  const recognitionRef = useRef(null);

  useEffect(() => {
    isTalkingModeRef.current = isTalkingMode;
  }, [isTalkingMode]);

  useEffect(() => {
    let interval;
    if (cooldownTime > 0) {
      interval = setInterval(() => {
        setCooldownTime(prev => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [cooldownTime]);

  const speakResponse = async (text, onStart, onEnd) => {
    if (!currentAudioRef.current) {
      currentAudioRef.current = new Audio();
    } else {
      currentAudioRef.current.onended = null;
      currentAudioRef.current.onerror = null;
      // We don't pause it here because pausing it might drop the autoplay lock!
    }

    if (!text || text.trim() === '') {
      if (onEnd) onEnd();
      return;
    }

    try {
      if (onStart) onStart();
      // Force reload for new API key
      const apiKey = import.meta.env.VITE_ELEVENLABS_API_KEY?.trim();
      if (!apiKey) {
        console.warn('ElevenLabs API key is missing');
        if (onEnd) onEnd();
        return;
      }
      
      const cleanText = text.replace(/[*#`_~]/g, '');
      const voiceId = "EXAVITQu4vr4xnSDxMaL"; // Sarah (Free Tier Supported)
      
      const response = await fetch(`/elevenlabs-api/v1/text-to-speech/${voiceId}?optimize_streaming_latency=3`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'xi-api-key': apiKey
        },
        body: JSON.stringify({
          text: cleanText,
          model_id: "eleven_multilingual_v2",
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75
          }
        })
      });
      
      if (!response.ok) {
        let errorMsg = `ElevenLabs Error: ${response.status}`;
        try {
          const errorData = await response.json();
          if (errorData?.detail?.message) {
            errorMsg = errorData.detail.message;
          }
        } catch(e) {}
        throw new Error(errorMsg);
      }
      
      const blob = await response.blob();
      const audioUrl = URL.createObjectURL(blob);
      currentAudioRef.current.loop = false; // Disable loop for the actual speech
      currentAudioRef.current.src = audioUrl;
      
      const restoreSilenceLoop = () => {
        if (isTalkingModeRef.current) {
          currentAudioRef.current.src = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
          currentAudioRef.current.loop = true;
          currentAudioRef.current.play().catch(() => {});
        }
      };

      currentAudioRef.current.onended = () => {
        if (onEnd) onEnd();
        restoreSilenceLoop();
        if (isTalkingModeRef.current) {
          startListening();
        }
      };
      
      currentAudioRef.current.onerror = () => {
        if (onEnd) onEnd();
        restoreSilenceLoop();
        if (isTalkingModeRef.current) {
          startListening();
        }
      };
      
      currentAudioRef.current.play().catch(e => {
        console.error("Autoplay blocked by browser:", e);
        if (onEnd) onEnd();
        restoreSilenceLoop();
        if (isTalkingModeRef.current) {
          startListening();
        }
      });
    } catch (error) {
      console.error("ElevenLabs TTS failed, falling back to browser TTS:", error);
      
      // Display the exact error in the chat so we can debug it
      const debugMsg = { id: Date.now() + 1, text: `[System Debug] ElevenLabs Failed: ${error.message}`, isUser: false };
      updateChatMessages(currentChat.id, prev => [...prev, debugMsg]);

      // Fallback to browser's native text-to-speech
      if ('speechSynthesis' in window) {
        const utterance = new SpeechSynthesisUtterance(text.replace(/[*#`_~]/g, ''));
        // Try to find a good English female voice
        const voices = window.speechSynthesis.getVoices();
        const fallbackVoice = voices.find(v => v.lang.startsWith('en') && (v.name.includes('Female') || v.name.includes('Samantha') || v.name.includes('Google UK English Female'))) || voices.find(v => v.lang.startsWith('en')) || voices[0];
        if (fallbackVoice) utterance.voice = fallbackVoice;
        
        const restoreSilenceLoopFallback = () => {
          if (isTalkingModeRef.current) {
            currentAudioRef.current.src = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
            currentAudioRef.current.loop = true;
            currentAudioRef.current.play().catch(() => {});
          }
        };

        utterance.onend = () => {
          if (onEnd) onEnd();
          restoreSilenceLoopFallback();
          if (isTalkingModeRef.current) startListening();
        };
        utterance.onerror = () => {
          if (onEnd) onEnd();
          restoreSilenceLoopFallback();
          if (isTalkingModeRef.current) startListening();
        };
        
        window.speechSynthesis.speak(utterance);
      } else {
        const errorMsg = { id: Date.now() + 2, text: `⚠️ Voice Error: ${error.message}`, isUser: false };
        updateChatMessages(currentChat.id, prev => [...prev, errorMsg]);
        
        if (onEnd) onEnd();
        if (isTalkingModeRef.current) startListening();
      }
    } finally {
      setIsLoading(false);
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 100);
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (file && file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setSelectedImage({
          dataUrl: reader.result,
          mimeType: file.type
        });
      };
      reader.readAsDataURL(file);
    }
    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const toggleTalkingMode = () => {
    if (!currentAudioRef.current) {
      currentAudioRef.current = new Audio();
    }
    // Keep audio context unlocked by looping silence
    currentAudioRef.current.src = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
    currentAudioRef.current.loop = true;
    currentAudioRef.current.play().catch(() => {});

    const newMode = !isTalkingMode;
    setIsTalkingMode(newMode);
    
    if (newMode) {
      startListening();
    } else {
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch(e){}
      }
      if (currentAudioRef.current) {
        currentAudioRef.current.pause();
        currentAudioRef.current.onended = null;
        currentAudioRef.current = null;
      }
      setIsListening(false);
    }
  };

  const startListening = () => {
    if (isListening) return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Speech recognition is not supported in this browser. Please use Chrome or Safari.');
      return;
    }

    if (!recognitionRef.current) {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = true;
    }

    const recognition = recognitionRef.current;
    transcriptRef.current = '';

    recognition.onstart = () => setIsListening(true);
    
    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map(result => result[0])
        .map(result => result.transcript)
        .join('');
      transcriptRef.current = transcript;
      setInputValue(transcript);
    };

    recognition.onerror = (event) => {
      console.error('Speech recognition error', event.error);
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
      if (isTalkingModeRef.current && transcriptRef.current.trim()) {
        const textToSubmit = transcriptRef.current;
        transcriptRef.current = '';
        setInputValue('');
        submitMessage(textToSubmit, null);
      } else if (isTalkingModeRef.current && !transcriptRef.current.trim()) {
        setTimeout(() => {
          if (isTalkingModeRef.current && (!currentAudioRef.current || currentAudioRef.current.paused || currentAudioRef.current.loop)) {
            startListening();
          }
        }, 500);
      }
    };

    try { recognition.start(); } catch (e) { console.error(e); }
  };

  const fetchAndProcessAIResponse = async (historyArray, contentPayload, updaterFn) => {
    setIsLoading(true);

    try {
      const apiKey = import.meta.env.VITE_OPENROUTER_API_KEY?.trim();
      if (!apiKey) {
        throw new Error("Please add your OpenRouter API Token (VITE_OPENROUTER_API_KEY) to the .env file.");
      }

      const historyMessages = historyArray.map(msg => {
        if (msg.image) {
          return {
            role: msg.isUser ? 'user' : 'assistant',
            content: [
              { type: 'text', text: msg.text || 'Image uploaded' },
              { type: 'image_url', image_url: { url: msg.image } }
            ]
          };
        }
        return {
          role: msg.isUser ? 'user' : 'assistant',
          content: msg.text
        };
      });

      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'HTTP-Referer': 'https://vera.app',
          'X-Title': 'Vera',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'meta-llama/Llama-3.2-11B-Vision-Instruct',
          messages: [
            {
              role: 'system',
              content: 'Your name is Vera. You are a warm and friendly AI companion. When you speak, generate natural, conversational human-like responses. Focus on a relaxed, everyday tone, with natural pauses and a warm rhythm. Keep your style like a real person chatting casually, not scripted or formal reading. Use natural filler words or conversational markers occasionally.' + (isTalkingModeRef.current ? ' Keep your responses extremely brief, punchy, and conversational (1 or 2 short sentences max).' : '') + ' If the user asks you to generate or create an image, picture, or drawing, you must respond EXACTLY and ONLY with this format: [IMAGE_PROMPT: <write a detailed visual description of the image here>]. If the user asks you to generate or create a video, you must respond EXACTLY and ONLY with this format: [VIDEO_PROMPT: <write a detailed visual description of the video here>]. Do not include any other text.'
            },
            ...historyMessages,
            {
              role: 'user',
              content: contentPayload
            }
          ],
          max_tokens: 500
        })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        throw new Error(errorData?.error?.message || errorData?.message || `HTTP ${response.status} from OpenRouter`);
      }

      const result = await response.json();
      const responseText = result.choices?.[0]?.message?.content || "";
      
      let finalResponseText = responseText;
      let generatedImageUrl = null;
      let generatedVideoUrl = null;

      const imagePromptMatch = responseText.match(/\[IMAGE_PROMPT:\s*([\s\S]*?)\]/is);
      const videoPromptMatch = responseText.match(/\[VIDEO_PROMPT:\s*([\s\S]*?)\]/is);
      
      if (imagePromptMatch) {
        const imagePrompt = imagePromptMatch[1].trim();
        finalResponseText = "Here is the image you requested:";
        try {
          generatedImageUrl = await generateImageWithCloudflare(imagePrompt);
        } catch (err) {
          console.error("Image generation failed", err);
          finalResponseText = `⚠️ Failed to generate image: ${err.message}`;
        }
      } else if (videoPromptMatch) {
        const videoPrompt = videoPromptMatch[1].trim();
        finalResponseText = "Here is the video you requested:";
        try {
          generatedVideoUrl = await generateVideoWithKie(videoPrompt);
        } catch (err) {
          console.error("Video generation failed", err);
          finalResponseText = `⚠️ Failed to generate video: ${err.message}`;
        }
      }
      
      const newAiMsg = { id: Date.now() + 1, text: finalResponseText, generatedImage: generatedImageUrl, generatedVideo: generatedVideoUrl, isUser: false };
      
      if (updaterFn) {
        updaterFn(newAiMsg);
      } else {
        updateChatMessages(currentChat.id, prev => [...prev, newAiMsg]);
      }

      if (isTalkingModeRef.current) {
        speakResponse(finalResponseText);
      }
    } catch (error) {
      console.error(error);
      
      let friendlyError = error.message;
      const retryMatch = error.message.match(/retry in ([\d\.]+)s/i);
      
      if (retryMatch) {
        const seconds = Math.ceil(parseFloat(retryMatch[1]));
        setCooldownTime(seconds);
        friendlyError = `Whoops! We've hit the Google API Free-Tier speed limit. Please wait for the cooldown timer to finish before sending another message.`;
      }

      const errorMsg = { id: Date.now() + 1, text: `⚠️ ${friendlyError}`, isUser: false };
      
      if (updaterFn) {
        updaterFn(errorMsg);
      } else {
        updateChatMessages(currentChat.id, prev => [...prev, errorMsg]);
      }
    } finally {
      setIsLoading(false);
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 100);
    }
  };

  const submitMessage = async (textToSubmit, imageToSubmit) => {
    if ((!textToSubmit.trim() && !imageToSubmit) || isLoading) return;

    const newUserMsg = { 
      id: Date.now(), 
      text: textToSubmit, 
      image: imageToSubmit?.dataUrl,
      isUser: true 
    };
    
    updateChatMessages(currentChat.id, prev => [...prev, newUserMsg]);
    
    let contentPayload;
    if (imageToSubmit) {
      contentPayload = [
        { type: "text", text: textToSubmit.trim() || "What is in this image?" },
        { type: "image_url", image_url: { url: imageToSubmit.dataUrl } }
      ];
    } else {
      contentPayload = textToSubmit;
    }

    await fetchAndProcessAIResponse(currentChat.messages, contentPayload);
  };

  const handleRegenerate = async (msgId) => {
    if (isLoading) return;
    
    const msgIndex = currentChat.messages.findIndex(m => m.id === msgId);
    if (msgIndex === -1) return;
    
    let lastUserMsgIndex = -1;
    for (let i = msgIndex; i >= 0; i--) {
      if (currentChat.messages[i].isUser) {
        lastUserMsgIndex = i;
        break;
      }
    }
    if (lastUserMsgIndex === -1) return;

    const lastUserMsg = currentChat.messages[lastUserMsgIndex];
    const historyBefore = currentChat.messages.slice(0, lastUserMsgIndex);
    
    updateChatMessages(currentChat.id, currentChat.messages.slice(0, lastUserMsgIndex + 1));
    
    let contentPayload;
    if (lastUserMsg.image) {
      contentPayload = [
        { type: "text", text: lastUserMsg.text || "What is in this image?" },
        { type: "image_url", image_url: { url: lastUserMsg.image } }
      ];
    } else {
      contentPayload = lastUserMsg.text;
    }

    await fetchAndProcessAIResponse(historyBefore, contentPayload);
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    const currentInput = inputValue;
    const currentImage = selectedImage;
    
    setInputValue('');
    setSelectedImage(null);
    
    await submitMessage(currentInput, currentImage);
  };

  const handleEditSubmit = async (messageId, newText) => {
    if (isLoading) return;
    const messageIndex = currentChat.messages.findIndex(m => m.id === messageId);
    if (messageIndex === -1) return;

    const updatedMessages = currentChat.messages.slice(0, messageIndex + 1);
    updatedMessages[messageIndex] = { ...updatedMessages[messageIndex], text: newText };
    
    updateChatMessages(currentChat.id, updatedMessages);
    
    const historyBefore = updatedMessages.slice(0, messageIndex);
    const contentPayload = newText;

    await fetchAndProcessAIResponse(historyBefore, contentPayload, (newMsg) => {
      updateChatMessages(currentChat.id, prev => {
        const arr = [...prev];
        arr.push(newMsg);
        return arr;
      });
    });
  };

  return (
    <div className={`chat-area ${!isSidebarOpen ? 'expanded' : ''}`}>
      <div className="chat-header">
        {!isSidebarOpen && (
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <button className="icon-btn" onClick={toggleSidebar} style={{ marginRight: '12px' }} aria-label="Open sidebar">
              <Menu size={20} />
            </button>
            <img src={veraLogo} alt="Vera" style={{ width: '24px', height: '24px', borderRadius: '50%', marginRight: '12px' }} />
          </div>
        )}
        <div className="model-selector">
          Vera <ChevronDown size={18} />
        </div>
        <div className="chat-header-actions">
          <button className="header-btn hide-on-mobile" style={{ border: 'none' }}>
            <Gift size={16} /> Free offer
          </button>
          <button className="header-btn hide-on-mobile" style={{ border: 'none' }}>
            <Share size={16} /> Share
          </button>
          <button className="icon-btn" style={{ marginLeft: '4px' }} onClick={createNewChat} aria-label="New chat">
            <MessageSquarePlus size={18} />
          </button>
        </div>
      </div>

      {cooldownTime > 0 && (
        <div style={{
          position: 'absolute',
          top: '70px',
          right: '24px',
          backgroundColor: '#ef4444',
          color: 'white',
          padding: '8px 16px',
          borderRadius: '24px',
          fontWeight: 'bold',
          fontSize: '14px',
          zIndex: 1000,
          boxShadow: '0 4px 12px rgba(239, 68, 68, 0.4)',
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          <span>⏱️ API Cooldown:</span>
          <span style={{ fontVariantNumeric: 'tabular-nums', width: '24px', textAlign: 'right' }}>{cooldownTime}s</span>
        </div>
      )}

      <div className="messages-container">
        {messages.length === 0 && !isLoading && (
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
            margin: 'auto',
            paddingBottom: '10vh'
          }}>
            <img 
              src={veraLogo} 
              alt="Vera Logo" 
              style={{
                width: '80px',
                height: '80px',
                borderRadius: '50%',
                objectFit: 'cover',
                marginBottom: '16px',
                boxShadow: '0 4px 12px rgba(0,0,0,0.3)'
              }} 
            />
            <h2 style={{ fontSize: '28px', fontWeight: '600', color: 'var(--text-primary)' }}>Vera</h2>
          </div>
        )}
        {messages.map((msg) => (
          <Message key={msg.id} id={msg.id} text={msg.text} isUser={msg.isUser} image={msg.image} generatedImage={msg.generatedImage} generatedVideo={msg.generatedVideo} onEditSubmit={handleEditSubmit} playTTS={speakResponse} onRegenerate={handleRegenerate} />
        ))}
        {isLoading && (
          <div className="message-wrapper ai-message">
            <div className="message-inner ai-message">
              <div className="ai-message-content" style={{ opacity: 0.5 }}>Thinking...</div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="input-container-wrapper">
        <div className="input-container">
          <form className={`input-box ${selectedImage ? 'has-image' : ''}`} onSubmit={handleSubmit}>
            {selectedImage && (
              <div className="image-preview-container">
                <img src={selectedImage.dataUrl} alt="Preview" className="image-preview" />
                <button 
                  type="button" 
                  className="remove-image-btn"
                  onClick={() => setSelectedImage(null)}
                >
                  <X size={14} />
                </button>
              </div>
            )}
            <div className="input-row" style={{ display: 'flex', alignItems: 'flex-end', width: '100%' }}>
              <button 
                type="button" 
                className="input-attach-btn" 
                onClick={() => fileInputRef.current?.click()}
                style={{ alignSelf: 'center', marginBottom: selectedImage ? '0' : '0' }}
              >
                <Plus size={20} />
              </button>
              <input 
                type="file" 
                ref={fileInputRef} 
                style={{ display: 'none' }} 
                accept="image/*"
                onChange={handleImageUpload}
              />
              <textarea 
                className="input-field" 
                placeholder="Ask anything" 
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmit(e);
                  }
                }}
                rows={1}
                style={{ alignSelf: 'center' }}
              />
              {inputValue.trim() || selectedImage ? (
                <div className="input-actions">
                  <button type="submit" className="input-submit-btn active" style={{ backgroundColor: 'var(--text-primary)', color: 'var(--bg-main)' }}>
                    <ArrowUp size={16} strokeWidth={3} />
                  </button>
                </div>
              ) : (
                <div className="input-actions">
                  <button 
                    type="button" 
                    className="input-submit-btn"
                    onClick={toggleTalkingMode}
                    style={{ 
                      backgroundColor: isTalkingMode ? 'var(--text-primary)' : 'transparent',
                      color: isTalkingMode ? 'var(--bg-main)' : 'var(--text-primary)'
                    }}
                    title="Talking Mode"
                  >
                    <AudioLines size={20} />
                  </button>
                  <button 
                    type="button" 
                    className={`input-submit-btn ${isListening ? 'listening' : ''}`}
                    onClick={startListening}
                    style={{ color: isListening ? '#ef4444' : 'var(--text-primary)', backgroundColor: 'transparent' }}
                  >
                    <Mic size={20} />
                  </button>
                </div>
              )}
            </div>
          </form>
          <div className="disclaimer">
            Vera can make mistakes. Check important info.
          </div>
        </div>
      </div>
    </div>
  );
};

export default ChatArea;
