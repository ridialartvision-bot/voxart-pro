import express from 'express';
import { createServer as createViteServer } from 'vite';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '50mb' }));

  // Allow cross-origin calls from Capacitor Android WebView (https://localhost) to /api/*
  app.use('/api', (req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    next();
  });

  const APP_VERSION = '1.0.4';
  const APP_RELEASE_TIME = Date.now();

  app.get('/api/version', (_req, res) => {
    let pkgVer = APP_VERSION;
    try {
      const raw = fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8');
      pkgVer = JSON.parse(raw).version || pkgVer;
    } catch {
      // ignore
    }
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.json({
      version: process.env.VITE_APP_VERSION || pkgVer,
      releaseTime: APP_RELEASE_TIME,
      name: 'VoxArt Pro',
      timestamp: Date.now(),
      appName: 'VoxArt Pro',
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
      liveUpdateMode: true,
      liveUrl: 'https://ais-pre-qxrmvhugvtqxncdkhkbanp-914199532589.europe-west2.run.app',
      releasesUrl: 'https://github.com/ridialartvision-bot/voxart-pro/releases',
    });
  });

  // Gemini AI endpoint for script generation / voiceover ideas
  app.post('/api/ai/generate-script', async (req, res) => {
    try {
      const { topic, style, duration } = req.body || {};
      const cleanTopic = typeof topic === 'string' ? topic.trim() : '';
      if (!cleanTopic) {
        return res.status(400).json({ error: 'Veuillez saisir un sujet pour générer le script.' });
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(503).json({
          error: 'Assistant IA non configuré : ajoutez GEMINI_API_KEY dans les secrets du serveur.',
        });
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const prompt = `Tu es un scénariste voix off et monteur vidéo professionnel pour Studio RidiaLArt-Vision.
Rédige un script voix off percutant et fluide en français pour une vidéo d'une durée de ${duration || '30s'} sur le sujet : "${cleanTopic}".
Style demandé : ${style || 'Cinématique et élégant'}.
Propose des segments courts et dynamiques prêts à être incrustés à l'écran et lus en voix off.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'Titre du script vidéo.' },
              synopsis: { type: Type.STRING, description: 'Résumé court du concept.' },
              segments: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    timecode: { type: Type.STRING },
                    visualCue: { type: Type.STRING },
                    voiceoverText: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const text = (response.text ?? '').trim();
      if (!text) {
        throw new Error('Aucune réponse générée par Gemini.');
      }
      const data = JSON.parse(text);
      res.json(data);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Échec de la génération IA';
      console.error('Gemini API Error:', error);
      res.status(500).json({ error: message });
    }
  });

  const distDir = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (isProd) {
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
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
