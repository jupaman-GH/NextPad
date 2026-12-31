import { rankItems } from './fuzzy';

export interface CommandItem {
  id: string;
  label: string;
  group: string;
  shortcut?: string;
}

/** Filtra la paleta de comandos por etiqueta, grupo o identificador. */
export function filterCommands<T extends CommandItem>(commands: T[], query: string): T[] {
  if (!query.trim()) {
    return commands;
  }
  const ranked = rankItems(commands, query, (command) => `${command.label} ${command.group} ${command.id}`, commands.length);
  return ranked.map((entry) => entry.item);
}
