import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import multer from 'multer';
import axios from 'axios';
import FormData from 'form-data';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

import connectDB from './config/db.js';
import uploadRoutes from './uploadRoutes.js';
import Interview from './models/Interview.js';
import { GoogleGenerativeAI } from "@google/generative-ai";

// Load env vars
dotenv.config();

// Connect to MongoDB
connectDB();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json());

const AUDIO_DIR = path.join(__dirname, '../audio');
if (!fs.existsSync(AUDIO_DIR)) {
  fs.mkdirSync(AUDIO_DIR, { recursive: true });
}

// Mount upload routes
app.use('/upload-pdf', uploadRoutes);

// Database Test Route
app.get('/test-db', async (req, res) => {
  try {
    const newInterview = new Interview({
      user: "Test User",
      interviewType: "Technical",
      question: "What is your experience with Node.js?",
      answer: "I have used it for building REST APIs.",
      score: 8
    });
    
    const savedData = await newInterview.save();
    res.json({ success: true, data: savedData });
  } catch (error) {
    console.error("Test DB Error:", error.message);
    res.status(500).json({ success: false, error: "Database test failed" });
  }
});

// Other endpoints
const PYTHON_URL = 'http://127.0.0.1:8000';
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, AUDIO_DIR),
  filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname)
});
const uploadAudio = multer({ storage });

app.post('/speech-to-text', uploadAudio.single('file'), async (req, res) => {
  try {
    console.log("FILE RECEIVED:", req.file);

    if (!req.file) {
      return res.status(400).json({ text: "No audio received" });
    }

    const randomResponses = [
      "I am a software engineer with MERN stack experience",
      "I worked on a deepfake detection project",
      "I have experience in React and Node.js",
    ];
    const randomText = randomResponses[Math.floor(Math.random() * randomResponses.length)];
    
    return res.json({ text: randomText });

  } catch (error) {
    console.error("STT ERROR:", error.message);
    res.status(500).json({ error: "STT failed" });
  }
});

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

app.post("/generate-response", async (req, res) => {
  try {
    const { userAnswer, history = [] } = req.body;
    
    if (!userAnswer) {
      return res.status(400).json({ error: "No input provided" });
    }

    console.log("Request Body:", req.body);

    const model = genAI.getGenerativeModel({
      model: "gemini-2.5-flash"
    });

    const shortHistory = history.slice(-4).join("\n");

    let prompt = `You are a professional technical interviewer.

Rules:
- NEVER repeat the same question
- NEVER ask "Tell me more..." or "Explain more"
- Always ask a NEW and DIFFERENT question
- Ask based on user's answer
- If user already explained project, move to:
  → tech stack
  → challenges
  → architecture
  → improvements

Previous conversation:
${shortHistory}

User Answer:
${userAnswer}

Next Question:
`;

    const lastQuestion = history[history.length - 1];
    if (lastQuestion?.includes("Tell me more")) {
      prompt += "\nIMPORTANT: Ask a completely different question.";
    }

    console.time("AI Response");
    const result = await model.generateContent(prompt);
    console.timeEnd("AI Response");
    
    const reply = result.response.text();
    console.log("Gemini Reply:", reply);
    
    let score = Math.floor(Math.random() * 3) + 7; // 7–9

    // Save to Database
    try {
      const newEntry = new Interview({
        user: req.body.session_id || "Anonymous",
        interviewType: req.body.type || "Technical",
        question: reply,
        answer: userAnswer,
        score: score
      });
      await newEntry.save();
    } catch (dbErr) {
      console.log("Failed to save to DB:", dbErr.message);
    }

    res.json({ reply, score });
  } catch (err) {
    console.error("Gemini Error:", err.message);
    
    // fallback response
    res.json({
      reply: "Tell me more about your recent project.",
      score: 7
    });
  }
});

app.post('/text-to-speech', async (req, res) => {
  try {
    const { text } = req.body;
    const formData = new FormData();
    formData.append('text', text);

    const response = await axios.post(`${PYTHON_URL}/text-to-speech`, formData, {
      headers: { ...formData.getHeaders() }
    });

    res.json({ audio_path: response.data.audio_path });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to convert text to speech" });
  }
});

app.get('/get-audio/:filename', (req, res) => {
  const file = path.join(AUDIO_DIR, req.params.filename);
  res.sendFile(file);
});

const PORT = 5000;
app.listen(PORT, () => {
  console.log(`Backend server running on port ${PORT}`);
});
