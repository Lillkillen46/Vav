const { contextBridge, ipcRenderer } = require('electron');

const inv = (ch) => (...a) => ipcRenderer.invoke(ch, ...a);

contextBridge.exposeInMainWorld('vav', {
  platform: process.platform,
  version: (process.argv.find((a) => a.startsWith('--vav-version=')) || '').split('=')[1] || '',
  vault: {
    root: inv('vault:root'), choose: inv('vault:choose'), list: inv('vault:list'),
    read: inv('vault:read'), write: inv('vault:write'), remove: inv('vault:delete'),
    rename: inv('vault:rename'), reveal: inv('vault:reveal'), writeDataUrl: inv('vault:writeDataUrl'), abs: inv('vault:abs'),
  },
  pickFolder: inv('dialog:pickFolder'),
  pickFile: inv('dialog:pickFile'),
  openPath: inv('shell:openPath'),
  openExternal: inv('shell:openExternal'),
  openInEditor: inv('shell:openInEditor'),
  openTerminal: inv('shell:openTerminal'),
  notify: inv('notify'),
  setTitleOverlay: inv('window:setOverlay'),
  git: { snapshot: inv('git:snapshot'), changes: inv('git:changes'), undo: inv('git:undo'), ownCopy: inv('git:ownCopy'), copyChanges: inv('git:copyChanges'), bringIn: inv('git:bringIn'), dropCopy: inv('git:dropCopy') },
  term: {
    create: inv('term:create'), write: inv('term:write'), resize: inv('term:resize'), kill: inv('term:kill'),
    onData: (fn) => { const h = (_e, v) => fn(v); ipcRenderer.on('term:data', h); return () => ipcRenderer.removeListener('term:data', h); },
    onExit: (fn) => { const h = (_e, v) => fn(v); ipcRenderer.on('term:exit', h); return () => ipcRenderer.removeListener('term:exit', h); },
  },
  win: { open: inv('win:open'), fullscreen: inv('win:fullscreen') },
  wall: { add: inv('wall:add') },
  remote: {
    start: inv('remote:start'), stop: inv('remote:stop'), status: inv('remote:status'),
    onSend: (fn) => { const h = (_e, v) => fn(v); ipcRenderer.on('remote:send', h); return () => ipcRenderer.removeListener('remote:send', h); },
  },
  onTray: (fn) => { const a = () => fn('newChat'); const b = () => fn('settings'); ipcRenderer.on('tray:newChat', a); ipcRenderer.on('tray:settings', b); return () => { ipcRenderer.removeListener('tray:newChat', a); ipcRenderer.removeListener('tray:settings', b); }; },
  onVaultChanged: (fn) => { const h = (_e, v) => fn(v); ipcRenderer.on('vault:changed', h); return () => ipcRenderer.removeListener('vault:changed', h); },
  agents: {
    status: inv('agents:status'), install: inv('agents:install'), ensure: inv('agents:ensure'), loginMode: inv('agents:loginMode'), loginExternal: inv('agents:loginExternal'), prepareAll: inv('agents:prepareAll'), openrouter: inv('agents:openrouter'),
    onProgress: (fn) => { const h = (_e, v) => fn(v); ipcRenderer.on('agents:progress', h); return () => ipcRenderer.removeListener('agents:progress', h); },
  },
  install: { state: inv('install:state'), pickDir: inv('install:pickDir'), run: inv('install:run'), skip: inv('install:skip'), uninstall: inv('install:uninstall') },
  update: {
    check: inv('update:check'), state: inv('update:state'), restart: inv('update:restart'), setAuto: inv('update:setAuto'), setRepo: inv('update:setRepo'),
    onStatus: (fn) => { const h = (_e, v) => fn(v); ipcRenderer.on('update:status', h); return () => ipcRenderer.removeListener('update:status', h); },
  },
  sys: { runPrefs: inv('sys:runPrefs'), metrics: inv('sys:metrics'), login: inv('sys:login'), awake: inv('sys:awake'), userData: inv('sys:userData') },
  settings: { get: inv('settings:get'), set: inv('settings:set'), setKey: inv('settings:setKey') },
  providers: { list: inv('providers:list'), models: inv('providers:models') },
  agent: {
    run: inv('agent:run'),
    stop: inv('agent:stop'),
    onEvent: (fn) => {
      const h = (_e, ev) => fn(ev);
      ipcRenderer.on('agent:event', h);
      return () => ipcRenderer.removeListener('agent:event', h);
    },
  },
});
