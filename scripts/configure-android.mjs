import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const rootDir = process.cwd();
const androidAppDir = path.join(rootDir, 'android', 'app');
const androidJavaDir = path.join(androidAppDir, 'src', 'main', 'java', 'com', 'snplayer', 'app');
const androidResDir = path.join(androidAppDir, 'src', 'main', 'res');
const manifestPath = path.join(androidAppDir, 'src', 'main', 'AndroidManifest.xml');
const buildGradlePath = path.join(androidAppDir, 'build.gradle');
const stringsPath = path.join(androidResDir, 'values', 'strings.xml');

const logoCandidates = [
  path.join(rootDir, 'public', 'sn-player-logo.png'),
  path.join(
    rootDir,
    'public',
    'assets',
    'aistudio',
    'file_0000000048f082089442793975541808_ad3f03d8.png'
  ),
];

const logoSourcePath = logoCandidates.find((p) => fs.existsSync(p));
if (!logoSourcePath) {
  console.error('FATAL: Sn Player logo file not found! Checked:', logoCandidates);
  process.exit(1);
}
console.log('Using Sn Player logo:', logoSourcePath);

// 1. Update App Name in strings.xml to "Sn Player"
if (fs.existsSync(stringsPath)) {
  let stringsXml = fs.readFileSync(stringsPath, 'utf8');
  stringsXml = stringsXml
    .replace(/<string name="app_name">[^<]*<\/string>/g, '<string name="app_name">Sn Player</string>')
    .replace(
      /<string name="title_activity_main">[^<]*<\/string>/g,
      '<string name="title_activity_main">Sn Player</string>'
    );
  fs.writeFileSync(stringsPath, stringsXml, 'utf8');
  console.log('Updated strings.xml with app name: Sn Player');
}

// 2. Bump versionCode and versionName in android/app/build.gradle
if (fs.existsSync(buildGradlePath)) {
  let gradle = fs.readFileSync(buildGradlePath, 'utf8');
  gradle = gradle
    .replace(/versionCode\s+\d+/, 'versionCode 5')
    .replace(/versionName\s+"[^"]+"/, 'versionName "1.0.4"');
  fs.writeFileSync(buildGradlePath, gradle, 'utf8');
  console.log('Updated android/app/build.gradle to versionCode 5 / versionName 1.0.4');
}

// 3. Add Storage & Media permissions (Android 8 through Android 15 + MX-style All Files Access)
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');

  const permissions = [
    '<uses-permission android:name="android.permission.INTERNET" />',
    '<uses-permission android:name="android.permission.READ_MEDIA_VIDEO" />',
    '<uses-permission android:name="android.permission.READ_MEDIA_AUDIO" />',
    '<uses-permission android:name="android.permission.READ_MEDIA_VISUAL_USER_SELECTED" />',
    '<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />',
    '<uses-permission android:name="android.permission.MANAGE_EXTERNAL_STORAGE" />',
    '<uses-permission android:name="android.permission.WAKE_LOCK" />',
  ];

  const missingPermissions = permissions.filter((perm) => {
    const nameMatch = perm.match(/android:name="([^"]+)"/);
    return nameMatch && !manifest.includes(nameMatch[1]);
  });

  if (missingPermissions.length > 0) {
    manifest = manifest.replace(
      /<application\b/,
      `${missingPermissions.join('\n    ')}\n\n    <application`
    );
  }

  const appTagMatch = manifest.match(/<application\b[^>]*>/);
  if (appTagMatch) {
    let appTag = appTagMatch[0];
    const attrs = [
      ['android:hardwareAccelerated', 'true'],
      ['android:requestLegacyExternalStorage', 'true'],
      ['android:usesCleartextTraffic', 'true'],
    ];
    for (const [attrName, attrVal] of attrs) {
      if (!appTag.includes(`${attrName}=`)) {
        appTag = appTag.replace('<application', `<application\n        ${attrName}="${attrVal}"`);
      }
    }
    manifest = manifest.replace(appTagMatch[0], appTag);
  }

  fs.writeFileSync(manifestPath, manifest, 'utf8');
  console.log('Updated AndroidManifest.xml with full media + storage permissions');
}

// 4. Write Native Android MediaLibraryPlugin.java
//    MX-Player-style auto-scanner:
//    - Uses getMediaStatus (never collides with Capacitor Plugin.checkPermissions!)
//    - Requests video + audio permissions in one flow (Android 13/14/15 + Android <=12)
//    - Supports Android 14+ READ_MEDIA_VISUAL_USER_SELECTED & Android 11+ MANAGE_EXTERNAL_STORAGE
//    - Scans MediaStore.Video + MediaStore.Audio + MediaStore.Files + direct filesystem walk
//    - Deduplicates and sorts newest first
if (!fs.existsSync(androidJavaDir)) {
  fs.mkdirSync(androidJavaDir, { recursive: true });
}

