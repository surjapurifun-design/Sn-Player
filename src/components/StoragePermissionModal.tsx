import React from 'react';
import { FileVideo, FolderOpen, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { APP_LOGO_URL, APP_NAME } from '../types/playerSettings';

interface StoragePermissionModalProps {
  isOpen: boolean;
  onClose: () => void;
  isNativeAndroid: boolean;
  includeAudioEnabled: boolean;
  isScanning: boolean;
  scannedCount: number;
  onGrantFolderScan: () => void;
  onPickFilesFallback: () => void;
  onOpenSettings: () => void;
}

export const StoragePermissionModal: React.FC<StoragePermissionModalProps> = ({
  isOpen,
  onClose,
  isNativeAndroid,
  includeAudioEnabled,
  isScanning,
  scannedCount,
  onGrantFolderScan,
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
                {isNativeAndroid ? 'Gallery & Storage Permission' : 'File Manager Permission'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {isNativeAndroid
                  ? `Auto-sync all phone videos into ${APP_NAME}`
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
                  Allow media access so{' '}
                  <span className="text-white font-medium">{APP_NAME}</span> can{' '}
                  <span className="text-sky-300 font-medium">automatically sync every video</span>{' '}
                  from your Gallery, Camera, Downloads, and File Manager into your playlist
                  — no need to add files one by one.
                </>
              ) : (
                <>
                  Allow access to select your Device Storage or Videos folder. All
                  videos inside that folder will automatically appear in your{' '}
                  <span className="text-white font-medium">{APP_NAME}</span> playlist.
                  Files stay 100% private on your device.
                </>
              )}
            </p>
          </div>

          {/* Audio Import Condition Notice */}
          <div className="rounded-xl bg-slate-900/80 border border-slate-800/90 px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-200">
                Audio File Manager Import
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {includeAudioEnabled
                  ? 'Enabled — Videos and Audio files will both auto-sync.'
                  : 'Disabled — Only Videos will auto-sync until turned ON in Settings.'}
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
                ? 'Syncing all phone videos…'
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
                ? 'Syncing Videos…'
                : isNativeAndroid
                ? 'Allow & Auto-Sync All Gallery Videos'
                : 'Allow & Scan File Manager Folder'}
            </span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={isScanning}
              onClick={onPickFilesFallback}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-800 text-slate-200 text-xs font-medium flex items-center justify-center gap-1.5 border border-slate-700/80 transition-colors whitespace-nowrap"
            >
              <FileVideo className="w-3.5 h-3.5 text-sky-400" />
              <span>Pick Files Manually</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-transparent hover:bg-slate-800/60 text-slate-400 hover:text-slate-200 text-xs font-medium border border-slate-800 transition-colors whitespace-nowrap"
            >
              Not Now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
