import { normalizeUrl } from '../core/files';

export function browserAddress(input: string): string {
  const value = input.trim();
  const hasScheme = /^[a-z][a-z\d+.-]*:/i.test(value);
  return normalizeUrl(hasScheme ? value : `https://${value}`);
}

export function requestExternalTab(url: string): void {
  const safeUrl = normalizeUrl(url);
  const link = document.createElement('a');
  link.href = safeUrl;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.append(link);
  link.click();
  link.remove();
}