const mediaLibraryPluginJava = `package com.snplayer.app;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.File;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@CapacitorPlugin(
    name = "MediaLibrary",
    permissions = {
        @Permission(alias = "video", strings = { Manifest.permission.READ_MEDIA_VIDEO }),
        @Permission(alias = "audio", strings = { Manifest.permission.READ_MEDIA_AUDIO }),
        @Permission(alias = "storage", strings = { Manifest.permission.READ_EXTERNAL_STORAGE })
    }
)
public class MediaLibraryPlugin extends Plugin {

    private static final String PERM_VISUAL_USER_SELECTED = "android.permission.READ_MEDIA_VISUAL_USER_SELECTED";
    private static final int MAX_FS_DEPTH = 8;
    private static final int MAX_FS_FILES = 5000;

    private static final Set<String> VIDEO_EXTS = new HashSet<>(Arrays.asList(
        "mp4", "m4v", "mkv", "webm", "avi", "mov", "flv", "wmv",
        "3gp", "3g2", "ogv", "ts", "m2ts", "mts", "mpg", "mpeg", "vob", "m3u8"
    ));

    private static final Set<String> AUDIO_EXTS = new HashSet<>(Arrays.asList(
        "mp3", "wav", "flac", "ogg", "oga", "opus", "aac", "m4a",
        "wma", "amr", "aiff", "aif", "caf", "mka", "weba", "mid", "midi"
    ));

    private static final Set<String> SKIP_DIRS = new HashSet<>(Arrays.asList(
        "obb", "data", ".thumbnails", ".cache", "cache", ".trash", ".trashed",
        "lost.dir", "system volume information", "thumbnails"
    ));

    private static class MediaRecord {
        String key;
        String id;
        String title;
        String type;
        String format;
        String playableUri;
        String folder;
        String folderFullPath;
        long sizeBytes;
        long durationMs;
        String mimeType;
        long dateModifiedSec;
    }

    private boolean hasAllFilesAccess() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && Environment.isExternalStorageManager();
    }

    private boolean hasPartialVisualPermission() {
        if (Build.VERSION.SDK_INT >= 34) {
            return ContextCompat.checkSelfPermission(getContext(), PERM_VISUAL_USER_SELECTED)
                == PackageManager.PERMISSION_GRANTED;
        }
        return false;
    }

    private boolean isFullVideoPermissionGranted() {
        if (hasAllFilesAccess()) return true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return ContextCompat.checkSelfPermission(
                getContext(),
                Manifest.permission.READ_MEDIA_VIDEO
            ) == PackageManager.PERMISSION_GRANTED;
        }
        return ContextCompat.checkSelfPermission(
            getContext(),
            Manifest.permission.READ_EXTERNAL_STORAGE
        ) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean isVideoPermissionGranted() {
        return isFullVideoPermissionGranted() || hasPartialVisualPermission();
    }

    private boolean isAudioPermissionGranted() {
        if (hasAllFilesAccess()) return true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return ContextCompat.checkSelfPermission(
                getContext(),
                Manifest.permission.READ_MEDIA_AUDIO
            ) == PackageManager.PERMISSION_GRANTED;
        }
        return ContextCompat.checkSelfPermission(
            getContext(),
            Manifest.permission.READ_EXTERNAL_STORAGE
        ) == PackageManager.PERMISSION_GRANTED;
    }

    @PluginMethod
    public void getMediaStatus(PluginCall call) {
        boolean allFiles = hasAllFilesAccess();
        boolean fullVideo = isFullVideoPermissionGranted();
        boolean partialVideo = !fullVideo && hasPartialVisualPermission();
        boolean video = fullVideo || partialVideo;
        boolean audio = isAudioPermissionGranted();

        JSObject result = new JSObject();
        result.put("granted", video || audio || allFiles);
        result.put("videoGranted", video);
        result.put("audioGranted", audio);
        result.put("allFilesAccess", allFiles);
        result.put("partialVideoAccess", partialVideo);
        result.put("sdkInt", Build.VERSION.SDK_INT);
        call.resolve(result);
    }

    @PluginMethod
    public void openAllFilesAccessSettings(PluginCall call) {
        try {
            Intent intent;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                intent = new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION);
                intent.setData(Uri.parse("package:" + getContext().getPackageName()));
                if (intent.resolveActivity(getContext().getPackageManager()) == null) {
                    intent = new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION);
                }
            } else {
                intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                intent.setData(Uri.parse("package:" + getContext().getPackageName()));
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject result = new JSObject();
            result.put("opened", true);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Could not open All Files Access settings: " + e.getMessage());
        }
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.parse("package:" + getContext().getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject result = new JSObject();
            result.put("opened", true);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Could not open App Settings: " + e.getMessage());
        }
    }

    @PluginMethod
    public void requestAndScan(PluginCall call) {
        boolean includeAudio = Boolean.TRUE.equals(call.getBoolean("includeAudio", true));

        if (hasAllFilesAccess()) {
            performMediaScan(call, includeAudio);
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            boolean hasVideo = isFullVideoPermissionGranted();
            boolean hasAudio = isAudioPermissionGranted();

            if (!hasVideo && includeAudio && !hasAudio) {
                requestPermissionForAliases(new String[]{"video", "audio"}, call, "onMediaPermissionResult");
                return;
            } else if (!hasVideo) {
                requestPermissionForAlias("video", call, "onMediaPermissionResult");
                return;
            } else if (includeAudio && !hasAudio) {
                requestPermissionForAlias("audio", call, "onMediaPermissionResult");
                return;
            }
        } else {
            if (!isFullVideoPermissionGranted()) {
                requestPermissionForAlias("storage", call, "onMediaPermissionResult");
                return;
            }
        }

        performMediaScan(call, includeAudio);
    }

    @PermissionCallback
    private void onMediaPermissionResult(PluginCall call) {
        if (call == null) return;
        boolean includeAudio = Boolean.TRUE.equals(call.getBoolean("includeAudio", true));
        performMediaScan(call, includeAudio);
    }

    @PluginMethod
    public void scanMedia(PluginCall call) {
        boolean includeAudio = Boolean.TRUE.equals(call.getBoolean("includeAudio", true));
        performMediaScan(call, includeAudio);
    }

    private void performMediaScan(PluginCall call, boolean includeAudio) {
        final boolean allFiles = hasAllFilesAccess();
        final boolean fullVideo = isFullVideoPermissionGranted();
        final boolean partialVideo = !fullVideo && hasPartialVisualPermission();
        final boolean videoGranted = fullVideo || partialVideo;
        final boolean audioGranted = isAudioPermissionGranted();
        final boolean anyGranted = videoGranted || audioGranted || allFiles;

        getBridge().execute(() -> {
            Map<String, MediaRecord> videoMap = new LinkedHashMap<>();
            Map<String, MediaRecord> audioMap = new LinkedHashMap<>();

            if (videoGranted) {
                queryMediaStoreVideos(videoMap);
            }
            if (includeAudio && audioGranted) {
                queryMediaStoreAudios(audioMap);
            }
            if (anyGranted) {
                // Catch MKV, AVI, TS, FLV, Opus, M4A etc. indexed only in MediaStore.Files
                queryMediaStoreFiles(videoMap, audioMap, videoGranted, includeAudio && audioGranted);
                // Direct filesystem walk (full device on All Files Access / Android <=12, public folders on Android 13+)
                scanStorageFileSystem(videoMap, audioMap, videoGranted, includeAudio && audioGranted);
            }

            List<MediaRecord> videoList = new ArrayList<>(videoMap.values());
            List<MediaRecord> audioList = new ArrayList<>(audioMap.values());

            Comparator<MediaRecord> newestFirst = (a, b) -> Long.compare(b.dateModifiedSec, a.dateModifiedSec);
            Collections.sort(videoList, newestFirst);
            Collections.sort(audioList, newestFirst);

            JSArray videos = toJsArray(videoList);
            JSArray audios = toJsArray(audioList);

            JSObject result = new JSObject();
            result.put("granted", anyGranted);
            result.put("videoGranted", videoGranted);
            result.put("audioGranted", audioGranted);
            result.put("allFilesAccess", allFiles);
            result.put("partialVideoAccess", partialVideo);
            result.put("sdkInt", Build.VERSION.SDK_INT);
            result.put("videos", videos);
            result.put("audios", audios);
            result.put("totalAudioOnDevice", audios.length());
            call.resolve(result);
        });
    }

    private JSArray toJsArray(List<MediaRecord> records) {
        JSArray arr = new JSArray();
        for (MediaRecord r : records) {
            JSObject item = new JSObject();
            item.put("id", r.id);
            item.put("title", r.title);
            item.put("type", r.type);
            item.put("format", r.format);
            item.put("playableUri", r.playableUri);
            item.put("folder", r.folder);
            item.put("folderFullPath", r.folderFullPath != null ? r.folderFullPath : r.folder);
            item.put("sizeBytes", r.sizeBytes);
            item.put("durationMs", r.durationMs);
            item.put("mimeType", r.mimeType);
            arr.put(item);
        }
        return arr;
    }

    private void queryMediaStoreVideos(Map<String, MediaRecord> videoMap) {
        ContentResolver resolver = getContext().getContentResolver();
        Uri collection = MediaStore.Video.Media.EXTERNAL_CONTENT_URI;

        List<String> projList = new ArrayList<>(Arrays.asList(
            MediaStore.Video.Media._ID,
            MediaStore.Video.Media.DISPLAY_NAME,
            MediaStore.Video.Media.DATA,
            MediaStore.Video.Media.SIZE,
            MediaStore.Video.Media.DURATION,
            MediaStore.Video.Media.MIME_TYPE,
            MediaStore.Video.Media.BUCKET_DISPLAY_NAME,
            MediaStore.Video.Media.DATE_MODIFIED
        ));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            projList.add(MediaStore.MediaColumns.RELATIVE_PATH);
        }
        String[] projection = projList.toArray(new String[0]);

        String sortOrder = MediaStore.Video.Media.DATE_MODIFIED + " DESC";

        try (Cursor cursor = resolver.query(collection, projection, null, null, sortOrder)) {
            if (cursor == null) return;
            int idCol = cursor.getColumnIndex(MediaStore.Video.Media._ID);
            int nameCol = cursor.getColumnIndex(MediaStore.Video.Media.DISPLAY_NAME);
            int dataCol = cursor.getColumnIndex(MediaStore.Video.Media.DATA);
            int sizeCol = cursor.getColumnIndex(MediaStore.Video.Media.SIZE);
            int durCol = cursor.getColumnIndex(MediaStore.Video.Media.DURATION);
            int mimeCol = cursor.getColumnIndex(MediaStore.Video.Media.MIME_TYPE);
            int bucketCol = cursor.getColumnIndex(MediaStore.Video.Media.BUCKET_DISPLAY_NAME);
            int dateCol = cursor.getColumnIndex(MediaStore.Video.Media.DATE_MODIFIED);
            int relPathCol = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                ? cursor.getColumnIndex(MediaStore.MediaColumns.RELATIVE_PATH)
                : -1;

            while (cursor.moveToNext()) {
                long id = idCol >= 0 ? cursor.getLong(idCol) : 0;
                String name = nameCol >= 0 ? cursor.getString(nameCol) : null;
                String dataPath = dataCol >= 0 ? cursor.getString(dataCol) : null;
                String relPath = relPathCol >= 0 ? cursor.getString(relPathCol) : null;
                long size = sizeCol >= 0 ? cursor.getLong(sizeCol) : 0;
                long duration = durCol >= 0 ? cursor.getLong(durCol) : 0;
                String mime = mimeCol >= 0 ? cursor.getString(mimeCol) : "video/mp4";
                String bucket = bucketCol >= 0 ? cursor.getString(bucketCol) : null;
                long dateMod = dateCol >= 0 ? cursor.getLong(dateCol) : 0;

                if (dataPath != null && isTrashedOrHiddenPath(dataPath)) continue;
                if (name == null || name.isEmpty()) {
                    name = (dataPath != null && !dataPath.isEmpty())
                        ? new File(dataPath).getName()
                        : ("Video_" + id + ".mp4");
                }
                if (name.startsWith(".")) continue;

                String playableUri = resolvePlayableUri(collection, id, dataPath);
                if (playableUri == null) continue;

                if (size == 0 && dataPath != null) {
                    File f = new File(dataPath);
                    if (f.exists()) size = f.length();
                }

                MediaRecord rec = new MediaRecord();
                rec.key = buildDedupKey("video", dataPath, id);
                rec.id = "ms-v-" + id;
                rec.title = name;
                rec.type = "video";
                rec.format = extractExtension(name, "MP4");
                rec.playableUri = playableUri;
                rec.folder = resolveFolderName(relPath, dataPath, bucket, "Internal Storage");
                rec.folderFullPath = resolveFolderFullPath(relPath, dataPath, rec.folder);
                rec.sizeBytes = size;
                rec.durationMs = duration;
                rec.mimeType = mime != null ? mime : "video/mp4";
                rec.dateModifiedSec = dateMod;

                videoMap.put(rec.key, rec);
            }
        } catch (Exception ignored) {
        }
    }

    private void queryMediaStoreAudios(Map<String, MediaRecord> audioMap) {
        ContentResolver resolver = getContext().getContentResolver();
        Uri collection = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI;

        List<String> projList = new ArrayList<>(Arrays.asList(
            MediaStore.Audio.Media._ID,
            MediaStore.Audio.Media.DISPLAY_NAME,
            MediaStore.Audio.Media.DATA,
            MediaStore.Audio.Media.SIZE,
            MediaStore.Audio.Media.DURATION,
            MediaStore.Audio.Media.MIME_TYPE,
            MediaStore.Audio.Media.ALBUM,
            MediaStore.Audio.Media.DATE_MODIFIED
        ));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            projList.add(MediaStore.MediaColumns.RELATIVE_PATH);
        }
        String[] projection = projList.toArray(new String[0]);

        String sortOrder = MediaStore.Audio.Media.DATE_MODIFIED + " DESC";

        try (Cursor cursor = resolver.query(collection, projection, null, null, sortOrder)) {
            if (cursor == null) return;
            int idCol = cursor.getColumnIndex(MediaStore.Audio.Media._ID);
            int nameCol = cursor.getColumnIndex(MediaStore.Audio.Media.DISPLAY_NAME);
            int dataCol = cursor.getColumnIndex(MediaStore.Audio.Media.DATA);
            int sizeCol = cursor.getColumnIndex(MediaStore.Audio.Media.SIZE);
            int durCol = cursor.getColumnIndex(MediaStore.Audio.Media.DURATION);
            int mimeCol = cursor.getColumnIndex(MediaStore.Audio.Media.MIME_TYPE);
            int albumCol = cursor.getColumnIndex(MediaStore.Audio.Media.ALBUM);
            int dateCol = cursor.getColumnIndex(MediaStore.Audio.Media.DATE_MODIFIED);
            int relPathCol = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                ? cursor.getColumnIndex(MediaStore.MediaColumns.RELATIVE_PATH)
                : -1;

            while (cursor.moveToNext()) {
                long id = idCol >= 0 ? cursor.getLong(idCol) : 0;
                String name = nameCol >= 0 ? cursor.getString(nameCol) : null;
                String dataPath = dataCol >= 0 ? cursor.getString(dataCol) : null;
                String relPath = relPathCol >= 0 ? cursor.getString(relPathCol) : null;
                long size = sizeCol >= 0 ? cursor.getLong(sizeCol) : 0;
                long duration = durCol >= 0 ? cursor.getLong(durCol) : 0;
                String mime = mimeCol >= 0 ? cursor.getString(mimeCol) : "audio/mpeg";
                String album = albumCol >= 0 ? cursor.getString(albumCol) : null;
                long dateMod = dateCol >= 0 ? cursor.getLong(dateCol) : 0;

                if (dataPath != null && isTrashedOrHiddenPath(dataPath)) continue;
                if (name == null || name.isEmpty()) {
                    name = (dataPath != null && !dataPath.isEmpty())
                        ? new File(dataPath).getName()
                        : ("Audio_" + id + ".mp3");
                }
                if (name.startsWith(".")) continue;
                if (size > 0 && size < 4096) continue; // Skip tiny system click/tick sounds

                String playableUri = resolvePlayableUri(collection, id, dataPath);
                if (playableUri == null) continue;

                if (size == 0 && dataPath != null) {
                    File f = new File(dataPath);
                    if (f.exists()) size = f.length();
                }

                MediaRecord rec = new MediaRecord();
                rec.key = buildDedupKey("audio", dataPath, id);
                rec.id = "ms-a-" + id;
                rec.title = name;
                rec.type = "audio";
                rec.format = extractExtension(name, "MP3");
                rec.playableUri = playableUri;
                rec.folder = resolveFolderName(relPath, dataPath, null, (album != null && !album.isEmpty()) ? album : "Music");
                rec.folderFullPath = resolveFolderFullPath(relPath, dataPath, rec.folder);
                rec.sizeBytes = size;
                rec.durationMs = duration;
                rec.mimeType = mime != null ? mime : "audio/mpeg";
                rec.dateModifiedSec = dateMod;

                audioMap.put(rec.key, rec);
            }
        } catch (Exception ignored) {
        }
    }

    private void queryMediaStoreFiles(
        Map<String, MediaRecord> videoMap,
        Map<String, MediaRecord> audioMap,
        boolean wantVideo,
        boolean wantAudio
    ) {
        ContentResolver resolver = getContext().getContentResolver();
        Uri collection = MediaStore.Files.getContentUri("external");

        List<String> projList = new ArrayList<>(Arrays.asList(
            MediaStore.Files.FileColumns._ID,
            MediaStore.Files.FileColumns.DISPLAY_NAME,
            MediaStore.Files.FileColumns.DATA,
            MediaStore.Files.FileColumns.SIZE,
            MediaStore.Files.FileColumns.MIME_TYPE,
            MediaStore.Files.FileColumns.DATE_MODIFIED
        ));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            projList.add(MediaStore.MediaColumns.RELATIVE_PATH);
        }
        String[] projection = projList.toArray(new String[0]);

        String sortOrder = MediaStore.Files.FileColumns.DATE_MODIFIED + " DESC";

        try (Cursor cursor = resolver.query(collection, projection, null, null, sortOrder)) {
            if (cursor == null) return;
            int idCol = cursor.getColumnIndex(MediaStore.Files.FileColumns._ID);
            int nameCol = cursor.getColumnIndex(MediaStore.Files.FileColumns.DISPLAY_NAME);
            int dataCol = cursor.getColumnIndex(MediaStore.Files.FileColumns.DATA);
            int sizeCol = cursor.getColumnIndex(MediaStore.Files.FileColumns.SIZE);
            int mimeCol = cursor.getColumnIndex(MediaStore.Files.FileColumns.MIME_TYPE);
            int dateCol = cursor.getColumnIndex(MediaStore.Files.FileColumns.DATE_MODIFIED);
            int relPathCol = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                ? cursor.getColumnIndex(MediaStore.MediaColumns.RELATIVE_PATH)
                : -1;

            while (cursor.moveToNext()) {
                String dataPath = dataCol >= 0 ? cursor.getString(dataCol) : null;
                String relPath = relPathCol >= 0 ? cursor.getString(relPathCol) : null;
                String name = nameCol >= 0 ? cursor.getString(nameCol) : null;
                String mime = mimeCol >= 0 ? cursor.getString(mimeCol) : null;

                if (dataPath != null && isTrashedOrHiddenPath(dataPath)) continue;
                if ((name == null || name.isEmpty()) && dataPath != null && !dataPath.isEmpty()) {
                    name = new File(dataPath).getName();
                }
                if (name == null || name.isEmpty() || name.startsWith(".")) continue;

                String ext = extractExtension(name, "").toLowerCase(Locale.ROOT);
                boolean isVid = VIDEO_EXTS.contains(ext) || (mime != null && mime.startsWith("video/"));
                boolean isAud = !isVid && (AUDIO_EXTS.contains(ext) || (mime != null && mime.startsWith("audio/")));

                if (isVid && !wantVideo) continue;
                if (isAud && !wantAudio) continue;
                if (!isVid && !isAud) continue;

                long id = idCol >= 0 ? cursor.getLong(idCol) : 0;
                long size = sizeCol >= 0 ? cursor.getLong(sizeCol) : 0;
                long dateMod = dateCol >= 0 ? cursor.getLong(dateCol) : 0;

                if (isAud && size > 0 && size < 4096) continue;

                String type = isVid ? "video" : "audio";
                String key = buildDedupKey(type, dataPath, id);
                Map<String, MediaRecord> targetMap = isVid ? videoMap : audioMap;
                if (targetMap.containsKey(key)) continue;

                Uri itemCollection = isVid
                    ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI
                    : MediaStore.Audio.Media.EXTERNAL_CONTENT_URI;
                String playableUri = resolvePlayableUri(itemCollection, id, dataPath);
                if (playableUri == null) continue;

                MediaRecord rec = new MediaRecord();
                rec.key = key;
                rec.id = "ms-f-" + id;
                rec.title = name;
                rec.type = type;
                rec.format = ext.isEmpty() ? (isVid ? "VIDEO" : "AUDIO") : ext.toUpperCase(Locale.ROOT);
                rec.playableUri = playableUri;
                rec.folder = resolveFolderName(relPath, dataPath, null, "Internal Storage");
                rec.folderFullPath = resolveFolderFullPath(relPath, dataPath, rec.folder);
                rec.sizeBytes = size;
                rec.durationMs = 0;
                rec.mimeType = mime != null ? mime : (isVid ? "video/mp4" : "audio/mpeg");
                rec.dateModifiedSec = dateMod;

                targetMap.put(key, rec);
            }
        } catch (Exception ignored) {
        }
    }

    private void scanStorageFileSystem(
        Map<String, MediaRecord> videoMap,
        Map<String, MediaRecord> audioMap,
        boolean wantVideo,
        boolean wantAudio
    ) {
        List<File> roots = collectStorageRoots();
        int[] counter = new int[] { 0 };
        for (File root : roots) {
            if (root != null && root.exists() && root.isDirectory() && root.canRead()) {
                walkDirectory(root, 0, counter, videoMap, audioMap, wantVideo, wantAudio);
            }
        }
    }

    private List<File> collectStorageRoots() {
        List<File> roots = new ArrayList<>();
        Set<String> seen = new HashSet<>();

        File primary = Environment.getExternalStorageDirectory();
        if (primary != null && primary.exists()) {
            seen.add(primary.getAbsolutePath());
            roots.add(primary);
        }

        // Also detect removable SD cards via getExternalFilesDirs
        try {
            File[] extDirs = getContext().getExternalFilesDirs(null);
            if (extDirs != null) {
                for (File dir : extDirs) {
                    if (dir == null) continue;
                    String abs = dir.getAbsolutePath();
                    int idx = abs.indexOf("/Android/data");
                    if (idx > 0) {
                        File volRoot = new File(abs.substring(0, idx));
                        if (volRoot.exists() && volRoot.canRead() && seen.add(volRoot.getAbsolutePath())) {
                            roots.add(volRoot);
                        }
                    }
                }
            }
        } catch (Exception ignored) {
        }

        return roots;
    }

    private void walkDirectory(
        File dir,
        int depth,
        int[] counter,
        Map<String, MediaRecord> videoMap,
        Map<String, MediaRecord> audioMap,
        boolean wantVideo,
        boolean wantAudio
    ) {
        if (depth > MAX_FS_DEPTH || counter[0] >= MAX_FS_FILES) return;

        File[] children;
        try {
            children = dir.listFiles();
        } catch (Exception e) {
            return;
        }
        if (children == null) return;

        for (File child : children) {
            if (counter[0] >= MAX_FS_FILES) return;
            String name = child.getName();
            if (name == null || name.isEmpty() || name.startsWith(".")) continue;

            if (child.isDirectory()) {
                String lower = name.toLowerCase(Locale.ROOT);
                if (SKIP_DIRS.contains(lower)) continue;
                walkDirectory(child, depth + 1, counter, videoMap, audioMap, wantVideo, wantAudio);
            } else if (child.isFile() && child.canRead()) {
                String ext = extractExtension(name, "").toLowerCase(Locale.ROOT);
                boolean isVid = VIDEO_EXTS.contains(ext);
                boolean isAud = !isVid && AUDIO_EXTS.contains(ext);
                if (isVid && !wantVideo) continue;
                if (isAud && !wantAudio) continue;
                if (!isVid && !isAud) continue;

                long size = child.length();
                if (size <= 0) continue;
                if (isAud && size < 4096) continue;

                String path = child.getAbsolutePath();
                String type = isVid ? "video" : "audio";
                String key = buildDedupKey(type, path, Math.abs(path.hashCode()));
                Map<String, MediaRecord> targetMap = isVid ? videoMap : audioMap;
                if (targetMap.containsKey(key)) continue;

                counter[0]++;
                String folderName = resolveFolderName(null, path, null, "Internal Storage");
                String folderFull = resolveFolderFullPath(null, path, folderName);

                MediaRecord rec = new MediaRecord();
                rec.key = key;
                rec.id = "fs-" + type.charAt(0) + "-" + Integer.toHexString(path.hashCode()) + "-" + size;
                rec.title = name;
                rec.type = type;
                rec.format = ext.toUpperCase(Locale.ROOT);
                rec.playableUri = Uri.fromFile(child).toString();
                rec.folder = folderName;
                rec.folderFullPath = folderFull;
                rec.sizeBytes = size;
                rec.durationMs = 0;
                rec.mimeType = isVid ? ("video/" + ext) : ("audio/" + ext);
                rec.dateModifiedSec = child.lastModified() / 1000L;

                targetMap.put(key, rec);
            }
        }
    }

    private boolean isTrashedOrHiddenPath(String path) {
        String lower = path.toLowerCase(Locale.ROOT);
        return lower.contains("/.trash")
            || lower.contains("/.thumbnails")
            || lower.contains("/.cache/")
            || lower.contains("/android/data/")
            || lower.contains("/android/obb/");
    }

    private String buildDedupKey(String type, String dataPath, long id) {
        if (dataPath != null && !dataPath.isEmpty()) {
            return type + ":" + dataPath.trim().toLowerCase(Locale.ROOT);
        }
        return type + ":id:" + id;
    }

    private String normalizeStorageFolderName(String rawName) {
        if (rawName == null) return null;
        String clean = rawName.trim();
        if (clean.isEmpty() || clean.equals("0") || clean.equalsIgnoreCase("emulated") || clean.equalsIgnoreCase("sdcard0")) {
            return "Internal Storage";
        }
        return clean;
    }

    private String resolveFolderName(String relPath, String dataPath, String bucket, String fallback) {
        // 1. Prefer real parent folder from DATA file path (e.g. /storage/emulated/0/Download/x.mp4 -> Download)
        if (dataPath != null && !dataPath.isEmpty()) {
            File parent = new File(dataPath).getParentFile();
            if (parent != null) {
                String candidate = normalizeStorageFolderName(parent.getName());
                if (candidate != null) return candidate;
            }
        }
        // 2. Next prefer Android 10+ RELATIVE_PATH (e.g. "DCIM/Camera/" -> "Camera", "Download/" -> "Download")
        if (relPath != null && !relPath.trim().isEmpty()) {
            String trimmed = relPath.trim();
            while (trimmed.endsWith("/")) trimmed = trimmed.substring(0, trimmed.length() - 1);
            while (trimmed.startsWith("/")) trimmed = trimmed.substring(1);
            if (!trimmed.isEmpty()) {
                int lastSlash = trimmed.lastIndexOf('/');
                String leaf = lastSlash >= 0 ? trimmed.substring(lastSlash + 1) : trimmed;
                String candidate = normalizeStorageFolderName(leaf);
                if (candidate != null) return candidate;
            }
        }
        // 3. Fallback to MediaStore BUCKET_DISPLAY_NAME
        if (bucket != null && !bucket.trim().isEmpty()) {
            String candidate = normalizeStorageFolderName(bucket);
            if (candidate != null) return candidate;
        }
        return fallback;
    }

    private String resolveFolderFullPath(String relPath, String dataPath, String fallbackFolder) {
        if (relPath != null && !relPath.trim().isEmpty()) {
            String trimmed = relPath.trim();
            while (trimmed.endsWith("/")) trimmed = trimmed.substring(0, trimmed.length() - 1);
            while (trimmed.startsWith("/")) trimmed = trimmed.substring(1);
            if (!trimmed.isEmpty()) {
                return trimmed.replace("/", " / ");
            }
        }
        if (dataPath != null && !dataPath.isEmpty()) {
            File parent = new File(dataPath).getParentFile();
            if (parent != null) {
                String abs = parent.getAbsolutePath();
                String primaryPrefix = "/storage/emulated/0";
                if (abs.equals(primaryPrefix)) {
                    return "Internal Storage";
                }
                if (abs.startsWith(primaryPrefix + "/")) {
                    String sub = abs.substring(primaryPrefix.length() + 1);
                    if (!sub.isEmpty()) return sub.replace("/", " / ");
                }
                if (abs.startsWith("/storage/")) {
                    String sub = abs.substring("/storage/".length());
                    if (!sub.isEmpty()) return sub.replace("/", " / ");
                }
            }
        }
        return fallbackFolder;
    }

    private String resolvePlayableUri(Uri collection, long id, String dataPath) {
        if (dataPath != null && !dataPath.isEmpty()) {
            File f = new File(dataPath);
            if (f.exists() && f.canRead()) {
                return Uri.fromFile(f).toString();
            }
        }
        if (id > 0) {
            return ContentUris.withAppendedId(collection, id).toString();
        }
        return null;
    }

    private String extractExtension(String filename, String fallback) {
        int dot = filename.lastIndexOf('.');
        if (dot > 0 && dot < filename.length() - 1) {
            return filename.substring(dot + 1).toUpperCase(Locale.ROOT);
        }
        return fallback;
    }
}
`;

