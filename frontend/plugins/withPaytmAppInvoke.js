const { withAppDelegate, withInfoPlist } = require('@expo/config-plugins');

const withPaytmAppInvoke = config => {
  const mid = (process.env.EXPO_PUBLIC_PAYTM_MID || '').trim();

  config = withInfoPlist(config, mod => {
    const plist = mod.modResults;
    const querySchemes = plist.LSApplicationQueriesSchemes || [];
    if (!querySchemes.includes('paytm')) {
      plist.LSApplicationQueriesSchemes = [...querySchemes, 'paytm'];
    }

    if (mid) {
      const callbackScheme = `paytm${mid}`;
      const urlTypes = plist.CFBundleURLTypes || [];
      const alreadyConfigured = urlTypes.some(type =>
        (type.CFBundleURLSchemes || []).includes(callbackScheme)
      );
      if (!alreadyConfigured) {
        plist.CFBundleURLTypes = [
          ...urlTypes,
          { CFBundleURLSchemes: [callbackScheme] },
        ];
      }
    }

    return mod;
  });

  config = withAppDelegate(config, mod => {
    const notification =
      '    NotificationCenter.default.post(name: Notification.Name("appInvokeNotification"), object: nil, userInfo: ["appInvokeNotificationKey": url.absoluteString])\n';
    const methodMarker = '    return super.application(app, open: url, options: options)';
    if (!mod.modResults.contents.includes('appInvokeNotificationKey')) {
      if (!mod.modResults.contents.includes(methodMarker)) {
        throw new Error('Could not locate the iOS URL handler required by the Paytm SDK.');
      }
      mod.modResults.contents = mod.modResults.contents.replace(
        methodMarker,
        `${notification}${methodMarker}`,
      );
    }
    return mod;
  });

  return config;
};

module.exports = withPaytmAppInvoke;
