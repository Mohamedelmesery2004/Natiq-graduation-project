import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import './CustomerPhone.css';

const BASE_URL = process.env.REACT_APP_API_URL || '';
const API_BASE = `${BASE_URL}/api/v1`;


export default function CustomerPhone() {
  const [screen, setScreen] = useState('screen-login');
  const [companies, setCompanies] = useState([]);
  const [selectedCompany, setSelectedCompany] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [username, setUsername] = useState('Customer');
  const [time, setTime] = useState('9:41');
  
  const [activeAgentName, setActiveAgentName] = useState('Agent');
  const [activeAvatar, setActiveAvatar] = useState('AG');
  const [activeTimerText, setActiveTimerText] = useState('00:00');
  const [liveTranscript, setLiveTranscript] = useState('تحدث الآن...');
  const [isMuted, setIsMuted] = useState(false);
  const [endedDuration, setEndedDuration] = useState('Duration: 0:00');
  const [ringSub, setRingSub] = useState('Connecting...');
  const [isUserSpeaking, setIsUserSpeaking] = useState(false);

  // Refs for mutable state that shouldn't trigger re-renders
  const tokenRef = useRef(null);
  const callSocketRef = useRef(null);
  const peerConnRef = useRef(null);
  const localStreamRef = useRef(null);
  const activeCallIdRef = useRef(null);
  const callStartMsRef = useRef(null);
  const timerIntervalRef = useRef(null);
  
  // AI Refs
  const aiSessionIdRef = useRef(null);
  const speechRecRef = useRef(null);
  const isAiModeRef = useRef(false);
  const activeUtterancesRef = useRef([]);

  const aiMediaRecorderRef = useRef(null);
  const aiRecordedChunksRef = useRef([]);
  const aiLocalStreamRef = useRef(null);

  const remoteAudioRef = useRef(null);

  useEffect(() => {
    // Clock
    const clockInterval = setInterval(() => {
      const now = new Date();
      setTime(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    }, 1000);

    // Fetch Companies
    const fetchCompanies = async () => {
      try {
        const res = await fetch(`${API_BASE}/auth/companies`);
        const data = await res.json();
        if (data.data?.companies) {
          setCompanies(data.data.companies);
        }
      } catch (err) {
        console.error('Failed to load companies');
      }
    };
    fetchCompanies();

    return () => {
      clearInterval(clockInterval);
      cleanupWebRTC();
    };
  }, []);

  // Utility
  const generateUUID = () => {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : ((r & 0x3) | 0x8);
      return v.toString(16);
    });
  };

  const getElapsed = () => {
    if (!callStartMsRef.current) return 0;
    return Math.round((Date.now() - callStartMsRef.current) / 1000);
  };

  const startCallTimer = () => {
    callStartMsRef.current = Date.now();
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    timerIntervalRef.current = setInterval(() => {
      const s = getElapsed();
      const mm = String(Math.floor(s / 60)).padStart(2, '0');
      const ss = String(s % 60).padStart(2, '0');
      setActiveTimerText(`${mm}:${ss}`);
    }, 1000);
  };

  // Login
  const doLogin = async () => {
    setLoginError('');
    if (!selectedCompany) {
      setLoginError('Please select a company to contact.');
      return;
    }

    const rnd = Math.floor(1000 + Math.random() * 9000);
    const name = `Guest ${rnd}`;
    const email = `guest${rnd}@tempnatiq.com`;
    const password = "GuestUser@123!";
    
    setIsLoggingIn(true);

    try {
      let res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, companySlug: selectedCompany }),
      });
      let data = await res.json();

      if (!res.ok && (res.status === 401 || res.status === 404 || res.status === 400 || data.message?.includes('Invalid'))) {
        res = await fetch(`${API_BASE}/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, email, password, companySlug: selectedCompany }),
        });
        data = await res.json();
      }

      if (!res.ok) throw new Error(data.message || 'Connection failed');

      tokenRef.current = data.data?.token;
      const displayName = data.data?.user?.name || name || 'Customer';
      setUsername(displayName);

      connectCallSocket();
      setScreen('screen-home');

    } catch (err) {
      setLoginError(err.message);
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Socket
  const connectCallSocket = () => {
    callSocketRef.current = io(BASE_URL ? `${BASE_URL}/calls` : '/calls', { auth: { token: tokenRef.current } });

    callSocketRef.current.on('connect', () => console.log('[Phone] call socket connected'));
    callSocketRef.current.on('connect_error', err => console.error('[Phone] socket error:', err.message));

    callSocketRef.current.on('call:accepted', async ({ agentId, agentName, answeredAt }) => {
      console.log('[Phone] call accepted by agent:', agentName);
      setActiveAgentName(agentName || 'Agent');
      const ag = (agentName || 'AG').substring(0, 2).toUpperCase();
      setActiveAvatar(ag);

      setScreen('screen-active');
      startCallTimer();
      await startWebRTC();
    });

    callSocketRef.current.on('call:answer', async ({ callId, sdp }) => {
      if (!peerConnRef.current) return;
      await peerConnRef.current.setRemoteDescription(new RTCSessionDescription(sdp));
    });

    callSocketRef.current.on('call:ice-candidate', ({ candidate }) => {
      if (peerConnRef.current && candidate) {
        peerConnRef.current.addIceCandidate(new RTCIceCandidate(candidate)).catch(console.warn);
      }
    });

    callSocketRef.current.on('call:ended', ({ callId, endedBy, duration }) => {
      console.log('[Phone] call ended, duration:', duration);
      const callDuration = duration || getElapsed();
      cleanupWebRTC();
      showEndedScreen(callDuration);
    });

    callSocketRef.current.on('call:rejected', () => {
      setRingSub('No agents available right now.');
      setTimeout(() => { setScreen('screen-home'); }, 2000);
    });
  };

  // AI & Call Flow
  const startCall = () => {
    if (!callSocketRef.current || !callSocketRef.current.connected) {
      alert('Not connected. Please log in again.');
      return;
    }
    isAiModeRef.current = true;
    setActiveAgentName('Natiq AI');
    setActiveAvatar('AI');
    setActiveTimerText('Connecting...');
    setLiveTranscript('تحدث الآن...');
    setScreen('screen-active');

    initAiSession();
  };

  const initAiSession = async () => {
    try {
      const res = await fetch(`${API_BASE}/chat/sessions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tokenRef.current}`
        },
        body: JSON.stringify({ channel: 'voice' })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to start AI session');
      
      aiSessionIdRef.current = data.data.session.sessionId;

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        aiLocalStreamRef.current = stream;
        const recorder = new MediaRecorder(stream);
        aiMediaRecorderRef.current = recorder;
        aiRecordedChunksRef.current = [];

        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) aiRecordedChunksRef.current.push(e.data);
        };
        recorder.start(1000);
      } catch (err) {
        console.warn('Could not start AI mic recording:', err);
      }

      await sendAiMessage('مرحبا');
    } catch (err) {
      console.error('[Phone] AI Init Error:', err);
      escalateToHuman();
    }
  };

  const startSpeechRecognition = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      console.warn('Speech Recognition not supported. Escalating to human.');
      return escalateToHuman();
    }

    if (!speechRecRef.current) {
      speechRecRef.current = new SpeechRecognition();
      speechRecRef.current.lang = 'ar-EG'; 
      speechRecRef.current.interimResults = true; 
      speechRecRef.current.continuous = false;

      speechRecRef.current.onstart = () => {
        setActiveTimerText(prev => {
           if (isAiModeRef.current && prev !== 'Thinking...' && prev !== 'Speaking...') {
               setLiveTranscript('تحدث الآن...');
               return 'Listening...';
           }
           return prev;
        });
      };

      speechRecRef.current.onresult = async (event) => {
        if (!isAiModeRef.current) return;
        const result = event.results[event.resultIndex];
        const transcript = result[0].transcript;
        
        if (result.isFinal) {
           if (transcript.trim() === '') return;
           setLiveTranscript('أنت: ' + transcript);
           setActiveTimerText('Thinking...');
           try { speechRecRef.current.stop(); } catch(e){} 
           await sendAiMessage(transcript);
        } else {
           setLiveTranscript(transcript);
        }
      };

      speechRecRef.current.onerror = (event) => {
        setLiveTranscript('Error: ' + event.error);
        if (event.error === 'not-allowed') {
          alert("يرجى السماح باستخدام المايكروفون.");
        }
      };

      speechRecRef.current.onend = () => {
        setIsUserSpeaking(false);
        setActiveTimerText(prev => {
          if (isAiModeRef.current && !isMuted && prev !== 'Thinking...' && prev !== 'Speaking...') {
             setLiveTranscript('تحدث الآن...');
             setTimeout(() => {
                try { speechRecRef.current.start(); } catch(e){}
             }, 300);
             return 'Listening...';
          }
          return prev;
        });
      };
      
      speechRecRef.current.onsoundstart = () => {
        setIsUserSpeaking(true);
      };
      
      speechRecRef.current.onsoundend = () => {
        setIsUserSpeaking(false);
      };
    }

    try { speechRecRef.current.start(); } catch(e){}
  };

  const sendAiMessage = async (text) => {
    if (!aiSessionIdRef.current || !isAiModeRef.current) return;
    try {
      const res = await fetch(`${API_BASE}/chat/sessions/${aiSessionIdRef.current}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tokenRef.current}`
        },
        body: JSON.stringify({ content: text })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);

      const aiText = data.data.message.content;
      const escalated = data.data.escalated;

      playAudioTTS(aiText, escalated);

    } catch (err) {
      console.error('[Phone] AI Message Error:', err);
      escalateToHuman();
    }
  };

  const playAudioTTS = async (text, escalated) => {
      if (!isAiModeRef.current) return escalateToHuman();

      if (speechRecRef.current) {
          try { speechRecRef.current.stop(); } catch(e){}
      }
      
      setActiveTimerText('Speaking...');

      try {
        const response = await fetch(`${API_BASE}/chat/tts`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${tokenRef.current}`
          },
          body: JSON.stringify({ text: text })
        });

        if (!response.ok) throw new Error("TTS API failed");

        const blob = await response.blob();
        const audioUrl = URL.createObjectURL(blob);
        const audio = new Audio(audioUrl);
        
        await new Promise((resolve) => {
            activeUtterancesRef.current.push(audio);
            audio.onended = () => resolve();
            audio.onerror = () => resolve();
            audio.play().catch((e) => {
               console.error("Audio playback failed", e);
               resolve();
            });
        });

      } catch (err) {
        console.error('[Phone] TTS Error, falling back to browser TTS:', err);
        const chunks = [];
        let currentChunk = '';
        const words = text.split(' ');
        for (const word of words) {
            if ((currentChunk + word).length > 150) {
                chunks.push(currentChunk);
                currentChunk = word + ' ';
            } else {
                currentChunk += word + ' ';
            }
        }
        if (currentChunk.trim()) chunks.push(currentChunk.trim());

        for (let i = 0; i < chunks.length; i++) {
            if (!isAiModeRef.current) break;
            await playSingleChunkTTS(chunks[i]);
        }
      }

      if (!isAiModeRef.current) return;
      if (escalated) {
          escalateToHuman();
      } else {
          setActiveTimerText('Listening...');
          if (speechRecRef.current && !isMuted) {
              setTimeout(() => { try { speechRecRef.current.start(); } catch(e){} }, 100);
          }
      }
  };

  const playSingleChunkTTS = (text) => {
      return new Promise((resolve) => {
          if (!window.speechSynthesis) return resolve();
          
          const utterance = new SpeechSynthesisUtterance(text);
          activeUtterancesRef.current.push(utterance);
          
          utterance.lang = 'ar-EG';
          
          const voices = window.speechSynthesis.getVoices();
          const arVoices = voices.filter(v => v.lang.startsWith('ar'));
          if (arVoices.length > 0) {
              const premiumVoice = arVoices.find(v => v.name.includes('Google') || v.name.includes('Online'));
              utterance.voice = premiumVoice || arVoices[0];
          }
          
          // Fallback if onend never fires (sometimes happens in Chrome)
          const fallbackTimer = setTimeout(() => {
              activeUtterancesRef.current = activeUtterancesRef.current.filter(u => u !== utterance);
              resolve();
          }, Math.max(3000, text.length * 150));

          utterance.onend = () => {
              clearTimeout(fallbackTimer);
              activeUtterancesRef.current = activeUtterancesRef.current.filter(u => u !== utterance);
              resolve();
          };
          
          utterance.onerror = (e) => {
              clearTimeout(fallbackTimer);
              console.error('[Phone] SpeechSynthesis Error:', e);
              activeUtterancesRef.current = activeUtterancesRef.current.filter(u => u !== utterance);
              resolve();
          };
          
          window.speechSynthesis.speak(utterance);
      });
  };

  const stopAllAudio = () => {
    window.speechSynthesis.cancel();
    activeUtterancesRef.current.forEach(u => {
      if (u instanceof HTMLAudioElement) {
        u.pause();
        u.currentTime = 0;
      }
    });
    activeUtterancesRef.current = [];
  };

  const escalateToHuman = () => {
    if (!isAiModeRef.current) return;
    console.log('[Phone] Escalating to human agent...');
    isAiModeRef.current = false;
    if (speechRecRef.current) {
      try { speechRecRef.current.stop(); } catch(e){}
    }
    stopAllAudio();
    uploadAiRecording();
    
    
    activeCallIdRef.current = generateUUID();

    if (callSocketRef.current) {
      callSocketRef.current.emit('call:initiate', {
        callId: activeCallIdRef.current,
        customerName: username,
      });
    }

    setRingSub('Waiting for an agent...');
    setScreen('screen-ringing');
  };

  const uploadAiRecording = async () => {
    if (!aiSessionIdRef.current || !aiMediaRecorderRef.current || aiMediaRecorderRef.current.state === 'inactive') return;
    return new Promise((resolve) => {
      aiMediaRecorderRef.current.onstop = async () => {
        const blob = new Blob(aiRecordedChunksRef.current, { type: 'audio/webm' });
        aiRecordedChunksRef.current = [];
        if (blob.size > 0) {
          const formData = new FormData();
          formData.append('audio', blob, 'ai_call_recording.webm');
          try {
            await fetch(`${API_BASE}/chat/sessions/${aiSessionIdRef.current}/upload-recording`, {
              method: 'POST',
              headers: { 'Authorization': `Bearer ${tokenRef.current}` },
              body: formData
            });
            console.log('[Phone] AI Recording uploaded successfully');
          } catch (e) {
            console.error('[Phone] AI Recording upload failed', e);
          }
        }
        if (aiLocalStreamRef.current) {
          aiLocalStreamRef.current.getTracks().forEach(t => t.stop());
          aiLocalStreamRef.current = null;
        }
        resolve();
      };
      aiMediaRecorderRef.current.stop();
    });
  };

  const cancelCall = () => {
    if (isAiModeRef.current) {
      isAiModeRef.current = false;
      if (speechRecRef.current) { try { speechRecRef.current.stop(); } catch(e){} }
      stopAllAudio();
      uploadAiRecording();
      if (aiSessionIdRef.current) {
          fetch(`${API_BASE}/chat/sessions/${aiSessionIdRef.current}/close`, {
              method: 'POST',
              headers: { 'Authorization': `Bearer ${tokenRef.current}` }
          }).catch(console.error);
      }
    } else if (activeCallIdRef.current && callSocketRef.current) {
      callSocketRef.current.emit('call:end', { callId: activeCallIdRef.current, endedBy: 'customer', duration: 0 });
    }
    cleanupWebRTC();
    setScreen('screen-home');
  };

  const startWebRTC = async () => {
    try {
      localStreamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });

      peerConnRef.current = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
      });

      localStreamRef.current.getTracks().forEach(t => peerConnRef.current.addTrack(t, localStreamRef.current));

      peerConnRef.current.ontrack = (event) => {
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = event.streams[0];
          remoteAudioRef.current.play().catch(console.warn);
        }
      };

      peerConnRef.current.onicecandidate = ({ candidate }) => {
        if (candidate && callSocketRef.current) {
          callSocketRef.current.emit('call:ice-candidate', { callId: activeCallIdRef.current, candidate });
        }
      };

      peerConnRef.current.oniceconnectionstatechange = () => {
        console.log('[Phone] ICE state:', peerConnRef.current.iceConnectionState);
        if (peerConnRef.current.iceConnectionState === 'disconnected' || peerConnRef.current.iceConnectionState === 'failed') {
          endCall();
        }
      };

      const offer = await peerConnRef.current.createOffer();
      await peerConnRef.current.setLocalDescription(offer);
      callSocketRef.current.emit('call:offer', { callId: activeCallIdRef.current, sdp: offer });

    } catch (err) {
      console.error('[Phone] WebRTC error:', err);
      alert('Could not access microphone: ' + err.message);
      cancelCall();
    }
  };

  const endCall = () => {
    if (isAiModeRef.current) {
       cancelCall();
       showEndedScreen(0);
       return;
    }
    const elapsed = getElapsed();
    if (callSocketRef.current && activeCallIdRef.current) {
      callSocketRef.current.emit('call:end', { callId: activeCallIdRef.current, endedBy: 'customer', duration: elapsed });
    }
    cleanupWebRTC();
    showEndedScreen(elapsed);
  };

  const cleanupWebRTC = () => {
    if (localStreamRef.current) { localStreamRef.current.getTracks().forEach(t => t.stop()); localStreamRef.current = null; }
    if (peerConnRef.current) { peerConnRef.current.close(); peerConnRef.current = null; }
    if (timerIntervalRef.current) { clearInterval(timerIntervalRef.current); timerIntervalRef.current = null; }
    activeCallIdRef.current = null;
    callStartMsRef.current = null;
    setIsMuted(false);
  };

  const toggleMute = () => {
    const newMuted = !isMuted;
    setIsMuted(newMuted);

    if (isAiModeRef.current) {
      if (newMuted) {
        setLiveTranscript('تم كتم الصوت 🔇');
        if (speechRecRef.current) {
          try { speechRecRef.current.stop(); } catch(e){}
        }
      } else {
        setLiveTranscript('تحدث الآن...');
        if (activeTimerText !== 'Thinking...' && activeTimerText !== 'Speaking...') {
           try { speechRecRef.current.start(); } catch(e){}
        }
      }
    } else {
      if (localStreamRef.current) {
        localStreamRef.current.getAudioTracks().forEach(t => { t.enabled = !newMuted; });
      }
    }
  };

  const showEndedScreen = (durationSecs) => {
    const m = Math.floor(durationSecs / 60);
    const s = durationSecs % 60;
    setEndedDuration(`Duration: ${m}:${String(s).padStart(2, '0')}`);
    setScreen('screen-ended');
  };

  // Watch for 'Listening...' timer update to start recognition in AI mode
  useEffect(() => {
     if (isAiModeRef.current && activeTimerText === 'Listening...' && !isMuted) {
         startSpeechRecognition();
     }
     // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTimerText, isMuted]);


  return (
    <div className="customer-phone-container">
      <div className="phone">
        {/* Status Bar */}
        <div className="status-bar">
          <span className="status-time">{time}</span>
          <div className="status-icons">
            <span>●●●</span>
            <span>WiFi</span>
            <span>🔋</span>
          </div>
        </div>

        {/* ── SCREEN: Login ── */}
        <div className={`screen ${screen === 'screen-login' ? 'active' : ''}`} id="screen-login">
          <div className="login-logo">📞</div>
          <p className="login-title">Live Call</p>
          <p className="login-sub">Select a company to start a voice call</p>

          <div style={{ width: '100%', position: 'relative' }}>
            <select 
               className="phone-input" 
               value={selectedCompany} 
               onChange={(e) => setSelectedCompany(e.target.value)} 
               style={{ appearance: 'none', cursor: 'pointer' }}
            >
              <option value="" disabled>Select a company</option>
              {companies.map(c => (
                 <option key={c.slug} value={c.slug}>{c.name}</option>
              ))}
            </select>
            <div style={{ position: 'absolute', right: '16px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', fontSize: '12px' }}>▼</div>
          </div>

          <p className="error-msg">{loginError}</p>
          <button className="btn-primary" onClick={doLogin} disabled={isLoggingIn}>
             {isLoggingIn ? 'Connecting...' : 'Start Contacting'}
          </button>
        </div>

        {/* ── SCREEN: Home ── */}
        <div className={`screen ${screen === 'screen-home' ? 'active' : ''}`} id="screen-home">
          <div className="home-greeting">
            <p className="home-greeting-label">Welcome back</p>
            <p className="home-greeting-name">{username}</p>
          </div>

          <div className="support-card">
            <p className="support-card-label">Customer Support</p>
            <p className="support-card-title">Need help? We're here.</p>
            <p className="support-card-sub">Tap the call button below to connect directly with a live support agent. Average wait time: &lt;1 min.</p>
          </div>

          <div className="call-btn-wrap">
            <button className="call-btn" onClick={startCall}>📞</button>
            <span className="call-btn-label">Tap to call support</span>
          </div>
        </div>

        {/* ── SCREEN: Ringing ── */}
        <div className={`screen ${screen === 'screen-ringing' ? 'active' : ''}`} id="screen-ringing">
          <div className="ring-avatar">{username.substring(0, 2).toUpperCase()}</div>
          <p className="ring-label">Calling</p>
          <p className="ring-name">Customer Support</p>
          <p className="ring-sub">{ringSub}</p>
          <div className="ring-actions">
            <button className="ring-btn ring-cancel" onClick={cancelCall}>✕</button>
          </div>
        </div>

        {/* ── SCREEN: Active Call ── */}
        <div className={`screen ${screen === 'screen-active' ? 'active' : ''}`} id="screen-active">
          <div className="active-avatar">{activeAvatar}</div>
          <p className="active-name">{activeAgentName}</p>
          <p className="active-timer" style={{ fontSize: activeTimerText === 'Speaking...' || activeTimerText === 'Listening...' ? '20px' : '28px' }}>{activeTimerText}</p>
          
          <p style={{ color: '#3ecfcf', fontSize: '15px', textAlign: 'center', minHeight: '44px', width: '90%', lineHeight: '1.4', fontWeight: '500' }}>
            {liveTranscript}
          </p>

          <div className={`waveform ${isUserSpeaking || activeTimerText === 'Speaking...' ? 'animating' : ''}`}>
            <div className="wv-bar"></div>
            <div className="wv-bar"></div>
            <div className="wv-bar"></div>
            <div className="wv-bar"></div>
            <div className="wv-bar"></div>
            <div className="wv-bar"></div>
            <div className="wv-bar"></div>
          </div>
          <div className="active-controls">
            <div className="ctrl-btn" onClick={toggleMute}>
              <button className={`ctrl-icon ctrl-mute-btn ${isMuted ? 'muted' : ''}`}>{isMuted ? '🔇' : '🎙️'}</button>
              <span className="ctrl-label">{isMuted ? 'Unmute Mic' : 'Mute Mic'}</span>
            </div>
            <div className="ctrl-btn" onClick={endCall}>
              <button className="ctrl-icon ctrl-end-btn">📵</button>
              <span className="ctrl-label">End Call</span>
            </div>
          </div>
        </div>

        {/* ── SCREEN: Call Ended ── */}
        <div className={`screen ${screen === 'screen-ended' ? 'active' : ''}`} id="screen-ended">
          <div className="ended-icon">📵</div>
          <p className="ended-title">Call Ended</p>
          <p className="ended-duration">{endedDuration}</p>
          <button className="btn-secondary" onClick={() => setScreen('screen-home')}>Back to Home</button>
        </div>

      </div>

      {/* Hidden audio for remote agent stream */}
      <audio ref={remoteAudioRef} autoPlay playsInline style={{ display: 'none' }}></audio>
    </div>
  );
}