fs.writeFileSync(path.join(androidJavaDir, 'MediaLibraryPlugin.java'), mediaLibraryPluginJava, 'utf8');
console.log('Created native MX-style MediaLibraryPlugin.java');

// 5. Register MediaLibraryPlugin in MainActivity.java
const mainActivityJava = `package com.snplayer.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MediaLibraryPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
`;
fs.writeFileSync(path.join(androidJavaDir, 'MainActivity.java'), mainActivityJava, 'utf8');
console.log('Updated MainActivity.java to register MediaLibraryPlugin');

// 6. Remove ALL default Capacitor vector/drawable launcher icon overrides
const staleIconFiles = [
  path.join(androidResDir, 'drawable', 'ic_launcher_background.xml'),
  path.join(androidResDir, 'drawable-v24', 'ic_launcher_foreground.xml'),
  path.join(androidResDir, 'drawable-anydpi-v24', 'ic_launcher_foreground.xml'),
  path.join(androidResDir, 'drawable-anydpi-v24', '$ic_launcher_foreground__0.xml'),
];
for (const stale of staleIconFiles) {
  if (fs.existsSync(stale)) {
    fs.unlinkSync(stale);
    console.log('Removed default Capacitor icon file:', path.relative(rootDir, stale));
  }
}

// Check for ImageMagick convert
let hasConvert = false;
try {
  execFileSync('convert', ['-version'], { stdio: 'ignore' });
  hasConvert = true;
} catch {
  hasConvert = false;
}

