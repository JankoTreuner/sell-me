const mobileConfig = require('./apps/mobile/app.json');

function withMobileAssetPath(assetPath) {
  if (typeof assetPath !== 'string' || !assetPath.startsWith('./')) {
    return assetPath;
  }

  return `./apps/mobile/${assetPath.slice(2)}`;
}

const mobileExpoConfig = mobileConfig.expo;

module.exports = {
  expo: {
    ...mobileExpoConfig,
    entryPoint: './apps/mobile/index.ts',
    icon: withMobileAssetPath(mobileExpoConfig.icon),
    ios: {
      ...mobileExpoConfig.ios,
      bundleIdentifier: 'de.jankotreuner.sellme',
      infoPlist: {
        ...(mobileExpoConfig.ios?.infoPlist ?? {}),
        ITSAppUsesNonExemptEncryption: false,
      },
    },
    android: {
      ...mobileExpoConfig.android,
      adaptiveIcon: mobileExpoConfig.android?.adaptiveIcon
        ? {
            ...mobileExpoConfig.android.adaptiveIcon,
            foregroundImage: withMobileAssetPath(
              mobileExpoConfig.android.adaptiveIcon.foregroundImage,
            ),
            backgroundImage: withMobileAssetPath(
              mobileExpoConfig.android.adaptiveIcon.backgroundImage,
            ),
            monochromeImage: withMobileAssetPath(
              mobileExpoConfig.android.adaptiveIcon.monochromeImage,
            ),
          }
        : undefined,
    },
    web: {
      ...mobileExpoConfig.web,
      favicon: withMobileAssetPath(mobileExpoConfig.web?.favicon),
    },
    extra: {
      ...(mobileExpoConfig.extra ?? {}),
      eas: {
        projectId: '26359f44-1e2f-4a9b-8724-6b85e12c611e',
      },
    },
  },
};
