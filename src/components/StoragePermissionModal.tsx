import React from 'react';
import {
  FileVideo,
  FolderOpen,
  HardDrive,
  RefreshCw,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import { APP_LOGO_URL, APP_NAME } from '../types/playerSettings';

interface StoragePermissionModalProps {
  isOpen: boolean;
  onClose: () => void;
  isNativeAndroid: boolean;
  includeAudioEnabled: boolean;
  permissionPreviouslyDenied: boolean;
  hasAllFilesAccess: boolean;
  canUseAllFilesAccess: boolean;
  isScanning: boolean;
  scannedCount: number;
  onGrantFolderScan: () => void;
  onOpenAllFilesAccess: () => void;
  onOpenAndroidSettings: () => void;
  onPickFilesFallback: () => void;
  onOpenSettings: () => void;
}

export const StoragePermissionModal: React.FC<StoragePermissionModalProps> = ({
  isOpen,
  onClose,
  isNativeAndroid,
  includeAudioEnabled,
  permissionPreviouslyDenied,
  hasAllFilesAccess,
  canUseAllFilesAccess,
  isScanning,
  scannedCount,
  onGrantFolderScan,
  onOpenAllFilesAccess,
  onOpenAndroidSettings,
  onPickFilesFallback,
  onOpenSettings,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="storage-perm-title"
    >
      <button
        type="button"
        aria-label="Close permission dialog"
        onClick={onClose}
        className="fixed inset-0 bg-black/70 backdrop-blur-sm"
      />

      <div className="relative z-10 w-full max-w-md rounded-2xl bg-[#0e1422] border border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 pt-5 pb-4 flex items-start justify-between gap-4 border-b border-slate-800/80">
          <div className="flex items-center gap-3">
            <img
              src={APP_LOGO_URL}
              alt={`${APP_NAME} logo`}
              className="w-11 h-11 rounded-xl object-cover border border-slate-700/80 shrink-0"
            />
            <div>
              <h2
                id="storage-perm-title"
                className="text-base font-semibold text-white tracking-tight"
              >
                {isNativeAndroid ? 'Media & Storage Permission' : 'File Manager Permission'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {isNativeAndroid
                  ? `Auto-sync all phone Videos & Audio into ${APP_NAME}`
                  : `${APP_NAME} wants to scan your media folder`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-4 space-y-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
            <p className="text-xs text-slate-300 leading-relaxed">
              {isNativeAndroid ? (
                <>
                  Allow media permission once and{' '}
                  <span className="text-white font-medium">{APP_NAME}</span> will{' '}
                  <span className="text-sky-300 font-medium">
                    automatically sync every Video &amp; Audio file
                  </span>{' '}
                  from Gallery, Downloads, Camera, WhatsApp, Movies, Music, and File Manager —
                  no manual selection needed.
                </>
              ) : (
                <>
                  Allow access to select your Device Storage or Media folder. All videos and
                  audio inside that folder will automatically appear in your{' '}
                  <span className="text-white font-medium">{APP_NAME}</span> playlist. Files
                  stay 100% private on your device.
                </>
              )}
            </p>
          </div>

          {isNativeAndroid && permissionPreviouslyDenied && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 space-y-2">
              <p className="text-xs font-medium text-amber-300">
                Permission was blocked by Android
              </p>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Open App Settings → Permissions and allow <strong>Music and audio</strong> +{' '}
                <strong>Photos and videos</strong> (or enable All Files Access below), then come
                back to {APP_NAME}.
              </p>
            </div>
          )}

          {/* Audio Import Toggle Notice */}
          <div className="rounded-xl bg-slate-900/80 border border-slate-800/90 px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-200">
                Auto-Sync Phone Audio + Videos
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {includeAudioEnabled
                  ? 'ON — Both Videos and Audio files sync automatically.'
                  : 'OFF — Only Videos sync (turn ON in Settings to include Audio).'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              className="shrink-0 text-xs font-medium text-sky-400 hover:text-sky-300 whitespace-nowrap underline underline-offset-4"
            >
              {includeAudioEnabled ? 'ON' : 'Turn ON'}
            </button>
          </div>

          {isScanning && (
            <p className="text-xs font-mono-num text-sky-400 text-center">
              {isNativeAndroid
                ? 'Scanning phone storage for all videos & audio…'
                : `Scanning media files… (${scannedCount} found)`}
            </p>
          )}
        </div>

        {/* Actions */}
        <div className="px-5 py-4 bg-slate-950/60 border-t border-slate-800/80 flex flex-col gap-2.5">
          <button
            type="button"
            disabled={isScanning}
            onClick={onGrantFolderScan}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            {isScanning ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <FolderOpen className="w-4 h-4" />
            )}
            <span>
              {isScanning
                ? 'Syncing Phone Media…'
                : isNativeAndroid
                ? includeAudioEnabled
                  ? 'Allow & Auto-Sync All Videos + Audio'
                  : 'Allow & Auto-Sync All Gallery Videos'
                : 'Allow & Scan File Manager Folder'}
            </span>
          </button>

          {isNativeAndroid && canUseAllFilesAccess && !hasAllFilesAccess && (
            <button
              type="button"
              disabled={isScanning}
              onClick={onOpenAllFilesAccess}
              className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-sky-300 text-xs font-medium flex items-center justify-center gap-2 border border-sky-500/30 transition-colors"
            >
              <HardDrive className="w-3.5 h-3.5 shrink-0" />
              <span>Allow All Files Access (MX Deep Scan)</span>
            </button>
          )}

          {isNativeAndroid && permissionPreviouslyDenied ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onOpenAndroidSettings}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-800 text-slate-100 text-xs font-medium flex items-center justify-center gap-1.5 border border-slate-700/80 transition-colors whitespace-nowrap"
              >
                <Settings className="w-3.5 h-3.5 text-sky-400" />
                <span>App Permissions</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-transparent hover:bg-slate-800/60 text-slate-400 hover:text-slate-200 text-xs font-medium border border-slate-800 transition-colors whitespace-nowrap"
              >
                Not Now
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isScanning}
                onClick={onPickFilesFallback}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-800 text-slate-200 text-xs font-medium flex items-center justify-center gap-1.5 border border-slate-700/80 transition-colors whitespace-nowrap"
              >
                <FileVideo className="w-3.5 h-3.5 text-sky-400" />
                <span>Pick Manually</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-transparent hover:bg-slate-800/60 text-slate-400 hover:text-slate-200 text-xs font-medium border border-slate-800 transition-colors whitespace-nowrap"
              >
                Not Now
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