// 7. Write Adaptive Icon background color (#000000 matches outer frame of Sn Player logo seamlessly)
const valuesDir = path.join(androidResDir, 'values');
if (!fs.existsSync(valuesDir)) fs.mkdirSync(valuesDir, { recursive: true });
fs.writeFileSync(
  path.join(valuesDir, 'ic_launcher_background.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#000000</color>
</resources>
`,
  'utf8'
);

// 8. Write Adaptive Icon XMLs (Android 8+ / ColorOS / OneUI / MIUI / Pixel)
const adaptiveDir = path.join(androidResDir, 'mipmap-anydpi-v26');
if (!fs.existsSync(adaptiveDir)) fs.mkdirSync(adaptiveDir, { recursive: true });

const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
`;
fs.writeFileSync(path.join(adaptiveDir, 'ic_launcher.xml'), adaptiveXml, 'utf8');
fs.writeFileSync(path.join(adaptiveDir, 'ic_launcher_round.xml'), adaptiveXml, 'utf8');

// 9. Generate crisp PNG launcher icons AND properly padded adaptive foreground icons across all DPIs
const mipmapTargets = [
  { dir: 'mipmap-mdpi', legacySize: 48, adaptiveSize: 108 },
  { dir: 'mipmap-hdpi', legacySize: 72, adaptiveSize: 162 },
  { dir: 'mipmap-xhdpi', legacySize: 96, adaptiveSize: 216 },
  { dir: 'mipmap-xxhdpi', legacySize: 144, adaptiveSize: 324 },
  { dir: 'mipmap-xxxhdpi', legacySize: 192, adaptiveSize: 432 },
];

for (const { dir, legacySize, adaptiveSize } of mipmapTargets) {
  const targetDir = path.join(androidResDir, dir);
  if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

  const outLauncher = path.join(targetDir, 'ic_launcher.png');
  const outRound = path.join(targetDir, 'ic_launcher_round.png');
  const outForeground = path.join(targetDir, 'ic_launcher_foreground.png');

  if (hasConvert) {
    execFileSync('convert', [
      logoSourcePath,
      '-filter',
      'Lanczos',
      '-resize',
      `${legacySize}x${legacySize}!`,
      outLauncher,
    ]);
    fs.copyFileSync(outLauncher, outRound);

    const innerSize = Math.round(adaptiveSize * 0.74);
    execFileSync('convert', [
      logoSourcePath,
      '-filter',
      'Lanczos',
      '-resize',
      `${innerSize}x${innerSize}!`,
      '-background',
      'none',
      '-gravity',
      'center',
      '-extent',
      `${adaptiveSize}x${adaptiveSize}`,
      outForeground,
    ]);
  } else {
    fs.copyFileSync(logoSourcePath, outLauncher);
    fs.copyFileSync(logoSourcePath, outRound);
    fs.copyFileSync(logoSourcePath, outForeground);
  }
}
console.log('Generated Sn Player legacy + adaptive launcher icons across all Android DPIs');

// 10. Replace all default Capacitor splash.png files with dark Sn Player branded splash
function findSplashFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findSplashFiles(full));
    } else if (entry.name === 'splash.png') {
      results.push(full);
    }
  }
  return results;
}

const splashFiles = findSplashFiles(androidResDir);
for (const splashPath of splashFiles) {
  if (hasConvert) {
    const isLand = splashPath.includes('-land-');
    const w = isLand ? 960 : 540;
    const h = isLand ? 540 : 960;
    const logoDim = 220;
    execFileSync('convert', [
      '-size',
      `${w}x${h}`,
      'xc:#080b12',
      '(',
      logoSourcePath,
      '-filter',
      'Lanczos',
      '-resize',
      `${logoDim}x${logoDim}!`,
      ')',
      '-gravity',
      'center',
      '-composite',
      splashPath,
    ]);
  } else {
    fs.copyFileSync(logoSourcePath, splashPath);
  }
}
console.log(`Replaced ${splashFiles.length} splash screen image(s) with Sn Player branding`);
