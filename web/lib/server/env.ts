export class ConfigError extends Error {
  constructor(name: string) {
    super(`${name} is not set. Copy .env.example to .env.local and fill it in.`);
    this.name = 'ConfigError';
  }
}

export function required(name: 'PLOTWEAVER_API_KEY' | 'ANTHROPIC_API_KEY'): string {
  const value = process.env[name];
  if (!value) throw new ConfigError(name);
  return value;
}
