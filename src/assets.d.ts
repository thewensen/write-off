declare module '*.mp3?inline' { const url: string; export default url }
declare module '*.bin?held' { const read: () => string; export default read }
