// Keeps amounts out of the small picture Android shows in the recent apps
// view. Android 13 and newer have a switch for exactly that, and screenshots
// still work. Older versions only have FLAG_SECURE, which also blocks
// screenshots and screen recording inside the app. It is set in onCreate, not
// from JavaScript, so there is no moment when the picture could be taken.
// (On iPhone, LockGate covers the app before the picture is taken.)
const { withMainActivity } = require('expo/config-plugins');

const MARK = 'with-private-recents';
const CODE = `
    // ${MARK} (app plugin)
    if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.TIRAMISU) {
      setRecentsScreenshotEnabled(false)
    } else {
      window.addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE)
    }`;

/** Adds the code right after super.onCreate. Throws when there is no such line, so a build can't lose it silently. */
function addPrivateRecents(source) {
  if (source.includes(MARK)) return source;
  const changed = source.replace(/super\.onCreate\([^)\n]*\)/, (line) => line + CODE);
  if (changed === source) throw new Error(`${MARK}: no super.onCreate(...) in MainActivity`);
  return changed;
}

module.exports = function withPrivateRecents(config) {
  return withMainActivity(config, (cfg) => {
    if (cfg.modResults.language !== 'kt') throw new Error(`${MARK}: MainActivity is not Kotlin`);
    cfg.modResults.contents = addPrivateRecents(cfg.modResults.contents);
    return cfg;
  });
};
module.exports.addPrivateRecents = addPrivateRecents;
