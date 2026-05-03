import React, { useState, useRef, useEffect } from 'react';
import axios from 'axios';
import { Mic, Square, Upload, Play, Loader2 } from 'lucide-react';
import './index.css';

const API_BASE = 'http://localhost:5000';

function App() {
  const [file, setFile] = useState(null);
  const [sessionId, setSessionId] = useState(null);
  const [interviewType, setInterviewType] = useState('Technical');
  const [isInterviewStarted, setIsInterviewStarted] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState([]);
  const [timeLeft, setTimeLeft] = useState(60);
  const [timerStarted, setTimerStarted] = useState(false);

  useEffect(() => {
    let timer;
    if (timerStarted && timeLeft > 0) {
      timer = setInterval(() => {
        setTimeLeft(prev => prev - 1);
      }, 1000);
    } else if (timeLeft === 0) {
      setTimerStarted(false);
      // Optional: auto-stop recording or alert the user
    }
    return () => clearInterval(timer);
  }, [timerStarted, timeLeft]);
  
  // Audio recording states
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorder = useRef(null);
  const audioChunks = useRef([]);

  const handleFileChange = (e) => {
    if (e.target.files[0]) {
      setFile(e.target.files[0]);
    }
  };

  const handleUpload = async () => {
    if (!file) return alert("Please select a PDF file first");
    
    setIsLoading(true);
    const formData = new FormData();
    formData.append('file', file);
    
    try {
      const res = await axios.post(`${API_BASE}/upload-pdf`, formData);
      setSessionId(res.data.session_id);
      alert("PDF uploaded and processed successfully!");
    } catch (err) {
      console.error(err);
      alert("Failed to upload PDF");
    } finally {
      setIsLoading(false);
    }
  };

  const startInterview = () => {
    if (!sessionId) return alert("Please upload a resume first");
    setIsInterviewStarted(true);
    // Add initial greeting
    const greeting = `Welcome to your ${interviewType} interview. Let's begin. Please introduce yourself.`;
    setMessages([{ role: 'ai', text: greeting }]);
    playAIResponse(greeting);
  };

  const recognitionRef = useRef(null);

  const startRecording = () => {
    try {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRecognition) {
        alert("Speech Recognition not supported in this browser. Please use Chrome.");
        return;
      }

      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onstart = () => setIsRecording(true);

      recognition.onresult = async (event) => {
        const text = event.results[0][0].transcript;
        console.log("REAL TRANSCRIPT:", text);
        setIsRecording(false);
        await processText(text);
      };

      recognition.onerror = (event) => {
        console.error("Speech recognition error", event.error);
        setIsRecording(false);
      };

      recognition.onend = () => {
        setIsRecording(false);
      };

      recognition.start();
    } catch (err) {
      console.error("Error accessing microphone:", err);
      alert("Could not access microphone.");
    }
  };

  const stopRecording = () => {
    if (recognitionRef.current && isRecording) {
      recognitionRef.current.stop();
      setIsRecording(false);
    }
  };

  const processText = async (userText) => {
    setIsLoading(true);
    setTimerStarted(false);
    try {
      // Map messages state to a flat string array for the backend
      const chatHistory = messages.map(msg => 
        `${msg.role === 'ai' ? 'Interviewer' : 'Candidate'}: ${msg.text}`
      );

      // 1. Generate Question/Response
      const qRes = await axios.post(`${API_BASE}/generate-response`, {
        session_id: sessionId,
        userAnswer: userText,
        type: interviewType,
        history: chatHistory
      });
      
      if (qRes.status !== 200) {
        throw new Error(qRes.data.error || "API failed");
      }

      const { reply, score } = qRes.data;
      const aiResponseText = reply || "Let's continue.";
      
      setMessages(prev => [
        ...prev, 
        { role: 'user', text: userText, score: score || 7 },
        { role: 'ai', text: aiResponseText }
      ]);

      // 2. Play AI Response
      await playAIResponse(aiResponseText);
      setTimeLeft(60);
      setTimerStarted(true);
      
    } catch (err) {
      console.error("Error processing response:", err);
      alert("Error processing your response");
    } finally {
      setIsLoading(false);
    }
  };

  const playAIResponse = (text) => {
    return new Promise((resolve) => {
      window.speechSynthesis.cancel(); // stop previous speech

      const speech = new SpeechSynthesisUtterance(text);

      speech.lang = "en-US";
      speech.rate = 1;
      speech.pitch = 1;

      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        speech.voice = voices[0];
      }

      speech.onend = resolve;
      speech.onerror = resolve;

      window.speechSynthesis.speak(speech);
    });
  };

  return (
    <div className="app-container">
      <header>
        <h1>AI Mock Interviewer</h1>
        <p>Master your next interview with intelligent AI feedback</p>
      </header>

      {!isInterviewStarted ? (
        <div className="glass-panel setup-section">
          <h2>Setup Interview</h2>
          
          <div className="form-group">
            <label>1. Upload Resume / Job Description (PDF)</label>
            <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
              <div className="file-input-wrapper btn btn-primary" style={{ background: 'rgba(255,255,255,0.1)', color: 'white', border: '1px dashed #cbd5e1' }}>
                <Upload size={20} />
                <span>{file ? file.name : "Choose PDF File"}</span>
                <input type="file" accept=".pdf" onChange={handleFileChange} />
              </div>
              <button 
                className="btn btn-primary" 
                onClick={handleUpload}
                disabled={!file || isLoading}
              >
                {isLoading ? <div className="loader" /> : 'Process PDF'}
              </button>
            </div>
            {sessionId && <span style={{ color: '#10b981', fontSize: '0.875rem' }}>✓ PDF processed successfully</span>}
          </div>

          <div className="form-group" style={{ marginTop: '1rem' }}>
            <label>2. Select Interview Type</label>
            <select value={interviewType} onChange={(e) => setInterviewType(e.target.value)}>
              <option value="Technical">Technical Interview</option>
              <option value="HR">HR / Behavioral</option>
              <option value="Personal">Personal Interview</option>
            </select>
          </div>

          <button 
            className="btn btn-accent" 
            style={{ marginTop: '2rem', padding: '1rem' }}
            onClick={startInterview}
            disabled={!sessionId}
          >
            Start Interview
          </button>
        </div>
      ) : (
        <div className="glass-panel interview-section">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h2>{interviewType} Interview</h2>
            {timerStarted && (
              <div className={`status-badge ${timeLeft < 15 ? 'recording' : ''}`} style={{ borderColor: timeLeft < 15 ? '#ef4444' : '#3b82f6', color: timeLeft < 15 ? '#fca5a5' : '#93c5fd' }}>
                ⏳ Time Left: {timeLeft}s
              </div>
            )}
            {isRecording && (
              <div className="status-badge recording">
                <div className="loader" style={{ width: '12px', height: '12px', borderTopColor: '#ef4444' }} />
                Recording Answer...
              </div>
            )}
            {isLoading && !isRecording && (
              <div className="status-badge">
                <Loader2 size={16} className="loader-icon" style={{ animation: 'spin 2s linear infinite' }} />
                AI is thinking...
              </div>
            )}
          </div>

          <div className="chat-container">
            {messages.map((msg, idx) => (
              <div key={idx} className={`message ${msg.role}`}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{msg.role === 'ai' ? 'Interviewer' : 'You'}</strong>
                  {msg.role === 'user' && msg.score && (
                    <span style={{ fontSize: '0.8rem', background: 'rgba(255,255,255,0.1)', padding: '2px 8px', borderRadius: '12px' }}>
                      Score: {msg.score}/10
                    </span>
                  )}
                </div>
                <p style={{ marginTop: '0.5rem', lineHeight: '1.5' }}>{msg.text}</p>
              </div>
            ))}
          </div>

          <div className="controls">
            {!isRecording ? (
              <button className="btn btn-primary" onClick={startRecording} disabled={isLoading}>
                <Mic size={20} />
                Speak Answer
              </button>
            ) : (
              <button className="btn btn-danger" onClick={stopRecording}>
                <Square size={20} />
                Stop Recording
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
