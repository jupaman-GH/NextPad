export interface BreadcrumbSegment {
  label: string;
  path: string;
  kind: 'root' | 'folder' | 'file';
}

/** Divide una ruta de Windows o POSIX en segmentos para la barra de migas. */
export function pathSegments(path: string | null | undefined): BreadcrumbSegment[] {
  if (!path) {
    return [];
  }
  const trimmed = path.trim();
  if (!trimmed) {
    return [];
  }
  const segments: BreadcrumbSegment[] = [];
  const drive = /^([a-zA-Z]:)[\\/]?(.*)$/.exec(trimmed);
  let rest: string;
  let prefix: string;
  if (drive) {
    prefix = `${drive[1]}\\`;
    segments.push({ label: drive[1], path: `${drive[1]}\\`, kind: 'root' });
    rest = drive[2];
  } else if (/^[\\/]{2}/.test(trimmed)) {
    // Ruta UNC: \\servidor\recurso
    const parts = trimmed.replace(/\\/g, '/').replace(/^\/+/, '').split('/');
    const server = parts.shift() ?? '';
    const share = parts.shift() ?? '';
    prefix = `\\\\${server}\\${share}`;
    segments.push({ label: prefix, path: prefix, kind: 'root' });
    rest = parts.join('/');
  } else if (/^[\\/]/.test(trimmed)) {
    prefix = trimmed[0];
    segments.push({ label: prefix, path: prefix, kind: 'root' });
    rest = trimmed.slice(1);
  } else {
    prefix = '';
    rest = trimmed;
  }
  const parts = rest.split(/[\\/]/).filter((part) => part.length > 0);
  parts.forEach((part, index) => {
    const isFile = index === parts.length - 1;
    const separator = prefix.includes('\\') || trimmed.includes('\\') ? '\\' : '/';
    if (!prefix) {
      prefix = part;
    } else if (prefix.endsWith('\\') || prefix.endsWith('/')) {
      prefix = `${prefix}${part}`;
    } else {
      prefix = `${prefix}${separator}${part}`;
    }
    segments.push({ label: part, path: prefix, kind: isFile ? 'file' : 'folder' });
  });
  return segments;
}

/** Carpeta contenedora de una ruta (cadena vacía si no tiene). */
export function parentFolder(path: string | null | undefined): string {
  if (!path) {
    return '';
  }
  const segments = pathSegments(path);
  if (segments.length <= 1) {
    return '';
  }
  const parent = segments[segments.length - 2];
  return parent.kind === 'root' ? parent.path : parent.path;
}

/** Último segmento: nombre del archivo o carpeta. */
export function baseNameOf(path: string): string {
  const segments = pathSegments(path);
  return segments.length > 0 ? segments[segments.length - 1].label : path;
}
