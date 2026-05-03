import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

const router = express.Router();

const UPLOAD_DIR = 'uploads/';
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + '-' + file.originalname);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 }, // 2MB limit
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error("Only PDF files are allowed!"), false);
    }
  }
});

const processPDF = async (filePath) => {
  try {
    const data = new Uint8Array(fs.readFileSync(filePath));
    const pdfDocument = await pdfjsLib.getDocument(data).promise;
    let extractedText = '';

    for (let i = 1; i <= pdfDocument.numPages; i++) {
      const page = await pdfDocument.getPage(i);
      const textContent = await page.getTextContent();
      const pageText = textContent.items.map(item => item.str).join(' ');
      extractedText += pageText + ' ';
    }

    const text = extractedText.slice(0, 3000); // Process only first pages/chars
    console.log("Extracted PDF text preview:", text.substring(0, 100) + '...');
    
    // Here you would normally embed the text or add it to a VectorDB
    // For now, it's processed in the background as requested
  } catch (err) {
    console.error("Background PDF processing error:", err.message);
  }
};

router.post('/', upload.single('file'), (req, res) => {
  console.log("File received:", req.file);
  
  if (!req.file) {
    return res.status(400).json({ success: false, error: 'No file uploaded' });
  }

  const session_id = Date.now().toString();

  // Return immediately for Instant UX
  res.json({
    success: true,
    message: "Processing started",
    session_id
  });

  // Process in background
  (async () => {
    console.time("PDF");
    await processPDF(req.file.path);
    console.timeEnd("PDF");
  })();
});

export default router;
