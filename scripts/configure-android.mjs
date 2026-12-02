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
    .replace(/versionCode\s+\d+/, 'versionCode 3')
    .replace(/versionName\s+"[^"]+"/, 'versionName "1.0.2"');
  fs.writeFileSync(buildGradlePath, gradle, 'utf8');
  console.log('Updated android/app/build.gradle to versionCode 3 / versionName 1.0.2');
}

// 3. Add Storage & Media permissions + safe application attributes in AndroidManifest.xml
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');

  const permissions = [
    '<uses-permission android:name="android.permission.INTERNET" />',
    '<uses-permission android:name="android.permission.READ_MEDIA_VIDEO" />',
    '<uses-permission android:name="android.permission.READ_MEDIA_AUDIO" />',
    '<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />',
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
  console.log('Updated AndroidManifest.xml');
}

// 4. Write Native Android MediaLibraryPlugin.java (auto-scans ALL gallery/phone videos via MediaStore, and audio only when enabled)
if (!fs.existsSync(androidJavaDir)) {
  fs.mkdirSync(androidJavaDir, { recursive: true });
}

const mediaLibraryPluginJava = `package com.snplayer.app;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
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

@CapacitorPlugin(
    name = "MediaLibrary",
    permissions = {
        @Permission(alias = "video", strings = { Manifest.permission.READ_MEDIA_VIDEO }),
        @Permission(alias = "audio", strings = { Manifest.permission.READ_MEDIA_AUDIO }),
        @Permission(alias = "storage", strings = { Manifest.permission.READ_EXTERNAL_STORAGE })
    }
)
public class MediaLibraryPlugin extends Plugin {

    private boolean isVideoPermissionGranted() {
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

    private boolean isAudioPermissionGranted() {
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
    public void checkPermissions(PluginCall call) {
        JSObject result = new JSObject();
        result.put("videoGranted", isVideoPermissionGranted());
        result.put("audioGranted", isAudioPermissionGranted());
        call.resolve(result);
    }

    @PluginMethod
    public void requestAndScan(PluginCall call) {
        boolean includeAudio = Boolean.TRUE.equals(call.getBoolean("includeAudio", false));

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            boolean hasVideo = isVideoPermissionGranted();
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
            if (!isVideoPermissionGranted()) {
                requestPermissionForAlias("storage", call, "onMediaPermissionResult");
                return;
            }
        }

        performMediaScan(call, includeAudio);
    }

    @PermissionCallback
    private void onMediaPermissionResult(PluginCall call) {
        boolean includeAudio = Boolean.TRUE.equals(call.getBoolean("includeAudio", false));
        performMediaScan(call, includeAudio);
    }

    @PluginMethod
    public void scanMedia(PluginCall call) {
        boolean includeAudio = Boolean.TRUE.equals(call.getBoolean("includeAudio", false));
        performMediaScan(call, includeAudio);
    }

    private void performMediaScan(PluginCall call, boolean includeAudio) {
        final boolean videoGranted = isVideoPermissionGranted();
        final boolean audioGranted = isAudioPermissionGranted();

        getBridge().execute(() -> {
            JSObject result = new JSObject();
            result.put("granted", videoGranted);
            result.put("videoGranted", videoGranted);
            result.put("audioGranted", audioGranted);

            JSArray videos = videoGranted ? queryVideos() : new JSArray();
            JSArray audios = (includeAudio && audioGranted) ? queryAudios() : new JSArray();

            result.put("videos", videos);
            result.put("audios", audios);
            result.put("totalAudioOnDevice", audios.length());
            call.resolve(result);
        });
    }

    private JSArray queryVideos() {
        JSArray list = new JSArray();
        ContentResolver resolver = getContext().getContentResolver();
        Uri collection = MediaStore.Video.Media.EXTERNAL_CONTENT_URI;

        String[] projection = new String[] {
            MediaStore.Video.Media._ID,
            MediaStore.Video.Media.DISPLAY_NAME,
            MediaStore.Video.Media.DATA,
            MediaStore.Video.Media.SIZE,
            MediaStore.Video.Media.DURATION,
            MediaStore.Video.Media.MIME_TYPE,
            MediaStore.Video.Media.BUCKET_DISPLAY_NAME
        };

        String selection = MediaStore.Video.Media.SIZE + " > 0";
        String sortOrder = MediaStore.Video.Media.DATE_ADDED + " DESC";

        try (Cursor cursor = resolver.query(collection, projection, selection, null, sortOrder)) {
            if (cursor == null) return list;
            int idCol = cursor.getColumnIndex(MediaStore.Video.Media._ID);
            int nameCol = cursor.getColumnIndex(MediaStore.Video.Media.DISPLAY_NAME);
            int dataCol = cursor.getColumnIndex(MediaStore.Video.Media.DATA);
            int sizeCol = cursor.getColumnIndex(MediaStore.Video.Media.SIZE);
            int durCol = cursor.getColumnIndex(MediaStore.Video.Media.DURATION);
            int mimeCol = cursor.getColumnIndex(MediaStore.Video.Media.MIME_TYPE);
            int bucketCol = cursor.getColumnIndex(MediaStore.Video.Media.BUCKET_DISPLAY_NAME);

            while (cursor.moveToNext()) {
                long id = idCol >= 0 ? cursor.getLong(idCol) : 0;
                String name = nameCol >= 0 ? cursor.getString(nameCol) : null;
                String dataPath = dataCol >= 0 ? cursor.getString(dataCol) : null;
                long size = sizeCol >= 0 ? cursor.getLong(sizeCol) : 0;
                long duration = durCol >= 0 ? cursor.getLong(durCol) : 0;
                String mime = mimeCol >= 0 ? cursor.getString(mimeCol) : "video/mp4";
                String bucket = bucketCol >= 0 ? cursor.getString(bucketCol) : "Gallery";

                if (name == null || name.isEmpty()) {
                    if (dataPath != null && !dataPath.isEmpty()) {
                        name = new File(dataPath).getName();
                    } else {
                        name = "Video_" + id + ".mp4";
                    }
                }

                String playableUri = resolvePlayableUri(collection, id, dataPath);
                if (playableUri == null) continue;

                JSObject item = new JSObject();
                item.put("id", String.valueOf(id));
                item.put("title", name);
                item.put("type", "video");
                item.put("format", extractExtension(name, "MP4"));
                item.put("playableUri", playableUri);
                item.put("folder", bucket != null && !bucket.isEmpty() ? bucket : "Gallery");
                item.put("sizeBytes", size);
                item.put("durationMs", duration);
                item.put("mimeType", mime != null ? mime : "video/mp4");
                list.put(item);
            }
        } catch (Exception ignored) {
            // Return whatever items were queried safely
        }
        return list;
    }

    private JSArray queryAudios() {
        JSArray list = new JSArray();
        ContentResolver resolver = getContext().getContentResolver();
        Uri collection = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI;

        String[] projection = new String[] {
            MediaStore.Audio.Media._ID,
            MediaStore.Audio.Media.DISPLAY_NAME,
            MediaStore.Audio.Media.DATA,
            MediaStore.Audio.Media.SIZE,
            MediaStore.Audio.Media.DURATION,
            MediaStore.Audio.Media.MIME_TYPE,
            MediaStore.Audio.Media.ALBUM
        };

        String selection = MediaStore.Audio.Media.SIZE + " > 0";
        String sortOrder = MediaStore.Audio.Media.DATE_ADDED + " DESC";

        try (Cursor cursor = resolver.query(collection, projection, selection, null, sortOrder)) {
            if (cursor == null) return list;
            int idCol = cursor.getColumnIndex(MediaStore.Audio.Media._ID);
            int nameCol = cursor.getColumnIndex(MediaStore.Audio.Media.DISPLAY_NAME);
            int dataCol = cursor.getColumnIndex(MediaStore.Audio.Media.DATA);
            int sizeCol = cursor.getColumnIndex(MediaStore.Audio.Media.SIZE);
            int durCol = cursor.getColumnIndex(MediaStore.Audio.Media.DURATION);
            int mimeCol = cursor.getColumnIndex(MediaStore.Audio.Media.MIME_TYPE);
            int albumCol = cursor.getColumnIndex(MediaStore.Audio.Media.ALBUM);

            while (cursor.moveToNext()) {
                long id = idCol >= 0 ? cursor.getLong(idCol) : 0;
                String name = nameCol >= 0 ? cursor.getString(nameCol) : null;
                String dataPath = dataCol >= 0 ? cursor.getString(dataCol) : null;
                long size = sizeCol >= 0 ? cursor.getLong(sizeCol) : 0;
                long duration = durCol >= 0 ? cursor.getLong(durCol) : 0;
                String mime = mimeCol >= 0 ? cursor.getString(mimeCol) : "audio/mpeg";
                String album = albumCol >= 0 ? cursor.getString(albumCol) : "Music";

                if (name == null || name.isEmpty()) {
                    if (dataPath != null && !dataPath.isEmpty()) {
                        name = new File(dataPath).getName();
                    } else {
                        name = "Audio_" + id + ".mp3";
                    }
                }

                String playableUri = resolvePlayableUri(collection, id, dataPath);
                if (playableUri == null) continue;

                JSObject item = new JSObject();
                item.put("id", String.valueOf(id));
                item.put("title", name);
                item.put("type", "audio");
                item.put("format", extractExtension(name, "MP3"));
                item.put("playableUri", playableUri);
                item.put("folder", album != null && !album.isEmpty() ? album : "Audio");
                item.put("sizeBytes", size);
                item.put("durationMs", duration);
                item.put("mimeType", mime != null ? mime : "audio/mpeg");
                list.put(item);
            }
        } catch (Exception ignored) {
            // Return whatever items were queried safely
        }
        return list;
    }

    private String resolvePlayableUri(Uri collection, long id, String dataPath) {
        if (dataPath != null && !dataPath.isEmpty()) {
            File f = new File(dataPath);
            if (f.exists() && f.canRead()) {
                return Uri.fromFile(f).toString();
            }
        }
        return ContentUris.withAppendedId(collection, id).toString();
    }

    private String extractExtension(String filename, String fallback) {
        int dot = filename.lastIndexOf('.');
        if (dot > 0 && dot < filename.length() - 1) {
            return filename.substring(dot + 1).toUpperCase();
        }
        return fallback;
    }
}
`;

fs.writeFileSync(path.join(androidJavaDir, 'MediaLibraryPlugin.java'), mediaLibraryPluginJava, 'utf8');
console.log('Created native MediaLibraryPlugin.java');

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
