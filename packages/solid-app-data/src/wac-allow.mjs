// WAC §6.1. Missing or malformed information leaves the decision to the Pod.
export function reportedWriteAccess(header, operation) {
  const modes = new Set();
  let hasUser = false;
  for (const part of (header || '').split(',')) {
    const value = part.trim();
    if (!value) {
      continue;
    }
    const parameter = /^([a-z]+)[ \t]*=[ \t]*"([a-z0-9 \t-]*)"$/i.exec(value);
    if (!parameter) {
      return null;
    }
    const group = parameter[1].toLowerCase();
    hasUser ||= group === 'user';
    if (group === 'user' || group === 'public') {
      for (const mode of parameter[2].trim().toLowerCase().split(/[ \t]+/)) {
        modes.add(mode);
      }
    }
  }
  if (modes.has('write') || (operation === 'add-member' && modes.has('append'))) {
    return true;
  }
  return hasUser ? false : null;
}
