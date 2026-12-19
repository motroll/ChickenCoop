# WeChat release staging

`tools/build-wechat-release.ps1` builds a reversible release copy from the real Cocos output at `build/wechatgame`.

The script never edits `assets/` or the original build. It writes only to `build/wechatgame-release/` and emits `build/wechatgame-release.manifest.json`. Running the script again replaces only that release directory, so rollback is deleting the release directory or rebuilding from the unchanged original output.

The release layout keeps the Cocos engine in the main package and moves `src`, `assets/main`, `assets/internal`, and `assets/resources` into WeChat subpackages. The generated `game.js` preloads those four subpackages before the existing Cocos `__initApp` path on both Android and non-Android startup. This keeps the runtime paths unchanged for `resources.load(...)` while allowing the uploader to classify the directories as subpackages.

The release copy compresses large opaque images as JPEG bytes while preserving the generated native filename, quantizes large transparent sprites, and recompresses existing JPEGs. This is deliberately limited to the release copy because Cocos' generated native filenames and import tables are build output, not source assets. `-KeepPng` is available for a visual quality comparison; it may exceed the 20 MiB subpackage budget.

The verified output from the current Cocos build is:

- main package: 3.78 MiB / 4.00 MiB
- subpackages: 19.02 MiB / 20.00 MiB
- total staged files: 22.80 MiB

The verifier checks the subpackage roots, the startup preload marker, and both size limits. It does not replace a final upload test in WeChat DevTools; that remains the final platform-side check because the editor instance is currently open and the command-line builder is single-instance locked.
