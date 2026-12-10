import express from 'express';
import { createServer as createViteServer } from 'vite';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '50mb' }));

  // Gemini AI endpoint for script generation / voiceover ideas
  app.post('/api/ai/generate-script', async (req, res) => {
    try {
      const { topic, style, duration } = req.body;
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(400).json({ error: 'GEMINI_API_KEY is not configured in environment secrets.' });
      }

      const ai = new GoogleGenAI({ apiKey });
      const prompt = `You are a professional voice-over and video scriptwriter for Studio RidiaLArt-Vision. 
Write a high-impact, engaging ${duration || '30-second'} video voice-over script about: "${topic}".
Style: ${style || 'Professional and cinematic'}.
Provide the output in JSON format with:
- title: string
- synopsis: string
- segments: array of objects containing { timecode: string, visualCue: string, voiceoverText: string }
`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
        }
      });

      const text = response.text;
      if (!text) {
        throw new Error('No response generated from Gemini.');
      }
      const data = JSON.parse(text);
      res.json(data);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to generate script';
      console.error('Gemini API Error:', error);
      res.status(500).json({ error: message });
    }
  });

  const distDir = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (isProd) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: process.env.DISABLE_HMR !== 'true' },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`VoxArt Pro server running at http://localhost:${port}`);
  });
}

startServer().catch(err => {
  console.error('Error starting server:', err);
});
