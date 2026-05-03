from fastapi import FastAPI, UploadFile, File, Form, HTTPException
import pdfplumber
from sentence_transformers import SentenceTransformer
import faiss
import numpy as np
import whisper
from gtts import gTTS
import os
import uuid
import shutil

app = FastAPI()

# Load Models
print("Loading models...")
embedding_model = SentenceTransformer("all-MiniLM-L6-v2")
whisper_model = whisper.load_model("base")
print("Models loaded.")

# In-memory storage for FAISS indices and chunks (In production, use database)
# We will store: session_id -> { "index": faiss_index, "chunks": [str] }
sessions = {}

UPLOAD_DIR = "../uploads"
AUDIO_DIR = "../audio"

os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(AUDIO_DIR, exist_ok=True)

@app.post("/process-pdf")
async def process_pdf(file: UploadFile = File(...)):
    session_id = str(uuid.uuid4())
    file_path = os.path.join(UPLOAD_DIR, f"{session_id}.pdf")
    
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
    # Extract text
    text = ""
    with pdfplumber.open(file_path) as pdf:
        for page in pdf.pages:
            extracted = page.extract_text()
            if extracted:
                text += extracted + "\n"
                
    # Chunk text (approx 500 words)
    words = text.split()
    chunks = []
    chunk_size = 500
    for i in range(0, len(words), chunk_size):
        chunk = " ".join(words[i:i + chunk_size])
        chunks.append(chunk)
        
    if not chunks:
        raise HTTPException(status_code=400, detail="Could not extract text from PDF")
        
    # Generate embeddings
    embeddings = embedding_model.encode(chunks)
    
    # Store in FAISS
    dimension = embeddings.shape[1]
    index = faiss.IndexFlatL2(dimension)
    index.add(np.array(embeddings).astype('float32'))
    
    sessions[session_id] = {
        "index": index,
        "chunks": chunks
    }
    
    return {"session_id": session_id, "num_chunks": len(chunks)}


@app.post("/speech-to-text")
async def speech_to_text(audio: UploadFile = File(...)):
    file_path = os.path.join(AUDIO_DIR, f"input_{uuid.uuid4()}.wav") # or appropriate extension
    
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(audio.file, buffer)
        
    # Convert audio to text
    result = whisper_model.transcribe(file_path)
    
    # Clean up input audio optionally
    try:
        os.remove(file_path)
    except:
        pass
        
    return {"text": result["text"]}


@app.post("/retrieve-context")
async def retrieve_context(session_id: str = Form(...), query: str = Form(...)):
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")
        
    session = sessions[session_id]
    index = session["index"]
    chunks = session["chunks"]
    
    query_embedding = embedding_model.encode([query])
    
    k = min(3, len(chunks))
    distances, indices = index.search(np.array(query_embedding).astype('float32'), k)
    
    results = [chunks[idx] for idx in indices[0] if idx < len(chunks)]
    return {"context": results}


@app.post("/text-to-speech")
async def text_to_speech(text: str = Form(...)):
    audio_id = str(uuid.uuid4())
    file_name = f"tts_{audio_id}.mp3"
    file_path = os.path.join(AUDIO_DIR, file_name)
    
    tts = gTTS(text=text, lang='en')
    tts.save(file_path)
    
    return {"audio_path": file_name}
