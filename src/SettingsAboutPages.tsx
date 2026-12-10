import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Download,
  ExternalLink,
  Info,
  RefreshCw,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2,
  Film,
  Sparkles,
  WifiOff,
  Globe,
} from 'lucide-react';
import { VideoTransitionType } from './storage';

export type AspectRatioSetting = '9:16' | '16:9' | '1:1' | '4:5';
export type ExportQualitySetting = 'standard' | 'haute' | 'studio';

export interface AppSettings {
  defaultAspectRatio: AspectRatioSetting;
  defaultTextDuration: number;
  defaultImageDuration: number;
  defaultTransition: VideoTransitionType;
  defaultTransitionDuration: number;
  defaultAudioVolume: number;
  exportFps: 24 | 30 | 60;
  exportQuality: ExportQualitySetting;
}

export const APP_SETTINGS_KEY = 'voxart_app_settings';
export const LIVE_URL_STORAGE_KEY = 'voxart_live_server_url';
export const LIVE_AUTO_STORAGE_KEY = 'voxart_live_auto_enabled';
export const DEFAULT_LIVE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  'https://ais-pre-qxrmvhugvtqxncdkhkbanp-914199532589.europe-west2.run.app'
).replace(/\/$/, '');

export const DEFAULT_APP_SETTINGS: AppSettings = {
  defaultAspectRatio: '9:16',
  defaultTextDuration: 1.5,
  defaultImageDuration: 3,
  defaultTransition: 'fade',
  defaultTransitionDuration: 0.6,
  defaultAudioVolume: 0.9,
  exportFps: 30,
  exportQuality: 'haute',
};

