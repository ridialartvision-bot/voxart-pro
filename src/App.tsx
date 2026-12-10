/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Play, Pause, Square, Volume2, VolumeX, Scissors, Plus, Trash2,
  Download, Upload, Mic, Music, Type, Sparkles, Wand2, ArrowLeft,
  Undo2, Redo2, Maximize, Smile, ChevronLeft, ChevronRight, X, RefreshCw,
  Check, Pencil, FolderOpen, Film, Clock, Save, SlidersHorizontal,
  PictureInPicture2, Gauge, FlipHorizontal2, FlipVertical2, RotateCw, Eraser,
  ArrowDownToLine, ArrowUpFromLine, ArrowRightLeft, Image as ImageIcon, Video, Move, Settings, Share2
} from 'lucide-react';
import {
  SettingsPage,
  AboutPage,
  AppSettings,
  DEFAULT_APP_SETTINGS,
  APP_SETTINGS_KEY,
  LIVE_URL_STORAGE_KEY,
  LIVE_AUTO_STORAGE_KEY,
  DEFAULT_LIVE_URL,
} from './SettingsAboutPages';
import {
  DraftProject,
  SavedVideoRecord,
  VideoEffectType,
  VideoCutoutMode,
  VideoTransitionType,
  VideoAdjustments,
  listDrafts,
  getDraftById,
  saveDraft,
  deleteDraft,
  listSavedVideos,
  saveRecordedVideo,
  deleteSavedVideo,
  urlToBlobSafe,
} from './storage';

const AUTO_SAVE_PREF_KEY = 'voxart_autosave_enabled';
const ACTIVE_SESSION_KEY = 'voxart_active_session';

interface VideoClip {
  id: string;
  name: string;
  url: string;
  duration: number;
  baseDuration?: number;
  speed?: number;
  flipH?: boolean;
  flipV?: boolean;
  rotation?: number;
  effect?: VideoEffectType;
  adjustments?: VideoAdjustments;
  cutoutMode?: VideoCutoutMode;
  cutoutColor?: string;
  cutoutTolerance?: number;
  transitionIn?: VideoTransitionType;
  transitionDuration?: number;
  thumbnail: string;
  thumbnails?: string[];
  sourceStart?: number;
  type: 'video' | 'image' | 'demo' | 'blank';
  demoVariant?: number;
}

interface PipOverlay {
  id: string;
  name: string;
  mediaType: 'video' | 'image';
  url: string;
  duration: number;
  startTime: number;
  endTime: number;
  sourceStart?: number;
  speed?: number;
  xPercent: number;
  yPercent: number;
  scale: number;
  rotation: number;
  opacity: number;
  flipH?: boolean;
  cutoutMode?: VideoCutoutMode;
  cutoutColor?: string;
  cutoutTolerance?: number;
}

interface AudioTrackItem {
  id: string;
  name: string;
  url: string;
  startTime: number;
  duration: number;
  sourceStart?: number;
  volume: number;
  muted: boolean;
  fadeIn?: number;
  fadeOut?: number;
  lane?: number;
  type: 'voiceover' | 'music';
  waveformData: number[];
}

type TextBgStyleType = 'none' | 'dark' | 'gold' | 'white' | 'neon' | 'outline';
type TextAnimationType = 'none' | 'fade' | 'zoom' | 'slideUp' | 'typewriter' | 'pulse';
type TextEditorTabType = 'couleur' | 'police' | 'style' | 'animation';

interface TextOverlay {
  id: string;
  text: string;
  color: string;
  size: number;
  xPercent?: number;
  yPercent: number;
  rotation?: number;
  bgStyle?: TextBgStyleType;
  opacity?: number;
  fontFamily?: string;
  fontWeight?: 'normal' | 'bold';
  fontStyle?: 'normal' | 'italic';
  animation?: TextAnimationType;
  startTime: number;
  endTime: number;
}

interface StickerOverlay {
  id: string;
  content: string;
  xPercent: number;
  yPercent: number;
  size: number;
  startTime: number;
  endTime: number;
}

type AspectRatioType = '9:16' | '16:9' | '1:1' | '4:5';
type VideoFilterType = 'normal' | 'goldVintage' | 'neonCyan' | 'cyberpunk' | 'noir' | 'highContrast';
type ActiveToolType =
  | 'toile'
  | 'audio'
  | 'sticker'
  | 'texte'
  | 'pip'
  | 'vitesse'
  | 'regler'
  | 'effet'
  | 'filtre'
  | 'detoure'
  | 'basculer'
  | 'transition'
  | null;

const TRANSITION_OPTIONS: { id: VideoTransitionType; label: string }[] = [
  { id: 'none', label: 'Aucune' },
  { id: 'fade', label: 'Fondu croisé' },
  { id: 'blackFade', label: 'Fondu noir' },
  { id: 'slideLeft', label: 'Gliss. ←' },
  { id: 'slideRight', label: 'Gliss. →' },
  { id: 'slideUp', label: 'Gliss. ↑' },
  { id: 'zoomIn', label: 'Zoom ciné' },
  { id: 'wipeLeft', label: 'Balayage' },
  { id: 'flash', label: 'Flash' },
];

const DEFAULT_ADJUSTMENTS: VideoAdjustments = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  temperature: 0,
  vignette: 0,
};

interface ProjectSnapshot {
  clips: VideoClip[];
  pipItems: PipOverlay[];
  audioTracks: AudioTrackItem[];
  texts: TextOverlay[];
  stickers: StickerOverlay[];
  aspectRatio: AspectRatioType;
  activeFilter: VideoFilterType;
}

const PX_PER_SEC = 44;

function createDemoAudioBlobUrl(durationSec: number = 15): string {
  const sampleRate = 22050;
  const numSamples = sampleRate * durationSec;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  const freqs = [220, 277.18, 329.63, 440];
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const chordIdx = Math.floor(t / 3) % freqs.length;
    const f = freqs[chordIdx];
    const env = Math.sin(Math.PI * ((t % 3) / 3)) * 0.25;
    const sample =
      (Math.sin(2 * Math.PI * f * t) * 0.5 +
        Math.sin(2 * Math.PI * (f * 1.5) * t) * 0.3 +
        Math.sin(2 * Math.PI * (f * 0.5) * t) * 0.2) *
      env;
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * 32767, true);
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

function createDemoThumbnail(title: string, colorA: string, colorB: string): string {
  const c = document.createElement('canvas');
  c.width = 240;
  c.height = 140;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 240, 140);
    grad.addColorStop(0, colorA);
    grad.addColorStop(1, colorB);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 240, 140);
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(120, 70, 36, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, 120, 75);
  }
  return c.toDataURL('image/jpeg', 0.8);
}

const STICKER_OPTIONS = ['✨', '🎬', '🔥', '👑', '💎', '🎙️', '⚡', 'VOXART PRO', 'RIDIALART'];
const TEXT_COLORS = ['#FFFFFF', '#D4AF37', '#C86D51', '#00F0FF', '#F43F5E', '#A855F7', '#22C55E', '#0B0A0F'];
const TEXT_FONTS = [
  { id: 'Montserrat, sans-serif', label: 'Moderne' },
  { id: 'Cinzel, serif', label: 'Cinéma' },
  { id: '"Bebas Neue", Impact, sans-serif', label: 'Impact' },
  { id: '"Dancing Script", cursive', label: 'Manuscrit' },
  { id: '"Space Mono", monospace', label: 'Machine' },
  { id: 'Georgia, serif', label: 'Classique' },
];
const TEXT_STYLES: { id: TextBgStyleType; label: string }[] = [
  { id: 'none', label: 'Simple' },
  { id: 'dark', label: 'Ombre' },
  { id: 'gold', label: 'Cadre Or' },
  { id: 'white', label: 'Fond Blanc' },
  { id: 'neon', label: 'Néon' },
  { id: 'outline', label: 'Contour' },
];
const TEXT_ANIMATIONS: { id: TextAnimationType; label: string }[] = [
  { id: 'none', label: 'Aucune' },
  { id: 'fade', label: 'Fondu' },
  { id: 'zoom', label: 'Zoom' },
  { id: 'slideUp', label: 'Glisser' },
  { id: 'typewriter', label: 'Écriture' },
  { id: 'pulse', label: 'Pulse' },
];

