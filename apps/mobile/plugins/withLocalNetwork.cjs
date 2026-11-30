const { withAndroidManifest } = require('expo/config-plugins');
module.exports = (config) => withAndroidManifest(config, (result) => {
  const application = result.modResults.manifest.application?.[0];
  if (application) application.$['android:usesCleartextTraffic'] = process.env.LOSTLINK_LOCAL_ANDROID === '1' ? 'true' : 'false';
  return result;
});