const TRANSITION_LABELS: { id: VideoTransitionType; label: string }[] = [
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

interface SettingsPageProps {
  settings: AppSettings;
  autoSaveEnabled: boolean;
  draftsCount: number;
  savedVideosCount: number;
  onToggleAutoSave: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onResetSettings: () => void;
  onClearAllDrafts: () => Promise<void>;
  onBackHome: () => void;
  onOpenAbout: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  autoSaveEnabled,
  draftsCount,
  savedVideosCount,
  onToggleAutoSave,
  onUpdateSettings,
  onResetSettings,
  onClearAllDrafts,
  onBackHome,
  onOpenAbout,
}) => {
  const [confirmClearDrafts, setConfirmClearDrafts] = useState(false);
  const [isClearingDrafts, setIsClearingDrafts] = useState(false);
  const [resetNotice, setResetNotice] = useState(false);

  const installedVersion = import.meta.env.VITE_APP_VERSION || '1.0.3';
  const installedBuild = Number(import.meta.env.VITE_APP_BUILD_NUMBER || '1') || 1;
  const [liveUrlInput, setLiveUrlInput] = useState<string>(() => {
    try {
      return localStorage.getItem(LIVE_URL_STORAGE_KEY) || DEFAULT_LIVE_URL;
    } catch {
      return DEFAULT_LIVE_URL;
    }
  });
  const [liveAutoEnabled, setLiveAutoEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LIVE_AUTO_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [liveTestState, setLiveTestState] = useState<'idle' | 'testing' | 'ok' | 'unavailable'>('idle');
  const [liveTestMessage, setLiveTestMessage] = useState<string>('');

  const normalizeLiveUrl = (raw: string) => {
    const trimmed = raw.trim().replace(/\/+$/, '');
    if (!trimmed) return DEFAULT_LIVE_URL;
    return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  };

  const hostedApiBase = normalizeLiveUrl(liveUrlInput);
  const isLiveHostedMode =
    typeof window !== 'undefined' &&
    (window.location.origin === hostedApiBase || window.location.hostname.endsWith('.run.app'));

  const [updateCheckStatus, setUpdateCheckStatus] = useState<
    'idle' | 'checking' | 'available' | 'upToDate' | 'offline' | 'error'
  >('idle');
  const [updateDetails, setUpdateDetails] = useState<{
    releaseName: string;
    tagName: string;
    version: string;
    buildNumber: number;
    publishedAt: string;
    apkName: string;
    apkUrl: string;
    apkSizeMb: string | null;
    releasePageUrl: string;
    canReloadLive?: boolean;
    errorMessage?: string;
  } | null>(null);

  const compareSemver = (a: string, b: string): number => {
    const pa = a.replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
    const pb = b.replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
    for (let i = 0; i < 3; i++) {
      const diff = (pa[i] || 0) - (pb[i] || 0);
      if (diff !== 0) return diff;
    }
    return 0;
  };

  const handleCheckUpdates = async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setUpdateCheckStatus('offline');
      return;
    }

    setUpdateCheckStatus('checking');
    setUpdateDetails(null);

    const repoReleasesUrl = 'https://github.com/ridialartvision-bot/voxart-pro/releases';

    try {
      const isCapacitorLocalOnly =
        window.location.protocol === 'capacitor:' ||
        (window.location.hostname === 'localhost' && window.location.port === '');
      const versionUrl = isCapacitorLocalOnly ? `${hostedApiBase}/api/version` : '/api/version';

      // 1. Check live published server first
      let liveServerInfo: { version: string; releasesUrl?: string; liveUrl?: string } | null = null;
      try {
        const srvRes = await fetch(`${versionUrl}?t=${Date.now()}`, { cache: 'no-store' });
        if (srvRes.ok) {
          liveServerInfo = await srvRes.json();
        }
      } catch {
        // fallback to GitHub Releases below
      }

      if (liveServerInfo && compareSemver(String(liveServerInfo.version || installedVersion), installedVersion) > 0) {
        const remoteVersion = String(liveServerInfo.version);
        setUpdateDetails({
          releaseName: `VoxArt Pro v${remoteVersion} (En direct)`,
          tagName: `v${remoteVersion}`,
          version: remoteVersion,
          buildNumber: installedBuild,
          publishedAt: '',
          apkName: 'VoxArt-Pro.apk',
          apkUrl: liveServerInfo.releasesUrl || repoReleasesUrl,
          apkSizeMb: null,
          releasePageUrl: liveServerInfo.releasesUrl || repoReleasesUrl,
          canReloadLive: isLiveHostedMode,
        });
        setUpdateCheckStatus('available');
        return;
      }

      // 2. Check GitHub Releases (for standalone APK updates if available)
      let releaseData: {
        tag_name?: string;
        name?: string;
        published_at?: string;
        html_url?: string;
        assets?: Array<{ name?: string; browser_download_url?: string; size?: number }>;
      } | null = null;

      try {
        const latestRes = await fetch(
          'https://api.github.com/repos/ridialartvision-bot/voxart-pro/releases/latest',
          { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' }
        );
        if (latestRes.ok) {
          releaseData = await latestRes.json();
        } else {
          const listRes = await fetch(
            'https://api.github.com/repos/ridialartvision-bot/voxart-pro/releases?per_page=1',
            { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' }
          );
          if (listRes.ok) {
            const list = await listRes.json();
            if (Array.isArray(list) && list.length > 0) {
              releaseData = list[0];
            }
          }
        }
      } catch {
        // fallback below
      }

      if (releaseData) {
        const tag = releaseData.tag_name || '';
        const apkAsset = releaseData.assets?.find(a => (a.name || '').toLowerCase().endsWith('.apk'));
        const buildFromAsset = (apkAsset?.name || '').match(/build(\d+)/i)?.[1];
        const buildFromName = (releaseData.name || '').match(/#\s*(\d+)/)?.[1];
        const buildFromTag = tag.match(/^v(\d+)$/i)?.[1];
        const remoteBuild = Number(buildFromAsset || buildFromName || buildFromTag || '0');
        const semverMatch = (apkAsset?.name || releaseData.name || tag).match(/(\d+\.\d+\.\d+)/);
        const remoteVersion = semverMatch ? semverMatch[1] : installedVersion;
        const apkSizeMb =
          apkAsset && typeof apkAsset.size === 'number'
            ? (apkAsset.size / (1024 * 1024)).toFixed(1)
            : null;

        const info = {
          releaseName: releaseData.name || `VoxArt Pro v${remoteVersion} (Build #${remoteBuild})`,
          tagName: tag || `build${remoteBuild}`,
          version: remoteVersion,
          buildNumber: remoteBuild,
          publishedAt: releaseData.published_at
            ? new Date(releaseData.published_at).toLocaleDateString('fr-FR')
            : '',
          apkName: apkAsset?.name || 'VoxArt-Pro.apk',
          apkUrl: apkAsset?.browser_download_url || releaseData.html_url || repoReleasesUrl,
          apkSizeMb,
          releasePageUrl: releaseData.html_url || repoReleasesUrl,
          canReloadLive: isLiveHostedMode && compareSemver(remoteVersion, installedVersion) > 0,
        };

        setUpdateDetails(info);
        const isNewer = isLiveHostedMode
          ? compareSemver(remoteVersion, installedVersion) > 0
          : remoteBuild > installedBuild || compareSemver(remoteVersion, installedVersion) > 0;
        setUpdateCheckStatus(isNewer ? 'available' : 'upToDate');
        return;
      }

      if (liveServerInfo) {
        const remoteVersion = String(liveServerInfo.version || installedVersion);
        setUpdateDetails({
          releaseName: `VoxArt Pro v${remoteVersion}`,
          tagName: `v${remoteVersion}`,
          version: remoteVersion,
          buildNumber: installedBuild,
          publishedAt: '',
          apkName: 'VoxArt-Pro.apk',
          apkUrl: liveServerInfo.releasesUrl || repoReleasesUrl,
          apkSizeMb: null,
          releasePageUrl: liveServerInfo.releasesUrl || repoReleasesUrl,
          canReloadLive: isLiveHostedMode,
        });
        setUpdateCheckStatus('upToDate');
        return;
      }

      setUpdateCheckStatus('error');
      setUpdateDetails({
        releaseName: '',
        tagName: '',
        version: installedVersion,
        buildNumber: installedBuild,
        publishedAt: '',
        apkName: '',
        apkUrl: '',
        apkSizeMb: null,
        releasePageUrl: repoReleasesUrl,
        errorMessage: 'Aucune mise à jour détectée pour le moment.',
      });
    } catch {
      setUpdateCheckStatus('error');
      setUpdateDetails({
        releaseName: '',
        tagName: '',
        version: installedVersion,
        buildNumber: installedBuild,
        publishedAt: '',
        apkName: '',
        apkUrl: '',
        apkSizeMb: null,
        releasePageUrl: repoReleasesUrl,
        errorMessage: 'Impossible de joindre le serveur de mises à jour. Vérifiez votre connexion Internet.',
      });
    }
  };

  const verifyLiveEndpoint = async (candidateRaw: string): Promise<{ ok: boolean; url: string; version?: string }> => {
    const cleanUrl = normalizeLiveUrl(candidateRaw);
    setLiveUrlInput(cleanUrl);
    try {
      localStorage.setItem(LIVE_URL_STORAGE_KEY, cleanUrl);
    } catch {
      // ignore
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setLiveTestState('unavailable');
      setLiveTestMessage('Connexion Internet requise pour vérifier le lien en direct.');
      return { ok: false, url: cleanUrl };
    }

    setLiveTestState('testing');
    setLiveTestMessage('');
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(`${cleanUrl}/api/version?t=${Date.now()}`, {
        cache: 'no-store',
        signal: controller.signal,
      });
      const ct = res.headers.get('content-type') || '';
      if (res.ok && ct.includes('application/json')) {
        const data = await res.json();
        if (data?.appName === 'VoxArt Pro') {
          setLiveTestState('ok');
          setLiveTestMessage(`Lien actif (v${data.version || installedVersion}) · Prêt pour les mises à jour en direct.`);
          return { ok: true, url: cleanUrl, version: String(data.version || installedVersion) };
        }
      }
      setLiveTestState('unavailable');
      setLiveTestMessage(
        `Ce lien répond ${res.status || 'une page restreinte'} et n'est pas encore accessible publiquement sans connexion Google. Déployez l'application en accès public (Cloud Run) puis réessayez. L'application locale reste active.`
      );
      return { ok: false, url: cleanUrl };
    } catch {
      setLiveTestState('unavailable');
      setLiveTestMessage(
        'Impossible de joindre ce lien pour le moment (hors ligne, bloqué ou non déployé). L’application locale reste entièrement fonctionnelle.'
      );
      return { ok: false, url: cleanUrl };
    } finally {
      window.clearTimeout(timer);
    }
  };

  const handleOpenLiveUrl = async () => {
    const check = await verifyLiveEndpoint(liveUrlInput);
    if (check.ok) {
      window.location.href = check.url;
    }
  };

  const handleToggleLiveAuto = async () => {
    if (liveAutoEnabled) {
      setLiveAutoEnabled(false);
      try {
        localStorage.setItem(LIVE_AUTO_STORAGE_KEY, 'false');
      } catch {
        // ignore
      }
      return;
    }
    const check = await verifyLiveEndpoint(liveUrlInput);
    if (check.ok) {
      setLiveAutoEnabled(true);
      try {
        localStorage.setItem(LIVE_AUTO_STORAGE_KEY, 'true');
      } catch {
        // ignore
      }
    } else {
      setLiveAutoEnabled(false);
      try {
        localStorage.setItem(LIVE_AUTO_STORAGE_KEY, 'false');
      } catch {
        // ignore
      }
    }
  };

  const handleConfirmClear = async () => {
    setIsClearingDrafts(true);
    try {
      await onClearAllDrafts();
      setConfirmClearDrafts(false);
    } finally {
      setIsClearingDrafts(false);
    }
  };

  const handleReset = () => {
    onResetSettings();
    setResetNotice(true);
    window.setTimeout(() => setResetNotice(false), 2000);
  };

  return (
    <div className="h-screen w-screen bg-[#0B0A0F] text-white flex flex-col overflow-y-auto no-scrollbar select-none font-['Montserrat',sans-serif]">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 border-b border-white/10 bg-[#121018]/95 backdrop-blur-md flex items-center justify-between gap-4 flex-shrink-0">
        <button
          onClick={onBackHome}
          className="min-h-[44px] px-3 py-2 rounded-xl hover:bg-white/10 text-slate-200 hover:text-white transition flex items-center space-x-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Accueil</span>
        </button>

        <h1 className="text-sm sm:text-base font-bold tracking-wide text-white truncate">
          Réglages
        </h1>

        <button
          onClick={onOpenAbout}
          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white/5 border border-white/10 hover:border-[#D4AF37]/60 text-[#D4AF37] text-xs font-semibold flex items-center space-x-1.5 transition whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Info className="w-4 h-4" />
          <span>À propos</span>
        </button>
      </header>

      <main className="max-w-3xl w-full mx-auto px-4 sm:px-6 py-6 space-y-8 pb-12">
        {/* 1. Sauvegarde & Reprise */}
        <section className="space-y-4">
          <div className="border-b border-white/10 pb-2">
            <h2 className="text-sm font-bold text-[#D4AF37]">01. Sauvegarde et continuité</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Protégez votre montage en cours lors des fermetures imprévues.
            </p>
          </div>

          <div className="rounded-2xl bg-[#14111C] border border-white/10 p-4 flex items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center space-x-2">
                <Save className="w-4 h-4 text-[#D4AF37] flex-shrink-0" />
                <span className="text-sm font-semibold text-white">
                  Enregistrement automatique continu
                </span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Sauvegarde instantanément vos pistes en arrière-plan et reprend directement le montage à la réouverture sans confirmation.
              </p>
            </div>

            <button
              type="button"
              onClick={onToggleAutoSave}
              role="switch"
              aria-checked={autoSaveEnabled}
              className={`min-h-[44px] px-4 py-2 rounded-xl border text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                autoSaveEnabled
                  ? 'bg-[#D4AF37] text-[#0B0A0F] border-[#D4AF37]'
                  : 'bg-white/5 text-slate-300 border-white/15 hover:bg-white/10'
              }`}
            >
              {autoSaveEnabled ? 'Activé (ON)' : 'Désactivé (OFF)'}
            </button>
          </div>
        </section>

        {/* 2. Montage & Valeurs par défaut */}
        <section className="space-y-4">
          <div className="border-b border-white/10 pb-2">
            <h2 className="text-sm font-bold text-[#D4AF37]">02. Montage et durée par défaut</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Paramètres appliqués automatiquement lors de l&apos;ajout de nouveaux éléments.
            </p>
          </div>

          <div className="rounded-2xl bg-[#14111C] border border-white/10 divide-y divide-white/10">
            {/* Format de toile par défaut */}
            <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-white">Format de toile par défaut</p>
                <p className="text-xs text-slate-400">Ratio d&apos;image appliqué aux nouveaux projets.</p>
              </div>
              <div className="flex items-center space-x-1.5">
                {(['9:16', '16:9', '1:1', '4:5'] as AspectRatioSetting[]).map(ratio => (
                  <button
                    key={ratio}
                    onClick={() => onUpdateSettings({ defaultAspectRatio: ratio })}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                      settings.defaultAspectRatio === ratio
                        ? 'bg-[#D4AF37] text-[#0B0A0F]'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {ratio}
                  </button>
                ))}
              </div>
            </div>

            {/* Durée par défaut des textes */}
            <div className="p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-white">Durée par défaut des textes</p>
                  <p className="text-xs text-slate-400">Durée initiale d&apos;une légende insérée sur la piste.</p>
                </div>
                <span className="text-xs font-mono font-bold text-[#D4AF37] tabular-nums">
                  {settings.defaultTextDuration.toFixed(1)} s
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={5}
                step={0.5}
                value={settings.defaultTextDuration}
                onChange={e => onUpdateSettings({ defaultTextDuration: parseFloat(e.target.value) })}
                className="w-full accent-[#D4AF37] h-1.5 bg-white/10 rounded-lg cursor-pointer"
              />
            </div>

            {/* Durée par défaut des images */}
            <div className="p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-white">Durée par défaut des photos</p>
                  <p className="text-xs text-slate-400">Temps d&apos;affichage initial d&apos;une image ajoutée.</p>
                </div>
                <span className="text-xs font-mono font-bold text-[#D4AF37] tabular-nums">
                  {settings.defaultImageDuration.toFixed(1)} s
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                step={0.5}
                value={settings.defaultImageDuration}
                onChange={e => onUpdateSettings({ defaultImageDuration: parseFloat(e.target.value) })}
                className="w-full accent-[#D4AF37] h-1.5 bg-white/10 rounded-lg cursor-pointer"
              />
            </div>

            {/* Transition par défaut */}
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-white">Transition par défaut entre clips</p>
                  <p className="text-xs text-slate-400">Appliquée automatiquement entre chaque vidéo ou photo ajoutée.</p>
                </div>
              </div>

              <div className="flex items-center flex-wrap gap-1.5">
                {TRANSITION_LABELS.map(tr => (
                  <button
                    key={tr.id}
                    onClick={() => onUpdateSettings({ defaultTransition: tr.id })}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                      settings.defaultTransition === tr.id
                        ? 'bg-[#D4AF37] text-[#0B0A0F] font-bold'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {tr.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs text-slate-300">Durée de transition par défaut</span>
                <div className="flex items-center space-x-1.5">
                  {[0.3, 0.6, 0.9, 1.2].map(d => (
                    <button
                      key={d}
                      onClick={() => onUpdateSettings({ defaultTransitionDuration: d })}
                      className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-mono font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                        settings.defaultTransitionDuration === d
                          ? 'bg-[#C86D51] text-white'
                          : 'bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {d}s
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Audio & Exportation */}
        <section className="space-y-4">
          <div className="border-b border-white/10 pb-2">
            <h2 className="text-sm font-bold text-[#D4AF37]">03. Audio et exportation vidéo</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Contrôlez le niveau sonore initial et la précision du rendu final.
            </p>
          </div>

          <div className="rounded-2xl bg-[#14111C] border border-white/10 divide-y divide-white/10">
            {/* Volume par défaut */}
            <div className="p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-white">Volume audio initial</p>
                  <p className="text-xs text-slate-400">Volume par défaut des musiques et sons ajoutés.</p>
                </div>
                <span className="text-xs font-mono font-bold text-[#D4AF37] tabular-nums">
                  {Math.round(settings.defaultAudioVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={settings.defaultAudioVolume}
                onChange={e => onUpdateSettings({ defaultAudioVolume: parseFloat(e.target.value) })}
                className="w-full accent-[#D4AF37] h-1.5 bg-white/10 rounded-lg cursor-pointer"
              />
            </div>

            {/* Fluidité FPS */}
            <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-white">Fluidité d&apos;exportation</p>
                <p className="text-xs text-slate-400">Nombre d&apos;images par seconde capturées lors de l&apos;export.</p>
              </div>
              <div className="flex items-center space-x-1.5">
                {([24, 30, 60] as const).map(fps => (
                  <button
                    key={fps}
                    onClick={() => onUpdateSettings({ exportFps: fps })}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                      settings.exportFps === fps
                        ? 'bg-[#D4AF37] text-[#0B0A0F]'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {fps} ips
                  </button>
                ))}
              </div>
            </div>

            {/* Qualité d'encodage */}
            <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-white">Qualité d&apos;encodage WebM</p>
                <p className="text-xs text-slate-400">Débit vidéo utilisé lors de la génération du fichier final.</p>
              </div>
              <div className="flex items-center space-x-1.5">
                {([
                  { id: 'standard', label: 'Standard' },
                  { id: 'haute', label: 'Haute' },
                  { id: 'studio', label: 'Studio' },
                ] as { id: ExportQualitySetting; label: string }[]).map(q => (
                  <button
                    key={q.id}
                    onClick={() => onUpdateSettings({ exportQuality: q.id })}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                      settings.exportQuality === q.id
                        ? 'bg-[#D4AF37] text-[#0B0A0F]'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 4. Stockage local & Maintenance */}
        <section className="space-y-4">
          <div className="border-b border-white/10 pb-2">
            <h2 className="text-sm font-bold text-[#D4AF37]">04. Stockage local et maintenance</h2>
            <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
              {draftsCount} brouillon{draftsCount > 1 ? 's' : ''} en mémoire · {savedVideosCount} vidéo{savedVideosCount > 1 ? 's' : ''} enregistrée{savedVideosCount > 1 ? 's' : ''}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <button
              onClick={handleReset}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-xs font-semibold text-slate-200 flex items-center justify-center space-x-2 transition whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 text-[#D4AF37]" />
              <span>{resetNotice ? 'Réglages réinitialisés' : 'Réinitialiser les réglages'}</span>
            </button>

            {draftsCount > 0 && !confirmClearDrafts && (
              <button
                onClick={() => setConfirmClearDrafts(true)}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 hover:bg-red-500/20 text-xs font-semibold text-red-300 flex items-center justify-center space-x-2 transition whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Effacer tous les brouillons</span>
              </button>
            )}

            {confirmClearDrafts && (
              <div className="flex items-center space-x-2">
                <button
                  onClick={handleConfirmClear}
                  disabled={isClearingDrafts}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-bold text-white transition whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  {isClearingDrafts ? 'Suppression...' : 'Confirmer la suppression'}
                </button>
                <button
                  onClick={() => setConfirmClearDrafts(false)}
                  className="min-h-[44px] px-3 py-2.5 rounded-xl bg-white/5 text-xs font-semibold text-slate-300 hover:bg-white/10 transition whitespace-nowrap cursor-pointer"
                >
                  Annuler
                </button>
              </div>
            )}
          </div>
        </section>

        {/* 5. Mises à jour de l'application */}
        <section className="space-y-4">
          <div className="border-b border-white/10 pb-2">
            <h2 className="text-sm font-bold text-[#D4AF37]">05. Mises à jour &amp; Version</h2>
            <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
              Version active : v{installedVersion}
              {!isLiveHostedMode ? ` · Build #${installedBuild}` : ' · Mode mise à jour en direct (Lien publié)'}
            </p>
          </div>

          <div className="rounded-2xl bg-[#14111C] border border-white/10 p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-sm font-semibold text-white">
                  {isLiveHostedMode ? 'Synchronisation en direct active' : 'Rechercher une mise à jour'}
                </p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {isLiveHostedMode
                    ? 'Chaque publication sur le lien AI Studio est appliquée automatiquement à l’ouverture. Vous pouvez aussi vérifier et actualiser manuellement ci-dessous.'
                    : 'Vérifie en ligne si une version plus récente de VoxArt Pro est disponible.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCheckUpdates}
                  disabled={updateCheckStatus === 'checking'}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#C86D51] text-[#0B0A0F] font-bold text-xs flex items-center justify-center space-x-2 hover:brightness-110 transition whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-4 h-4 ${updateCheckStatus === 'checking' ? 'animate-spin' : ''}`} />
                  <span>{updateCheckStatus === 'checking' ? 'Recherche...' : 'Rechercher une mise à jour'}</span>
                </button>
              </div>
            </div>

            {updateCheckStatus === 'available' && updateDetails && (
              <div className="rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/40 p-3.5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-[#D4AF37]">
                      Nouvelle version disponible : {updateDetails.releaseName}
                    </p>
                    <p className="text-[11px] text-slate-300 mt-0.5">
                      {updateDetails.publishedAt ? `Publiée le ${updateDetails.publishedAt}` : 'Dernière version publiée'}
                      {updateDetails.apkSizeMb ? ` · ${updateDetails.apkSizeMb} Mo` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isLiveHostedMode || updateDetails.canReloadLive ? (
                    <button
                      type="button"
                      onClick={() => window.location.reload()}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-[#D4AF37] text-[#0B0A0F] font-extrabold text-xs inline-flex items-center space-x-2 hover:brightness-110 transition cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>Actualiser l&apos;application maintenant</span>
                    </button>
                  ) : (
                    <a
                      href={updateDetails.apkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-[#D4AF37] text-[#0B0A0F] font-extrabold text-xs inline-flex items-center space-x-2 hover:brightness-110 transition"
                    >
                      <Download className="w-4 h-4" />
                      <span>Télécharger la mise à jour (.apk)</span>
                    </a>
                  )}
                  <a
                    href={updateDetails.releasePageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-slate-200 hover:text-white text-xs font-semibold inline-flex items-center space-x-1.5 transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>GitHub Releases</span>
                  </a>
                </div>
              </div>
            )}

            {updateCheckStatus === 'upToDate' && updateDetails && (
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 flex items-center justify-between gap-3 text-xs text-emerald-300">
                <div className="flex items-center space-x-2">
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                  <span>
                    Votre application est à jour ({updateDetails.releaseName || `Build #${installedBuild}`}).
                  </span>
                </div>
                <a
                  href={updateDetails.releasePageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-200 underline whitespace-nowrap shrink-0"
                >
                  Releases
                </a>
              </div>
            )}

            {updateCheckStatus === 'offline' && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 flex items-center space-x-2 text-xs text-amber-200">
                <WifiOff className="w-4 h-4 flex-shrink-0" />
                <span>Connexion Internet requise pour rechercher une mise à jour.</span>
              </div>
            )}

            {updateCheckStatus === 'error' && updateDetails && (
              <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex items-center justify-between gap-3 text-xs text-slate-300">
                <span>{updateDetails.errorMessage}</span>
                <a
                  href={updateDetails.releasePageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#D4AF37] underline whitespace-nowrap shrink-0"
                >
                  Ouvrir GitHub
                </a>
              </div>
            )}
          </div>

          {/* Sous-carte : Mode mise à jour en direct sur lien publié */}
          <div className="rounded-2xl bg-[#14111C] border border-white/10 p-4 space-y-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center space-x-2">
                  <Globe className="w-4 h-4 text-[#D4AF37] flex-shrink-0" />
                  <p className="text-sm font-semibold text-white">Mode mise à jour en direct (Lien publié)</p>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Connecte l&apos;application à votre serveur publié public afin d&apos;appliquer vos publications sans réinstaller d&apos;APK. En cas d&apos;erreur ou hors ligne, le studio local reste ouvert.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={liveUrlInput}
                onChange={e => {
                  setLiveUrlInput(e.target.value);
                  setLiveTestState('idle');
                  setLiveTestMessage('');
                }}
                placeholder={DEFAULT_LIVE_URL}
                className="flex-1 min-h-[42px] bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#D4AF37]"
              />
              <button
                type="button"
                onClick={handleOpenLiveUrl}
                disabled={liveTestState === 'testing'}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-white/10 border border-[#D4AF37]/40 hover:bg-[#D4AF37]/20 text-[#D4AF37] text-xs font-bold flex items-center justify-center space-x-1.5 transition whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${liveTestState === 'testing' ? 'animate-spin' : ''}`} />
                <span>{liveTestState === 'testing' ? 'Vérification...' : 'Tester & ouvrir en direct'}</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-200">Basculer automatiquement au démarrage</p>
                <p className="text-[11px] text-slate-400">
                  S&apos;active uniquement si le lien ci-dessus répond publiquement (200 OK).
                </p>
              </div>
              <button
                type="button"
                onClick={handleToggleLiveAuto}
                role="switch"
                aria-checked={liveAutoEnabled}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                  liveAutoEnabled
                    ? 'bg-[#D4AF37] text-[#0B0A0F] border-[#D4AF37]'
                    : 'bg-white/5 text-slate-300 border-white/15 hover:bg-white/10'
                }`}
              >
                {liveAutoEnabled ? 'Activé (ON)' : 'Désactivé (OFF)'}
              </button>
            </div>

            {liveTestState !== 'idle' && liveTestMessage && (
              <div
                className={`rounded-xl p-3 text-xs border ${
                  liveTestState === 'ok'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                }`}
              >
                {liveTestMessage}
              </div>
            )}
          </div>
        </section>

        {/* 6. Bouton À propos */}
        <section className="pt-2">
          <button
            onClick={onOpenAbout}
            className="w-full min-h-[64px] p-4 rounded-2xl bg-[#16131F] border border-[#D4AF37]/40 hover:border-[#D4AF37] hover:bg-[#1C1829] transition flex items-center justify-between gap-4 text-left cursor-pointer"
          >
            <div className="flex items-center space-x-3.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center flex-shrink-0">
                <Info className="w-5 h-5 text-[#D4AF37]" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white truncate">
                  À propos de l&apos;application &amp; du Studio RidiaLArt-Vision
                </p>
                <p className="text-xs text-slate-400 truncate mt-0.5">
                  Mamadou Baytir Ndiaye (The RidiaLArt), démarche &amp; afrofuturisme endogène
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-[#D4AF37] flex-shrink-0" />
          </button>
        </section>
      </main>
    </div>
  );
};

interface AboutPageProps {
  onBackSettings: () => void;
  onBackHome: () => void;
}

export const AboutPage: React.FC<AboutPageProps> = ({ onBackSettings, onBackHome }) => {
  const [logoError, setLogoError] = useState(false);

  return (
    <div className="h-screen w-screen bg-[#0B0A0F] text-white flex flex-col overflow-y-auto no-scrollbar select-none font-['Montserrat',sans-serif]">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 border-b border-white/10 bg-[#121018]/95 backdrop-blur-md flex items-center justify-between gap-4 flex-shrink-0">
        <button
          onClick={onBackSettings}
          className="min-h-[44px] px-3 py-2 rounded-xl hover:bg-white/10 text-slate-200 hover:text-white transition flex items-center space-x-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Réglages</span>
        </button>

        <h1 className="text-sm sm:text-base font-bold tracking-wide text-white truncate">
          À propos
        </h1>

        <button
          onClick={onBackHome}
          className="min-h-[44px] px-3.5 py-2 rounded-xl hover:bg-white/10 text-[#D4AF37] text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer"
        >
          Accueil
        </button>
      </header>

      <main className="max-w-3xl w-full mx-auto px-5 sm:px-8 py-8 space-y-12 pb-16">
        {/* Identité éditoriale */}
        <section className="flex flex-col sm:flex-row sm:items-center gap-6 border-b border-white/10 pb-8">
          <div className="w-20 h-20 rounded-2xl bg-[#16131F] border border-[#D4AF37]/50 p-1.5 flex items-center justify-center flex-shrink-0 shadow-lg shadow-[#D4AF37]/10">
            {!logoError ? (
              <img
                src="./assets/aistudio/image_16e1c57__1__b760be5b.jpg"
                alt="Logo Studio RidiaLArt-Vision"
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="w-full h-full object-cover rounded-xl"
              />
            ) : (
              <Film className="w-8 h-8 text-[#D4AF37]" />
            )}
          </div>

          <div className="space-y-2">
            <h2 className="font-['Cinzel',serif] text-2xl sm:text-3xl font-bold tracking-wide text-white text-balance">
              VoxArt Pro
            </h2>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
              <span className="text-[#D4AF37] font-semibold">Mamadou Baytir Ndiaye (The RidiaLArt)</span>
              <span aria-hidden="true">·</span>
              <span>Studio RidiaLArt-Vision</span>
              <span aria-hidden="true">·</span>
              <span>L&apos;écho visuel du patrimoine</span>
            </div>
          </div>
        </section>

        {/* 01. Genèse & Vision de l'Application VoxArt Pro */}
        <section className="space-y-4">
          <h3 className="font-['Cinzel',serif] text-lg sm:text-xl font-bold text-[#D4AF37]">
            01. Genèse &amp; Vision de VoxArt Pro
          </h3>
          <div className="space-y-4 text-sm sm:text-[15px] text-slate-200 leading-relaxed">
            <p>
              <strong>VoxArt Pro</strong> s&apos;inscrit dans la continuité de <strong>VoxArt</strong>, une application initialement centrée sur les voix off. Elle prolonge cette base en accompagnant l&apos;évolution de la création vers le montage vidéo multipistes et l&apos;expression vocale au service d&apos;une narration incarnée.
            </p>
            <p>
              Conçue dans l&apos;écosystème de <strong>Mamadou Baytir Ndiaye</strong> et du <strong>Studio RidiaLArt-Vision</strong>, l&apos;application répond au besoin de relier la voix, le rythme, l&apos;image et la création numérique dans un cadre cohérent avec sa démarche artistique : table de montage multipistes, mixage audio et voix off multi-niveaux, incrustations PIP, détourage, titrage animé et exportation locale temps réel.
            </p>
            <p className="text-slate-300">
              Sa vision pour les créateurs qui utilisent VoxArt Pro est de leur offrir un outil inscrit dans une dynamique de souveraineté créative et numérique, où la voix et le montage deviennent des leviers d&apos;expression authentiques au service de leur identité et de leur propos.
            </p>
          </div>
        </section>

        {/* 02. Identité & Biographie de l'Artiste */}
        <section className="space-y-4 border-t border-white/10 pt-10">
          <h3 className="font-['Cinzel',serif] text-lg sm:text-xl font-bold text-[#D4AF37]">
            02. Identité &amp; Parcours — Mamadou Baytir Ndiaye (The RidiaLArt)
          </h3>
          <div className="space-y-4 text-sm sm:text-[15px] text-slate-200 leading-relaxed">
            <p>
              <strong>Mamadou Baytir Ndiaye</strong>, également connu sous le nom d&apos;artiste <strong>The RidiaLArt</strong>, est un artiste visuel et créateur numérique sénégalais. Major de promotion 2026, il a obtenu le Diplôme National des Beaux-Arts (DNBA) au Département Arts Visuels de l&apos;ENAMC (Option Expression) avec la mention Très-Bien, à l&apos;issue d&apos;un mémoire de recherche-création consacré à la valorisation de la culture sénégalaise — particulièrement la musique traditionnelle portée par les musiciens sur scène — à travers l&apos;exploration de la synesthésie plastique et de la polyrythmie plastique.
            </p>
            <p>
              Sa pratique unit les arts plastiques (observation, dessin académique et figuratif, peinture, abstraction) et la création numérique (motion design, art numérique, code, intelligence artificielle et univers sonores liés au reggae dub roots fusion et au Dub Fusion). Il anime au Sénégal le <strong>Studio / Atelier RidiaLArt-Vision</strong>, espace de création, de recherche et de transmission.
            </p>
            <p className="text-slate-300">
              Parmi ses travaux et moments marquants figurent son mémoire et son exposition de fin d&apos;études autour de la traduction visuelle des instruments traditionnels (<strong>Kora, Sabar, Riti, Tama, Flûtes</strong>) et de la figure de <strong>Doudou N&apos;Diaye Rose</strong>, ainsi que des projets tels que <em>« L&apos;Empreinte Endogène »</em> et l&apos;application <strong>VoxArt</strong> puis sa continuité <strong>VoxArt Pro</strong>.
            </p>
          </div>
        </section>

        {/* 03. Démarche Artistique & Travail */}
        <section className="space-y-4 border-t border-white/10 pt-10">
          <h3 className="font-['Cinzel',serif] text-lg sm:text-xl font-bold text-[#D4AF37]">
            03. Démarche Artistique — Synesthésie &amp; Polyrythmie Plastiques
          </h3>
          <div className="space-y-4 text-sm sm:text-[15px] text-slate-200 leading-relaxed">
            <p>
              La démarche de Mamadou Baytir Ndiaye s&apos;articule autour de deux notions fondatrices : la <strong>synesthésie plastique</strong> et la <strong>polyrythmie plastique</strong>. La synesthésie plastique traduit les perceptions auditives — vibrations, timbres et sonorités des instruments traditionnels — en formes, matières, textures et couleurs, tandis que la polyrythmie plastique transpose les cadences et rythmes superposés dans l&apos;organisation spatiale et visuelle de l&apos;œuvre.
            </p>
            <p>
              Son travail s&apos;appuie sur l&apos;observation du réel et du patrimoine vivant, passe par la maîtrise des fondamentaux académiques (esquisse, dessin au trait, ombres et lumières, figuration) avant d&apos;opérer une déconstruction vers l&apos;abstraction. Il fait dialoguer la matière organique, le son, la voix, le rythme et les outils numériques pour donner une forme sensible à l&apos;onde, à la mémoire et à la présence scénique.
            </p>
            <p className="text-slate-300">
              Sa signature esthétique réside dans l&apos;articulation entre l&apos;ancrage patrimonial sénégalais et les langages numériques contemporains. Plutôt que de dissocier la tradition et l&apos;outil technique, son approche bâtit une écriture visuelle et sonore où le geste, le rythme et le code s&apos;éclairent mutuellement.
            </p>
          </div>
        </section>

        {/* 04. Le concept du Studio RidiaLArt-Vision : Afrofuturisme Endogène */}
        <section className="space-y-5 border-t border-white/10 pt-10">
          <h3 className="font-['Cinzel',serif] text-lg sm:text-xl font-bold text-[#D4AF37]">
            04. Studio RidiaLArt-Vision &amp; L&apos;Afrofuturisme Endogène
          </h3>
          <div className="space-y-4 text-sm sm:text-[15px] text-slate-200 leading-relaxed">
            <p>
              <strong>RidiaLArt-Vision</strong> — associé à <strong>The RidiaLArt</strong> et à l&apos;élan <em>« L&apos;écho visuel du patrimoine »</em> — désigne l&apos;univers de recherche, de création et de médiation artistique où la vision prolonge l&apos;héritage culturel. Il s&apos;appuie sur un <strong>afrofuturisme endogène</strong> et sur le mot d&apos;ordre <em>« Le code par nous et pour nous »</em>, affirmant que l&apos;avenir ne se calque pas sur des modèles extérieurs, mais se cultive à partir de nos propres racines et de notre propre maîtrise technique.
            </p>
            <p>
              Ce concept relie le patrimoine sénégalais — musiciens sur scène, instruments traditionnels, percussions, oralité, symbolique de la terre, de la matière et des références culturelles — aux technologies contemporaines, afin que l&apos;outil numérique prolonge la cadence endogène sans effacer l&apos;origine.
            </p>
          </div>

          {/* Citation manifeste */}
          <blockquote className="rounded-2xl bg-[#14111C] border border-[#D4AF37]/35 px-5 py-4 text-center">
            <p className="font-['Cinzel',serif] text-sm sm:text-base font-semibold text-[#D4AF37] leading-relaxed">
              « Le code par nous et pour nous. L&apos;avenir ne se calque pas, il se cultive. »
            </p>
            <footer className="text-xs text-slate-400 mt-1.5">
              Mamadou Baytir Ndiaye (The RidiaLArt) · Studio RidiaLArt-Vision
            </footer>
          </blockquote>

          {/* Palette symbolique du Studio */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="rounded-2xl bg-[#14111C] border border-white/10 p-4 space-y-1.5">
              <div className="flex items-center space-x-2">
                <span className="w-3.5 h-3.5 rounded-sm bg-[#0B0A0F] border border-white/30 flex-shrink-0" />
                <span className="text-xs font-bold text-white">Obsidienne</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                La chambre noire de création, l&apos;espace d&apos;écoute, de silence et de projection visuelle.
              </p>
            </div>

            <div className="rounded-2xl bg-[#14111C] border border-white/10 p-4 space-y-1.5">
              <div className="flex items-center space-x-2">
                <span className="w-3.5 h-3.5 rounded-sm bg-[#D4AF37] flex-shrink-0" />
                <span className="text-xs font-bold text-[#D4AF37]">Or Souverain</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                La lumière de la mémoire, le rayonnement du patrimoine oral et la souveraineté créative.
              </p>
            </div>

            <div className="rounded-2xl bg-[#14111C] border border-white/10 p-4 space-y-1.5">
              <div className="flex items-center space-x-2">
                <span className="w-3.5 h-3.5 rounded-sm bg-[#C86D51] flex-shrink-0" />
                <span className="text-xs font-bold text-[#C86D51]">Terracotta</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                La symbolique de la terre, la matière organique et l&apos;ancrage vivant de la cadence endogène.
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-white/5 flex items-center justify-between gap-4 text-xs text-slate-400">
            <span className="flex items-center space-x-2">
              <Sparkles className="w-3.5 h-3.5 text-[#D4AF37] flex-shrink-0" />
              <span>Studio RidiaLArt-Vision · L&apos;écho visuel du patrimoine</span>
            </span>
            <button
              onClick={onBackHome}
              className="text-[#D4AF37] hover:underline font-semibold whitespace-nowrap shrink-0 cursor-pointer flex items-center space-x-1"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Retour au studio</span>
            </button>
          </div>
        </section>
      </main>
    </div>
  );
};
