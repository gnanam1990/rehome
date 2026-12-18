// Import this before @openuidev/react-lang. It sets the flag that stops the OpenUI devtools widget
// from auto-mounting, so the Ask page never loads remote scripts and works offline.
const AUTO_MOUNT_FLAG=Symbol.for('openui.devtools.autoMount')
globalThis[AUTO_MOUNT_FLAG]=true
