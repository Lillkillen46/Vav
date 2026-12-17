const { contextBridge, ipcRenderer } = require('electron');

const inv = (ch) => (...a) => ipcRenderer.invoke(ch, ...a);

contextBridge.exposeInMainWorld('kanvas', {
  platform: process.platform,
  vault: {
    root: inv('vault:root'), choose: inv('vault:choose'), list: inv('vault:list'),
    read: inv('vault:read'), write: inv('vault:write'), remove: inv('vault:delete'),
    rename: inv('vault:rename'), reveal: inv('vault:reveal'),
  },
  pickFolder: inv('dialog:pickFolder'),
  openPath: inv('shell:openPath'),
  openExternal: inv('shell:openExternal'),
  openInEditor: inv('shell:openInEditor'),
  openTerminal: inv('shell:openTerminal'),
  notify: inv('notify'),
  setTitleOverlay: inv('window:setOverlay'),
  sys: { metrics: inv('sys:metrics'), login: inv('sys:login'), awake: inv('sys:awake'), userData: inv('sys:userData') },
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
