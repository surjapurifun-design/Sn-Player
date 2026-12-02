import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const androidResDir = path.join(rootDir, 'android', 'app', 'src', 'main', 'res');
const manifestPath = path.join(rootDir, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
const stringsPath = path.join(androidResDir, 'values', 'strings.xml');
const logoSourcePath = path.join(
  rootDir,
  'public',
  'assets',
  'aistudio',
  'file_0000000048f082089442793975541808_ad3f03d8.png'
);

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

// 2. Add Storage & Media permissions + hardware acceleration in AndroidManifest.xml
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

  if (!manifest.includes('android:hardwareAccelerated=')) {
    manifest = manifest.replace(
      '<application',
      '<application\n        android:hardwareAccelerated="true"\n        android:requestLegacyExternalStorage="true"\n        android:usesCleartextTraffic="true"'
    );
  }

  fs.writeFileSync(manifestPath, manifest, 'utf8');
  console.log('Updated AndroidManifest.xml with media permissions and hardware acceleration');
}

// 3. Apply uploaded Sn Player logo to Android launcher icons
if (fs.existsSync(logoSourcePath) && fs.existsSync(androidResDir)) {
  // Remove adaptive icon XMLs so Android displays the exact uploaded Sn Player PNG logo cleanly
  const adaptiveDir = path.join(androidResDir, 'mipmap-anydpi-v26');
  if (fs.existsSync(adaptiveDir)) {
    fs.rmSync(adaptiveDir, { recursive: true, force: true });
  }

  const mipmapDirs = [
    'mipmap-mdpi',
    'mipmap-hdpi',
    'mipmap-xhdpi',
    'mipmap-xxhdpi',
    'mipmap-xxxhdpi',
  ];

  for (const dir of mipmapDirs) {
    const targetDir = path.join(androidResDir, dir);
    if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });
    fs.copyFileSync(logoSourcePath, path.join(targetDir, 'ic_launcher.png'));
    fs.copyFileSync(logoSourcePath, path.join(targetDir, 'ic_launcher_round.png'));
    fs.copyFileSync(logoSourcePath, path.join(targetDir, 'ic_launcher_foreground.png'));
  }
  console.log('Applied uploaded Sn Player logo to Android mipmap launcher icons');
} else {
  console.warn('Warning: Uploaded logo file not found at', logoSourcePath);
}