export default function App() {
  const [screen, setScreen] = useState<'home' | 'editor' | 'settings' | 'about'>('home');
  const [appSettings, setAppSettings] = useState<AppSettings>(() => {
    try {
      const raw = localStorage.getItem(APP_SETTINGS_KEY);
      if (raw) return { ...DEFAULT_APP_SETTINGS, ...JSON.parse(raw) };
    } catch {
      // ignore storage errors
    }
    return DEFAULT_APP_SETTINGS;
  });

  // Project state
  const [clips, setClips] = useState<VideoClip[]>([]);
  const [pipItems, setPipItems] = useState<PipOverlay[]>([]);
  const [audioTracks, setAudioTracks] = useState<AudioTrackItem[]>([]);
  const [texts, setTexts] = useState<TextOverlay[]>([]);
  const [stickers, setStickers] = useState<StickerOverlay[]>([]);
  const [aspectRatio, setAspectRatio] = useState<AspectRatioType>(() => appSettings.defaultAspectRatio);
  const [activeFilter, setActiveFilter] = useState<VideoFilterType>('normal');
  const [isVideoMuted, setIsVideoMuted] = useState(false);

  // Undo / Redo stacks
  const [past, setPast] = useState<ProjectSnapshot[]>([]);
  const [future, setFuture] = useState<ProjectSnapshot[]>([]);

  // Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const totalDuration = Math.max(1, Number(clips.reduce((acc, c) => acc + c.duration, 0).toFixed(1)));

  // Selection & UI drawers
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [selectedAudioId, setSelectedAudioId] = useState<string | null>(null);
  const [selectedPipId, setSelectedPipId] = useState<string | null>(null);
  const [activeAudioPanel, setActiveAudioPanel] = useState<'volume' | 'fade' | 'position' | null>(null);
  const [activePipPanel, setActivePipPanel] = useState<'opacity' | 'cutout' | null>(null);
  const [laneDragPreview, setLaneDragPreview] = useState<{ id: string; targetLane: number; startTime: number } | null>(null);
  const [editingTextDraft, setEditingTextDraft] = useState<TextOverlay | null>(null);
  const [activeTool, setActiveTool] = useState<ActiveToolType>(null);
  const [timelineViewportWidth, setTimelineViewportWidth] = useState(360);
  const [renderTick, setRenderTick] = useState(0);
  const isProgrammaticScrollRef = useRef(false);
  const lastScrollLeftRef = useRef(0);
  const dragPanRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startScroll: number;
    startScrollTop: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    startScroll: 0,
    startScrollTop: 0,
    moved: false,
  });
  const textDragRef = useRef<{
    active: boolean;
    id: string;
    mode: 'start' | 'end' | 'move';
    startX: number;
    origStart: number;
    origEnd: number;
    moved: boolean;
    historyPushed: boolean;
  } | null>(null);
  const canvasTextDragRef = useRef<{
    target: 'main' | 'editor';
    id: string;
    mode: 'move' | 'resize' | 'rotate' | 'edit';
    wasAlreadySelected: boolean;
    startClientX: number;
    startClientY: number;
    startCx: number;
    startCy: number;
    centerX: number;
    centerY: number;
    origXPercent: number;
    origYPercent: number;
    origSize: number;
    origRotation: number;
    startDist: number;
    moved: boolean;
    historyPushed: boolean;
  } | null>(null);

  // Text editor input
  const [newTextValue, setNewTextValue] = useState('');
  const [newTextColor, setNewTextColor] = useState('#D4AF37');
  const [newTextBgStyle, setNewTextBgStyle] = useState<TextBgStyleType>('dark');
  const [newTextDuration, setNewTextDuration] = useState(() => appSettings.defaultTextDuration);
  const [textEditorTab, setTextEditorTab] = useState<TextEditorTabType>('couleur');
  const [animPreviewTime, setAnimPreviewTime] = useState(0);
  const [animPreviewNonce, setAnimPreviewNonce] = useState(0);
  const textEditorCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Library: Brouillons, Vidéos enregistrées & Enregistrement Automatique
  const [autoSaveEnabled, setAutoSaveEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(AUTO_SAVE_PREF_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const [currentDraftId, setCurrentDraftId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<DraftProject[]>([]);
  const [savedVideos, setSavedVideos] = useState<SavedVideoRecord[]>([]);
  const [previewVideo, setPreviewVideo] = useState<{ record: SavedVideoRecord; url: string } | null>(null);
  const blobCacheRef = useRef<Map<string, Blob>>(new Map());

  // Mic voiceover recording
  const [isRecordingMic, setIsRecordingMic] = useState(false);
  const micRecorderRef = useRef<MediaRecorder | null>(null);
  const micChunksRef = useRef<Blob[]>([]);
  const micStartTimeRef = useRef<number>(0);

  // AI Script Modal
  const [showAiModal, setShowAiModal] = useState(false);
  const [aiTopic, setAiTopic] = useState('Présentation Studio RidiaLArt-Vision');
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);

  // Export state & Toast notifications
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStatus, setExportStatus] = useState('');
  const [toastBanner, setToastBanner] = useState<{ message: string; kind: 'info' | 'error' | 'success' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((message: string, kind: 'info' | 'error' | 'success' = 'info') => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    setToastBanner({ message, kind });
    toastTimerRef.current = window.setTimeout(() => setToastBanner(null), 4200);
  }, []);

  // Add Media Modal (Video/Image + Preview + Trim + Insertion Place + Transition)
  const [showAddMediaModal, setShowAddMediaModal] = useState(false);
  const [pendingAddMedia, setPendingAddMedia] = useState<{
    mediaType: 'video' | 'image';
    name: string;
    url: string;
    rawDuration: number;
    trimStart: number;
    trimEnd: number;
    imageDuration: number;
    insertIndex: number;
    transitionIn: VideoTransitionType;
    transitionDuration: number;
  } | null>(null);
  const [addPreviewPlaying, setAddPreviewPlaying] = useState(false);
  const [addPreviewTime, setAddPreviewTime] = useState(0);
  const [isConfirmingAddMedia, setIsConfirmingAddMedia] = useState(false);
  const addVideoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const [transitionTargetClipId, setTransitionTargetClipId] = useState<string | null>(null);

  // DOM & Media Refs
  const homeVideoInputRef = useRef<HTMLInputElement | null>(null);
  const addMoreVideoInputRef = useRef<HTMLInputElement | null>(null);
  const addImageInputRef = useRef<HTMLInputElement | null>(null);
  const pipInputRef = useRef<HTMLInputElement | null>(null);
  const replaceAudioInputRef = useRef<HTMLInputElement | null>(null);
  const audioTracksContainerRef = useRef<HTMLDivElement | null>(null);
  const cutoutCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasPipDragRef = useRef<{
    id: string;
    mode: 'move' | 'resize' | 'rotate';
    startClientX: number;
    startClientY: number;
    startCx: number;
    startCy: number;
    centerX: number;
    centerY: number;
    origXPercent: number;
    origYPercent: number;
    origScale: number;
    origRotation: number;
    startDist: number;
    moved: boolean;
    historyPushed: boolean;
  } | null>(null);
  const audioDragRef = useRef<{
    id: string;
    mode: 'pending' | 'move' | 'longpress';
    wasSelectedOnDown: boolean;
    startX: number;
    startY: number;
    startScrollLeft: number;
    startScrollTop: number;
    origStart: number;
    origLane: number;
    duration: number;
    maxLaneOnStart: number;
    moved: boolean;
    historyPushed: boolean;
    longPressTimer: number | null;
  } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timelineScrollRef = useRef<HTMLDivElement | null>(null);
  const timelineTracksRef = useRef<HTMLDivElement | null>(null);

  const videoRefs = useRef<Record<string, HTMLVideoElement>>({});
  const mainImageRefs = useRef<Record<string, HTMLImageElement>>({});
  const audioRefs = useRef<Record<string, HTMLAudioElement>>({});
  const pipVideoRefs = useRef<Record<string, HTMLVideoElement>>({});
  const pipImageRefs = useRef<Record<string, HTMLImageElement>>({});
  const mediaPoolContainerRef = useRef<HTMLDivElement | null>(null);

  const clearMediaPools = useCallback(() => {
    Object.values(videoRefs.current).forEach(v => {
      try {
        v.pause();
        v.remove();
      } catch {
        // ignore
      }
    });
    Object.values(audioRefs.current).forEach(a => {
      try {
        a.pause();
        a.remove();
      } catch {
        // ignore
      }
    });
    Object.values(pipVideoRefs.current).forEach(pv => {
      try {
        pv.pause();
        pv.remove();
      } catch {
        // ignore
      }
    });
    videoRefs.current = {};
    mainImageRefs.current = {};
    audioRefs.current = {};
    pipVideoRefs.current = {};
    pipImageRefs.current = {};
  }, []);

  // Persistent WebAudio graph
  const audioCtxRef = useRef<AudioContext | null>(null);
  const mediaGainMapRef = useRef<WeakMap<HTMLMediaElement, GainNode>>(new WeakMap());

  // Save Undo snapshot
  const pushHistory = useCallback(() => {
    setPast(prev => [
      ...prev.slice(-19),
      { clips, pipItems, audioTracks, texts, stickers, aspectRatio, activeFilter },
    ]);
    setFuture([]);
  }, [clips, pipItems, audioTracks, texts, stickers, aspectRatio, activeFilter]);
  const pushHistoryRef = useRef(pushHistory);
  useEffect(() => {
    pushHistoryRef.current = pushHistory;
  }, [pushHistory]);

  // Safe Live Update mode on Capacitor native: only switch if user enabled it AND server answers 200 OK
  useEffect(() => {
    const isCapacitorNative =
      window.location.protocol === 'capacitor:' ||
      (window.location.hostname === 'localhost' && window.location.port === '');
    if (!isCapacitorNative) return;
    let enabled = false;
    let targetUrl = DEFAULT_LIVE_URL;
    try {
      enabled = localStorage.getItem(LIVE_AUTO_STORAGE_KEY) === 'true';
      targetUrl = (localStorage.getItem(LIVE_URL_STORAGE_KEY) || DEFAULT_LIVE_URL).replace(/\/+$/, '');
    } catch {
      return;
    }
    if (!enabled || !targetUrl || (typeof navigator !== 'undefined' && !navigator.onLine)) return;

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    fetch(`${targetUrl}/api/version?t=${Date.now()}`, { cache: 'no-store', signal: controller.signal })
      .then(async res => {
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || !ct.includes('application/json')) return;
        const data = await res.json();
        if (data?.appName === 'VoxArt Pro') {
          window.location.replace(targetUrl);
        }
      })
      .catch(() => {
        // Stay safely in local studio if offline or unreachable
      })
      .finally(() => {
        window.clearTimeout(timer);
      });
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, []);

  const handleUndo = () => {
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    setFuture(prev => [{ clips, pipItems, audioTracks, texts, stickers, aspectRatio, activeFilter }, ...prev]);
    setPast(prev => prev.slice(0, -1));
    setClips(previous.clips);
    setPipItems(previous.pipItems);
    setAudioTracks(previous.audioTracks);
    setTexts(previous.texts);
    setStickers(previous.stickers);
    setAspectRatio(previous.aspectRatio);
    setActiveFilter(previous.activeFilter);
  };

  const handleRedo = () => {
    if (future.length === 0) return;
    const next = future[0];
    setPast(prev => [...prev, { clips, pipItems, audioTracks, texts, stickers, aspectRatio, activeFilter }]);
    setFuture(prev => prev.slice(1));
    setClips(next.clips);
    setPipItems(next.pipItems);
    setAudioTracks(next.audioTracks);
    setTexts(next.texts);
    setStickers(next.stickers);
    setAspectRatio(next.aspectRatio);
    setActiveFilter(next.activeFilter);
  };

  // Ensure AudioContext and GainNode connection for any media element
  const ensureAudioNode = useCallback((el: HTMLMediaElement, volume: number) => {
    if (!audioCtxRef.current) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtxRef.current = new AudioCtx();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    let gainNode = mediaGainMapRef.current.get(el);
    if (!gainNode) {
      try {
        const source = ctx.createMediaElementSource(el);
        gainNode = ctx.createGain();
        gainNode.gain.value = volume;
        source.connect(gainNode);
        gainNode.connect(ctx.destination);
        mediaGainMapRef.current.set(el, gainNode);
      } catch {
        // Fallback
      }
    } else {
      gainNode.gain.value = volume;
    }
    return gainNode;
  }, []);

  const writeActiveSession = useCallback((active: boolean, draftId: string, time: number) => {
    try {
      localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify({ active, draftId, currentTime: time }));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const toggleAutoSave = () => {
    setAutoSaveEnabled(prev => {
      const next = !prev;
      try {
        localStorage.setItem(AUTO_SAVE_PREF_KEY, next ? 'true' : 'false');
      } catch {
        // ignore
      }
      if (!next) {
        writeActiveSession(false, '', 0);
      } else if (screen === 'editor' && currentDraftId && clips.length > 0) {
        writeActiveSession(true, currentDraftId, currentTime);
      }
      return next;
    });
  };

  const updateAppSettings = (patch: Partial<AppSettings>) => {
    setAppSettings(prev => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(APP_SETTINGS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      if (patch.defaultTextDuration !== undefined) {
        setNewTextDuration(patch.defaultTextDuration);
      }
      return next;
    });
  };

  const resetAppSettings = () => {
    setAppSettings(DEFAULT_APP_SETTINGS);
    setNewTextDuration(DEFAULT_APP_SETTINGS.defaultTextDuration);
    try {
      localStorage.setItem(APP_SETTINGS_KEY, JSON.stringify(DEFAULT_APP_SETTINGS));
    } catch {
      // ignore
    }
  };

  const clearAllDrafts = async () => {
    await Promise.all(drafts.map(d => deleteDraft(d.id)));
    writeActiveSession(false, '', 0);
    setDrafts([]);
  };

  const getCachedBlob = useCallback(async (url: string): Promise<Blob | null> => {
    if (!url) return null;
    const cached = blobCacheRef.current.get(url);
    if (cached) return cached;
    const blob = await urlToBlobSafe(url);
    if (blob) blobCacheRef.current.set(url, blob);
    return blob;
  }, []);

  // Load drafts & saved videos from IndexedDB
  const loadHomeLibrary = useCallback(async () => {
    const [d, v] = await Promise.all([listDrafts(), listSavedVideos()]);
    setDrafts(d);
    setSavedVideos(v);
  }, []);

  // Save current project as draft in IndexedDB
  const saveCurrentProjectAsDraft = useCallback(
    async (refreshLibrary = true) => {
      if (clips.length === 0) return null;
      const draftId = currentDraftId || 'draft-' + Date.now();
      const storedClips = await Promise.all(
        clips.map(async c => ({
          id: c.id,
          name: c.name,
          duration: c.duration,
          baseDuration: c.baseDuration,
          speed: c.speed,
          flipH: c.flipH,
          flipV: c.flipV,
          rotation: c.rotation,
          effect: c.effect,
          adjustments: c.adjustments,
          cutoutMode: c.cutoutMode,
          cutoutColor: c.cutoutColor,
          cutoutTolerance: c.cutoutTolerance,
          transitionIn: c.transitionIn,
          transitionDuration: c.transitionDuration,
          thumbnail: c.thumbnail,
          thumbnails: c.thumbnails,
          sourceStart: c.sourceStart,
          type: c.type,
          demoVariant: c.demoVariant,
          blob: c.type === 'video' || c.type === 'image' ? await getCachedBlob(c.url) : null,
        }))
      );
      const storedPips = await Promise.all(
        pipItems.map(async p => ({
          id: p.id,
          name: p.name,
          mediaType: p.mediaType,
          duration: p.duration,
          startTime: p.startTime,
          endTime: p.endTime,
          sourceStart: p.sourceStart,
          speed: p.speed,
          xPercent: p.xPercent,
          yPercent: p.yPercent,
          scale: p.scale,
          rotation: p.rotation,
          opacity: p.opacity,
          flipH: p.flipH,
          cutoutMode: p.cutoutMode,
          cutoutColor: p.cutoutColor,
          cutoutTolerance: p.cutoutTolerance,
          blob: await getCachedBlob(p.url),
        }))
      );
      const storedAudio = await Promise.all(
        audioTracks.map(async a => ({
          id: a.id,
          name: a.name,
          startTime: a.startTime,
          duration: a.duration,
          sourceStart: a.sourceStart,
          volume: a.volume,
          muted: a.muted,
          fadeIn: a.fadeIn,
          fadeOut: a.fadeOut,
          lane: a.lane,
          type: a.type,
          waveformData: a.waveformData,
          blob: await getCachedBlob(a.url),
        }))
      );
      const draft: DraftProject = {
        id: draftId,
        name: clips[0]?.name ? clips[0].name.replace(/\.[^.]+$/, '') : 'Montage VoxArt',
        updatedAt: Date.now(),
        duration: totalDuration,
        currentTime,
        thumbnail: clips[0]?.thumbnail || '',
        aspectRatio,
        activeFilter,
        isVideoMuted,
        clips: storedClips,
        pipItems: storedPips,
        audioTracks: storedAudio,
        texts,
        stickers,
      };
      await saveDraft(draft);
      if (currentDraftId !== draftId) setCurrentDraftId(draftId);
      if (refreshLibrary) await loadHomeLibrary();
      return draftId;
    },
    [
      clips,
      pipItems,
      audioTracks,
      texts,
      stickers,
      aspectRatio,
      activeFilter,
      isVideoMuted,
      totalDuration,
      currentTime,
      currentDraftId,
      getCachedBlob,
      loadHomeLibrary,
    ]
  );

  const handleOpenDraft = useCallback((draft: DraftProject, resumeTime = 0) => {
    clearMediaPools();
    const restoredClips: VideoClip[] = draft.clips.map(c => {
      const url = c.blob ? URL.createObjectURL(c.blob) : '';
      if (url && c.blob) blobCacheRef.current.set(url, c.blob);
      return {
        id: c.id,
        name: c.name,
        url,
        duration: c.duration,
        baseDuration: c.baseDuration ?? c.duration,
        speed: c.speed ?? 1,
        flipH: c.flipH ?? false,
        flipV: c.flipV ?? false,
        rotation: c.rotation ?? 0,
        effect: c.effect ?? 'none',
        adjustments: c.adjustments,
        cutoutMode: c.cutoutMode ?? 'none',
        cutoutColor: c.cutoutColor,
        cutoutTolerance: c.cutoutTolerance,
        transitionIn: c.transitionIn ?? 'none',
        transitionDuration: c.transitionDuration ?? 0.6,
        thumbnail: c.thumbnail,
        thumbnails: c.thumbnails,
        sourceStart: c.sourceStart,
        type: c.type,
        demoVariant: c.demoVariant,
      };
    });
    const restoredPips: PipOverlay[] = (draft.pipItems ?? []).map(p => {
      const url = p.blob ? URL.createObjectURL(p.blob) : '';
      if (url && p.blob) blobCacheRef.current.set(url, p.blob);
      return {
        id: p.id,
        name: p.name,
        mediaType: p.mediaType,
        url,
        duration: p.duration,
        startTime: p.startTime,
        endTime: p.endTime,
        sourceStart: p.sourceStart,
        speed: p.speed,
        xPercent: p.xPercent,
        yPercent: p.yPercent,
        scale: p.scale,
        rotation: p.rotation,
        opacity: p.opacity,
        flipH: p.flipH,
        cutoutMode: p.cutoutMode ?? 'none',
        cutoutColor: p.cutoutColor,
        cutoutTolerance: p.cutoutTolerance,
      };
    });
    const restoredAudio: AudioTrackItem[] = draft.audioTracks.map(a => {
      const url = a.blob ? URL.createObjectURL(a.blob) : '';
      if (url && a.blob) blobCacheRef.current.set(url, a.blob);
      return {
        id: a.id,
        name: a.name,
        url,
        startTime: a.startTime,
        duration: a.duration,
        sourceStart: a.sourceStart,
        volume: a.volume,
        muted: a.muted,
        fadeIn: a.fadeIn,
        fadeOut: a.fadeOut,
        lane: a.lane ?? 0,
        type: a.type,
        waveformData: a.waveformData,
      };
    });
    setClips(restoredClips);
    setPipItems(restoredPips);
    setAudioTracks(restoredAudio);
    setTexts(draft.texts);
    setStickers(draft.stickers);
    setAspectRatio(draft.aspectRatio);
    setActiveFilter(draft.activeFilter);
    setIsVideoMuted(draft.isVideoMuted);
    setPast([]);
    setFuture([]);
    setSelectedClipId(restoredClips[0]?.id || null);
    setSelectedTextId(null);
    setSelectedAudioId(null);
    setSelectedPipId(null);
    setActiveAudioPanel(null);
    setActivePipPanel(null);
    const maxDur = Math.max(1, restoredClips.reduce((acc, c) => acc + c.duration, 0));
    setCurrentTime(Math.min(maxDur, Math.max(0, resumeTime)));
    setCurrentDraftId(draft.id);
    setScreen('editor');
  }, []);

  // On mount: load library and auto-resume previous editor session without confirmation if Auto-Save is enabled
  useEffect(() => {
    let mounted = true;
    const init = async () => {
      const [d, v] = await Promise.all([listDrafts(), listSavedVideos()]);
      if (!mounted) return;
      setDrafts(d);
      setSavedVideos(v);

      let autoPref = true;
      let sessionData: { active?: boolean; draftId?: string; currentTime?: number } | null = null;
      try {
        autoPref = localStorage.getItem(AUTO_SAVE_PREF_KEY) !== 'false';
        const raw = localStorage.getItem(ACTIVE_SESSION_KEY);
        if (raw) sessionData = JSON.parse(raw);
      } catch {
        sessionData = null;
      }

      if (autoPref && sessionData?.active && sessionData.draftId) {
        const draft = (await getDraftById(sessionData.draftId)) || d[0] || null;
        if (mounted && draft && draft.clips.length > 0) {
          handleOpenDraft(draft, sessionData.currentTime ?? draft.currentTime ?? 0);
        }
      }
    };
    init();
    return () => {
      mounted = false;
    };
  }, [handleOpenDraft]);

  // Continuous background Auto-Save while editing (no confirmation dialogs)
  useEffect(() => {
    if (screen !== 'editor' || !autoSaveEnabled || clips.length === 0) return;
    const draftId = currentDraftId || 'draft-' + Date.now();
    if (!currentDraftId) setCurrentDraftId(draftId);
    writeActiveSession(true, draftId, currentTime);

    const timer = setTimeout(() => {
      saveCurrentProjectAsDraft(false);
    }, 500);
    return () => clearTimeout(timer);
  }, [
    screen,
    autoSaveEnabled,
    clips,
    audioTracks,
    texts,
    stickers,
    aspectRatio,
    activeFilter,
    isVideoMuted,
    currentDraftId,
    currentTime,
    writeActiveSession,
    saveCurrentProjectAsDraft,
  ]);

  // Flush immediately if app/tab closes or backgrounds (without blocking with confirmation)
  const latestFlushRef = useRef({
    screen,
    autoSaveEnabled,
    hasClips: clips.length > 0,
    draftId: currentDraftId,
    currentTime,
    saveFn: saveCurrentProjectAsDraft,
  });
  useEffect(() => {
    latestFlushRef.current = {
      screen,
      autoSaveEnabled,
      hasClips: clips.length > 0,
      draftId: currentDraftId,
      currentTime,
      saveFn: saveCurrentProjectAsDraft,
    };
  }, [screen, autoSaveEnabled, clips.length, currentDraftId, currentTime, saveCurrentProjectAsDraft]);

  useEffect(() => {
    const flushSession = () => {
      const cur = latestFlushRef.current;
      if (cur.screen === 'editor' && cur.autoSaveEnabled && cur.hasClips) {
        const draftId = cur.draftId || 'draft-' + Date.now();
        writeActiveSession(true, draftId, cur.currentTime);
        cur.saveFn(false);
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushSession();
    };
    window.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', flushSession);
    window.addEventListener('beforeunload', flushSession);
    return () => {
      window.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', flushSession);
      window.removeEventListener('beforeunload', flushSession);
    };
  }, [writeActiveSession]);

  const handleDeleteDraft = async (id: string) => {
    await deleteDraft(id);
    if (currentDraftId === id) setCurrentDraftId(null);
    try {
      const raw = localStorage.getItem(ACTIVE_SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.draftId === id) writeActiveSession(false, '', 0);
      }
    } catch {
      // ignore
    }
    await loadHomeLibrary();
  };

  const handleDeleteSavedVideo = async (id: string) => {
    await deleteSavedVideo(id);
    if (previewVideo?.record.id === id) {
      URL.revokeObjectURL(previewVideo.url);
      setPreviewVideo(null);
    }
    await loadHomeLibrary();
  };

  // Load real video files from device & extract filmstrip thumbnails reliably
  const processUploadedVideos = async (fileList: FileList | null, replaceProject = false) => {
    if (!fileList || fileList.length === 0) return;
    if (!replaceProject && clips.length > 0) pushHistory();

    const files = Array.from(fileList);
    const loadedClips: VideoClip[] = [];

    for (const file of files) {
      const url = URL.createObjectURL(file);
      const clipData = await new Promise<VideoClip>((resolve) => {
        const v = document.createElement('video');
        v.preload = 'auto';
        v.muted = true;
        v.playsInline = true;
        v.crossOrigin = 'anonymous';
        v.src = url;

        let settled = false;
        const finishWith = (dur: number, frames: string[]) => {
          if (settled) return;
          settled = true;
          const fallbackThumb = createDemoThumbnail(file.name.slice(0, 14), '#2a1f3d', '#0B0A0F');
          const list = frames.length > 0 ? frames : [fallbackThumb];
          resolve({
            id: 'clip-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
            name: file.name,
            url,
            duration: dur,
            thumbnail: list[0],
            thumbnails: list,
            type: 'video',
          });
        };

        const captureCurrentFrame = (): string | null => {
          if (v.videoWidth <= 0 || v.videoHeight <= 0) return null;
          const thumbCanvas = document.createElement('canvas');
          thumbCanvas.width = 160;
          thumbCanvas.height = 96;
          const tCtx = thumbCanvas.getContext('2d');
          if (!tCtx) return null;
          tCtx.fillStyle = '#121018';
          tCtx.fillRect(0, 0, 160, 96);
          const scale = Math.max(160 / v.videoWidth, 96 / v.videoHeight);
          const dw = v.videoWidth * scale;
          const dh = v.videoHeight * scale;
          tCtx.drawImage(v, (160 - dw) / 2, (96 - dh) / 2, dw, dh);
          return thumbCanvas.toDataURL('image/jpeg', 0.75);
        };

        v.onloadeddata = async () => {
          const dur = isFinite(v.duration) && v.duration > 0 ? Math.max(1, Number(v.duration.toFixed(1))) : 6;
          const frames: string[] = [];
          const samplePoints = [0.1, 0.35, 0.65, 0.85].map(r => Math.min(dur - 0.1, Math.max(0.05, dur * r)));

          for (const t of samplePoints) {
            try {
              await new Promise<void>(res => {
                const onSeeked = () => {
                  v.removeEventListener('seeked', onSeeked);
                  setTimeout(() => {
                    const frame = captureCurrentFrame();
                    if (frame) frames.push(frame);
                    res();
                  }, 60);
                };
                v.addEventListener('seeked', onSeeked);
                v.currentTime = t;
                setTimeout(() => {
                  v.removeEventListener('seeked', onSeeked);
                  res();
                }, 700);
              });
            } catch {
              // ignore individual frame failure
            }
          }

          if (frames.length === 0) {
            const f = captureCurrentFrame();
            if (f) frames.push(f);
          }

          finishWith(dur, frames);
        };

        v.onerror = () => finishWith(6, []);
        setTimeout(() => {
          const dur = isFinite(v.duration) && v.duration > 0 ? Math.max(1, Number(v.duration.toFixed(1))) : 6;
          const f = captureCurrentFrame();
          finishWith(dur, f ? [f] : []);
        }, 4000);
      });

      loadedClips.push(clipData);
    }

    const clipsWithTransitions = loadedClips.map((c, i) => ({
      ...c,
      transitionIn: (i > 0 || (!replaceProject && clips.length > 0)) ? appSettings.defaultTransition : ('none' as VideoTransitionType),
      transitionDuration: appSettings.defaultTransitionDuration,
    }));

    if (replaceProject) {
      clearMediaPools();
      setClips(clipsWithTransitions);
      setPipItems([]);
      setAudioTracks([]);
      setTexts([]);
      setStickers([]);
      setAspectRatio(appSettings.defaultAspectRatio);
      setNewTextDuration(appSettings.defaultTextDuration);
      setPast([]);
      setFuture([]);
      setCurrentTime(0);
      setSelectedTextId(null);
      setSelectedAudioId(null);
      setSelectedPipId(null);
      setActiveTool(null);
      setCurrentDraftId('draft-' + Date.now());
    } else {
      setClips(prev => [...prev, ...clipsWithTransitions]);
    }
    if (clipsWithTransitions[0]) setSelectedClipId(clipsWithTransitions[0].id);
    setScreen('editor');
  };

  // Load Demo Project
  const handleStartDemo = () => {
    const demo1Thumbs = [
      createDemoThumbnail('Intro 1', '#2e1065', '#4c1d95'),
      createDemoThumbnail('Intro 2', '#4c1d95', '#701a75'),
      createDemoThumbnail('Intro 3', '#701a75', '#1e1b4b'),
    ];
    const demo2Thumbs = [
      createDemoThumbnail('RidiaLArt 1', '#78350f', '#451a03'),
      createDemoThumbnail('RidiaLArt 2', '#9a3412', '#78350f'),
      createDemoThumbnail('RidiaLArt 3', '#b45309', '#451a03'),
    ];
    const demo3Thumbs = [
      createDemoThumbnail('Finale 1', '#164e63', '#083344'),
      createDemoThumbnail('Finale 2', '#0e7490', '#164e63'),
      createDemoThumbnail('Finale 3', '#155e75', '#0f172a'),
    ];

    const demoClips: VideoClip[] = [
      {
        id: 'demo-1',
        name: 'Intro Studio',
        url: '',
        duration: 5,
        thumbnail: demo1Thumbs[0],
        thumbnails: demo1Thumbs,
        type: 'demo',
        demoVariant: 0,
      },
      {
        id: 'demo-2',
        name: 'RidiaLArt Flow',
        url: '',
        duration: 5,
        transitionIn: appSettings.defaultTransition,
        transitionDuration: appSettings.defaultTransitionDuration,
        thumbnail: demo2Thumbs[0],
        thumbnails: demo2Thumbs,
        type: 'demo',
        demoVariant: 1,
      },
      {
        id: 'demo-3',
        name: 'Finale VoxArt',
        url: '',
        duration: 5,
        transitionIn: appSettings.defaultTransition,
        transitionDuration: appSettings.defaultTransitionDuration,
        thumbnail: demo3Thumbs[0],
        thumbnails: demo3Thumbs,
        type: 'demo',
        demoVariant: 2,
      },
    ];

    const demoAudio: AudioTrackItem = {
      id: 'demo-audio-1',
      name: 'Voix Off & Ambiance Studio',
      url: createDemoAudioBlobUrl(15),
      startTime: 0,
      duration: 15,
      volume: appSettings.defaultAudioVolume,
      muted: false,
      type: 'music',
      waveformData: Array.from({ length: 48 }, () => Math.floor(Math.random() * 75) + 20),
    };

    setClips(demoClips);
    setAudioTracks([demoAudio]);
    setAspectRatio(appSettings.defaultAspectRatio);
    setNewTextDuration(appSettings.defaultTextDuration);
    setTexts([
      { id: 'demo-txt', text: 'Studio RidiaLArt-Vision', color: '#D4AF37', size: 32, xPercent: 50, yPercent: 82, bgStyle: 'dark', startTime: 0, endTime: 6 },
    ]);
    setStickers([
      { id: 'demo-stk', content: '✨', xPercent: 80, yPercent: 20, size: 48, startTime: 2, endTime: 10 },
    ]);
    setSelectedClipId(demoClips[0].id);
    setSelectedTextId(null);
    setCurrentDraftId('draft-demo-' + Date.now());
    setCurrentTime(0);
    setScreen('editor');
  };

  // Sync hidden video & audio DOM elements and attach seeked/loadeddata listeners
  useEffect(() => {
    const pool = mediaPoolContainerRef.current;
    const clipIds = new Set(clips.map(c => c.id));
    Object.entries(videoRefs.current).forEach(([id, v]) => {
      if (!clipIds.has(id)) {
        try {
          v.pause();
          v.remove();
        } catch {
          // ignore
        }
        delete videoRefs.current[id];
      }
    });
    Object.keys(mainImageRefs.current).forEach(id => {
      if (!clipIds.has(id)) delete mainImageRefs.current[id];
    });

    clips.forEach(clip => {
      if (clip.type === 'video' && clip.url) {
        let v = videoRefs.current[clip.id];
        if (!v) {
          v = document.createElement('video');
          v.src = clip.url;
          v.playsInline = true;
          v.preload = 'auto';
          v.addEventListener('loadeddata', () => setRenderTick(t => t + 1));
          v.addEventListener('seeked', () => setRenderTick(t => t + 1));
          v.load();
          videoRefs.current[clip.id] = v;
        }
        if (pool && v.parentElement !== pool) {
          pool.appendChild(v);
        }
      } else if (clip.type === 'image' && clip.url && !mainImageRefs.current[clip.id]) {
        const img = new Image();
        img.src = clip.url;
        img.onload = () => setRenderTick(t => t + 1);
        mainImageRefs.current[clip.id] = img;
      }
    });

    const trackIds = new Set(audioTracks.map(t => t.id));
    Object.entries(audioRefs.current).forEach(([id, a]) => {
      if (!trackIds.has(id)) {
        try {
          a.pause();
          a.remove();
        } catch {
          // ignore
        }
        delete audioRefs.current[id];
      }
    });

    audioTracks.forEach(track => {
      const existing = audioRefs.current[track.id];
      if (track.url && (!existing || existing.dataset.trackUrl !== track.url)) {
        if (existing) {
          existing.pause();
          existing.remove();
        }
        const a = document.createElement('audio');
        a.src = track.url;
        a.dataset.trackUrl = track.url;
        a.preload = 'auto';
        a.volume = track.volume;
        a.load();
        audioRefs.current[track.id] = a;
        if (pool) pool.appendChild(a);
      } else if (existing && pool && existing.parentElement !== pool) {
        pool.appendChild(existing);
      }
    });

    const pipIds = new Set(pipItems.map(p => p.id));
    Object.entries(pipVideoRefs.current).forEach(([id, pv]) => {
      if (!pipIds.has(id)) {
        try {
          pv.pause();
          pv.remove();
        } catch {
          // ignore
        }
        delete pipVideoRefs.current[id];
      }
    });

    pipItems.forEach(pip => {
      if (!pip.url) return;
      if (pip.mediaType === 'video') {
        const existing = pipVideoRefs.current[pip.id];
        if (!existing || existing.dataset.pipUrl !== pip.url) {
          if (existing) {
            existing.pause();
            existing.remove();
          }
          const v = document.createElement('video');
          v.src = pip.url;
          v.dataset.pipUrl = pip.url;
          v.playsInline = true;
          v.preload = 'auto';
          v.muted = true;
          v.addEventListener('loadeddata', () => setRenderTick(t => t + 1));
          v.addEventListener('seeked', () => setRenderTick(t => t + 1));
          v.load();
          pipVideoRefs.current[pip.id] = v;
          if (pool) pool.appendChild(v);
        } else if (pool && existing.parentElement !== pool) {
          pool.appendChild(existing);
        }
      } else {
        const existingImg = pipImageRefs.current[pip.id];
        if (!existingImg || existingImg.dataset.pipUrl !== pip.url) {
          const img = new Image();
          img.src = pip.url;
          img.dataset.pipUrl = pip.url;
          img.onload = () => setRenderTick(t => t + 1);
          pipImageRefs.current[pip.id] = img;
        }
      }
    });
  }, [clips, audioTracks, pipItems, screen]);

  // Helper: get active clip and local clip time from global currentTime
  const getActiveClipInfo = useCallback((time: number) => {
    let acc = 0;
    for (let i = 0; i < clips.length; i++) {
      const clip = clips[i];
      if (time >= acc && time < acc + clip.duration) {
        return { clip, index: i, clipTime: time - acc, clipStart: acc };
      }
      acc += clip.duration;
    }
    const last = clips[clips.length - 1];
    return last
      ? { clip: last, index: clips.length - 1, clipTime: last.duration, clipStart: Math.max(0, acc - last.duration) }
      : null;
  }, [clips]);

  // Synchronize <video>, PIP <video>, and <audio> playback state
  useEffect(() => {
    const activeInfo = getActiveClipInfo(currentTime);

    const prevClipForTrans =
      activeInfo && activeInfo.index > 0 && (activeInfo.clip.transitionIn ?? 'none') !== 'none'
        ? clips[activeInfo.index - 1]
        : null;
    const needPrevHold = Boolean(
      prevClipForTrans &&
      activeInfo &&
      activeInfo.clipTime < (activeInfo.clip.transitionDuration ?? 0.6) + 0.5
    );

    Object.entries(videoRefs.current).forEach(([id, v]) => {
      const isCurrent = activeInfo?.clip.id === id;
      if (isCurrent && activeInfo) {
        const speed = activeInfo.clip.speed ?? 1;
        if (v.playbackRate !== speed) v.playbackRate = speed;
        const sourceTime = (activeInfo.clip.sourceStart || 0) + activeInfo.clipTime * speed;
        const clampedTarget = v.duration && isFinite(v.duration)
          ? Math.min(sourceTime, Math.max(0, v.duration - 0.05))
          : sourceTime;

        if (isPlaying) {
          v.muted = isVideoMuted;
          v.volume = isVideoMuted ? 0 : 1;
          const existingGain = mediaGainMapRef.current.get(v);
          if (existingGain) existingGain.gain.value = isVideoMuted ? 0 : 1;
          if (Math.abs(v.currentTime - clampedTarget) > 0.35) {
            v.currentTime = clampedTarget;
          }
          if (v.paused) {
            v.play().catch(() => {});
          }
        } else {
          if (!v.paused) v.pause();
          if (Math.abs(v.currentTime - clampedTarget) > 0.04) {
            v.currentTime = clampedTarget;
          }
        }
      } else if (needPrevHold && prevClipForTrans && prevClipForTrans.id === id) {
        if (!v.paused) v.pause();
        const prevSpd = prevClipForTrans.speed ?? 1;
        const rawEnd = (prevClipForTrans.sourceStart || 0) + Math.max(0, prevClipForTrans.duration - 0.04) * prevSpd;
        const clampedEnd = v.duration && isFinite(v.duration) ? Math.min(rawEnd, Math.max(0, v.duration - 0.05)) : rawEnd;
        if (Math.abs(v.currentTime - clampedEnd) > 0.12) {
          v.currentTime = clampedEnd;
        }
      } else {
        if (!v.paused) v.pause();
      }
    });

    pipItems.forEach(pip => {
      if (pip.mediaType !== 'video') return;
      const pv = pipVideoRefs.current[pip.id];
      if (!pv) return;
      const inRange = currentTime >= pip.startTime && currentTime <= pip.endTime;
      if (inRange) {
        const spd = pip.speed ?? 1;
        if (pv.playbackRate !== spd) pv.playbackRate = spd;
        const localT = (pip.sourceStart || 0) + Math.max(0, currentTime - pip.startTime) * spd;
        const target = pv.duration && isFinite(pv.duration) ? localT % Math.max(0.2, pv.duration) : localT;
        if (isPlaying) {
          pv.muted = true;
          if (Math.abs(pv.currentTime - target) > 0.35) pv.currentTime = target;
          if (pv.paused) pv.play().catch(() => {});
        } else {
          if (!pv.paused) pv.pause();
          if (Math.abs(pv.currentTime - target) > 0.04) pv.currentTime = target;
        }
      } else {
        if (!pv.paused) pv.pause();
      }
    });

    audioTracks.forEach(track => {
      const a = audioRefs.current[track.id];
      if (!a) return;

      const inRange = currentTime >= track.startTime && currentTime < track.startTime + track.duration;
      const localElapsed = Math.max(0, currentTime - track.startTime);
      const localRemaining = Math.max(0, track.startTime + track.duration - currentTime);
      let fadeMul = 1;
      const fadeInSec = track.fadeIn ?? 0;
      const fadeOutSec = track.fadeOut ?? 0;
      if (fadeInSec > 0 && localElapsed < fadeInSec) {
        fadeMul *= Math.max(0, Math.min(1, localElapsed / fadeInSec));
      }
      if (fadeOutSec > 0 && localRemaining < fadeOutSec) {
        fadeMul *= Math.max(0, Math.min(1, localRemaining / fadeOutSec));
      }

      const effectiveVol = track.muted || isVideoMuted ? 0 : Math.min(1, Math.max(0, track.volume * fadeMul));
      a.muted = effectiveVol === 0;
      a.volume = effectiveVol;
      const existingGain = mediaGainMapRef.current.get(a);
      if (existingGain) existingGain.gain.value = effectiveVol;

      if (isPlaying && inRange) {
        const rawLocalTime = (track.sourceStart || 0) + localElapsed;
        const localAudioTime = a.duration && isFinite(a.duration)
          ? Math.min(rawLocalTime, Math.max(0, a.duration - 0.05))
          : rawLocalTime;
        if (Math.abs(a.currentTime - localAudioTime) > 0.35) {
          a.currentTime = localAudioTime;
        }
        if (a.paused) {
          a.play().catch(() => {});
        }
      } else {
        if (!a.paused) a.pause();
      }
    });
  }, [isPlaying, currentTime, isVideoMuted, audioTracks, pipItems, getActiveClipInfo]);

  // Synchronous play/pause toggle inside user gesture so Android WebView unlocks native audio & video immediately
  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      Object.values(videoRefs.current).forEach(v => {
        if (!v.paused) v.pause();
      });
      Object.values(pipVideoRefs.current).forEach(pv => {
        if (!pv.paused) pv.pause();
      });
      Object.values(audioRefs.current).forEach(a => {
        if (!a.paused) a.pause();
      });
      setIsPlaying(false);
      return;
    }

    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }

    const activeInfo = getActiveClipInfo(currentTime);
    if (activeInfo) {
      const v = videoRefs.current[activeInfo.clip.id];
      if (v) {
        const speed = activeInfo.clip.speed ?? 1;
        if (v.playbackRate !== speed) v.playbackRate = speed;
        const sourceTime = (activeInfo.clip.sourceStart || 0) + activeInfo.clipTime * speed;
        const clampedTarget = v.duration && isFinite(v.duration)
          ? Math.min(sourceTime, Math.max(0, v.duration - 0.05))
          : sourceTime;
        if (Math.abs(v.currentTime - clampedTarget) > 0.35) {
          v.currentTime = clampedTarget;
        }
        v.muted = isVideoMuted;
        v.volume = isVideoMuted ? 0 : 1;
        const existingGain = mediaGainMapRef.current.get(v);
        if (existingGain) existingGain.gain.value = isVideoMuted ? 0 : 1;
        v.play().catch(() => {});
      }
    }

    audioTracks.forEach(track => {
      const a = audioRefs.current[track.id];
      if (!a) return;
      const inRange = currentTime >= track.startTime && currentTime < track.startTime + track.duration;
      if (!inRange) return;
      const effVol = track.muted || isVideoMuted ? 0 : Math.min(1, Math.max(0, track.volume));
      a.muted = effVol === 0;
      a.volume = effVol;
      const existingGain = mediaGainMapRef.current.get(a);
      if (existingGain) existingGain.gain.value = effVol;
      const localElapsed = Math.max(0, currentTime - track.startTime);
      const rawLocal = (track.sourceStart || 0) + localElapsed;
      const targetAudioTime = a.duration && isFinite(a.duration)
        ? Math.min(rawLocal, Math.max(0, a.duration - 0.05))
        : rawLocal;
      if (Math.abs(a.currentTime - targetAudioTime) > 0.35) {
        a.currentTime = targetAudioTime;
      }
      a.play().catch(() => {});
    });

    setIsPlaying(true);
  }, [isPlaying, currentTime, isVideoMuted, audioTracks, getActiveClipInfo]);

  // Timeline animation loop
  useEffect(() => {
    if (!isPlaying) return;
    let last = performance.now();
    let rafId: number;

    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setCurrentTime(prev => {
        const next = prev + dt;
        if (next >= totalDuration) {
          setIsPlaying(false);
          return 0;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, totalDuration]);

  // Measure timeline viewport width so 0s aligns accurately with center cursor
  useEffect(() => {
    if (screen !== 'editor') return;
    const el = timelineScrollRef.current;
    if (!el) return;
    const updateWidth = () => setTimelineViewportWidth(el.clientWidth || 360);
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, [screen]);

  // Keep track scroll position synced with currentTime during playback or external jumps
  useEffect(() => {
    const container = timelineScrollRef.current;
    if (!container || dragPanRef.current.active) return;
    const targetScroll = currentTime * PX_PER_SEC;
    if (Math.abs(container.scrollLeft - targetScroll) > 1.5) {
      isProgrammaticScrollRef.current = true;
      container.scrollLeft = targetScroll;
      lastScrollLeftRef.current = targetScroll;
      requestAnimationFrame(() => {
        isProgrammaticScrollRef.current = false;
      });
    }
  }, [currentTime, screen]);

  // Mouse drag-to-move video tracks horizontally (time) & vertically (all tracks) under fixed center cursor
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!dragPanRef.current.active) return;
      const container = timelineScrollRef.current;
      if (!container) return;
      const dx = e.clientX - dragPanRef.current.startX;
      const dy = e.clientY - dragPanRef.current.startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) dragPanRef.current.moved = true;
      container.scrollLeft = dragPanRef.current.startScroll - dx;
      container.scrollTop = dragPanRef.current.startScrollTop - dy;
      if (Math.abs(dx) > 0.5) {
        lastScrollLeftRef.current = container.scrollLeft;
        const t = Math.min(totalDuration, Math.max(0, Number((container.scrollLeft / PX_PER_SEC).toFixed(1))));
        setCurrentTime(t);
      }
    };

    const handleMouseUp = () => {
      dragPanRef.current.active = false;
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [totalDuration]);

  // Pointer drag to resize (start/end handles) or move text blocks directly on Piste Texte
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const drag = textDragRef.current;
      if (!drag || !drag.active) return;
      const dx = e.clientX - drag.startX;
      if (Math.abs(dx) > 3) {
        drag.moved = true;
        if (!drag.historyPushed) {
          drag.historyPushed = true;
          pushHistoryRef.current();
        }
      }
      const deltaSec = dx / PX_PER_SEC;

      setTexts(prev =>
        prev.map(t => {
          if (t.id !== drag.id) return t;
          if (drag.mode === 'start') {
            const newStart = Math.max(0, Math.min(drag.origEnd - 0.5, Number((drag.origStart + deltaSec).toFixed(1))));
            return { ...t, startTime: newStart };
          }
          if (drag.mode === 'end') {
            const newEnd = Math.min(totalDuration, Math.max(drag.origStart + 0.5, Number((drag.origEnd + deltaSec).toFixed(1))));
            return { ...t, endTime: newEnd };
          }
          const span = drag.origEnd - drag.origStart;
          const newStart = Math.max(0, Math.min(totalDuration - span, Number((drag.origStart + deltaSec).toFixed(1))));
          return {
            ...t,
            startTime: newStart,
            endTime: Number((newStart + span).toFixed(1)),
          };
        })
      );
    };

    const handlePointerUp = () => {
      if (textDragRef.current) {
        textDragRef.current.active = false;
        setTimeout(() => {
          textDragRef.current = null;
        }, 0);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [totalDuration]);

  // Audio block horizontal drag & long-press free 2D positioning (horizontal time + vertical track level)
  useEffect(() => {
    const compactAudioLanes = (tracks: AudioTrackItem[]): AudioTrackItem[] => {
      const usedLanes = Array.from(new Set(tracks.map(t => t.lane ?? 0))).sort((a, b) => a - b);
      const laneMap = new Map<number, number>();
      usedLanes.forEach((oldLane, idx) => laneMap.set(oldLane, idx));
      return tracks.map(t => ({ ...t, lane: laneMap.get(t.lane ?? 0) ?? 0 }));
    };

    const handleAudioPointerMove = (e: PointerEvent) => {
      const drag = audioDragRef.current;
      if (!drag) return;
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      const dist = Math.hypot(dx, dy);

      if (drag.mode === 'pending') {
        if (dist > 8) {
          if (drag.longPressTimer !== null) {
            window.clearTimeout(drag.longPressTimer);
            drag.longPressTimer = null;
          }
          if (!drag.wasSelectedOnDown) {
            // Unselected block: let timeline scroll naturally without moving the clip
            audioDragRef.current = null;
            return;
          }
          drag.mode = 'move';
          drag.moved = true;
        } else {
          return;
        }
      }

      const scrollEl = timelineScrollRef.current;
      const curScrollLeft = scrollEl ? scrollEl.scrollLeft : drag.startScrollLeft;
      const effectiveDx = dx + (curScrollLeft - drag.startScrollLeft);
      const deltaSec = effectiveDx / PX_PER_SEC;
      const maxStart = Math.max(0, totalDuration - Math.min(0.4, drag.duration));
      const newStart = Math.max(0, Math.min(maxStart, Number((drag.origStart + deltaSec).toFixed(1))));

      if (drag.mode === 'move') {
        drag.moved = true;
        if (!drag.historyPushed) {
          drag.historyPushed = true;
          pushHistoryRef.current();
        }
        setAudioTracks(prev => prev.map(t => (t.id === drag.id ? { ...t, startTime: newStart } : t)));
      } else if (drag.mode === 'longpress') {
        const container = audioTracksContainerRef.current;
        if (!container) return;

        // Auto-scroll timeline container smoothly when dragging near edges
        if (scrollEl) {
          const sRect = scrollEl.getBoundingClientRect();
          if (e.clientY > sRect.bottom - 24) {
            scrollEl.scrollTop += 6;
          } else if (e.clientY < sRect.top + 36) {
            scrollEl.scrollTop = Math.max(0, scrollEl.scrollTop - 6);
          }
          if (e.clientX > sRect.right - 28) {
            scrollEl.scrollLeft += 8;
          } else if (e.clientX < sRect.left + 28) {
            scrollEl.scrollLeft = Math.max(0, scrollEl.scrollLeft - 8);
          }
        }

        const rect = container.getBoundingClientRect();
        const relY = e.clientY - rect.top;
        const laneStride = 32; // h-7 (28px) + space-y-1 (4px)
        const targetLane = Math.max(0, Math.min(drag.maxLaneOnStart + 1, Math.floor(relY / laneStride)));

        if (dist > 3 || targetLane !== drag.origLane || Math.abs(newStart - drag.origStart) >= 0.1) {
          drag.moved = true;
        }
        if (!drag.historyPushed && (targetLane !== drag.origLane || Math.abs(newStart - drag.origStart) >= 0.1)) {
          drag.historyPushed = true;
          pushHistoryRef.current();
        }
        setLaneDragPreview({ id: drag.id, targetLane, startTime: newStart });
        setAudioTracks(prev =>
          prev.map(t => (t.id === drag.id ? { ...t, startTime: newStart, lane: targetLane } : t))
        );
      }
    };

    const handleAudioPointerUp = () => {
      const drag = audioDragRef.current;
      if (!drag) return;
      if (drag.longPressTimer !== null) {
        window.clearTimeout(drag.longPressTimer);
      }
      const wasLongPressMode = drag.mode === 'longpress';
      setLaneDragPreview(null);
      if (wasLongPressMode) {
        setAudioTracks(prev => compactAudioLanes(prev));
      }
      setTimeout(() => {
        audioDragRef.current = null;
      }, 0);
    };

    window.addEventListener('pointermove', handleAudioPointerMove);
    window.addEventListener('pointerup', handleAudioPointerUp);
    window.addEventListener('pointercancel', handleAudioPointerUp);
    return () => {
      window.removeEventListener('pointermove', handleAudioPointerMove);
      window.removeEventListener('pointerup', handleAudioPointerUp);
      window.removeEventListener('pointercancel', handleAudioPointerUp);
    };
  }, [totalDuration]);

  // Direct on-screen drag for moving, resizing, and rotating text on both main preview & text editor canvases
  useEffect(() => {
    const getCanvasCoords = (canvas: HTMLCanvasElement, clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      return {
        cx: ((clientX - rect.left) / Math.max(1, rect.width)) * canvas.width,
        cy: ((clientY - rect.top) / Math.max(1, rect.height)) * canvas.height,
      };
    };

    const normalizeAngle = (deg: number) => {
      let d = Math.round(deg);
      while (d > 180) d -= 360;
      while (d < -180) d += 360;
      for (const snap of [0, 90, -90, 180, -180]) {
        if (Math.abs(d - snap) <= 3) return snap === -180 ? 180 : snap;
      }
      return d;
    };

    const handleCanvasPointerMove = (e: PointerEvent) => {
      const drag = canvasTextDragRef.current;
      if (!drag) return;
      const canvas = drag.target === 'main' ? canvasRef.current : textEditorCanvasRef.current;
      if (!canvas) return;

      if (Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY) > 4) {
        drag.moved = true;
      }
      if (drag.mode === 'edit') return;

      if (drag.moved && drag.target === 'main' && !drag.historyPushed) {
        drag.historyPushed = true;
        pushHistoryRef.current();
      }

      const { cx, cy } = getCanvasCoords(canvas, e.clientX, e.clientY);

      const applyTransform = (txt: TextOverlay): TextOverlay => {
        if (drag.mode === 'move') {
          const dxPct = ((cx - drag.startCx) / canvas.width) * 100;
          const dyPct = ((cy - drag.startCy) / canvas.height) * 100;
          return {
            ...txt,
            xPercent: Math.round(Math.min(95, Math.max(5, drag.origXPercent + dxPct))),
            yPercent: Math.round(Math.min(95, Math.max(5, drag.origYPercent + dyPct))),
          };
        }
        if (drag.mode === 'resize') {
          const dist = Math.hypot(cx - drag.centerX, cy - drag.centerY);
          const ratio = dist / Math.max(14, drag.startDist);
          const nextSize = Math.round(Math.min(110, Math.max(14, drag.origSize * ratio)));
          return { ...txt, size: nextSize };
        }
        if (drag.mode === 'rotate') {
          const rawDeg = (Math.atan2(cy - drag.centerY, cx - drag.centerX) * 180) / Math.PI + 90;
          return { ...txt, rotation: normalizeAngle(rawDeg) };
        }
        return txt;
      };

      if (drag.target === 'main') {
        if (!drag.moved) return;
        setTexts(prev => prev.map(t => (t.id === drag.id ? applyTransform(t) : t)));
      } else {
        setEditingTextDraft(prev => (prev ? applyTransform(prev) : null));
      }
    };

    const handleCanvasPointerUp = () => {
      const drag = canvasTextDragRef.current;
      if (!drag) return;
      canvasTextDragRef.current = null;

      if (drag.target === 'main' && !drag.moved && (drag.mode === 'edit' || drag.wasAlreadySelected)) {
        const targetTxt = texts.find(t => t.id === drag.id);
        if (targetTxt) {
          setIsPlaying(false);
          setCurrentTime(targetTxt.startTime);
          setEditingTextDraft({ ...targetTxt });
        }
      }
    };

    window.addEventListener('pointermove', handleCanvasPointerMove);
    window.addEventListener('pointerup', handleCanvasPointerUp);
    window.addEventListener('pointercancel', handleCanvasPointerUp);
    return () => {
      window.removeEventListener('pointermove', handleCanvasPointerMove);
      window.removeEventListener('pointerup', handleCanvasPointerUp);
      window.removeEventListener('pointercancel', handleCanvasPointerUp);
    };
  }, [texts]);

  // Direct on-screen drag for moving, resizing, and rotating PIP overlays
  useEffect(() => {
    const getCanvasCoords = (canvas: HTMLCanvasElement, clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      return {
        cx: ((clientX - rect.left) / Math.max(1, rect.width)) * canvas.width,
        cy: ((clientY - rect.top) / Math.max(1, rect.height)) * canvas.height,
      };
    };
    const normalizeAngle = (deg: number) => {
      let d = Math.round(deg);
      while (d > 180) d -= 360;
      while (d < -180) d += 360;
      for (const snap of [0, 90, -90, 180, -180]) {
        if (Math.abs(d - snap) <= 3) return snap === -180 ? 180 : snap;
      }
      return d;
    };

    const handlePipPointerMove = (e: PointerEvent) => {
      const drag = canvasPipDragRef.current;
      const canvas = canvasRef.current;
      if (!drag || !canvas) return;
      if (Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY) > 4) {
        drag.moved = true;
      }
      if (!drag.moved) return;
      if (!drag.historyPushed) {
        drag.historyPushed = true;
        pushHistoryRef.current();
      }
      const { cx, cy } = getCanvasCoords(canvas, e.clientX, e.clientY);
      setPipItems(prev =>
        prev.map(p => {
          if (p.id !== drag.id) return p;
          if (drag.mode === 'move') {
            const dxPct = ((cx - drag.startCx) / canvas.width) * 100;
            const dyPct = ((cy - drag.startCy) / canvas.height) * 100;
            return {
              ...p,
              xPercent: Math.round(Math.min(95, Math.max(5, drag.origXPercent + dxPct))),
              yPercent: Math.round(Math.min(95, Math.max(5, drag.origYPercent + dyPct))),
            };
          }
          if (drag.mode === 'resize') {
            const dist = Math.hypot(cx - drag.centerX, cy - drag.centerY);
            const ratio = dist / Math.max(14, drag.startDist);
            return { ...p, scale: Number(Math.min(0.95, Math.max(0.14, drag.origScale * ratio)).toFixed(2)) };
          }
          const rawDeg = (Math.atan2(cy - drag.centerY, cx - drag.centerX) * 180) / Math.PI + 90;
          return { ...p, rotation: normalizeAngle(rawDeg) };
        })
      );
    };

    const handlePipPointerUp = () => {
      canvasPipDragRef.current = null;
    };

    window.addEventListener('pointermove', handlePipPointerMove);
    window.addEventListener('pointerup', handlePipPointerUp);
    window.addEventListener('pointercancel', handlePipPointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePipPointerMove);
      window.removeEventListener('pointerup', handlePipPointerUp);
      window.removeEventListener('pointercancel', handlePipPointerUp);
    };
  }, []);

  // Canvas dimensions based on Toile
  const getCanvasSize = (ratio: AspectRatioType) => {
    switch (ratio) {
      case '9:16': return { width: 720, height: 1280 };
      case '16:9': return { width: 1280, height: 720 };
      case '1:1': return { width: 900, height: 900 };
      case '4:5': return { width: 800, height: 1000 };
    }
  };

  const getFilterCSS = (filter: VideoFilterType, adj?: VideoAdjustments, effect?: VideoEffectType) => {
    const parts: string[] = [];
    switch (filter) {
      case 'goldVintage': parts.push('sepia(65%) hue-rotate(-18deg) saturate(145%) contrast(110%)'); break;
      case 'neonCyan': parts.push('hue-rotate(175deg) saturate(165%) brightness(108%)'); break;
      case 'cyberpunk': parts.push('contrast(155%) saturate(210%) hue-rotate(285deg)'); break;
      case 'noir': parts.push('grayscale(100%) contrast(135%)'); break;
      case 'highContrast': parts.push('contrast(175%) saturate(130%)'); break;
    }
    if (adj) {
      if (adj.brightness !== 0) parts.push(`brightness(${100 + adj.brightness}%)`);
      if (adj.contrast !== 0) parts.push(`contrast(${100 + adj.contrast}%)`);
      if (adj.saturation !== 0) parts.push(`saturate(${Math.max(0, 100 + adj.saturation)}%)`);
    }
    if (effect === 'blur') parts.push('blur(5px)');
    return parts.length > 0 ? parts.join(' ') : 'none';
  };

  const hexToRgb = (hex: string): [number, number, number] => {
    const clean = hex.replace('#', '');
    const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
    const n = parseInt(full, 16);
    if (isNaN(n)) return [0, 200, 70];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };

  const drawSourceWithCutout = (
    ctx: CanvasRenderingContext2D,
    source: CanvasImageSource,
    dx: number,
    dy: number,
    drawW: number,
    drawH: number,
    cutoutMode: VideoCutoutMode = 'none',
    cutoutColor = '#00FF00',
    cutoutTolerance = 45
  ) => {
    if (cutoutMode === 'circle' || cutoutMode === 'portrait' || cutoutMode === 'cinema') {
      ctx.save();
      ctx.beginPath();
      if (cutoutMode === 'circle') {
        const r = Math.min(drawW, drawH) / 2;
        ctx.arc(dx + drawW / 2, dy + drawH / 2, r, 0, Math.PI * 2);
      } else if (cutoutMode === 'portrait') {
        ctx.ellipse(dx + drawW / 2, dy + drawH / 2, drawW * 0.36, drawH * 0.46, 0, 0, Math.PI * 2);
      } else {
        const barH = drawH * 0.72;
        ctx.rect(dx, dy + (drawH - barH) / 2, drawW, barH);
      }
      ctx.clip();
      ctx.drawImage(source, dx, dy, drawW, drawH);
      ctx.restore();
      return;
    }

    if (cutoutMode === 'chroma' || cutoutMode === 'lumaDark' || cutoutMode === 'lumaLight') {
      if (!cutoutCanvasRef.current) {
        cutoutCanvasRef.current = document.createElement('canvas');
      }
      const off = cutoutCanvasRef.current;
      const procW = Math.max(64, Math.min(360, Math.round(drawW)));
      const procH = Math.max(64, Math.round(procW * (drawH / Math.max(1, drawW))));
      if (off.width !== procW || off.height !== procH) {
        off.width = procW;
        off.height = procH;
      }
      const octx = off.getContext('2d', { willReadFrequently: true });
      if (octx) {
        octx.clearRect(0, 0, procW, procH);
        octx.drawImage(source, 0, 0, procW, procH);
        const imgData = octx.getImageData(0, 0, procW, procH);
        const d = imgData.data;
        const [kr, kg, kb] = hexToRgb(cutoutColor);
        const tol = Math.max(10, cutoutTolerance);
        const feather = tol * 0.35;

        for (let i = 0; i < d.length; i += 4) {
          const r = d[i];
          const g = d[i + 1];
          const b = d[i + 2];
          if (cutoutMode === 'chroma') {
            const dist = Math.hypot(r - kr, g - kg, b - kb);
            if (dist < tol) {
              d[i + 3] = 0;
            } else if (dist < tol + feather) {
              d[i + 3] = Math.round(d[i + 3] * ((dist - tol) / feather));
            }
          } else if (cutoutMode === 'lumaDark') {
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            if (lum < tol) d[i + 3] = 0;
            else if (lum < tol + feather) d[i + 3] = Math.round(d[i + 3] * ((lum - tol) / feather));
          } else {
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            const inv = 255 - lum;
            if (inv < tol) d[i + 3] = 0;
            else if (inv < tol + feather) d[i + 3] = Math.round(d[i + 3] * ((inv - tol) / feather));
          }
        }
        octx.putImageData(imgData, 0, 0);
        ctx.drawImage(off, dx, dy, drawW, drawH);
        return;
      }
    }

    ctx.drawImage(source, dx, dy, drawW, drawH);
  };

  const applyClipPostEffects = (
    ctx: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    clip: VideoClip | undefined,
    t: number
  ) => {
    const w = canvas.width;
    const h = canvas.height;
    const adj = clip?.adjustments;
    const eff = clip?.effect ?? 'none';

    if (adj && adj.temperature !== 0) {
      ctx.save();
      ctx.fillStyle =
        adj.temperature > 0
          ? `rgba(255, 150, 50, ${Math.min(0.32, (adj.temperature / 50) * 0.25)})`
          : `rgba(55, 165, 255, ${Math.min(0.32, (Math.abs(adj.temperature) / 50) * 0.25)})`;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    const vigAmount = Math.max(adj?.vignette ?? 0, eff === 'vignette' ? 75 : 0);
    if (vigAmount > 0) {
      ctx.save();
      const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.72);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, `rgba(0,0,0,${Math.min(0.92, (vigAmount / 100) * 0.85)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    if (eff === 'glitch') {
      ctx.save();
      const phase = Math.sin(t * 28);
      for (let i = 0; i < 4; i++) {
        const sy = ((Math.abs(Math.sin(t * 17 + i * 2.1)) * 0.8) + 0.08) * h;
        const sh = 14 + (i % 2) * 18;
        const offset = Math.round(phase * (i % 2 === 0 ? 18 : -14));
        ctx.drawImage(canvas, 0, sy, w, sh, offset, sy, w, sh);
      }
      ctx.fillStyle = 'rgba(0, 240, 255, 0.08)';
      ctx.fillRect(0, Math.abs(Math.sin(t * 12)) * h * 0.7, w, 6);
      ctx.restore();
    } else if (eff === 'vhs') {
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
      for (let y = 0; y < h; y += 6) {
        ctx.fillRect(0, y, w, 2);
      }
      ctx.fillStyle = 'rgba(212, 175, 55, 0.06)';
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  };

  const getPipBoxOnCanvas = (canvas: HTMLCanvasElement, pip: PipOverlay) => {
    const boxW = Math.round(canvas.width * pip.scale);
    let aspect = 9 / 16;
    if (pip.mediaType === 'video') {
      const pv = pipVideoRefs.current[pip.id];
      if (pv && pv.videoWidth > 0 && pv.videoHeight > 0) {
        aspect = pv.videoHeight / pv.videoWidth;
      }
    } else {
      const img = pipImageRefs.current[pip.id];
      if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
        aspect = img.naturalHeight / img.naturalWidth;
      }
    }
    const boxH = Math.round(boxW * aspect);
    const cx = (pip.xPercent / 100) * canvas.width;
    const cy = (pip.yPercent / 100) * canvas.height;
    return { cx, cy, boxW, boxH };
  };

  const hitTestPipOnCanvas = (canvas: HTMLCanvasElement, clientX: number, clientY: number) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    const px = (clientX - rect.left) * scaleX;
    const py = (clientY - rect.top) * scaleY;
    const handleRadius = Math.max(24, 28 * Math.max(scaleX, scaleY));
    const visible = pipItems.filter(p => currentTime >= p.startTime && currentTime <= p.endTime);

    const ordered = [...visible].sort((a, b) => {
      if (a.id === selectedPipId) return 1;
      if (b.id === selectedPipId) return -1;
      return 0;
    });

    for (let i = ordered.length - 1; i >= 0; i--) {
      const pip = ordered[i];
      const { cx, cy, boxW, boxH } = getPipBoxOnCanvas(canvas, pip);
      const rad = (pip.rotation * Math.PI) / 180;
      const dx = px - cx;
      const dy = py - cy;
      const lx = dx * Math.cos(-rad) - dy * Math.sin(-rad);
      const ly = dx * Math.sin(-rad) + dy * Math.cos(-rad);
      const halfW = boxW / 2;
      const halfH = boxH / 2;

      if (pip.id === selectedPipId) {
        if (Math.hypot(lx - 0, ly - (-halfH - 30)) <= handleRadius) {
          return { pip, mode: 'rotate' as const, cx: px, cy: py, centerX: cx, centerY: cy };
        }
        if (Math.hypot(lx - halfW, ly - halfH) <= handleRadius) {
          return { pip, mode: 'resize' as const, cx: px, cy: py, centerX: cx, centerY: cy };
        }
      }
      if (Math.abs(lx) <= halfW + 8 && Math.abs(ly) <= halfH + 8) {
        return { pip, mode: 'move' as const, cx: px, cy: py, centerX: cx, centerY: cy };
      }
    }
    return null;
  };

  // Continuous Canvas Render Loop
  useEffect(() => {
    if (screen !== 'editor') return;
    let rafId: number;

    const renderFrame = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const activeInfo = getActiveClipInfo(currentTime);
          const curClip = activeInfo?.clip;
          ctx.fillStyle = '#0B0A0F';
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          const drawSingleClipFrame = (
            targetClip: VideoClip,
            localClipTime: number,
            offsetX = 0,
            offsetY = 0,
            extraScale = 1,
            alpha = 1
          ) => {
            if (alpha <= 0.005) return;
            ctx.save();
            ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
            if (offsetX !== 0 || offsetY !== 0) {
              ctx.translate(offsetX, offsetY);
            }
            ctx.filter = getFilterCSS(activeFilter, targetClip.adjustments, targetClip.effect);

            const drawTransformed = (
              drawFn: (dx: number, dy: number, dw: number, dh: number) => void,
              srcW: number,
              srcH: number
            ) => {
              const rotDeg = targetClip.rotation ?? 0;
              const rotRad = (rotDeg * Math.PI) / 180;
              const swapDims = Math.abs(rotDeg % 180) === 90;
              const effW = swapDims ? srcH : srcW;
              const effH = swapDims ? srcW : srcH;
              const baseScale = Math.min(canvas.width / effW, canvas.height / effH) * extraScale;
              const effEff = targetClip.effect ?? 'none';
              const zoomMul = effEff === 'zoomPulse' ? 1 + Math.abs(Math.sin(currentTime * 3.5)) * 0.12 : 1;
              const shakeX = effEff === 'shake' ? Math.sin(currentTime * 32) * 10 : 0;
              const shakeY = effEff === 'shake' ? Math.cos(currentTime * 27) * 8 : 0;
              const drawW = srcW * baseScale * zoomMul;
              const drawH = srcH * baseScale * zoomMul;

              ctx.save();
              ctx.translate(canvas.width / 2 + shakeX, canvas.height / 2 + shakeY);
              ctx.rotate(rotRad);
              ctx.scale(targetClip.flipH ? -1 : 1, targetClip.flipV ? -1 : 1);
              drawFn(-drawW / 2, -drawH / 2, drawW, drawH);
              ctx.restore();
            };

            const v = videoRefs.current[targetClip.id];
            if (targetClip.type === 'video' && v) {
              if (v.readyState >= 2 && v.videoWidth > 0) {
                drawTransformed(
                  (dx, dy, dw, dh) =>
                    drawSourceWithCutout(
                      ctx,
                      v,
                      dx,
                      dy,
                      dw,
                      dh,
                      targetClip.cutoutMode ?? 'none',
                      targetClip.cutoutColor ?? '#00FF00',
                      targetClip.cutoutTolerance ?? 45
                    ),
                  v.videoWidth,
                  v.videoHeight
                );
              }
            } else if (targetClip.type === 'image') {
              const img = mainImageRefs.current[targetClip.id];
              if (img && img.complete && img.naturalWidth > 0) {
                drawTransformed(
                  (dx, dy, dw, dh) =>
                    drawSourceWithCutout(
                      ctx,
                      img,
                      dx,
                      dy,
                      dw,
                      dh,
                      targetClip.cutoutMode ?? 'none',
                      targetClip.cutoutColor ?? '#00FF00',
                      targetClip.cutoutTolerance ?? 45
                    ),
                  img.naturalWidth,
                  img.naturalHeight
                );
              }
            } else if (targetClip.type !== 'blank') {
              drawTransformed(
                (dx, dy, dw, dh) => {
                  ctx.save();
                  ctx.translate(dx, dy);
                  drawDemoFrame(ctx, dw, dh, targetClip, localClipTime);
                  ctx.restore();
                },
                canvas.width,
                canvas.height
              );
            }

            ctx.filter = 'none';
            applyClipPostEffects(ctx, canvas, targetClip, currentTime);
            ctx.restore();
          };

          if (activeInfo && curClip) {
            const prevClip = activeInfo.index > 0 ? clips[activeInfo.index - 1] : null;
            const transType: VideoTransitionType = curClip.transitionIn ?? 'none';
            const effTransDur = prevClip
              ? Math.min(curClip.transitionDuration ?? 0.6, prevClip.duration * 0.45, curClip.duration * 0.45)
              : 0;

            if (prevClip && transType !== 'none' && effTransDur > 0.05 && activeInfo.clipTime < effTransDur) {
              const p = Math.max(0, Math.min(1, activeInfo.clipTime / effTransDur));
              const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
              const prevEndT = Math.max(0, prevClip.duration - 0.04);

              if (transType === 'fade') {
                drawSingleClipFrame(prevClip, prevEndT, 0, 0, 1, 1);
                drawSingleClipFrame(curClip, activeInfo.clipTime, 0, 0, 1, eased);
              } else if (transType === 'blackFade') {
                if (p < 0.5) {
                  drawSingleClipFrame(prevClip, prevEndT, 0, 0, 1, 1 - p * 2);
                } else {
                  drawSingleClipFrame(curClip, activeInfo.clipTime, 0, 0, 1, (p - 0.5) * 2);
                }
              } else if (transType === 'slideLeft') {
                drawSingleClipFrame(prevClip, prevEndT, -eased * canvas.width, 0, 1, 1);
                drawSingleClipFrame(curClip, activeInfo.clipTime, (1 - eased) * canvas.width, 0, 1, 1);
              } else if (transType === 'slideRight') {
                drawSingleClipFrame(prevClip, prevEndT, eased * canvas.width, 0, 1, 1);
                drawSingleClipFrame(curClip, activeInfo.clipTime, -(1 - eased) * canvas.width, 0, 1, 1);
              } else if (transType === 'slideUp') {
                drawSingleClipFrame(prevClip, prevEndT, 0, -eased * canvas.height, 1, 1);
                drawSingleClipFrame(curClip, activeInfo.clipTime, 0, (1 - eased) * canvas.height, 1, 1);
              } else if (transType === 'zoomIn') {
                drawSingleClipFrame(prevClip, prevEndT, 0, 0, 1 - eased * 0.08, 1 - eased);
                drawSingleClipFrame(curClip, activeInfo.clipTime, 0, 0, 1 + (1 - eased) * 0.28, eased);
              } else if (transType === 'wipeLeft') {
                drawSingleClipFrame(prevClip, prevEndT, 0, 0, 1, 1);
                ctx.save();
                ctx.beginPath();
                ctx.rect(0, 0, canvas.width * eased, canvas.height);
                ctx.clip();
                drawSingleClipFrame(curClip, activeInfo.clipTime, 0, 0, 1, 1);
                ctx.restore();
              } else if (transType === 'flash') {
                if (p < 0.5) {
                  drawSingleClipFrame(prevClip, prevEndT, 0, 0, 1, 1);
                } else {
                  drawSingleClipFrame(curClip, activeInfo.clipTime, 0, 0, 1, 1);
                }
                const flashAlpha = Math.max(0, 1 - Math.abs(p - 0.5) * 2.1) * 0.92;
                ctx.save();
                ctx.globalAlpha = flashAlpha;
                ctx.fillStyle = '#FFFFFF';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.restore();
              }
            } else {
              drawSingleClipFrame(curClip, activeInfo.clipTime, 0, 0, 1, 1);
            }
          }

          ctx.filter = 'none';
          ctx.globalAlpha = 1;

          // Draw Picture-in-Picture (PIP) layers visible at currentTime
          pipItems.forEach(pip => {
            if (currentTime < pip.startTime || currentTime > pip.endTime) return;
            const source: CanvasImageSource | null =
              pip.mediaType === 'video' ? pipVideoRefs.current[pip.id] ?? null : pipImageRefs.current[pip.id] ?? null;
            if (pip.mediaType === 'video') {
              const pv = source as HTMLVideoElement | null;
              if (!pv || pv.readyState < 2 || pv.videoWidth === 0) return;
            } else {
              const img = source as HTMLImageElement | null;
              if (!img || !img.complete || img.naturalWidth === 0) return;
            }
            if (!source) return;

            const { cx, cy, boxW, boxH } = getPipBoxOnCanvas(canvas, pip);
            ctx.save();
            ctx.globalAlpha = pip.opacity;
            ctx.translate(cx, cy);
            ctx.rotate((pip.rotation * Math.PI) / 180);
            ctx.scale(pip.flipH ? -1 : 1, 1);
            drawSourceWithCutout(
              ctx,
              source,
              -boxW / 2,
              -boxH / 2,
              boxW,
              boxH,
              pip.cutoutMode ?? 'none',
              pip.cutoutColor ?? '#00FF00',
              pip.cutoutTolerance ?? 45
            );
            ctx.restore();

            if (!isExporting && selectedPipId === pip.id) {
              ctx.save();
              ctx.translate(cx, cy);
              ctx.rotate((pip.rotation * Math.PI) / 180);
              const hw = boxW / 2;
              const hh = boxH / 2;
              ctx.strokeStyle = '#00F0FF';
              ctx.setLineDash([6, 4]);
              ctx.lineWidth = 2.5;
              ctx.strokeRect(-hw, -hh, boxW, boxH);
              ctx.setLineDash([]);

              ctx.beginPath();
              ctx.moveTo(0, -hh);
              ctx.lineTo(0, -hh - 20);
              ctx.strokeStyle = '#00F0FF';
              ctx.lineWidth = 2;
              ctx.stroke();

              ctx.beginPath();
              ctx.arc(0, -hh - 30, 12, 0, Math.PI * 2);
              ctx.fillStyle = '#00F0FF';
              ctx.fill();
              ctx.fillStyle = '#0B0A0F';
              ctx.font = 'bold 14px sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText('↻', 0, -hh - 29);

              ctx.beginPath();
              ctx.arc(hw, hh, 12, 0, Math.PI * 2);
              ctx.fillStyle = '#FFFFFF';
              ctx.fill();
              ctx.lineWidth = 2;
              ctx.strokeStyle = '#00F0FF';
              ctx.stroke();
              ctx.fillStyle = '#0B0A0F';
              ctx.font = 'bold 13px sans-serif';
              ctx.fillText('↘', hw, hh + 1);
              ctx.restore();
            }
          });

          // Draw Stickers visible at currentTime
          stickers.forEach(st => {
            if (currentTime < st.startTime || currentTime > st.endTime) return;
            ctx.save();
            ctx.font = `bold ${st.size}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const x = (st.xPercent / 100) * canvas.width;
            const y = (st.yPercent / 100) * canvas.height;
            if (st.content.length > 3) {
              const tw = ctx.measureText(st.content).width;
              ctx.fillStyle = 'rgba(11, 10, 15, 0.75)';
              ctx.strokeStyle = '#D4AF37';
              ctx.lineWidth = 2;
              ctx.fillRect(x - tw / 2 - 14, y - st.size / 2 - 8, tw + 28, st.size + 16);
              ctx.strokeRect(x - tw / 2 - 14, y - st.size / 2 - 8, tw + 28, st.size + 16);
              ctx.fillStyle = '#D4AF37';
            }
            ctx.fillText(st.content, x, y);
            ctx.restore();
          });

          // Draw Texts visible at currentTime
          texts.forEach(txt => {
            if (currentTime < txt.startTime || currentTime > txt.endTime) return;
            drawStyledText(ctx, canvas.width, canvas.height, txt, !isExporting && selectedTextId === txt.id, currentTime, true);
          });

          // Live preview while typing new text before clicking "Valider"
          if (activeTool === 'texte' && newTextValue.trim() && !editingTextDraft) {
            drawStyledText(
              ctx,
              canvas.width,
              canvas.height,
              {
                id: 'draft-preview',
                text: newTextValue,
                color: newTextColor,
                size: 36,
                xPercent: 50,
                yPercent: 78,
                bgStyle: newTextBgStyle,
                startTime: currentTime,
                endTime: currentTime + 4,
              },
              true
            );
          }
        }
      }
      if (isPlaying) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [
    screen,
    currentTime,
    clips,
    pipItems,
    activeFilter,
    texts,
    stickers,
    aspectRatio,
    isPlaying,
    isExporting,
    renderTick,
    getActiveClipInfo,
    selectedTextId,
    selectedPipId,
    activeTool,
    newTextValue,
    newTextColor,
    newTextBgStyle,
    editingTextDraft,
  ]);

  // Animate text preview smoothly inside the clean Text Modification page
  useEffect(() => {
    if (!editingTextDraft) return;
    const anim = editingTextDraft.animation ?? 'none';
    if (anim === 'none') {
      setAnimPreviewTime(editingTextDraft.startTime + 1);
      return;
    }

    let rafId: number;
    const startMs = performance.now();
    const previewSpan = Math.max(1.8, Math.min(3.2, editingTextDraft.endTime - editingTextDraft.startTime));

    const step = (now: number) => {
      const elapsedSec = ((now - startMs) / 1000) % previewSpan;
      setAnimPreviewTime(editingTextDraft.startTime + elapsedSec);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [editingTextDraft?.id, editingTextDraft?.animation, editingTextDraft?.startTime, editingTextDraft?.endTime, animPreviewNonce]);

  // Render exact video frame at editingTextDraft.startTime for the clean Text Modification page
  useEffect(() => {
    if (!editingTextDraft) return;
    const canvas = textEditorCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const targetTime = editingTextDraft.startTime;
    const activeInfo = getActiveClipInfo(targetTime);
    ctx.filter = getFilterCSS(activeFilter);

    if (activeInfo) {
      const { clip, clipTime } = activeInfo;
      const v = videoRefs.current[clip.id];
      if (clip.type === 'video') {
        if (v && v.readyState >= 2 && v.videoWidth > 0) {
          ctx.fillStyle = '#0B0A0F';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          const scale = Math.min(canvas.width / v.videoWidth, canvas.height / v.videoHeight);
          const drawW = v.videoWidth * scale;
          const drawH = v.videoHeight * scale;
          const dx = (canvas.width - drawW) / 2;
          const dy = (canvas.height - drawH) / 2;
          ctx.drawImage(v, dx, dy, drawW, drawH);
        } else if (canvasRef.current) {
          ctx.fillStyle = '#0B0A0F';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(canvasRef.current, 0, 0, canvas.width, canvas.height);
        }
      } else if (clip.type === 'image') {
        const img = mainImageRefs.current[clip.id];
        ctx.fillStyle = '#0B0A0F';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        if (img && img.complete && img.naturalWidth > 0) {
          const scale = Math.min(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
          const drawW = img.naturalWidth * scale;
          const drawH = img.naturalHeight * scale;
          ctx.drawImage(img, (canvas.width - drawW) / 2, (canvas.height - drawH) / 2, drawW, drawH);
        }
      } else if (clip.type === 'blank') {
        ctx.fillStyle = '#0B0A0F';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      } else {
        ctx.fillStyle = '#0B0A0F';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        drawDemoFrame(ctx, canvas.width, canvas.height, clip, clipTime);
      }
    } else {
      ctx.fillStyle = '#0B0A0F';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    ctx.filter = 'none';
    drawStyledText(ctx, canvas.width, canvas.height, editingTextDraft, true, animPreviewTime, false);
  }, [editingTextDraft, animPreviewTime, renderTick, activeFilter, aspectRatio, getActiveClipInfo]);

  const getTextBoxMetrics = (ctx: CanvasRenderingContext2D, txt: TextOverlay, displayText?: string) => {
    const fontStyle = txt.fontStyle ?? 'normal';
    const fontWeight = txt.fontWeight ?? 'bold';
    const fontFamily = txt.fontFamily ?? 'Montserrat, sans-serif';
    ctx.save();
    ctx.font = `${fontStyle} ${fontWeight} ${txt.size}px ${fontFamily}`;
    const tw = ctx.measureText(displayText ?? (txt.text || 'Texte')).width;
    ctx.restore();
    return {
      tw,
      halfW: Math.max(36, tw / 2 + 24),
      halfH: txt.size / 2 + 14,
    };
  };

  const hitTestTextOnCanvas = (
    canvas: HTMLCanvasElement,
    candidates: TextOverlay[],
    activeSelectedId: string | null,
    clientX: number,
    clientY: number,
    includeEditHandle: boolean
  ) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    const cx = (clientX - rect.left) * scaleX;
    const cy = (clientY - rect.top) * scaleY;
    const handleRadius = Math.max(24, 28 * Math.max(scaleX, scaleY));

    // Check selected text first in reverse loop (end of array) so its handles take priority
    const ordered = [...candidates].sort((a, b) => {
      if (a.id === activeSelectedId) return 1;
      if (b.id === activeSelectedId) return -1;
      return 0;
    });

    for (let i = ordered.length - 1; i >= 0; i--) {
      const txt = ordered[i];
      if (!txt.text.trim()) continue;
      const x = ((txt.xPercent ?? 50) / 100) * canvas.width;
      const y = (txt.yPercent / 100) * canvas.height;
      const rad = ((txt.rotation ?? 0) * Math.PI) / 180;
      const dx = cx - x;
      const dy = cy - y;
      const lx = dx * Math.cos(-rad) - dy * Math.sin(-rad);
      const ly = dx * Math.sin(-rad) + dy * Math.cos(-rad);
      const { halfW, halfH } = getTextBoxMetrics(ctx, txt);

      if (txt.id === activeSelectedId) {
        if (Math.hypot(lx - 0, ly - (-halfH - 34)) <= handleRadius) {
          return { txt, mode: 'rotate' as const, cx, cy, centerX: x, centerY: y };
        }
        if (Math.hypot(lx - halfW, ly - halfH) <= handleRadius) {
          return { txt, mode: 'resize' as const, cx, cy, centerX: x, centerY: y };
        }
        if (includeEditHandle && Math.hypot(lx - (-halfW), ly - (-halfH)) <= handleRadius) {
          return { txt, mode: 'edit' as const, cx, cy, centerX: x, centerY: y };
        }
      }

      if (Math.abs(lx) <= halfW + 10 && Math.abs(ly) <= halfH + 10) {
        return { txt, mode: 'move' as const, cx, cy, centerX: x, centerY: y };
      }
    }
    return null;
  };

  const drawStyledText = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    txt: TextOverlay,
    showSelectionBox = false,
    timeAt?: number,
    showEditHandle = false
  ) => {
    if (!txt.text.trim()) return;
    const evalTime = timeAt ?? txt.startTime;
    const elapsed = Math.max(0, evalTime - txt.startTime);
    const remaining = Math.max(0, txt.endTime - evalTime);
    const dur = Math.max(0.5, txt.endTime - txt.startTime);
    const anim = txt.animation ?? 'none';

    let animAlpha = 1;
    let animScale = 1;
    let animOffsetY = 0;
    let displayText = txt.text;

    if (anim === 'fade') {
      const fadeIn = Math.min(1, elapsed / 0.45);
      const fadeOut = Math.min(1, remaining / 0.35);
      animAlpha = Math.min(fadeIn, fadeOut);
    } else if (anim === 'zoom') {
      const p = Math.min(1, elapsed / 0.45);
      const eased = 1 - Math.pow(1 - p, 3);
      animScale = 0.35 + 0.65 * eased;
      animAlpha = Math.min(1, elapsed / 0.2);
    } else if (anim === 'slideUp') {
      const p = Math.min(1, elapsed / 0.45);
      const eased = 1 - Math.pow(1 - p, 3);
      animOffsetY = (1 - eased) * 52;
      animAlpha = Math.min(1, elapsed / 0.25);
    } else if (anim === 'typewriter') {
      const typeDur = Math.min(1.6, dur * 0.65);
      const ratio = Math.min(1, elapsed / Math.max(0.2, typeDur));
      const count = Math.max(1, Math.ceil(ratio * txt.text.length));
      displayText = txt.text.slice(0, count);
    } else if (anim === 'pulse') {
      animScale = 1 + Math.sin(elapsed * 5.2) * 0.07;
    }

    ctx.save();
    const baseOpacity = txt.opacity ?? 1;
    ctx.globalAlpha = Math.max(0.05, Math.min(1, baseOpacity * animAlpha));

    const fontStyle = txt.fontStyle ?? 'normal';
    const fontWeight = txt.fontWeight ?? 'bold';
    const fontFamily = txt.fontFamily ?? 'Montserrat, sans-serif';
    ctx.font = `${fontStyle} ${fontWeight} ${txt.size}px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const x = ((txt.xPercent ?? 50) / 100) * w;
    const y = (txt.yPercent / 100) * h + animOffsetY;
    const rotRad = ((txt.rotation ?? 0) * Math.PI) / 180;

    ctx.translate(x, y);
    ctx.rotate(rotRad);
    ctx.scale(animScale, animScale);

    const tw = ctx.measureText(displayText).width;
    const fullTw = ctx.measureText(txt.text).width;
    const bgStyle = txt.bgStyle ?? 'dark';

    if (bgStyle === 'dark') {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.fillRect(-tw / 2 - 18, -txt.size / 2 - 10, tw + 36, txt.size + 20);
    } else if (bgStyle === 'gold') {
      ctx.fillStyle = 'rgba(11, 10, 15, 0.88)';
      ctx.strokeStyle = '#D4AF37';
      ctx.lineWidth = 3;
      ctx.fillRect(-tw / 2 - 20, -txt.size / 2 - 12, tw + 40, txt.size + 24);
      ctx.strokeRect(-tw / 2 - 20, -txt.size / 2 - 12, tw + 40, txt.size + 24);
    } else if (bgStyle === 'white') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.fillRect(-tw / 2 - 18, -txt.size / 2 - 10, tw + 36, txt.size + 20);
    } else if (bgStyle === 'neon') {
      ctx.shadowColor = txt.color;
      ctx.shadowBlur = 20;
    } else if (bgStyle === 'outline') {
      ctx.lineWidth = Math.max(4, Math.round(txt.size * 0.14));
      ctx.strokeStyle = txt.color.toUpperCase() === '#0B0A0F' ? '#D4AF37' : '#0B0A0F';
      ctx.lineJoin = 'round';
      ctx.strokeText(displayText, 0, 0);
    } else {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
      ctx.shadowBlur = 8;
    }

    ctx.fillStyle = txt.color;
    ctx.fillText(displayText, 0, 0);
    if (bgStyle === 'neon') {
      ctx.fillText(displayText, 0, 0);
    }

    if (showSelectionBox) {
      // Draw selection frame & manipulation handles unscaled by animation and full opacity
      ctx.scale(1 / Math.max(0.01, animScale), 1 / Math.max(0.01, animScale));
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;

      const halfW = Math.max(36, fullTw / 2 + 24);
      const halfH = txt.size / 2 + 14;

      ctx.strokeStyle = '#D4AF37';
      ctx.setLineDash([7, 4]);
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-halfW, -halfH, halfW * 2, halfH * 2);
      ctx.setLineDash([]);

      // Rotation stem + handle at top-center
      ctx.beginPath();
      ctx.moveTo(0, -halfH);
      ctx.lineTo(0, -halfH - 22);
      ctx.strokeStyle = '#D4AF37';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, -halfH - 34, 13, 0, Math.PI * 2);
      ctx.fillStyle = '#D4AF37';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();

      ctx.fillStyle = '#0B0A0F';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText('↻', 0, -halfH - 33);

      // Resize handle at bottom-right
      ctx.beginPath();
      ctx.arc(halfW, halfH, 13, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#D4AF37';
      ctx.stroke();

      ctx.fillStyle = '#0B0A0F';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('↘', halfW, halfH + 1);

      // Quick edit button at top-left (main preview screen)
      if (showEditHandle) {
        ctx.beginPath();
        ctx.arc(-halfW, -halfH, 13, 0, Math.PI * 2);
        ctx.fillStyle = '#0B0A0F';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#D4AF37';
        ctx.stroke();

        ctx.fillStyle = '#D4AF37';
        ctx.font = 'bold 13px sans-serif';
        ctx.fillText('✎', -halfW, -halfH + 1);
      }
    }

    ctx.restore();
  };

  const drawDemoFrame = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    clip: VideoClip,
    t: number
  ) => {
    const variant = clip.demoVariant ?? 0;
    const grad = ctx.createLinearGradient(0, 0, w, h);
    if (variant === 0) {
      grad.addColorStop(0, '#140c24');
      grad.addColorStop(1, '#0B0A0F');
    } else if (variant === 1) {
      grad.addColorStop(0, '#2a1810');
      grad.addColorStop(1, '#0B0A0F');
    } else {
      grad.addColorStop(0, '#07222b');
      grad.addColorStop(1, '#0B0A0F');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const pulse = Math.sin(t * 2.5) * 18;
    ctx.strokeStyle = variant === 2 ? '#00F0FF' : '#D4AF37';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.22 + pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#C86D51';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.30 - pulse * 0.5, t, t + Math.PI * 1.4);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.round(w * 0.045)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(clip.name.toUpperCase(), w / 2, h / 2 - 10);

    ctx.fillStyle = '#D4AF37';
    ctx.font = `600 ${Math.round(w * 0.025)}px sans-serif`;
    ctx.fillText('VOXART PRO • STUDIO RIDIALART-VISION', w / 2, h / 2 + 32);
  };

  // Split clip precisely at currentTime cursor
  const handleSplitAtPlayhead = () => {
    const info = getActiveClipInfo(currentTime);
    const targetClip = info?.clip || clips.find(c => c.id === selectedClipId) || clips[0];
    if (!targetClip || targetClip.duration < 1) return;

    const rawSplit = info && info.clip.id === targetClip.id ? info.clipTime : targetClip.duration / 2;
    const splitPoint = Number(Math.max(0.5, Math.min(targetClip.duration - 0.5, rawSplit)).toFixed(1));
    if (splitPoint <= 0.4 || targetClip.duration - splitPoint <= 0.4) return;

    pushHistory();
    const idx = clips.findIndex(c => c.id === targetClip.id);
    const spd = targetClip.speed ?? 1;
    const firstDur = splitPoint;
    const secondDur = Number((targetClip.duration - splitPoint).toFixed(1));

    const firstPart: VideoClip = {
      ...targetClip,
      duration: firstDur,
      baseDuration: Number((firstDur * spd).toFixed(1)),
    };
    const secondPart: VideoClip = {
      ...targetClip,
      id: 'clip-' + Date.now(),
      name: `${targetClip.name} (2)`,
      sourceStart: Number(((targetClip.sourceStart || 0) + splitPoint * spd).toFixed(1)),
      duration: secondDur,
      baseDuration: Number((secondDur * spd).toFixed(1)),
      transitionIn: 'none',
    };

    const next = [...clips];
    next.splice(idx, 1, firstPart, secondPart);
    setClips(next);
    setSelectedClipId(secondPart.id);
  };

  const handleRemoveClip = (id: string) => {
    const targetClip = clips.find(c => c.id === id);
    if (!targetClip) return;

    if (clips.length <= 1 && targetClip.type === 'blank') {
      showToast('Ajoutez une vidéo ou image avec + pour remplacer la toile vierge.', 'info');
      return;
    }

    setIsPlaying(false);
    pushHistory();

    const cachedV = videoRefs.current[id];
    if (cachedV) {
      try {
        cachedV.pause();
        cachedV.remove();
      } catch {
        // ignore
      }
      delete videoRefs.current[id];
    }
    delete mainImageRefs.current[id];

    if (clips.length <= 1) {
      const blankThumb = createDemoThumbnail('Toile vierge', '#181424', '#0B0A0F');
      const blankClip: VideoClip = {
        id: 'blank-' + Date.now(),
        name: 'Toile vierge',
        url: '',
        duration: 5,
        thumbnail: blankThumb,
        thumbnails: [blankThumb],
        type: 'blank',
      };
      setClips([blankClip]);
      setSelectedClipId(null);
      setCurrentTime(0);
      showToast('Vidéo supprimée — utilisez + pour en importer une autre.', 'success');
      return;
    }

    const remaining = clips.filter(c => c.id !== id);
    const newTotal = remaining.reduce((acc, c) => acc + c.duration, 0);
    setClips(remaining);
    if (selectedClipId === id) {
      setSelectedClipId(remaining[0]?.id ?? null);
    }
    if (currentTime > newTotal) {
      setCurrentTime(Math.max(0, Number((newTotal - 0.1).toFixed(1))));
    }
    showToast('Clip supprimé.', 'success');
  };

  const handleMoveClip = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= clips.length) return;
    pushHistory();
    const next = [...clips];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    setClips(next);
  };

  // Helper: find lowest audio track lane without overlap at [start, start + dur]
  const findFreeAudioLane = (tracks: AudioTrackItem[], start: number, dur: number, excludeId?: string) => {
    for (let lane = 0; lane < 20; lane++) {
      const collides = tracks.some(
        t =>
          t.id !== excludeId &&
          (t.lane ?? 0) === lane &&
          start < t.startTime + t.duration - 0.05 &&
          start + dur > t.startTime + 0.05
      );
      if (!collides) return lane;
    }
    return 0;
  };

  // Audio upload, replace, split & mic voice-over inserted at exact currentTime
  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    pushHistory();
    const url = URL.createObjectURL(file);
    const startAt = Number(currentTime.toFixed(1));
    const remaining = Math.max(2, Number((totalDuration - startAt).toFixed(1)));
    const newId = 'audio-' + Date.now();
    const assignedLane = findFreeAudioLane(audioTracks, startAt, remaining);
    const newTrack: AudioTrackItem = {
      id: newId,
      name: file.name,
      url,
      startTime: startAt,
      duration: remaining,
      sourceStart: 0,
      volume: appSettings.defaultAudioVolume,
      muted: false,
      fadeIn: 0,
      fadeOut: 0,
      lane: assignedLane,
      type: 'music',
      waveformData: Array.from({ length: 48 }, () => Math.floor(Math.random() * 80) + 15),
    };
    setAudioTracks(prev => [...prev, newTrack]);
    setSelectedAudioId(newId);
    setSelectedTextId(null);

    const probe = new Audio(url);
    probe.addEventListener('loadedmetadata', () => {
      if (probe.duration && isFinite(probe.duration) && probe.duration > 0.5) {
        const fittedDur = Number(Math.min(probe.duration, Math.max(0.5, totalDuration - startAt)).toFixed(1));
        setAudioTracks(prev => prev.map(t => (t.id === newId ? { ...t, duration: fittedDur } : t)));
      }
    });
  };

  const handleReplaceSelectedAudio = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedAudioId) return;
    pushHistory();
    const url = URL.createObjectURL(file);
    const targetId = selectedAudioId;
    const prevTrack = audioTracks.find(t => t.id === targetId);
    const maxAvail = prevTrack ? Math.max(0.5, Number((totalDuration - prevTrack.startTime).toFixed(1))) : totalDuration;

    setAudioTracks(prev =>
      prev.map(t =>
        t.id === targetId
          ? {
              ...t,
              name: file.name,
              url,
              sourceStart: 0,
              waveformData: Array.from({ length: 48 }, () => Math.floor(Math.random() * 80) + 15),
            }
          : t
      )
    );

    const probe = new Audio(url);
    probe.addEventListener('loadedmetadata', () => {
      if (probe.duration && isFinite(probe.duration) && probe.duration > 0.5) {
        const fittedDur = Number(Math.min(probe.duration, maxAvail).toFixed(1));
        setAudioTracks(prev => prev.map(t => (t.id === targetId ? { ...t, duration: fittedDur } : t)));
      }
    });
  };

  const handleSplitSelectedAudio = () => {
    const target = audioTracks.find(t => t.id === selectedAudioId);
    if (!target || target.duration < 0.8) return;

    const inside = currentTime > target.startTime + 0.3 && currentTime < target.startTime + target.duration - 0.3;
    const splitOffset = inside
      ? Number((currentTime - target.startTime).toFixed(1))
      : Number((target.duration / 2).toFixed(1));

    if (splitOffset < 0.4 || target.duration - splitOffset < 0.4) return;

    pushHistory();
    const ratio = splitOffset / target.duration;
    const wfSplitIdx = Math.max(4, Math.min(target.waveformData.length - 4, Math.round(target.waveformData.length * ratio)));
    const firstPart: AudioTrackItem = {
      ...target,
      duration: splitOffset,
      fadeOut: 0,
      waveformData: target.waveformData.slice(0, wfSplitIdx),
    };
    const secondId = 'audio-' + Date.now();
    const secondPart: AudioTrackItem = {
      ...target,
      id: secondId,
      name: `${target.name} (2)`,
      startTime: Number((target.startTime + splitOffset).toFixed(1)),
      duration: Number((target.duration - splitOffset).toFixed(1)),
      sourceStart: Number(((target.sourceStart ?? 0) + splitOffset).toFixed(1)),
      fadeIn: 0,
      waveformData: target.waveformData.slice(wfSplitIdx),
    };

    setAudioTracks(prev => prev.flatMap(t => (t.id === target.id ? [firstPart, secondPart] : [t])));
    setSelectedAudioId(secondId);
  };

  const toggleMicRecording = async () => {
    if (isRecordingMic && micRecorderRef.current) {
      micRecorderRef.current.stop();
      setIsRecordingMic(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      micRecorderRef.current = rec;
      micChunksRef.current = [];
      micStartTimeRef.current = Number(currentTime.toFixed(1));

      rec.ondataavailable = e => {
        if (e.data.size > 0) micChunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        pushHistory();
        const blob = new Blob(micChunksRef.current, { type: 'audio/webm' });
        const url = URL.createObjectURL(blob);
        const startAt = micStartTimeRef.current;
        const dur = Math.max(2, Number((totalDuration - startAt).toFixed(1)));
        const newId = 'voice-' + Date.now();
        setAudioTracks(prev => {
          const lane = findFreeAudioLane(prev, startAt, dur);
          return [
            ...prev,
            {
              id: newId,
              name: `Voix Off (${formatTime(startAt)})`,
              url,
              startTime: startAt,
              duration: dur,
              sourceStart: 0,
              volume: 1,
              muted: false,
              fadeIn: 0,
              fadeOut: 0,
              lane,
              type: 'voiceover',
              waveformData: Array.from({ length: 48 }, () => Math.floor(Math.random() * 85) + 15),
            },
          ];
        });
        setSelectedAudioId(newId);
        setSelectedTextId(null);
        stream.getTracks().forEach(t => t.stop());
      };
      rec.start();
      setIsRecordingMic(true);
    } catch {
      showToast('Micro non autorisé ou indisponible. Vérifiez les permissions de l’application.', 'error');
    }
  };

  // PIP (Picture-in-Picture) photo/video overlay upload at playhead
  const handlePipUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    pushHistory();
    const url = URL.createObjectURL(file);
    const isVid = file.type.startsWith('video/');
    const startAt = Number(Math.min(Math.max(0, totalDuration - 0.5), currentTime).toFixed(1));
    const defaultDur = Math.min(isVid ? 4 : appSettings.defaultImageDuration, Math.max(0.5, Number((totalDuration - startAt).toFixed(1))));
    const newId = 'pip-' + Date.now();
    const newPip: PipOverlay = {
      id: newId,
      name: file.name,
      mediaType: isVid ? 'video' : 'image',
      url,
      duration: defaultDur,
      startTime: startAt,
      endTime: Number(Math.min(totalDuration, startAt + defaultDur).toFixed(1)),
      xPercent: 50,
      yPercent: 50,
      scale: 0.36,
      rotation: 0,
      opacity: 1,
      flipH: false,
      cutoutMode: 'none',
      cutoutColor: '#00FF00',
      cutoutTolerance: 45,
    };
    setPipItems(prev => [...prev, newPip]);
    setSelectedPipId(newId);
    setSelectedTextId(null);
    setSelectedAudioId(null);
    setActiveAudioPanel(null);
    setActiveTool(null);

    if (isVid) {
      const probe = document.createElement('video');
      probe.src = url;
      probe.addEventListener('loadedmetadata', () => {
        if (probe.duration && isFinite(probe.duration) && probe.duration > 0.5) {
          const fittedDur = Number(Math.min(probe.duration, Math.max(0.5, totalDuration - startAt)).toFixed(1));
          setPipItems(prev =>
            prev.map(p =>
              p.id === newId
                ? { ...p, duration: fittedDur, endTime: Number(Math.min(totalDuration, startAt + fittedDur).toFixed(1)) }
                : p
            )
          );
        }
      });
    }
  };

  // Basculer un PIP sur la piste principale (CapCut / InShot "Main Track")
  const handleSwitchPipToMain = (pipId: string) => {
    const pip = pipItems.find(p => p.id === pipId);
    if (!pip) return;
    pushHistory();

    const clipDur = Math.max(0.5, Number((pip.endTime - pip.startTime).toFixed(1)));
    const spd = pip.speed ?? 1;
    let thumb = pip.mediaType === 'image' ? pip.url : '';
    if (pip.mediaType === 'video') {
      const pv = pipVideoRefs.current[pip.id];
      if (pv && pv.videoWidth > 0 && pv.videoHeight > 0) {
        const tc = document.createElement('canvas');
        tc.width = 160;
        tc.height = 96;
        const tCtx = tc.getContext('2d');
        if (tCtx) {
          const sc = Math.max(160 / pv.videoWidth, 96 / pv.videoHeight);
          const dw = pv.videoWidth * sc;
          const dh = pv.videoHeight * sc;
          tCtx.drawImage(pv, (160 - dw) / 2, (96 - dh) / 2, dw, dh);
          thumb = tc.toDataURL('image/jpeg', 0.75);
        }
      }
      if (!thumb) {
        thumb = createDemoThumbnail(pip.name, '#164e63', '#0B0A0F');
      }
    }

    const newClipId = 'clip-' + Date.now();
    const newClip: VideoClip = {
      id: newClipId,
      name: pip.name,
      url: pip.url,
      duration: clipDur,
      baseDuration: Number((clipDur * spd).toFixed(1)),
      speed: spd,
      flipH: pip.flipH ?? false,
      flipV: false,
      rotation: Math.round(pip.rotation || 0),
      cutoutMode: pip.cutoutMode ?? 'none',
      cutoutColor: pip.cutoutColor,
      cutoutTolerance: pip.cutoutTolerance,
      thumbnail: thumb,
      thumbnails: [thumb],
      sourceStart: pip.sourceStart ?? 0,
      type: pip.mediaType === 'image' ? 'image' : 'video',
    };

    const isOnlyBlank = clips.length === 1 && clips[0].type === 'blank';
    let nextClips: VideoClip[];
    let insertStart = 0;

    if (isOnlyBlank) {
      nextClips = [newClip];
      insertStart = 0;
    } else {
      const activeIdx = selectedClipId
        ? clips.findIndex(c => c.id === selectedClipId)
        : getActiveClipInfo(currentTime)?.index ?? clips.length - 1;
      const insertAt = Math.max(0, Math.min(clips.length, (activeIdx >= 0 ? activeIdx : clips.length - 1) + 1));
      if (insertAt > 0) {
        newClip.transitionIn = appSettings.defaultTransition;
        newClip.transitionDuration = appSettings.defaultTransitionDuration;
      }
      nextClips = [...clips];
      nextClips.splice(insertAt, 0, newClip);
      insertStart = nextClips.slice(0, insertAt).reduce((acc, c) => acc + c.duration, 0);
    }

    setClips(nextClips);
    setPipItems(prev => prev.filter(p => p.id !== pip.id));
    setSelectedPipId(null);
    setActivePipPanel(null);
    setSelectedTextId(null);
    setSelectedAudioId(null);
    setSelectedClipId(newClipId);
    setActiveTool(null);
    setIsPlaying(false);
    setCurrentTime(Number(insertStart.toFixed(1)));
  };

  // Basculer un clip de la piste principale en PIP (CapCut / InShot "Overlay")
  const handleSwitchClipToPip = (clipId: string) => {
    const idx = clips.findIndex(c => c.id === clipId);
    if (idx < 0) return;
    const clip = clips[idx];
    if (clip.type === 'blank' && clips.length === 1) return;
    pushHistory();

    const clipStart = clips.slice(0, idx).reduce((acc, c) => acc + c.duration, 0);
    const clipDur = Math.max(0.5, Number(clip.duration.toFixed(1)));

    let pipMediaType: 'video' | 'image' = clip.type === 'video' ? 'video' : 'image';
    let pipUrl = clip.url;

    if (clip.type === 'demo' || clip.type === 'blank' || !pipUrl) {
      pipMediaType = 'image';
      const snap = document.createElement('canvas');
      snap.width = 720;
      snap.height = 1280;
      const sCtx = snap.getContext('2d');
      if (sCtx) {
        drawDemoFrame(sCtx, 720, 1280, clip, 0);
        pipUrl = snap.toDataURL('image/png');
      } else {
        pipUrl = clip.thumbnail;
      }
    }

    let nextClips: VideoClip[];
    if (clips.length > 1) {
      nextClips = clips.filter(c => c.id !== clip.id);
    } else {
      nextClips = [
        {
          id: 'blank-' + Date.now(),
          name: 'Fond Studio',
          url: '',
          duration: clipDur,
          thumbnail: createDemoThumbnail('Fond Studio', '#121018', '#0B0A0F'),
          type: 'blank',
        },
      ];
    }

    const nextTotal = Math.max(0.5, nextClips.reduce((acc, c) => acc + c.duration, 0));
    const startAt = Number(Math.min(Math.max(0, nextTotal - 0.5), clipStart).toFixed(1));
    const endAt = Number(Math.min(nextTotal, startAt + clipDur).toFixed(1));
    const newPipId = 'pip-' + Date.now();

    const newPip: PipOverlay = {
      id: newPipId,
      name: clip.name,
      mediaType: pipMediaType,
      url: pipUrl,
      duration: Math.max(0.5, Number((endAt - startAt).toFixed(1))),
      startTime: startAt,
      endTime: endAt,
      sourceStart: clip.sourceStart ?? 0,
      speed: clip.speed ?? 1,
      xPercent: 50,
      yPercent: 50,
      scale: 0.44,
      rotation: clip.rotation ?? 0,
      opacity: 1,
      flipH: clip.flipH ?? false,
      cutoutMode: clip.cutoutMode ?? 'none',
      cutoutColor: clip.cutoutColor ?? '#00FF00',
      cutoutTolerance: clip.cutoutTolerance ?? 45,
    };

    setClips(nextClips);
    setPipItems(prev => [...prev, newPip]);
    setSelectedClipId(nextClips[Math.min(idx, nextClips.length - 1)]?.id || null);
    setSelectedPipId(newPipId);
    setSelectedTextId(null);
    setSelectedAudioId(null);
    setActiveAudioPanel(null);
    setActiveTool(null);
    setIsPlaying(false);
    setCurrentTime(startAt);
  };

  // Sélectionner un média (Vidéo ou Image) pour le prévisualiser, rogner et placer avant insertion
  const handleSelectMediaForAdd = (file: File | undefined, forcedType?: 'video' | 'image') => {
    if (!file) return;
    const mediaType: 'video' | 'image' = forcedType ?? (file.type.startsWith('image/') ? 'image' : 'video');
    const url = URL.createObjectURL(file);
    blobCacheRef.current.set(url, file);

    const activeInfo = getActiveClipInfo(currentTime);
    const selIdx = selectedClipId ? clips.findIndex(c => c.id === selectedClipId) : -1;
    const defaultInsertIdx = selIdx >= 0 ? selIdx + 1 : activeInfo ? activeInfo.index + 1 : clips.length;

    setAddPreviewPlaying(false);
    setAddPreviewTime(0);

    if (mediaType === 'image') {
      setPendingAddMedia({
        mediaType: 'image',
        name: file.name,
        url,
        rawDuration: 15,
        trimStart: 0,
        trimEnd: appSettings.defaultImageDuration,
        imageDuration: appSettings.defaultImageDuration,
        insertIndex: defaultInsertIdx,
        transitionIn: appSettings.defaultTransition,
        transitionDuration: appSettings.defaultTransitionDuration,
      });
      return;
    }

    setPendingAddMedia({
      mediaType: 'video',
      name: file.name,
      url,
      rawDuration: 6,
      trimStart: 0,
      trimEnd: 6,
      imageDuration: appSettings.defaultImageDuration,
      insertIndex: defaultInsertIdx,
      transitionIn: appSettings.defaultTransition,
      transitionDuration: appSettings.defaultTransitionDuration,
    });

    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.src = url;
    probe.addEventListener('loadedmetadata', () => {
      if (probe.duration && isFinite(probe.duration) && probe.duration > 0.5) {
        const dur = Number(probe.duration.toFixed(1));
        setPendingAddMedia(prev =>
          prev && prev.url === url
            ? { ...prev, rawDuration: dur, trimStart: 0, trimEnd: dur }
            : prev
        );
      }
    });
  };

  // Valider le rognage / la durée, insérer à la place choisie et appliquer la transition par défaut
  const handleConfirmAddMedia = async () => {
    if (!pendingAddMedia || isConfirmingAddMedia) return;
    setIsConfirmingAddMedia(true);

    try {
      const { mediaType, name, url, trimStart, trimEnd, imageDuration, insertIndex, transitionIn, transitionDuration } = pendingAddMedia;
      const newId = 'clip-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
      const safeDur =
        mediaType === 'image'
          ? Math.max(0.5, Number(imageDuration.toFixed(1)))
          : Math.max(0.5, Number((trimEnd - trimStart).toFixed(1)));

      let thumbs: string[] = [];
      if (mediaType === 'image') {
        const thumbCanvas = document.createElement('canvas');
        thumbCanvas.width = 160;
        thumbCanvas.height = 96;
        const imgThumb = await new Promise<string>(resolve => {
          const im = new Image();
          im.onload = () => {
            const tCtx = thumbCanvas.getContext('2d');
            if (tCtx && im.naturalWidth > 0) {
              tCtx.fillStyle = '#121018';
              tCtx.fillRect(0, 0, 160, 96);
              const sc = Math.max(160 / im.naturalWidth, 96 / im.naturalHeight);
              const dw = im.naturalWidth * sc;
              const dh = im.naturalHeight * sc;
              tCtx.drawImage(im, (160 - dw) / 2, (96 - dh) / 2, dw, dh);
              resolve(thumbCanvas.toDataURL('image/jpeg', 0.78));
            } else {
              resolve(url);
            }
          };
          im.onerror = () => resolve(url);
          im.src = url;
        });
        thumbs = [imgThumb];
      } else {
        thumbs = await new Promise<string[]>(resolve => {
          const v = document.createElement('video');
          v.preload = 'auto';
          v.muted = true;
          v.playsInline = true;
          v.src = url;
          let settled = false;
          const finish = (list: string[]) => {
            if (settled) return;
            settled = true;
            resolve(list.length > 0 ? list : [createDemoThumbnail(name.slice(0, 14), '#2a1f3d', '#0B0A0F')]);
          };

          const captureFrame = (): string | null => {
            if (v.videoWidth <= 0 || v.videoHeight <= 0) return null;
            const tc = document.createElement('canvas');
            tc.width = 160;
            tc.height = 96;
            const tCtx = tc.getContext('2d');
            if (!tCtx) return null;
            tCtx.fillStyle = '#121018';
            tCtx.fillRect(0, 0, 160, 96);
            const sc = Math.max(160 / v.videoWidth, 96 / v.videoHeight);
            const dw = v.videoWidth * sc;
            const dh = v.videoHeight * sc;
            tCtx.drawImage(v, (160 - dw) / 2, (96 - dh) / 2, dw, dh);
            return tc.toDataURL('image/jpeg', 0.75);
          };

          v.onloadeddata = async () => {
            const span = Math.max(0.4, trimEnd - trimStart);
            const points = [0.1, 0.4, 0.7, 0.9].map(r => Math.min(Math.max(0.05, trimEnd - 0.08), trimStart + span * r));
            const out: string[] = [];
            for (const pt of points) {
              try {
                await new Promise<void>(res => {
                  const onSeeked = () => {
                    v.removeEventListener('seeked', onSeeked);
                    setTimeout(() => {
                      const fr = captureFrame();
                      if (fr) out.push(fr);
                      res();
                    }, 50);
                  };
                  v.addEventListener('seeked', onSeeked);
                  v.currentTime = pt;
                  setTimeout(() => {
                    v.removeEventListener('seeked', onSeeked);
                    res();
                  }, 550);
                });
              } catch {
                // ignore
              }
            }
            if (out.length === 0) {
              const f = captureFrame();
              if (f) out.push(f);
            }
            finish(out);
          };

          v.onerror = () => finish([]);
          setTimeout(() => finish([]), 3200);
        });
      }

      pushHistory();
      const clampedIdx = Math.max(0, Math.min(clips.length, insertIndex));
      const newClip: VideoClip = {
        id: newId,
        name,
        url,
        duration: safeDur,
        baseDuration: safeDur,
        speed: 1,
        sourceStart: mediaType === 'video' ? Number(trimStart.toFixed(1)) : 0,
        transitionIn: clampedIdx > 0 ? transitionIn : 'none',
        transitionDuration,
        thumbnail: thumbs[0],
        thumbnails: thumbs,
        type: mediaType,
      };

      const nextClips = [...clips];
      nextClips.splice(clampedIdx, 0, newClip);

      // Si inséré tout au début (index 0) et qu'un clip suit, assurer la transition par défaut à la jonction
      if (clampedIdx === 0 && nextClips.length > 1 && (nextClips[1].transitionIn ?? 'none') === 'none') {
        nextClips[1] = {
          ...nextClips[1],
          transitionIn: transitionIn !== 'none' ? transitionIn : 'fade',
          transitionDuration,
        };
      }

      const startAt = nextClips.slice(0, clampedIdx).reduce((acc, c) => acc + c.duration, 0);
      setClips(nextClips);
      setSelectedClipId(newId);
      setSelectedPipId(null);
      setSelectedTextId(null);
      setSelectedAudioId(null);
      setIsPlaying(false);
      setCurrentTime(Number(startAt.toFixed(1)));
      setShowAddMediaModal(false);
      setPendingAddMedia(null);
    } finally {
      setIsConfirmingAddMedia(false);
    }
  };

  // AI Voice-Over Script
  const generateAiScript = async () => {
    setIsGeneratingAi(true);
    try {
      const isCapacitorNative =
        window.location.protocol === 'capacitor:' ||
        (window.location.hostname === 'localhost' && window.location.port === '');
      let storedLiveBase = DEFAULT_LIVE_URL;
      try {
        storedLiveBase = (localStorage.getItem(LIVE_URL_STORAGE_KEY) || DEFAULT_LIVE_URL).replace(/\/+$/, '');
      } catch {
        // ignore
      }
      const apiBase = isCapacitorNative ? storedLiveBase : '';
      const res = await fetch(`${apiBase}/api/ai/generate-script`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: aiTopic, style: 'Cinématique et élégant', duration: `${totalDuration}s` }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        showToast('Génération IA disponible uniquement avec connexion au serveur. Ajoutez votre texte via l’outil Texte.', 'info');
        return;
      }
      const data = await res.json();
      if (res.ok && data?.segments?.length) {
        pushHistory();
        const baseTime = Number(currentTime.toFixed(1));
        setTexts(prev => [
          ...prev,
          ...data.segments.slice(0, 2).map((seg: { voiceoverText: string }, idx: number) => ({
            id: 'ai-txt-' + Date.now() + '-' + idx,
            text: seg.voiceoverText.slice(0, 48),
            color: '#D4AF37',
            size: 30,
            yPercent: 80 - idx * 12,
            startTime: Math.min(totalDuration - 0.5, baseTime + idx * 1.5),
            endTime: Math.min(totalDuration, Number((baseTime + idx * 1.5 + 1.5).toFixed(1))),
          })),
        ]);
        setShowAiModal(false);
        showToast('Script voix off ajouté à la piste Texte.', 'success');
      } else {
        showToast(data?.error || 'Impossible de générer le texte.', 'error');
      }
    } catch {
      showToast('Connexion Internet ou serveur indisponible pour l’Assistant IA.', 'info');
    } finally {
      setIsGeneratingAi(false);
    }
  };

  // Real Canvas + Audio Export Pipeline
  const handleExportProject = async () => {
    if (isExporting || clips.length === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    setIsExporting(true);
    setExportProgress(0);
    setExportStatus('Préparation du flux Audio/Vidéo...');

    try {
      if (!audioCtxRef.current) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') await ctx.resume();

      const destNode = ctx.createMediaStreamDestination();
      const connectedGains: GainNode[] = [];

      clips.forEach(c => {
        const v = videoRefs.current[c.id];
        if (v) {
          const g = ensureAudioNode(v, isVideoMuted ? 0 : 1);
          if (g) {
            g.connect(destNode);
            connectedGains.push(g);
          }
        }
      });

      audioTracks.forEach(t => {
        const a = audioRefs.current[t.id];
        if (a) {
          const g = ensureAudioNode(a, t.muted || isVideoMuted ? 0 : t.volume);
          if (g) {
            g.connect(destNode);
            connectedGains.push(g);
          }
        }
      });

      const canvasStream = canvas.captureStream(appSettings.exportFps);
      const combinedTracks = [...canvasStream.getVideoTracks(), ...destNode.stream.getAudioTracks()];
      const combinedStream = new MediaStream(combinedTracks);

      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : 'video/webm';
      const videoBitsPerSecond =
        appSettings.exportQuality === 'studio'
          ? 8_000_000
          : appSettings.exportQuality === 'haute'
          ? 5_000_000
          : 2_500_000;

      const recorder = new MediaRecorder(combinedStream, { mimeType, videoBitsPerSecond });
      const chunks: Blob[] = [];

      recorder.ondataavailable = e => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = async () => {
        connectedGains.forEach(g => {
          try {
            g.disconnect(destNode);
          } catch {
            // ignore
          }
        });
        const blob = new Blob(chunks, { type: 'video/webm' });
        const thumb = canvas.toDataURL('image/jpeg', 0.75) || clips[0]?.thumbnail || '';
        const videoTitle = clips[0]?.name ? clips[0].name.replace(/\.[^.]+$/, '') : 'Montage VoxArt Pro';
        await saveRecordedVideo({
          id: 'vid-' + Date.now(),
          name: videoTitle,
          createdAt: Date.now(),
          duration: totalDuration,
          thumbnail: thumb,
          blob,
        });
        await loadHomeLibrary();

        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'VoxArtPro_RidiaLArt.webm';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setExportProgress(100);
        setIsExporting(false);
        showToast('Vidéo exportée et sauvegardée dans « Vidéos enregistrées » !', 'success');
      };

      setCurrentTime(0);
      setIsPlaying(true);
      recorder.start(100);

      const startMs = Date.now();
      const durationMs = totalDuration * 1000;

      const timer = setInterval(() => {
        const elapsed = Date.now() - startMs;
        const pct = Math.min(99, Math.floor((elapsed / durationMs) * 100));
        setExportProgress(pct);
        setExportStatus(`Exportation synchronisée... ${pct}%`);

        if (elapsed >= durationMs) {
          clearInterval(timer);
          setIsPlaying(false);
          recorder.stop();
        }
      }, 100);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erreur MediaRecorder';
      showToast('Échec de l’exportation : ' + msg, 'error');
      setIsExporting(false);
      setIsPlaying(false);
    }
  };

  const formatTime = (sec: number, showTenths = false) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const base = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    if (!showTenths) return base;
    const tenths = Math.floor((sec % 1) * 10);
    return `${base}.${tenths}`;
  };

  const canvasSize = getCanvasSize(aspectRatio);
  const selectedClip = clips.find(c => c.id === selectedClipId) || null;
  const activeClip = selectedClip || getActiveClipInfo(currentTime)?.clip || clips[0] || null;
  const selectedClipIndex = selectedClip ? clips.findIndex(c => c.id === selectedClip.id) : -1;
  const selectedText = texts.find(t => t.id === selectedTextId) || null;
  const selectedAudio = audioTracks.find(a => a.id === selectedAudioId) || null;
  const selectedPip = pipItems.find(p => p.id === selectedPipId) || null;
  const timelineWidthPx = Math.max(320, totalDuration * PX_PER_SEC);
  const rulerTicks = Array.from({ length: Math.ceil(totalDuration) + 1 }, (_, i) => i);

  // ==========================================
  // 1. ÉCRAN D'ACCUEIL (CRÉER NOUVEAU, BROUILLONS, VIDÉOS ENREGISTRÉES)
  // ==========================================
  if (screen === 'home') {
    return (
      <div className="h-screen w-screen bg-[#0B0A0F] text-white flex flex-col relative overflow-y-auto no-scrollbar select-none">
        <div className="fixed -top-32 -left-32 w-96 h-96 bg-[#C86D51]/15 rounded-full blur-3xl pointer-events-none" />
        <div className="fixed -bottom-32 -right-32 w-96 h-96 bg-[#D4AF37]/15 rounded-full blur-3xl pointer-events-none" />

        <input
          ref={homeVideoInputRef}
          type="file"
          accept="video/*"
          multiple
          className="hidden"
          onChange={e => {
            processUploadedVideos(e.target.files, true);
            e.target.value = '';
          }}
        />

        <div className="max-w-3xl w-full mx-auto px-5 py-6 flex flex-col space-y-6 z-10">
          {/* Logo & Studio Header + Option Enregistrement Automatique */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center space-x-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#D4AF37]/30 to-[#C86D51]/30 border border-[#D4AF37]/50 p-1 shadow-lg shadow-[#D4AF37]/15">
                <img
                  src="./assets/aistudio/image_16e1c57__1__b760be5b.jpg"
                  alt="VoxArt Pro"
                  className="w-full h-full object-cover rounded-xl"
                />
              </div>
              <div>
                <h1 className="text-xl font-black tracking-widest bg-gradient-to-r from-white via-[#D4AF37] to-[#C86D51] bg-clip-text text-transparent">
                  VOXART PRO
                </h1>
                <p className="text-[10px] uppercase tracking-[0.22em] text-[#D4AF37]/80 font-semibold">
                  Studio RidiaLArt-Vision
                </p>
              </div>
            </div>

            <button
              onClick={() => setScreen('settings')}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white/5 border border-white/10 hover:border-[#D4AF37]/60 text-xs font-bold text-slate-200 hover:text-[#D4AF37] flex items-center space-x-2 transition whitespace-nowrap shrink-0 cursor-pointer"
              title="Ouvrir les réglages de l'application"
            >
              <Settings className="w-4 h-4 text-[#D4AF37]" />
              <span>Réglages</span>
            </button>
          </div>

          {/* 1. CRÉER NOUVEAU */}
          <div className="flex flex-col items-center space-y-2.5">
            <button
              onClick={() => homeVideoInputRef.current?.click()}
              className="w-full py-5 px-6 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-[#C86D51] to-[#B85035] text-[#0B0A0F] font-extrabold text-base tracking-wide shadow-xl shadow-[#C86D51]/25 hover:brightness-110 active:scale-[0.99] transition flex items-center justify-center space-x-2.5 cursor-pointer"
            >
              <Plus className="w-6 h-6 stroke-[2.75]" />
              <span>Créer nouveau</span>
            </button>

            <button
              onClick={handleStartDemo}
              className="text-xs text-slate-400 hover:text-[#D4AF37] transition py-1.5 px-4 rounded-xl hover:bg-white/5 cursor-pointer"
            >
              Tester avec une vidéo démo
            </button>
          </div>

          {/* 2. BROUILLONS */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#D4AF37] flex items-center space-x-1.5">
                <FolderOpen className="w-4 h-4" />
                <span>Brouillons ({drafts.length})</span>
              </h2>
            </div>

            {drafts.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#121018]/80 px-4 py-5 text-center text-xs text-slate-400">
                Aucun brouillon en cours. Vos montages commencés apparaîtront ici.
              </div>
            ) : (
              <div className="flex space-x-3 overflow-x-auto no-scrollbar pb-1">
                {drafts.map(draft => (
                  <div
                    key={draft.id}
                    onClick={() => handleOpenDraft(draft)}
                    className="w-44 flex-shrink-0 rounded-2xl bg-[#16131F] border border-white/10 hover:border-[#D4AF37]/60 overflow-hidden cursor-pointer transition group"
                  >
                    <div className="relative h-24 bg-black">
                      {draft.thumbnail && (
                        <img src={draft.thumbnail} alt={draft.name} className="w-full h-full object-cover" />
                      )}
                      <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono text-[#D4AF37]">
                        {formatTime(draft.duration)}
                      </span>
                      <button
                        onClick={e => {
                          e.stopPropagation();
                          handleDeleteDraft(draft.id);
                        }}
                        className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-black/70 text-slate-300 hover:text-red-400 cursor-pointer"
                        title="Supprimer brouillon"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="p-2.5">
                      <p className="text-xs font-semibold text-white truncate">{draft.name}</p>
                      <p className="text-[10px] text-slate-400 flex items-center space-x-1 mt-0.5">
                        <Clock className="w-3 h-3" />
                        <span>{new Date(draft.updatedAt).toLocaleDateString('fr-FR')}</span>
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 3. APERÇU DES VIDÉOS DÉJÀ ENREGISTRÉES */}
          <section className="space-y-2.5 pb-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#D4AF37] flex items-center space-x-1.5">
                <Film className="w-4 h-4" />
                <span>Vidéos enregistrées ({savedVideos.length})</span>
              </h2>
            </div>

            {savedVideos.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#121018]/80 px-4 py-6 text-center text-xs text-slate-400">
                Aucune vidéo enregistrée pour le moment. Exportez un montage pour le retrouver et le visionner ici.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {savedVideos.map(vid => (
                  <div
                    key={vid.id}
                    onClick={() => {
                      const url = URL.createObjectURL(vid.blob);
                      setPreviewVideo({ record: vid, url });
                    }}
                    className="rounded-2xl bg-[#16131F] border border-white/10 hover:border-[#D4AF37]/60 overflow-hidden cursor-pointer transition group"
                  >
                    <div className="relative h-28 bg-black flex items-center justify-center">
                      {vid.thumbnail && (
                        <img src={vid.thumbnail} alt={vid.name} className="w-full h-full object-cover" />
                      )}
                      <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                        <div className="w-9 h-9 rounded-full bg-black/70 border border-[#D4AF37]/70 flex items-center justify-center">
                          <Play className="w-4 h-4 text-[#D4AF37] fill-current ml-0.5" />
                        </div>
                      </div>
                      <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono text-[#D4AF37]">
                        {formatTime(vid.duration)}
                      </span>
                      <button
                        onClick={e => {
                          e.stopPropagation();
                          handleDeleteSavedVideo(vid.id);
                        }}
                        className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-black/70 text-slate-300 hover:text-red-400 cursor-pointer"
                        title="Supprimer vidéo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="p-2.5">
                      <p className="text-xs font-semibold text-white truncate">{vid.name}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        {new Date(vid.createdAt).toLocaleDateString('fr-FR')}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* MODAL APERÇU VIDÉO ENREGISTRÉE */}
        {previewVideo && (
          <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-4">
            <div className="w-full max-w-lg bg-[#16131F] border border-white/10 rounded-2xl overflow-hidden shadow-2xl">
              <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
                <span className="text-xs font-bold text-[#D4AF37] truncate">{previewVideo.record.name}</span>
                <button
                  onClick={() => {
                    URL.revokeObjectURL(previewVideo.url);
                    setPreviewVideo(null);
                  }}
                  className="text-slate-400 hover:text-white p-1 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="bg-black flex items-center justify-center max-h-[65vh]">
                <video
                  src={previewVideo.url}
                  controls
                  autoPlay
                  playsInline
                  className="max-h-[65vh] w-full object-contain"
                />
              </div>
              <div className="px-4 py-3 flex items-center justify-between gap-2 bg-[#121018]">
                <span className="text-[11px] font-mono text-slate-400">
                  Durée : {formatTime(previewVideo.record.duration)}
                </span>
                <div className="flex items-center space-x-2">
                  {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                    <button
                      onClick={async () => {
                        try {
                          const file = new File([previewVideo.record.blob], `${previewVideo.record.name}.webm`, {
                            type: 'video/webm',
                          });
                          if (navigator.canShare && navigator.canShare({ files: [file] })) {
                            await navigator.share({ files: [file], title: previewVideo.record.name });
                          } else {
                            showToast('Partage direct non supporté : utilisez Télécharger.', 'info');
                          }
                        } catch {
                          // user cancelled share sheet
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xs flex items-center space-x-1.5 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>Partager</span>
                    </button>
                  )}
                  <a
                    href={previewVideo.url}
                    download={`${previewVideo.record.name}.webm`}
                    className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#C86D51] text-[#0B0A0F] font-bold text-xs flex items-center space-x-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Télécharger</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==========================================
  // 1b. PAGE RÉGLAGES DE L'APPLICATION
  // ==========================================
  if (screen === 'settings') {
    return (
      <SettingsPage
        settings={appSettings}
        autoSaveEnabled={autoSaveEnabled}
        draftsCount={drafts.length}
        savedVideosCount={savedVideos.length}
        onToggleAutoSave={toggleAutoSave}
        onUpdateSettings={updateAppSettings}
        onResetSettings={resetAppSettings}
        onClearAllDrafts={clearAllDrafts}
        onBackHome={() => setScreen('home')}
        onOpenAbout={() => setScreen('about')}
      />
    );
  }

  // ==========================================
  // 1c. PAGE À PROPOS (APP, CONCEPTEUR & AFROFUTURISME ENDOGÈNE)
  // ==========================================
  if (screen === 'about') {
    return (
      <AboutPage
        onBackSettings={() => setScreen('settings')}
        onBackHome={() => setScreen('home')}
      />
    );
  }

  // ==========================================
  // 2. ÉDITEUR COMPACT (STYLE INSHOT)
  // ==========================================
  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col justify-between bg-[#0B0A0F] text-slate-100 select-none">
      <input
        ref={addMoreVideoInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={e => {
          const f = e.target.files?.[0];
          if (showAddMediaModal) {
            handleSelectMediaForAdd(f, 'video');
          } else {
            processUploadedVideos(e.target.files, false);
          }
          e.target.value = '';
        }}
      />
      <input
        ref={addImageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={e => {
          handleSelectMediaForAdd(e.target.files?.[0], 'image');
          e.target.value = '';
        }}
      />
      <input
        ref={replaceAudioInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={e => {
          handleReplaceSelectedAudio(e);
          e.target.value = '';
        }}
      />
      <input
        ref={pipInputRef}
        type="file"
        accept="video/*,image/*"
        className="hidden"
        onChange={e => {
          handlePipUpload(e);
          e.target.value = '';
        }}
      />

      {/* Conteneur DOM persistant hors champ pour que WebView Android ne coupe pas le son ni le décodage des médias */}
      <div
        ref={mediaPoolContainerRef}
        className="fixed -left-[9999px] top-0 w-4 h-4 opacity-[0.01] pointer-events-none overflow-hidden"
        aria-hidden="true"
      />

      {/* HAUT : Header Compact */}
      <header className="h-12 px-4 border-b border-white/10 flex items-center justify-between flex-shrink-0 bg-[#121018]">
        <button
          onClick={async () => {
            setIsPlaying(false);
            writeActiveSession(false, '', 0);
            await saveCurrentProjectAsDraft(true);
            setScreen('home');
          }}
          className="p-1.5 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white transition cursor-pointer"
          title="Sauvegarder brouillon et retour à l'accueil"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="flex items-center space-x-2">
          <img
            src="./assets/aistudio/image_16e1c57__1__b760be5b.jpg"
            alt="VoxArt Pro"
            className="w-6 h-6 rounded-lg object-cover border border-[#D4AF37]/40"
          />
          <span className="font-extrabold text-sm tracking-wider bg-gradient-to-r from-white via-[#D4AF37] to-[#C86D51] bg-clip-text text-transparent">
            VOXART PRO
          </span>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={toggleAutoSave}
            className={`px-2.5 py-1.5 rounded-xl border text-[10px] font-bold flex items-center space-x-1 transition cursor-pointer ${
              autoSaveEnabled
                ? 'bg-[#D4AF37]/15 border-[#D4AF37]/50 text-[#D4AF37]'
                : 'bg-white/5 border-white/10 text-slate-400'
            }`}
            title="Enregistrement automatique continu (reprise directe à la réouverture)"
          >
            <Save className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{autoSaveEnabled ? 'Auto ON' : 'Auto OFF'}</span>
          </button>

          <button
            onClick={handleExportProject}
            disabled={isExporting}
            className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#C86D51] text-[#0B0A0F] font-bold text-xs uppercase tracking-wider flex items-center space-x-1.5 hover:brightness-110 active:scale-95 transition shadow-md shadow-[#D4AF37]/20 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exporter</span>
          </button>
        </div>
      </header>

      {/* MILIEU : Lecteur / Canvas Central (conserve toujours l'espace de travail) */}
      <main className="flex-1 min-h-[180px] flex items-center justify-center p-2.5 relative bg-[#0B0A0F]">
        <div className="relative h-full max-w-full flex items-center justify-center">
          <canvas
            ref={canvasRef}
            width={canvasSize.width}
            height={canvasSize.height}
            style={{ aspectRatio: `${canvasSize.width} / ${canvasSize.height}` }}
            onPointerDown={e => {
              const canvas = canvasRef.current;
              if (!canvas) return;
              const visibleTexts = texts.filter(t => currentTime >= t.startTime && currentTime <= t.endTime);
              const hit = hitTestTextOnCanvas(canvas, visibleTexts, selectedTextId, e.clientX, e.clientY, true);
              if (hit) {
                e.stopPropagation();
                if (isPlaying) setIsPlaying(false);
                const wasAlreadySelected = selectedTextId === hit.txt.id;
                setSelectedTextId(hit.txt.id);
                setSelectedPipId(null);
                setActivePipPanel(null);
                setSelectedAudioId(null);
                setActiveAudioPanel(null);
                canvasTextDragRef.current = {
                  target: 'main',
                  id: hit.txt.id,
                  mode: hit.mode,
                  wasAlreadySelected,
                  startClientX: e.clientX,
                  startClientY: e.clientY,
                  startCx: hit.cx,
                  startCy: hit.cy,
                  centerX: hit.centerX,
                  centerY: hit.centerY,
                  origXPercent: hit.txt.xPercent ?? 50,
                  origYPercent: hit.txt.yPercent,
                  origSize: hit.txt.size,
                  origRotation: hit.txt.rotation ?? 0,
                  startDist: Math.hypot(hit.cx - hit.centerX, hit.cy - hit.centerY),
                  moved: false,
                  historyPushed: false,
                };
                return;
              }

              const pipHit = hitTestPipOnCanvas(canvas, e.clientX, e.clientY);
              if (pipHit) {
                e.stopPropagation();
                if (isPlaying) setIsPlaying(false);
                setSelectedPipId(pipHit.pip.id);
                setSelectedTextId(null);
                setSelectedAudioId(null);
                setActiveAudioPanel(null);
                canvasPipDragRef.current = {
                  id: pipHit.pip.id,
                  mode: pipHit.mode,
                  startClientX: e.clientX,
                  startClientY: e.clientY,
                  startCx: pipHit.cx,
                  startCy: pipHit.cy,
                  centerX: pipHit.centerX,
                  centerY: pipHit.centerY,
                  origXPercent: pipHit.pip.xPercent,
                  origYPercent: pipHit.pip.yPercent,
                  origScale: pipHit.pip.scale,
                  origRotation: pipHit.pip.rotation,
                  startDist: Math.hypot(pipHit.cx - pipHit.centerX, pipHit.cy - pipHit.centerY),
                  moved: false,
                  historyPushed: false,
                };
                return;
              }

              if (selectedTextId || selectedPipId) {
                setSelectedTextId(null);
                setSelectedPipId(null);
                setActivePipPanel(null);
              } else {
                handleTogglePlay();
              }
            }}
            className="max-h-full max-w-full object-contain rounded-xl border border-white/10 shadow-2xl bg-black touch-none cursor-pointer"
          />
          {!isPlaying && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-12 h-12 rounded-full bg-black/55 backdrop-blur-sm border border-[#D4AF37]/60 flex items-center justify-center shadow-lg">
                <Play className="w-5 h-5 text-[#D4AF37] ml-0.5 fill-current" />
              </div>
            </div>
          )}
        </div>
      </main>

      {/* TIROIR CONTEXTUEL COMPACT */}
      {activeTool && (
        <div className="mx-3 mb-1.5 p-2.5 rounded-2xl bg-[#16131F] border border-white/10 shadow-2xl flex-shrink-0">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#D4AF37]">
              {activeTool === 'toile' && 'Format Toile'}
              {activeTool === 'audio' && `Audio / Voix Off (insertion à ${formatTime(currentTime, true)})`}
              {activeTool === 'sticker' && `Stickers (insertion à ${formatTime(currentTime, true)})`}
              {activeTool === 'texte' && `Texte (insertion à ${formatTime(currentTime, true)})`}
              {activeTool === 'pip' && `Incrustation PIP (insertion à ${formatTime(currentTime, true)})`}
              {activeTool === 'vitesse' && `Vitesse du clip (${activeClip?.speed ?? 1}x)`}
              {activeTool === 'regler' && `Réglages Couleur (${activeClip?.name || 'Clip'})`}
              {activeTool === 'effet' && `Effets Spéciaux (${activeClip?.name || 'Clip'})`}
              {activeTool === 'filtre' && 'Filtres Cinéma'}
              {activeTool === 'detoure' && (selectedPip ? `Détourage PIP : ${selectedPip.name}` : `Détourage Clip : ${activeClip?.name || 'Clip'}`)}
              {activeTool === 'basculer' && `Basculer & Pivoter (${activeClip?.name || 'Clip'})`}
              {activeTool === 'transition' && 'Transitions entre clips'}
            </span>
            <button onClick={() => setActiveTool(null)} className="text-slate-400 hover:text-white p-0.5 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>

          {activeTool === 'toile' && (
            <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar">
              {(['9:16', '16:9', '1:1', '4:5'] as AspectRatioType[]).map(r => (
                <button
                  key={r}
                  onClick={() => {
                    pushHistory();
                    setAspectRatio(r);
                  }}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    aspectRatio === r
                      ? 'bg-[#D4AF37] text-[#0B0A0F]'
                      : 'bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          )}

          {activeTool === 'pip' && (
            <div className="space-y-2">
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => pipInputRef.current?.click()}
                  className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#C86D51] text-[#0B0A0F] font-bold text-xs flex items-center space-x-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Ajouter Photo / Vidéo PIP</span>
                </button>
                <span className="text-[10px] text-slate-400">
                  Glisser, redimensionner (↘) et pivoter (↻) sur l’écran
                </span>
              </div>
              {pipItems.length > 0 && (
                <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar pt-0.5">
                  {pipItems.map(p => (
                    <div
                      key={p.id}
                      onClick={() => {
                        setSelectedPipId(p.id);
                        setSelectedTextId(null);
                        setSelectedAudioId(null);
                        setCurrentTime(p.startTime);
                        setActiveTool(null);
                      }}
                      className={`text-[11px] px-2.5 py-1 rounded-xl border flex items-center space-x-2 flex-shrink-0 cursor-pointer ${
                        selectedPipId === p.id
                          ? 'bg-[#00F0FF]/15 border-[#00F0FF] text-white'
                          : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <span className="truncate max-w-[110px]">{p.name}</span>
                      <span className="text-[10px] font-mono text-[#00F0FF]">{p.startTime}s</span>
                      <button
                        onClick={e => {
                          e.stopPropagation();
                          handleSwitchPipToMain(p.id);
                        }}
                        className="text-[#D4AF37] hover:text-white p-0.5"
                        title="Basculer ce PIP sur la piste principale"
                      >
                        <ArrowDownToLine className="w-3 h-3" />
                      </button>
                      <button
                        onClick={e => {
                          e.stopPropagation();
                          pushHistory();
                          setPipItems(prev => prev.filter(x => x.id !== p.id));
                          if (selectedPipId === p.id) setSelectedPipId(null);
                        }}
                        className="text-red-400 hover:text-red-300"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTool === 'vitesse' && activeClip && (
            <div className="space-y-2">
              <div className="flex items-center space-x-1.5 overflow-x-auto no-scrollbar">
                {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4].map(spd => {
                  const isActive = (activeClip.speed ?? 1) === spd;
                  return (
                    <button
                      key={spd}
                      onClick={() => {
                        pushHistory();
                        setClips(prev =>
                          prev.map(c => {
                            if (c.id !== activeClip.id) return c;
                            const baseDur = c.baseDuration ?? c.duration * (c.speed ?? 1);
                            return {
                              ...c,
                              baseDuration: baseDur,
                              speed: spd,
                              duration: Number(Math.max(0.5, baseDur / spd).toFixed(1)),
                            };
                          })
                        );
                      }}
                      className={`px-2.5 py-1 rounded-xl text-xs font-bold flex-shrink-0 cursor-pointer transition ${
                        isActive ? 'bg-[#D4AF37] text-[#0B0A0F]' : 'bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {spd}x
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center space-x-3 text-[11px]">
                <span className="text-slate-400">Précis</span>
                <input
                  type="range"
                  min={0.25}
                  max={4}
                  step={0.25}
                  value={activeClip.speed ?? 1}
                  onChange={e => {
                    const spd = parseFloat(e.target.value);
                    setClips(prev =>
                      prev.map(c => {
                        if (c.id !== activeClip.id) return c;
                        const baseDur = c.baseDuration ?? c.duration * (c.speed ?? 1);
                        return {
                          ...c,
                          baseDuration: baseDur,
                          speed: spd,
                          duration: Number(Math.max(0.5, baseDur / spd).toFixed(1)),
                        };
                      })
                    );
                  }}
                  className="flex-1 accent-[#D4AF37] h-1 bg-white/10 rounded-lg cursor-pointer"
                />
                <span className="font-mono text-[#D4AF37] w-12 text-right">{activeClip.speed ?? 1}x</span>
              </div>
            </div>
          )}

          {activeTool === 'regler' && activeClip && (() => {
            const adj = activeClip.adjustments ?? DEFAULT_ADJUSTMENTS;
            const updateAdj = (patch: Partial<VideoAdjustments>) => {
              setClips(prev =>
                prev.map(c =>
                  c.id === activeClip.id ? { ...c, adjustments: { ...(c.adjustments ?? DEFAULT_ADJUSTMENTS), ...patch } } : c
                )
              );
            };
            return (
              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
                  {[
                    { key: 'brightness' as const, label: 'Luminosité', min: -50, max: 50, val: adj.brightness },
                    { key: 'contrast' as const, label: 'Contraste', min: -50, max: 50, val: adj.contrast },
                    { key: 'saturation' as const, label: 'Saturation', min: -100, max: 100, val: adj.saturation },
                    { key: 'temperature' as const, label: 'Température', min: -50, max: 50, val: adj.temperature },
                    { key: 'vignette' as const, label: 'Vignette', min: 0, max: 100, val: adj.vignette },
                  ].map(item => (
                    <div key={item.key} className="flex items-center space-x-2">
                      <span className="w-20 text-slate-300 flex-shrink-0">{item.label}</span>
                      <input
                        type="range"
                        min={item.min}
                        max={item.max}
                        step={5}
                        value={item.val}
                        onChange={e => updateAdj({ [item.key]: parseInt(e.target.value, 10) })}
                        className="flex-1 accent-[#D4AF37] h-1 bg-white/10 rounded-lg cursor-pointer"
                      />
                      <span className="font-mono text-[#D4AF37] w-8 text-right">{item.val}</span>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-end space-x-2 pt-0.5">
                  <button
                    onClick={() => {
                      pushHistory();
                      updateAdj(DEFAULT_ADJUSTMENTS);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[10px] font-semibold text-slate-300 cursor-pointer"
                  >
                    Réinitialiser
                  </button>
                  <button
                    onClick={() => {
                      pushHistory();
                      setClips(prev => prev.map(c => ({ ...c, adjustments: { ...adj } })));
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#D4AF37]/20 border border-[#D4AF37]/50 text-[10px] font-bold text-[#D4AF37] cursor-pointer"
                  >
                    Appliquer à tous
                  </button>
                </div>
              </div>
            );
          })()}

          {activeTool === 'effet' && activeClip && (
            <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'none', label: 'Aucun' },
                  { id: 'glitch', label: 'Glitch' },
                  { id: 'vhs', label: 'VHS Rétro' },
                  { id: 'blur', label: 'Flou Ciné' },
                  { id: 'zoomPulse', label: 'Zoom Pulse' },
                  { id: 'shake', label: 'Tremblement' },
                  { id: 'vignette', label: 'Vignette' },
                ] as { id: VideoEffectType; label: string }[]
              ).map(ef => (
                <button
                  key={ef.id}
                  onClick={() => {
                    pushHistory();
                    setClips(prev => prev.map(c => (c.id === activeClip.id ? { ...c, effect: ef.id } : c)));
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex-shrink-0 transition cursor-pointer ${
                    (activeClip.effect ?? 'none') === ef.id
                      ? 'bg-[#D4AF37] text-[#0B0A0F]'
                      : 'bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {ef.label}
                </button>
              ))}
            </div>
          )}

          {activeTool === 'detoure' && (() => {
            const currentMode: VideoCutoutMode = selectedPip
              ? selectedPip.cutoutMode ?? 'none'
              : activeClip?.cutoutMode ?? 'none';
            const currentColor = selectedPip
              ? selectedPip.cutoutColor ?? '#00FF00'
              : activeClip?.cutoutColor ?? '#00FF00';
            const currentTol = selectedPip
              ? selectedPip.cutoutTolerance ?? 45
              : activeClip?.cutoutTolerance ?? 45;
            const applyCutout = (patch: {
              cutoutMode?: VideoCutoutMode;
              cutoutColor?: string;
              cutoutTolerance?: number;
            }) => {
              if (selectedPip) {
                setPipItems(prev => prev.map(p => (p.id === selectedPip.id ? { ...p, ...patch } : p)));
              } else if (activeClip) {
                setClips(prev => prev.map(c => (c.id === activeClip.id ? { ...c, ...patch } : c)));
              }
            };
            return (
              <div className="space-y-2">
                <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar">
                  {(
                    [
                      { id: 'none', label: 'Aucun' },
                      { id: 'chroma', label: 'Chroma Key' },
                      { id: 'lumaDark', label: 'Fond Noir' },
                      { id: 'lumaLight', label: 'Fond Blanc' },
                      { id: 'circle', label: 'Cercle' },
                      { id: 'portrait', label: 'Portrait' },
                      { id: 'cinema', label: 'Cinéma' },
                    ] as { id: VideoCutoutMode; label: string }[]
                  ).map(m => (
                    <button
                      key={m.id}
                      onClick={() => {
                        pushHistory();
                        applyCutout({ cutoutMode: m.id });
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex-shrink-0 transition cursor-pointer ${
                        currentMode === m.id
                          ? 'bg-[#D4AF37] text-[#0B0A0F]'
                          : 'bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                {currentMode === 'chroma' && (
                  <div className="flex items-center space-x-3 text-[11px] flex-wrap gap-y-1.5">
                    <div className="flex items-center space-x-1.5">
                      <span className="text-slate-300">Couleur :</span>
                      {['#00FF00', '#0066FF', '#000000', '#FFFFFF'].map(col => (
                        <button
                          key={col}
                          onClick={() => applyCutout({ cutoutColor: col })}
                          style={{ backgroundColor: col }}
                          className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                            currentColor.toUpperCase() === col ? 'border-[#D4AF37] scale-110' : 'border-white/30'
                          }`}
                        />
                      ))}
                      <input
                        type="color"
                        value={currentColor}
                        onChange={e => applyCutout({ cutoutColor: e.target.value })}
                        className="w-6 h-5 bg-transparent border-0 cursor-pointer"
                      />
                    </div>
                    <div className="flex items-center space-x-2 flex-1 min-w-[140px]">
                      <span className="text-slate-300">Tolérance</span>
                      <input
                        type="range"
                        min={10}
                        max={120}
                        step={5}
                        value={currentTol}
                        onChange={e => applyCutout({ cutoutTolerance: parseInt(e.target.value, 10) })}
                        className="flex-1 accent-[#D4AF37] h-1 bg-white/10 rounded-lg cursor-pointer"
                      />
                      <span className="font-mono text-[#D4AF37] w-7 text-right">{currentTol}</span>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {activeTool === 'basculer' && activeClip && (
            <div className="space-y-2">
              <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar">
                <button
                  onClick={() => {
                    pushHistory();
                    setClips(prev => prev.map(c => (c.id === activeClip.id ? { ...c, flipH: !c.flipH } : c)));
                  }}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center space-x-1.5 cursor-pointer flex-shrink-0 ${
                    activeClip.flipH ? 'bg-[#D4AF37] text-[#0B0A0F]' : 'bg-white/5 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                  <span>Miroir H</span>
                </button>
                <button
                  onClick={() => {
                    pushHistory();
                    setClips(prev => prev.map(c => (c.id === activeClip.id ? { ...c, flipV: !c.flipV } : c)));
                  }}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center space-x-1.5 cursor-pointer flex-shrink-0 ${
                    activeClip.flipV ? 'bg-[#D4AF37] text-[#0B0A0F]' : 'bg-white/5 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <FlipVertical2 className="w-3.5 h-3.5" />
                  <span>Miroir V</span>
                </button>
                <button
                  onClick={() => {
                    pushHistory();
                    setClips(prev =>
                      prev.map(c =>
                        c.id === activeClip.id ? { ...c, rotation: ((c.rotation ?? 0) + 90) % 360 } : c
                      )
                    );
                  }}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center space-x-1.5 bg-white/5 text-slate-200 hover:bg-white/10 cursor-pointer flex-shrink-0"
                >
                  <RotateCw className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Pivoter 90° ({activeClip.rotation ?? 0}°)</span>
                </button>
                <button
                  onClick={() => {
                    pushHistory();
                    setClips(prev =>
                      prev.map(c => (c.id === activeClip.id ? { ...c, flipH: false, flipV: false, rotation: 0 } : c))
                    );
                  }}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/5 text-slate-400 hover:text-white cursor-pointer flex-shrink-0"
                >
                  Réinitialiser
                </button>
              </div>

              <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar pt-1 border-t border-white/5">
                <button
                  onClick={() => handleSwitchClipToPip(activeClip.id)}
                  disabled={activeClip.type === 'blank' && clips.length === 1}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 bg-[#00F0FF]/15 border border-[#00F0FF]/45 text-[#00F0FF] hover:bg-[#00F0FF]/25 cursor-pointer flex-shrink-0 disabled:opacity-40"
                >
                  <ArrowUpFromLine className="w-3.5 h-3.5" />
                  <span>Basculer ce clip en PIP</span>
                </button>

                {pipItems.length > 0 && (
                  <button
                    onClick={() => handleSwitchPipToMain((selectedPip ?? pipItems[0]).id)}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 bg-[#D4AF37]/15 border border-[#D4AF37]/45 text-[#D4AF37] hover:bg-[#D4AF37]/25 cursor-pointer flex-shrink-0"
                  >
                    <ArrowDownToLine className="w-3.5 h-3.5" />
                    <span>Basculer {(selectedPip ?? pipItems[0]).name.slice(0, 14)} sur Piste principale</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {activeTool === 'transition' && (() => {
            if (clips.length < 2) {
              return (
                <p className="text-xs text-slate-400 py-1">
                  Ajoutez ou divisez au moins 2 médias sur la piste principale pour configurer une transition entre eux.
                </p>
              );
            }
            const rawIdx = clips.findIndex(c => c.id === (transitionTargetClipId || selectedClipId));
            const targetIdx = rawIdx >= 1 ? rawIdx : 1;
            const prevC = clips[targetIdx - 1];
            const targetC = clips[targetIdx];
            const curTrans: VideoTransitionType = targetC.transitionIn ?? 'none';
            const curTransDur = targetC.transitionDuration ?? 0.6;
            const junctionTime = clips.slice(0, targetIdx).reduce((acc, c) => acc + c.duration, 0);

            return (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px] flex-wrap">
                  <div className="flex items-center space-x-1.5">
                    <button
                      onClick={() => {
                        const prevIdx = targetIdx > 1 ? targetIdx - 1 : clips.length - 1;
                        setTransitionTargetClipId(clips[prevIdx].id);
                        setSelectedClipId(clips[prevIdx].id);
                      }}
                      className="p-1 rounded bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
                      title="Jonction précédente"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-slate-300 font-semibold truncate max-w-[200px]">
                      {prevC.name.slice(0, 12)} ↔ {targetC.name.slice(0, 12)}
                    </span>
                    <button
                      onClick={() => {
                        const nextIdx = targetIdx < clips.length - 1 ? targetIdx + 1 : 1;
                        setTransitionTargetClipId(clips[nextIdx].id);
                        setSelectedClipId(clips[nextIdx].id);
                      }}
                      className="p-1 rounded bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
                      title="Jonction suivante"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center space-x-1.5">
                    <button
                      onClick={() => {
                        setIsPlaying(false);
                        setCurrentTime(Math.max(0, Number((junctionTime - 0.3).toFixed(1))));
                        setTimeout(() => setIsPlaying(true), 40);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[10px] font-bold text-white flex items-center space-x-1 cursor-pointer"
                    >
                      <Play className="w-3 h-3 fill-current text-[#D4AF37]" />
                      <span>Aperçu</span>
                    </button>
                    <button
                      onClick={() => {
                        pushHistory();
                        setClips(prev =>
                          prev.map((c, idx) =>
                            idx === 0 ? c : { ...c, transitionIn: curTrans, transitionDuration: curTransDur }
                          )
                        );
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#D4AF37]/20 border border-[#D4AF37]/50 text-[10px] font-bold text-[#D4AF37] cursor-pointer"
                    >
                      Appliquer à tous
                    </button>
                  </div>
                </div>

                <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar">
                  {TRANSITION_OPTIONS.map(tr => (
                    <button
                      key={tr.id}
                      onClick={() => {
                        pushHistory();
                        setClips(prev =>
                          prev.map(c =>
                            c.id === targetC.id
                              ? { ...c, transitionIn: tr.id, transitionDuration: curTransDur }
                              : c
                          )
                        );
                        setCurrentTime(Number(Math.min(totalDuration, junctionTime + 0.15).toFixed(1)));
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex-shrink-0 transition cursor-pointer ${
                        curTrans === tr.id
                          ? 'bg-[#D4AF37] text-[#0B0A0F]'
                          : 'bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {tr.label}
                    </button>
                  ))}
                </div>

                {curTrans !== 'none' && (
                  <div className="flex items-center space-x-2 text-[10px]">
                    <span className="text-slate-400">Durée :</span>
                    {[0.3, 0.6, 0.9, 1.2].map(d => (
                      <button
                        key={d}
                        onClick={() => {
                          pushHistory();
                          setClips(prev =>
                            prev.map(c => (c.id === targetC.id ? { ...c, transitionDuration: d } : c))
                          );
                        }}
                        className={`px-2 py-0.5 rounded-lg font-mono font-bold cursor-pointer ${
                          curTransDur === d ? 'bg-[#D4AF37] text-[#0B0A0F]' : 'bg-white/5 text-slate-300'
                        }`}
                      >
                        {d}s
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {activeTool === 'filtre' && (
            <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar">
              {[
                { id: 'normal', label: 'Normal' },
                { id: 'goldVintage', label: 'Or Studio' },
                { id: 'neonCyan', label: 'Néon Cyan' },
                { id: 'cyberpunk', label: 'Cyberpunk' },
                { id: 'noir', label: 'Noir' },
                { id: 'highContrast', label: 'Contraste' },
              ].map(f => (
                <button
                  key={f.id}
                  onClick={() => {
                    pushHistory();
                    setActiveFilter(f.id as VideoFilterType);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex-shrink-0 transition cursor-pointer ${
                    activeFilter === f.id
                      ? 'bg-[#D4AF37] text-[#0B0A0F]'
                      : 'bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}

          {activeTool === 'sticker' && (
            <div className="space-y-1.5">
              <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar">
                {STICKER_OPTIONS.map(st => (
                  <button
                    key={st}
                    onClick={() => {
                      pushHistory();
                      const startAt = Number(currentTime.toFixed(1));
                      setStickers(prev => [
                        ...prev,
                        {
                          id: 'stk-' + Date.now(),
                          content: st,
                          xPercent: 50,
                          yPercent: 25 + (prev.length % 3) * 18,
                          size: st.length > 3 ? 22 : 52,
                          startTime: startAt,
                          endTime: Math.min(totalDuration, Number((startAt + 4).toFixed(1))),
                        },
                      ]);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/15 text-sm font-bold flex-shrink-0 cursor-pointer"
                  >
                    {st}
                  </button>
                ))}
              </div>
              {stickers.length > 0 && (
                <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar pt-1">
                  {stickers.map(s => (
                    <span
                      key={s.id}
                      onClick={() => {
                        pushHistory();
                        setStickers(prev => prev.filter(x => x.id !== s.id));
                      }}
                      className="text-[10px] bg-red-500/15 text-red-300 px-2 py-0.5 rounded-lg cursor-pointer flex items-center space-x-1 flex-shrink-0"
                    >
                      <span>{s.content} ({s.startTime}s-{s.endTime}s)</span>
                      <X className="w-3 h-3" />
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTool === 'texte' && (
            <div className="space-y-2">
              {/* Ligne 1 : Saisie + Bouton Valider TOUJOURS visible */}
              <div className="flex items-center space-x-2">
                <input
                  type="text"
                  value={newTextValue}
                  onChange={e => setNewTextValue(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && newTextValue.trim()) {
                      pushHistory();
                      const startAt = Number(Math.min(Math.max(0, totalDuration - 0.5), currentTime).toFixed(1));
                      const newId = 'txt-' + Date.now();
                      setTexts(prev => [
                        ...prev,
                        {
                          id: newId,
                          text: newTextValue.trim(),
                          color: newTextColor,
                          size: 36,
                          xPercent: 50,
                          yPercent: 78,
                          bgStyle: newTextBgStyle,
                          startTime: startAt,
                          endTime: Math.min(totalDuration, Number((startAt + newTextDuration).toFixed(1))),
                        },
                      ]);
                      setSelectedTextId(newId);
                      setNewTextValue('');
                      setActiveTool(null);
                    }
                  }}
                  placeholder="Écrire un texte ici..."
                  className="min-w-0 flex-1 bg-black/45 border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#D4AF37]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newTextValue.trim()) return;
                    pushHistory();
                    const startAt = Number(Math.min(Math.max(0, totalDuration - 0.5), currentTime).toFixed(1));
                    const newId = 'txt-' + Date.now();
                    setTexts(prev => [
                      ...prev,
                      {
                        id: newId,
                        text: newTextValue.trim(),
                        color: newTextColor,
                        size: 36,
                        xPercent: 50,
                        yPercent: 78,
                        bgStyle: newTextBgStyle,
                        startTime: startAt,
                        endTime: Math.min(totalDuration, Number((startAt + newTextDuration).toFixed(1))),
                      },
                    ]);
                    setSelectedTextId(newId);
                    setNewTextValue('');
                    setActiveTool(null);
                  }}
                  disabled={!newTextValue.trim()}
                  className="flex-shrink-0 px-4 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#C86D51] text-[#0B0A0F] font-extrabold text-xs flex items-center space-x-1.5 shadow-md shadow-[#D4AF37]/20 cursor-pointer disabled:opacity-45"
                >
                  <Check className="w-4 h-4 stroke-[2.75]" />
                  <span>Valider</span>
                </button>
              </div>

              {/* Ligne 2 : Couleurs, Style rapide & Durée par défaut modifiable */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center space-x-1.5 flex-wrap">
                  {TEXT_COLORS.slice(0, 6).map(c => (
                    <button
                      key={c}
                      onClick={() => setNewTextColor(c)}
                      style={{ backgroundColor: c }}
                      className={`w-5 h-5 rounded-full border-2 cursor-pointer ${newTextColor === c ? 'border-white scale-110' : 'border-white/20'}`}
                    />
                  ))}
                  <label
                    className="w-5 h-5 rounded-full border border-white/40 cursor-pointer overflow-hidden flex items-center justify-center"
                    style={{ background: 'conic-gradient(red, yellow, lime, cyan, blue, magenta, red)' }}
                    title="Couleur personnalisée"
                  >
                    <input
                      type="color"
                      value={newTextColor}
                      onChange={e => setNewTextColor(e.target.value)}
                      className="opacity-0 w-0 h-0"
                    />
                  </label>
                </div>

                <div className="flex items-center space-x-1.5">
                  <div className="flex items-center space-x-1 bg-black/35 border border-white/10 rounded-lg px-1.5 py-0.5 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setNewTextDuration(d => Math.max(0.5, Number((d - 0.5).toFixed(1))))}
                      className="px-1 text-slate-300 hover:text-white font-bold cursor-pointer"
                      title="Réduire la durée par défaut"
                    >
                      -
                    </button>
                    <span className="font-mono text-[#D4AF37] font-bold px-0.5">{newTextDuration}s</span>
                    <button
                      type="button"
                      onClick={() => setNewTextDuration(d => Math.min(totalDuration, Number((d + 0.5).toFixed(1))))}
                      className="px-1 text-slate-300 hover:text-white font-bold cursor-pointer"
                      title="Augmenter la durée par défaut"
                    >
                      +
                    </button>
                  </div>

                  <div className="flex items-center space-x-1">
                    {[
                      { id: 'none', label: 'Simple' },
                      { id: 'dark', label: 'Ombre' },
                      { id: 'gold', label: 'Or' },
                    ].map(st => (
                      <button
                        key={st.id}
                        onClick={() => setNewTextBgStyle(st.id as TextBgStyleType)}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold cursor-pointer ${
                          newTextBgStyle === st.id ? 'bg-[#D4AF37] text-[#0B0A0F]' : 'bg-white/5 text-slate-300'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {texts.length > 0 && (
                <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar pt-0.5">
                  {texts.map(t => {
                    const isSel = selectedTextId === t.id;
                    return (
                      <div
                        key={t.id}
                        onClick={() => {
                          setSelectedTextId(t.id);
                          setIsPlaying(false);
                          setCurrentTime(t.startTime);
                          setEditingTextDraft({ ...t });
                        }}
                        className={`text-[11px] px-2.5 py-1 rounded-xl cursor-pointer flex items-center space-x-2 flex-shrink-0 border transition ${
                          isSel
                            ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-white'
                            : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        <span className="truncate max-w-[100px] font-medium">{t.text}</span>
                        <span className="text-[#D4AF37] font-mono text-[10px]">{t.startTime}s</span>
                        <button
                          onClick={e => {
                            e.stopPropagation();
                            setSelectedTextId(t.id);
                            setIsPlaying(false);
                            setCurrentTime(t.startTime);
                            setEditingTextDraft({ ...t });
                          }}
                          className="px-2 py-0.5 rounded-lg bg-[#D4AF37] text-[#0B0A0F] font-bold text-[10px] flex items-center space-x-1 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Modifier</span>
                        </button>
                        <button
                          onClick={e => {
                            e.stopPropagation();
                            pushHistory();
                            setTexts(prev => prev.filter(x => x.id !== t.id));
                            if (selectedTextId === t.id) setSelectedTextId(null);
                          }}
                          className="text-red-400 hover:text-red-300 p-0.5 cursor-pointer"
                          title="Supprimer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTool === 'audio' && (
            <div className="space-y-2">
              <div className="flex items-center space-x-2">
                <label className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold flex items-center space-x-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Musique</span>
                  <input
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={e => {
                      handleAudioUpload(e);
                      e.target.value = '';
                      setActiveTool(null);
                    }}
                  />
                </label>

                <button
                  onClick={toggleMicRecording}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center space-x-1.5 cursor-pointer ${
                    isRecordingMic ? 'bg-red-600 text-white animate-pulse' : 'bg-white/5 hover:bg-white/10 text-red-400'
                  }`}
                >
                  {isRecordingMic ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  <span>{isRecordingMic ? 'Stop' : 'Voix Off'}</span>
                </button>

                <button
                  onClick={() => setShowAiModal(true)}
                  className="px-3 py-1.5 rounded-xl bg-purple-500/20 text-purple-300 text-xs font-semibold flex items-center space-x-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Script IA</span>
                </button>
              </div>

              {audioTracks.map(track => (
                <div key={track.id} className="flex items-center space-x-2 bg-black/30 px-2.5 py-1.5 rounded-xl">
                  <Music className="w-3.5 h-3.5 text-[#D4AF37] flex-shrink-0" />
                  <span className="text-[11px] truncate w-28">{track.name}</span>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={track.volume}
                    onChange={e => {
                      const val = parseFloat(e.target.value);
                      setAudioTracks(prev => prev.map(t => (t.id === track.id ? { ...t, volume: val } : t)));
                    }}
                    className="flex-1 accent-[#D4AF37] h-1 bg-slate-700 rounded-lg cursor-pointer"
                  />
                  <button
                    onClick={() => {
                      pushHistory();
                      setAudioTracks(prev => prev.filter(t => t.id !== track.id));
                    }}
                    className="text-slate-400 hover:text-red-400 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* BARRE DE LECTURE + OUTILS + TIMELINE AVEC CURSEUR DE POSITION VISIBLE */}
      <footer className="flex-shrink-0 bg-[#121018] border-t border-white/10 flex flex-col">
        {/* Barre de lecture : Annuler, Rétablir, Play/Pause, Timecode */}
        <div className="h-10 px-4 flex items-center justify-between border-b border-white/5">
          <div className="flex items-center space-x-2">
            <button
              onClick={handleUndo}
              disabled={past.length === 0}
              className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 disabled:opacity-30 cursor-pointer"
              title="Annuler"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              onClick={handleRedo}
              disabled={future.length === 0}
              className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 disabled:opacity-30 cursor-pointer"
              title="Rétablir"
            >
              <Redo2 className="w-4 h-4" />
            </button>
          </div>

          <button
            onClick={handleTogglePlay}
            className="w-8 h-8 rounded-full bg-white text-[#0B0A0F] flex items-center justify-center hover:scale-105 transition shadow-md cursor-pointer"
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
          </button>

          <span className="text-[11px] font-mono text-[#D4AF37] font-bold">
            {formatTime(currentTime, true)} <span className="text-slate-500 font-normal">/ {formatTime(totalDuration, true)}</span>
          </span>
        </div>

        {/* Panneau compact Volume / Fondu pour l'audio sélectionné */}
        {selectedAudio && activeAudioPanel === 'volume' && (
          <div className="px-3 py-2 bg-[#16131F] border-b border-white/10 flex items-center space-x-3 text-[11px]">
            <button
              onClick={() => {
                pushHistory();
                setAudioTracks(prev =>
                  prev.map(t => (t.id === selectedAudio.id ? { ...t, muted: !t.muted } : t))
                );
              }}
              className={`p-1.5 rounded-lg border cursor-pointer flex-shrink-0 ${
                selectedAudio.muted
                  ? 'bg-red-500/20 border-red-500/40 text-red-400'
                  : 'bg-[#D4AF37]/15 border-[#D4AF37]/40 text-[#D4AF37]'
              }`}
              title={selectedAudio.muted ? 'Réactiver le son' : 'Couper le son'}
            >
              {selectedAudio.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            <span className="text-slate-300 font-semibold flex-shrink-0">Volume</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={selectedAudio.muted ? 0 : selectedAudio.volume}
              onChange={e => {
                const vol = parseFloat(e.target.value);
                setAudioTracks(prev =>
                  prev.map(t => (t.id === selectedAudio.id ? { ...t, volume: vol, muted: vol === 0 } : t))
                );
              }}
              className="flex-1 accent-[#D4AF37] h-1 bg-white/10 rounded-lg cursor-pointer"
            />
            <span className="font-mono text-[#D4AF37] w-10 text-right">
              {selectedAudio.muted ? '0%' : `${Math.round(selectedAudio.volume * 100)}%`}
            </span>
            <button onClick={() => setActiveAudioPanel(null)} className="text-slate-400 hover:text-white p-0.5 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {selectedAudio && activeAudioPanel === 'fade' && (
          <div className="px-3 py-2 bg-[#16131F] border-b border-white/10 space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-[#D4AF37] font-bold uppercase tracking-wider text-[10px]">
                Effet Fondu (Début & Fin)
              </span>
              <button onClick={() => setActiveAudioPanel(null)} className="text-slate-400 hover:text-white p-0.5 cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex items-center space-x-2">
                <span className="text-slate-300 flex-shrink-0">Début</span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0.5, Number(Math.min(5, selectedAudio.duration / 2).toFixed(1)))}
                  step={0.5}
                  value={selectedAudio.fadeIn ?? 0}
                  onChange={e => {
                    const val = parseFloat(e.target.value);
                    setAudioTracks(prev => prev.map(t => (t.id === selectedAudio.id ? { ...t, fadeIn: val } : t)));
                  }}
                  className="flex-1 accent-[#D4AF37] h-1 bg-white/10 rounded-lg cursor-pointer"
                />
                <span className="font-mono text-[#D4AF37] w-8 text-right">{selectedAudio.fadeIn ?? 0}s</span>
              </div>
              <div className="flex items-center space-x-2">
                <span className="text-slate-300 flex-shrink-0">Fin</span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0.5, Number(Math.min(5, selectedAudio.duration / 2).toFixed(1)))}
                  step={0.5}
                  value={selectedAudio.fadeOut ?? 0}
                  onChange={e => {
                    const val = parseFloat(e.target.value);
                    setAudioTracks(prev => prev.map(t => (t.id === selectedAudio.id ? { ...t, fadeOut: val } : t)));
                  }}
                  className="flex-1 accent-[#D4AF37] h-1 bg-white/10 rounded-lg cursor-pointer"
                />
                <span className="font-mono text-[#D4AF37] w-8 text-right">{selectedAudio.fadeOut ?? 0}s</span>
              </div>
            </div>
          </div>
        )}

        {selectedAudio && activeAudioPanel === 'position' && (
          <div className="px-3 py-2 bg-[#16131F] border-b border-white/10 space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#D4AF37] font-bold uppercase tracking-wider text-[10px]">
                Positionner ({selectedAudio.startTime}s • Piste {(selectedAudio.lane ?? 0) + 1})
              </span>
              <div className="flex items-center space-x-1.5">
                <button
                  onClick={() => {
                    pushHistory();
                    const clamped = Math.max(0, Math.min(Math.max(0, totalDuration - 0.3), Number(currentTime.toFixed(1))));
                    setAudioTracks(prev => prev.map(t => (t.id === selectedAudio.id ? { ...t, startTime: clamped } : t)));
                  }}
                  className="px-2 py-0.5 rounded-lg bg-[#D4AF37] text-[#0B0A0F] font-bold text-[10px] cursor-pointer"
                  title="Positionner au curseur blanc"
                >
                  Au curseur ({formatTime(currentTime, true)})
                </button>
                <button onClick={() => setActiveAudioPanel(null)} className="text-slate-400 hover:text-white p-0.5 cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <span className="text-slate-300 flex-shrink-0">Temps</span>
              <input
                type="range"
                min={0}
                max={Math.max(0.5, Number((totalDuration - Math.min(0.4, selectedAudio.duration)).toFixed(1)))}
                step={0.1}
                value={selectedAudio.startTime}
                onChange={e => {
                  const val = Number(parseFloat(e.target.value).toFixed(1));
                  setAudioTracks(prev => prev.map(t => (t.id === selectedAudio.id ? { ...t, startTime: val } : t)));
                }}
                className="flex-1 accent-[#D4AF37] h-1 bg-white/10 rounded-lg cursor-pointer"
              />
              <div className="flex items-center space-x-1 flex-shrink-0">
                {Array.from({ length: Math.max(2, audioTracks.reduce((m, t) => Math.max(m, (t.lane ?? 0) + 1), 1) + 1) }).map((_, lIdx) => (
                  <button
                    key={lIdx}
                    onClick={() => {
                      pushHistory();
                      setAudioTracks(prev => prev.map(t => (t.id === selectedAudio.id ? { ...t, lane: lIdx } : t)));
                    }}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                      (selectedAudio.lane ?? 0) === lIdx
                        ? 'bg-[#D4AF37] text-[#0B0A0F]'
                        : 'bg-white/10 text-slate-300 hover:bg-white/20'
                    }`}
                  >
                    P{lIdx + 1}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-[9px] text-slate-400">
              Astuce : maintenez l&apos;appui long sur ce bloc audio pour le glisser directement à l&apos;endroit choisi (temps &amp; piste).
            </p>
          </div>
        )}

        {/* Panneau compact Opacité & Durée pour le PIP sélectionné */}
        {selectedPip && activePipPanel === 'opacity' && (
          <div className="px-3 py-2 bg-[#16131F] border-b border-white/10 space-y-1.5 text-[11px]">
            <div className="flex items-center space-x-3">
              <span className="text-slate-300 font-semibold w-16 flex-shrink-0">Opacité</span>
              <input
                type="range"
                min={10}
                max={100}
                step={5}
                value={Math.round(selectedPip.opacity * 100)}
                onChange={e => {
                  const op = parseInt(e.target.value, 10) / 100;
                  setPipItems(prev => prev.map(p => (p.id === selectedPip.id ? { ...p, opacity: op } : p)));
                }}
                className="flex-1 accent-[#00F0FF] h-1 bg-white/10 rounded-lg cursor-pointer"
              />
              <span className="font-mono text-[#00F0FF] w-10 text-right">{Math.round(selectedPip.opacity * 100)}%</span>
              <button onClick={() => setActivePipPanel(null)} className="text-slate-400 hover:text-white p-0.5 cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex items-center space-x-3">
              <span className="text-slate-300 font-semibold w-16 flex-shrink-0">Durée</span>
              <input
                type="range"
                min={0.5}
                max={Math.max(1, Number((totalDuration - selectedPip.startTime).toFixed(1)))}
                step={0.5}
                value={Number((selectedPip.endTime - selectedPip.startTime).toFixed(1))}
                onChange={e => {
                  const dur = parseFloat(e.target.value);
                  setPipItems(prev =>
                    prev.map(p =>
                      p.id === selectedPip.id
                        ? { ...p, duration: dur, endTime: Math.min(totalDuration, Number((p.startTime + dur).toFixed(1))) }
                        : p
                    )
                  );
                }}
                className="flex-1 accent-[#00F0FF] h-1 bg-white/10 rounded-lg cursor-pointer"
              />
              <span className="font-mono text-[#00F0FF] w-10 text-right">
                {Number((selectedPip.endTime - selectedPip.startTime).toFixed(1))}s
              </span>
            </div>
          </div>
        )}

        {/* Barre d'outils Icônes (Pro CapCut/InShot) — bascule en options Audio ou PIP dès qu'un élément est sélectionné */}
        {selectedAudio ? (
          <div className="px-2 py-1.5 flex items-center justify-around border-b border-white/5 overflow-x-auto no-scrollbar bg-[#D4AF37]/[0.06]">
            <button
              onClick={() => {
                setSelectedAudioId(null);
                setActiveAudioPanel(null);
              }}
              className="flex flex-col items-center space-y-0.5 px-2 py-1 rounded-xl text-slate-300 hover:text-white transition cursor-pointer flex-shrink-0"
              title="Fermer options audio"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="text-[10px] font-medium">Retour</span>
            </button>

            <button
              onClick={handleSplitSelectedAudio}
              className="flex flex-col items-center space-y-0.5 px-2 py-1 rounded-xl text-slate-200 hover:text-[#D4AF37] transition cursor-pointer flex-shrink-0"
              title="Diviser l'audio au curseur"
            >
              <Scissors className="w-4 h-4" />
              <span className="text-[10px] font-medium">Diviser</span>
            </button>

            <button
              onClick={() => setActiveAudioPanel(p => (p === 'position' ? null : 'position'))}
              className={`flex flex-col items-center space-y-0.5 px-2 py-1 rounded-xl transition cursor-pointer flex-shrink-0 ${
                activeAudioPanel === 'position' ? 'text-[#D4AF37] bg-[#D4AF37]/15' : 'text-slate-200 hover:text-[#D4AF37]'
              }`}
              title="Positionner la piste (ou appui long direct sur la piste)"
            >
              <Move className="w-4 h-4" />
              <span className="text-[10px] font-medium">Position</span>
            </button>

            <button
              onClick={() => setActiveAudioPanel(p => (p === 'volume' ? null : 'volume'))}
              className={`flex flex-col items-center space-y-0.5 px-2 py-1 rounded-xl transition cursor-pointer flex-shrink-0 ${
                activeAudioPanel === 'volume' ? 'text-[#D4AF37] bg-[#D4AF37]/15' : 'text-slate-200 hover:text-[#D4AF37]'
              }`}
              title="Régler le volume"
            >
              {selectedAudio.muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
              <span className="text-[10px] font-medium">Volume</span>
            </button>

            <button
              onClick={() => setActiveAudioPanel(p => (p === 'fade' ? null : 'fade'))}
              className={`flex flex-col items-center space-y-0.5 px-2 py-1 rounded-xl transition cursor-pointer flex-shrink-0 ${
                activeAudioPanel === 'fade' ? 'text-[#D4AF37] bg-[#D4AF37]/15' : 'text-slate-200 hover:text-[#D4AF37]'
              }`}
              title="Effet fondu début et fin"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span className="text-[10px] font-medium">Fondu</span>
            </button>

            <button
              onClick={() => replaceAudioInputRef.current?.click()}
              className="flex flex-col items-center space-y-0.5 px-2 py-1 rounded-xl text-slate-200 hover:text-[#D4AF37] transition cursor-pointer flex-shrink-0"
              title="Remplacer ce fichier audio"
            >
              <RefreshCw className="w-4 h-4" />
              <span className="text-[10px] font-medium">Remplacer</span>
            </button>

            <button
              onClick={() => {
                setSelectedAudioId(null);
                setActiveAudioPanel(null);
                setActiveTool('audio');
              }}
              className="flex flex-col items-center space-y-0.5 px-2 py-1 rounded-xl text-[#D4AF37] hover:bg-[#D4AF37]/15 transition cursor-pointer flex-shrink-0"
              title="Ajouter une autre piste audio"
            >
              <Plus className="w-4 h-4" />
              <span className="text-[10px] font-medium">Ajouter</span>
            </button>

            <button
              onClick={() => {
                pushHistory();
                setAudioTracks(prev => prev.filter(t => t.id !== selectedAudio.id));
                setSelectedAudioId(null);
                setActiveAudioPanel(null);
              }}
              className="flex flex-col items-center space-y-0.5 px-2 py-1 rounded-xl text-red-400 hover:bg-red-500/15 transition cursor-pointer flex-shrink-0"
              title="Supprimer cet audio"
            >
              <Trash2 className="w-4 h-4" />
              <span className="text-[10px] font-medium">Suppr.</span>
            </button>
          </div>
        ) : selectedPip ? (
          <div className="px-2 py-1.5 flex items-center justify-around border-b border-white/5 overflow-x-auto no-scrollbar bg-[#00F0FF]/[0.06]">
            <button
              onClick={() => {
                setSelectedPipId(null);
                setActivePipPanel(null);
                setActiveTool(null);
              }}
              className="flex flex-col items-center space-y-0.5 px-2 py-1 rounded-xl text-slate-300 hover:text-white transition cursor-pointer flex-shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="text-[10px] font-medium">Retour</span>
            </button>

            <button
              onClick={() => setActiveTool(t => (t === 'detoure' ? null : 'detoure'))}
              className={`flex flex-col items-center space-y-0.5 px-2 py-1 rounded-xl transition cursor-pointer flex-shrink-0 ${
                activeTool === 'detoure' ? 'text-[#00F0FF] bg-[#00F0FF]/15' : 'text-slate-200 hover:text-[#00F0FF]'
              }`}
              title="Détourage Chroma Key / Masque sur PIP"
            >
              <Eraser className="w-4 h-4" />
              <span className="text-[10px] font-medium">Détouré</span>
            </button>

            <button
              onClick={() => {
                pushHistory();
                setPipItems(prev => prev.map(p => (p.id === selectedPip.id ? { ...p, flipH: !p.flipH } : p)));
              }}
              className={`flex flex-col items-center space-y-0.5 px-2 py-1 rounded-xl transition cursor-pointer flex-shrink-0 ${
                selectedPip.flipH ? 'text-[#00F0FF] bg-[#00F0FF]/15' : 'text-slate-200 hover:text-[#00F0FF]'
              }`}
              title="Miroir horizontal PIP"
            >
              <FlipHorizontal2 className="w-4 h-4" />
              <span className="text-[10px] font-medium">Miroir</span>
            </button>

            <button
              onClick={() => setActivePipPanel(p => (p === 'opacity' ? null : 'opacity'))}
              className={`flex flex-col items-center space-y-0.5 px-2 py-1 rounded-xl transition cursor-pointer flex-shrink-0 ${
                activePipPanel === 'opacity' ? 'text-[#00F0FF] bg-[#00F0FF]/15' : 'text-slate-200 hover:text-[#00F0FF]'
              }`}
              title="Opacité et durée du PIP"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span className="text-[10px] font-medium">Opacité</span>
            </button>

            <button
              onClick={() => handleSwitchPipToMain(selectedPip.id)}
              className="flex flex-col items-center space-y-0.5 px-2 py-1 rounded-xl text-[#D4AF37] hover:bg-[#D4AF37]/15 transition cursor-pointer flex-shrink-0"
              title="Basculer ce PIP sur la piste principale"
            >
              <ArrowDownToLine className="w-4 h-4" />
              <span className="text-[10px] font-semibold">Piste princ.</span>
            </button>

            <button
              onClick={() => {
                pushHistory();
                setPipItems(prev => prev.filter(p => p.id !== selectedPip.id));
                setSelectedPipId(null);
                setActivePipPanel(null);
              }}
              className="flex flex-col items-center space-y-0.5 px-2 py-1 rounded-xl text-red-400 hover:bg-red-500/15 transition cursor-pointer flex-shrink-0"
              title="Supprimer ce PIP"
            >
              <Trash2 className="w-4 h-4" />
              <span className="text-[10px] font-medium">Suppr.</span>
            </button>
          </div>
        ) : (
          <div className="px-2 py-1.5 flex items-center justify-start sm:justify-around border-b border-white/5 overflow-x-auto no-scrollbar">
            {[
              { id: 'toile', label: 'Toile', icon: Maximize },
              { id: 'audio', label: 'Audio', icon: Music },
              { id: 'texte', label: 'Texte', icon: Type },
              { id: 'sticker', label: 'Sticker', icon: Smile },
              { id: 'pip', label: 'PIP', icon: PictureInPicture2 },
            ].map(tool => {
              const Icon = tool.icon;
              const isOpen = activeTool === tool.id;
              return (
                <button
                  key={tool.id}
                  onClick={() => setActiveTool(isOpen ? null : (tool.id as ActiveToolType))}
                  className={`flex flex-col items-center space-y-0.5 px-2.5 py-1 rounded-xl transition cursor-pointer flex-shrink-0 ${
                    isOpen ? 'text-[#D4AF37] bg-[#D4AF37]/10' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="text-[10px] font-medium">{tool.label}</span>
                </button>
              );
            })}

            <button
              onClick={handleSplitAtPlayhead}
              className="flex flex-col items-center space-y-0.5 px-2.5 py-1 rounded-xl text-slate-300 hover:text-[#D4AF37] transition cursor-pointer flex-shrink-0"
              title="Diviser le clip exactement au curseur blanc"
            >
              <Scissors className="w-4 h-4" />
              <span className="text-[10px] font-medium">Divisé</span>
            </button>

            {[
              { id: 'vitesse', label: 'Vitesse', icon: Gauge },
              { id: 'regler', label: 'Régler', icon: SlidersHorizontal },
              { id: 'effet', label: 'Effet', icon: Sparkles },
              { id: 'filtre', label: 'Filtre', icon: Wand2 },
              { id: 'detoure', label: 'Détouré', icon: Eraser },
              { id: 'basculer', label: 'Basculer', icon: FlipHorizontal2 },
              { id: 'transition', label: 'Transition', icon: ArrowRightLeft },
            ].map(tool => {
              const Icon = tool.icon;
              const isOpen = activeTool === tool.id;
              return (
                <button
                  key={tool.id}
                  onClick={() => setActiveTool(isOpen ? null : (tool.id as ActiveToolType))}
                  className={`flex flex-col items-center space-y-0.5 px-2.5 py-1 rounded-xl transition cursor-pointer flex-shrink-0 ${
                    isOpen ? 'text-[#D4AF37] bg-[#D4AF37]/10' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="text-[10px] font-medium">{tool.label}</span>
                </button>
              );
            })}

            {activeClip && (clips.length > 1 || activeClip.type !== 'blank') && (
              <button
                onClick={() => handleRemoveClip(activeClip.id)}
                className="flex flex-col items-center space-y-0.5 px-2.5 py-1 rounded-xl text-red-400 hover:bg-red-500/15 transition cursor-pointer flex-shrink-0"
                title={`Supprimer « ${activeClip.name} »`}
              >
                <Trash2 className="w-4 h-4" />
                <span className="text-[10px] font-medium">Suppr.</span>
              </button>
            )}

            {selectedText && (
              <>
                <div className="w-px h-6 bg-white/10 mx-0.5 flex-shrink-0" />
                <button
                  onClick={() => {
                    setIsPlaying(false);
                    setCurrentTime(selectedText.startTime);
                    setEditingTextDraft({ ...selectedText });
                  }}
                  className="flex flex-col items-center space-y-0.5 px-2.5 py-1 rounded-xl text-[#D4AF37] bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 transition cursor-pointer flex-shrink-0"
                  title={`Modifier « ${selectedText.text} »`}
                >
                  <Pencil className="w-4 h-4" />
                  <span className="text-[10px] font-semibold">Modifier</span>
                </button>
                <button
                  onClick={() => {
                    pushHistory();
                    setTexts(prev => prev.filter(x => x.id !== selectedText.id));
                    setSelectedTextId(null);
                  }}
                  className="flex flex-col items-center space-y-0.5 px-2 py-1 rounded-xl text-red-400 hover:bg-red-500/15 transition cursor-pointer flex-shrink-0"
                  title="Supprimer le texte sélectionné"
                >
                  <Trash2 className="w-4 h-4" />
                  <span className="text-[10px] font-medium">Suppr.</span>
                </button>
              </>
            )}
          </div>
        )}

        {/* Barre contextuelle : Clip sélectionné (uniquement hors sélection texte, audio ou PIP) */}
        {!selectedText && !selectedAudio && !selectedPip && selectedClip && (
            <div className="px-3 py-1 bg-black/35 flex items-center justify-between gap-2 text-[11px] border-b border-white/5 overflow-x-auto no-scrollbar">
              <span className="text-slate-300 truncate max-w-[120px] font-medium flex-shrink-0">
                {selectedClip.name} ({selectedClip.duration}s)
              </span>
              <div className="flex items-center space-x-1.5 flex-shrink-0">
                <button
                  onClick={() => handleMoveClip(selectedClipIndex, -1)}
                  disabled={selectedClipIndex <= 0}
                  className="p-1 rounded bg-white/5 hover:bg-white/10 disabled:opacity-30 flex-shrink-0 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => handleMoveClip(selectedClipIndex, 1)}
                  disabled={selectedClipIndex >= clips.length - 1}
                  className="p-1 rounded bg-white/5 hover:bg-white/10 disabled:opacity-30 flex-shrink-0 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => {
                    pushHistory();
                    setClips(prev =>
                      prev.map(c =>
                        c.id === selectedClip.id ? { ...c, duration: Math.max(0.5, Number((c.duration - 0.5).toFixed(1))) } : c
                      )
                    );
                  }}
                  className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/10 font-bold flex-shrink-0 cursor-pointer"
                >
                  -0.5s
                </button>
                <button
                  onClick={() => {
                    pushHistory();
                    setClips(prev =>
                      prev.map(c =>
                        c.id === selectedClip.id ? { ...c, duration: Number((c.duration + 0.5).toFixed(1)) } : c
                      )
                    );
                  }}
                  className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/10 font-bold flex-shrink-0 cursor-pointer"
                >
                  +0.5s
                </button>
                <button
                  onClick={() => handleSwitchClipToPip(selectedClip.id)}
                  disabled={selectedClip.type === 'blank' && clips.length === 1}
                  className="px-2 py-0.5 rounded bg-[#00F0FF]/15 border border-[#00F0FF]/40 text-[#00F0FF] hover:bg-[#00F0FF]/25 font-bold flex items-center space-x-1 cursor-pointer disabled:opacity-40 flex-shrink-0"
                  title="Basculer ce clip en superposition PIP"
                >
                  <ArrowUpFromLine className="w-3 h-3" />
                  <span>En PIP</span>
                </button>
                {clips.length >= 2 && (
                  <button
                    onClick={() => {
                      const targetId = selectedClipIndex >= 1 ? selectedClip.id : clips[1].id;
                      setTransitionTargetClipId(targetId);
                      setActiveTool('transition');
                    }}
                    className="px-2 py-0.5 rounded bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#D4AF37] hover:bg-[#D4AF37]/25 font-bold flex items-center space-x-1 cursor-pointer flex-shrink-0"
                    title="Choisir la transition"
                  >
                    <ArrowRightLeft className="w-3 h-3" />
                    <span>Transition</span>
                  </button>
                )}
                {(clips.length > 1 || selectedClip.type !== 'blank') && (
                  <button
                    onClick={() => handleRemoveClip(selectedClip.id)}
                    className="px-2 py-0.5 rounded bg-red-500/20 border border-red-500/40 text-red-300 hover:bg-red-500/30 font-bold flex items-center space-x-1 cursor-pointer flex-shrink-0"
                    title="Supprimer cette vidéo / ce clip"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Suppr.</span>
                  </button>
                )}
              </div>
            </div>
        )}

        {/* BAS : TIMELINE MULTIPITES AVEC RÈGLE TEMPORELLE & CURSEUR DE POSITION VERTICAL */}
        <div className="px-3 py-2 flex items-stretch space-x-2.5">
          {/* Colonne gauche fixe : "+" et "Muet" */}
          <div className="flex items-center space-x-1.5 flex-shrink-0 self-center">
            <button
              onClick={() => {
                setIsPlaying(false);
                setPendingAddMedia(null);
                setAddPreviewPlaying(false);
                setAddPreviewTime(0);
                setShowAddMediaModal(true);
              }}
              className="w-9 h-16 rounded-xl bg-gradient-to-br from-[#D4AF37] to-[#C86D51] text-[#0B0A0F] flex items-center justify-center font-bold shadow-md hover:brightness-110 transition cursor-pointer"
              title="Ajouter une vidéo ou une image (aperçu, rognage & emplacement)"
            >
              <Plus className="w-5 h-5 stroke-[2.5]" />
            </button>

            <button
              onClick={() => setIsVideoMuted(!isVideoMuted)}
              className={`w-11 h-16 rounded-xl border flex flex-col items-center justify-center space-y-1 transition cursor-pointer ${
                isVideoMuted
                  ? 'bg-red-500/15 border-red-500/40 text-red-400'
                  : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
              }`}
            >
              {isVideoMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              <span className="text-[9px] font-semibold">Muet</span>
            </button>
          </div>

          {/* Zone de Timeline InShot : Curseur fixe au centre + Pistes scrollables horizontalement ET verticalement */}
          <div className="flex-1 relative overflow-hidden max-h-[156px] sm:max-h-[192px]">
            {/* CURSEUR DE POSITION VERTICAL FIXE AU CENTRE */}
            <div className="absolute left-1/2 top-0 bottom-0 z-30 pointer-events-none -translate-x-1/2 flex flex-col items-center">
              <div className="w-3.5 h-3.5 bg-[#D4AF37] border-2 border-white rotate-45 -mt-0.5 rounded-[2px] shadow-md shadow-black" />
              <div className="w-0.5 flex-1 bg-white shadow-[0_0_8px_rgba(212,175,55,0.95)]" />
            </div>

            {/* Indicateur flottant pendant le positionnement libre par appui long */}
            {laneDragPreview && (
              <div className="absolute top-1.5 left-2 z-40 pointer-events-none px-2.5 py-0.5 rounded-full bg-[#D4AF37] text-[#0B0A0F] text-[10px] font-extrabold shadow-lg flex items-center space-x-1.5">
                <Move className="w-3 h-3" />
                <span>
                  Position : {laneDragPreview.startTime}s • Piste {laneDragPreview.targetLane + 1}
                </span>
              </div>
            )}

            <div
              ref={timelineScrollRef}
              onScroll={e => {
                if (isProgrammaticScrollRef.current || isPlaying) return;
                const sl = e.currentTarget.scrollLeft;
                if (Math.abs(sl - lastScrollLeftRef.current) < 0.5) return;
                lastScrollLeftRef.current = sl;
                const t = Math.min(totalDuration, Math.max(0, Number((sl / PX_PER_SEC).toFixed(1))));
                setCurrentTime(t);
              }}
              onMouseDown={e => {
                if (isPlaying) setIsPlaying(false);
                dragPanRef.current = {
                  active: true,
                  startX: e.clientX,
                  startY: e.clientY,
                  startScroll: e.currentTarget.scrollLeft,
                  startScrollTop: e.currentTarget.scrollTop,
                  moved: false,
                };
              }}
              onTouchStart={() => {
                if (isPlaying) setIsPlaying(false);
              }}
              className="w-full max-h-[156px] sm:max-h-[192px] overflow-x-auto overflow-y-auto pr-1 select-none cursor-grab active:cursor-grabbing [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar]:h-0 [&::-webkit-scrollbar-thumb]:bg-[#D4AF37]/40 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-track]:bg-transparent"
            >
              <div
                ref={timelineTracksRef}
                style={{
                  paddingLeft: `${Math.floor(timelineViewportWidth / 2)}px`,
                  paddingRight: `${Math.floor(timelineViewportWidth / 2)}px`,
                  width: `${timelineWidthPx + Math.floor(timelineViewportWidth / 2) * 2}px`,
                }}
                className="relative flex flex-col space-y-1 pb-2"
              >
                {/* 1. RÈGLE DE TEMPS (sticky en haut lors du défilement vertical) */}
                <div className="h-5 sticky top-0 z-20 bg-[#121018]/95 backdrop-blur-sm border-b border-white/10">
                  {rulerTicks.map(sec => (
                    <div
                      key={sec}
                      style={{ left: `${sec * PX_PER_SEC}px` }}
                      className="absolute top-0 bottom-0 flex flex-col justify-end"
                    >
                      <span className="text-[9px] font-mono text-slate-400 -translate-x-1/2 pl-1">
                        {sec % 2 === 0 ? `${sec}s` : ''}
                      </span>
                      <div className={`w-px ${sec % 2 === 0 ? 'h-2 bg-slate-400' : 'h-1 bg-slate-600'}`} />
                    </div>
                  ))}
                </div>

                {/* 2. PISTE STICKERS (au-dessus si présente) */}
                {stickers.length > 0 && (
                  <div className="h-5 relative bg-white/[0.02] rounded">
                    {stickers.map(st => (
                      <div
                        key={st.id}
                        onClick={e => {
                          if (dragPanRef.current.moved) return;
                          e.stopPropagation();
                          setActiveTool('sticker');
                        }}
                        style={{
                          left: `${st.startTime * PX_PER_SEC}px`,
                          width: `${Math.max(24, (st.endTime - st.startTime) * PX_PER_SEC)}px`,
                        }}
                        className="absolute top-0.5 bottom-0.5 rounded bg-purple-500/35 border border-purple-400 px-1 flex items-center overflow-hidden cursor-pointer"
                      >
                        <span className="text-[9px] text-white truncate">{st.content}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* 2b. PISTE PIP (Incrustation photo/vidéo si présente) */}
                {pipItems.length > 0 && (
                  <div className="h-6 relative bg-white/[0.02] border border-white/5 rounded">
                    {pipItems.map(pip => {
                      const isSel = selectedPipId === pip.id;
                      const durSec = Number((pip.endTime - pip.startTime).toFixed(1));
                      return (
                        <div
                          key={pip.id}
                          onClick={e => {
                            if (dragPanRef.current.moved) return;
                            e.stopPropagation();
                            setIsPlaying(false);
                            setCurrentTime(pip.startTime);
                            setSelectedPipId(pip.id);
                            setSelectedTextId(null);
                            setSelectedAudioId(null);
                            setActiveAudioPanel(null);
                          }}
                          style={{
                            left: `${pip.startTime * PX_PER_SEC}px`,
                            width: `${Math.max(28, (pip.endTime - pip.startTime) * PX_PER_SEC)}px`,
                          }}
                          className={`absolute top-0.5 bottom-0.5 rounded px-1.5 flex items-center justify-between space-x-1 overflow-hidden cursor-pointer border transition ${
                            isSel
                              ? 'bg-[#00F0FF]/30 border-[#00F0FF] text-white ring-1 ring-[#00F0FF]/70'
                              : 'bg-cyan-500/20 border-cyan-400/50 text-cyan-100 hover:border-[#00F0FF]'
                          }`}
                        >
                          <div className="flex items-center space-x-1 min-w-0">
                            <PictureInPicture2 className="w-3 h-3 text-[#00F0FF] flex-shrink-0" />
                            <span className="text-[9px] font-semibold truncate">{pip.name}</span>
                          </div>
                          <span className="text-[8px] font-mono text-[#00F0FF] flex-shrink-0">{durSec}s</span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* 3. PISTE TEXTE DÉDIÉE EN HAUT DE LA PISTE PRINCIPALE (Durée ajustable par poignées sur la piste) */}
                <div className="h-7 relative bg-white/[0.03] border border-dashed border-white/10 rounded">
                  {texts.length === 0 ? (
                    <span
                      onClick={() => setActiveTool('texte')}
                      className="text-[9px] text-slate-500 px-2 leading-7 cursor-pointer hover:text-[#D4AF37]"
                    >
                      Piste Texte (Légende)
                    </span>
                  ) : (
                    texts.map(txt => {
                      const isSel = selectedTextId === txt.id;
                      const durSec = Number((txt.endTime - txt.startTime).toFixed(1));
                      return (
                        <div
                          key={txt.id}
                          onPointerDown={e => {
                            if (!isSel) return;
                            e.stopPropagation();
                            if (isPlaying) setIsPlaying(false);
                            textDragRef.current = {
                              active: true,
                              id: txt.id,
                              mode: 'move',
                              startX: e.clientX,
                              origStart: txt.startTime,
                              origEnd: txt.endTime,
                              moved: false,
                              historyPushed: false,
                            };
                          }}
                          onMouseDown={e => {
                            if (isSel) e.stopPropagation();
                          }}
                          onClick={e => {
                            if (dragPanRef.current.moved || textDragRef.current?.moved) return;
                            e.stopPropagation();
                            setIsPlaying(false);
                            setCurrentTime(txt.startTime);
                            setSelectedAudioId(null);
                            setActiveAudioPanel(null);
                            setSelectedTextId(txt.id);
                            if (isSel) {
                              setEditingTextDraft({ ...txt });
                            }
                          }}
                          style={{
                            left: `${txt.startTime * PX_PER_SEC}px`,
                            width: `${Math.max(isSel ? 28 : 22, (txt.endTime - txt.startTime) * PX_PER_SEC)}px`,
                          }}
                          className={`absolute top-0.5 bottom-0.5 rounded flex items-center overflow-hidden border transition-colors ${
                            isSel
                              ? 'bg-[#D4AF37] text-[#0B0A0F] border-white ring-2 ring-[#D4AF37]/60 shadow-md z-10 cursor-grab active:cursor-grabbing touch-none'
                              : 'bg-[#C86D51]/75 text-white border-[#D4AF37]/70 hover:bg-[#C86D51] px-1.5 cursor-pointer'
                          }`}
                        >
                          {isSel && (
                            <div
                              onPointerDown={e => {
                                e.stopPropagation();
                                e.preventDefault();
                                if (isPlaying) setIsPlaying(false);
                                textDragRef.current = {
                                  active: true,
                                  id: txt.id,
                                  mode: 'start',
                                  startX: e.clientX,
                                  origStart: txt.startTime,
                                  origEnd: txt.endTime,
                                  moved: false,
                                  historyPushed: false,
                                };
                              }}
                              onMouseDown={e => e.stopPropagation()}
                              onTouchStart={e => e.stopPropagation()}
                              className="w-2.5 h-full bg-white text-[#0B0A0F] flex items-center justify-center cursor-ew-resize flex-shrink-0 touch-none border-r border-black/20"
                              title="Glisser pour ajuster le début"
                            >
                              <div className="w-0.5 h-3 bg-[#0B0A0F] rounded-full" />
                            </div>
                          )}

                          <div className="flex-1 min-w-0 px-1 flex items-center justify-between space-x-1 pointer-events-none">
                            <div className="flex items-center space-x-1 min-w-0">
                              <Type className="w-3 h-3 flex-shrink-0" />
                              <span className="text-[10px] font-bold truncate">{txt.text}</span>
                            </div>
                            {isSel && (
                              <span className="text-[9px] font-mono font-extrabold opacity-80 flex-shrink-0">
                                {durSec}s
                              </span>
                            )}
                          </div>

                          {isSel && (
                            <div
                              onPointerDown={e => {
                                e.stopPropagation();
                                e.preventDefault();
                                if (isPlaying) setIsPlaying(false);
                                textDragRef.current = {
                                  active: true,
                                  id: txt.id,
                                  mode: 'end',
                                  startX: e.clientX,
                                  origStart: txt.startTime,
                                  origEnd: txt.endTime,
                                  moved: false,
                                  historyPushed: false,
                                };
                              }}
                              onMouseDown={e => e.stopPropagation()}
                              onTouchStart={e => e.stopPropagation()}
                              className="w-2.5 h-full bg-white text-[#0B0A0F] flex items-center justify-center cursor-ew-resize flex-shrink-0 touch-none border-l border-black/20"
                              title="Glisser pour ajuster la durée"
                            >
                              <div className="w-0.5 h-3 bg-[#0B0A0F] rounded-full" />
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* 3. PISTE VIDÉO (Pellicule d'images + icônes de transition interactives entre clips) */}
                <div className="flex items-center h-12">
                  {clips.map((clip, cIdx) => {
                    const isSelected = clip.id === selectedClipId;
                    const frames = clip.thumbnails && clip.thumbnails.length > 0 ? clip.thumbnails : [clip.thumbnail];
                    const clipWidthPx = Math.max(36, clip.duration * PX_PER_SEC);
                    const tileCount = Math.max(1, Math.ceil(clipWidthPx / 56));
                    const hasTransition = (clip.transitionIn ?? 'none') !== 'none';
                    const junctionTime = clips.slice(0, cIdx).reduce((acc, c) => acc + c.duration, 0);
                    return (
                      <React.Fragment key={clip.id}>
                        {cIdx > 0 && (
                          <button
                            onClick={e => {
                              if (dragPanRef.current.moved) return;
                              e.stopPropagation();
                              setIsPlaying(false);
                              setSelectedTextId(null);
                              setSelectedAudioId(null);
                              setSelectedPipId(null);
                              setSelectedClipId(clip.id);
                              setTransitionTargetClipId(clip.id);
                              setCurrentTime(Math.max(0, Number((junctionTime - 0.1).toFixed(1))));
                              setActiveTool('transition');
                            }}
                            title={`Transition : ${TRANSITION_OPTIONS.find(t => t.id === (clip.transitionIn ?? 'none'))?.label || 'Aucune'}`}
                            className={`-ml-2.5 -mr-2.5 z-20 w-5 h-5 rounded-md border flex items-center justify-center flex-shrink-0 shadow-md transition hover:scale-110 cursor-pointer ${
                              hasTransition
                                ? 'bg-[#D4AF37] border-white text-[#0B0A0F]'
                                : 'bg-[#16131F] border-white/40 text-slate-300 hover:border-[#D4AF37]'
                            }`}
                          >
                            <ArrowRightLeft className="w-2.5 h-2.5 stroke-[2.5]" />
                          </button>
                        )}
                        <div
                          onClick={e => {
                            if (dragPanRef.current.moved) return;
                            e.stopPropagation();
                            setSelectedTextId(null);
                            setSelectedAudioId(null);
                            setSelectedPipId(null);
                            setActiveAudioPanel(null);
                            setActivePipPanel(null);
                            setSelectedClipId(clip.id);
                          }}
                          style={{ width: `${clipWidthPx}px` }}
                          className={`relative h-12 rounded-md overflow-hidden border-2 transition flex-shrink-0 bg-[#1a1625] ${
                            isSelected ? 'border-[#D4AF37] shadow-md shadow-[#D4AF37]/25' : 'border-white/20'
                          }`}
                        >
                          <div className="w-full h-full flex pointer-events-none">
                            {Array.from({ length: tileCount }).map((_, tIdx) => (
                              <img
                                key={tIdx}
                                src={frames[tIdx % frames.length]}
                                alt={clip.name}
                                draggable={false}
                                className="flex-1 h-full min-w-0 object-cover border-r border-black/25 last:border-r-0"
                              />
                            ))}
                          </div>
                          <span className="absolute top-0.5 left-1 text-[8px] font-semibold bg-black/70 px-1 rounded text-slate-200 max-w-[75%] truncate pointer-events-none">
                            {clip.name}
                          </span>
                          <span className="absolute bottom-0.5 right-1 text-[9px] font-mono bg-black/80 px-1 rounded text-[#D4AF37] pointer-events-none">
                            {clip.duration}s
                          </span>
                        </div>
                      </React.Fragment>
                    );
                  })}
                </div>

                {/* 4. PISTES AUDIO / VOIX OFF MULTINIVEAUX (Clic sélection, glisser ↔, appui long = changer de niveau) */}
                {audioTracks.length > 0 && (() => {
                  const maxExistingLane = audioTracks.reduce((m, t) => Math.max(m, t.lane ?? 0), 0);
                  const totalLanes = laneDragPreview
                    ? Math.max(maxExistingLane + 2, laneDragPreview.targetLane + 1)
                    : maxExistingLane + 1;

                  return (
                    <div ref={audioTracksContainerRef} className="flex flex-col space-y-1">
                      {Array.from({ length: totalLanes }).map((_, laneIdx) => {
                        const laneTracks = audioTracks.filter(t => (t.lane ?? 0) === laneIdx);
                        const isTargetLane = laneDragPreview?.targetLane === laneIdx;
                        return (
                          <div
                            key={laneIdx}
                            className={`h-7 relative rounded border transition-colors ${
                              isTargetLane
                                ? 'bg-[#D4AF37]/15 border-[#D4AF37]'
                                : 'bg-white/[0.02] border-white/5'
                            }`}
                          >
                            {laneTracks.length === 0 && laneDragPreview && (
                              <span className="text-[9px] text-[#D4AF37]/80 px-2 leading-7 font-semibold pointer-events-none">
                                + Déposer sur Piste {laneIdx + 1}
                              </span>
                            )}
                            {laneTracks.map(track => {
                              const isSel = selectedAudioId === track.id;
                              const isDraggingLongPress = laneDragPreview?.id === track.id;
                              const fadeInPx = Math.min((track.duration * PX_PER_SEC) / 2, (track.fadeIn ?? 0) * PX_PER_SEC);
                              const fadeOutPx = Math.min((track.duration * PX_PER_SEC) / 2, (track.fadeOut ?? 0) * PX_PER_SEC);
                              return (
                                <div
                                  key={track.id}
                                  onContextMenu={e => e.preventDefault()}
                                  onPointerDown={e => {
                                    if (isSel) {
                                      e.stopPropagation();
                                    }
                                    if (isPlaying) setIsPlaying(false);
                                    const targetEl = e.currentTarget;
                                    const pointerId = e.pointerId;
                                    const startX = e.clientX;
                                    const startY = e.clientY;
                                    const origLane = track.lane ?? 0;
                                    const startScrollLeft = timelineScrollRef.current?.scrollLeft ?? 0;
                                    const startScrollTop = timelineScrollRef.current?.scrollTop ?? 0;
                                    const timer = window.setTimeout(() => {
                                      const curDrag = audioDragRef.current;
                                      if (!curDrag || curDrag.id !== track.id) return;
                                      try {
                                        targetEl.setPointerCapture(pointerId);
                                      } catch {
                                        // ignore if pointer already ended
                                      }
                                      dragPanRef.current.active = false;
                                      curDrag.mode = 'longpress';
                                      setSelectedAudioId(track.id);
                                      setSelectedTextId(null);
                                      setSelectedPipId(null);
                                      setLaneDragPreview({ id: track.id, targetLane: origLane, startTime: track.startTime });
                                      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                                        navigator.vibrate(25);
                                      }
                                    }, 280);

                                    audioDragRef.current = {
                                      id: track.id,
                                      mode: 'pending',
                                      wasSelectedOnDown: isSel,
                                      startX,
                                      startY,
                                      startScrollLeft,
                                      startScrollTop,
                                      origStart: track.startTime,
                                      origLane,
                                      duration: track.duration,
                                      maxLaneOnStart: maxExistingLane,
                                      moved: false,
                                      historyPushed: false,
                                      longPressTimer: timer,
                                    };
                                  }}
                                  onMouseDown={e => {
                                    if (isSel) e.stopPropagation();
                                  }}
                                  onClick={e => {
                                    if (dragPanRef.current.moved || audioDragRef.current?.moved) return;
                                    e.stopPropagation();
                                    setSelectedAudioId(track.id);
                                    setSelectedTextId(null);
                                    setSelectedPipId(null);
                                  }}
                                  style={{
                                    left: `${track.startTime * PX_PER_SEC}px`,
                                    width: `${Math.max(42, track.duration * PX_PER_SEC)}px`,
                                  }}
                                  className={`absolute top-0.5 bottom-0.5 rounded px-1.5 flex items-center space-x-1.5 overflow-hidden border transition ${
                                    isDraggingLongPress
                                      ? 'bg-[#D4AF37]/45 border-white ring-2 ring-[#D4AF37] shadow-[0_6px_20px_rgba(212,175,55,0.5)] scale-[1.04] z-20 cursor-move touch-none'
                                      : isSel
                                      ? 'bg-[#D4AF37]/25 border-white ring-2 ring-[#D4AF37]/70 shadow-md z-10 cursor-grab active:cursor-grabbing touch-none'
                                      : 'bg-[#1D192B] border-[#D4AF37]/50 hover:border-[#D4AF37] cursor-pointer'
                                  }`}
                                  title={`${track.name} • Clic: sélectionner • Glisser ↔: déplacer • Appui long: positionner librement (temps & piste)`}
                                >
                                  {/* Visual fade-in / fade-out overlays */}
                                  {fadeInPx > 0 && (
                                    <div
                                      style={{ width: `${fadeInPx}px` }}
                                      className="absolute left-0 top-0 bottom-0 bg-gradient-to-r from-black/75 to-transparent pointer-events-none"
                                    />
                                  )}
                                  {fadeOutPx > 0 && (
                                    <div
                                      style={{ width: `${fadeOutPx}px` }}
                                      className="absolute right-0 top-0 bottom-0 bg-gradient-to-l from-black/75 to-transparent pointer-events-none"
                                    />
                                  )}

                                  {track.muted ? (
                                    <VolumeX className="w-3 h-3 text-red-400 flex-shrink-0 z-10" />
                                  ) : (
                                    <Music className="w-3 h-3 text-[#D4AF37] flex-shrink-0 z-10" />
                                  )}
                                  <span className="text-[9px] font-semibold text-white truncate max-w-[70px] flex-shrink-0 z-10">
                                    {track.name}
                                  </span>
                                  <div className="flex-1 flex items-center space-x-0.5 h-3 overflow-hidden z-10">
                                    {track.waveformData.map((val, i) => (
                                      <div
                                        key={i}
                                        style={{ height: `${val}%` }}
                                        className="w-1 rounded-full bg-gradient-to-t from-[#C86D51] to-[#D4AF37] flex-shrink-0"
                                      />
                                    ))}
                                  </div>
                                  {(isSel || isDraggingLongPress) && (
                                    <span className="text-[8px] font-mono text-[#D4AF37] bg-black/60 px-1 rounded flex-shrink-0 z-10">
                                      {isDraggingLongPress ? `${track.startTime}s • P${laneIdx + 1}` : `P${laneIdx + 1}`}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      </footer>

      {/* PAGE ÉPURÉE DE MODIFICATION DU TEXTE (Couleur, Style, Transparence, Animation, Choix Police) */}
      {editingTextDraft && (
        <div className="fixed inset-0 z-50 bg-[#0B0A0F] flex flex-col justify-between select-none">
          {/* Header minimal */}
          <div className="h-12 px-4 border-b border-white/10 bg-[#121018] flex items-center justify-between flex-shrink-0">
            <button
              onClick={() => setEditingTextDraft(null)}
              className="p-1.5 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white flex items-center space-x-1 text-xs cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Annuler</span>
            </button>

            <div className="flex items-center space-x-2">
              <span className="text-xs font-bold text-[#D4AF37] tracking-wide">
                Texte • {formatTime(editingTextDraft.startTime, true)}
              </span>
              {(editingTextDraft.animation ?? 'none') !== 'none' && (
                <button
                  onClick={() => setAnimPreviewNonce(n => n + 1)}
                  className="px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] text-white flex items-center space-x-1 cursor-pointer"
                  title="Rejouer l'animation"
                >
                  <Play className="w-2.5 h-2.5 fill-current text-[#D4AF37]" />
                  <span>Rejouer</span>
                </button>
              )}
            </div>

            <button
              onClick={() => {
                if (!editingTextDraft.text.trim()) return;
                pushHistory();
                setTexts(prev => prev.map(t => (t.id === editingTextDraft.id ? editingTextDraft : t)));
                setEditingTextDraft(null);
              }}
              className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#C86D51] text-[#0B0A0F] font-bold text-xs flex items-center space-x-1 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Valider</span>
            </button>
          </div>

          {/* Aperçu vidéo exacte en arrière-plan (déplacer, redimensionner ↘ et orienter ↻ directement) */}
          <div className="flex-1 min-h-0 flex items-center justify-center p-3 bg-[#0B0A0F]">
            <canvas
              ref={textEditorCanvasRef}
              width={canvasSize.width}
              height={canvasSize.height}
              style={{ aspectRatio: `${canvasSize.width} / ${canvasSize.height}` }}
              onPointerDown={e => {
                const canvas = textEditorCanvasRef.current;
                if (!canvas || !editingTextDraft) return;
                const hit = hitTestTextOnCanvas(canvas, [editingTextDraft], editingTextDraft.id, e.clientX, e.clientY, false);
                const rect = canvas.getBoundingClientRect();
                const cx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width;
                const cy = ((e.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height;
                const centerX = ((editingTextDraft.xPercent ?? 50) / 100) * canvas.width;
                const centerY = (editingTextDraft.yPercent / 100) * canvas.height;

                if (hit && (hit.mode === 'rotate' || hit.mode === 'resize' || hit.mode === 'move')) {
                  canvasTextDragRef.current = {
                    target: 'editor',
                    id: editingTextDraft.id,
                    mode: hit.mode,
                    wasAlreadySelected: true,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    startCx: hit.cx,
                    startCy: hit.cy,
                    centerX: hit.centerX,
                    centerY: hit.centerY,
                    origXPercent: editingTextDraft.xPercent ?? 50,
                    origYPercent: editingTextDraft.yPercent,
                    origSize: editingTextDraft.size,
                    origRotation: editingTextDraft.rotation ?? 0,
                    startDist: Math.hypot(hit.cx - hit.centerX, hit.cy - hit.centerY),
                    moved: false,
                    historyPushed: false,
                  };
                } else {
                  // Tap outside box: reposition directly and allow dragging smoothly
                  const xPct = Math.round(Math.min(95, Math.max(5, (cx / canvas.width) * 100)));
                  const yPct = Math.round(Math.min(95, Math.max(5, (cy / canvas.height) * 100)));
                  setEditingTextDraft(prev => (prev ? { ...prev, xPercent: xPct, yPercent: yPct } : null));
                  canvasTextDragRef.current = {
                    target: 'editor',
                    id: editingTextDraft.id,
                    mode: 'move',
                    wasAlreadySelected: true,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    startCx: cx,
                    startCy: cy,
                    centerX,
                    centerY,
                    origXPercent: xPct,
                    origYPercent: yPct,
                    origSize: editingTextDraft.size,
                    origRotation: editingTextDraft.rotation ?? 0,
                    startDist: 1,
                    moved: false,
                    historyPushed: false,
                  };
                }
              }}
              className="max-h-full max-w-full object-contain rounded-xl border border-white/15 shadow-2xl bg-black cursor-move touch-none"
            />
          </div>

          {/* Panneau épuré des options de modification */}
          <div className="bg-[#121018] border-t border-white/10 p-3.5 space-y-3 flex-shrink-0">
            <input
              type="text"
              value={editingTextDraft.text}
              onChange={e => setEditingTextDraft(prev => (prev ? { ...prev, text: e.target.value } : null))}
              placeholder="Contenu du texte..."
              className="w-full bg-black/50 border border-white/15 rounded-xl px-3.5 py-2 text-sm text-white outline-none focus:border-[#D4AF37]"
            />

            {/* Onglets épurés : Couleur | Police | Style | Animation */}
            <div className="grid grid-cols-4 gap-1.5 bg-black/35 p-1 rounded-xl border border-white/5">
              {[
                { id: 'couleur', label: 'Couleur' },
                { id: 'police', label: 'Police' },
                { id: 'style', label: 'Style' },
                { id: 'animation', label: 'Animation' },
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setTextEditorTab(tab.id as TextEditorTabType)}
                  className={`py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    textEditorTab === tab.id
                      ? 'bg-[#D4AF37] text-[#0B0A0F]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* ONGLET COULEUR & TRANSPARENCE */}
            {textEditorTab === 'couleur' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar py-0.5">
                    {TEXT_COLORS.map(c => (
                      <button
                        key={c}
                        onClick={() => setEditingTextDraft(prev => (prev ? { ...prev, color: c } : null))}
                        style={{ backgroundColor: c }}
                        className={`w-6 h-6 rounded-full border-2 flex-shrink-0 cursor-pointer transition ${
                          editingTextDraft.color.toUpperCase() === c ? 'border-white scale-110' : 'border-white/25'
                        }`}
                      />
                    ))}
                  </div>

                  {/* Sélecteur de couleur personnalisé */}
                  <label className="flex items-center space-x-1.5 px-2.5 py-1 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 cursor-pointer flex-shrink-0">
                    <span
                      className="w-4 h-4 rounded-full border border-white/40"
                      style={{ background: 'conic-gradient(red, yellow, lime, cyan, blue, magenta, red)' }}
                    />
                    <span className="text-[11px] font-semibold text-slate-200">Libre</span>
                    <input
                      type="color"
                      value={editingTextDraft.color}
                      onChange={e => setEditingTextDraft(prev => (prev ? { ...prev, color: e.target.value } : null))}
                      className="w-0 h-0 opacity-0 absolute"
                    />
                  </label>
                </div>

                {/* Transparence */}
                <div className="flex items-center space-x-3 text-[11px] text-slate-300">
                  <span className="w-24 flex-shrink-0">Transparence</span>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={Math.round((editingTextDraft.opacity ?? 1) * 100)}
                    onChange={e =>
                      setEditingTextDraft(prev =>
                        prev ? { ...prev, opacity: parseInt(e.target.value) / 100 } : null
                      )
                    }
                    className="flex-1 accent-[#D4AF37] h-1 bg-white/10 rounded-lg cursor-pointer"
                  />
                  <span className="font-mono text-[#D4AF37] w-10 text-right">
                    {Math.round((editingTextDraft.opacity ?? 1) * 100)}%
                  </span>
                </div>
              </div>
            )}

            {/* ONGLET CHOIX POLICE & TAILLE */}
            {textEditorTab === 'police' && (
              <div className="space-y-2.5">
                <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar pb-0.5">
                  {TEXT_FONTS.map(f => {
                    const active = (editingTextDraft.fontFamily ?? 'Montserrat, sans-serif') === f.id;
                    return (
                      <button
                        key={f.id}
                        onClick={() => setEditingTextDraft(prev => (prev ? { ...prev, fontFamily: f.id } : null))}
                        style={{ fontFamily: f.id }}
                        className={`px-3 py-1.5 rounded-xl text-xs flex-shrink-0 border cursor-pointer transition ${
                          active
                            ? 'bg-[#D4AF37] text-[#0B0A0F] border-white font-bold'
                            : 'bg-white/5 text-white border-white/10 hover:bg-white/10'
                        }`}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center space-x-3 text-[11px] text-slate-300">
                  <span className="w-20 flex-shrink-0">Taille</span>
                  <input
                    type="range"
                    min={14}
                    max={110}
                    value={editingTextDraft.size}
                    onChange={e => setEditingTextDraft(prev => (prev ? { ...prev, size: parseInt(e.target.value) } : null))}
                    className="flex-1 accent-[#D4AF37] h-1 bg-white/10 rounded-lg cursor-pointer"
                  />
                  <span className="font-mono text-[#D4AF37] w-10 text-right">{editingTextDraft.size}</span>
                </div>

                <div className="flex items-center space-x-3 text-[11px] text-slate-300">
                  <span className="w-20 flex-shrink-0">Orientation</span>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    value={editingTextDraft.rotation ?? 0}
                    onChange={e => setEditingTextDraft(prev => (prev ? { ...prev, rotation: parseInt(e.target.value) } : null))}
                    className="flex-1 accent-[#D4AF37] h-1 bg-white/10 rounded-lg cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => setEditingTextDraft(prev => (prev ? { ...prev, rotation: 0 } : null))}
                    className="font-mono text-[#D4AF37] w-10 text-right hover:underline cursor-pointer"
                    title="Réinitialiser à 0°"
                  >
                    {editingTextDraft.rotation ?? 0}°
                  </button>
                </div>
              </div>
            )}

            {/* ONGLET STYLE (Fonds, Contour, Gras, Italique) */}
            {textEditorTab === 'style' && (
              <div className="space-y-2.5">
                <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar pb-0.5">
                  {TEXT_STYLES.map(st => (
                    <button
                      key={st.id}
                      onClick={() =>
                        setEditingTextDraft(prev => (prev ? { ...prev, bgStyle: st.id } : null))
                      }
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold flex-shrink-0 cursor-pointer border ${
                        (editingTextDraft.bgStyle ?? 'dark') === st.id
                          ? 'bg-[#D4AF37] text-[#0B0A0F] border-white'
                          : 'bg-white/5 text-slate-200 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center space-x-2">
                  <button
                    onClick={() =>
                      setEditingTextDraft(prev =>
                        prev ? { ...prev, fontWeight: (prev.fontWeight ?? 'bold') === 'bold' ? 'normal' : 'bold' } : null
                      )
                    }
                    className={`px-3 py-1 rounded-lg text-xs font-black border cursor-pointer ${
                      (editingTextDraft.fontWeight ?? 'bold') === 'bold'
                        ? 'bg-[#D4AF37]/25 border-[#D4AF37] text-[#D4AF37]'
                        : 'bg-white/5 border-white/10 text-slate-400'
                    }`}
                  >
                    B · Gras
                  </button>
                  <button
                    onClick={() =>
                      setEditingTextDraft(prev =>
                        prev ? { ...prev, fontStyle: (prev.fontStyle ?? 'normal') === 'italic' ? 'normal' : 'italic' } : null
                      )
                    }
                    className={`px-3 py-1 rounded-lg text-xs italic font-semibold border cursor-pointer ${
                      (editingTextDraft.fontStyle ?? 'normal') === 'italic'
                        ? 'bg-[#D4AF37]/25 border-[#D4AF37] text-[#D4AF37]'
                        : 'bg-white/5 border-white/10 text-slate-400'
                    }`}
                  >
                    I · Italique
                  </button>
                </div>
              </div>
            )}

            {/* ONGLET ANIMATION & DURÉE */}
            {textEditorTab === 'animation' && (
              <div className="space-y-2.5">
                <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar pb-0.5">
                  {TEXT_ANIMATIONS.map(an => (
                    <button
                      key={an.id}
                      onClick={() => {
                        setEditingTextDraft(prev => (prev ? { ...prev, animation: an.id } : null));
                        setAnimPreviewNonce(n => n + 1);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold flex-shrink-0 cursor-pointer border ${
                        (editingTextDraft.animation ?? 'none') === an.id
                          ? 'bg-[#D4AF37] text-[#0B0A0F] border-white'
                          : 'bg-white/5 text-slate-200 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      {an.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center space-x-3 text-[11px] text-slate-300">
                  <span className="w-16 flex-shrink-0">Durée</span>
                  <input
                    type="range"
                    min={0.5}
                    max={Math.max(1.5, Math.ceil(totalDuration - editingTextDraft.startTime))}
                    step={0.5}
                    value={Number((editingTextDraft.endTime - editingTextDraft.startTime).toFixed(1))}
                    onChange={e => {
                      const dur = parseFloat(e.target.value);
                      setEditingTextDraft(prev =>
                        prev
                          ? {
                              ...prev,
                              endTime: Math.min(totalDuration, Number((prev.startTime + dur).toFixed(1))),
                            }
                          : null
                      );
                    }}
                    className="flex-1 accent-[#D4AF37] h-1 bg-white/10 rounded-lg cursor-pointer"
                  />
                  <span className="font-mono text-[#D4AF37] w-10 text-right">
                    {Number((editingTextDraft.endTime - editingTextDraft.startTime).toFixed(1))}s
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL AJOUTER MÉDIA (Choix Vidéo ou Image, Aperçu, Rognage, Emplacement & Transition) */}
      {showAddMediaModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3">
          <div className="bg-[#16131F] border border-white/15 rounded-2xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between flex-shrink-0">
              <div className="flex items-center space-x-2">
                <Plus className="w-4 h-4 text-[#D4AF37]" />
                <h3 className="text-sm font-bold text-[#D4AF37]">
                  {pendingAddMedia ? `Préparer : ${pendingAddMedia.name}` : 'Ajouter une Vidéo ou une Image'}
                </h3>
              </div>
              <button
                onClick={() => {
                  setShowAddMediaModal(false);
                  setPendingAddMedia(null);
                  setAddPreviewPlaying(false);
                }}
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!pendingAddMedia ? (
              <div className="p-5 space-y-4">
                <p className="text-xs text-slate-300 text-center">
                  Choisissez le type de média à visionner, rogner et insérer dans votre montage :
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => addMoreVideoInputRef.current?.click()}
                    className="p-5 rounded-2xl bg-[#1D192B] border border-[#D4AF37]/40 hover:border-[#D4AF37] hover:bg-[#D4AF37]/10 flex flex-col items-center space-y-2 transition cursor-pointer"
                  >
                    <div className="w-11 h-11 rounded-full bg-[#D4AF37]/20 flex items-center justify-center">
                      <Video className="w-5 h-5 text-[#D4AF37]" />
                    </div>
                    <span className="text-xs font-bold text-white">Vidéo</span>
                    <span className="text-[10px] text-slate-400 text-center">Visionner & rogner avant insertion</span>
                  </button>

                  <button
                    onClick={() => addImageInputRef.current?.click()}
                    className="p-5 rounded-2xl bg-[#1D192B] border border-[#C86D51]/40 hover:border-[#C86D51] hover:bg-[#C86D51]/10 flex flex-col items-center space-y-2 transition cursor-pointer"
                  >
                    <div className="w-11 h-11 rounded-full bg-[#C86D51]/20 flex items-center justify-center">
                      <ImageIcon className="w-5 h-5 text-[#C86D51]" />
                    </div>
                    <span className="text-xs font-bold text-white">Photo / Image</span>
                    <span className="text-[10px] text-slate-400 text-center">Régler la durée & insérer</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-4 space-y-3.5 overflow-y-auto no-scrollbar">
                {/* 1. Aperçu lecteur Vidéo ou Image */}
                <div className="relative rounded-xl overflow-hidden bg-black border border-white/10 flex items-center justify-center max-h-52">
                  {pendingAddMedia.mediaType === 'video' ? (
                    <>
                      <video
                        ref={addVideoPreviewRef}
                        src={pendingAddMedia.url}
                        playsInline
                        onTimeUpdate={e => {
                          const v = e.currentTarget;
                          setAddPreviewTime(Number(v.currentTime.toFixed(1)));
                          if (v.currentTime >= pendingAddMedia.trimEnd) {
                            v.pause();
                            v.currentTime = pendingAddMedia.trimStart;
                            setAddPreviewPlaying(false);
                          }
                        }}
                        onEnded={() => setAddPreviewPlaying(false)}
                        onClick={() => {
                          const v = addVideoPreviewRef.current;
                          if (!v) return;
                          if (v.paused) {
                            if (v.currentTime < pendingAddMedia.trimStart || v.currentTime >= pendingAddMedia.trimEnd) {
                              v.currentTime = pendingAddMedia.trimStart;
                            }
                            v.play().catch(() => {});
                            setAddPreviewPlaying(true);
                          } else {
                            v.pause();
                            setAddPreviewPlaying(false);
                          }
                        }}
                        className="max-h-52 w-full object-contain cursor-pointer"
                      />
                      <button
                        onClick={() => {
                          const v = addVideoPreviewRef.current;
                          if (!v) return;
                          if (v.paused) {
                            if (v.currentTime < pendingAddMedia.trimStart || v.currentTime >= pendingAddMedia.trimEnd) {
                              v.currentTime = pendingAddMedia.trimStart;
                            }
                            v.play().catch(() => {});
                            setAddPreviewPlaying(true);
                          } else {
                            v.pause();
                            setAddPreviewPlaying(false);
                          }
                        }}
                        className="absolute bottom-2 left-2 px-2.5 py-1 rounded-lg bg-black/75 border border-[#D4AF37]/50 text-[11px] font-bold text-white flex items-center space-x-1 cursor-pointer"
                      >
                        {addPreviewPlaying ? <Pause className="w-3.5 h-3.5 text-[#D4AF37]" /> : <Play className="w-3.5 h-3.5 text-[#D4AF37] fill-current" />}
                        <span>{addPreviewPlaying ? 'Pause' : 'Visionner'}</span>
                      </button>
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/75 text-[10px] font-mono text-[#D4AF37]">
                        {formatTime(addPreviewTime, true)}
                      </span>
                    </>
                  ) : (
                    <img
                      src={pendingAddMedia.url}
                      alt={pendingAddMedia.name}
                      className="max-h-52 w-full object-contain"
                    />
                  )}
                </div>

                {/* 2. Rognage Vidéo OU Durée Image */}
                {pendingAddMedia.mediaType === 'video' ? (
                  <div className="bg-black/35 border border-white/10 rounded-xl p-3 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-[#D4AF37] flex items-center space-x-1">
                        <Scissors className="w-3.5 h-3.5" />
                        <span>Rogner la vidéo</span>
                      </span>
                      <span className="font-mono text-slate-200">
                        {formatTime(pendingAddMedia.trimStart, true)} → {formatTime(pendingAddMedia.trimEnd, true)}{' '}
                        <strong className="text-[#D4AF37]">
                          ({Number((pendingAddMedia.trimEnd - pendingAddMedia.trimStart).toFixed(1))}s)
                        </strong>
                      </span>
                    </div>

                    {/* Visual trim progress bar */}
                    <div className="relative h-2 rounded-full bg-white/10 overflow-hidden">
                      <div
                        style={{
                          left: `${(pendingAddMedia.trimStart / Math.max(0.5, pendingAddMedia.rawDuration)) * 100}%`,
                          width: `${((pendingAddMedia.trimEnd - pendingAddMedia.trimStart) / Math.max(0.5, pendingAddMedia.rawDuration)) * 100}%`,
                        }}
                        className="absolute top-0 bottom-0 bg-gradient-to-r from-[#D4AF37] to-[#C86D51] rounded-full"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-[11px]">
                      <div className="space-y-1">
                        <div className="flex justify-between text-slate-300">
                          <span>Début</span>
                          <span className="font-mono text-[#D4AF37]">{pendingAddMedia.trimStart}s</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(0, Number((pendingAddMedia.trimEnd - 0.5).toFixed(1)))}
                          step={0.1}
                          value={pendingAddMedia.trimStart}
                          onChange={e => {
                            const val = Number(parseFloat(e.target.value).toFixed(1));
                            setPendingAddMedia(prev => (prev ? { ...prev, trimStart: val } : null));
                            if (addVideoPreviewRef.current) {
                              addVideoPreviewRef.current.pause();
                              addVideoPreviewRef.current.currentTime = val;
                              setAddPreviewPlaying(false);
                              setAddPreviewTime(val);
                            }
                          }}
                          className="w-full accent-[#D4AF37] h-1 bg-white/10 rounded-lg cursor-pointer"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-slate-300">
                          <span>Fin</span>
                          <span className="font-mono text-[#D4AF37]">{pendingAddMedia.trimEnd}s</span>
                        </div>
                        <input
                          type="range"
                          min={Math.min(pendingAddMedia.rawDuration, Number((pendingAddMedia.trimStart + 0.5).toFixed(1)))}
                          max={pendingAddMedia.rawDuration}
                          step={0.1}
                          value={pendingAddMedia.trimEnd}
                          onChange={e => {
                            const val = Number(parseFloat(e.target.value).toFixed(1));
                            setPendingAddMedia(prev => (prev ? { ...prev, trimEnd: val } : null));
                            if (addVideoPreviewRef.current) {
                              addVideoPreviewRef.current.pause();
                              addVideoPreviewRef.current.currentTime = val;
                              setAddPreviewPlaying(false);
                              setAddPreviewTime(val);
                            }
                          }}
                          className="w-full accent-[#C86D51] h-1 bg-white/10 rounded-lg cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="bg-black/35 border border-white/10 rounded-xl p-3 flex items-center space-x-3 text-[11px]">
                    <span className="text-slate-300 font-semibold flex-shrink-0">Durée d’affichage</span>
                    <input
                      type="range"
                      min={0.5}
                      max={15}
                      step={0.5}
                      value={pendingAddMedia.imageDuration}
                      onChange={e => {
                        const d = parseFloat(e.target.value);
                        setPendingAddMedia(prev => (prev ? { ...prev, imageDuration: d } : null));
                      }}
                      className="flex-1 accent-[#D4AF37] h-1 bg-white/10 rounded-lg cursor-pointer"
                    />
                    <span className="font-mono text-[#D4AF37] w-10 text-right">{pendingAddMedia.imageDuration}s</span>
                  </div>
                )}

                {/* 3. Choix de la place d'insertion dans le montage */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-slate-300 block">Place d’insertion :</span>
                  <div className="flex items-center space-x-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    <button
                      onClick={() => setPendingAddMedia(prev => (prev ? { ...prev, insertIndex: 0 } : null))}
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex-shrink-0 border cursor-pointer ${
                        pendingAddMedia.insertIndex === 0
                          ? 'bg-[#D4AF37] text-[#0B0A0F] border-white font-bold'
                          : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      Tout au début
                    </button>
                    {clips.map((c, idx) => (
                      <button
                        key={c.id}
                        onClick={() => setPendingAddMedia(prev => (prev ? { ...prev, insertIndex: idx + 1 } : null))}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex-shrink-0 border cursor-pointer ${
                          pendingAddMedia.insertIndex === idx + 1
                            ? 'bg-[#D4AF37] text-[#0B0A0F] border-white font-bold'
                            : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                        }`}
                      >
                        Après « {c.name.slice(0, 12)} »
                      </button>
                    ))}
                  </div>
                </div>

                {/* 4. Transition par défaut à l'insertion (modifiable parmi plusieurs effets) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-slate-300 flex items-center space-x-1">
                      <ArrowRightLeft className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>Transition appliquée ({pendingAddMedia.transitionDuration}s)</span>
                    </span>
                  </div>
                  <div className="flex items-center space-x-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {TRANSITION_OPTIONS.map(tr => (
                      <button
                        key={tr.id}
                        onClick={() => setPendingAddMedia(prev => (prev ? { ...prev, transitionIn: tr.id } : null))}
                        className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold flex-shrink-0 cursor-pointer ${
                          pendingAddMedia.transitionIn === tr.id
                            ? 'bg-[#D4AF37] text-[#0B0A0F]'
                            : 'bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {tr.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="px-4 py-3 border-t border-white/10 bg-[#121018] flex items-center justify-between flex-shrink-0">
              {pendingAddMedia ? (
                <button
                  onClick={() => {
                    setPendingAddMedia(null);
                    setAddPreviewPlaying(false);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-300 cursor-pointer"
                >
                  Changer
                </button>
              ) : (
                <span className="text-[10px] text-slate-400">Vidéo ou Image</span>
              )}

              <div className="flex items-center space-x-2">
                <button
                  onClick={() => {
                    setShowAddMediaModal(false);
                    setPendingAddMedia(null);
                    setAddPreviewPlaying(false);
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold cursor-pointer"
                >
                  Annuler
                </button>
                {pendingAddMedia && (
                  <button
                    onClick={handleConfirmAddMedia}
                    disabled={isConfirmingAddMedia}
                    className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#C86D51] text-[#0B0A0F] font-extrabold text-xs flex items-center space-x-1.5 shadow-md shadow-[#D4AF37]/20 cursor-pointer disabled:opacity-50"
                  >
                    {isConfirmingAddMedia ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-4 h-4 stroke-[2.75]" />}
                    <span>Valider & Insérer</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* AI Script Modal */}
      {showAiModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#16131F] border border-white/10 rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#D4AF37] flex items-center space-x-2">
                <Sparkles className="w-4 h-4" />
                <span>Script Voix Off IA</span>
              </h3>
              <button onClick={() => setShowAiModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={aiTopic}
              onChange={e => setAiTopic(e.target.value)}
              className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#D4AF37]"
              placeholder="Sujet de la vidéo..."
            />
            <div className="flex justify-end space-x-2">
              <button
                onClick={() => setShowAiModal(false)}
                className="px-4 py-2 rounded-xl bg-white/5 text-xs font-semibold"
              >
                Annuler
              </button>
              <button
                onClick={generateAiScript}
                disabled={isGeneratingAi}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#C86D51] text-[#0B0A0F] font-bold text-xs flex items-center space-x-1.5"
              >
                {isGeneratingAi && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>Générer</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Export Golden Progress Modal */}
      {isExporting && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#16131F] border border-[#D4AF37]/40 rounded-2xl w-full max-w-sm p-6 flex flex-col items-center space-y-5 shadow-2xl">
            <div className="w-14 h-14 rounded-full bg-[#D4AF37]/20 border-2 border-[#D4AF37] flex items-center justify-center animate-pulse">
              <Download className="w-6 h-6 text-[#D4AF37]" />
            </div>
            <div className="text-center space-y-1">
              <h3 className="text-base font-bold text-white">Exportation VoxArt Pro</h3>
              <p className="text-xs text-[#D4AF37]">{exportStatus}</p>
            </div>
            <div className="w-full bg-black/50 rounded-full h-3 p-0.5 border border-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#C86D51] via-[#D4AF37] to-amber-300 rounded-full transition-all duration-150"
                style={{ width: `${exportProgress}%` }}
              />
            </div>
            <span className="text-xs font-mono text-slate-300">{exportProgress}%</span>
          </div>
        </div>
      )}
      {/* Notification Toast non-bloquante (remplace window.alert pour mobile/APK) */}
      {toastBanner && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] max-w-sm w-[92%] px-4 py-2.5 rounded-xl border shadow-2xl flex items-center justify-between gap-3 text-xs font-semibold backdrop-blur-md bg-[#16131F]/95 border-[#D4AF37]/50 text-white">
          <span className={toastBanner.kind === 'error' ? 'text-red-300' : toastBanner.kind === 'success' ? 'text-[#D4AF37]' : 'text-slate-100'}>
            {toastBanner.message}
          </span>
          <button onClick={() => setToastBanner(null)} className="text-slate-400 hover:text-white p-0.5 cursor-pointer flex-shrink-0">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
