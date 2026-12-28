let workspace;
export function setLocalWorkspace(value){workspace=value;}
export function localWorkspace(){return workspace;}

// Keep on-device connections available for explicit selection only.
export function canDefaultModel(config) {
  try {
    const url = new URL(config.base_url);
    const host = url.hostname.replace(/\.$/, '');
    return url.protocol === 'https:' && !/^(?:127\.|0\.0\.0\.0$|\[::1\]$|(?:.*\.)?localhost$|host\.boxlite\.internal$)/.test(host);
  } catch {
    return false;
  }
}
