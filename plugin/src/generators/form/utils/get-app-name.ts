export function getAppName(path: string): string {
  const normalizedPath = path.replace(/^\.\//, '').replace(/^libs\//, '');

  return normalizedPath.split('/')[0];
}
