// Arco 4 packaging: upstream Orca config with Arco 4's identity, so it installs beside Orca and Arco 3.
const upstream = require('../electron-builder.config.cjs')

const ARCO4_VERSION = process.env.ARCO4_BUILD_VERSION || '4.0.0'

module.exports = {
  ...upstream,
  appId: 'com.mota.arco4',
  productName: 'arco4',
  protocols: [{ name: 'Arco 4', schemes: ['arco4'] }],
  // Packaged name drives userData (~/.config/arco4) and WM_CLASS; version is the Arco 4 line.
  extraMetadata: {
    ...upstream.extraMetadata,
    name: 'arco4',
    productName: 'arco4',
    desktopName: 'arco4.desktop',
    version: ARCO4_VERSION
  },
  linux: {
    ...upstream.linux,
    executableName: 'arco4',
    target: ['deb'],
    maintainer: 'Matheus Mota',
    desktop: {
      entry: {
        ...upstream.linux.desktop.entry,
        Name: 'Arco 4',
        StartupWMClass: 'arco4',
        GenericName: 'Agent workspace'
      }
    }
  },
  deb: {
    ...upstream.deb,
    packageName: 'arco4',
    artifactName: 'arco4_${version}_${arch}.${ext}',
    afterInstall: 'resources/linux/packaging/arco4-after-install.sh',
    afterRemove: 'resources/linux/packaging/arco4-after-remove.sh'
  },
  // The `arco` CLI runs this entry with the app executable in Node mode, outside app.asar.
  asarUnpack: [...upstream.asarUnpack, 'out/main/arco-cli-entry.js'],
  // No Arco 4 release feed yet: never publish to, or update from, upstream releases.
  publish: null
}
